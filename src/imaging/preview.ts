/**
 * Canvas gerektirmeyen önizleme üretimi (Node betikleri ve testler için).
 * Tarayıcıda gerçek çizim engine/ katmanındadır.
 */
import { decodeTemplate, hexToRgb } from '../core/codec';
import { BLANK, type Template } from '../core/types';
import { calibrate, inkToGraySrgb, primsContain } from '../modes/mono/symbols';
import type { RgbaImage } from './image';

const PAPER: [number, number, number] = [251, 248, 241];
const INK: [number, number, number] = [33, 29, 36];

export function renderPreview(t: Template, cellPx: number, mode: 'final' | 'gray' = 'final'): RgbaImage {
  const d = decodeTemplate(t);
  const W = t.width * cellPx, H = t.height * cellPx;
  const out = new Uint8ClampedArray(W * H * 4);
  const SS = 3;
  const syms = t.kind === 'monochrome' ? calibrate(t.symbolSet) : [];
  const symByIdx = t.kind === 'monochrome' ? t.palette.map((p) => syms.find((s) => s.id === p.symbol)!) : [];
  // Sembol karoları önceden hesaplanır (cellPx×cellPx kapsama maskesi)
  const tiles = symByIdx.map((s) => {
    const m = new Float32Array(cellPx * cellPx);
    for (let y = 0; y < cellPx; y++)
      for (let x = 0; x < cellPx; x++) {
        let hit = 0;
        for (let sy = 0; sy < SS; sy++)
          for (let sx = 0; sx < SS; sx++)
            if (primsContain(s.prims, (x + (sx + 0.5) / SS) / cellPx, (y + (sy + 0.5) / SS) / cellPx)) hit++;
        m[y * cellPx + x] = hit / (SS * SS);
      }
    return m;
  });
  for (let cy = 0; cy < t.height; cy++)
    for (let cx = 0; cx < t.width; cx++) {
      const v = d.cells[cy * t.width + cx];
      for (let y = 0; y < cellPx; y++)
        for (let x = 0; x < cellPx; x++) {
          const o = ((cy * cellPx + y) * W + cx * cellPx + x) * 4;
          let rgb: [number, number, number] = PAPER;
          if (v !== BLANK) {
            if (t.kind === 'color') rgb = hexToRgb(t.palette[v].hex);
            else if (mode === 'gray') { const g = inkToGraySrgb(t.palette[v].ink); rgb = [g, g, g]; }
            else {
              const a = tiles[v][y * cellPx + x];
              rgb = [0, 1, 2].map((c) => Math.round(PAPER[c] * (1 - a) + INK[c] * a)) as [number, number, number];
            }
          }
          out[o] = rgb[0]; out[o + 1] = rgb[1]; out[o + 2] = rgb[2]; out[o + 3] = 255;
        }
    }
  return { width: W, height: H, data: out };
}
