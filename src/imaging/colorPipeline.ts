/**
 * Renkli şablon üretim hattı — v2 (v0.3.0, HD).
 *
 *  kırp → (profil) kenar koruyan yumuşatma → detay korumalı küçültme (Oklab)
 *  → ton / doygunluk / gölge açma → önem haritası (kenar + ten + yüz tahmini)
 *  → renk ızgarası özeti → ağırlıklı K-Means++ (Oklab) / Median Cut / sabit palet
 *  → ΔE2000 ile benzer renk birleştirme → (isteğe bağlı) sıralı titreşim
 *  → detay korumalı küçük bölge temizliği → palet sıralama → şablon
 *
 * 400 hücre uzun kenar ve 96 renge kadar. Web Worker içinde çalışacak şekilde
 * saf TypeScript'tir; ilerleme geri çağrısı destekler.
 * v0.2.1 hattı colorPipelineV1.ts içinde dondurulmuştur (yerleşik içerik).
 */
import { BLANK, type ColorTemplate } from '../core/types';
import { difficultyFor, encodeCells, rgbToHex } from '../core/codec';
import { rgbToLab, deltaE2000, rng, type Lab } from './color';
import { coverCrop, gridSize, resizeArea, type CropRect, type RgbaImage } from './image';
import { compactPalette, regionStats, removeSmallRegions } from './cleanup';
import { bilateral } from './prefilter';
import { downscaleToCells } from './downscale';
import { isSkinOklab, oklabToSrgb, type Oklab } from './oklab';
import { PROFILES, type ColorProfileParams, type ProfileId } from './profiles';

export interface ColorOptions extends ColorProfileParams {
  longSide: number;
  aspect?: number;
  crop?: CropRect;
  colors: number;
  method: 'kmeans' | 'mediancut' | 'fixed';
  fixedPalette?: string[];
  dither: number;
  transparentAsBlank: boolean;
  blankColor?: string;
  seed?: number;
  profile?: ProfileId;
}

export const DEFAULT_COLOR_OPTIONS: ColorOptions = {
  ...PROFILES.genel.color,
  longSide: 48,
  colors: 16,
  method: 'kmeans',
  dither: 0,
  transparentAsBlank: true,
  seed: 7,
};

export interface ColorResult {
  template: ColorTemplate;
  /** Izgara boyutundaki kaynak (CIELAB, quantization öncesi) — kalite ölçümü için. */
  reference: Float32Array;
  stats: { meanDeltaE: number; regions: number; singletons: number; colors: number; ms: number };
}

export type ProgressFn = (fraction: number, stage: string) => void;

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

/** Geriye dönük uyumluluk (v1 API). */
export function isSkin(L: number, a: number, b: number): boolean {
  const h = Math.atan2(b, a) * 57.2958;
  const C = Math.hypot(a, b);
  return L > 25 && L < 92 && C > 8 && C < 50 && h > 25 && h < 75;
}

