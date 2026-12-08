/**
 * v0.4.0 — Büyük Boyama Koleksiyonu üretimi.
 *
 * Girdi:  content-src/koleksiyon/secim.txt   (kategori|tür|kaynak id|seviye|başlık|gizemli başlık|not)
 *         content-src/koleksiyon/kaynaklar.json (lisans / kaynak bilgisi)
 *         content-src/koleksiyon/kaynak/<id>.jpg (StockCake CC0 önizleme görselleri)
 * Motor:  Doğal Piksel (v0.3.2, değiştirilmeden: convertNatural)
 * Çıktı:  public/koleksiyon/<şablon id>.json   ({ cells } — gerektiğinde yüklenir)
 *         src/content/generated/catalog.json   (üst bilgi; cells boş, lazy: true)
 *         docs/katalog/*.png + docs/KATALOG-v040.md (inceleme kataloğu)
 *
 * Kullanım: npx tsx scripts/build-collection.ts
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { PNG } from 'pngjs';
import { convertNatural } from '../src/imaging/naturalPipeline';
import { renderPreview } from '../src/imaging/preview';
import { coverCrop, type CropRect, type RgbaImage } from '../src/imaging/image';
import { regionStats } from '../src/imaging/cleanup';
import { decodeTemplate } from '../src/core/codec';
import type { CategoryId, Difficulty, Template } from '../src/core/types';
import { writePng } from './lib/png';
import builtIn from '../src/content/generated/templates.json';
import { LEGACY_DIFFICULTY } from '../src/content/registry';
import { categoryOf } from '../src/content/categories';

const SRC = 'content-src/koleksiyon/';
const OUT = 'public/koleksiyon/';
const DOC = 'docs/katalog/';
const TMP = (process.env.TMPDIR ?? '/tmp') + '/renkli-koleksiyon/';

type Row = { cat: CategoryId; kind: 'color' | 'monochrome'; src: string; level: Difficulty; title: string; mystery: string; note: string };
const CAT: Record<string, CategoryId> = { romantik: 'romantik', minik: 'minik-dostlar', 'minik-dostlar': 'minik-dostlar', doga: 'doga', huzurlu: 'huzurlu', hayal: 'hayal' };
const CAT_NAME: Record<CategoryId, string> = { romantik: 'Romantik Anlar', 'minik-dostlar': 'Minik Dostlar', doga: 'Doğa ve Manzara', huzurlu: 'Huzurlu Köşeler', hayal: 'Hayal Dünyası' };
const LEVEL_NAME: Record<Difficulty, string> = { 'cok-kolay': 'Çok Kolay', kolay: 'Kolay', orta: 'Orta', zor: 'Zor', uzman: 'Uzman', usta: 'Usta', ekstrem: 'Ekstrem' };

/** Seviye → hedef hücre sayısı, en fazla renk, sembol takımı. */
const LEVEL: Record<Difficulty, { cells: number; colors: number; symbols: string; cleanup: boolean }> = {
  'cok-kolay': { cells: 1600, colors: 12, symbols: 'ton6', cleanup: false },
  kolay: { cells: 3600, colors: 16, symbols: 'ton6', cleanup: false },
  orta: { cells: 6400, colors: 24, symbols: 'ton8', cleanup: false },
  zor: { cells: 14400, colors: 32, symbols: 'ton8', cleanup: false },
  uzman: { cells: 40000, colors: 40, symbols: 'ton10', cleanup: true },
  usta: { cells: 90000, colors: 56, symbols: 'ton10', cleanup: true },
  ekstrem: { cells: 160000, colors: 72, symbols: 'ton10', cleanup: true },
};

const rows: Row[] = readFileSync(SRC + 'secim.txt', 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => {
  const [cat, kind, src, level, title, mystery, note = ''] = l.split('|');
  if (!CAT[cat]) throw new Error('kategori? ' + l);
  return { cat: CAT[cat], kind: kind as Row['kind'], src, level: level as Difficulty, title, mystery, note };
});
const sources = JSON.parse(readFileSync(SRC + 'kaynaklar.json', 'utf8')) as Record<string, { previewUrl: string; license: string; licenseUrl: string; author: string; pageUrl?: string }>;

/** Kaynak görseli okur. "gama=x" notu: çok koyu gece sahnelerinde (yalnız siyah-beyaz) gölgeleri
 *  açmak için kaynağa ImageMagick -gamma uygulanır (motor değişmez; kaynak hazırlığıdır). */
function loadJpg(file: string, gamma?: number): RgbaImage {
  mkdirSync(TMP, { recursive: true });
  const out = TMP + 'x.png';
  execFileSync('convert', [file, '-strip', '-colorspace', 'sRGB', ...(gamma ? ['-gamma', String(gamma)] : []), '-alpha', 'on', out]);
  const p = PNG.sync.read(readFileSync(out));
  return { width: p.width, height: p.height, data: p.data };
}

