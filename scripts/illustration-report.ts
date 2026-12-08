/**
 * v0.3.1 illüstrasyon raporu: iki aşamalı illüstrasyon dönüşümü ↔ doğrudan fotoğraf dönüşümü,
 * tarzlar, öncelikli boyutlar, klasik yöntem alternatifleri ve monokrom.
 * Çıktı: docs/ILLUSTRASYON-RAPORU-v031.md, docs/previews/v031-*.png
 * Kullanım: npx tsx scripts/illustration-report.ts
 */
import { writeFileSync } from 'node:fs';
import { convertToColor } from '../src/imaging/colorPipeline';
import { convertToMono } from '../src/imaging/monoPipeline';
import { convertIllustrated } from '../src/imaging/illustrationPipeline';
import { kuwahara, STYLES, ILLUSTRATION_PRESETS, type StyleId } from '../src/imaging/illustrate';
import { renderPreview } from '../src/imaging/preview';
import { coverCrop, resizeArea, type RgbaImage } from '../src/imaging/image';
import { luma, ssim } from '../src/imaging/metrics';
import { labelRegions } from '../src/imaging/cleanup';
import { decodeTemplate } from '../src/core/codec';
import { BLANK, type Template } from '../src/core/types';
import { readPng, writePng } from './lib/png';

const SET = [
  { file: 'astronaut.png', name: 'astronot', kind: 'Gerçek portre fotoğrafı (kamu malı)' },
  { file: 'sentetik-gozluk-sakal.png', name: 'gözlük-sakal', kind: 'Sentetik portre: gözlük, sakal (bu proje için çizildi)' },
  { file: 'chelsea.png', name: 'kedi', kind: 'Hayvan fotoğrafı (CC0)' },
  { file: 'coffee.png', name: 'kahve', kind: 'Nesne, karmaşık arka plan (CC0)' },
  { file: 'rocket.png', name: 'roket', kind: 'Karmaşık sahne (kamu malı)' },
];
const DIR = 'content-src/test-images/';
const PW = 240, PH = 320; // panel boyutu (3:4)

function nearestTo(im: RgbaImage, W: number, H: number): RgbaImage {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (Math.floor((y * im.height) / H) * im.width + Math.floor((x * im.width) / W)) * 4; d.set(im.data.subarray(s, s + 4), (y * W + x) * 4); }
  return { width: W, height: H, data: d };
}
const smooth = (im: RgbaImage, W = PW, H = PH) => resizeArea(im, { x: 0, y: 0, w: im.width, h: im.height }, W, H);
/** Şablonun tamamlanmış hâli, panel boyutunda (renkli: hücreler; monokrom: gerçek semboller). */
function tplPanel(t: Template, W = PW, H = PH): RgbaImage {
  if (t.kind === 'monochrome') { const px = Math.max(2, Math.ceil(H / t.height)); return smooth(renderPreview(t, px), W, H); }
  return nearestTo(renderPreview(t, 1), W, H);
}
function grid(rows: RgbaImage[][], gap = 6, bg = 214): RgbaImage {
  const cw = Math.max(...rows.flat().map((i) => i.width)), chh = Math.max(...rows.flat().map((i) => i.height));
  const cols = Math.max(...rows.map((r) => r.length));
  const W = cols * (cw + gap) + gap, H = rows.length * (chh + gap) + gap;
  const d = new Uint8ClampedArray(W * H * 4).fill(bg);
  rows.forEach((r, ry) => r.forEach((im, rx) => { const x0 = gap + rx * (cw + gap), y0 = gap + ry * (chh + gap); for (let y = 0; y < im.height; y++) d.set(im.data.subarray(y * im.width * 4, (y + 1) * im.width * 4), ((y0 + y) * W + x0) * 4); }));
  return { width: W, height: H, data: d };
}

