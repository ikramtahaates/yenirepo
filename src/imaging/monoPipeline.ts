/**
 * Monokrom sembol şablonu üretim hattı — v2 (v0.3.0, HD).
 *
 *  kırp → çalışma çözünürlüğü (hücre başına ≤ 4×4) → algısal parlaklık L*
 *  → (profil) kenar koruyan parlaklık yumuşatma → yüzdelik germe → orta ton eğrisi
 *  → yerel kontrast (CLAHE) + keskinleştirme → detay vurgulu hücre değeri
 *  → ton eşleme: GERÇEK ÖLÇÜLMÜŞ sembol tonlarına (tone) / histogram / doğrusal
 *  → (isteğe bağlı) titreşim → kenar korumalı sembol karmaşası temizliği → şablon
 *
 * 'tone' eşlemesinde hedef, tamamlanmış eserin uzaktan görünüşünün (sembollerin
 * gerçek mürekkep oranından hesaplanan griler) kaynağın algısal parlaklığına
 * benzemesidir. Ölçüm: modes/mono/symbols.ts calibrate().
 * v0.2.1 hattı monoPipelineV1.ts içinde dondurulmuştur.
 */
import { BLANK, type MonoTemplate } from '../core/types';
import { difficultyFor, encodeCells } from '../core/codec';
import { rgbToLab, srgbToLinear, yToL } from './color';
import { coverCrop, gridSize, resizeArea, type CropRect, type RgbaImage } from './image';
import { calibrate, inkToGraySrgb, SYMBOL_SYSTEMS } from '../modes/mono/symbols';
import { PROFILES, type MonoProfileParams, type ProfileId } from './profiles';
import type { ProgressFn } from './colorPipeline';

export interface MonoOptions extends MonoProfileParams {
  longSide: number;
  aspect?: number;
  crop?: CropRect;
  levels?: number;
  contrast: number;
  brightness: number;
  autoLevels: boolean;
  dither: 'none' | 'ordered' | 'diffusion';
  ditherStrength: number;
  paperAbove: number;
  transparentAsBlank: boolean;
  invert: boolean;
  profile?: ProfileId;
}

export const DEFAULT_MONO_OPTIONS: MonoOptions = {
  ...PROFILES.genel.mono,
  longSide: 56,
  contrast: 0,
  brightness: 0,
  autoLevels: true,
  dither: 'none',
  ditherStrength: 0.5,
  paperAbove: 0,
  transparentAsBlank: true,
  invert: false,
};

export interface MonoResult {
  template: MonoTemplate;
  /** Izgara L* değerleri (0..100), eşleme öncesi. */
  reference: Float32Array;
  stats: { meanToneError: number; singletons: number; distribution: number[]; ms: number };
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

/** Sınırlı kontrastlı uyarlamalı histogram eşitleme (L* 0..100). */
export function clahe(L: Float32Array, w: number, h: number, tiles = 4, clip = 2.5): Float32Array {
  const BINS = 64;
  const tw = w / tiles, th = h / tiles;
  const maps: Float32Array[] = [];
  for (let ty = 0; ty < tiles; ty++)
    for (let tx = 0; tx < tiles; tx++) {
      const hist = new Float32Array(BINS);
      let cnt = 0;
      for (let y = Math.floor(ty * th); y < Math.floor((ty + 1) * th); y++)
        for (let x = Math.floor(tx * tw); x < Math.floor((tx + 1) * tw); x++) { hist[Math.min(BINS - 1, Math.floor((L[y * w + x] / 100) * BINS))]++; cnt++; }
      const limit = Math.max(1, (clip * cnt) / BINS);
      let excess = 0;
      for (let b = 0; b < BINS; b++) if (hist[b] > limit) { excess += hist[b] - limit; hist[b] = limit; }
      for (let b = 0; b < BINS; b++) hist[b] += excess / BINS;
      const map = new Float32Array(BINS);
      let acc = 0;
      for (let b = 0; b < BINS; b++) { acc += hist[b]; map[b] = (acc / Math.max(1, cnt)) * 100; }
      maps.push(map);
    }
  const out = new Float32Array(L.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const b = Math.min(BINS - 1, Math.floor((L[y * w + x] / 100) * BINS));
      const gx = Math.max(0, Math.min(tiles - 1.001, x / tw - 0.5)), gy = Math.max(0, Math.min(tiles - 1.001, y / th - 0.5));
      const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(tiles - 1, x0 + 1), y1 = Math.min(tiles - 1, y0 + 1);
      const fx = gx - x0, fy = gy - y0;
      out[y * w + x] = maps[y0 * tiles + x0][b] * (1 - fx) * (1 - fy) + maps[y0 * tiles + x1][b] * fx * (1 - fy) + maps[y1 * tiles + x0][b] * (1 - fx) * fy + maps[y1 * tiles + x1][b] * fx * fy;
    }
  return out;
}

function blur3(L: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(L.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const wt = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
          s += L[yy * w + xx] * wt; c += wt;
        }
      out[y * w + x] = s / c;
    }
  return out;
}