/** Kenarlardaki koyu sinema çubuklarını bulur (satır/sütunların %98'i çok koyu). */
function barTrim(img: RgbaImage): CropRect {
  const { width: W, height: H, data: d } = img;
  const dark = (i: number) => Math.max(d[i], d[i + 1], d[i + 2]) < 28;
  const rowDark = (y: number) => { let k = 0; for (let x = 0; x < W; x++) if (dark((y * W + x) * 4)) k++; return k / W > 0.98; };
  const colDark = (x: number, y0: number, y1: number) => { let k = 0; for (let y = y0; y < y1; y++) if (dark((y * W + x) * 4)) k++; return k / (y1 - y0) > 0.98; };
  let t = 0, b = H; while (t < H / 4 && rowDark(t)) t++; while (b > (3 * H) / 4 && rowDark(b - 1)) b--;
  let l = 0, r = W; while (l < W / 4 && colDark(l, t, b)) l++; while (r > (3 * W) / 4 && colDark(r - 1, t, b)) r--;
  // JPEG kenar yumuşaması için 2 piksel güvenlik payı
  if (t) t += 2; if (b < H) b -= 2; if (l) l += 2; if (r < W) r -= 2;
  return { x: l, y: t, w: r - l, h: b - t };
}

function cropFor(img: RgbaImage, row: Row): CropRect {
  let c: CropRect = { x: 0, y: 0, w: img.width, h: img.height };
  if (row.note.includes('cubuk-kirp')) c = barTrim(img);
  if (row.note.includes('alt-yazi-kirp')) c = { ...c, h: Math.round(c.h * 0.9) };
  // En-boy oranı: Ekstrem 3:4…4:3 (hücre hedefine ulaşmak için), diğerleri 9:16…16:9.
  const [lo, hi] = row.level === 'ekstrem' ? [3 / 4, 4 / 3] : [9 / 16, 16 / 9];
  const a = c.w / c.h, want = Math.min(hi, Math.max(lo, a));
  if (Math.abs(want - a) > 0.01) {
    const s = coverCrop(c.w, c.h, want);
    c = { x: c.x + s.x, y: c.y + s.y, w: s.w, h: s.h };
  }
  return c;
}

const longSideFor = (c: CropRect, cells: number) => Math.min(400, Math.round(Math.sqrt((cells * Math.max(c.w, c.h)) / Math.min(c.w, c.h))));

/** Önizleme: renkli = hücre başına n piksel; monokrom = tamamlanmış görünüm (sembol tonları). */
function preview(t: Template, maxPx: number): RgbaImage {
  return renderPreview(t, Math.max(1, Math.floor(maxPx / Math.max(t.width, t.height))));
}

// ---------------------------------------------------------------------------

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
mkdirSync(DOC, { recursive: true });
const catalog: Template[] = [];
type Qc = { id: string; row: Row; w: number; h: number; colors: number; regions: number; singletons: number; singletonPct: number; meanDeltaE?: number; dist?: number[]; bytes: number; effort: number };
const qc: Qc[] = [];
const seen = new Set<string>();

for (const row of rows) {
  if (seen.has(row.kind + row.src)) throw new Error('aynı kaynak iki kez: ' + row.src);
  seen.add(row.kind + row.src);
  const meta = sources[row.src];
  if (!meta || meta.license !== 'CC0-1.0') throw new Error('lisans bilgisi eksik: ' + row.src);
  const gamma = Number(/gama=([\d.]+)/.exec(row.note)?.[1]) || undefined;
  const img = loadJpg(`${SRC}kaynak/${row.src}.jpg`, gamma);
  const L = LEVEL[row.level];
  const crop = cropFor(img, row);
  const id = `k-${row.kind === 'color' ? 'c' : 'm'}-${row.src}`;
  const r = convertNatural(row.kind, img, {
    id, title: row.title, collection: 'k-' + row.cat,
    longSide: longSideFor(crop, L.cells), colors: L.colors, crop,
    cleanup: L.cleanup || row.note.includes('temizlik') ? 'light' : 'off', symbolSet: L.symbols,
  });
  const t = r.template;
  const cells = decodeTemplate(t).cells;
  const rs = regionStats(cells, t.width, t.height) as { regions: number; singletons: number };
  const full: Template = {
    ...t, title: row.title, mysteryTitle: row.mystery, difficulty: row.level, category: row.cat,
    license: 'CC0-1.0', author: meta.author, sourceUrl: meta.pageUrl ?? meta.previewUrl,
    credit: `StockCake · CC0 (kamu malı) · ${meta.author}`,
  };
  writeFileSync(`${OUT}${id}.json`, JSON.stringify({ cells: t.cells }));
  catalog.push({ ...full, cells: '', lazy: true });
  writePng(`${TMP}${id}.png`, preview(t, 360));
  const n = t.width * t.height;
  qc.push({
    id, row, w: t.width, h: t.height, colors: t.palette.length, regions: rs.regions, singletons: rs.singletons,
    singletonPct: (100 * rs.singletons) / n, meanDeltaE: r.stats.meanDeltaE as number | undefined,
    dist: r.stats.distribution as number[] | undefined, bytes: t.cells.length, effort: Math.round(n * (1 + Math.log2(t.palette.length) / 4)),
  });
  console.log(`${id.padEnd(16)} ${row.level.padEnd(9)} ${t.width}×${t.height} renk=${t.palette.length} bölge=${rs.regions} tekil=%${((100 * rs.singletons) / n).toFixed(1)} ${(t.cells.length / 1024).toFixed(0)}KB ${r.stats.ms}ms`);
}

