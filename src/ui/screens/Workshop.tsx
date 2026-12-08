/**
 * Atölye: fotoğraftan boyama şablonu üretme paneli (yönetici paneli çekirdeği).
 * Tüm işlem cihazda yapılır; fotoğraf hiçbir sunucuya gönderilmez.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { COLLECTIONS } from '../../content/collections';
import type { Template } from '../../core/types';
import { convertToColor, DEFAULT_COLOR_OPTIONS, type ColorOptions } from '../../imaging/colorPipeline';
import { coverCrop, type RgbaImage } from '../../imaging/image';
import { convertToMono, DEFAULT_MONO_OPTIONS, type MonoOptions } from '../../imaging/monoPipeline';
import { SYMBOL_SYSTEMS } from '../../modes/mono/symbols';
import { renderFinalCanvas } from '../../engine/export';
import { saveCustomTemplate } from '../../storage/db';
import { createPack } from '../../storage/pack';
import { Icon } from '../components/Icon';
import { back, go } from '../router';
import { useApp } from '../store';
import { downloadBlob, slug } from '../util';
import { DIFFICULTY_LABEL } from '../../core/codec';

type Which = 'color' | 'mono' | 'both';
const ASPECTS: [string, number | null][] = [['Orijinal', null], ['Kare', 1], ['3:4', 3 / 4], ['4:3', 4 / 3], ['9:16', 9 / 16]];

/** Fotoğrafı en fazla 1024 px uzun kenara küçültüp RGBA verisini alır (tarayıcının yüksek kaliteli ölçekleyicisiyle). */
async function loadImage(file: File): Promise<RgbaImage> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions).catch(async () => {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    return img;
  });
  const w0 = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width;
  const h0 = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height;
  const k = Math.min(1, 1024 / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k);
  c.height = Math.round(h0 * k);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  return { width: c.width, height: c.height, data: d.data };
}