/** Boyama keyfi ölçüleri (hücre düzeyi). */
function paintability(t: Template) {
  const d = decodeTemplate(t), w = t.width, h = t.height, cells = d.cells as Uint8Array;
  const { sizes, colors } = labelRegions(cells, w, h);
  let regions = 0, small = 0, smallCells = 0, painted = 0;
  sizes.forEach((s, k) => { if (colors[k] === BLANK) return; regions++; painted += s; if (s < 4) { small++; smallCells += s; } });
  let diff = 0, pairs = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x < w - 1) { pairs++; if (cells[i] !== cells[i + 1]) diff++; } if (y < h - 1) { pairs++; if (cells[i] !== cells[i + w]) diff++; } }
  return { cells: painted, colors: t.palette.length, regions, meanRegion: painted / regions, smallPct: (100 * smallCells) / painted, edgePct: (100 * diff) / pairs };
}
function similarity(img: RgbaImage, t: Template) {
  const pv = renderPreview(t, 4);
  const src = resizeArea(img, coverCrop(img.width, img.height, t.width / t.height), pv.width, pv.height);
  return ssim(luma(pv), luma(src), pv.width, pv.height);
}
const fmt = (n: number, k = 1) => n.toLocaleString('tr-TR', { maximumFractionDigits: k, minimumFractionDigits: k });
const base = (id: string) => ({ id, title: '', collection: '' });

let md = `# İllüstrasyon dönüşümü raporu — v0.3.1\n\n_Otomatik üretildi: \`npx tsx scripts/illustration-report.ts\` (${new Date().toISOString().slice(0, 10)}). Test görselleri: content-src/test-images/KAYNAK.md._\n\n`;
md += `> **Önemli:** v0.3.1 illüstrasyon dönüşümü **klasik görüntü işlemedir** (kenar koruyan süzgeç, graf tabanlı bölütleme, yüz/ten sezgileri, hücre gölgelendirme, renk uyumu, çizgi). Öğrenilmiş bir model (yapay zekâ) kullanmaz; "yapay zekâ stil aktarımı" değildir. Yapay zekâ seçenekleri ayrı bir belgede değerlendirildi: [ILLUSTRASYON-ARASTIRMA.md](ILLUSTRASYON-ARASTIRMA.md).\n\n`;
md += `**Boyama keyfi ölçüleri** (hücre düzeyinde): **Bölge** = aynı renkli bitişik hücre grubu; **Ort. bölge** = bölge başına ortalama hücre (büyük → sakin, geniş alanlar); **Kırıntı** = 4 hücreden küçük bölgelerdeki hücrelerin oranı (düşük → daha az didik didik iş); **Geçiş** = komşu hücre çiftlerinde renk değişimi oranı (düşük → daha az parçalı). **SSIM** fotoğrafa yapısal benzerliktir: illüstrasyon bilinçli olarak fotoğraftan uzaklaştığı için düşük olması beklenir; estetik ölçüsü değildir.\n\n`;

// 1) Başarı ölçütü
md += `## 1. Başarı ölçütü: 10.800 hücre / 24 renk illüstrasyon ↔ 120.000 hücre doğrudan dönüşüm\n\nHer satırda soldan sağa: **orijinal** · **v0.3.0 doğrudan, 300×400 (120.000 hücre, 80 renk)** · **v0.3.0 doğrudan, 90×120, 24 renk** (aynı hücre bütçesi) · **v0.3.1 illüstrasyon (1. aşama)** · **v0.3.1 boyama şablonu, 90×120, 24 renk** (tarz: Animasyon). Hepsi aynı ekran boyutunda.\n\n`;
md += `| Görsel | Yöntem | Hücre | Renk | Bölge | Ort. bölge | Kırıntı | Geçiş | SSIM | Süre |\n|---|---|---|---|---|---|---|---|---|---|\n`;
const rows1: RgbaImage[][] = [];
const imgs = SET.map((s) => ({ ...s, img: readPng(DIR + s.file) }));
for (const s of imgs) {
  const crop = coverCrop(s.img.width, s.img.height, 3 / 4);
  const prof = s.name === 'astronot' || s.name === 'gözlük-sakal' ? 'portre' : s.name === 'roket' ? 'manzara' : 'genel';
  const big = convertToColor(s.img, { ...base('b'), longSide: 400, colors: 80, crop, profile: prof });
  const same = convertToColor(s.img, { ...base('s'), longSide: 120, colors: 24, crop, profile: prof });
  const ill = convertIllustrated('color', s.img, { ...base('i'), longSide: 120, colors: 24, crop, style: 'anime' });
  rows1.push([smooth(resizeArea(s.img, crop, PW * 2, PH * 2)), tplPanel(big.template), tplPanel(same.template), smooth(ill.illustration.image), tplPanel(ill.template)]);
  for (const [lbl, t, ms] of [['Doğrudan 300×400', big.template, big.stats.ms], ['Doğrudan 90×120', same.template, same.stats.ms], ['**İllüstrasyon 90×120**', ill.template, ill.stats.ms]] as const) {
    const p = paintability(t);
    md += `| ${s.name} | ${lbl} | ${p.cells.toLocaleString('tr-TR')} | ${p.colors} | ${p.regions.toLocaleString('tr-TR')} | ${fmt(p.meanRegion)} | %${fmt(p.smallPct)} | %${fmt(p.edgePct)} | ${similarity(s.img, t).toFixed(3)} | ${ms} ms |\n`;
  }
}
writePng('docs/previews/v031-basari-olcutu.png', grid(rows1));
md += `\n![başarı ölçütü](previews/v031-basari-olcutu.png)\n\n`;

