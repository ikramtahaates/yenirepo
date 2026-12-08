/** Ham RGBA görüntü yardımcıları: kırpma ve doğrusal ışıkta alan ortalamalı küçültme. */
import { linearToSrgb, srgbToLinear } from './color';

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Hedef en-boy oranına göre ortadan kırpma dikdörtgeni (focus: 0..1 merkez). */
export function coverCrop(srcW: number, srcH: number, aspect: number, fx = 0.5, fy = 0.5): CropRect {
  let w = srcW, h = srcH;
  if (srcW / srcH > aspect) w = Math.round(srcH * aspect);
  else h = Math.round(srcW / aspect);
  const x = Math.round(Math.max(0, Math.min(srcW - w, fx * srcW - w / 2)));
  const y = Math.round(Math.max(0, Math.min(srcH - h, fy * srcH - h / 2)));
  return { x, y, w, h };
}

/**
 * Alan ortalamalı küçültme (box filter). Ortalama doğrusal ışıkta alınır;
 * sRGB'de ortalama almak ince ayrıntıları karartır.
 * Alfa ile ön-çarpımlı ortalama yapılır; sonuçta alfa da korunur.
 */
export function resizeArea(src: RgbaImage, crop: CropRect, outW: number, outH: number): RgbaImage {
  const out = new Uint8ClampedArray(outW * outH * 4);
  const sx = crop.w / outW, sy = crop.h / outH;
  for (let oy = 0; oy < outH; oy++) {
    const y0 = crop.y + oy * sy, y1 = y0 + sy;
    for (let ox = 0; ox < outW; ox++) {
      const x0 = crop.x + ox * sx, x1 = x0 + sx;
      let r = 0, g = 0, b = 0, a = 0, wsum = 0;
      for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        if (wy <= 0 || y >= src.height) continue;
        for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
          const wx = Math.min(x + 1, x1) - Math.max(x, x0);
          if (wx <= 0 || x >= src.width) continue;
          const w = wx * wy;
          const i = (y * src.width + x) * 4;
          const al = src.data[i + 3] / 255;
          r += srgbToLinear(src.data[i]) * al * w;
          g += srgbToLinear(src.data[i + 1]) * al * w;
          b += srgbToLinear(src.data[i + 2]) * al * w;
          a += al * w;
          wsum += w;
        }
      }
      const o = (oy * outW + ox) * 4;
      if (a > 1e-6) {
        out[o] = linearToSrgb(r / a);
        out[o + 1] = linearToSrgb(g / a);
        out[o + 2] = linearToSrgb(b / a);
      }
      out[o + 3] = wsum > 0 ? Math.round((a / wsum) * 255) : 0;
    }
  }
  return { width: outW, height: outH, data: out };
}

/** Kısa kenarı belirli hücre sayısına göre ızgara boyutu hesaplar. */
export function gridSize(srcW: number, srcH: number, longSide: number): { w: number; h: number } {
  if (srcW >= srcH) return { w: longSide, h: Math.max(4, Math.round((longSide * srcH) / srcW)) };
  return { w: Math.max(4, Math.round((longSide * srcW) / srcH)), h: longSide };
}
