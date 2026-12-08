/**
 * Atölye v0.3.2: fotoğraftan boyama şablonu üretme paneli. Üç motor:
 *  - Doğal Piksel (önerilen, varsayılan): Box küçültme + Lab renk azaltma (ImageMagick eşdeğeri)
 *  - Klasik: v0.3.0 doğrudan dönüştürme motoru (profiller, gelişmiş ayarlar)
 *  - Sanatsal (deneysel): v0.3.1 iki aşamalı illüstrasyon motoru; hazır illüstrasyonlara uygulanmaz
 * Tüm işlem cihazda, ayrı bir iş parçacığında (Web Worker) yapılır; fotoğraf hiçbir
 * sunucuya gönderilmez. İllüstrasyon klasik görüntü işlemedir, yapay zekâ modeli değildir.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Template } from '../../core/types';
import { DIFFICULTY_LABEL } from '../../core/codec';
import { coverCrop, type CropRect, type RgbaImage } from '../../imaging/image';
import { LEVELS, MAX_COLORS, MAX_LONG_SIDE, PROFILES, levelFor, sectionsAvailable, type ProfileId } from '../../imaging/profiles';
import { MODERN_SYSTEMS, SYMBOL_SYSTEMS } from '../../modes/mono/symbols';
import { ConversionWorker, type JobResult } from '../../imaging/workerClient';
import { ILLUSTRATION_PRESETS, STYLES, illustrationColorsFor, type StyleId } from '../../imaging/illustrate';
import { looksLikeIllustration, naturalColorsFor } from '../../imaging/naturalPipeline';
import { cellCounts, renderFinalCanvas, renderFinalRegion } from '../../engine/export';
import { saveCustomTemplate } from '../../storage/db';
import { createPack } from '../../storage/pack';
import { Icon } from '../components/Icon';
import { back, go } from '../router';
import { useApp } from '../store';
import { downloadBlob, slug } from '../util';

type Which = 'color' | 'mono' | 'both';
type Method = 'natural' | 'photo' | 'illustration';
const NATURAL_PRESETS = [
  { id: 'kucuk', label: '60×80', longSide: 80, colors: 24 },
  { id: 'orta', label: '90×120', longSide: 120, colors: 32 },
  { id: 'buyuk', label: '150×200', longSide: 200, colors: 40 },
] as const;
const ASPECTS: [string, number | null][] = [['Orijinal', null], ['Kare', 1], ['3:4', 3 / 4], ['4:3', 4 / 3], ['9:16', 9 / 16]];

/** Görseli en fazla 2048 px uzun kenara küçültüp RGBA verisini alır (400 hücrede ~5×5 alt piksel/hücre). */
async function loadImage(file: File): Promise<RgbaImage> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions).catch(async () => {
    const im = new Image();
    im.src = URL.createObjectURL(file);
    await im.decode();
    return im;
  });
  const w0 = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width;
  const h0 = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height;
  const k = Math.min(1, 2048 / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k);
  c.height = Math.round(h0 * k);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  return { width: c.width, height: c.height, data: d.data };
}

function computeCrop(img: RgbaImage, aspect: number | null, zoom: number, fx: number, fy: number): CropRect {
  const base = coverCrop(img.width, img.height, aspect ?? img.width / img.height);
  const w = Math.round(base.w / zoom), h = Math.round(base.h / zoom);
  const x = Math.round(Math.max(0, Math.min(img.width - w, fx * img.width - w / 2)));
  const y = Math.round(Math.max(0, Math.min(img.height - h, fy * img.height - h / 2)));
  return { x, y, w, h };
}

function Slider({ label, value, min, max, step = 1, onChange, fmt }: { label: string; value: number; min: number; max: number; step?: number; onChange(v: number): void; fmt?: (v: number) => string }) {
  return (
    <div className="field">
      <label>{label}<span>{fmt ? fmt(value) : value}</span></label>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function imageCanvas(im: RgbaImage, maxPx = 900): HTMLCanvasElement {
  const tmp = document.createElement('canvas'); tmp.width = im.width; tmp.height = im.height;
  tmp.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(im.data), im.width, im.height), 0, 0);
  const k = Math.min(1, maxPx / Math.max(im.width, im.height));
  if (k === 1) return tmp;
  const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(tmp, 0, 0, c.width, c.height);
  return c;
}

function CanvasBox({ canvas, label }: { canvas: HTMLCanvasElement | null; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !canvas) return;
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    el.replaceChildren(canvas);
  }, [canvas]);
  return (
    <div>
      {label && <div className="tiny muted" style={{ marginBottom: 4 }}>{label}</div>}
      <div className="preview-box" ref={ref} />
    </div>
  );
}