// 2) Tarzlar
md += `## 2. Tarzlar (90×120, 24 renk)\n\nÜst satır: 1. aşama illüstrasyon; alt satır: boyama şablonu. Soldan sağa: ${Object.values(STYLES).map((s) => s.name).join(' · ')}.\n\n`;
for (const name of ['astronot', 'gözlük-sakal']) {
  const s = imgs.find((x) => x.name === name)!;
  const crop = coverCrop(s.img.width, s.img.height, 3 / 4);
  const top: RgbaImage[] = [], bottom: RgbaImage[] = [];
  md += `**${name}:** `;
  for (const st of Object.keys(STYLES) as StyleId[]) {
    const r = convertIllustrated('color', s.img, { ...base('t'), longSide: 120, colors: 24, crop, style: st });
    top.push(smooth(r.illustration.image)); bottom.push(tplPanel(r.template));
    const p = paintability(r.template);
    md += `${STYLES[st].name} ${p.colors} renk / ${p.regions} bölge / kırıntı %${fmt(p.smallPct)} · `;
  }
  writePng(`docs/previews/v031-tarzlar-${name === 'astronot' ? 'astronot' : 'sentetik'}.png`, grid([top, bottom]));
  md += `\n\n![tarzlar ${name}](previews/v031-tarzlar-${name === 'astronot' ? 'astronot' : 'sentetik'}.png)\n\n`;
}

// 3) Öncelikli boyutlar
md += `## 3. Öncelikli kalite hedefleri (Animasyon tarzı)\n\n| Görsel | Boyut | Renk | Bölge | Ort. bölge | Kırıntı | Geçiş | Süre |\n|---|---|---|---|---|---|---|---|\n`;
const rows3: RgbaImage[][] = [];
for (const name of ['astronot', 'gözlük-sakal', 'kedi']) {
  const s = imgs.find((x) => x.name === name)!;
  const crop = coverCrop(s.img.width, s.img.height, 3 / 4);
  const row: RgbaImage[] = [];
  for (const p of ILLUSTRATION_PRESETS) {
    const r = convertIllustrated('color', s.img, { ...base('p'), longSide: p.longSide, colors: p.colors, crop, style: 'anime' });
    row.push(tplPanel(r.template));
    const q = paintability(r.template);
    md += `| ${name} | ${r.template.width}×${r.template.height} | ${q.colors} | ${q.regions} | ${fmt(q.meanRegion)} | %${fmt(q.smallPct)} | %${fmt(q.edgePct)} | ${r.stats.ms} ms |\n`;
  }
  rows3.push(row);
}
writePng('docs/previews/v031-boyutlar.png', grid(rows3));
md += `\n_Soldan sağa: 60×80 / 14 renk · 90×120 / 20 renk · 150×200 / 28 renk._\n\n![boyutlar](previews/v031-boyutlar.png)\n\n`;