/** Parlaklık kanalında kenar koruyan yumuşatma (bilateral). */
function bilateralL(L: Float32Array, w: number, h: number, radius: number, sigmaL: number): Float32Array {
  const out = new Float32Array(L.length);
  const ss = 2 * (radius / 1.5) ** 2, sc = 2 * sigmaL * sigmaL;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = L[y * w + x];
      let s = 0, sw = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          const v = L[yy * w + xx], d = v - c;
          const wt = Math.exp(-(dx * dx + dy * dy) / ss - (d * d) / sc);
          s += v * wt; sw += wt;
        }
      }
      out[y * w + x] = s / sw;
    }
  return out;
}

function percentile(values: Float32Array, mask: Uint8Array, p: number): number {
  const arr: number[] = [];
  values.forEach((v, i) => { if (mask[i]) arr.push(v); });
  if (!arr.length) return 0;
  arr.sort((a, b) => a - b);
  return arr[Math.min(arr.length - 1, Math.max(0, Math.floor(p * (arr.length - 1))))];
}

/** Bir sembol sisteminin gerçek render tonları (L*, açıktan koyuya). */
export function systemToneL(symbolSet: string, chosen?: number[]): number[] {
  const syms = calibrate(symbolSet);
  return (chosen ?? syms.map((_, i) => i)).map((ci) => { const g = inkToGraySrgb(syms[ci].ink); return rgbToLab(g, g, g)[0]; });
}

