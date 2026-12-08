/**
 * İki aşamalı dönüşüm (v0.3.1):
 *   1) fotoğraf → sade illüstrasyon (illustrate.ts, klasik görüntü işleme)
 *   2) illüstrasyon → hücreler (mevcut piksel boyama motoru: colorPipeline / monoPipeline)
 *
 * 2. aşamada illüstrasyonun düz renkleri AYNEN korunur ('flat' küçültme, illüstrasyon
 * paletinden fazla renk üretilmez); çizgi ve yüz hatları hücrelere geçer.
 */
import type { Template } from '../core/types';
import { coverCrop, gridSize, type CropRect, type RgbaImage } from './image';
import { convertToColor, type ProgressFn } from './colorPipeline';
import { convertToMono } from './monoPipeline';
import { illustrate, STYLES, type IllustrateOptions, type IllustrationResult, type StyleId } from './illustrate';

export interface IllustratedOpts {
  id: string;
  title: string;
  collection: string;
  longSide: number;
  colors?: number;
  crop?: CropRect;
  aspect?: number;
  style: StyleId;
  symbolSet?: string;
  seed?: number;
  disable?: IllustrateOptions['disable'];
}

export interface IllustratedResult {
  template: Template;
  stats: Record<string, unknown> & { ms: number };
  illustration: IllustrationResult;
}

/** Aşama 1 önbelleği ("İkisi" seçilince renkli ve monokrom aynı illüstrasyonu kullanır). */
let cache: { key: string; res: IllustrationResult } | null = null;

function fingerprint(img: RgbaImage): string {
  let h = 2166136261;
  const d = img.data, step = Math.max(4, Math.floor(d.length / 4096) & ~3);
  for (let i = 0; i < d.length; i += step) { h ^= d[i] | (d[i + 1] << 8) | (d[i + 2] << 16); h = Math.imul(h, 16777619); }
  return `${img.width}x${img.height}:${h >>> 0}`;
}

export function runIllustration(img: RgbaImage, o: IllustratedOpts, onProgress?: ProgressFn): { illustration: IllustrationResult; w: number; h: number; crop: CropRect } {
  const aspect = o.aspect ?? (o.crop ? o.crop.w / o.crop.h : img.width / img.height);
  const crop = o.crop ?? coverCrop(img.width, img.height, aspect);
  const { w, h } = gridSize(crop.w, crop.h, Math.min(400, o.longSide));
  const colors = o.colors ?? 20;
  const key = JSON.stringify([fingerprint(img), crop, w, h, o.style, colors, o.disable ?? null]);
  if (cache?.key === key) { onProgress?.(0.9, 'İllüstrasyon hazır (önbellek)'); return { illustration: cache.res, w, h, crop }; }
  const res = illustrate(img, crop, w, h, { style: o.style, colors, disable: o.disable }, onProgress);
  cache = { key, res };
  return { illustration: res, w, h, crop };
}

export function convertIllustrated(kind: 'color' | 'monochrome', img: RgbaImage, o: IllustratedOpts, onProgress?: ProgressFn): IllustratedResult {
  const t0 = performance.now();
  const P = (f: number, s: string) => onProgress?.(f, s);
  const { illustration, w, h } = runIllustration(img, o, (f, s) => P(f * 0.8, s));
  const st = STYLES[o.style];
  const src = illustration.image;
  const sub = (f: number, s: string) => P(0.8 + f * 0.2, 'Şablon: ' + s);
  const common = { id: o.id, title: o.title, collection: o.collection, longSide: Math.max(w, h) };
  if (kind === 'color') {
    const r = convertToColor(src, {
      ...common,
      colors: (o.colors ?? 20) + (st.line !== 'none' ? 1 : 0),
      // illüstrasyon zaten sade: yumuşatma yok, renkler aynen ('flat'), ten bölmesi yok
      smooth: 0, downscale: 'flat', minorityMin: 0.24, darkDelta: 0.08, edgeDelta: 0.03, edgeWeight: 0.6,
      skinBoost: 1, faceBoost: 1, contrast: 0, saturation: 0, brightness: 0, shadowLift: 0,
      mergeDelta: 1.2, minRegion: st.cellMinRegion, protectDelta: 18, protectDetail: 9,
      method: 'kmeans', dither: 0, seed: o.seed ?? 7,
    }, sub);
    const template = { ...r.template, source: 'illustration' as const, style: o.style };
    return { template, stats: { ...r.stats, ms: Math.round(performance.now() - t0), illustrationMs: illustration.info.ms, regions: illustration.info.regions }, illustration };
  }
  // Monokrom: arka plan açılır (geniş koyu sembol alanı yerine sade, açık zemin; konu öne çıkar)
  let monoSrc = src;
  if (o.style !== 'siyahbeyaz') {
    const d = new Uint8ClampedArray(src.data);
    const m = illustration.bgMask;
    for (let i = 0; i < m.length; i++) if (m[i]) for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round(d[i * 4 + c] + (255 - d[i * 4 + c]) * 0.55);
    monoSrc = { width: src.width, height: src.height, data: d };
  }
  const r = convertToMono(monoSrc, {
    ...common,
    symbolSet: o.symbolSet ?? 'ton8',
    smooth: 0, clahe: 0, sharpen: 0, detailBias: 0.6, mapping: 'tone', gamma: 1, lowPct: 0.003, highPct: 0.997,
    despeckle: 1, knee: 0,
  }, sub);
  const template = { ...r.template, source: 'illustration' as const, style: o.style };
  return { template, stats: { ...r.stats, ms: Math.round(performance.now() - t0), illustrationMs: illustration.info.ms }, illustration };
}
