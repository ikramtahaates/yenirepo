/**
 * v0.8.0 eser önizlemesi. Kurallar `core/preview.ts`'de:
 *   tamamlanmış → gerçek sonuç · devam eden → soluk taban + boyanan hücreler ·
 *   başlanmamış → gri tonlu (renkli, mini, takvim) ya da çizgi (siyah-beyaz koleksiyon) ·
 *   gizemli → mühürlü kart (hiçbir hücre, ad ya da kişisel görsel gösterilmez).
 * Önizlemeler cihazda üretilir ve bellekte önbelleğe alınır; koleksiyonun başlanmamış eserleri tek bir
 * atlastan (çevrimdışı önbellekte) kesilir, her eser için dosya indirilmez.
 */
import { useEffect, useRef, useState } from 'react';
import { decodeBits, decodeTemplate, hexToRgb } from '../../core/codec';
import { BLANK, type Progress, type Template } from '../../core/types';
import { baseKind, cellLuma, previewKind, previewPixels, softGray, type PreviewKind } from '../../core/preview';
import { inkToGraySrgb } from '../../modes/mono/symbols';
import { ensureTemplate } from '../../content/registry';
import { SURPRISE_IDS } from '../../content/surprise';
import previews from '../../content/generated/previews.json';
import { cleanTitle } from '../../core/title';
export { cleanTitle };

const cache = new Map<string, string>();
const LIMIT = 400;
function remember(key: string, url: string) {
  cache.set(key, url);
  while (cache.size > LIMIT) cache.delete(cache.keys().next().value!);
  return url;
}

function pixelsToUrl(w: number, h: number, data: Uint8ClampedArray): string {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  return c.toDataURL();
}

// Koleksiyon atlası: ilk ihtiyaçta bir kez yüklenir
const ATLAS = previews as unknown as { atlas: string; items: Record<string, [number, number, number, number]> };
let atlasImg: Promise<HTMLImageElement> | null = null;
function loadAtlas() {
  if (!atlasImg) atlasImg = new Promise((ok, fail) => { const im = new Image(); im.onload = () => ok(im); im.onerror = fail; im.src = ATLAS.atlas; });
  return atlasImg;
}
async function atlasUrl(id: string): Promise<string | null> {
  const r = ATLAS.items[id];
  if (!r) return null;
  const key = 'atlas|' + id;
  const hit = cache.get(key);
  if (hit) return hit;
  const im = await loadAtlas();
  const c = document.createElement('canvas');
  c.width = r[2]; c.height = r[3];
  c.getContext('2d')!.drawImage(im, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
  return remember(key, c.toDataURL());
}

/** Başlanmamış eserin önizlemesi (gri ya da çizgi), hücreleri bellekte olan eserler için. */
function baseUrl(t: Template): string {
  const kind = baseKind(t);
  const key = `${kind}|${t.id}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const px = previewPixels(t, kind, 120);
  return remember(key, pixelsToUrl(px.w, px.h, px.data));
}

/** Tamamlanmış ya da devam eden eser (doğal çözünürlükte; CSS pikselli büyütür). */
function liveUrl(t: Template, p: Progress, done: boolean): string {
  const key = `${t.id}|${done ? 'final' : `${p.paintedCount}@${p.updatedAt}`}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const d = decodeTemplate(t);
  const painted = done ? null : decodeBits(p.painted, d.cells.length);
  const line = !done && baseKind(t) === 'line' ? previewPixels(t, 'line', 100000).data : null;
  const out = new Uint8ClampedArray(t.width * t.height * 4);
  for (let i = 0; i < d.cells.length; i++) {
    const v = d.cells[i];
    if (v === BLANK) continue;
    let rgb: [number, number, number];
    if (done || painted![i]) {
      if (t.kind === 'color') rgb = hexToRgb(t.palette[v].hex);
      else { const g = inkToGraySrgb(t.palette[v].ink); rgb = [g, g, g]; }
    } else if (line) rgb = [line[i * 4], line[i * 4 + 1], line[i * 4 + 2]];
    else { const g = Math.min(250, softGray(cellLuma(t, v)) + 14); rgb = [g, g, g]; }
    out.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
  }
  return remember(key, pixelsToUrl(t.width, t.height, out));
}

/** Gizemli mi: kişisel sürpriz, gizemli kişisel koleksiyon ya da seçilmiş sürpriz eser. */
export function isSealed(t: Template, mysteryIds?: ReadonlySet<string>): boolean {
  return !!t.hidden || !!mysteryIds?.has(t.id) || SURPRISE_IDS.has(t.id);
}

/** Kartta ve ekranlarda görünen ad: gizemli eserde gerçek ad bitene kadar görünmez. */
export function cardTitle(t: Template, p?: Progress, sealed = isSealed(t)): string {
  const fallback = t.custom ? 'Bize Özel Bir Anı' : 'Adsız eser';
  if (p?.completedAt) return cleanTitle(t.title, fallback);
  if (sealed) return t.custom ? cleanTitle(t.mysteryTitle, 'Bize Özel Bir Anı') : (t.mysteryTitle || 'Gizemli Eser');
  return cleanTitle(t.title, fallback);
}

/** Eski arayüz uyumu: tamamlanmamış gizemli eser için gizemli ad. */
export const displayTitle = (t: Template, p?: Progress) => cardTitle(t, p);

export function SealedArt() {
  return <span className="q" aria-hidden><span className="sealed-art"><i /></span></span>;
}

export function Thumb({ t, p, sealed, kind: forced }: { t: Template; p?: Progress; sealed?: boolean; kind?: PreviewKind }) {
  const kind = forced ?? previewKind(t, p, sealed ?? isSealed(t));
  const ref = useRef<HTMLImageElement>(null);
  const [ok, setOk] = useState(true);
  // Yalnız ekrana yaklaşınca üretilir (uzun listelerde açılış hızı ve bellek)
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near, kind]);
  useEffect(() => {
    const el = ref.current;
    if (!el || kind === 'sealed' || !near) return;
    let alive = true;
    const set = (u: string | null) => { if (alive && ref.current && u) { ref.current.src = u; setOk(true); } };
    const run = async () => {
      if (kind === 'gray' || kind === 'line') {
        if (t.lazy) { const u = await atlasUrl(t.id).catch(() => null); if (u) return set(u); }
        const full = t.lazy ? await ensureTemplate(t) : t;
        return set(baseUrl(full));
      }
      const full = t.lazy ? await ensureTemplate(t) : t;
      set(liveUrl(full, p!, kind === 'final'));
    };
    run().catch(() => alive && setOk(false));
    return () => { alive = false; };
  }, [t, p?.paintedCount, p?.updatedAt, p?.completedAt, kind, near]); // eslint-disable-line
  if (kind === 'sealed') return <SealedArt />;
  // pv-*: koyu temada gri/çizgi önizlemelerin kağıt beyazı yumuşatılır (styles.css)
  return <img ref={ref} className={'pv-' + kind} alt="" draggable={false} style={ok ? undefined : { visibility: 'hidden' }} />;
}

/** Önceki sürümle uyum: canvas'a gerek olmadan önizleme adresi (galeri paylaşımı vb.). */
export function previewUrl(t: Template, p: Progress | undefined): string | null {
  if (t.lazy) return null;
  if (p?.completedAt) return liveUrl(t, p, true);
  if (p && p.paintedCount > 0) return liveUrl(t, p, false);
  return baseUrl(t);
}