// 4) Klasik yöntem karşılaştırması
md += `## 4. Klasik yöntemlerin karşılaştırması (astronot, 90×120, 24 renk)\n\nSoldan sağa: **A** v0.3.0 doğrudan (bilateral + K-Means) · **B** Kuwahara süzgeci + K-Means · **C** yalnız bölütleme + düz renk (yüz, gölge, çizgi, konu ayrımı kapalı) · **D** C + konu/arka plan ayrımı ve yüz tonları · **E** tam hat (D + hücre gölgesi + çizgiler + renk uyumu). Üst satır tamamlanmış şablon, alt satır yüz yakın plan.\n\n| Yöntem | Bölge | Ort. bölge | Kırıntı | Geçiş | SSIM |\n|---|---|---|---|---|---|\n`;
{
  const s = imgs[0], crop = coverCrop(s.img.width, s.img.height, 3 / 4);
  const work = resizeArea(s.img, crop, 450, 600);
  const kw = kuwahara(kuwahara(work, 4), 3);
  const A = convertToColor(s.img, { ...base('a'), longSide: 120, colors: 24, crop, profile: 'portre' }).template;
  const B = convertToColor(kw, { ...base('k'), longSide: 120, colors: 24, profile: 'anime' }).template;
  const C = convertIllustrated('color', s.img, { ...base('c'), longSide: 120, colors: 24, crop, style: 'anime', disable: { lines: true, shading: true, subject: true, face: true } }).template;
  const D = convertIllustrated('color', s.img, { ...base('d'), longSide: 120, colors: 24, crop, style: 'anime', disable: { lines: true, shading: true } }).template;
  const E = convertIllustrated('color', s.img, { ...base('e'), longSide: 120, colors: 24, crop, style: 'anime' }).template;
  const top: RgbaImage[] = [], bottom: RgbaImage[] = [];
  for (const [k, t] of [['A', A], ['B', B], ['C', C], ['D', D], ['E', E]] as const) {
    const p = paintability(t);
    md += `| ${k} | ${p.regions} | ${fmt(p.meanRegion)} | %${fmt(p.smallPct)} | %${fmt(p.edgePct)} | ${similarity(s.img, t).toFixed(3)} |\n`;
    top.push(tplPanel(t));
    const full = renderPreview(t, 8);
    const fx = Math.round(full.width * 0.25), fy = Math.round(full.height * 0.02), fw2 = Math.round(full.width * 0.42);
    const d = new Uint8ClampedArray(fw2 * fw2 * 4);
    for (let y = 0; y < fw2; y++) d.set(full.data.subarray(((fy + y) * full.width + fx) * 4, ((fy + y) * full.width + fx + fw2) * 4), y * fw2 * 4);
    bottom.push(nearestTo({ width: fw2, height: fw2, data: d }, PW, PW));
  }
  writePng('docs/previews/v031-yontemler.png', grid([top, bottom]));
  md += `\n![yöntemler](previews/v031-yontemler.png)\n\n`;
}

// 5) Monokrom
md += `## 5. Monokrom: doğrudan ↔ illüstrasyon kaynağı (90×120, Ton 8, gerçek semboller)\n\nHer çiftte solda v0.3.0 doğrudan, sağda v0.3.1 illüstrasyon kaynağı (Animasyon; sağdan ikinci: Siyah Beyaz İllüstrasyon).\n\n| Görsel | Kaynak | Bölge | Ort. bölge | Kırıntı | Geçiş |\n|---|---|---|---|---|---|\n`;
{
  const row: RgbaImage[] = [];
  for (const name of ['astronot', 'gözlük-sakal']) {
    const s = imgs.find((x) => x.name === name)!, crop = coverCrop(s.img.width, s.img.height, 3 / 4);
    const dm = convertToMono(s.img, { ...base('m'), longSide: 120, crop, symbolSet: 'ton8', profile: 'portre' }).template;
    const im = convertIllustrated('monochrome', s.img, { ...base('n'), longSide: 120, colors: 24, crop, style: 'anime', symbolSet: 'ton8' }).template;
    const bw = convertIllustrated('monochrome', s.img, { ...base('w'), longSide: 120, colors: 24, crop, style: 'siyahbeyaz', symbolSet: 'ton8' }).template;
    for (const [k, t] of [['Doğrudan', dm], ['İllüstrasyon (Animasyon)', im], ['Siyah Beyaz İllüstrasyon', bw]] as const) {
      const p = paintability(t);
      md += `| ${name} | ${k} | ${p.regions} | ${fmt(p.meanRegion)} | %${fmt(p.smallPct)} | %${fmt(p.edgePct)} |\n`;
    }
    row.push(tplPanel(dm), tplPanel(im), tplPanel(bw));
  }
  writePng('docs/previews/v031-monokrom.png', grid([row]));
  md += `\n![monokrom](previews/v031-monokrom.png)\n\n`;
}
writeFileSync('docs/ILLUSTRASYON-RAPORU-v031.md', md);
console.log('rapor yazıldı');
