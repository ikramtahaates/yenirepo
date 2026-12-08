/**
 * Hücre ızgarasına küçültme yöntemleri (Oklab çıktısı).
 *
 *  - 'area'   : alan ortalaması (doğrusal ışık). Yumuşak ama ince koyu detayları siler.
 *  - 'detail' : detay korumalı. Her hücrenin alt pikselleri Oklab'da 2 kümeye ayrılır.
 *               Hücre düzse ortalama; kenar üzerindeyse çoğunluk kümesinin rengi
 *               (bulanık ara renk yerine keskin kenar); ince KOYU bir detay (kirpik,
 *               kaş, göz bebeği, kontur) azınlıkta ama yeterli oranda ise o detay
 *               rengi seçilir. Ayrıca hücrenin "detay önemi" (kenar gücü) döndürülür.
 *  - 'mode'   : en sık renk (retro piksel sanatı / düz renkli kaynaklar için).
 *  - 'flat'   : düz renkli illüstrasyon kaynağı (v0.3.1): renkler AYNEN korunur (ara renk
 *               üretilmez); hücrede en sık renk seçilir, ancak hücrenin en az
 *               minorityMin kadarını kaplayan belirgin KOYU bir renk (çizgi, göz, kaş)
 *               varsa o seçilir — çizgiler hücreye dönüşünce kaybolmaz.
 */
import { srgbToLinear } from './color';
import { linToOklab } from './oklab';
import type { CropRect, RgbaImage } from './image';

export interface CellGrid {
  w: number;
  h: number;
  /** n×3 Oklab */
  lab: Float32Array;
  /** 0..1 kaplama (saydamlık) */
  alpha: Float32Array;
  /** 0..1 hücre içi kenar/detay gücü */
  detail: Float32Array;
}

export interface DownscaleOpts {
  method: 'area' | 'detail' | 'mode' | 'flat';
  /** İnce koyu detayın seçilmesi için gereken en az azınlık oranı (0..1). */
  minorityMin: number;
  /** İnce koyu detay için gereken en az L farkı (Oklab L, 0..1). */
  darkDelta: number;
  /** Kenar sayılması için kümeler arası en az uzaklık (Oklab). */
  edgeDelta: number;
}

export const DEFAULT_DOWNSCALE: DownscaleOpts = { method: 'detail', minorityMin: 0.2, darkDelta: 0.12, edgeDelta: 0.07 };

