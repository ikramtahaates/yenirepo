/**
 * v0.8.0 Atölye: teknik bilgi gerektirmeyen beş adımlı akış.
 *   1 Fotoğraf seç · 2 Kadrajla (kırp, döndür) · 3 Boyama türü · 4 Zorluk · 5 Önizleme ve başla
 * Bütün dönüşüm motorları ve ayarları korunur; Doğal Piksel varsayılan ve önerilen. Çözünürlük, renk
 * sayısı, ΔE, temizleme, profiller, sembol sistemi ve karşılaştırma araçları "Gelişmiş ayarlar"da.
 * Fotoğraf yalnız bu cihazda, ayrı bir iş parçacığında (Web Worker) işlenir; hiçbir yere yüklenmez.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Template } from '../../core/types';
import { coverCrop, gridSize, type CropRect, type RgbaImage } from '../../imaging/image';
import { LEVELS, MAX_COLORS, MAX_LONG_SIDE, PROFILES, levelFor, sectionsAvailable, type ProfileId } from '../../imaging/profiles';
import { MODERN_SYSTEMS, SYMBOL_SYSTEMS } from '../../modes/mono/symbols';
import { ConversionWorker, type JobResult } from '../../imaging/workerClient';
import { ILLUSTRATION_PRESETS, STYLES, illustrationColorsFor, type StyleId } from '../../imaging/illustrate';
import { looksLikeIllustration, naturalColorsFor } from '../../imaging/naturalPipeline';
import { cellCounts, renderFinalCanvas, renderFinalRegion } from '../../engine/export';
import { saveCustomTemplate } from '../../storage/db';
import { createPack } from '../../storage/pack';
import { allTemplates } from '../../content/registry';
import { Icon } from '../components/Icon';
import { TemplateCard } from '../components/TemplateCard';
import { cleanTitle } from '../components/Thumb';
import { go } from '../router';
import { useApp } from '../store';
import { downloadBlob, slug } from '../util';
import { useHideTabs } from '../focus';
import { Chips, SectionHead, Segmented, TopBar } from '../kit';
import { art } from '../art';

type Which = 'color' | 'mono' | 'both';
type Method = 'natural' | 'photo' | 'illustration';
type LevelId = (typeof LEVELS)[number]['id'];
const NATURAL_PRESETS = [
  { id: 'kucuk', label: '60×80', longSide: 80, colors: 24 },
  { id: 'orta', label: '90×120', longSide: 120, colors: 32 },
  { id: 'buyuk', label: '150×200', longSide: 200, colors: 40 },
] as const;
const ASPECTS: [string, number | null][] = [['Orijinal', null], ['Kare', 1], ['3:4', 3 / 4], ['4:3', 4 / 3], ['9:16', 9 / 16]];
const LEVEL_TEXT: Record<LevelId, string> = {
  'cok-kolay': 'İri kareler, az renk; kısa bir mola için.',
  kolay: 'Rahat bir akşam boyaması.',
  orta: 'Ayrıntılar belirginleşir; birkaç oturum.',
  zor: 'Yüz hatları ve dokular; bölüm bölüm boyanır.',
  uzman: 'Zengin ayrıntı; uzun soluklu keyif.',
  usta: 'Çok sayıda küçük kare ve renk.',
  ekstrem: 'En yüksek ayrıntı; haftalara yayılan bir proje.',
};
const STEP_TITLES = ['Fotoğraf seç', 'Kadrajla', 'Boyama türü', 'Zorluk', 'Önizleme'];

/** Tahmini süre aralığı (kesin değil): hücre başına yaklaşık 0,35–0,9 saniye. */
function timeRange(cells: number): string {
  const lo = (cells * 0.35) / 60, hi = (cells * 0.9) / 60;
  const fmt = (m: number) => (m < 60 ? `${Math.max(5, Math.round(m / 5) * 5)} dk` : `${Math.round(m / 60)} sa`);
  return `yaklaşık ${fmt(lo)}–${fmt(hi)}`;
}

/** Görseli en fazla 2048 px uzun kenara küçültüp RGBA verisini alır. */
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

function toCanvas(im: RgbaImage): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(im.data), im.width, im.height), 0, 0);
  return c;
}

/** 90° saat yönünde döndürme (cihazda, ana iş parçacığında birkaç milisaniye). */
function rotate90(im: RgbaImage): RgbaImage {
  const c = document.createElement('canvas'); c.width = im.height; c.height = im.width;
  const g = c.getContext('2d')!;
  g.translate(c.width, 0); g.rotate(Math.PI / 2);
  g.drawImage(toCanvas(im), 0, 0);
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
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </div>
  );
}