export function convertToMono(
  img: RgbaImage,
  opts: Partial<MonoOptions> & { id: string; title: string; collection: string },
  onProgress?: ProgressFn,
): MonoResult {
  const t0 = performance.now();
  const prof = opts.profile ? PROFILES[opts.profile].mono : {};
  const o: MonoOptions = { ...DEFAULT_MONO_OPTIONS, ...prof, ...opts };
  const P = (f: number, s: string) => onProgress?.(Math.min(1, f), s);
  if (!SYMBOL_SYSTEMS[o.symbolSet]) throw new Error('Bilinmeyen sembol sistemi');
  const syms = calibrate(o.symbolSet);
  const nLevels = Math.max(2, Math.min(syms.length, o.levels ?? syms.length));
  const chosen = Array.from({ length: nLevels }, (_, i) => Math.round((i * (syms.length - 1)) / (nLevels - 1)));

  const aspect = o.aspect ?? (o.crop ? o.crop.w / o.crop.h : img.width / img.height);
  const crop = o.crop ?? coverCrop(img.width, img.height, aspect);
  const { w, h } = gridSize(crop.w, crop.h, Math.min(400, o.longSide));
  const F = Math.max(1, Math.min(4, Math.floor(Math.min(crop.w / w, crop.h / h))));
  const W = w * F, H = h * F;
  P(0.03, 'Hazırlanıyor');
  const work = resizeArea(img, crop, W, H);

  let L: Float32Array = new Float32Array(W * H);
  const alphaW = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const d = work.data;
    const Y = 0.2126 * srgbToLinear(d[i * 4]) + 0.7152 * srgbToLinear(d[i * 4 + 1]) + 0.0722 * srgbToLinear(d[i * 4 + 2]);
    L[i] = yToL(Y);
    alphaW[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
    if (!o.transparentAsBlank && !alphaW[i]) { L[i] = 100; alphaW[i] = 1; }
  }
  if (o.invert) for (let i = 0; i < L.length; i++) L[i] = 100 - L[i];
  P(0.15, 'Parlaklık');
  if (o.smooth > 0) L = bilateralL(L, W, H, F >= 3 ? 2 : 1, 3 + o.smooth * 9);
  P(0.35, 'Ton düzenleme');
  if (o.autoLevels) {
    const lo = percentile(L, alphaW, o.lowPct), hi = percentile(L, alphaW, o.highPct);
    const span = Math.max(10, hi - lo);
    for (let i = 0; i < L.length; i++) L[i] = Math.max(0, Math.min(100, ((L[i] - lo) / span) * 100));
  }
  if (o.gamma !== 1) for (let i = 0; i < L.length; i++) L[i] = 100 * Math.pow(L[i] / 100, o.gamma);
  if (o.knee > 0) {
    // Yumuşak diz: uç noktalar SABİT (0 → 0, 100 → 100), uçlara yakın tonlar daha kademeli
    // dağılır; yüzde düz "patlamış" beyaz ve simsiyah alanlar azalır.
    const hi = 78, lo = 18, pw = 1 + o.knee;
    for (let i = 0; i < L.length; i++) {
      const v = L[i];
      if (v > hi) L[i] = hi + (100 - hi) * Math.pow((v - hi) / (100 - hi), pw);
      else if (v < lo) L[i] = lo - lo * Math.pow((lo - v) / lo, pw);
    }
  }
  if (o.clahe > 0) {
    const eq = clahe(L, W, H, Math.max(2, Math.round(Math.min(W, H) / 60)), 2.0);
    for (let i = 0; i < L.length; i++) L[i] = L[i] * (1 - o.clahe) + eq[i] * o.clahe;
  }
  if (o.sharpen > 0) {
    const bl = blur3(L, W, H);
    for (let i = 0; i < L.length; i++) L[i] = Math.max(0, Math.min(100, L[i] + (L[i] - bl[i]) * o.sharpen * 1.5));
  }
  const k = 1 + o.contrast;
  for (let i = 0; i < L.length; i++) L[i] = Math.max(0, Math.min(100, 50 + (L[i] - 50) * k + o.brightness * 30));

  // Detay vurgulu hücre değeri + kenar önemi
  P(0.55, 'Detay korumalı küçültme');
  const n = w * h;
  const G = new Float32Array(n), edge = new Float32Array(n);
  const mask = new Uint8Array(n);
  const sub: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      sub.length = 0;
      let s = 0;
      for (let dy = 0; dy < F; dy++)
        for (let dx = 0; dx < F; dx++) {
          const p = (y * F + dy) * W + x * F + dx;
          if (alphaW[p]) { sub.push(L[p]); s += L[p]; }
        }
      const i = y * w + x;
      mask[i] = sub.length * 2 >= F * F ? 1 : 0;
      if (!sub.length) { G[i] = 100; continue; }
      const m = s / sub.length;
      let v = m;
      if (sub.length >= 4 && o.detailBias > 0) {
        sub.sort((a, b) => a - b);
        const q = Math.max(1, Math.floor(sub.length / 4));
        let d = 0, b = 0;
        for (let j = 0; j < q; j++) { d += sub[j]; b += sub[sub.length - 1 - j]; }
        d /= q; b /= q;
        edge[i] = Math.min(1, (b - d) / 40);
        // İnce koyu (göz bebeği, kaş, kirpik) veya ince açık (parlama) detayı vurgula
        if (b - d > 14) v = m - d > b - m ? m - o.detailBias * 0.5 * (m - d) : m + o.detailBias * 0.5 * (b - m);
      }
      G[i] = v;
    }

  // Ton eşleme
  P(0.7, 'Ton eşleme');
  const toneL = systemToneL(o.symbolSet, chosen);
  const vLev = new Float32Array(n);
  if (o.mapping === 'equalize') {
    const BINS = 256, hist = new Float64Array(BINS);
    let cnt = 0;
    for (let i = 0; i < n; i++) if (mask[i]) { hist[Math.min(BINS - 1, Math.floor((G[i] / 100) * BINS))]++; cnt++; }
    const cdf = new Float64Array(BINS);
    let acc = 0;
    for (let b = 0; b < BINS; b++) { cdf[b] = (acc + hist[b] / 2) / Math.max(1, cnt); acc += hist[b]; }
    for (let i = 0; i < n; i++) {
      const eq = cdf[Math.min(BINS - 1, Math.floor((G[i] / 100) * BINS))];
      vLev[i] = (1 - (0.6 * eq + 0.4 * (G[i] / 100))) * (nLevels - 1);
    }
  } else if (o.mapping === 'tone') {
    const lo = toneL[nLevels - 1], hi = toneL[0];
    for (let i = 0; i < n; i++) {
      const target = lo + (G[i] / 100) * (hi - lo);
      let j = 0;
      while (j < nLevels - 1 && toneL[j + 1] >= target) j++;
      if (j >= nLevels - 1) { vLev[i] = nLevels - 1; continue; }
      const a = toneL[j], b = toneL[j + 1];
      vLev[i] = j + (a - target) / Math.max(1e-6, a - b);
    }
  } else for (let i = 0; i < n; i++) vLev[i] = (1 - G[i] / 100) * (nLevels - 1);

  let levels: Uint8Array = new Uint8Array(n);
  const err = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const ltr = y % 2 === 0;
    for (let xi = 0; xi < w; xi++) {
      const x = o.dither === 'diffusion' && !ltr ? w - 1 - xi : xi;
      const i = y * w + x;
      let val = vLev[i];
      if (o.dither === 'ordered') val += BAYER4[(x % 4) + (y % 4) * 4] * o.ditherStrength;
      if (o.dither === 'diffusion') val += err[i];
      const qv = Math.max(0, Math.min(nLevels - 1, Math.round(val)));
      levels[i] = qv;
      if (o.dither === 'diffusion' && mask[i]) {
        const e = (val - qv) * o.ditherStrength, dir = ltr ? 1 : -1;
        const add = (xx: number, yy: number, f: number) => { if (xx >= 0 && xx < w && yy < h) err[yy * w + xx] += e * f; };
        add(x + dir, y, 7 / 16); add(x - dir, y + 1, 3 / 16); add(x, y + 1, 5 / 16); add(x + dir, y + 1, 1 / 16);
      }
    }
  }

  P(0.85, 'Sembol karmaşası temizliği');
  if (o.despeckle >= 1) levels = despeckle(levels, w, h, edge);
  if (o.despeckle >= 2) levels = smoothOscillation(levels, w, h, edge);

  const cells = new Uint8Array(n);
  let toneErr = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    if (!mask[i] || (o.paperAbove > 0 && G[i] >= o.paperAbove)) { cells[i] = BLANK; continue; }
    cells[i] = levels[i];
    toneErr += Math.abs(vLev[i] - levels[i]);
    cnt++;
  }
  const distribution = new Array(nLevels).fill(0);
  cells.forEach((c) => { if (c !== BLANK) distribution[c]++; });
  let singletons = 0;
  for (let i = 0; i < n; i++) {
    if (cells[i] === BLANK) continue;
    const x = i % w, y = (i / w) | 0;
    if (!((x > 0 && cells[i - 1] === cells[i]) || (x < w - 1 && cells[i + 1] === cells[i]) || (y > 0 && cells[i - w] === cells[i]) || (y < h - 1 && cells[i + w] === cells[i]))) singletons++;
  }
  P(1, 'Tamam');
  const template: MonoTemplate = {
    id: opts.id, kind: 'monochrome', geometry: 'square', title: opts.title, collection: opts.collection,
    width: w, height: h, symbolSet: o.symbolSet,
    palette: chosen.map((ci) => ({ symbol: syms[ci].id, ink: Math.round(syms[ci].ink * 1000) / 1000 })),
    cells: encodeCells(cells),
    difficulty: difficultyFor(cnt, nLevels + 6),
  };
  return { template, reference: G, stats: { meanToneError: cnt ? toneErr / cnt : 0, singletons, distribution, ms: Math.round(performance.now() - t0) } };
}

