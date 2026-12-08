/** Tamamlanmış görselleri ekran dışında çizme: galeri, indirme ve kolaj. */
import { decodeTemplate } from '../core/codec';
import type { Progress, Template } from '../core/types';
import { Board } from './Board';
import { createPainter } from './painters';

/** iOS Safari'nin tek bir canvas için izin verdiği en büyük alan (~16,7 MP); güvenlik payıyla. */
export const MAX_CANVAS_PIXELS = 16_000_000;

/** Hücre boyutunu canvas alan sınırına göre kısıtlar (büyük şablonlarda iOS'ta çökmeyi önler). */
export function safeCellPx(w: number, h: number, desired: number): number {
  return Math.max(1, Math.min(desired, Math.floor(Math.sqrt(MAX_CANVAS_PIXELS / (w * h)))));
}

export function renderFinalCanvas(t: Template, p?: Progress, targetPx = 1600, gray = false, minCell?: number): HTMLCanvasElement {
  const dec = decodeTemplate(t);
  const board = new Board(dec, new Uint8Array(dec.cells.length).fill(1));
  if (p?.ink) for (const [k, v] of Object.entries(p.ink)) board.ink.set(Number(k), v);
  const painter = createPainter(t);
  const cell = safeCellPx(t.width, t.height, Math.max(minCell ?? (t.kind === 'monochrome' ? 12 : 4), Math.floor(targetPx / Math.max(t.width, t.height))));
  const c = document.createElement('canvas');
  c.width = t.width * cell;
  c.height = t.height * cell;
  const g = c.getContext('2d')!;
  for (let i = 0; i < dec.cells.length; i++)
    painter.drawCell(g, board, i, (i % t.width) * cell, ((i / t.width) | 0) * cell, cell, { mystery: false, gray });
  return c;
}

export function canvasToBlob(c: HTMLCanvasElement, type = 'image/png', q?: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Görsel üretilemedi'))), type, q));
}

/** Seçilen tamamlanmış görsellerden kolaj (krem zemin, eşit karolar). */
export function renderCollage(items: { t: Template; p?: Progress }[], tile = 520): HTMLCanvasElement {
  tile = Math.min(tile, Math.floor(Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, items.length)) * 0.85));
  const n = items.length;
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const pad = 36, gap = 24, footer = 70;
  const c = document.createElement('canvas');
  c.width = pad * 2 + cols * tile + (cols - 1) * gap;
  c.height = pad * 2 + rows * tile + (rows - 1) * gap + footer;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbf5ee';
  g.fillRect(0, 0, c.width, c.height);
  items.forEach(({ t, p }, k) => {
    const img = renderFinalCanvas(t, p, tile);
    const s = Math.min(tile / img.width, tile / img.height);
    const w = img.width * s, h = img.height * s;
    const x = pad + (k % cols) * (tile + gap) + (tile - w) / 2;
    const y = pad + Math.floor(k / cols) * (tile + gap) + (tile - h) / 2;
    g.save();
    g.shadowColor = 'rgba(60,30,60,0.18)';
    g.shadowBlur = 16;
    g.shadowOffsetY = 4;
    g.fillStyle = '#fff';
    g.fillRect(x, y, w, h);
    g.restore();
    g.imageSmoothingEnabled = t.kind === 'monochrome';
    g.drawImage(img, x, y, w, h);
  });
  g.fillStyle = '#8a7a8e';
  g.font = 'italic 28px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('Renkli Anlar ♡ ' + new Date().toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }), c.width / 2, c.height - pad - 8);
  return c;
}

/** Şablonun bir bölgesini (hücre dikdörtgeni) oyun motorunun çiziciyle çizer — Atölye yakın görünümü. */
export function renderFinalRegion(t: Template, x0: number, y0: number, w: number, h: number, cellPx: number): HTMLCanvasElement {
  cellPx = safeCellPx(w, h, cellPx);
  const dec = decodeTemplate(t);
  const board = new Board(dec, new Uint8Array(dec.cells.length).fill(1));
  const painter = createPainter(t);
  const c = document.createElement('canvas');
  c.width = w * cellPx;
  c.height = h * cellPx;
  const g = c.getContext('2d')!;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y0 + y) * t.width + x0 + x;
      if (x0 + x >= t.width || y0 + y >= t.height) continue;
      painter.drawCell(g, board, i, x * cellPx, y * cellPx, cellPx, { mystery: false });
    }
  return c;
}

/** Toplam ve bölüm başına boyanabilir hücre sayısı (bölme: ceil(w/2), ceil(h/2)). */
export function cellCounts(t: Template): { total: number; sections: [number, number, number, number] } {
  const d = decodeTemplate(t);
  const mx = Math.ceil(t.width / 2), my = Math.ceil(t.height / 2);
  const sec: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < d.cells.length; i++) {
    if (d.cells[i] === 255) continue;
    const x = i % t.width, y = (i / t.width) | 0;
    sec[(y < my ? 0 : 2) + (x < mx ? 0 : 1)]++;
  }
  return { total: d.total, sections: sec };
}
