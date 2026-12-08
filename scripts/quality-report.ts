/**
 * v0.3.0 görüntü kalitesi raporu: v0.2.1 (V1) ↔ v0.3.0 (V2) ve 120/200/300/400 çözünürlük.
 * Çıktı: docs/KALITE-RAPORU-v030.md, docs/previews/v030-*.png
 * Kullanım: npx tsx scripts/quality-report.ts
 */
import { writeFileSync } from 'node:fs';
import { convertToColorV1 } from '../src/imaging/colorPipelineV1';
import { convertToMonoV1 } from '../src/imaging/monoPipelineV1';
import { convertToColor } from '../src/imaging/colorPipeline';
import { convertToMono } from '../src/imaging/monoPipeline';
import { renderPreview } from '../src/imaging/preview';
import { coverCrop, resizeArea, type RgbaImage } from '../src/imaging/image';
import { edgeCorrelation, luma, ssim } from '../src/imaging/metrics';
import { LEVELS, type ProfileId } from '../src/imaging/profiles';
import type { Template } from '../src/core/types';
import { readPng, writePng } from './lib/png';

const SET: { file: string; name: string; profile: ProfileId; kind: string }[] = [
  { file: 'content-src/test-images/astronaut.png', name: 'astronot', profile: 'portre', kind: 'Gerçek portre fotoğrafı' },
  { file: 'content-src/test-images/anime-portre.png', name: 'anime', profile: 'anime', kind: 'Animasyon illüstrasyonu' },
  { file: 'content-src/test-images/chelsea.png', name: 'kedi', profile: 'genel', kind: 'Hayvan fotoğrafı' },
  { file: 'content-src/test-images/rocket.jpg', name: 'roket', profile: 'manzara', kind: 'Karmaşık arka plan' },
  { file: 'content-src/test-images/coffee.png', name: 'kahve', profile: 'genel', kind: 'Nesne / karmaşık arka plan' },
  { file: 'content-src/raster/gunbatimi-daglar.png', name: 'manzara', profile: 'manzara', kind: 'Manzara illüstrasyonu' },
];

function readImg(f: string): RgbaImage {
  if (f.endsWith('.png')) return readPng(f);
  // JPG: Playwright yerine pngjs kullanılamaz; betik çalışmadan önce PNG'ye çevrilmiş kopya beklenir
  return readPng(f.replace(/\.jpe?g$/, '.png'));
}

function colorMetrics(img: RgbaImage, t: Template) {
  const pv = renderPreview(t, 4);
  const crop = coverCrop(img.width, img.height, t.width / t.height);
  const src = resizeArea(img, crop, pv.width, pv.height);
  return { ssim: ssim(luma(pv), luma(src), pv.width, pv.height), edge: edgeCorrelation(luma(pv), luma(src), pv.width, pv.height) };
}

function monoMetrics(img: RgbaImage, t: Template) {
  const px = 6, pv = renderPreview(t, px), W = t.width, H = t.height;
  const far = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) s += pv.data[((y * px + j) * pv.width + x * px + i) * 4]; far[y * W + x] = s / (px * px); }
  const src = luma(resizeArea(img, coverCrop(img.width, img.height, W / H), W, H));
  return { ssim: ssim(far, src, W, H, 8) };
}

function hstack(images: RgbaImage[], gap = 8, bg = 210): RgbaImage {
  const H = Math.max(...images.map((i) => i.height)), W = images.reduce((a, i) => a + i.width, 0) + gap * (images.length + 1);
  const d = new Uint8ClampedArray(W * (H + gap * 2) * 4).fill(bg);
  let x0 = gap;
  for (const im of images) {
    for (let y = 0; y < im.height; y++) d.set(im.data.subarray(y * im.width * 4, (y + 1) * im.width * 4), ((y + gap) * W + x0) * 4);
    x0 += im.width + gap;
  }
  return { width: W, height: H + gap * 2, data: d };
}
function crop(img: RgbaImage, x: number, y: number, w: number, h: number): RgbaImage {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) d.set(img.data.subarray(((y + j) * img.width + x) * 4, ((y + j) * img.width + x + w) * 4), j * w * 4);
  return { width: w, height: h, data: d };
}
/** Hedef genişliğe en yakın tam sayı hücre boyutuyla önizleme. */
const pv = (t: Template, width: number, mode: 'final' | 'gray' = 'final') => renderPreview(t, Math.max(1, Math.round(width / t.width)), mode);

