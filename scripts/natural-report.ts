/**
 * v0.3.2 kalite raporu: Doğal Piksel (v0.3.2) ↔ Klasik (v0.3.0) ↔ Sanatsal (v0.3.1).
 * Aynı kaynak, aynı çözünürlük (10.800 hücre), aynı renk bütçesi.
 * Ayrıca ImageMagick referans zinciriyle hücre hücre eşdeğerlik denetimi.
 *
 * Önce: ./scripts/fetch-test-images.sh   (dış test görselleri; depoya eklenmez)
 * Kullanım: npx tsx scripts/natural-report.ts
 * Çıktı: docs/KALITE-RAPORU-v032.md, docs/previews/v032-*.png
 */
import { execSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { convertToColor } from '../src/imaging/colorPipeline';
import { convertToMono } from '../src/imaging/monoPipeline';
import { convertIllustrated } from '../src/imaging/illustrationPipeline';
import { convertNatural, looksLikeIllustration } from '../src/imaging/naturalPipeline';
import { boxResizeSrgb } from '../src/imaging/natural';
import { renderPreview } from '../src/imaging/preview';
import { coverCrop, resizeArea, type RgbaImage } from '../src/imaging/image';
import { deltaE2000, rgbToLab } from '../src/imaging/color';
import { luma, ssim } from '../src/imaging/metrics';
import { regionStats } from '../src/imaging/cleanup';
import { decodeTemplate, hexToRgb } from '../src/core/codec';
import { BLANK, type Template } from '../src/core/types';
import type { ProfileId } from '../src/imaging/profiles';
import { readPng, writePng } from './lib/png';

type Item = { file: string; name: string; cat: string; lic: string; aspect: number; profile: ProfileId; face?: [number, number, number]; fy?: number };
const T = 'content-src/test-images/', X = T + 'ext/';
const SET: Item[] = [
  { file: T + 'astronaut.png', name: 'astronot', cat: 'Tek kişilik portre', lic: 'Kamu malı (NASA)', aspect: 3 / 4, profile: 'portre', face: [0.25, 0.02, 0.42] },
  { file: X + 'obama.png', name: 'portre-2', cat: 'Tek kişilik portre, koyu ten', lic: 'Kamu malı (ABD hükümeti resmî portresi)', aspect: 3 / 4, profile: 'portre', face: [0.3, 0.06, 0.4] },
  { file: X + 'biden.png', name: 'portre-3', cat: 'Yaşlı erkek, boy portre', lic: 'Kamu malı (ABD hükümeti fotoğrafı)', aspect: 3 / 4, profile: 'portre', face: [0.3, 0.03, 0.4], fy: 0.2 },
  { file: X + 'grace_hopper.png', name: 'gozluklu', cat: 'Gözlüklü portre', lic: 'Kamu malı (ABD Donanması)', aspect: 3 / 4, profile: 'portre', face: [0.22, 0.12, 0.52] },
  { file: T + 'sentetik-gozluk-sakal.png', name: 'sakalli', cat: 'Gözlüklü ve sakallı (sentetik)', lic: 'Proje (özgün çizim)', aspect: 3 / 4, profile: 'portre', face: [0.28, 0.17, 0.44] },
  { file: X + 'cift-birlesik.png', name: 'cift', cat: 'Çift portresi (iki kamu malı portre birleştirildi)', lic: 'Kamu malı', aspect: 4 / 3, profile: 'portre' },
  { file: X + 'obama3.png', name: 'ic-mekan', cat: 'Karmaşık arka plan (iç mekân)', lic: 'Kamu malı (ABD hükümeti fotoğrafı)', aspect: 3 / 4, profile: 'genel', fy: 0.3 },
  { file: X + 'camera.png', name: 'kamera', cat: 'Siyah-beyaz fotoğraf, kişi', lic: 'CC0 (Lav Varshney)', aspect: 1, profile: 'genel' },
  { file: T + 'anime-portre.png', name: 'anime', cat: 'Hazır animasyon illüstrasyonu', lic: 'Proje (özgün çizim)', aspect: 3 / 4, profile: 'anime', face: [0.28, 0.2, 0.44] },
  { file: 'content-src/raster/baykus.png', name: 'baykus', cat: 'Hazır illüstrasyon', lic: 'Proje (özgün çizim)', aspect: 3 / 4, profile: 'anime' },
  { file: T + 'chelsea.png', name: 'kedi', cat: 'Evcil hayvan', lic: 'CC0 (Stefan van der Walt)', aspect: 3 / 4, profile: 'genel' },
  { file: T + 'coffee.png', name: 'kahve', cat: 'Nesne, karmaşık arka plan', lic: 'CC0 (Rachel Michetti)', aspect: 4 / 3, profile: 'genel' },
  { file: T + 'rocket.png', name: 'roket', cat: 'Karmaşık sahne', lic: 'Kamu malı (SpaceX/NASA)', aspect: 3 / 4, profile: 'manzara' },
  { file: X + 'china.png', name: 'tapinak', cat: 'Manzara / mimari', lic: 'CC BY 2.0 (danielbuechele, Flickr)', aspect: 4 / 3, profile: 'manzara' },
  { file: X + 'flower.png', name: 'cicek', cat: 'Doğa', lic: 'CC BY 2.0 (vultilion, Flickr)', aspect: 4 / 3, profile: 'genel' },
  { file: 'content-src/raster/gunbatimi-daglar.png', name: 'daglar', cat: 'Manzara illüstrasyonu', lic: 'Proje (özgün çizim)', aspect: 4 / 3, profile: 'manzara' },
];

const PW = 240;
const nearestTo = (im: RgbaImage, W: number, H: number): RgbaImage => {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (Math.floor((y * im.height) / H) * im.width + Math.floor((x * im.width) / W)) * 4; d.set(im.data.subarray(s, s + 4), (y * W + x) * 4); }
  return { width: W, height: H, data: d };
};
const tpl = (t: Template, W: number, H: number) => (t.kind === 'monochrome' ? resizeArea(renderPreview(t, Math.max(3, Math.ceil(H / t.height))), { x: 0, y: 0, w: Math.max(3, Math.ceil(H / t.height)) * t.width, h: Math.max(3, Math.ceil(H / t.height)) * t.height }, W, H) : nearestTo(renderPreview(t, 1), W, H));
function grid(rows: RgbaImage[][], gap = 6, bg = 214): RgbaImage {
  const cw = Math.max(...rows.flat().map((i) => i.width)), chh = Math.max(...rows.flat().map((i) => i.height));
  const cols = Math.max(...rows.map((r) => r.length));
  const W = cols * (cw + gap) + gap, H = rows.length * (chh + gap) + gap;
  const d = new Uint8ClampedArray(W * H * 4).fill(bg);
  rows.forEach((r, ry) => r.forEach((im, rx) => { const x0 = gap + rx * (cw + gap), y0 = gap + ry * (chh + gap); for (let y = 0; y < im.height; y++) d.set(im.data.subarray(y * im.width * 4, (y + 1) * im.width * 4), ((y0 + y) * W + x0) * 4); }));
  return { width: W, height: H, data: d };
}
function crop(im: RgbaImage, fx: number, fy: number, fw: number): RgbaImage {
  const x = Math.round(fx * im.width), y = Math.round(fy * im.height), w = Math.round(fw * im.width);
  const d = new Uint8ClampedArray(w * w * 4);
  for (let j = 0; j < w; j++) d.set(im.data.subarray(((y + j) * im.width + x) * 4, ((y + j) * im.width + x + w) * 4), j * w * 4);
  return { width: w, height: w, data: d };
}
/** ΔE₀₀: şablonun her hücresi ↔ aynı hücrenin Box küçültülmüş kaynak rengi (ortak referans). */
function deltaE(t: Template, base: RgbaImage) {
  const cells = decodeTemplate(t).cells, pal = t.palette.map((p) => rgbToLab(...hexToRgb((p as { hex: string }).hex)));
  let s = 0, n = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i] !== BLANK) { s += deltaE2000(rgbToLab(base.data[i * 4], base.data[i * 4 + 1], base.data[i * 4 + 2]), pal[cells[i]]); n++; }
  return s / n;
}
function similarity(img: RgbaImage, t: Template, c?: { x: number; y: number; w: number; h: number }) {
  const pv = renderPreview(t, 4);
  const src = resizeArea(img, c ?? coverCrop(img.width, img.height, t.width / t.height), pv.width, pv.height);
  return ssim(luma(pv), luma(src), pv.width, pv.height);
}
const fmt = (v: number, k = 1) => v.toLocaleString('tr-TR', { maximumFractionDigits: k, minimumFractionDigits: k });
const B = (id: string) => ({ id, title: '', collection: '' });

