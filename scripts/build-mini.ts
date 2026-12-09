/**
 * v0.7.0 — Mini Boyama Dünyası içerik derlemesi (manifest tabanlı: yeni eser = içerik dosyasına bir blok).
 *
 * Girdi:  content-src/mini/<kategori>.txt   (hedef çözünürlükte özgün mini piksel çizimler; biçim scripts/lib/sprites.ts)
 * Motor:  Doğal Piksel (değiştirilmeden) — bu çözünürlükte birebir; saydam alan boyanmaz.
 * Çıktı:  src/content/generated/mini.json  { categories, templates }
 *         docs/katalog/mini-<kategori>.png + docs/KATALOG-MINI.md
 *
 * Kullanım: npx tsx scripts/build-mini.ts
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { renderPreview } from '../src/imaging/preview';
import type { Template } from '../src/core/types';
import { writePng } from './lib/png';
import { padToMin, paintableCount, parseSprites, spriteTemplate } from './lib/sprites';

export const MINI_CATEGORIES = [
  { id: 'dostlar', name: 'Minik Dostlar' },
  { id: 'lezzetler', name: 'Tatlı Lezzetler' },
  { id: 'cicekler', name: 'Çiçekler ve Doğa' },
  { id: 'romantik', name: 'Romantik Anlar' },
  { id: 'nesneler', name: 'Sevimli Nesneler' },
];

const TMP = (process.env.TMPDIR ?? '/tmp') + '/renkli-mini/';
mkdirSync(TMP, { recursive: true });
mkdirSync('docs/katalog', { recursive: true });

const templates: Template[] = [];
const rows: string[] = [];
const takvimTitles = new Set((JSON.parse(readFileSync('src/content/generated/takvim.json', 'utf8')).templates as Template[]).map((t) => t.title));

for (const c of MINI_CATEGORIES) {
  const sprites = parseSprites(readFileSync(`content-src/mini/${c.id}.txt`, 'utf8'), { pad: true }).map((s) => padToMin(s, 16));
  const nC = sprites.filter((s) => s.kind === 'color').length, nM = sprites.length - nC;
  if (nC !== 10 || nM !== 10) throw new Error(`${c.name}: ${nC} renkli + ${nM} siyah-beyaz (10 + 10 olmalı)`);
  const previews: { file: string; label: string; kind: string }[] = [];
  for (const s of sprites) {
    const id = `n-${c.id}-${s.key}`;
    if (templates.some((t) => t.id === id)) throw new Error(`yinelenen kimlik ${id}`);
    if (takvimTitles.has(s.title)) throw new Error(`${id}: "${s.title}" Aralık takviminde de var`);
    const t = { ...spriteTemplate(s, id, 'mini'), difficulty: 'cok-kolay', miniCategory: c.id, credit: 'Renkli Anlar özgün mini piksel çizim' } as Template;
    templates.push(t);
    const n = paintableCount(t);
    const f = `${TMP}${id}.png`;
    writePng(f, renderPreview(t, Math.max(4, Math.floor(150 / Math.max(t.width, t.height)))));
    previews.push({ file: f, kind: s.kind, label: `${s.title}\n${t.width}×${t.height} · ${t.palette.length} ${s.kind === 'color' ? 'renk' : 'ton'} · ${n} hücre` });
    rows.push(`| ${c.name} | ${s.kind === 'color' ? 'Renkli' : 'Siyah-beyaz'} | ${s.title} | ${t.width}×${t.height} | ${t.palette.length} | ${n} / ${t.width * t.height} | \`${id}\` |`);
  }
  // Katalog: üst sıra renkli, alt sıra siyah-beyaz
  const args: string[] = [];
  for (const p of [...previews.filter((x) => x.kind === 'color'), ...previews.filter((x) => x.kind !== 'color')]) args.push('-label', p.label, p.file);
  execFileSync('montage', [...args, '-tile', '10x', '-geometry', '150x150+8+8', '-font', 'DejaVu-Sans', '-pointsize', '9', '-background', '#f4efe8', '-filter', 'Point', '-title', `${c.name} — üst sıra renkli, alt sıra siyah-beyaz`, `docs/katalog/mini-${c.id}.png`]);
}

const titles = templates.map((t) => t.title);
const dup = titles.filter((t, i) => titles.indexOf(t) !== i);
if (dup.length) throw new Error('yinelenen ad: ' + dup.join(', '));
writeFileSync('src/content/generated/mini.json', JSON.stringify({ categories: MINI_CATEGORIES, templates }));
writeFileSync('docs/KATALOG-MINI.md', [
  '# Mini Boyama Dünyası — 100 mini boyama', '',
  '`npx tsx scripts/build-mini.ts` ile üretildi. Kaynak: `content-src/mini/<kategori>.txt` (Renkli Anlar için hedef çözünürlükte çizilmiş özgün mini piksel çizimler). Motor: Doğal Piksel (değiştirilmedi). Saydam alan boyanmaz; ilerlemeye ve istatistiklere yalnız boyanabilir hücreler girer.', '',
  ...MINI_CATEGORIES.map((c) => `![${c.name}](katalog/mini-${c.id}.png)\n`), '',
  '| Kategori | Tür | Eser | Izgara | Renk/ton | Boyanır / toplam hücre | Kimlik |', '|---|---|---|---|---|---|---|',
  ...rows, '',
].join('\n'));
const bytes = Buffer.byteLength(JSON.stringify(templates));
console.log(`${templates.length} eser · ${templates.filter((t) => t.kind === 'color').length} renkli · ${(bytes / 1024).toFixed(1)} KB`);