let md = `# Görüntü kalitesi raporu — v0.3.0\n\n_Otomatik üretildi: \`npx tsx scripts/quality-report.ts\` (${new Date().toISOString().slice(0, 10)}). Test görselleri: content-src/test-images/KAYNAK.md._\n\n`;
md += `**Ölçüler.** ΔE₀₀: küçültülmüş kaynağa ortalama renk farkı (düşük iyi). **SSIM**: sonuç hücre başına 4 px çizilip aynı boyuttaki gerçek kaynakla karşılaştırılır (yapısal benzerlik, yüksek iyi). **Kenar**: Sobel kenar haritalarının korelasyonu. **Tekil**: hiçbir komşusuyla aynı numarayı paylaşmayan hücre. Monokromda **SSIM (uzak)**: gerçek semboller çizilir, ekrandaki gibi (sRGB) hücre başına ortalanır ve kaynağın parlaklığıyla karşılaştırılır.\n\n`;
md += `> Sayısal ölçüler tek başına başarı ölçütü değildir: kenar korelasyonu, kaynağın kenar yumuşatmasını (antialiasing) referans aldığı için keskin konturları cezalandırabilir. Her satır görsellerle birlikte değerlendirilmiştir.\n\n`;

md += `## 1. Renkli: v0.2.1 ↔ v0.3.0 (120 hücre, 36 renk)\n\n| Görsel | Tür | Profil | Sürüm | ΔE₀₀ | SSIM | Kenar | Tekil | Süre |\n|---|---|---|---|---|---|---|---|---|\n`;
const colorStrip: RgbaImage[] = [], faceStrip: RgbaImage[] = [];
for (const s of SET) {
  const img = readImg(s.file);
  const base = { id: 'x', title: '', collection: '', longSide: 120, colors: 36 };
  const v1 = convertToColorV1(img, base), v2 = convertToColor(img, { ...base, profile: s.profile });
  for (const [tag, r] of [['v0.2.1', v1], ['v0.3.0', v2]] as const) {
    const m = colorMetrics(img, r.template);
    md += `| ${s.name} | ${s.kind} | ${tag === 'v0.3.0' ? s.profile : '—'} | ${tag} | ${r.stats.meanDeltaE.toFixed(2)} | ${m.ssim.toFixed(3)} | ${m.edge.toFixed(3)} | ${r.stats.singletons} | ${r.stats.ms} ms |\n`;
  }
  if (s.name === 'astronot' || s.name === 'anime' || s.name === 'kedi') {
    const a = pv(v1.template, 360), b = pv(v2.template, 360);
    colorStrip.push(hstack([a, b]));
    const fc = (im: RgbaImage, x: number, y: number, w: number, h: number) => crop(im, Math.round(im.width * x), Math.round(im.height * y), Math.round(im.width * w), Math.round(im.height * h));
    if (s.name === 'astronot') faceStrip.push(fc(a, 0.36, 0.07, 0.28, 0.24), fc(b, 0.36, 0.07, 0.28, 0.24));
    if (s.name === 'anime') faceStrip.push(fc(a, 0.25, 0.38, 0.5, 0.2), fc(b, 0.25, 0.38, 0.5, 0.2));
  }
}
writePng('docs/previews/v030-renk-v021-v030.png', hstack(colorStrip, 14));
const up = (im: RgbaImage, k: number): RgbaImage => { const d = new Uint8ClampedArray(im.width * k * im.height * k * 4); for (let y = 0; y < im.height * k; y++) for (let x = 0; x < im.width * k; x++) d.set(im.data.subarray(((Math.floor(y / k)) * im.width + Math.floor(x / k)) * 4, ((Math.floor(y / k)) * im.width + Math.floor(x / k)) * 4 + 4), (y * im.width * k + x) * 4); return { width: im.width * k, height: im.height * k, data: d }; };
writePng('docs/previews/v030-yuz-yakin.png', hstack(faceStrip.map((f) => up(f, 2)), 10));
md += `\n![v0.2.1 ↔ v0.3.0](previews/v030-renk-v021-v030.png)\n\n_Her çiftte solda v0.2.1, sağda v0.3.0 (astronot · anime · kedi)._\n\n**Yüz detayı (2× büyütülmüş):** astronot v0.2.1 · v0.3.0 · anime v0.2.1 · v0.3.0\n\n![yüzler](previews/v030-yuz-yakin.png)\n\n`;