export function convertToColor(
  img: RgbaImage,
  opts: Partial<ColorOptions> & { id: string; title: string; collection: string },
  onProgress?: ProgressFn,
): ColorResult {
  const t0 = performance.now();
  const prof = opts.profile ? PROFILES[opts.profile].color : {};
  const o: ColorOptions = { ...DEFAULT_COLOR_OPTIONS, ...prof, ...opts };
  const P = (f: number, s: string) => onProgress?.(Math.min(1, f), s);
  const aspect = o.aspect ?? (o.crop ? o.crop.w / o.crop.h : img.width / img.height);
  const crop = o.crop ?? coverCrop(img.width, img.height, aspect);
  const { w, h } = gridSize(crop.w, crop.h, Math.min(400, o.longSide));
  const n = w * h;

  // 1) Kenar koruyan yumuşatma (çalışma çözünürlüğünde: hücre başına en fazla 4×4 alt piksel)
  P(0.02, 'Hazırlanıyor');
  let src = img, sCrop = crop;
  if (o.smooth > 0 && o.downscale !== 'mode') {
    const F = Math.max(1, Math.min(4, Math.floor(Math.min(crop.w / w, crop.h / h))));
    const work = resizeArea(img, crop, w * F, h * F);
    const radius = F >= 3 ? 2 : 1;
    src = bilateral(work, radius, 0.025 + o.smooth * 0.07, (f) => P(0.02 + f * 0.33, 'Kenar koruyan yumuşatma'));
    sCrop = { x: 0, y: 0, w: work.width, h: work.height };
  }

  // 2) Detay korumalı küçültme
  const grid = downscaleToCells(src, sCrop, w, h, { method: o.downscale, minorityMin: o.minorityMin, darkDelta: o.darkDelta, edgeDelta: o.edgeDelta },
    (f) => P(0.35 + f * 0.2, 'Detay korumalı küçültme'));
  const lab = grid.lab; // Oklab

  // 3) Ton ayarları (Oklab): kontrast (L), doygunluk (C), parlaklık, gölge açma
  const k = 1 + o.contrast;
  for (let i = 0; i < n; i++) {
    let L = lab[i * 3];
    if (o.shadowLift > 0) L = L + o.shadowLift * (1 - L) * Math.exp(-((L - 0.15) ** 2) / 0.06) * 0.8;
    L = 0.6 + (L - 0.6) * k + o.brightness;
    lab[i * 3] = Math.max(0, Math.min(1, L));
    lab[i * 3 + 1] *= 1 + o.saturation;
    lab[i * 3 + 2] *= 1 + o.saturation;
  }

  // Boyanacak hücreler
  const mask = new Uint8Array(n);
  const blankLab = o.blankColor ? hexToLab(o.blankColor) : null;
  const ref = new Float32Array(n * 3); // CIELAB referans
  for (let i = 0; i < n; i++) {
    const [r, g, b] = oklabToSrgb(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]);
    const L = rgbToLab(r, g, b);
    ref.set(L, i * 3);
    let paint = 1;
    if (o.transparentAsBlank && grid.alpha[i] < 0.5) paint = 0;
    if (paint && blankLab && deltaE2000(L, blankLab) < 4) paint = 0;
    mask[i] = paint;
  }

  // 4) Önem haritası: kenar/detay + ten + yüz tahmini (en büyük merkeze yakın ten bölgesi)
  P(0.56, 'Önem haritası');
  const weight = new Float32Array(n);
  const skin = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (mask[i] && isSkinOklab(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2])) skin[i] = 1;
  const face = o.faceBoost > 1 ? faceRegion(skin, w, h) : null;
  const protect = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    let wt = 1 + o.edgeWeight * grid.detail[i];
    if (skin[i]) wt *= o.skinBoost;
    if (face && face[i]) wt *= o.faceBoost;
    weight[i] = wt;
    if (grid.detail[i] > 0.65 || (face && face[i] && grid.detail[i] > 0.45)) protect[i] = 1;
  }

  // 5) Renk ızgarası özeti (aynı/çok yakın renkler tek örnek; büyük görsellerde hız).
  //    Yüz/ten hücreleri AYRI özetlenir: palet bölümlenir, böylece ten parlamaları
  //    arka plandaki gri tonlara düşmez ("gri yamalı ten" sorunu).
  const tone = new Uint8Array(n); // 1 = yüz/ten
  for (let i = 0; i < n; i++) if (mask[i] && (skin[i] || (face && face[i] && Math.hypot(lab[i * 3 + 1], lab[i * 3 + 2]) > 0.012 && lab[i * 3] > 0.3))) tone[i] = 1;
  const summarize = (sel: number) => {
    const bins = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      if (!mask[i] || tone[i] !== sel) continue;
      const L = lab[i * 3], a = lab[i * 3 + 1], b = lab[i * 3 + 2];
      const key = (Math.round(L * 80) * 256 + Math.round(a * 160 + 128)) * 256 + Math.round(b * 160 + 128);
      let e = bins.get(key);
      if (!e) { e = [0, 0, 0, 0]; bins.set(key, e); }
      const wt = weight[i];
      e[0] += L * wt; e[1] += a * wt; e[2] += b * wt; e[3] += wt;
    }
    const m = bins.size, sLab = new Float32Array(m * 3), sW = new Float32Array(m);
    let q = 0, tot = 0;
    for (const e of bins.values()) { sLab[q * 3] = e[0] / e[3]; sLab[q * 3 + 1] = e[1] / e[3]; sLab[q * 3 + 2] = e[2] / e[3]; sW[q] = e[3]; tot += e[3]; q++; }
    return { sLab, sW, m, tot };
  };
  // Ten bölmesi yalnızca skinBoost > 1 iken; aksi halde tüm hücreler tek havuzda özetlenir
  // (v0.3.1 düzeltmesi: önceden ten hücreleri renk azaltmaya hiç katılmıyor, griye düşüyordu).
  const partition = o.skinBoost > 1;
  if (!partition) tone.fill(0);
  const rest = summarize(0), toneS = summarize(1);
  const K = Math.max(2, Math.min(96, o.colors));
  const toneShare = toneS.tot / Math.max(1e-9, toneS.tot + rest.tot);
  const Kt = toneS.m && partition ? Math.max(2, Math.min(Math.round(K * 0.45), Math.round(K * Math.min(0.45, Math.max(0.15, toneShare * 1.2))))) : 0;

  P(0.6, 'Renk azaltma');
  if ((globalThis as { __diag?: boolean }).__diag) console.log('tanı:', { ten: skin.reduce((a, b) => a + b, 0), yüz: face ? face.reduce((a, b) => a + b, 0) : 0, tonHücre: tone.reduce((a, b) => a + b, 0), Kt, K, tonPayı: toneShare.toFixed(3) });
  let centers: Oklab[];
  if (o.method === 'fixed' && o.fixedPalette?.length) centers = o.fixedPalette.map((hx) => hexToOklab(hx));
  else {
    const run = (S: typeof rest, k: number, base: number, span: number) =>
      !S.m || k <= 0 ? [] : o.method === 'mediancut' ? medianCutOk(S.sLab, S.sW, S.m, k) : kmeansOk(S.sLab, S.sW, S.m, k, o.seed ?? 7, (f) => P(base + f * span, 'Renk azaltma (K-Means)'));
    centers = [...run(toneS, Kt, 0.6, 0.1), ...run(rest, K - Kt, 0.7, 0.15)];
  }
  // Birleştirme ağırlıkları için tüm örnekler
  const m = rest.m + toneS.m;
  const sLab = new Float32Array(m * 3), sW = new Float32Array(m);
  sLab.set(rest.sLab, 0); sLab.set(toneS.sLab, rest.m * 3); sW.set(rest.sW, 0); sW.set(toneS.sW, rest.m);

  // 6) Benzer renkleri birleştir (ΔE2000, CIELAB'da)
  if (o.method !== 'fixed' && o.mergeDelta > 0) {
    const usage = new Float64Array(centers.length);
    for (let j = 0; j < m; j++) usage[nearestOk(sLab, j, centers)] += sW[j];
    centers = mergeOk(centers.filter((_, c) => usage[c] > 0), Array.from(usage).filter((u) => u > 0), o.mergeDelta);
  }

  // 7) Atama (+ isteğe bağlı sıralı titreşim)
  P(0.87, 'Hücrelere atama');
  let cells: Uint8Array = new Uint8Array(n).fill(BLANK);
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    let L = lab[i * 3];
    if (o.dither > 0) L += BAYER4[(i % w) % 4 + ((((i / w) | 0) % 4) * 4)] * 0.05 * o.dither;
    let best = 0, bd = Infinity;
    const a = lab[i * 3 + 1], b = lab[i * 3 + 2];
    // Yüz/ten hücrelerinde renk tonu (a,b) farkı daha ağır: ten griye kaçmaz
    const wab = tone[i] ? 2.2 : 1;
    for (let c = 0; c < centers.length; c++) {
      const cc = centers[c];
      const d = (L - cc[0]) ** 2 + wab * ((a - cc[1]) ** 2 + (b - cc[2]) ** 2);
      if (d < bd) { bd = d; best = c; }
    }
    cells[i] = best;
  }

  // 8) Detay korumalı küçük bölge temizliği
  P(0.92, 'Bölge temizliği');
  const centersLab: Lab[] = centers.map((c) => { const [r, g, b] = oklabToSrgb(c[0], c[1], c[2]); return rgbToLab(r, g, b); });
  if (o.minRegion > 1) cells = removeSmallRegions(cells, w, h, o.minRegion, centersLab, o.protectDelta, 3, { mask: protect, delta: o.protectDetail });

  // 9) Kullanılmayanları at, paleti sırala
  const compact = compactPalette(cells, centersLab);
  const order = compact.palette.map((c, i) => ({ c, i })).sort((p1, p2) => paletteKey(p1.c) - paletteKey(p2.c));
  const remap = new Array(order.length);
  order.forEach((e, k2) => (remap[e.i] = k2));
  const finalCells = compact.cells.map((v) => (v === BLANK ? BLANK : remap[v]));
  const finalLab = order.map((e) => e.c);
  const finalHex = order.map((e) => { const ok = centers[centersLab.indexOf(e.c)]; return rgbToHex(...oklabToSrgb(ok[0], ok[1], ok[2])); });

  let de = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    if (finalCells[i] === BLANK) continue;
    de += deltaE2000([ref[i * 3], ref[i * 3 + 1], ref[i * 3 + 2]], finalLab[finalCells[i]]);
    cnt++;
  }
  P(1, 'Tamam');
  const stats = { meanDeltaE: cnt ? de / cnt : 0, ...regionStats(finalCells, w, h), colors: finalLab.length, ms: Math.round(performance.now() - t0) };
  const template: ColorTemplate = {
    id: opts.id,
    kind: 'color',
    geometry: 'square',
    title: opts.title,
    collection: opts.collection,
    width: w,
    height: h,
    palette: finalHex.map((hex) => ({ hex })),
    cells: encodeCells(finalCells),
    difficulty: difficultyFor(cnt, finalLab.length),
  };
  return { template, reference: ref, stats };
}

