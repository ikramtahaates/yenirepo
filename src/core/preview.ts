/**
 * v0.8.0 önizleme kuralları (saf işlevler; derleme betiği ve uygulama ortak kullanır).
 *
 * Kart önizlemesi eserin durumuna göre seçilir:
 *  - final     tamamlanmış eser: gerçek sonuç
 *  - progress  devam eden eser: soluk taban + gerçekten boyanan hücreler
 *  - gray      başlanmamış renkli eser, mini ve takvim eserleri: soluk gri tonlu önizleme
 *  - line      başlanmamış siyah-beyaz koleksiyon eseri: tonları ele vermeyen çizgi (kontur) önizleme
 *  - sealed    gizemli eser (kişisel sürpriz, gizemli kişisel koleksiyon, seçilmiş sürpriz eserler):
 *              hiçbir hücre gösterilmez; mühürlü kart
 */
import { decodeTemplate, hexToRgb } from './codec';
import { BLANK, type Progress, type Template } from './types';
import { inkToGraySrgb } from '../modes/mono/symbols';

export type PreviewKind = 'final' | 'progress' | 'gray' | 'line' | 'sealed';

/** Hücrenin gri tonu (0 koyu – 255 açık). Monokrom: mürekkep oranından (sRGB karışımı). */
export function cellLuma(t: Template, v: number): number {
  if (t.kind === 'color') {
    const [r, g, b] = hexToRgb(t.palette[v].hex);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return inkToGraySrgb(t.palette[v].ink);
}

/** Soluk gri tonlu ton: 128–244 arası (kart zemininde okunur, sonucu tam vermez). */
export const softGray = (luma: number) => Math.round(128 + (luma / 255) * 116);

export function previewKind(t: Template, p: Progress | undefined, sealed: boolean): PreviewKind {
  if (p?.completedAt) return 'final';
  if (sealed) return 'sealed';
  if (p && p.paintedCount > 0) return 'progress';
  return baseKind(t);
}

/** Başlanmamış normal eserin önizleme türü. */
export function baseKind(t: Template): 'gray' | 'line' {
  return t.kind === 'monochrome' && !t.miniCategory && !t.calendarDay ? 'line' : 'gray';
}

export interface Pixels { w: number; h: number; data: Uint8ClampedArray }

/**
 * Başlanmamış eserin önizleme pikselleri. Büyük eserler alan ortalamasıyla (gri) ya da "blokta çizgi
 * varsa çizgi" kuralıyla (kontur) küçültülür; küçük eserler doğal çözünürlükte kalır.
 */
export function previewPixels(t: Template, kind: 'gray' | 'line', maxSide = 96): Pixels {
  const d = decodeTemplate(t);
  const W = t.width, H = t.height;
  const luma = new Float32Array(W * H).fill(-1);
  for (let i = 0; i < d.cells.length; i++) if (d.cells[i] !== BLANK) luma[i] = cellLuma(t, d.cells[i]);
  let edge: Uint8Array | null = null;
  if (kind === 'line') {
    // 4 ton basamağına indirgenir (koyu/orta/açık/kağıt); basamak değişen sınırlar çizgi olur
    const lv = new Int8Array(W * H).fill(-1);
    for (let i = 0; i < luma.length; i++) if (luma[i] >= 0) lv[i] = Math.min(3, Math.floor((luma[i] / 256) * 4));
    edge = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, a = lv[i];
      if (a < 0) continue;
      const n = [x > 0 ? lv[i - 1] : -1, x < W - 1 ? lv[i + 1] : -1, y > 0 ? lv[i - W] : -1, y < H - 1 ? lv[i + W] : -1];
      if (n.some((b) => b === -1 ? (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? false : true) : b < a)) edge[i] = 1; // sınırın açık tarafında tek kat: ince çizgi
    }
  }
  const k = Math.max(1, Math.ceil(Math.max(W, H) / maxSide));
  const w = Math.ceil(W / k), h = Math.ceil(H / k);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let by = 0; by < h; by++) for (let bx = 0; bx < w; bx++) {
    let sum = 0, n = 0, any = 0, filled = 0;
    for (let y = by * k; y < Math.min(H, by * k + k); y++) for (let x = bx * k; x < Math.min(W, bx * k + k); x++) {
      const i = y * W + x;
      if (luma[i] < 0) continue;
      filled++; sum += luma[i]; n++;
      if (edge?.[i]) any++;
    }
    const o = (by * w + bx) * 4;
    if (!filled) continue; // saydam
    if (kind === 'gray') { const g = softGray(sum / n); out.set([g, g, g, 255], o); }
    else if (any * 5 >= filled || (k <= 2 && any)) out.set([124, 124, 124, 255], o);
    else out.set([247, 247, 247, 255], o);
  }
  return { w, h, data: out };
}
