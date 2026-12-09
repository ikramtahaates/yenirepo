/**
 * Şablon küçük resmi. Sürprizi korumak için:
 *  - Tamamlanmış: son görsel
 *  - Devam eden: yalnızca boyanmış hücreler görünür (resim yavaş yavaş belirir)
 *  - Başlanmamış: boş kağıt + soru işareti
 *  - hidden (kişisel) şablonlar: tamamlanana kadar hiçbir hücre gösterilmez
 */
import { useEffect, useRef } from 'react';
import { decodeBits, decodeTemplate, hexToRgb } from '../../core/codec';
import { BLANK, type Progress, type Template } from '../../core/types';
import { inkToGraySrgb } from '../../modes/mono/symbols';
import { ensureTemplate } from '../../content/registry';

const cache = new Map<string, string>();

/** Başlanmamış eser: resmi ele vermeyen kağıt dokusu (hücre verisi gerekmez). */
function blankThumb(t: Template, size: number): string {
  const key = `blank|${t.width}x${t.height}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const cell = Math.max(1, Math.floor(size / Math.max(t.width, t.height)));
  const c = document.createElement('canvas');
  c.width = t.width * cell; c.height = t.height * cell;
  const g = c.getContext('2d')!;
  const img = g.createImageData(t.width, t.height);
  for (let i = 0; i < t.width * t.height; i++) { const x = i % t.width, y = (i / t.width) | 0; img.data.set((x + y) % 2 ? [246, 240, 236, 255] : [250, 246, 242, 255], i * 4); }
  const tmp = document.createElement('canvas'); tmp.width = t.width; tmp.height = t.height;
  tmp.getContext('2d')!.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(tmp, 0, 0, c.width, c.height);
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}

/** Gizemsiz eserin soluk gri önizlemesi (Anı Takvimi, Mini Dünya). Gizemli ve kişisel eserlerde asla. */
export function canGrayPreview(t: Template): boolean {
  return !t.hidden && !t.custom && !t.mysteryTitle && (!!t.calendarDay || !!t.miniCategory);
}
function grayThumb(t: Template, size: number): string {
  if (!canGrayPreview(t)) return blankThumb(t, size);
  const key = `gray|${t.id}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const d = decodeTemplate(t);
  const cell = Math.max(1, Math.floor(size / Math.max(t.width, t.height)));
  const img = new ImageData(t.width, t.height);
  for (let i = 0; i < d.cells.length; i++) {
    const v = d.cells[i];
    if (v === BLANK) continue; // saydam: boyanmaz alan
    let g: number;
    if (t.kind === 'color') { const [r, gg, b] = hexToRgb(t.palette[v].hex); g = 0.299 * r + 0.587 * gg + 0.114 * b; } else g = inkToGraySrgb(t.palette[v].ink);
    const l = Math.round(150 + (g / 255) * 95); // soluk: 150–245
    img.data.set([l, l, l, 255], i * 4);
  }
  const tmp = document.createElement('canvas'); tmp.width = t.width; tmp.height = t.height;
  tmp.getContext('2d')!.putImageData(img, 0, 0);
  const c = document.createElement('canvas'); c.width = t.width * cell; c.height = t.height * cell;
  const g2 = c.getContext('2d')!; g2.imageSmoothingEnabled = false; g2.drawImage(tmp, 0, 0, c.width, c.height);
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}

export function thumbUrl(t: Template, p: Progress | undefined, size = 200, gray = false, hide = false): string {
  const done = !!p?.completedAt;
  const reveal = done || (!t.hidden && !hide && !!p);
  if (!reveal && gray) return grayThumb(t, size);
  if (!reveal && t.lazy) return blankThumb(t, size);
  // updatedAt anahtarda: eser sıfırlanıp yeniden boyanınca eski önizleme önbellekten dönmez
  const key = `${t.id}|${reveal ? `${p?.paintedCount ?? 0}@${p?.updatedAt ?? 0}` : 'x'}|${done}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const d = decodeTemplate(t);
  const cell = Math.max(1, Math.floor(size / Math.max(t.width, t.height)));
  const c = document.createElement('canvas');
  c.width = t.width * cell;
  c.height = t.height * cell;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbf8f1';
  g.fillRect(0, 0, c.width, c.height);
  const painted = reveal && p && !done ? decodeBits(p.painted, d.cells.length) : null;
  const img = g.createImageData(t.width, t.height);
  for (let i = 0; i < d.cells.length; i++) {
    const v = d.cells[i];
    let rgb: [number, number, number] = [251, 248, 241];
    if (v !== BLANK && (done || (painted && painted[i]))) {
      if (t.kind === 'color') rgb = hexToRgb(t.palette[v].hex);
      else { const gg = inkToGraySrgb(t.palette[v].ink); rgb = [gg, gg, gg]; }
    } else if (v !== BLANK && !reveal) {
      // Başlanmamış: hafif ızgara dokusu
      const x = i % t.width, y = (i / t.width) | 0;
      rgb = (x + y) % 2 ? [246, 240, 236] : [250, 246, 242];
    }
    img.data.set([...rgb, 255], i * 4);
  }
  const tmp = document.createElement('canvas');
  tmp.width = t.width;
  tmp.height = t.height;
  tmp.getContext('2d')!.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = t.kind === 'monochrome' && cell < 3;
  g.drawImage(tmp, 0, 0, c.width, c.height);
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}

/** hide: gizemli kişisel koleksiyondaki eser — tamamlanana kadar boyanan hücreler bile gösterilmez. */
export function Thumb({ t, p, size = 200, gray = false, hide = false }: { t: Template; p?: Progress; size?: number; gray?: boolean; hide?: boolean }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reveal = !!p?.completedAt || (!t.hidden && !hide && !!p);
    if (!t.lazy || !reveal) { el.src = thumbUrl(t, p, size, gray && !hide, hide); return; }
    // Koleksiyon eseri, başlanmış: hücreler gerektiğinde yüklenir
    let alive = true;
    el.src = blankThumb(t, size);
    ensureTemplate(t).then((full) => { if (alive && ref.current) ref.current.src = thumbUrl(full, p, size); }).catch(() => {});
    return () => { alive = false; };
  }, [t, p, size, gray, hide]);
  return <img ref={ref} alt="" draggable={false} />;
}

/** Sürprizi bozmayan başlık. */
export function displayTitle(t: Template, p?: Progress, index?: number): string {
  if (p?.completedAt) return t.title;
  if (t.mysteryTitle) return t.mysteryTitle;
  if (t.hidden || !p || p.mystery) return index !== undefined ? `Gizemli Resim ${index + 1}` : 'Gizemli Resim';
  return t.title;
}
