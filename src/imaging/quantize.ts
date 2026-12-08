/**
 * Renk azaltma (color quantization) — CIELAB uzayında.
 *  - K-Means (k-means++ başlangıçlı, ağırlıklı, tekrarlanabilir)
 *  - Median Cut (Lab eksenlerinde)
 *  - Sabit palet eşleme
 *  - Benzer renklerin ΔE2000 ile birleştirilmesi
 */
import { deltaE2000, deltaE76, rng, type Lab } from './color';

export interface Samples {
  /** n×3 Lab değerleri */
  lab: Float32Array;
  /** n ağırlık */
  weight: Float32Array;
  n: number;
}

export function nearest(lab: Float32Array, i: number, centers: Lab[]): number {
  let best = 0, bd = Infinity;
  const L = lab[i * 3], a = lab[i * 3 + 1], b = lab[i * 3 + 2];
  for (let k = 0; k < centers.length; k++) {
    const c = centers[k];
    const d = (L - c[0]) ** 2 + (a - c[1]) ** 2 + (b - c[2]) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/** Ağırlıklı K-Means; k-means++ başlangıcı ile. */
export function kmeans(s: Samples, k: number, seed = 7, iterations = 24): Lab[] {
  const rand = rng(seed);
  const { lab, weight, n } = s;
  k = Math.min(k, n);
  const centers: Lab[] = [];
  // k-means++
  let totalW = 0;
  for (let i = 0; i < n; i++) totalW += weight[i];
  let pick = rand() * totalW, first = 0;
  for (let i = 0; i < n; i++) { pick -= weight[i]; if (pick <= 0) { first = i; break; } }
  centers.push([lab[first * 3], lab[first * 3 + 1], lab[first * 3 + 2]]);
  const d2 = new Float64Array(n).fill(Infinity);
  while (centers.length < k) {
    const c = centers[centers.length - 1];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = (lab[i * 3] - c[0]) ** 2 + (lab[i * 3 + 1] - c[1]) ** 2 + (lab[i * 3 + 2] - c[2]) ** 2;
      if (d < d2[i]) d2[i] = d;
      sum += d2[i] * weight[i];
    }
    if (sum <= 1e-9) break;
    let r = rand() * sum, idx = 0;
    for (let i = 0; i < n; i++) { r -= d2[i] * weight[i]; if (r <= 0) { idx = i; break; } }
    centers.push([lab[idx * 3], lab[idx * 3 + 1], lab[idx * 3 + 2]]);
  }
  // Lloyd iterasyonları
  const assign = new Int32Array(n);
  for (let it = 0; it < iterations; it++) {
    const acc = centers.map(() => [0, 0, 0, 0]);
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const c = nearest(lab, i, centers);
      if (c !== assign[i]) moved++;
      assign[i] = c;
      const w = weight[i];
      acc[c][0] += lab[i * 3] * w; acc[c][1] += lab[i * 3 + 1] * w; acc[c][2] += lab[i * 3 + 2] * w; acc[c][3] += w;
    }
    for (let c = 0; c < centers.length; c++) {
      if (acc[c][3] > 0) centers[c] = [acc[c][0] / acc[c][3], acc[c][1] / acc[c][3], acc[c][2] / acc[c][3]];
    }
    if (it > 2 && moved === 0) break;
  }
  return centers;
}

/** Median Cut: en geniş Lab ekseninde ağırlıklı medyandan bölme. */
export function medianCut(s: Samples, k: number): Lab[] {
  const { lab, weight, n } = s;
  type Box = number[];
  let boxes: Box[] = [Array.from({ length: n }, (_, i) => i)];
  const range = (box: Box) => {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const i of box) for (let c = 0; c < 3; c++) {
      const v = lab[i * 3 + c];
      if (v < mn[c]) mn[c] = v;
      if (v > mx[c]) mx[c] = v;
    }
    return mx.map((v, c) => v - mn[c]);
  };
  while (boxes.length < k) {
    // En büyük (ağırlık × aralık) kutuyu böl.
    let bi = -1, bscore = 0, baxis = 0;
    boxes.forEach((box, idx) => {
      if (box.length < 2) return;
      const r = range(box);
      const axis = r.indexOf(Math.max(...r));
      let w = 0;
      for (const i of box) w += weight[i];
      const score = r[axis] * Math.sqrt(w);
      if (score > bscore) { bscore = score; bi = idx; baxis = axis; }
    });
    if (bi < 0) break;
    const box = boxes[bi].sort((p, q) => lab[p * 3 + baxis] - lab[q * 3 + baxis]);
    let total = 0;
    for (const i of box) total += weight[i];
    let acc = 0, cut = 1;
    for (let j = 0; j < box.length; j++) {
      acc += weight[box[j]];
      if (acc >= total / 2) { cut = Math.max(1, Math.min(box.length - 1, j + 1)); break; }
    }
    boxes = [...boxes.slice(0, bi), box.slice(0, cut), box.slice(cut), ...boxes.slice(bi + 1)];
  }
  return boxes.map((box) => {
    let L = 0, a = 0, b = 0, w = 0;
    for (const i of box) { const wi = weight[i]; L += lab[i * 3] * wi; a += lab[i * 3 + 1] * wi; b += lab[i * 3 + 2] * wi; w += wi; }
    return [L / w, a / w, b / w] as Lab;
  });
}

/**
 * Algısal olarak çok yakın palet renklerini birleştirir (ΔE2000 < eşik).
 * Kullanım ağırlığına göre ortalama alınır.
 */
export function mergeSimilar(centers: Lab[], usage: number[], threshold: number): { centers: Lab[]; usage: number[] } {
  let cs = centers.map((c) => [...c] as Lab), us = [...usage];
  for (;;) {
    let bi = -1, bj = -1, bd = Infinity;
    for (let i = 0; i < cs.length; i++)
      for (let j = i + 1; j < cs.length; j++) {
        const d = deltaE2000(cs[i], cs[j]);
        if (d < bd) { bd = d; bi = i; bj = j; }
      }
    if (bi < 0 || bd >= threshold) break;
    const wi = us[bi] || 1, wj = us[bj] || 1, w = wi + wj;
    cs[bi] = [(cs[bi][0] * wi + cs[bj][0] * wj) / w, (cs[bi][1] * wi + cs[bj][1] * wj) / w, (cs[bi][2] * wi + cs[bj][2] * wj) / w];
    us[bi] = w;
    cs = cs.filter((_, k) => k !== bj);
    us = us.filter((_, k) => k !== bj);
  }
  return { centers: cs, usage: us };
}

/** Her örneği en yakın palet rengine eşler (ΔE76 hızlı; birleştirme ΔE2000 ile yapılır). */
export function assignAll(lab: Float32Array, n: number, centers: Lab[]): Uint8Array {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = nearest(lab, i, centers);
  return out;
}

export function meanDeltaE(lab: Float32Array, n: number, assign: Uint8Array, centers: Lab[], mask?: Uint8Array): number {
  let s = 0, c = 0;
  for (let i = 0; i < n; i++) {
    if (mask && !mask[i]) continue;
    s += deltaE2000([lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]], centers[assign[i]]);
    c++;
  }
  return c ? s / c : 0;
}

export { deltaE76 };