function Slider({ label, value, min, max, step = 1, onChange, fmt }: { label: string; value: number; min: number; max: number; step?: number; onChange(v: number): void; fmt?: (v: number) => string }) {
  return (
    <div className="field">
      <label>{label}<span>{fmt ? fmt(value) : value}</span></label>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

export function Workshop() {
  const { refreshCustom } = useApp();
  const [img, setImg] = useState<RgbaImage | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [which, setWhich] = useState<Which>('both');
  const [aspect, setAspect] = useState<number | null>(null);
  const [co, setCo] = useState<ColorOptions>({ ...DEFAULT_COLOR_OPTIONS, longSide: 48, colors: 18 });
  const [mo, setMo] = useState<MonoOptions>({ ...DEFAULT_MONO_OPTIONS, longSide: 56 });
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [unlock, setUnlock] = useState('');
  const [hidden, setHidden] = useState(true);
  const [personalCol, setPersonalCol] = useState(true);
  const [result, setResult] = useState<{ color?: ReturnType<typeof convertToColor>; mono?: ReturnType<typeof convertToMono> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const onFile = async (f: File) => {
    setBusy(true);
    try {
      const im = await loadImage(f);
      setImg(im);
      setSrcUrl(URL.createObjectURL(f));
      setResult(null);
      if (!title) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, 40));
    } catch {
      setStatus('Bu görsel açılamadı. JPG, PNG veya WebP deneyin (iPhone HEIC fotoğrafları Safari\'de genelde otomatik dönüşür).');
    }
    setBusy(false);
  };

  const run = () => {
    if (!img) return;
    setBusy(true);
    setTimeout(() => {
      const id = 'u-' + Date.now().toString(36);
      const crop = aspect ? coverCrop(img.width, img.height, aspect) : undefined;
      const base = { title: title || 'Anı', crop };
      const r: typeof result = {};
      if (which !== 'mono') r.color = convertToColor(img, { ...co, ...base, id: id + '-c', collection: personalCol ? 'bize-ozel' : 'sanat' });
      if (which !== 'color') r.mono = convertToMono(img, { ...mo, ...base, id: id + '-m', collection: personalCol ? 'm-bize-ozel' : 'm-sanat' });
      setResult(r);
      setBusy(false);
      setStatus('');
    }, 30);
  };

  // Ayar değişince otomatik önizleme (kısa gecikmeyle)
  useEffect(() => {
    if (!img) return;
    const h = setTimeout(run, 250);
    return () => clearTimeout(h);
  }, [img, which, aspect, co, mo]); // eslint-disable-line

  const finished = (): Template[] => {
    if (!result) return [];
    const extra = {
      ...(message ? { revealMessage: message } : {}),
      ...(unlock ? { unlockDate: unlock } : {}),
      ...(hidden ? { hidden: true } : {}),
      mysteryTitle: hidden ? 'Bize Özel Bir Anı' : undefined,
      custom: true,
    };
    const ts: Template[] = [];
    if (result.color) ts.push({ ...result.color.template, ...extra, title: title || 'Anı', ...(result.mono ? { twinId: result.mono.template.id } : {}) });
    if (result.mono) ts.push({ ...result.mono.template, ...extra, title: title || 'Anı', ...(result.color ? { twinId: result.color.template.id } : {}) });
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

  return (
    <div className="page">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back()} aria-label="Geri"><Icon name="back" /></button>
        <div className="title"><h1>Atölye</h1><div className="sub">Fotoğraftan gizemli boyama üret</div></div>
      </div>
      <div className="notice"><Icon name="lock" className="" /> Fotoğraflar yalnızca bu cihazda işlenir; hiçbir yere yüklenmez.</div>

      <div className="two-col section">
        <div className="card" style={{ padding: 18 }}>
          <button className="btn primary" style={{ width: '100%' }} onClick={() => file.current?.click()} disabled={busy}>
            <Icon name="image" /> {img ? 'Başka fotoğraf seç' : 'Fotoğraf seç'}
          </button>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/*" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          {srcUrl && <img src={srcUrl} alt="" style={{ marginTop: 12, borderRadius: 12, maxHeight: 180, objectFit: 'contain', width: '100%' }} />}

          <div className="section" style={{ marginTop: 16 }}>
            <div className="segmented" style={{ marginBottom: 14 }}>
              {([['color', 'Renkli'], ['mono', 'Monokrom'], ['both', 'İkisi']] as [Which, string][]).map(([k, l]) => (
                <button key={k} className={which === k ? 'on' : ''} onClick={() => setWhich(k)}>{l}</button>
              ))}
            </div>
            <div className="field">
              <label>Kırpma</label>
              <div className="segmented">{ASPECTS.map(([l, a]) => <button key={l} className={aspect === a ? 'on' : ''} onClick={() => setAspect(a)}>{l}</button>)}</div>
            </div>
            {which !== 'mono' && (
              <>
                <h3 className="serif" style={{ margin: '8px 0 10px' }}>Renkli şablon</h3>
                <Slider label="Çözünürlük (uzun kenar)" value={co.longSide} min={16} max={120} onChange={(v) => setCo({ ...co, longSide: v })} fmt={(v) => `${v} hücre`} />
                <Slider label="Renk sayısı" value={co.colors} min={4} max={36} onChange={(v) => setCo({ ...co, colors: v })} />
                <div className="field"><label>Yöntem</label>
                  <select value={co.method} onChange={(e) => setCo({ ...co, method: e.target.value as ColorOptions['method'] })}>
                    <option value="kmeans">K-Means (Lab) — önerilen</option>
                    <option value="mediancut">Median Cut (Lab)</option>
                  </select>
                </div>
                <Slider label="Kontrast" value={co.contrast} min={-0.5} max={0.8} step={0.05} onChange={(v) => setCo({ ...co, contrast: v })} fmt={(v) => v.toFixed(2)} />
                <Slider label="Canlılık" value={co.saturation} min={-0.5} max={0.8} step={0.05} onChange={(v) => setCo({ ...co, saturation: v })} fmt={(v) => v.toFixed(2)} />
                <Slider label="Küçük alan temizliği" value={co.minRegion} min={1} max={8} onChange={(v) => setCo({ ...co, minRegion: v })} fmt={(v) => (v === 1 ? 'kapalı' : `< ${v} hücre`)} />
                <Slider label="Titreşim (dither)" value={co.dither} min={0} max={1} step={0.1} onChange={(v) => setCo({ ...co, dither: v })} fmt={(v) => (v ? v.toFixed(1) : 'kapalı')} />
                <label className="item" style={{ display: 'flex', justifyContent: 'space-between', margin: '6px 0 14px' }}>
                  <span>Yüz/ten tonlarını koru</span>
                  <input type="checkbox" className="switch" checked={co.skinBoost} onChange={(e) => setCo({ ...co, skinBoost: e.target.checked })} />
                </label>
              </>
            )}
            {which !== 'color' && (
              <>
                <h3 className="serif" style={{ margin: '8px 0 10px' }}>Monokrom şablon</h3>
                <Slider label="Çözünürlük (uzun kenar)" value={mo.longSide} min={20} max={120} onChange={(v) => setMo({ ...mo, longSide: v })} fmt={(v) => `${v} hücre`} />
                <div className="field"><label>Sembol sistemi</label>
                  <select value={mo.symbolSet} onChange={(e) => setMo({ ...mo, symbolSet: e.target.value })}>
                    {Object.values(SYMBOL_SYSTEMS).map((s) => <option key={s.id} value={s.id}>{s.name} — {s.description}</option>)}
                  </select>
                </div>
                <div className="field"><label>Ton eşleme</label>
                  <select value={mo.mapping} onChange={(e) => setMo({ ...mo, mapping: e.target.value as MonoOptions['mapping'] })}>
                    <option value="equalize">Histogram eşitleme (önerilen)</option>
                    <option value="uniform">Doğrusal (yumuşak, açık)</option>
                    <option value="tone">Gerçek ton (açık, fotometrik)</option>
                  </select>
                </div>
                <div className="field"><label>Titreşim</label>
                  <select value={mo.dither} onChange={(e) => setMo({ ...mo, dither: e.target.value as MonoOptions['dither'] })}>
                    <option value="none">Kapalı (temiz alanlar)</option>
                    <option value="ordered">Sıralı (Bayer)</option>
                    <option value="diffusion">Hata dağıtma (Floyd–Steinberg)</option>
                  </select>
                </div>
                {mo.dither !== 'none' && <Slider label="Titreşim gücü" value={mo.ditherStrength} min={0.1} max={1} step={0.1} onChange={(v) => setMo({ ...mo, ditherStrength: v })} fmt={(v) => v.toFixed(1)} />}
                <Slider label="Kontrast" value={mo.contrast} min={-0.5} max={0.8} step={0.05} onChange={(v) => setMo({ ...mo, contrast: v })} fmt={(v) => v.toFixed(2)} />
                <Slider label="Parlaklık" value={mo.brightness} min={-0.6} max={0.6} step={0.05} onChange={(v) => setMo({ ...mo, brightness: v })} fmt={(v) => v.toFixed(2)} />
                <Slider label="Yerel kontrast (CLAHE)" value={mo.clahe} min={0} max={1} step={0.05} onChange={(v) => setMo({ ...mo, clahe: v })} fmt={(v) => v.toFixed(2)} />
                <Slider label="Keskinlik" value={mo.sharpen} min={0} max={1} step={0.05} onChange={(v) => setMo({ ...mo, sharpen: v })} fmt={(v) => v.toFixed(2)} />
                <label className="item" style={{ display: 'flex', justifyContent: 'space-between', margin: '6px 0 14px' }}>
                  <span>Negatif</span>
                  <input type="checkbox" className="switch" checked={mo.invert} onChange={(e) => setMo({ ...mo, invert: e.target.checked })} />
                </label>
              </>
            )}
          </div>
        </div>

        <div>
          {!img ? (
            <div className="card empty"><Icon name="image" /><p>Bir fotoğraf seç; renkli ve siyah-beyaz boyama önizlemeleri burada belirecek.</p></div>
          ) : (
            <>
              <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
                {result?.color && <ResultCard t={result.color.template} stats={[`${result.color.stats.colors} renk`, `ΔE₀₀ ${result.color.stats.meanDeltaE.toFixed(1)}`, `${result.color.stats.singletons} tekil hücre`]} />}
                {result?.mono && <ResultCard t={result.mono.template} stats={[`${result.mono.template.palette.length} sembol`, `dağılım ${result.mono.stats.distribution.join('/')}`, `${result.mono.stats.singletons} tekil`]} />}
                {busy && <div className="card empty">Hazırlanıyor…</div>}
              </div>
              <div className="card section" style={{ padding: 18 }}>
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
                  <button className="btn primary" disabled={!result || busy} onClick={save}><Icon name="check" /> Bu cihaza kaydet</button>
                  <button className="btn" disabled={!result || busy} onClick={exportPack}><Icon name="gift" /> Paket olarak indir</button>
                  <button className="btn soft" onClick={() => go('surprizler')}>Sürprizler</button>
                </div>
                {status && <p className="muted tiny">{status}</p>}
              </div>
              <p className="muted tiny">Koleksiyonlar: {COLLECTIONS.filter((c) => c.private).map((c) => c.name).join(', ')} — tamamlanana kadar önizlemesiz görünür.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ResultCard({ t, stats }: { t: Template; stats: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const canvas = useMemo(() => renderFinalCanvas(t, undefined, 720), [t]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    el.replaceChildren(canvas);
  }, [canvas]);
  return (
    <div className="card" style={{ padding: 14 }}>
      <b className="serif">{t.kind === 'color' ? 'Renkli Dünya' : 'Siyah Beyaz Dünya'}</b>
      <div className="preview-box" ref={ref} style={{ marginTop: 8 }} />
      <div className="stats">
        <span>{t.width}×{t.height}</span>
        {t.difficulty && <span>{DIFFICULTY_LABEL[t.difficulty]}</span>}
        {stats.map((s) => <span key={s}>{s}</span>)}
      </div>
    </div>
  );
}