// ---------------------------------------------------------------------------

function hexRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function hexToLab(hex: string): Lab { return rgbToLab(...hexRgb(hex)); }
function hexToOklab(hex: string): Oklab {
  const [r, g, b] = hexRgb(hex);
  const lin = (c: number) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const l = Math.cbrt(0.4122214708 * lin(r) + 0.5363325363 * lin(g) + 0.0514459929 * lin(b));
  const mm = Math.cbrt(0.2119034982 * lin(r) + 0.6806995451 * lin(g) + 0.1073969566 * lin(b));
  const s = Math.cbrt(0.0883024619 * lin(r) + 0.2817188376 * lin(g) + 0.6299787005 * lin(b));
  return [0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s];
}

function nearestOk(lab: Float32Array, j: number, centers: Oklab[]): number {
  let best = 0, bd = Infinity;
  const L = lab[j * 3], a = lab[j * 3 + 1], b = lab[j * 3 + 2];
  for (let c = 0; c < centers.length; c++) {
    const cc = centers[c];
    const d = (L - cc[0]) ** 2 + (a - cc[1]) ** 2 + (b - cc[2]) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** Ağırlıklı K-Means++ (Oklab). Örnekler renk ızgarası özetidir (≤ birkaç bin). */
export function kmeansOk(lab: Float32Array, wt: Float32Array, n: number, k: number, seed: number, onIter?: (f: number) => void, iterations = 30): Oklab[] {
  const rand = rng(seed);
  k = Math.min(k, n);
  const centers: Oklab[] = [];
  let total = 0;
  for (let i = 0; i < n; i++) total += wt[i];
  let r = rand() * total, first = 0;
  for (let i = 0; i < n; i++) { r -= wt[i]; if (r <= 0) { first = i; break; } }
  centers.push([lab[first * 3], lab[first * 3 + 1], lab[first * 3 + 2]]);
  const d2 = new Float64Array(n).fill(Infinity);
  while (centers.length < k) {
    const c = centers[centers.length - 1];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = (lab[i * 3] - c[0]) ** 2 + (lab[i * 3 + 1] - c[1]) ** 2 + (lab[i * 3 + 2] - c[2]) ** 2;
      if (d < d2[i]) d2[i] = d;
      sum += d2[i] * wt[i];
    }
    if (sum <= 1e-12) break;
    let rr = rand() * sum, idx = 0;
    for (let i = 0; i < n; i++) { rr -= d2[i] * wt[i]; if (rr <= 0) { idx = i; break; } }
    centers.push([lab[idx * 3], lab[idx * 3 + 1], lab[idx * 3 + 2]]);
  }
  const assign = new Int32Array(n).fill(-1);
  for (let it = 0; it < iterations; it++) {
    const acc = new Float64Array(centers.length * 4);
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const c = nearestOk(lab, i, centers);
      if (c !== assign[i]) { moved++; assign[i] = c; }
      const w = wt[i];
      acc[c * 4] += lab[i * 3] * w; acc[c * 4 + 1] += lab[i * 3 + 1] * w; acc[c * 4 + 2] += lab[i * 3 + 2] * w; acc[c * 4 + 3] += w;
    }
    for (let c = 0; c < centers.length; c++) if (acc[c * 4 + 3] > 0) centers[c] = [acc[c * 4] / acc[c * 4 + 3], acc[c * 4 + 1] / acc[c * 4 + 3], acc[c * 4 + 2] / acc[c * 4 + 3]];
    onIter?.((it + 1) / iterations);
    if (it > 2 && moved === 0) break;
  }
  return centers;
}