let md = `# Görüntü kalitesi raporu — v0.3.2 Doğal Piksel\n\n_Otomatik üretildi: \`npx tsx scripts/natural-report.ts\` (${new Date().toISOString().slice(0, 10)}). Dış test görselleri \`scripts/fetch-test-images.sh\` ile PyPI paketlerinden çıkarılır ve depoya eklenmez; lisanslar aşağıda._\n\n`;
md += `**Karşılaştırma koşulları:** her görsel için aynı kırpma, aynı çözünürlük (90×120 veya 120×90 = **10.800 hücre**) ve aynı renk bütçesi. Doğal Piksel'e "en fazla 32 renk" verilir; gerçek renk sayısı (ör. 27) Klasik ve Sanatsal motorlara da aynen verilir. Sanatsal: Animasyon tarzı; tablolarda uygulamadaki davranıştan bağımsız ham v0.3.1 çıktısı gösterilir (uygulamada hazır illüstrasyonlara uygulanmaz).\n\n`;
md += `**Ölçüler:** ΔE₀₀ = hücre rengi ↔ aynı hücrenin alan ortalamalı kaynak rengi (düşük iyi). SSIM = şablon hücre başına 4 px çizilip kaynakla yapısal benzerlik (yüksek iyi). Tekil = hiçbir komşusuyla aynı renkte olmayan hücre. Bölge = aynı renkli bitişik hücre grubu. **Sayılar tek başına karar vermez; görseller birlikte değerlendirildi.**\n\n`;

