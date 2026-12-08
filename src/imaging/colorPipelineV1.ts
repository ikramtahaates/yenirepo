/** DONDURULMUŞ v0.2.1 renkli dönüştürme hattı: yerleşik içeriğin (ve kayıtların) değişmemesi ve karşılaştırma için. Değiştirmeyin. */
/**
 * Renkli şablon üretim hattı:
 *  kırp → alan ortalamalı küçült → Lab → (kontrast/canlılık) → renk azaltma
 *  → benzer renkleri birleştir → (isteğe bağlı titreşim/dither) → küçük bölge temizliği
 *  → paleti sırala → şablon
 */
import { BLANK, type ColorTemplate } from '../core/types';
import { difficultyFor, encodeCells, rgbToHex } from '../core/codec';
import { labToRgb, rgbToLab, deltaE2000, type Lab } from './color';
import { coverCrop, gridSize, resizeArea, type CropRect, type RgbaImage } from './image';
import { assignAll, kmeans, meanDeltaE, medianCut, mergeSimilar, type Samples } from './quantize';
import { compactPalette, regionStats, removeSmallRegions } from './cleanup';

export interface ColorOptions {
  /** Uzun kenardaki hücre sayısı. */
  longSide: number;
  /** Hedef en-boy oranı (genişlik/yükseklik). Verilmezse kaynak oranı korunur. */
  aspect?: number;
  crop?: CropRect;
  colors: number;
  method: 'kmeans' | 'mediancut' | 'fixed';
  /** method = 'fixed' ise kullanılacak palet (#rrggbb). */
  fixedPalette?: string[];
  /** ΔE2000 eşiğinin altındaki palet renkleri birleşir. */
  mergeDelta: number;
  /** Bu boyuttan küçük bölgeler temizlenir (1 = kapalı). */
  minRegion: number;
  /** Bundan daha farklı (ΔE) küçük ayrıntılar korunur (göz, yıldız…). */
  protectDelta: number;
  /** -1..1 */
  contrast: number;
  /** -1..1 */
  saturation: number;
  /** Ten rengi alanlara palet seçiminde ek ağırlık (yüzleri korur). */
  skinBoost: boolean;
  /** 0..1 sıralı (Bayer) titreşim gücü. 0 = kapalı. */
  dither: number;
  /** Saydam pikseller numarasız (BLANK) bırakılır. */
  transparentAsBlank: boolean;
  /** Bu renge ΔE < 4 yakın hücreler numarasız kağıt olarak bırakılır. */
  blankColor?: string;
  seed?: number;
}

export const DEFAULT_COLOR_OPTIONS: ColorOptions = {
  longSide: 48,
  colors: 16,
  method: 'kmeans',
  mergeDelta: 4,
  minRegion: 3,
  protectDelta: 22,
  contrast: 0,
  saturation: 0.1,
  skinBoost: true,
  dither: 0,
  transparentAsBlank: true,
  seed: 7,
};