function imageCanvas(im: RgbaImage, maxPx = 900): HTMLCanvasElement {
  const tmp = toCanvas(im);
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

/** Seçilen kadrajın küçük örnekleri: renkli piksel ve gri ton (3. adım görsel örnekleri). */
function sample(src: HTMLCanvasElement | null, crop: CropRect | null, mono: boolean): string {
  if (!src || !crop) return '';
  const L = 22;
  const w = crop.w >= crop.h ? L : Math.max(6, Math.round((L * crop.w) / crop.h));
  const h = crop.h > crop.w ? L : Math.max(6, Math.round((L * crop.h) / crop.w));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high';
  g.drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
  if (mono) {
    const d = g.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) {
      const l = 0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2];
      const q = Math.round(31 + Math.round((l / 255) * 5) * (217 / 5));
      d.data[i] = d.data[i + 1] = d.data[i + 2] = q;
    }
    g.putImageData(d, 0, 0);
  }
  return c.toDataURL();
}

export function Workshop() {
  const { refreshCustom, progress } = useApp();
  const [step, setStep] = useState(1);
  const [img, setImg] = useState<RgbaImage | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [which, setWhich] = useState<Which>('color');
  const [method, setMethod] = useState<Method>('natural');
  const [isIllus, setIsIllus] = useState(false);
  const [cleanup, setCleanup] = useState<'off' | 'light'>('off');
  const [style, setStyle] = useState<StyleId>('anime');
  const [profile, setProfile] = useState<ProfileId>('portre');
  const [levelId, setLevelId] = useState<LevelId>('orta');
  const [longSide, setLongSide] = useState(80);
  const [colors, setColors] = useState(20);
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
  const [busy, setBusy] = useState<{ f: number; stage: string } | null>(null);
  const [view, setView] = useState<'photo' | 'art'>('art');
  const [resKind, setResKind] = useState<'color' | 'mono'>('color');
  const [monoView, setMonoView] = useState<'uzak' | 'yakin'>('uzak');
  const [compare, setCompare] = useState<{ ls: number; r: JobResult; c: HTMLCanvasElement; label?: string }[] | null>(null);
  const [status, setStatus] = useState('');
  const [saved, setSaved] = useState<string[] | null>(null);
  const worker = useRef<ConversionWorker | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const runId = useRef(0);
  useHideTabs(step >= 2);
  useEffect(() => { document.documentElement.classList.toggle('wizard-open', step >= 2); return () => document.documentElement.classList.remove('wizard-open'); }, [step]);
  // Klavye açıkken (metin alanı odakta) sabit alt düğmeler gizlenir: alanı ve yazılanı kapatmaz
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isText = (e: Event) => { const el = e.target as HTMLElement; return el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|date|password|email|)$/.test((el as HTMLInputElement).type)); };
    const on = (e: FocusEvent) => isText(e) && setTyping(true);
    const off = (e: FocusEvent) => isText(e) && setTyping(false);
    document.addEventListener('focusin', on); document.addEventListener('focusout', off);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
  }, []);

  useEffect(() => { worker.current = new ConversionWorker(); return () => worker.current?.destroy(); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [step]);

  const crop = useMemo(() => (img ? computeCrop(img, aspect, zoom, focus.x, focus.y) : null), [img, aspect, zoom, focus]);
  const srcCanvasFull = useMemo(() => (img ? toCanvas(img) : null), [img]);

  const onFile = async (f: File) => {
    try {
      const im = await loadImage(f);
      setImg(im);
      setIsIllus(looksLikeIllustration(im));
      setSrcUrl(URL.createObjectURL(f));
      setRes({}); setCompare(null); setSaved(null);
      setFocus({ x: 0.5, y: 0.5 }); setZoom(1); setAspect(null);
      // iPhone fotoğraf adları (ör. FEE0D2FE-…, IMG_1234) başlık olmaz
      if (!title) setTitle(cleanTitle(f.name.replace(/\.[^.]+$/, ''), '').slice(0, 40));
      setStatus('');
      setStep(2);
    } catch {
      setStatus('Bu görsel açılamadı. JPG, PNG veya WebP dene.');
    }
  };
  const rotate = () => {
    if (!img) return;
    const r = rotate90(img);
    setImg(r);
    toCanvas(r).toBlob((b) => b && setSrcUrl(URL.createObjectURL(b)), 'image/jpeg', 0.9);
    setFocus({ x: 1 - focus.y, y: focus.x });
  };

  const chooseLevel = (id: LevelId) => {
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
  };
  const recColors = method === 'illustration' ? illustrationColorsFor(longSide) : method === 'natural' ? naturalColorsFor(longSide) : LEVELS.find((l) => l.id === levelId)!.colors;
  // Hazır illüstrasyon yeniden illüstrasyona dönüştürülmez: Sanatsal seçiliyse Doğal Piksel çalışır
  const effective = (m: Method): Method => (m === 'illustration' && isIllus ? 'natural' : m);
  const name = title.trim() || 'Bize Özel Bir Anı';

  const optsFor = (kind: 'color' | 'monochrome', ls: number, id: string, m0: Method = method, nColors = colors) => {
    const m = effective(m0);
    const collection = kind === 'color' ? (personalCol ? 'bize-ozel' : 'sanat') : personalCol ? 'm-bize-ozel' : 'm-sanat';
    if (m === 'natural')
      return { id, title: name, collection, crop: crop!, longSide: ls, colors: nColors, cleanup, symbolSet, natural: true };
    if (m === 'illustration')
      return { id, title: name, collection, crop: crop!, longSide: ls, colors: nColors, style, symbolSet, illustration: true };
    const base = { id, title: name, collection, crop: crop!, longSide: ls, profile };
    if (kind === 'color')
      return { ...base, colors: nColors, method: adv.method, contrast: PROFILES[profile].color.contrast + adv.contrast, saturation: PROFILES[profile].color.saturation + adv.saturation, dither: adv.dither,
        ...(adv.smooth !== null ? { smooth: adv.smooth } : {}), ...(adv.minRegion !== null ? { minRegion: adv.minRegion } : {}) };
    return { ...base, symbolSet, contrast: adv.contrast, dither: adv.monoDither, invert: adv.invert, ...(adv.mapping ? { mapping: adv.mapping } : {}), ...(adv.smooth !== null ? { smooth: adv.smooth } : {}) };
  };

  const run = async () => {
    if (!img || !crop || !worker.current) return;
    const my = ++runId.current;
    worker.current.cancel();
    setCompare(null); setSaved(null);
    const id = 'u-' + Date.now().toString(36);
    const out: typeof res = {};
    const kinds: ('color' | 'monochrome')[] = which === 'both' ? ['color', 'monochrome'] : which === 'color' ? ['color'] : ['monochrome'];
    try {
      for (let k = 0; k < kinds.length; k++) {
        const kind = kinds[k];
        setBusy({ f: k / kinds.length, stage: 'Başlıyor' });
        const r = await worker.current.run(kind, img, optsFor(kind, longSide, id + (kind === 'color' ? '-c' : '-m')), (f, stage) => {
          if (runId.current === my) setBusy({ f: (k + f) / kinds.length, stage: `${kind === 'color' ? 'Renkli' : 'Siyah-beyaz'}: ${stage}` });
        });
        if (runId.current !== my) return;
        out[kind === 'color' ? 'color' : 'mono'] = r;
        setRes({ ...out });
      }
      setBusy(null);
      setStatus('');
    } catch (e) {
      if (runId.current === my) { setBusy(null); setStatus((e as Error).message === 'İptal edildi' ? 'İptal edildi.' : 'Hata: ' + (e as Error).message); }
    }
  };
  const cancel = () => { runId.current++; worker.current?.cancel(); setBusy(null); setStatus('İptal edildi.'); };

  // Önizleme adımında, ayar değişince (gecikmeli) yeniden dönüştür — önceki iş iptal edilir
  useEffect(() => {
    if (!img || step !== 5) return;
    const h = setTimeout(() => void run(), 350);
    return () => clearTimeout(h);
  }, [img, step, which, method, style, profile, longSide, colors, symbolSet, adv, crop, title, personalCol, cleanup, isIllus]); // eslint-disable-line
  useEffect(() => { setResKind(which === 'mono' ? 'mono' : 'color'); }, [which]);

  const runCompare = async (jobs: { ls: number; m: Method; colors: number; label: string }[]) => {
    if (!img || !crop || !worker.current) return;
    const kind: 'color' | 'monochrome' = which === 'mono' ? 'monochrome' : 'color';
    const my = ++runId.current;
    worker.current.cancel();
    const out: NonNullable<typeof compare> = [];
    try {
      for (const [k, j] of jobs.entries()) {
        const r = await worker.current.run(kind, img, optsFor(kind, j.ls, 'cmp-' + k, j.m, j.colors), (f, stage) => runId.current === my && setBusy({ f: (k + f) / jobs.length, stage: `${j.label}: ${stage}` }));
        if (runId.current !== my) return;
        out.push({ ls: j.ls, r, label: j.label, c: renderFinalCanvas(r.template, undefined, kind === 'color' ? 400 : 2 * Math.max(r.template.width, r.template.height), false, kind === 'color' ? 1 : 2) });
        setCompare([...out]);
      }
      setBusy(null);
    } catch { setBusy(null); }
  };
  const compareResolutions = () => runCompare(method === 'illustration'
    ? ILLUSTRATION_PRESETS.map((p) => ({ ls: p.longSide, m: 'illustration' as Method, colors: p.colors, label: `${p.label} · ${p.colors} renk` }))
    : method === 'natural'
      ? NATURAL_PRESETS.map((p) => ({ ls: p.longSide, m: 'natural' as Method, colors: p.colors, label: `${p.label} · en fazla ${p.colors} renk` }))
      : [120, 200, 300, 400].map((ls) => ({ ls, m: 'photo' as Method, colors, label: `${ls} hücre` })));
  // Aynı fotoğraf, iki yöntem: illüstrasyon (seçili boyut) ↔ doğrudan (aynı boyut) ↔ doğrudan 120.000 hücre
  const compareMethods = () => runCompare([
    { ls: longSide, m: 'illustration', colors, label: `İllüstrasyon · ${colors} renk` },
    { ls: longSide, m: 'photo', colors, label: `Doğrudan, aynı boyut · ${colors} renk` },
    { ls: 400, m: 'photo', colors: 80, label: 'Doğrudan Ekstrem · 80 renk' },
  ]);
  const compareEngines = () => runCompare([
    { ls: longSide, m: 'natural', colors, label: `Doğal Piksel · en fazla ${colors} renk` },
    { ls: longSide, m: 'photo', colors, label: `Klasik · ${colors} renk` },
    { ls: longSide, m: 'illustration', colors, label: isIllus ? 'Sanatsal (hazır illüstrasyon: uygulanmadı)' : `Sanatsal · ${colors} renk` },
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
    const pm = (t: Template) => (sectionsAvailable(t.width, t.height) ? { playMode } : {});
    if (c) ts.push({ ...c, ...extra, ...pm(c), difficulty: lvl, title: name, ...(m ? { twinId: m.id } : {}) });
    if (m) ts.push({ ...m, ...extra, ...pm(m), difficulty: lvl, title: name, ...(c ? { twinId: c.id } : {}) });
    return ts;
  };
  const save = async () => {
    const ts = finished();
    for (const t of ts) await saveCustomTemplate(t);
    await refreshCustom();
    setSaved(ts.map((t) => t.id));
    setStatus('Bu cihaza kaydedildi. Bize Özel’de ve ilgili dünyada görünür.');
    return ts;
  };
  const startPainting = async () => {
    const ts = saved ? saved : (await save()).map((t) => t.id);
    if (ts[0] && !unlock) go('boya/' + encodeURIComponent(ts[0]));
  };
  const exportPack = async () => {
    const pass = prompt('Paketi parola ile korumak ister misin? (Boş bırakırsan şifresiz olur)') || undefined;
    const text = await createPack({ name: name || 'Anılarımız', templates: finished() }, pass);
    downloadBlob(new Blob([text], { type: 'application/json' }), `${slug(name || 'paket')}.renkli.json`);
    setStatus(pass ? 'Şifreli paket indirildi. Parolayı ayrı bir kanaldan ilet.' : 'Paket indirildi.');
  };

  // Önizleme tuvalleri (oyun motorunun çiziciyle)
  const colorCanvas = useMemo(() => (res.color ? renderFinalCanvas(res.color.template, undefined, 900, false, 1) : null), [res.color]);
  const illImage = res.color?.illustration ?? res.mono?.illustration;
  const illCanvas = useMemo(() => (illImage ? imageCanvas(illImage) : null), [illImage]);
  const monoFar = useMemo(() => {
    const t = res.mono?.template;
    if (!t) return null;
    // Uzak görünüm = oyun motorunun genel görünümü (hücre 5 px'ten küçükse gerçek ekran tonu)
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
    if (!srcCanvasFull || !crop) return null;
    const c = document.createElement('canvas');
    const k = Math.min(1, 900 / Math.max(crop.w, crop.h));
    c.width = Math.round(crop.w * k); c.height = Math.round(crop.h * k);
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high';
    g.drawImage(srcCanvasFull, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height);
    return c;
  }, [srcCanvasFull, crop]);
  const exColor = useMemo(() => (step === 3 ? sample(srcCanvasFull, crop, false) : ''), [step, srcCanvasFull, crop]);
  const exMono = useMemo(() => (step === 3 ? sample(srcCanvasFull, crop, true) : ''), [step, srcCanvasFull, crop]);

  // Kırpma alanını sürükleme
  const dragRef = useRef<{ x: number; y: number; fx: number; fy: number } | null>(null);
  const onCropDown = (e: React.PointerEvent<HTMLDivElement>) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); dragRef.current = { x: e.clientX, y: e.clientY, fx: focus.x, fy: focus.y }; };
  const onCropMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setFocus({ x: Math.max(0, Math.min(1, d.fx + (e.clientX - d.x) / r.width)), y: Math.max(0, Math.min(1, d.fy + (e.clientY - d.y) / r.height)) });
  };

  const cc = (() => { const t = res.color?.template ?? res.mono?.template; return t ? cellCounts(t) : null; })();
  const big = res.color?.template ? sectionsAvailable(res.color.template.width, res.color.template.height) : res.mono?.template ? sectionsAvailable(res.mono.template.width, res.mono.template.height) : longSide >= 120;
  const customs = allTemplates().filter((t) => t.custom);
  const cellsFor = (ls: number) => { if (!crop) return ls * ls * 0.75; const g = gridSize(crop.w, crop.h, ls); return g.w * g.h; };
  const ready = !!(res.color || res.mono) && !busy;

  const head = (
    <>
      <TopBar title="Atölye" sub={step === 1 ? 'Fotoğraftan boyama' : `${step}. adım / 5 · ${STEP_TITLES[step - 1]}`}
        onBack={step > 1 ? () => { if (step === 2) { setStep(1); } else setStep(step - 1); } : undefined} />
      {step > 1 && <div className="wizard-steps" aria-hidden>{[1, 2, 3, 4, 5].map((k) => <i key={k} className={k <= step ? 'on' : ''} />)}</div>}
    </>
  );

  return (
    <div className={'page workshop' + (step > 1 && !typing ? ' wizard-page' : '')}>
      {head}
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/*" hidden aria-label="Fotoğraf dosyası" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onFile(f); }} />

      {step === 1 && (
        <>
          <button className="dropzone" onClick={() => file.current?.click()}>
            <img className="art" src={art.photo()} alt="" />
            <b>Fotoğraf seç</b>
            <span>Galeriden bir fotoğraf ya da çizim seç; birkaç adımda boyamaya dönüşsün.</span>
          </button>
          {status && <p className="muted small" role="status" style={{ marginTop: 10 }}>{status}</p>}
          <div className="notice" style={{ marginTop: 14 }}><Icon name="shield" /><span>Fotoğrafın cihazından çıkmaz: dönüşüm bu cihazda yapılır, hiçbir yere yüklenmez. Yapay zekâ kullanılmaz.</span></div>
          {img && <button className="btn soft block" style={{ marginTop: 14 }} onClick={() => setStep(2)}><Icon name="crop" /> Seçili fotoğrafla devam et</button>}
          {customs.length > 0 && (
            <section className="section my-works">
              <SectionHead title="Kişisel eserlerin" more="Bize Özel" onMore={() => go('surprizler')} />
              <div className="grid-cards">{customs.slice(0, 8).map((t) => <TemplateCard key={t.id} t={t} p={progress.get(t.id)} />)}</div>
            </section>
          )}
        </>
      )}

      {step === 2 && img && crop && (
        <>
          <div className="wizard-head"><h2>Kadrajı ayarla</h2><p>Çerçeveyi sürükleyerek taşı; yakınlaştırarak odakla.</p></div>
          <div className="wizard-body">
            <div className="crop-stage">
              <div className="crop-box" onPointerDown={onCropDown} onPointerMove={onCropMove} onPointerUp={() => (dragRef.current = null)} onPointerCancel={() => (dragRef.current = null)}>
                <img src={srcUrl} alt="Seçilen fotoğraf" draggable={false} />
                <div className="crop-rect" style={{ left: `${(crop.x / img.width) * 100}%`, top: `${(crop.y / img.height) * 100}%`, width: `${(crop.w / img.width) * 100}%`, height: `${(crop.h / img.height) * 100}%` }} />
              </div>
            </div>
            <div className="edit-tools">
              <Chips label="Kırpma oranı" value={String(aspect)} onChange={(v) => setAspect(v === 'null' ? null : Number(v))} options={ASPECTS.map(([l, a]) => [String(a), l] as [string, string])} />
              <button className="icon-btn" onClick={rotate} aria-label="Döndür"><Icon name="rotate" /></button>
            </div>
            <Slider label="Yakınlaştır" value={zoom} min={1} max={4} step={0.05} onChange={setZoom} fmt={(v) => v.toFixed(1) + '×'} />
            <button className="btn ghost small" onClick={() => file.current?.click()}><Icon name="image" /> Başka fotoğraf seç</button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <div className="wizard-head"><h2>Nasıl boyamak istersin?</h2><p>İkisini birden seçersen aynı anı iki ayrı eser olur.</p></div>
          <div className="wizard-body kind-grid">
            <button className={'kind-card' + (which === 'color' ? ' on' : '')} onClick={() => setWhich('color')} aria-pressed={which === 'color'}>
              <span className="ex">{exColor ? <img src={exColor} alt="" /> : null}</span>
              <span><b>Renkli</b><small>Numaralı karelere renkleri yerleştir.</small></span>
            </button>
            <button className={'kind-card' + (which === 'mono' ? ' on' : '')} onClick={() => setWhich('mono')} aria-pressed={which === 'mono'}>
              <span className="ex">{exMono ? <img src={exMono} alt="" /> : null}</span>
              <span><b>Siyah-beyaz</b><small>Mürekkep sembolleriyle gravür gibi.</small></span>
            </button>
            <button className={'kind-card wide' + (which === 'both' ? ' on' : '')} onClick={() => setWhich('both')} aria-pressed={which === 'both'}>
              <span><b>İkisi birden</b><small>Renkli ve siyah-beyaz iki ayrı boyama.</small></span>
            </button>
          </div>
        </>
      )}

      {step === 4 && (
        <>
          <div className="wizard-head"><h2>Ne kadar ayrıntılı olsun?</h2><p>Süreler tahminidir; kişiden kişiye değişir.</p></div>
          <div className="wizard-body level-list" role="radiogroup" aria-label="Zorluk">
            {LEVELS.map((l, k) => {
              const cells = cellsFor(l.longSide);
              return (
                <button key={l.id} className={'level' + (levelId === l.id ? ' on' : '')} role="radio" aria-checked={levelId === l.id} onClick={() => chooseLevel(l.id)}>
                  <span className="dots" aria-hidden>{Array.from({ length: 16 }, (_, i) => <i key={i} className={i < Math.ceil(((k + 1) / 7) * 16) ? 'on' : ''} />)}</span>
                  <span><b>{l.name}</b><small>{LEVEL_TEXT[l.id]}{l.sections ? ' Dört bölüm hâlinde.' : ''}</small></span>
                  <span className="time">{timeRange(cells)}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {step === 5 && (
        <>
          <div className="wizard-head"><h2>Önizleme</h2><p>Beğenmezsen bir önceki adıma dönüp zorluğu değiştirebilirsin.</p></div>
          <div className="wizard-body" data-results={[res.color && 'color', res.mono && 'mono'].filter(Boolean).join(',')} data-busy={busy ? '1' : undefined}>
            {busy && (
              <div className="card progress-card" role="status">
                <div className="bar"><i style={{ ['--p' as string]: `${Math.round(busy.f * 100)}%` }} /></div>
                <div className="row"><span className="tiny muted">{busy.stage} · %{Math.round(busy.f * 100)}</span><button className="btn small soft" onClick={cancel}>İptal</button></div>
              </div>
            )}
            <div className="ws-preview">
            {which === 'both' && <Segmented block label="Önizlenen tür" value={resKind} onChange={(v) => setResKind(v)} options={[['color', 'Renkli'], ['mono', 'Siyah-beyaz']]} className="compare-toggle" />}
            {(resKind === 'color' ? res.color : res.mono) && (
              <div className="section" style={{ marginTop: 12 }}>
                <Segmented block label="Karşılaştır" value={view} onChange={(v) => setView(v)} options={[['photo', 'Fotoğraf'], ['art', 'Boyama']]} />
                <div style={{ marginTop: 10 }}>
                  {view === 'photo' ? <CanvasBox canvas={srcCanvas} label="1 · Orijinal fotoğraf" />
                    : resKind === 'color' ? <CanvasBox canvas={colorCanvas} label="3 · Boyama şablonu (tamamlanınca)" />
                      : monoView === 'uzak' ? <CanvasBox canvas={monoFar} label="Tamamlanınca, uzaktan" /> : <CanvasBox canvas={monoNear} label="Yakından: gerçek semboller" />}
                </div>
                {resKind === 'mono' && view === 'art' && <div style={{ marginTop: 8 }}><Segmented label="Siyah-beyaz görünüm" value={monoView} onChange={(v) => setMonoView(v)} options={[['uzak', 'Uzaktan'], ['yakin', 'Yakından']]} /></div>}
              </div>
            )}

            </div>
            <div className="ws-settings">
            <div className="card pad section">
              <div className="field"><label htmlFor="ws-title">Eserin adı</label><input id="ws-title" type="text" value={title} placeholder="Bize Özel Bir Anı" onChange={(e) => setTitle(e.target.value)} maxLength={60} /></div>
              <label className="item check" style={{ display: 'flex' }}><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> <span><b>Gizemli eser</b><br /><small className="muted">Bitene kadar resim ve ad görünmez; kartı mühürlüdür.</small></span></label>
              <label className="item check" style={{ display: 'flex' }}><input type="checkbox" checked={personalCol} onChange={(e) => setPersonalCol(e.target.checked)} /> <span>Bize Özel’e ekle</span></label>
              <details className="adv">
                <summary>Kişisel dokunuşlar <Icon name="chevronDown" /></summary>
                <div className="adv-body">
                  <div className="field"><label htmlFor="ws-msg">Tamamlanınca açılacak not</label><textarea id="ws-msg" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Kendi notunu yaz" /></div>
                  <div className="field"><label htmlFor="ws-date">Şu tarihte açılsın (isteğe bağlı)</label><input id="ws-date" type="date" value={unlock} onChange={(e) => setUnlock(e.target.value)} /></div>
                </div>
              </details>
            </div>

            <details className="adv">
              <summary>Gelişmiş ayarlar <Icon name="chevronDown" /></summary>
              <div className="adv-body">
                {cc && (
                  <div className="stats">
                    <span>{(res.color?.template ?? res.mono?.template)!.width}×{(res.color?.template ?? res.mono?.template)!.height}</span>
                    <span>Toplam {cc.total.toLocaleString('tr-TR')} hücre</span>
                    {big && <span>Bölümler {cc.sections.map((n) => n.toLocaleString('tr-TR')).join(' · ')}</span>}
                    {res.color && <><span>{String(res.color.stats.colors)} renk</span><span>ΔE₀₀ {(res.color.stats.meanDeltaE as number).toFixed(1)}</span><span>{String(res.color.stats.singletons)} tekil hücre</span><span>{res.color.stats.ms} ms</span></>}
                    {res.mono && <><span>{SYMBOL_SYSTEMS[res.mono.template.kind === 'monochrome' ? res.mono.template.symbolSet : 'ton8'].name}</span><span>dağılım {(res.mono.stats.distribution as number[]).join('/')}</span></>}
                  </div>
                )}
                <h4>Dönüştürme motoru</h4>
                <Segmented label="Dönüştürme motoru" value={method} onChange={chooseMethod} options={[['natural', 'Doğal Piksel — önerilen'], ['photo', 'Klasik'], ['illustration', 'Sanatsal — deneysel']]} className="scroll" />
                <p className="tiny muted" style={{ marginTop: 6 }}>
                  {method === 'natural' ? 'Kaynağa sadık: alan ortalamasıyla küçültme ve Lab renk uzayında renk azaltma; yüz ve ayrıntılar değiştirilmez.'
                    : method === 'photo' ? 'Önceki doğrudan dönüştürme motoru: profiller ve ince ayarlarla.' : 'Deneysel iki aşamalı illüstrasyon motoru; yüz hatlarını değiştirebilir. Yapay zekâ değildir.'}
                </p>
                {method === 'illustration' && isIllus && <p className="tiny">Bu görsel zaten illüstrasyon gibi görünüyor: Doğal Piksel kullanılır.</p>}
                {method === 'natural' && (
                  <>
                    <h4>Önerilen boyutlar</h4>
                    <div className="chips wrap">{NATURAL_PRESETS.map((p) => <button key={p.id} className={'chip' + (longSide === p.longSide && colors === p.colors ? ' on' : '')} onClick={() => choosePreset(p)}>{p.label}<small>en fazla {p.colors} renk</small></button>)}</div>
                    <h4>Tekil hücre temizliği</h4>
                    <Segmented label="Tekil hücre temizliği" value={cleanup} onChange={(v) => setCleanup(v)} options={[['off', 'Kapalı (önerilen)'], ['light', 'Hafif']]} />
                    <p className="tiny muted" style={{ marginTop: 6 }}>Hafif: yalnız gözle neredeyse ayırt edilemeyen (ΔE₀₀ &lt; 4) tekil hücreler komşusuna katılır.</p>
                  </>
                )}
                {method === 'illustration' && (
                  <>
                    <h4>İllüstrasyon tarzı</h4>
                    <div className="profile-grid">{Object.values(STYLES).map((p) => <button key={p.id} className={'profile' + (style === p.id ? ' on' : '')} onClick={() => setStyle(p.id)}><b>{p.name}</b><small>{p.description}</small></button>)}</div>
                    <h4>Önerilen boyutlar</h4>
                    <div className="chips wrap">{ILLUSTRATION_PRESETS.map((p) => <button key={p.id} className={'chip' + (longSide === p.longSide && colors === p.colors ? ' on' : '')} onClick={() => choosePreset(p)}>{p.label}<small>{p.range}</small></button>)}</div>
                  </>
                )}
                {method === 'photo' && (
                  <>
                    <h4>Dönüştürme profili</h4>
                    <div className="profile-grid">{Object.values(PROFILES).map((p) => <button key={p.id} className={'profile' + (profile === p.id ? ' on' : '')} onClick={() => setProfile(p.id)}><b>{p.name}</b><small>{p.description}</small></button>)}</div>
                  </>
                )}
                <h4>Çözünürlük ve renk</h4>
                <Slider label="Çözünürlük (uzun kenar)" value={longSide} min={16} max={MAX_LONG_SIDE} step={4} onChange={(v) => { setLongSide(v); setLevelId(levelFor(v).id); }} fmt={(v) => `${v} hücre`} />
                {which !== 'mono' && <Slider label={method === 'natural' ? 'Renk sayısı (en fazla)' : 'Renk sayısı'} value={colors} min={4} max={MAX_COLORS} onChange={setColors} fmt={(v) => `${v} (öneri ${recColors.join('–')})`} />}
                {which !== 'color' && (
                  <div className="field"><label htmlFor="ws-sym">Sembol sistemi</label>
                    <select id="ws-sym" value={symbolSet} onChange={(e) => setSymbolSet(e.target.value)}>
                      {[...MODERN_SYSTEMS, ...Object.keys(SYMBOL_SYSTEMS).filter((k) => !MODERN_SYSTEMS.includes(k))].map((k) => <option key={k} value={k}>{SYMBOL_SYSTEMS[k].name} — {SYMBOL_SYSTEMS[k].description}</option>)}
                    </select>
                  </div>
                )}
                {big && (
                  <><h4>Oyun biçimi</h4><Segmented label="Oyun biçimi" value={playMode} onChange={(v) => setPlayMode(v)} options={[['sections', 'Bölüm Bölüm (önerilen)'], ['whole', 'Tüm Resim']]} /></>
                )}
                {method === 'photo' && (
                  <>
                    <h4>İnce ayarlar</h4>
                    <Slider label="Kontrast" value={adv.contrast} min={-0.4} max={0.5} step={0.02} onChange={(v) => setAdv({ ...adv, contrast: v })} fmt={(v) => v.toFixed(2)} />
                    {which !== 'mono' && <Slider label="Canlılık" value={adv.saturation} min={-0.4} max={0.4} step={0.02} onChange={(v) => setAdv({ ...adv, saturation: v })} fmt={(v) => v.toFixed(2)} />}
                    <Slider label="Kenar koruyan yumuşatma" value={adv.smooth ?? PROFILES[profile].color.smooth} min={0} max={1} step={0.05} onChange={(v) => setAdv({ ...adv, smooth: v })} fmt={(v) => v.toFixed(2)} />
                    {which !== 'mono' && (
                      <>
                        <Slider label="Küçük alan temizliği" value={adv.minRegion ?? PROFILES[profile].color.minRegion} min={1} max={8} onChange={(v) => setAdv({ ...adv, minRegion: v })} fmt={(v) => (v === 1 ? 'kapalı' : `< ${v} hücre`)} />
                        <Slider label="Titreşim (dither)" value={adv.dither} min={0} max={1} step={0.1} onChange={(v) => setAdv({ ...adv, dither: v })} fmt={(v) => (v ? v.toFixed(1) : 'kapalı')} />
                        <div className="field"><label htmlFor="ws-q">Renk azaltma</label>
                          <select id="ws-q" value={adv.method} onChange={(e) => setAdv({ ...adv, method: e.target.value })}><option value="kmeans">K-Means++ (Oklab) — önerilen</option><option value="mediancut">Median Cut (Oklab)</option></select>
                        </div>
                      </>
                    )}
                    {which !== 'color' && (
                      <>
                        <div className="field"><label htmlFor="ws-map">Ton eşleme</label>
                          <select id="ws-map" value={adv.mapping ?? PROFILES[profile].mono.mapping} onChange={(e) => setAdv({ ...adv, mapping: e.target.value })}><option value="tone">Gerçek sembol tonu (önerilen)</option><option value="equalize">Histogram eşitleme</option><option value="uniform">Doğrusal</option></select>
                        </div>
                        <div className="field"><label htmlFor="ws-md">Titreşim</label>
                          <select id="ws-md" value={adv.monoDither} onChange={(e) => setAdv({ ...adv, monoDither: e.target.value })}><option value="none">Kapalı (temiz alanlar)</option><option value="ordered">Sıralı (Bayer)</option><option value="diffusion">Hata dağıtma</option></select>
                        </div>
                        <label className="check"><input type="checkbox" checked={adv.invert} onChange={(e) => setAdv({ ...adv, invert: e.target.checked })} /> Negatif</label>
                      </>
                    )}
                  </>
                )}
                <h4>Karşılaştır</h4>
                <div className="chips wrap">
                  <button className="chip" onClick={compareResolutions} disabled={!!busy}>Boyutları karşılaştır</button>
                  <button className="chip" onClick={compareEngines} disabled={!!busy}>Motorları karşılaştır</button>
                  {method === 'illustration' && <button className="chip" onClick={compareMethods} disabled={!!busy}>Yöntemleri karşılaştır</button>}
                </div>
                {illCanvas && <div style={{ marginTop: 10 }}><CanvasBox canvas={illCanvas} label="2 · Sadeleştirilmiş illüstrasyon" /></div>}
                {compare && (
                  <div className="res-grid">
                    {compare.map((x, k) => <div key={k}><CanvasBox canvas={x.c} label={`${x.label ?? x.ls + ' hücre'} · ${(x.r.template.width * x.r.template.height).toLocaleString('tr-TR')} hücre · ${x.r.stats.ms} ms`} /></div>)}
                  </div>
                )}
              </div>
            </details>

            <div className="chips wrap section" style={{ marginTop: 16 }}>
              <button className="chip" disabled={!ready} onClick={() => void save()}><Icon name="check" /> {saved ? 'Bu cihaza kaydedildi' : 'Bu cihaza kaydet'}</button>
              <button className="chip" disabled={!ready} onClick={exportPack}><Icon name="gift" /> Paket olarak indir</button>
            </div>
            {status && <p className="muted small" role="status" style={{ marginTop: 10 }}>{status}</p>}
            </div>
          </div>
        </>
      )}

      {step > 1 && !typing && (
        <div className="wizard-foot">
          <button className="btn soft" onClick={() => setStep(step - 1)}><Icon name="back" /> Geri</button>
          {step < 5
            ? <button className="btn primary" disabled={!img} onClick={() => setStep(step + 1)}>İleri</button>
            : <button className="btn primary" disabled={!ready} onClick={() => void startPainting()}><Icon name="brush" /> {unlock ? 'Kaydet' : 'Boyamaya başla'}</button>}
        </div>
      )}
    </div>
  );
}
