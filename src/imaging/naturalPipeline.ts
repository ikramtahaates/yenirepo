/**
 * Doğal Piksel motoru (v0.3.2) — Atölye'de önerilen motor.
 *
 *  kırp → Box küçültme (sRGB, ImageMagick ile bit düzeyinde aynı)
 *       → CIE Lab renk ağacı nicemleme ("-quantize Lab +dither -colors N" ile aynı)
 *       → (isteğe bağlı, varsayılan kapalı) yalnız görünmez tekil hücre temizliği
 *       → şablon
 *
 * Kontrast, doygunluk, keskinlik, ten/yüz düzeltmesi, bölge birleştirme YOKTUR: kaynağa sadık.
 * Monokrom: aynı Box küçültme → algısal parlaklık → gerçek sembol tonlarına en yakın eşleme
 * (CLAHE, keskinleştirme, ayrıntı vurgusu, benek temizliği kapalı).
 */
import { BLANK, type ColorTemplate, type Template } from '../core/types';
import { difficultyFor, encodeCells, rgbToHex } from '../core/codec';
import { deltaE2000, rgbToLab, type Lab } from './color';
import { coverCrop, gridSize, type CropRect, type RgbaImage } from './image';
import { regionStats } from './cleanup';
import { boxResizeSrgb, quantizeLabIM } from './natural';
import { convertToMono } from './monoPipeline';
import type { ProgressFn } from './colorPipeline';

export type NaturalCleanup = 'off' | 'light';

export interface NaturalOpts {
  id: string;
  title: string;
  collection: string;
  longSide: number;
  /** En fazla renk (gerçek renk sayısı bunun altında kalabilir, ör. 32 → 27–31). */
  colors?: number;
  crop?: CropRect;
  aspect?: number;
  cleanup?: NaturalCleanup;
  symbolSet?: string;
}

/** Doğal Piksel için önerilen "en fazla renk" aralığı (uzun kenara göre). */
export function naturalColorsFor(longSide: number): [number, number] {
  if (longSide <= 64) return [12, 20];
  if (longSide <= 96) return [16, 28];
  if (longSide <= 150) return [24, 36];
  if (longSide <= 220) return [32, 48];
  if (longSide <= 320) return [48, 64];
  return [64, 96];
}

/** Ortak ilk adım: kırp ve hücre ızgarasına Box küçült. */
export function naturalBase(img: RgbaImage, o: Pick<NaturalOpts, 'longSide' | 'crop' | 'aspect'>): { base: RgbaImage; w: number; h: number } {
  const aspect = o.aspect ?? (o.crop ? o.crop.w / o.crop.h : img.width / img.height);
  const crop = o.crop ?? coverCrop(img.width, img.height, aspect);
  const { w, h } = gridSize(crop.w, crop.h, Math.min(400, o.longSide));
  return { base: boxResizeSrgb(img, crop, w, h), w, h };
}

/**
 * Görünmez tekil hücre temizliği: dört komşusundan hiçbiriyle aynı renkte olmayan hücre,
 * komşularında en sık görülen renge, yalnızca renk farkı ΔE₀₀ < 4 ise (gözle neredeyse
 * ayırt edilemez) çevrilir. Göz bebeği, ışık yansıması, kaş gibi belirgin tekil hücreler
 * (büyük renk farkı) asla değişmez.
 */
export function lightSingletonCleanup(cells: Int16Array, w: number, h: number, lab: Lab[], maxDE = 4): number {
  let changed = 0;
  const src = Int16Array.from(cells);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x, c = src[i];
      if (c < 0) continue;
      const nb: number[] = [];
      if (x > 0) nb.push(src[i - 1]);
      if (x < w - 1) nb.push(src[i + 1]);
      if (y > 0) nb.push(src[i - w]);
      if (y < h - 1) nb.push(src[i + w]);
      if (nb.some((v) => v === c)) continue;
      const cnt = new Map<number, number>();
      for (const v of nb) if (v >= 0) cnt.set(v, (cnt.get(v) ?? 0) + 1);
      let best = -1, bc = 0, bd = Infinity;
      for (const [v, k] of cnt) {
        const d = deltaE2000(lab[c], lab[v]);
        if (k > bc || (k === bc && d < bd)) { best = v; bc = k; bd = d; }
      }
      if (best >= 0 && bd < maxDE) { cells[i] = best; changed++; }
    }
  return changed;
}