function medianCutOk(lab: Float32Array, wt: Float32Array, n: number, k: number): Oklab[] {
  let boxes: number[][] = [Array.from({ length: n }, (_, i) => i)];
  while (boxes.length < k) {
    let bi = -1, bs = 0, ba = 0;
    boxes.forEach((box, idx) => {
      if (box.length < 2) return;
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      let w = 0;
      for (const i of box) { w += wt[i]; for (let c = 0; c < 3; c++) { const v = lab[i * 3 + c]; if (v < mn[c]) mn[c] = v; if (v > mx[c]) mx[c] = v; } }
      const rg = mx.map((v, c) => v - mn[c]);
      const axis = rg.indexOf(Math.max(...rg));
      const score = rg[axis] * Math.sqrt(w);
      if (score > bs) { bs = score; bi = idx; ba = axis; }
    });
    if (bi < 0) break;
    const box = boxes[bi].sort((p, q) => lab[p * 3 + ba] - lab[q * 3 + ba]);
    let tot = 0;
    for (const i of box) tot += wt[i];
    let acc = 0, cut = 1;
    for (let j = 0; j < box.length; j++) { acc += wt[box[j]]; if (acc >= tot / 2) { cut = Math.max(1, Math.min(box.length - 1, j + 1)); break; } }
    boxes = [...boxes.slice(0, bi), box.slice(0, cut), box.slice(cut), ...boxes.slice(bi + 1)];
  }
  return boxes.map((box) => {
    let L = 0, a = 0, b = 0, w = 0;
    for (const i of box) { L += lab[i * 3] * wt[i]; a += lab[i * 3 + 1] * wt[i]; b += lab[i * 3 + 2] * wt[i]; w += wt[i]; }
    return [L / w, a / w, b / w] as Oklab;
  });
}

