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

const cache = new Map<string, string>();

export function thumbUrl(t: Template, p: Progress | undefined, size = 200): string {
  const done = !!p?.completedAt;
  const reveal = done || (!t.hidden && !!p);
  const key = `${t.id}|${reveal ? p?.paintedCount ?? 0 : 'x'}|${done}|${size}`;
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

export function Thumb({ t, p, size = 200 }: { t: Template; p?: Progress; size?: number }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.src = thumbUrl(t, p, size);
  }, [t, p, size]);
  return <img ref={ref} alt="" draggable={false} />;
}

/** Sürprizi bozmayan başlık. */
export function displayTitle(t: Template, p?: Progress, index?: number): string {
  if (p?.completedAt) return t.title;
  if (t.mysteryTitle) return t.mysteryTitle;
  if (t.hidden || !p || p.mystery) return index !== undefined ? `Gizemli Resim ${index + 1}` : 'Gizemli Resim';
  return t.title;
}