// 0) ImageMagick eşdeğerliği
md += `## 0. ImageMagick referansıyla eşdeğerlik\n\n\`convert input -filter Box -resize WxH! base.png\` + \`convert base.png -quantize Lab +dither -colors 32 out.png\` (ImageMagick 6.9.12 Q16) ile TypeScript motorunun çıktısı hücre hücre karşılaştırıldı.\n\n| Görsel | Hücre | IM renk | TS renk | Aynı hücre (küçültme) | Aynı hücre (son çıktı) |\n|---|---|---|---|---|---|\n`;
const tmp = '/tmp/renkli-im';
execSync(`mkdir -p ${tmp}`);
const items = SET.filter((s) => existsSync(s.file));
for (const s of items) {
  const img = readPng(s.file), c = coverCrop(img.width, img.height, s.aspect, 0.5, s.fy ?? 0.5);
  const w = s.aspect < 1 ? 90 : s.aspect > 1 ? 120 : 104, h = s.aspect < 1 ? 120 : s.aspect > 1 ? 90 : 104;
  execSync(`convert '${s.file}' -crop ${c.w}x${c.h}+${c.x}+${c.y} +repage -filter Box -resize ${w}x${h}! -strip ${tmp}/b.png && convert ${tmp}/b.png -quantize Lab +dither -colors 32 -strip ${tmp}/o.png`, { stdio: 'ignore' });
  const ib = readPng(`${tmp}/b.png`), io = readPng(`${tmp}/o.png`);
  const nb = convertNatural('color', img, { ...B('n'), longSide: Math.max(w, h), colors: 32, crop: c });
  const cells = decodeTemplate(nb.template).cells, pal = nb.template.palette.map((p) => hexToRgb((p as { hex: string }).hex));
  let sb = 0, so = 0, nOp = 0;
  const imc = new Set<number>();
  for (let i = 0; i < w * h; i++) {
    if (cells[i] === BLANK) continue; // saydam (hazır çizimlerin boş zemini): karşılaştırma dışı
    nOp++;
    if ([0, 1, 2].every((k) => nb.base.data[i * 4 + k] === ib.data[i * 4 + k])) sb++;
    if ([0, 1, 2].every((k) => pal[cells[i]][k] === io.data[i * 4 + k])) so++;
    imc.add((io.data[i * 4] << 16) | (io.data[i * 4 + 1] << 8) | io.data[i * 4 + 2]);
  }
  md += `| ${s.name} | ${w}×${h} | ${imc.size} | ${nb.template.palette.length} | %${fmt((100 * sb) / nOp, 2)} | %${fmt((100 * so) / nOp, 2)} |\n`;
}