export function downscaleToCells(img: RgbaImage, crop: CropRect, w: number, h: number, o: DownscaleOpts = DEFAULT_DOWNSCALE, onRow?: (f: number) => void): CellGrid {
  const n = w * h;
  const lab = new Float32Array(n * 3), alpha = new Float32Array(n), detail = new Float32Array(n);
  const sx = crop.w / w, sy = crop.h / h;
  const buf: number[] = []; // alt piksel Oklab + ağırlık
  for (let cy = 0; cy < h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      const x0 = crop.x + cx * sx, x1 = x0 + sx, y0 = crop.y + cy * sy, y1 = y0 + sy;
      buf.length = 0;
      let wsum = 0, asum = 0, lr = 0, lg = 0, lb = 0;
      for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
        if (y < 0 || y >= img.height) continue;
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        if (wy <= 0) continue;
        for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
          if (x < 0 || x >= img.width) continue;
          const wx = Math.min(x + 1, x1) - Math.max(x, x0);
          if (wx <= 0) continue;
          const k = (y * img.width + x) * 4;
          const a = img.data[k + 3] / 255, wt = wx * wy;
          wsum += wt; asum += a * wt;
          if (a < 0.5) continue;
          const r = srgbToLinear(img.data[k]), g = srgbToLinear(img.data[k + 1]), b = srgbToLinear(img.data[k + 2]);
          lr += r * wt; lg += g * wt; lb += b * wt;
          const ok = linToOklab(r, g, b);
          buf.push(ok[0], ok[1], ok[2], wt);
        }
      }
      const i = cy * w + cx;
      alpha[i] = wsum > 0 ? asum / wsum : 0;
      const cnt = buf.length / 4;
      if (!cnt) continue;
      let wv = 0;
      for (let k = 0; k < cnt; k++) wv += buf[k * 4 + 3];
      // Ortalama doğrusal ışıkta (fotometrik doğru); Oklab'a çevrilir
      const mean = linToOklab(lr / wv, lg / wv, lb / wv);
      if (o.method === 'area' || cnt < 3) { lab.set(mean, i * 3); continue; }
      if (o.method === 'flat') {
        const bins = new Map<number, { w: number; L: number; a: number; b: number }>();
        for (let k = 0; k < cnt; k++) {
          const L = buf[k * 4], a = buf[k * 4 + 1], b = buf[k * 4 + 2], wt = buf[k * 4 + 3];
          const key = (Math.round(L * 200) * 512 + Math.round(a * 400 + 256)) * 512 + Math.round(b * 400 + 256);
          const e = bins.get(key);
          if (e) e.w += wt; else bins.set(key, { w: wt, L, a, b });
        }
        let best = null as null | { w: number; L: number; a: number; b: number };
        for (const e of bins.values()) if (!best || e.w > best.w) best = e;
        let pick = best!;
        for (const e of bins.values())
          if (e !== best && e.w / wv >= o.minorityMin && best!.L - e.L >= o.darkDelta && (pick === best || e.L < pick.L)) pick = e;
        lab.set([pick.L, pick.a, pick.b], i * 3);
        detail[i] = bins.size > 1 ? Math.min(1, 1 - best!.w / wv + (pick !== best ? 0.5 : 0)) : 0;
        continue;
      }
      if (o.method === 'mode') {
        // 1/24 Oklab adımlarında en sık renk
        const bins = new Map<number, { w: number; L: number; a: number; b: number }>();
        for (let k = 0; k < cnt; k++) {
          const L = buf[k * 4], a = buf[k * 4 + 1], b = buf[k * 4 + 2], wt = buf[k * 4 + 3];
          const key = (Math.round(L * 24) * 64 + Math.round(a * 48 + 24)) * 64 + Math.round(b * 48 + 24);
          const e = bins.get(key) ?? { w: 0, L: 0, a: 0, b: 0 };
          e.w += wt; e.L += L * wt; e.a += a * wt; e.b += b * wt;
          bins.set(key, e);
        }
        let best = null as null | { w: number; L: number; a: number; b: number };
        for (const e of bins.values()) if (!best || e.w > best.w) best = e;
        lab.set([best!.L / best!.w, best!.a / best!.w, best!.b / best!.w], i * 3);
        detail[i] = bins.size > 1 ? Math.min(1, 1 - best!.w / wv) : 0;
        continue;
      }
      // 'detail': en koyu ve en açık örnekten başlayan 2-means (3 tur)
      let lo = 0, hi = 0;
      for (let k = 1; k < cnt; k++) { if (buf[k * 4] < buf[lo * 4]) lo = k; if (buf[k * 4] > buf[hi * 4]) hi = k; }
      let c0 = [buf[lo * 4], buf[lo * 4 + 1], buf[lo * 4 + 2]], c1 = [buf[hi * 4], buf[hi * 4 + 1], buf[hi * 4 + 2]];
      let w0 = 0, w1 = 0;
      for (let it = 0; it < 3; it++) {
        const s0 = [0, 0, 0], s1 = [0, 0, 0];
        w0 = 0; w1 = 0;
        for (let k = 0; k < cnt; k++) {
          const L = buf[k * 4], a = buf[k * 4 + 1], b = buf[k * 4 + 2], wt = buf[k * 4 + 3];
          const d0 = (L - c0[0]) ** 2 + (a - c0[1]) ** 2 + (b - c0[2]) ** 2;
          const d1 = (L - c1[0]) ** 2 + (a - c1[1]) ** 2 + (b - c1[2]) ** 2;
          if (d0 <= d1) { s0[0] += L * wt; s0[1] += a * wt; s0[2] += b * wt; w0 += wt; }
          else { s1[0] += L * wt; s1[1] += a * wt; s1[2] += b * wt; w1 += wt; }
        }
        if (w0 > 0) c0 = [s0[0] / w0, s0[1] / w0, s0[2] / w0];
        if (w1 > 0) c1 = [s1[0] / w1, s1[1] / w1, s1[2] / w1];
      }
      const sep = Math.hypot(c0[0] - c1[0], c0[1] - c1[1], c0[2] - c1[2]);
      const f0 = w0 / wv; // koyu kümenin oranı (c0 koyudan başladı)
      detail[i] = Math.min(1, (sep / 0.25) * Math.min(1, 4 * f0 * (1 - f0)));
      if (sep < o.edgeDelta || w0 === 0 || w1 === 0) { lab.set(mean, i * 3); continue; }
      const darkerBy = c1[0] - c0[0];
      if (f0 >= o.minorityMin && f0 < 0.5 && darkerBy >= o.darkDelta) lab.set(c0, i * 3); // ince koyu detay
      else lab.set(f0 >= 0.5 ? c0 : c1, i * 3); // keskin kenar: çoğunluk
    }
    if (onRow && (cy & 15) === 0) onRow(cy / h);
  }
  return { w, h, lab, alpha, detail };
}