md += `## 2. Renkli: çözünürlük karşılaştırması (v0.3.0)\n\n| Görsel | Seviye | Izgara | Hücre | Renk | ΔE₀₀ | SSIM | Tekil | Süre |\n|---|---|---|---|---|---|---|---|---|\n`;
const resStrip: RgbaImage[] = [];
for (const s of SET.slice(0, 2)) {
  const img = readImg(s.file);
  for (const L of LEVELS.filter((l) => l.longSide >= 120)) {
    const colors = Math.round((L.colors[0] + L.colors[1]) / 2);
    const r = convertToColor(img, { id: 'x', title: '', collection: '', longSide: L.longSide, colors, profile: s.profile });
    const m = colorMetrics(img, r.template);
    md += `| ${s.name} | ${L.name} | ${r.template.width}×${r.template.height} | ${(r.template.width * r.template.height).toLocaleString('tr-TR')} | ${r.stats.colors} | ${r.stats.meanDeltaE.toFixed(2)} | ${m.ssim.toFixed(3)} | ${r.stats.singletons} | ${r.stats.ms} ms |\n`;
    if (s.name === 'astronot') {
      const full = pv(r.template, 800);
      resStrip.push(crop(full, Math.round(full.width * 0.36), Math.round(full.height * 0.07), Math.round(full.width * 0.28), Math.round(full.height * 0.24)));
    }
  }
}
// eşit boyuta getir
const target = 300;
writePng('docs/previews/v030-cozunurluk.png', hstack(resStrip.map((im) => { const k = target / im.width; const out = resizeArea(im, { x: 0, y: 0, w: im.width, h: im.height }, target, Math.round(im.height * k)); return out; }), 10));
md += `\n**Yüz bölgesi, 120 · 200 · 300 · 400 hücre (Zor · Uzman · Usta · Ekstrem):**\n\n![çözünürlük](previews/v030-cozunurluk.png)\n\n`;

md += `## 3. Monokrom: v0.2.1 ↔ v0.3.0 (120 hücre)\n\n| Görsel | Sürüm | Sistem | SSIM (uzak) | Tekil | Süre |\n|---|---|---|---|---|---|\n`;
const monoStrip: RgbaImage[] = [];
for (const s of SET) {
  const img = readImg(s.file);
  const v1 = convertToMonoV1(img, { id: 'x', title: '', collection: '', longSide: 120, symbolSet: 'classic6' });
  const v2 = convertToMono(img, { id: 'x', title: '', collection: '', longSide: 120, profile: s.profile });
  for (const [tag, r] of [['v0.2.1', v1], ['v0.3.0', v2]] as const) {
    const m = monoMetrics(img, r.template);
    md += `| ${s.name} | ${tag} | ${(r.template as { symbolSet: string }).symbolSet} | ${m.ssim.toFixed(3)} | ${r.stats.singletons} | ${r.stats.ms} ms |\n`;
  }
  if (s.name === 'astronot' || s.name === 'kedi' || s.name === 'anime') monoStrip.push(hstack([pv(v1.template, 360), pv(v2.template, 360)]));
}
writePng('docs/previews/v030-mono-v021-v030.png', hstack(monoStrip, 14));
md += `\n![monokrom](previews/v030-mono-v021-v030.png)\n\n_Gerçek sembol çıktıları (3 px/hücre). Her çiftte solda v0.2.1 Klasik 6, sağda v0.3.0 Ton sistemi._\n\n`;

md += `## 4. Monokrom: çözünürlük karşılaştırması (v0.3.0, astronot)\n\n| Seviye | Izgara | Sistem | SSIM (uzak) | Tekil | Süre |\n|---|---|---|---|---|---|\n`;
const img0 = readImg(SET[0].file);
const monoRes: RgbaImage[] = [];
for (const L of LEVELS.filter((l) => l.longSide >= 120)) {
  const sys = L.longSide >= 300 ? 'ton10' : 'ton8';
  const r = convertToMono(img0, { id: 'x', title: '', collection: '', longSide: L.longSide, profile: 'portre', symbolSet: sys });
  const m = monoMetrics(img0, r.template);
  md += `| ${L.name} | ${r.template.width}×${r.template.height} | ${sys} | ${m.ssim.toFixed(3)} | ${r.stats.singletons} | ${r.stats.ms} ms |\n`;
  const full = renderPreview(r.template, Math.max(2, Math.round(1200 / r.template.width)));
  const face = crop(full, Math.round(full.width * 0.36), Math.round(full.height * 0.07), Math.round(full.width * 0.28), Math.round(full.height * 0.24));
  monoRes.push(resizeArea(face, { x: 0, y: 0, w: face.width, h: face.height }, 300, Math.round((face.height * 300) / face.width)));
}
writePng('docs/previews/v030-mono-cozunurluk.png', hstack(monoRes, 10));
md += `\n**Yüz bölgesi, gerçek semboller, 120 · 200 · 300 · 400 hücre:**\n\n![monokrom çözünürlük](previews/v030-mono-cozunurluk.png)\n\n`;
writeFileSync('docs/KALITE-RAPORU-v030.md', md);
console.log('docs/KALITE-RAPORU-v030.md yazıldı');
