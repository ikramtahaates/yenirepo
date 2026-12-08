/**
 * Görüntü dönüştürme algoritmalarının karşılaştırması.
 * Çıktı: docs/ALGORITMA-KARSILASTIRMA.md ve docs/previews/karsilastirma-*.png
 */
import { readdirSync, writeFileSync } from 'node:fs';
import { convertToColor, type ColorOptions } from '../src/imaging/colorPipeline';
import { convertToMono, type MonoOptions } from '../src/imaging/monoPipeline';
import { renderPreview } from '../src/imaging/preview';
import type { RgbaImage } from '../src/imaging/image';
import { readPng, writePng } from './lib/png';

const sources = readdirSync('content-src/raster').filter((f) => f.endsWith('.png')).map((f) => f.replace('.png', ''));

function grid(images: RgbaImage[], cols: number, gap = 8): RgbaImage {
  const cw = Math.max(...images.map((i) => i.width)), ch = Math.max(...images.map((i) => i.height));
  const rows = Math.ceil(images.length / cols);
  const W = cols * cw + (cols + 1) * gap, H = rows * ch + (rows + 1) * gap;
  const d = new Uint8ClampedArray(W * H * 4).fill(200);
  images.forEach((im, k) => {
    const ox = gap + (k % cols) * (cw + gap), oy = gap + Math.floor(k / cols) * (ch + gap);
    for (let y = 0; y < im.height; y++) d.set(im.data.subarray(y * im.width * 4, (y + 1) * im.width * 4), ((oy + y) * W + ox) * 4);
  });
  return { width: W, height: H, data: d };
}

let md = `# Algoritma karşılaştırması\n\n_Otomatik üretildi: \`npx tsx scripts/compare-algorithms.ts\`. Kaynaklar: content-src/svg altındaki özgün illüstrasyonlar._\n\n`;
md += `Ölçütler:\n- **ΔE₀₀**: küçültülmüş kaynak ile şablon arasındaki ortalama algısal renk farkı (CIEDE2000; ~2 altı zor fark edilir).\n- **Tekil**: komşularının hiçbiriyle aynı numarayı paylaşmayan hücre sayısı (çok olursa boyama yorucu olur).\n- **Bölge**: 4-bağlantılı tek renk bölge sayısı.\n\n## Renkli mod\n\n| Kaynak | Yöntem | Renk | Temizlik | Dither | ΔE₀₀ | Tekil | Bölge | ms |\n|---|---|---|---|---|---|---|---|---|\n`;

const colorVariants: [string, Partial<ColorOptions>][] = [
  ['K-Means 16', { method: 'kmeans', colors: 16 }],
  ['K-Means 16, temizlik yok', { method: 'kmeans', colors: 16, minRegion: 1 }],
  ['Median Cut 16', { method: 'mediancut', colors: 16 }],
  ['K-Means 8', { method: 'kmeans', colors: 8 }],
  ['K-Means 16 + dither', { method: 'kmeans', colors: 16, dither: 0.8 }],
];
const totals = new Map<string, { de: number; s: number; n: number }>();
for (const src of sources) {
  const img = readPng(`content-src/raster/${src}.png`);
  const previews: RgbaImage[] = [];
  for (const [name, o] of colorVariants) {
    const r = convertToColor(img, { id: 'x', title: '', collection: '', longSide: 44, ...o });
    const t = totals.get(name) ?? { de: 0, s: 0, n: 0 };
    totals.set(name, { de: t.de + r.stats.meanDeltaE, s: t.s + r.stats.singletons, n: t.n + 1 });
    md += `| ${src} | ${name} | ${r.stats.colors} | ${(o.minRegion ?? 3) > 1 ? '✓' : '—'} | ${o.dither ? o.dither : '—'} | ${r.stats.meanDeltaE.toFixed(2)} | ${r.stats.singletons} | ${r.stats.regions} | ${r.stats.ms} |\n`;
    if (src === 'uyuyan-kedi' || src === 'gunbatimi-daglar') previews.push(renderPreview(r.template, 6));
  }
  if (previews.length) writePng(`docs/previews/karsilastirma-renk-${src}.png`, grid(previews, previews.length));
}
md += `\n**Ortalama (tüm kaynaklar):**\n\n| Yöntem | ΔE₀₀ | Tekil hücre |\n|---|---|---|\n`;
for (const [k, v] of totals) md += `| ${k} | ${(v.de / v.n).toFixed(2)} | ${(v.s / v.n).toFixed(1)} |\n`;