/**
 * Tek hücrelik benekler: hiçbir 8-komşusuyla aynı seviyede olmayan ve çoğunluktan
 * yalnızca 1 seviye farklı hücre çoğunluğa çekilir. Güçlü kenar (göz, kaş) hücreleri korunur.
 */
export function despeckle(levels: Uint8Array, w: number, h: number, edge?: Float32Array): Uint8Array {
  const out = levels.slice();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (edge && edge[i] > 0.45) continue;
      const me = levels[i];
      const counts = new Map<number, number>();
      let same = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const v = levels[yy * w + xx];
          if (v === me) same++;
          counts.set(v, (counts.get(v) ?? 0) + 1);
        }
      if (same > 0) continue;
      let best = me, bc = 0;
      for (const [v, c] of counts) if (c > bc) { bc = c; best = v; }
      if (Math.abs(best - me) === 1 && bc >= 4) out[i] = best;
    }
  return out;
}

/**
 * Çizgisel salınım temizliği: düz bir tonda yatay veya dikey komşuları aynı olan,
 * kendisi yalnızca 1 seviye farklı hücre ("a b a" deseni) komşularına eşitlenir.
 * Bu, düz alanlarda sembollerin rastgele değişmesinden doğan karmaşayı azaltır.
 */
export function smoothOscillation(levels: Uint8Array, w: number, h: number, edge?: Float32Array): Uint8Array {
  const out = levels.slice();
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, me = levels[i];
      if (edge && edge[i] > 0.35) continue;
      const l = levels[i - 1], r = levels[i + 1], u = levels[i - w], d = levels[i + w];
      if (l === r && Math.abs(l - me) === 1 && (u === l || d === l)) out[i] = l;
      else if (u === d && Math.abs(u - me) === 1 && (l === u || r === u)) out[i] = u;
    }
  return out;
}