function mergeOk(centers: Oklab[], usage: number[], threshold: number): Oklab[] {
  let cs = centers.map((c) => [...c] as Oklab), us = [...usage];
  const toLab = (c: Oklab) => { const [r, g, b] = oklabToSrgb(c[0], c[1], c[2]); return rgbToLab(r, g, b); };
  for (;;) {
    const labs = cs.map(toLab);
    let bi = -1, bj = -1, bd = Infinity;
    for (let i = 0; i < cs.length; i++)
      for (let j = i + 1; j < cs.length; j++) {
        const d = deltaE2000(labs[i], labs[j]);
        if (d < bd) { bd = d; bi = i; bj = j; }
      }
    if (bi < 0 || bd >= threshold) break;
    const wi = us[bi] || 1, wj = us[bj] || 1, w = wi + wj;
    cs[bi] = [(cs[bi][0] * wi + cs[bj][0] * wj) / w, (cs[bi][1] * wi + cs[bj][1] * wj) / w, (cs[bi][2] * wi + cs[bj][2] * wj) / w];
    us[bi] = w;
    cs = cs.filter((_, kk) => kk !== bj);
    us = us.filter((_, kk) => kk !== bj);
  }
  return cs;
}

/**
 * Yüz bölgesi tahmini (yüz tanıma değildir): en büyük, merkeze yakın ten bölgesinin
 * dış çerçevesi + kenarlarda küçük pay. Gözler/kaş/dudak ten olmadığı için bölgenin
 * içindeki boşluklar da yüze dahil edilir.
 */
