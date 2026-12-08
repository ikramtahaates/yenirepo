/**
 * Görsel kalite ölçüleri (karşılaştırma raporu için).
 *  - SSIM: yapısal benzerlik (Wang et al. 2004), parlaklık kanalında, 8×8 pencere.
 *  - Kenar korunumu: Sobel büyüklüklerinin Pearson korelasyonu.
 * İkisi de sonucun YÜKSEK çözünürlükte (hücre başına birkaç piksel) kaynakla
 * karşılaştırılmasında kullanılır: alan ortalamasına benzerliği değil, gerçek
 * görsele benzerliği ölçer.
 */
import type { RgbaImage } from './image';

export function luma(img: RgbaImage): Float32Array {
  const n = img.width * img.height, out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = 0.299 * img.data[i * 4] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + 2];
  return out;
}

export function ssim(a: Float32Array, b: Float32Array, w: number, h: number, win = 8): number {
  const C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2;
  let total = 0, cnt = 0;
  for (let y = 0; y + win <= h; y += win / 2)
    for (let x = 0; x + win <= w; x += win / 2) {
      let ma = 0, mb = 0;
      for (let j = 0; j < win; j++) for (let i = 0; i < win; i++) { const k = (y + j) * w + x + i; ma += a[k]; mb += b[k]; }
      const N = win * win; ma /= N; mb /= N;
      let va = 0, vb = 0, cov = 0;
      for (let j = 0; j < win; j++) for (let i = 0; i < win; i++) { const k = (y + j) * w + x + i; const da = a[k] - ma, db = b[k] - mb; va += da * da; vb += db * db; cov += da * db; }
      va /= N - 1; vb /= N - 1; cov /= N - 1;
      total += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
      cnt++;
    }
  return cnt ? total / cnt : 0;
}

function sobel(l: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = (dx: number, dy: number) => l[(y + dy) * w + x + dx];
      const gx = -p(-1, -1) - 2 * p(-1, 0) - p(-1, 1) + p(1, -1) + 2 * p(1, 0) + p(1, 1);
      const gy = -p(-1, -1) - 2 * p(0, -1) - p(1, -1) + p(-1, 1) + 2 * p(0, 1) + p(1, 1);
      out[y * w + x] = Math.hypot(gx, gy);
    }
  return out;
}

export function edgeCorrelation(a: Float32Array, b: Float32Array, w: number, h: number): number {
  const ea = sobel(a, w, h), eb = sobel(b, w, h);
  let ma = 0, mb = 0;
  for (let i = 0; i < ea.length; i++) { ma += ea[i]; mb += eb[i]; }
  ma /= ea.length; mb /= eb.length;
  let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < ea.length; i++) { const da = ea[i] - ma, db = eb[i] - mb; cov += da * db; va += da * da; vb += db * db; }
  return cov / Math.sqrt(va * vb || 1);
}