export function Workshop() {
  const { refreshCustom } = useApp();
  const [img, setImg] = useState<RgbaImage | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [which, setWhich] = useState<Which>('both');
  const [method, setMethod] = useState<Method>('natural');
  const [isIllus, setIsIllus] = useState(false);
  const [cleanup, setCleanup] = useState<'off' | 'light'>('off');
  const [style, setStyle] = useState<StyleId>('anime');
  const [profile, setProfile] = useState<ProfileId>('portre');
  const [levelId, setLevelId] = useState<(typeof LEVELS)[number]['id']>('zor');
  const [longSide, setLongSide] = useState(120);
  const [colors, setColors] = useState(32);
  const [symbolSet, setSymbolSet] = useState('ton8');
  const [adv, setAdv] = useState<{ contrast: number; saturation: number; smooth: number | null; minRegion: number | null; dither: number; mapping: string | null; monoDither: string; invert: boolean; method: string }>(
    { contrast: 0, saturation: 0, smooth: null, minRegion: null, dither: 0, mapping: null, monoDither: 'none', invert: false, method: 'kmeans' });
  const [aspect, setAspect] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 });
  const [playMode, setPlayMode] = useState<'sections' | 'whole'>('sections');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [unlock, setUnlock] = useState('');
  const [hidden, setHidden] = useState(true);
  const [personalCol, setPersonalCol] = useState(true);
  const [res, setRes] = useState<{ color?: JobResult; mono?: JobResult }>({});
  const [progress, setProgress] = useState<{ f: number; stage: string } | null>(null);
  const [view, setView] = useState<'sonuc' | 'yan' | 'ill' | 'uc'>('uc');
  const [monoView, setMonoView] = useState<'uzak' | 'yakin' | 'ill'>('uzak');
  const [compare, setCompare] = useState<{ ls: number; r: JobResult; c: HTMLCanvasElement; label?: string }[] | null>(null);
  const [status, setStatus] = useState('');
  const worker = useRef<ConversionWorker | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const runId = useRef(0);

  useEffect(() => { worker.current = new ConversionWorker(); return () => worker.current?.destroy(); }, []);

  const crop = useMemo(() => (img ? computeCrop(img, aspect, zoom, focus.x, focus.y) : null), [img, aspect, zoom, focus]);

  const onFile = async (f: File) => {
    try {
      const im = await loadImage(f);
      setImg(im);
      setIsIllus(looksLikeIllustration(im));
      setSrcUrl(URL.createObjectURL(f));
      setRes({}); setCompare(null);
      setFocus({ x: 0.5, y: 0.5 }); setZoom(1);
      if (!title) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, 40));
    } catch {
      setStatus('Bu görsel açılamadı. JPG, PNG veya WebP deneyin.');
    }
  };

  const chooseLevel = (id: (typeof LEVELS)[number]['id']) => {
    const l = LEVELS.find((x) => x.id === id)!;
    setLevelId(id);
    setLongSide(l.longSide);
    const rc = method === 'illustration' ? illustrationColorsFor(l.longSide) : method === 'natural' ? naturalColorsFor(l.longSide) : l.colors;
    setColors(method === 'natural' ? rc[1] - Math.round((rc[1] - rc[0]) / 3) : Math.round((rc[0] + rc[1]) / 2));
    setSymbolSet(l.longSide >= 300 ? 'ton10' : l.longSide >= 80 ? 'ton8' : 'ton6');
  };
  const choosePreset = (p: { longSide: number; colors: number }) => {
    setLongSide(p.longSide); setLevelId(levelFor(p.longSide).id); setColors(p.colors);
    setSymbolSet(p.longSide >= 80 ? 'ton8' : 'ton6');
  };
  const chooseMethod = (m: Method) => {
    setMethod(m);
    const rc = m === 'illustration' ? illustrationColorsFor(longSide) : m === 'natural' ? naturalColorsFor(longSide) : levelFor(longSide).colors;
    if (colors < rc[0] || colors > rc[1]) setColors(Math.round((rc[0] + rc[1]) / 2));
    setView(m === 'illustration' ? 'uc' : 'sonuc');
  };
  const recColors = method === 'illustration' ? illustrationColorsFor(longSide) : method === 'natural' ? naturalColorsFor(longSide) : LEVELS.find((l) => l.id === levelId)!.colors;
  // Hazır illüstrasyon yeniden illüstrasyona dönüştürülmez: Sanatsal seçiliyse Doğal Piksel çalışır
  const effective = (m: Method): Method => (m === 'illustration' && isIllus ? 'natural' : m);

  const optsFor = (kind: 'color' | 'monochrome', ls: number, id: string, m0: Method = method, nColors = colors) => {
    const m = effective(m0);
    const collection = kind === 'color' ? (personalCol ? 'bize-ozel' : 'sanat') : personalCol ? 'm-bize-ozel' : 'm-sanat';
    if (m === 'natural')
      return { id, title: title || 'Anı', collection, crop: crop!, longSide: ls, colors: nColors, cleanup, symbolSet, natural: true };
    if (m === 'illustration')
      return { id, title: title || 'Anı', collection, crop: crop!, longSide: ls, colors: nColors, style, symbolSet, illustration: true };
    const base = { id, title: title || 'Anı', collection, crop: crop!, longSide: ls, profile };
    if (kind === 'color')
      return { ...base, colors: nColors, method: adv.method, contrast: PROFILES[profile].color.contrast + adv.contrast, saturation: PROFILES[profile].color.saturation + adv.saturation, dither: adv.dither,
        ...(adv.smooth !== null ? { smooth: adv.smooth } : {}), ...(adv.minRegion !== null ? { minRegion: adv.minRegion } : {}) };
    return { ...base, symbolSet, contrast: adv.contrast, dither: adv.monoDither, invert: adv.invert, ...(adv.mapping ? { mapping: adv.mapping } : {}), ...(adv.smooth !== null ? { smooth: adv.smooth } : {}) };
  };

  const run = async () => {
    if (!img || !crop || !worker.current) return;
    const my = ++runId.current;
    worker.current.cancel();
    setCompare(null);
    const id = 'u-' + Date.now().toString(36);
    const out: typeof res = {};
    const kinds: ('color' | 'monochrome')[] = which === 'both' ? ['color', 'monochrome'] : which === 'color' ? ['color'] : ['monochrome'];
    try {
      for (let k = 0; k < kinds.length; k++) {
        const kind = kinds[k];
        setProgress({ f: k / kinds.length, stage: 'Başlıyor' });
        const r = await worker.current.run(kind, img, optsFor(kind, longSide, id + (kind === 'color' ? '-c' : '-m')), (f, stage) => {
          if (runId.current === my) setProgress({ f: (k + f) / kinds.length, stage: `${kind === 'color' ? 'Renkli' : 'Monokrom'}: ${stage}` });
        });
        if (runId.current !== my) return;
        out[kind === 'color' ? 'color' : 'mono'] = r;
        setRes({ ...out });
      }
      setProgress(null);
      setStatus('');
    } catch (e) {
      if (runId.current === my) { setProgress(null); setStatus((e as Error).message === 'İptal edildi' ? 'İptal edildi.' : 'Hata: ' + (e as Error).message); }
    }
  };

  const cancel = () => { runId.current++; worker.current?.cancel(); setProgress(null); setStatus('İptal edildi.'); };

  // Ayar değişince (gecikmeli) yeniden dönüştür — önceki iş iptal edilir
  useEffect(() => {
    if (!img) return;
    const h = setTimeout(() => void run(), 450);
    return () => clearTimeout(h);
  }, [img, which, method, style, profile, longSide, colors, symbolSet, adv, crop, title, personalCol, cleanup, isIllus]); // eslint-disable-line

  const runCompare = async (jobs: { ls: number; m: Method; colors: number; label: string }[]) => {
    if (!img || !crop || !worker.current) return;
    const kind: 'color' | 'monochrome' = which === 'mono' ? 'monochrome' : 'color';
    const my = ++runId.current;
    worker.current.cancel();
    const out: NonNullable<typeof compare> = [];
    try {
      for (const [k, j] of jobs.entries()) {
        const r = await worker.current.run(kind, img, optsFor(kind, j.ls, 'cmp-' + k, j.m, j.colors), (f, stage) => runId.current === my && setProgress({ f: (k + f) / jobs.length, stage: `${j.label}: ${stage}` }));
        if (runId.current !== my) return;
        out.push({ ls: j.ls, r, label: j.label, c: renderFinalCanvas(r.template, undefined, kind === 'color' ? 400 : 2 * Math.max(r.template.width, r.template.height), false, kind === 'color' ? 1 : 2) });
        setCompare([...out]);
      }
      setProgress(null);
    } catch { setProgress(null); }
  };
  const compareResolutions = () => runCompare(method === 'illustration'
    ? ILLUSTRATION_PRESETS.map((p) => ({ ls: p.longSide, m: 'illustration' as Method, colors: p.colors, label: `${p.label} · ${p.colors} renk` }))
    : method === 'natural'
      ? NATURAL_PRESETS.map((p) => ({ ls: p.longSide, m: 'natural' as Method, colors: p.colors, label: `${p.label} · en fazla ${p.colors} renk` }))
      : [120, 200, 300, 400].map((ls) => ({ ls, m: 'photo' as Method, colors, label: `${ls} hücre` })));
  // Aynı kaynak, çözünürlük ve renk bütçesiyle üç motor yan yana
  const compareEngines = () => runCompare([
    { ls: longSide, m: 'natural', colors, label: `Doğal Piksel · en fazla ${colors} renk` },
    { ls: longSide, m: 'photo', colors, label: `Klasik · ${colors} renk` },
    { ls: longSide, m: 'illustration', colors, label: isIllus ? 'Sanatsal (hazır illüstrasyon: uygulanmadı)' : `Sanatsal · ${colors} renk` },
  ]);
  // Başarı ölçütü: aynı fotoğraf, iki yöntem — illüstrasyon (seçili boyut) ↔ doğrudan (aynı boyut) ↔ doğrudan 120.000 hücre
  const compareMethods = () => runCompare([
    { ls: longSide, m: 'illustration', colors, label: `İllüstrasyon · ${colors} renk` },
    { ls: longSide, m: 'photo', colors, label: `Doğrudan, aynı boyut · ${colors} renk` },
    { ls: 400, m: 'photo', colors: 80, label: 'Doğrudan Ekstrem · 80 renk' },
  ]);

  const finished = (): Template[] => {
    const ts: Template[] = [];
    const extra = {
      ...(message ? { revealMessage: message } : {}),
      ...(unlock ? { unlockDate: unlock } : {}),
      ...(hidden ? { hidden: true, mysteryTitle: 'Bize Özel Bir Anı' } : {}),
      custom: true,
      ...(method === 'photo' ? { profile } : {}),
    };
    const lvl = levelFor(longSide).id;
    const c = res.color?.template, m = res.mono?.template;
    const pm = (t: Template) => (sectionsAvailable(t.width, t.height) ? { playMode: playMode } : {});
    if (c) ts.push({ ...c, ...extra, ...pm(c), difficulty: lvl, title: title || 'Anı', ...(m ? { twinId: m.id } : {}) });
    if (m) ts.push({ ...m, ...extra, ...pm(m), difficulty: lvl, title: title || 'Anı', ...(c ? { twinId: c.id } : {}) });
    return ts;
  };

  const save = async () => {
    for (const t of finished()) await saveCustomTemplate(t);
    await refreshCustom();
    setStatus('Bu cihaza kaydedildi. Sürprizler ve ilgili dünyada görünür.');
  };
  const exportPack = async () => {
    const pass = prompt('Paketi parola ile korumak ister misin? (Boş bırakırsan şifresiz olur)') || undefined;
    const text = await createPack({ name: title || 'Anılarımız', templates: finished() }, pass);
    downloadBlob(new Blob([text], { type: 'application/json' }), `${slug(title || 'paket')}.renkli.json`);
    setStatus(pass ? 'Şifreli paket indirildi. Parolayı ayrı bir kanaldan ilet.' : 'Paket indirildi.');
  };

  // Önizleme tuvalleri (oyun motorunun çiziciyle)
  const colorCanvas = useMemo(() => (res.color ? renderFinalCanvas(res.color.template, undefined, 900, false, 1) : null), [res.color]);
  const illImage = res.color?.illustration ?? res.mono?.illustration;
  const illCanvas = useMemo(() => (illImage ? imageCanvas(illImage) : null), [illImage]);
  const illCanvas2 = useMemo(() => (illImage ? imageCanvas(illImage) : null), [illImage]);
  const monoFar = useMemo(() => {
    const t = res.mono?.template;
    if (!t) return null;
    // Uzak görünüm = oyun motorunun genel görünümü: hücre ekranda 5 px'ten küçükse motor
    // sembollerin gerçek ekran tonunu (sRGB karışımı) çizer, büyükse gerçek sembolleri.
    // Önizleme kutusu ~720 px: aynı kuralla çizilir (ana iş parçacığını kilitlemez).
    const px = Math.floor(720 / Math.max(t.width, t.height));
    return px >= 5 ? renderFinalCanvas(t, undefined, px * Math.max(t.width, t.height), false, px) : renderFinalCanvas(t, undefined, Math.max(t.width, t.height), false, 1);
  }, [res.mono]);
  const monoNear = useMemo(() => {
    const t = res.mono?.template;
    if (!t) return null;
    const n = Math.min(24, t.width, t.height);
    return renderFinalRegion(t, Math.max(0, Math.round(t.width * focus.x - n / 2)), Math.max(0, Math.round(t.height * 0.4 - n / 2)), n, n, 28);
  }, [res.mono, focus.x]);
  const srcCanvas = useMemo(() => {
    if (!img || !crop) return null;
    const c = document.createElement('canvas');
    const k = Math.min(1, 900 / Math.max(crop.w, crop.h));
    c.width = Math.round(crop.w * k); c.height = Math.round(crop.h * k);
    const tmp = document.createElement('canvas'); tmp.width = img.width; tmp.height = img.height;
    tmp.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high';
    g.drawImage(tmp, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height);
    return c;
  }, [img, crop]);

  // Kırpma alanını sürükleme
  const dragRef = useRef<{ x: number; y: number; fx: number; fy: number } | null>(null);
  const onCropDown = (e: React.PointerEvent<HTMLDivElement>) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); dragRef.current = { x: e.clientX, y: e.clientY, fx: focus.x, fy: focus.y }; };
  const onCropMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setFocus({ x: Math.max(0, Math.min(1, d.fx + (e.clientX - d.x) / r.width)), y: Math.max(0, Math.min(1, d.fy + (e.clientY - d.y) / r.height)) });
  };

  const counts = (t?: Template) => (t ? cellCounts(t) : null);
  const cc = counts(res.color?.template ?? res.mono?.template);
  const big = res.color?.template ? sectionsAvailable(res.color.template.width, res.color.template.height) : res.mono?.template ? sectionsAvailable(res.mono.template.width, res.mono.template.height) : longSide >= 120;

  return (
    <div className="page">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title"><h1>Atölye</h1><div className="sub">Fotoğraftan gizemli boyama üret</div></div>
      </div>
      <div className="notice"><Icon name="lock" className="" /> Fotoğraflar yalnızca bu cihazda, ayrı bir iş parçacığında işlenir; hiçbir yere yüklenmez. Motorların hiçbiri yapay zekâ kullanmaz.</div>

      <div className="two-col section">
        <div className="card" style={{ padding: 18 }}>
          <button className="btn primary" style={{ width: '100%' }} onClick={() => file.current?.click()}>
            <Icon name="image" /> {img ? 'Başka görsel seç' : 'Fotoğraf veya illüstrasyon seç'}
          </button>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/*" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />

          {img && crop && (
            <>
              <div className="crop-box section" style={{ marginTop: 14 }} onPointerDown={onCropDown} onPointerMove={onCropMove} onPointerUp={() => (dragRef.current = null)}>
                <img src={srcUrl} alt="" draggable={false} />
                <div className="crop-rect" style={{ left: `${(crop.x / img.width) * 100}%`, top: `${(crop.y / img.height) * 100}%`, width: `${(crop.w / img.width) * 100}%`, height: `${(crop.h / img.height) * 100}%` }} />
              </div>
              <div className="field" style={{ marginTop: 10 }}>
                <label>Kırpma oranı</label>
                <div className="segmented">{ASPECTS.map(([l, a]) => <button key={l} className={aspect === a ? 'on' : ''} onClick={() => setAspect(a)}>{l}</button>)}</div>
              </div>
              <Slider label="Kırpma yakınlaştırma (sürükleyerek taşı)" value={zoom} min={1} max={4} step={0.05} onChange={setZoom} fmt={(v) => v.toFixed(2) + '×'} />
            </>
          )}

          <div className="field section">
            <label>Mod</label>
            <div className="segmented">
              {([['color', 'Renkli'], ['mono', 'Monokrom'], ['both', 'İkisi']] as [Which, string][]).map(([k, l]) => (
                <button key={k} className={which === k ? 'on' : ''} onClick={() => setWhich(k)}>{l}</button>
              ))}
            </div>
          </div>

          <div className="field">
            <label>Dönüştürme motoru</label>
            <div className="segmented">
              <button className={method === 'natural' ? 'on' : ''} onClick={() => chooseMethod('natural')}>Doğal Piksel — önerilen</button>
              <button className={method === 'photo' ? 'on' : ''} onClick={() => chooseMethod('photo')}>Klasik</button>
              <button className={method === 'illustration' ? 'on' : ''} onClick={() => chooseMethod('illustration')}>Sanatsal — deneysel</button>
            </div>
            <p className="tiny muted" style={{ margin: '6px 0 0' }}>
              {method === 'natural'
                ? 'Kaynağa sadık: alan ortalamasıyla küçültme ve Lab renk uzayında renk azaltma. Kontrast, doygunluk, keskinlik, ten veya yüz değişikliği yapılmaz; göz, kaş, dudak ve gözlük gibi ayrıntılar kaynaktaki gibi kalır.'
                : method === 'photo'
                  ? 'Önceki doğrudan dönüştürme motoru (v0.3.0): profiller ve gelişmiş ayarlarla.'
                  : 'Deneysel iki aşamalı illüstrasyon motoru (v0.3.1): önce sade bir illüstrasyon, sonra şablon. Yüz hatlarını değiştirebilir. Klasik görüntü işlemedir, yapay zekâ değildir.'}
            </p>
            {method === 'illustration' && isIllus && (
              <p className="tiny" style={{ margin: '6px 0 0' }}>Bu görsel zaten bir illüstrasyon gibi görünüyor: yeniden illüstrasyona dönüştürülmez, Doğal Piksel motoru kullanılır.</p>
            )}
          </div>

          {method === 'natural' ? (
            <div className="field">
              <label>Tekil hücre temizliği</label>
              <div className="segmented">
                <button className={cleanup === 'off' ? 'on' : ''} onClick={() => setCleanup('off')}>Kapalı (önerilen)</button>
                <button className={cleanup === 'light' ? 'on' : ''} onClick={() => setCleanup('light')}>Hafif</button>
              </div>
              <p className="tiny muted" style={{ margin: '6px 0 0' }}>Hafif: yalnız gözle neredeyse ayırt edilemeyen (ΔE₀₀ &lt; 4) tekil hücreler komşusuna katılır; göz bebeği, ışık yansıması gibi belirgin ayrıntılar korunur.</p>
            </div>
          ) : method === 'illustration' ? (
            <div className="field">
              <label>İllüstrasyon tarzı</label>
              <div className="profile-grid">
                {Object.values(STYLES).map((p) => (
                  <button key={p.id} className={'profile' + (style === p.id ? ' on' : '')} onClick={() => setStyle(p.id)} title={p.description}>
                    <b>{p.name}</b><small>{p.description}</small>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="field">
              <label>Dönüştürme profili</label>
              <div className="profile-grid">
                {Object.values(PROFILES).map((p) => (
                  <button key={p.id} className={'profile' + (profile === p.id ? ' on' : '')} onClick={() => setProfile(p.id)} title={p.description}>
                    <b>{p.name}</b><small>{p.description}</small>
                  </button>
                ))}
              </div>
            </div>
          )}

          {method === 'natural' && (
            <div className="field">
              <label>Önerilen boyutlar</label>
              <div className="chips">
                {NATURAL_PRESETS.map((p) => (
                  <button key={p.id} className={'chip' + (longSide === p.longSide && colors === p.colors ? ' on' : '')} onClick={() => choosePreset(p)}>{p.label}<small>en fazla {p.colors} renk</small></button>
                ))}
              </div>
            </div>
          )}

          {method === 'illustration' && (
            <div className="field">
              <label>Önerilen boyutlar</label>
              <div className="chips">
                {ILLUSTRATION_PRESETS.map((p) => (
                  <button key={p.id} className={'chip' + (longSide === p.longSide && colors === p.colors ? ' on' : '')} onClick={() => choosePreset(p)}>{p.label}<small>{p.range}</small></button>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <label>Zorluk seviyesi</label>
            <div className="chips">
              {LEVELS.map((l) => <button key={l.id} className={'chip' + (levelId === l.id ? ' on' : '')} onClick={() => chooseLevel(l.id)}>{l.name}<small>{l.longSide}</small></button>)}
            </div>
          </div>
          <Slider label="Çözünürlük (uzun kenar)" value={longSide} min={16} max={MAX_LONG_SIDE} step={4} onChange={(v) => { setLongSide(v); setLevelId(levelFor(v).id); }} fmt={(v) => `${v} hücre`} />
          {which !== 'mono' && <Slider label={method === 'natural' ? 'Renk sayısı (en fazla)' : 'Renk sayısı'} value={colors} min={4} max={MAX_COLORS} onChange={setColors} fmt={(v) => `${v} (öneri ${recColors.join('–')})`} />}
          {which !== 'color' && (
            <div className="field"><label>Sembol sistemi</label>
              <select value={symbolSet} onChange={(e) => setSymbolSet(e.target.value)}>
                {[...MODERN_SYSTEMS, ...Object.keys(SYMBOL_SYSTEMS).filter((k) => !MODERN_SYSTEMS.includes(k))].map((k) => (
                  <option key={k} value={k}>{SYMBOL_SYSTEMS[k].name} — {SYMBOL_SYSTEMS[k].description}</option>
                ))}
              </select>
            </div>
          )}
          {big && (
            <div className="field"><label>Oyun biçimi</label>
              <div className="segmented">
                <button className={playMode === 'sections' ? 'on' : ''} onClick={() => setPlayMode('sections')}>Bölüm Bölüm (önerilen)</button>
                <button className={playMode === 'whole' ? 'on' : ''} onClick={() => setPlayMode('whole')}>Tüm Resim</button>
              </div>
            </div>
          )}

          {method === 'photo' && <details className="adv">
            <summary>Gelişmiş ayarlar</summary>
            <Slider label="Kontrast" value={adv.contrast} min={-0.4} max={0.5} step={0.02} onChange={(v) => setAdv({ ...adv, contrast: v })} fmt={(v) => v.toFixed(2)} />
            {which !== 'mono' && <Slider label="Canlılık" value={adv.saturation} min={-0.4} max={0.4} step={0.02} onChange={(v) => setAdv({ ...adv, saturation: v })} fmt={(v) => v.toFixed(2)} />}
            <Slider label="Kenar koruyan yumuşatma" value={adv.smooth ?? PROFILES[profile].color.smooth} min={0} max={1} step={0.05} onChange={(v) => setAdv({ ...adv, smooth: v })} fmt={(v) => v.toFixed(2)} />
            {which !== 'mono' && (
              <>
                <Slider label="Küçük alan temizliği" value={adv.minRegion ?? PROFILES[profile].color.minRegion} min={1} max={8} onChange={(v) => setAdv({ ...adv, minRegion: v })} fmt={(v) => (v === 1 ? 'kapalı' : `< ${v} hücre`)} />
                <Slider label="Titreşim (dither)" value={adv.dither} min={0} max={1} step={0.1} onChange={(v) => setAdv({ ...adv, dither: v })} fmt={(v) => (v ? v.toFixed(1) : 'kapalı')} />
                <div className="field"><label>Renk azaltma</label>
                  <select value={adv.method} onChange={(e) => setAdv({ ...adv, method: e.target.value })}>
                    <option value="kmeans">K-Means++ (Oklab) — önerilen</option><option value="mediancut">Median Cut (Oklab)</option>
                  </select>
                </div>
              </>
            )}
            {which !== 'color' && (
              <>
                <div className="field"><label>Ton eşleme</label>
                  <select value={adv.mapping ?? PROFILES[profile].mono.mapping} onChange={(e) => setAdv({ ...adv, mapping: e.target.value })}>
                    <option value="tone">Gerçek sembol tonu (önerilen)</option><option value="equalize">Histogram eşitleme</option><option value="uniform">Doğrusal</option>
                  </select>
                </div>
                <div className="field"><label>Titreşim</label>
                  <select value={adv.monoDither} onChange={(e) => setAdv({ ...adv, monoDither: e.target.value })}>
                    <option value="none">Kapalı (temiz alanlar)</option><option value="ordered">Sıralı (Bayer)</option><option value="diffusion">Hata dağıtma</option>
                  </select>
                </div>
                <label className="item" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Negatif</span>
                  <input type="checkbox" className="switch" checked={adv.invert} onChange={(e) => setAdv({ ...adv, invert: e.target.checked })} /></label>
              </>
            )}
          </details>}
        </div>

        <div>
          {!img ? (
            <div className="card empty"><Icon name="image" /><p>Bir görsel seç; renkli ve siyah-beyaz önizlemeler burada belirecek.</p></div>
          ) : (
            <>
              {progress && (
                <div className="card progress-card">
                  <div className="bar"><i style={{ width: `${Math.round(progress.f * 100)}%` }} /></div>
                  <div className="row"><span className="tiny muted">{progress.stage} · %{Math.round(progress.f * 100)}</span><button className="btn small" onClick={cancel}>İptal</button></div>
                </div>
              )}
              {cc && (
                <div className="stats">
                  <span>{(res.color?.template ?? res.mono?.template)!.width}×{(res.color?.template ?? res.mono?.template)!.height}</span>
                  <span>Toplam {cc.total.toLocaleString('tr-TR')} hücre</span>
                  {big && <span>Bölümler {cc.sections.map((n) => n.toLocaleString('tr-TR')).join(' · ')}</span>}
                  <span>{DIFFICULTY_LABEL[levelFor(longSide).id]}</span>
                </div>
              )}
              {res.color && (
                <div className="card" style={{ padding: 14, marginBottom: 14 }}>
                  <div className="row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b className="serif">Renkli Dünya</b>
                    {illCanvas ? (
                      <div className="segmented">
                        {([['uc', 'Üçü'], ['yan', 'Orijinal'], ['ill', 'İllüstrasyon'], ['sonuc', 'Şablon']] as const).map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}
                      </div>
                    ) : (
                      <div className="segmented"><button className={view === 'sonuc' ? 'on' : ''} onClick={() => setView('sonuc')}>Sonuç</button><button className={view === 'yan' ? 'on' : ''} onClick={() => setView('yan')}>Orijinal ile</button></div>
                    )}
                  </div>
                  {illCanvas ? (
                    <div className={view === 'uc' ? 'three-up' : ''} style={{ marginTop: 8 }}>
                      {(view === 'uc' || view === 'yan') && <CanvasBox canvas={srcCanvas} label="1 · Orijinal fotoğraf" />}
                      {(view === 'uc' || view === 'ill') && <CanvasBox canvas={illCanvas} label="2 · Sadeleştirilmiş illüstrasyon" />}
                      {(view === 'uc' || view === 'sonuc') && <CanvasBox canvas={colorCanvas} label="3 · Boyama şablonu (tamamlanınca)" />}
                    </div>
                  ) : (
                    <div className={view === 'yan' ? 'side-by-side' : ''} style={{ marginTop: 8 }}>
                      {view === 'yan' && <CanvasBox canvas={srcCanvas} label="Orijinal" />}
                      <CanvasBox canvas={colorCanvas} label={view === 'yan' ? 'Dönüştürülmüş' : undefined} />
                    </div>
                  )}
                  <div className="stats">
                    <span>{String(res.color.stats.colors)} renk</span>
                    <span>ΔE₀₀ {(res.color.stats.meanDeltaE as number).toFixed(1)}</span>
                    <span>{String(res.color.stats.singletons)} tekil hücre</span>
                    <span>{String(res.color.stats.regions)} bölge</span>
                    <span>{res.color.stats.ms} ms</span>
                  </div>
                </div>
              )}
              {res.mono && (
                <div className="card" style={{ padding: 14, marginBottom: 14 }}>
                  <div className="row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b className="serif">Siyah Beyaz Dünya</b>
                    <div className="segmented">
                      <button className={monoView === 'uzak' ? 'on' : ''} onClick={() => setMonoView('uzak')}>Uzak görünüm</button>
                      <button className={monoView === 'yakin' ? 'on' : ''} onClick={() => setMonoView('yakin')}>Yakın görünüm</button>
                      {illCanvas2 && <button className={monoView === 'ill' ? 'on' : ''} onClick={() => setMonoView('ill')}>İllüstrasyon</button>}
                    </div>
                  </div>
                  <div style={{ marginTop: 8 }}>
                    {monoView === 'uzak' ? <CanvasBox canvas={monoFar} label="Tamamlanınca, uzaktan (oyun motorunun genel görünümüyle aynı çizim)" />
                      : monoView === 'yakin' ? <CanvasBox canvas={monoNear} label="Boyama görünümü: gerçek semboller (yaklaşık 24×24 hücre)" />
                      : <CanvasBox canvas={illCanvas2} label="Kaynak: sadeleştirilmiş illüstrasyon" />}
                  </div>
                  <div className="stats">
                    <span>{SYMBOL_SYSTEMS[res.mono.template.kind === 'monochrome' ? res.mono.template.symbolSet : 'ton8'].name}</span>
                    <span>dağılım {(res.mono.stats.distribution as number[]).join('/')}</span>
                    <span>{String(res.mono.stats.singletons)} tekil</span>
                    <span>{res.mono.stats.ms} ms</span>
                  </div>
                </div>
              )}

              <div className="card" style={{ padding: 14, marginBottom: 14 }}>
                <div className="row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <b className="serif">Karşılaştır</b>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn small" onClick={compareResolutions} disabled={!!progress}>{method === 'photo' ? '120 · 200 · 300 · 400' : '60×80 · 90×120 · 150×200'}</button>
                    <button className="btn small" onClick={compareEngines} disabled={!!progress}>Motorlar</button>
                    {method === 'illustration' && <button className="btn small" onClick={compareMethods} disabled={!!progress}>Yöntemler</button>}
                  </div>
                </div>
                {compare && (
                  <div className="res-grid">
                    {compare.map((x, k) => (
                      <div key={k}>
                        <CanvasBox canvas={x.c} label={`${x.label ?? x.ls + ' hücre'} · ${(x.r.template.width * x.r.template.height).toLocaleString('tr-TR')} hücre · ${String(x.r.stats.regions ?? '')} bölge · ${x.r.stats.ms} ms`} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card" style={{ padding: 18 }}>
                <div className="field"><label>Başlık (tamamlanınca görünür)</label><input type="text" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
                <div className="field"><label>Tamamlanınca açılacak not</label><textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="ör. O gün yağmur yağıyordu ama hiç ıslanmadık…" /></div>
                <div className="field"><label>Şu tarihte açılsın (isteğe bağlı)</label><input type="date" value={unlock} onChange={(e) => setUnlock(e.target.value)} /></div>
                <label className="item" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                  <span>Önizlemeyi tamamen gizle</span>
                  <input type="checkbox" className="switch" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
                </label>
                <label className="item" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
                  <span>“Bize Özel” koleksiyonuna ekle</span>
                  <input type="checkbox" className="switch" checked={personalCol} onChange={(e) => setPersonalCol(e.target.checked)} />
                </label>
                <div className="row" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="btn primary" disabled={!(res.color || res.mono) || !!progress} onClick={save}><Icon name="check" /> Bu cihaza kaydet</button>
                  <button className="btn" disabled={!(res.color || res.mono) || !!progress} onClick={exportPack}><Icon name="gift" /> Paket olarak indir</button>
                  <button className="btn soft" onClick={() => go('surprizler')}>Sürprizler</button>
                </div>
                {status && <p className="muted tiny">{status}</p>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