writeFileSync('src/content/generated/catalog.json', JSON.stringify(catalog));

// ---------------------------------------------------------------------------
// İnceleme kataloğu: kategori × tür başına bir sayfa (küçük önizlemeler, etiketli)
rmSync(DOC, { recursive: true, force: true });
mkdirSync(DOC, { recursive: true });
const sheets: string[] = [];
for (const cat of Object.keys(CAT_NAME) as CategoryId[])
  for (const kind of ['color', 'monochrome'] as const) {
    const items = qc.filter((q) => q.row.cat === cat && q.row.kind === kind);
    if (!items.length) continue;
    const args: string[] = [];
    for (const q of items) args.push('-label', `${q.row.title}\n${LEVEL_NAME[q.row.level]} · ${q.w}×${q.h} · ${q.colors} ${kind === 'color' ? 'renk' : 'ton'}`, `${TMP}${q.id}.png`);
    const f = `${DOC}${cat}-${kind === 'color' ? 'renkli' : 'sb'}.jpg`;
    execFileSync('montage', [...args, '-tile', '5x', '-geometry', '220x220+6+6', '-font', 'DejaVu-Sans', '-pointsize', '10', '-background', '#f4efe8', '-filter', 'Point', '-quality', '82', f]);
    sheets.push(f);
  }

const lines: string[] = [];
lines.push('# Renkli Anlar v0.4.0 — Koleksiyon kataloğu', '');
lines.push('`npx tsx scripts/build-collection.ts` ile üretildi. Motor: Doğal Piksel (v0.3.2, değiştirilmedi). Kaynak: StockCake önizleme görselleri, lisans CC0-1.0 (yapay zekâ ile üretilmiş, atıf gerekmez).', '');
lines.push('Bu sayfa yalnız inceleme içindir; uygulamada tamamlanmamış boyamalar asla gösterilmez.', '');
for (const f of sheets) lines.push(`![${f}](${f.replace('docs/', '')})`, '');
lines.push('## Tüm koleksiyon', '');
lines.push('Notlar: *gama* = koyu gece sahnesinde gölgeler kaynakta açıldı (yalnız siyah-beyaz); *temizlik* = yalnız görünmez (ΔE₀₀ < 4) tekil hücre temizliği; Uzman ve üstünde temizlik varsayılan açık.', '');
lines.push('| Şablon | Kategori | Tür | Seviye | Başlık (tamamlanınca) | Gizemli başlık | Izgara | Hücre | Renk/ton | Bölge | Tekil % | Not | Kaynak | Lisans |');
lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const q of qc)
  lines.push(`| ${q.id} | ${CAT_NAME[q.row.cat]} | ${q.row.kind === 'color' ? 'Renkli' : 'Siyah-beyaz'} | ${LEVEL_NAME[q.row.level]} | ${q.row.title} | ${q.row.mystery} | ${q.w}×${q.h} | ${(q.w * q.h).toLocaleString('tr-TR')} | ${q.colors} | ${q.regions} | ${q.singletonPct.toFixed(1)} | ${q.row.note} | [StockCake ${q.row.src}](${sources[q.row.src].pageUrl ?? sources[q.row.src].previewUrl}) | CC0-1.0 |`);
lines.push('', '## Önceki sürümlerden gelen 11 eser (kimlik ve hücreler değişmedi; yalnız zorluk etiketi yeni ölçeğe göre)', '');
lines.push('| Şablon | Kategori | Tür | Seviye | Başlık | Izgara | Hücre | Renk/sembol | Kaynak |', '|---|---|---|---|---|---|---|---|---|');
for (const t of builtIn as Template[])
  lines.push(`| ${t.id} | ${CAT_NAME[categoryOf(t)!]} | ${t.kind === 'color' ? 'Renkli' : 'Siyah-beyaz'} | ${LEVEL_NAME[LEGACY_DIFFICULTY[t.id]]} | ${t.title} | ${t.width}×${t.height} | ${(t.width * t.height).toLocaleString('tr-TR')} | ${t.palette.length} | ${t.credit ?? ''} |`);
writeFileSync('docs/KATALOG-v040.md', lines.join('\n') + '\n');
writeFileSync(TMP + 'qc.json', JSON.stringify(qc));
console.log(`\n${catalog.length} şablon · ${sheets.length} katalog sayfası`);
if (!existsSync(OUT)) process.exit(1);