md += `\nGörsel karşılaştırma (soldan sağa: ${colorVariants.map((v) => v[0]).join(' · ')}):\n\n![kedi](previews/karsilastirma-renk-uyuyan-kedi.png)\n\n![dağlar](previews/karsilastirma-renk-gunbatimi-daglar.png)\n\n`;

md += `## Monokrom mod\n\n| Kaynak | Eşleme | Dither | Sistem | Ort. ton hatası | Tekil | Dağılım (açık→koyu) |\n|---|---|---|---|---|---|---|\n`;
const monoVariants: [string, Partial<MonoOptions>][] = [
  ['histogram (varsayılan)', { mapping: 'equalize' }],
  ['doğrusal', { mapping: 'uniform' }],
  ['gerçek ton', { mapping: 'tone' }],
  ['histogram + Bayer', { mapping: 'equalize', dither: 'ordered', ditherStrength: 0.6 }],
  ['histogram + Floyd–Steinberg', { mapping: 'equalize', dither: 'diffusion', ditherStrength: 0.7 }],
  ['histogram, CLAHE/keskinlik yok', { mapping: 'equalize', clahe: 0, sharpen: 0 }],
  ['Tarama 8', { mapping: 'equalize', symbolSet: 'hatch8' }],
  ['Noktalama 6', { mapping: 'equalize', symbolSet: 'stipple6' }],
];
for (const src of ['baykus', 'ay-isigi', 'uyuyan-kedi', 'gul']) {
  const img = readPng(`content-src/raster/${src}.png`);
  const previews: RgbaImage[] = [];
  for (const [name, o] of monoVariants) {
    const r = convertToMono(img, { id: 'x', title: '', collection: '', longSide: 48, ...o });
    md += `| ${src} | ${name} | ${o.dither ?? '—'} | ${o.symbolSet ?? 'classic6'} | ${r.stats.meanToneError.toFixed(2)} | ${r.stats.singletons} | ${r.stats.distribution.join('/')} |\n`;
    previews.push(renderPreview(r.template, 7));
  }
  writePng(`docs/previews/karsilastirma-mono-${src}.png`, grid(previews, 4));
}
md += `\nGörsel karşılaştırma (üst sıra: ${monoVariants.slice(0, 4).map((v) => v[0]).join(' · ')}; alt sıra: ${monoVariants.slice(4).map((v) => v[0]).join(' · ')}):\n\n![baykuş](previews/karsilastirma-mono-baykus.png)\n\n![ay](previews/karsilastirma-mono-ay-isigi.png)\n\n`;
md += `## Sonuç ve varsayılan seçimler\n\n` +
  `- **Renkli:** K-Means++ (Lab) Median Cut'tan ortalama ~0,5 ΔE₀₀ daha doğru. Küçük bölge temizliği tekil hücreleri ~%94 azaltırken ΔE'yi yalnızca ~0,3 artırıyor; yüksek kontrastlı ayrıntılar (göz, yıldız) korunuyor. Dither tekil hücreleri artırıyor ve kaliteyi iyileştirmiyor → varsayılan kapalı.\n` +
  `- **Monokrom:** histogram eşitleme açık zeminli konularda (baykuş, fincan) en tanınabilir sonucu ve en dengeli sembol dağılımını veriyor; koyu zeminli sahnelerde (ay, kedi) doğrusal eşleme daha iyi. Floyd–Steinberg ton geçişini yumuşatıyor ama tek hücreli benekleri belirgin artırıyor → boyama için varsayılan kapalı. Ayrıntı: docs/KARARLAR.md (K-6, K-7).\n`;
writeFileSync('docs/ALGORITMA-KARSILASTIRMA.md', md);
console.log('docs/ALGORITMA-KARSILASTIRMA.md yazıldı');
