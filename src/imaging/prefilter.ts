/**
 * Kenar koruyan yumuşatma (bilateral filtre, Oklab'da).
 * Ten dokusu, sensör gürültüsü ve JPEG artıklarını azaltır; göz, kaş, dudak
 * kenarları gibi güçlü geçişleri korur. Renk azaltmadan önce uygulandığında
 * "parçalı / benekli ten" ve "fazla keskin gölge bantları" belirgin şekilde azalır.
 */
import type { RgbaImage } from './image';
import { linToOklab, oklabToLin } from './oklab';
import { linearToSrgb, srgbToLinear } from './color';

export function bilateral(img: RgbaImage, radius: number, sigmaColor: number, onRow?: (f: number) => void): RgbaImage {
  if (radius <= 0) return img;
  const { width: W, height: H, data } = img;
  const n = W * H;
  const lab = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = linToOklab(srgbToLinear(data[i * 4]), srgbToLinear(data[i * 4 + 1]), srgbToLinear(data[i * 4 + 2]));
    lab[i * 3] = o[0]; lab[i * 3 + 1] = o[1]; lab[i * 3 + 2] = o[2];
  }
  const out = new Uint8ClampedArray(data.length);
  const ss = 2 * (radius / 1.5) ** 2, sc = 2 * sigmaColor * sigmaColor;
  const spatial: number[] = [];
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) spatial.push(Math.exp(-(dx * dx + dy * dy) / ss));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const L0 = lab[i * 3], a0 = lab[i * 3 + 1], b0 = lab[i * 3 + 2];
      let sL = 0, sa = 0, sb = 0, sw = 0, k = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = Math.min(H - 1, Math.max(0, y + dy));
        for (let dx = -radius; dx <= radius; dx++, k++) {
          const xx = Math.min(W - 1, Math.max(0, x + dx));
          const j = (yy * W + xx) * 3;
          const dL = lab[j] - L0, da = lab[j + 1] - a0, db = lab[j + 2] - b0;
          const w = spatial[k] * Math.exp(-(dL * dL + da * da + db * db) / sc);
          sL += lab[j] * w; sa += lab[j + 1] * w; sb += lab[j + 2] * w; sw += w;
        }
      }
      const [r, g, b] = oklabToLin(sL / sw, sa / sw, sb / sw);
      out[i * 4] = linearToSrgb(Math.max(0, r)); out[i * 4 + 1] = linearToSrgb(Math.max(0, g)); out[i * 4 + 2] = linearToSrgb(Math.max(0, b));
      out[i * 4 + 3] = data[i * 4 + 3];
    }
    if (onRow && (y & 31) === 0) onRow(y / H);
  }
  return { width: W, height: H, data: out };
}