// 1) Motor karşılaştırması
md += `\n## 1. Motorlar: v0.3.0 Klasik ↔ v0.3.1 Sanatsal ↔ v0.3.2 Doğal Piksel\n\n| Görsel | Tür | Motor | Renk | ΔE₀₀ | SSIM | Tekil | Bölge | Süre |\n|---|---|---|---|---|---|---|---|---|\n`;
const rowsP: RgbaImage[][] = [], rowsO: RgbaImage[][] = [], faces: RgbaImage[][] = [];
const summary: { name: string; nat: number; cls: number; art: number }[] = [];
for (const s of items) {
  const img = readPng(s.file), c = coverCrop(img.width, img.height, s.aspect, 0.5, s.fy ?? 0.5);
  const ls = s.aspect === 1 ? 104 : 120;
  const nat = convertNatural('color', img, { ...B('n'), longSide: ls, colors: 32, crop: c });
  const K = nat.template.palette.length;
  const cls = convertToColor(img, { ...B('c'), longSide: ls, colors: K, crop: c, profile: s.profile });
  const art = convertIllustrated('color', img, { ...B('a'), longSide: ls, colors: K, crop: c, style: 'anime' });
  const base = nat.base;
  const ph = s.aspect < 1 ? 320 : s.aspect > 1 ? 180 : 240, pw = Math.round(ph * s.aspect);
  const orig = resizeArea(img, c, pw, ph);
  const row = [orig, tpl(cls.template, pw, ph), tpl(art.template, pw, ph), tpl(nat.template, pw, ph)];
  (s.aspect < 1 ? rowsP : rowsO).push(row);
  const rs: Record<string, number> = {};
  for (const [lbl, t, ms] of [['v0.3.0 Klasik', cls.template, cls.stats.ms], ['v0.3.1 Sanatsal', art.template, art.stats.ms], ['**v0.3.2 Doğal**', nat.template, nat.stats.ms]] as const) {
    const st = regionStats(decodeTemplate(t).cells as Uint8Array, t.width, t.height);
    const sim = similarity(img, t, c);
    rs[lbl] = sim;
    md += `| ${s.name} | ${s.cat} | ${lbl} | ${t.palette.length} | ${fmt(deltaE(t, base), 2)} | ${sim.toFixed(3)} | ${st.singletons} | ${st.regions.toLocaleString('tr-TR')} | ${ms} ms |\n`;
  }
  summary.push({ name: s.name, nat: rs['**v0.3.2 Doğal**'], cls: rs['v0.3.0 Klasik'], art: rs['v0.3.1 Sanatsal'] });
  if (s.face) {
    const f = s.face, big = (t: Template) => crop(renderPreview(t, 8), f[0], f[1], f[2]);
    const o = crop(resizeArea(img, c, Math.round(c.w), Math.round(c.h)), f[0], f[1], f[2]);
    faces.push([nearestTo(o, PW, PW), nearestTo(big(cls.template), PW, PW), nearestTo(big(art.template), PW, PW), nearestTo(big(nat.template), PW, PW)]);
  }
  void boxResizeSrgb;
}
writePng('docs/previews/v032-motorlar-dikey.png', grid(rowsP));
writePng('docs/previews/v032-motorlar-yatay.png', grid(rowsO));
writePng('docs/previews/v032-yuzler.png', grid(faces));
md += `\n**Dikey görseller** — her satırda: orijinal · v0.3.0 Klasik · v0.3.1 Sanatsal · v0.3.2 Doğal Piksel (90×120):\n\n![dikey](previews/v032-motorlar-dikey.png)\n\n**Yatay / kare görseller:**\n\n![yatay](previews/v032-motorlar-yatay.png)\n\n**Yüzler yakından** (hücre başına 8 px; aynı sıra):\n\n![yüzler](previews/v032-yuzler.png)\n\n`;