export function faceRegion(skin: Uint8Array, w: number, h: number): Uint8Array | null {
  const labels = new Int32Array(w * h).fill(-1);
  let best = -1, bestScore = 0, bb = [0, 0, 0, 0];
  const stack: number[] = [];
  let id = 0;
  for (let i = 0; i < skin.length; i++) {
    if (!skin[i] || labels[i] !== -1) continue;
    let size = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, sx = 0, sy = 0;
    labels[i] = id; stack.push(i);
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % w, y = (p / w) | 0;
      sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const qq of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1])
        if (qq >= 0 && skin[qq] && labels[qq] === -1) { labels[qq] = id; stack.push(qq); }
    }
    // Yüz: merkeze yakın, görüntünün üst-orta kısmında, derli toplu (en-boy ~0,6–1,6)
    const cx = sx / size / w - 0.5, cy = sy / size / h - 0.4;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, ar = bw / bh, fill = size / (bw * bh);
    const shape = ar > 0.45 && ar < 1.8 ? 1 : 0.35;
    const score = size * (1 - Math.min(0.85, Math.hypot(cx, cy * 1.2))) * shape * (0.5 + fill);
    if (score > bestScore) { bestScore = score; best = id; bb = [x0, y0, x1, y1]; }
    id++;
  }
  if (best < 0 || bestScore < skin.length * 0.01) return null;
  const out = new Uint8Array(w * h);
  const padX = Math.round((bb[2] - bb[0]) * 0.05), padY = Math.round((bb[3] - bb[1]) * 0.05);
  for (let y = Math.max(0, bb[1] - padY); y <= Math.min(h - 1, bb[3] + padY); y++)
    for (let x = Math.max(0, bb[0] - padX); x <= Math.min(w - 1, bb[2] + padX); x++) out[y * w + x] = 1;
  return out;
}

function paletteKey(c: Lab): number {
  const C = Math.hypot(c[1], c[2]);
  if (C < 8) return 1000 + (100 - c[0]);
  const hue = (Math.atan2(c[2], c[1]) * 180) / Math.PI;
  const hBucket = Math.floor(((hue + 360 + 20) % 360) / 30);
  return hBucket * 100 + (100 - c[0]) * 0.99;
}