export interface ColorResult {
  template: ColorTemplate;
  /** Izgara boyutundaki (küçültülmüş) kaynak; kalite ölçümü için. */
  reference: Float32Array;
  stats: { meanDeltaE: number; regions: number; singletons: number; colors: number; ms: number };
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

export function isSkin(L: number, a: number, b: number): boolean {
  // Geniş ten aralığı (açıktan koyuya), Lab'da kaba bir koni.
  const h = Math.atan2(b, a) * 57.2958;
  const C = Math.hypot(a, b);
  return L > 25 && L < 92 && C > 8 && C < 50 && h > 25 && h < 75;
}

export function convertToColorV1(
  img: RgbaImage, opts: Partial<ColorOptions> & { id: string; title: string; collection: string },
): ColorResult {
  const t0 = performance.now();
  const o: ColorOptions = { ...DEFAULT_COLOR_OPTIONS, ...opts };
  const aspect = o.aspect ?? (o.crop ? o.crop.w / o.crop.h : img.width / img.height);
  const crop = o.crop ?? coverCrop(img.width, img.height, aspect);
  const { w, h } = gridSize(crop.w, crop.h, o.longSide);
  const small = resizeArea(img, crop, w, h);
  const n = w * h;

  // Lab + ayarlamalar
  const lab = new Float32Array(n * 3);
  const mask = new Uint8Array(n); // 1 = boyanacak
  const blankLab = o.blankColor ? rgbToLab(...hexRgb(o.blankColor)) : null;
  const k = 1 + o.contrast * 0.6, sat = 1 + o.saturation;
  for (let i = 0; i < n; i++) {
    const d = small.data;
    let [L, a, b] = rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    L = Math.max(0, Math.min(100, 50 + (L - 50) * k));
    a *= sat; b *= sat;
    lab[i * 3] = L; lab[i * 3 + 1] = a; lab[i * 3 + 2] = b;
    let paint = 1;
    if (o.transparentAsBlank && d[i * 4 + 3] < 128) paint = 0;
    if (paint && blankLab && deltaE2000([L, a, b], blankLab) < 4) paint = 0;
    mask[i] = paint;
  }
  const reference = lab.slice();

  // Örnekler (yalnızca boyanacak hücreler)
  const idx: number[] = [];
  for (let i = 0; i < n; i++) if (mask[i]) idx.push(i);
  const s: Samples = { lab: new Float32Array(idx.length * 3), weight: new Float32Array(idx.length), n: idx.length };
  idx.forEach((p, j) => {
    s.lab[j * 3] = lab[p * 3]; s.lab[j * 3 + 1] = lab[p * 3 + 1]; s.lab[j * 3 + 2] = lab[p * 3 + 2];
    s.weight[j] = o.skinBoost && isSkin(lab[p * 3], lab[p * 3 + 1], lab[p * 3 + 2]) ? 3 : 1;
  });

  let centers: Lab[];
  if (o.method === 'fixed' && o.fixedPalette?.length) centers = o.fixedPalette.map((hx) => rgbToLab(...hexRgb(hx)));
  else if (o.method === 'mediancut') centers = medianCut(s, o.colors);
  else centers = kmeans(s, o.colors, o.seed ?? 7);

  // Benzer renkleri birleştir
  if (o.method !== 'fixed' && o.mergeDelta > 0) {
    const a0 = assignAll(s.lab, s.n, centers);
    const usage = new Array(centers.length).fill(0);
    for (let j = 0; j < s.n; j++) usage[a0[j]] += s.weight[j];
    centers = mergeSimilar(centers, usage, o.mergeDelta).centers;
  }

  // Atama (+ isteğe bağlı sıralı titreşim)
  let cells: Uint8Array = new Uint8Array(n).fill(BLANK);
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    let L = lab[i * 3];
    if (o.dither > 0) L += BAYER4[(i % w) % 4 + ((((i / w) | 0) % 4) * 4)] * 12 * o.dither;
    let best = 0, bd = Infinity;
    for (let c = 0; c < centers.length; c++) {
      const cc = centers[c];
      const d = (L - cc[0]) ** 2 + (lab[i * 3 + 1] - cc[1]) ** 2 + (lab[i * 3 + 2] - cc[2]) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    cells[i] = best;
  }

  if (o.minRegion > 1) cells = removeSmallRegions(cells, w, h, o.minRegion, centers, o.protectDelta);

  // Kullanılmayanları at, paleti sırala (ton grubu → açıklık)
  const compact = compactPalette(cells, centers);
  const order = compact.palette.map((c, i) => ({ c, i })).sort((p, q) => paletteKey(p.c) - paletteKey(q.c));
  const remap = new Array(order.length);
  order.forEach((e, k2) => (remap[e.i] = k2));
  const finalCells = compact.cells.map((v) => (v === BLANK ? BLANK : remap[v]));
  const finalLab = order.map((e) => e.c);

  const assignForStats = new Uint8Array(n);
  for (let i = 0; i < n; i++) assignForStats[i] = finalCells[i] === BLANK ? 0 : finalCells[i];
  const stats = {
    meanDeltaE: meanDeltaE(reference, n, assignForStats, finalLab, mask),
    ...regionStats(finalCells, w, h),
    colors: finalLab.length,
    ms: Math.round(performance.now() - t0),
  };
  const total = finalCells.reduce((acc, v) => acc + (v === BLANK ? 0 : 1), 0);
  const template: ColorTemplate = {
    id: opts.id,
    kind: 'color',
    geometry: 'square',
    title: opts.title,
    collection: opts.collection,
    width: w,
    height: h,
    palette: finalLab.map((c) => ({ hex: rgbToHex(...labToRgb(c[0], c[1], c[2])) })),
    cells: encodeCells(finalCells),
    difficulty: difficultyFor(total, finalLab.length),
  };
  return { template, reference, stats };
}

function hexRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Paleti göze hoş gelen sırada dizmek için anahtar: renkli tonlar renk çemberinde, griler sonda. */
function paletteKey(c: Lab): number {
  const C = Math.hypot(c[1], c[2]);
  if (C < 8) return 1000 + (100 - c[0]); // griler: açıktan koyuya
  const hue = (Math.atan2(c[2], c[1]) * 180) / Math.PI;
  const hBucket = Math.floor(((hue + 360 + 20) % 360) / 30); // 12 ton grubu
  return hBucket * 100 + (100 - c[0]) * 0.99;
}