// 2) Renk bütçesi
md += `## 2. Doğal Piksel: renk bütçesi (90×120)\n\n| Görsel | En fazla | Gerçek | ΔE₀₀ | SSIM | Tekil | Bölge |\n|---|---|---|---|---|---|---|\n`;
const budgetRows: RgbaImage[][] = [];
for (const name of ['astronot', 'gozluklu', 'portre-2']) {
  const s = items.find((x) => x.name === name);
  if (!s) continue;
  const img = readPng(s.file), c = coverCrop(img.width, img.height, s.aspect, 0.5, s.fy ?? 0.5);
  const row: RgbaImage[] = [];
  for (const k of [24, 28, 32, 36]) {
    const r = convertNatural('color', img, { ...B('k'), longSide: 120, colors: k, crop: c });
    const st = regionStats(decodeTemplate(r.template).cells as Uint8Array, 90, 120);
    md += `| ${name} | ${k} | ${r.template.palette.length} | ${fmt(deltaE(r.template, r.base), 2)} | ${similarity(img, r.template, c).toFixed(3)} | ${st.singletons} | ${st.regions} |\n`;
    row.push(tpl(r.template, 240, 320));
  }
  budgetRows.push(row);
}
writePng('docs/previews/v032-renk-butcesi.png', grid(budgetRows));
md += `\n_Soldan sağa: en fazla 24 · 28 · 32 · 36 renk._\n\n![renk bütçesi](previews/v032-renk-butcesi.png)\n\n`;

// 3) Tekil hücre temizliği
md += `## 3. Tekil hücre temizliği (Doğal Piksel, en fazla 32 renk)\n\n| Görsel | Kapalı: tekil | Hafif: tekil | Değişen hücre | ΔE₀₀ kapalı → hafif |\n|---|---|---|---|---|\n`;
for (const s of items.slice(0, 6)) {
  const img = readPng(s.file), c = coverCrop(img.width, img.height, s.aspect, 0.5, s.fy ?? 0.5), ls = s.aspect === 1 ? 104 : 120;
  const a = convertNatural('color', img, { ...B('o'), longSide: ls, colors: 32, crop: c });
  const b = convertNatural('color', img, { ...B('l'), longSide: ls, colors: 32, crop: c, cleanup: 'light' });
  md += `| ${s.name} | ${a.stats.singletons} | ${b.stats.singletons} | ${b.stats.cleaned} | ${fmt(deltaE(a.template, a.base), 2)} → ${fmt(deltaE(b.template, b.base), 2)} |\n`;
}

// 4) Monokrom
md += `\n## 4. Monokrom: v0.3.0 ↔ Doğal (90×120, Ton 8, gerçek semboller)\n\nHer çiftte solda v0.3.0 monokrom motoru (portre profili), sağda Doğal yaklaşım (Box küçültme → algısal parlaklık → gerçek sembol tonları; yerel kontrast, keskinleştirme ve benek temizliği yok).\n\n| Görsel | Motor | Tekil | Dağılım (koyudan açığa) |\n|---|---|---|---|\n`;
const monoRow: RgbaImage[] = [];
for (const name of ['astronot', 'gozluklu', 'portre-2', 'anime']) {
  const s = items.find((x) => x.name === name);
  if (!s) continue;
  const img = readPng(s.file), c = coverCrop(img.width, img.height, s.aspect, 0.5, s.fy ?? 0.5);
  const a = convertToMono(img, { ...B('m'), longSide: 120, crop: c, symbolSet: 'ton8', profile: s.profile === 'anime' ? 'anime' : 'portre' });
  const b = convertNatural('monochrome', img, { ...B('d'), longSide: 120, crop: c, symbolSet: 'ton8' });
  md += `| ${name} | v0.3.0 | ${a.stats.singletons} | ${a.stats.distribution.join('/')} |\n| ${name} | Doğal | ${b.stats.singletons as number} | ${(b.stats.distribution as number[]).join('/')} |\n`;
  monoRow.push(tpl(a.template, 240, 320), tpl(b.template, 240, 320));
}
writePng('docs/previews/v032-monokrom.png', grid([monoRow.slice(0, 4), monoRow.slice(4)]));
md += `\n![monokrom](previews/v032-monokrom.png)\n\n`;

// Kaynaklar
md += `## Test koleksiyonu ve lisanslar\n\n| Ad | Tür | Lisans |\n|---|---|---|\n`;
for (const s of SET) md += `| ${s.name} | ${s.cat} | ${s.lic}${existsSync(s.file) ? '' : ' (bulunamadı, atlandı)'} |\n`;
md += `\nHazır illüstrasyon algılaması: ${items.filter((s) => looksLikeIllustration(readPng(s.file))).map((s) => s.name).join(', ')} → Sanatsal motor bunları yeniden illüstrasyona dönüştürmez.\n`;
writeFileSync('docs/KALITE-RAPORU-v032.md', md);
console.log(JSON.stringify(summary));