function paletteKey(c: Lab): number {
  const C = Math.hypot(c[1], c[2]);
  if (C < 8) return 1000 + (100 - c[0]);
  const hue = (Math.atan2(c[2], c[1]) * 180) / Math.PI;
  return Math.floor(((hue + 360 + 20) % 360) / 30) * 100 + (100 - c[0]) * 0.99;
}

export interface NaturalResult {
  template: Template;
  stats: Record<string, unknown> & { ms: number };
  /** Hücre ızgarasındaki Box küçültülmüş kaynak (önizleme / ölçüm için). */
  base: RgbaImage;
}

export function convertNatural(kind: 'color' | 'monochrome', img: RgbaImage, o: NaturalOpts, onProgress?: ProgressFn): NaturalResult {
  const t0 = performance.now();
  const P = (f: number, s: string) => onProgress?.(f, s);
  P(0.05, 'Box küçültme');
  const { base, w, h } = naturalBase(img, o);
  const n = w * h;
  if (kind === 'monochrome') {
    P(0.4, 'Ton eşleme');
    const r = convertToMono(base, {
      id: o.id, title: o.title, collection: o.collection, longSide: Math.max(w, h),
      symbolSet: o.symbolSet ?? 'ton8',
      smooth: 0, clahe: 0, sharpen: 0, detailBias: 0, mapping: 'tone', gamma: 1, lowPct: 0.003, highPct: 0.997,
      despeckle: 0, knee: 0, dither: 'none',
    });
    P(1, 'Tamam');
    return { template: { ...r.template, source: 'natural' }, stats: { ...r.stats, ms: Math.round(performance.now() - t0) }, base };
  }
  P(0.3, 'Lab renk azaltma');
  const q = quantizeLabIM(base, Math.max(2, Math.min(96, o.colors ?? 32)));
  const lab = q.palette.map((c) => rgbToLab(c[0], c[1], c[2]));
  let cleaned = 0;
  if (o.cleanup === 'light') cleaned = lightSingletonCleanup(q.index, w, h, lab);
  // Kullanılan renkler, ton/renk sırasına göre
  const used = new Uint8Array(q.palette.length);
  for (let i = 0; i < n; i++) if (q.index[i] >= 0) used[q.index[i]] = 1;
  const order = q.palette.map((_, j) => j).filter((j) => used[j]).sort((a, b) => paletteKey(lab[a]) - paletteKey(lab[b]));
  const remap = new Int16Array(q.palette.length).fill(-1);
  order.forEach((j, k) => (remap[j] = k));
  const cells = new Uint8Array(n);
  let de = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    const v = q.index[i];
    if (v < 0) { cells[i] = BLANK; continue; }
    cells[i] = remap[v];
    de += deltaE2000(rgbToLab(base.data[i * 4], base.data[i * 4 + 1], base.data[i * 4 + 2]), lab[v]);
    cnt++;
  }
  const template: ColorTemplate = {
    id: o.id, kind: 'color', geometry: 'square', title: o.title, collection: o.collection, width: w, height: h,
    palette: order.map((j) => ({ hex: rgbToHex(...q.palette[j]) })),
    cells: encodeCells(cells),
    difficulty: difficultyFor(cnt, order.length),
    source: 'natural',
  };
  P(1, 'Tamam');
  return { template, base, stats: { meanDeltaE: cnt ? de / cnt : 0, ...regionStats(cells, w, h), colors: order.length, cleaned, ms: Math.round(performance.now() - t0) } };
}

/**
 * Hazır illüstrasyon (düz renkli çizim, ekran görüntüsü, dijital çizim) mı? Küçültülmüş
 * görüntüde renklerin çok az sayıda düz tona toplanması ve gürültünün çok düşük olması.
 * Sanatsal motor hazır illüstrasyonu yeniden illüstrasyona dönüştürmez.
 */
export function looksLikeIllustration(img: RgbaImage): boolean {
  const k = Math.max(1, Math.floor(Math.max(img.width, img.height) / 160));
  const counts = new Map<number, number>();
  let total = 0, flat = 0, pairs = 0;
  const W = img.width, d = img.data;
  for (let y = 0; y + k < img.height; y += k)
    for (let x = 0; x + k < img.width; x += k) {
      const i = (y * W + x) * 4;
      if (d[i + 3] < 128) continue;
      const key = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      total++;
      const j = i + 4; // sağ komşu (tam çözünürlükte): düz alanlar birebir aynı renktedir
      if (Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]) <= 3) flat++;
      pairs++;
    }
  if (!total) return false;
  const top = [...counts.values()].sort((a, b) => b - a).slice(0, 24).reduce((s, v) => s + v, 0);
  return top / total > 0.55 && flat / pairs > 0.6;
}
