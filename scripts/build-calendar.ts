/**
 * v0.6.1 — Anı Takvimi içerik derlemesi (manifest tabanlı; yeni ay = yeni içerik dosyası, kod değişmez).
 *
 * Girdi:  content-src/takvim/temalar.json            12 ayın teması (ad, renkler, simge)
 *         content-src/takvim/<YYYY-AA>/eserler.txt    o ayın günlük mini çizimleri (hedef çözünürlükte)
 * Motor:  Doğal Piksel (convertNatural, değiştirilmeden) — çizim zaten hedef çözünürlükte olduğu için
 *         küçültme birebir, renkler korunur; saydam alan boyanmaz (BLANK).
 * Çıktı:  src/content/generated/takvim.json  { themes, months: { "YYYY-AA": [id…] }, templates }
 *         docs/katalog/takvim-<YYYY-AA>.png + docs/KATALOG-TAKVIM.md
 *
 * Kullanım: npx tsx scripts/build-calendar.ts
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { convertNatural } from '../src/imaging/naturalPipeline';
import { renderPreview } from '../src/imaging/preview';
import { decodeTemplate, encodeCells } from '../src/core/codec';
import { BLANK, type Template } from '../src/core/types';
import type { RgbaImage } from '../src/imaging/image';
import { writePng } from './lib/png';

const SRC = 'content-src/takvim/';
const TMP = (process.env.TMPDIR ?? '/tmp') + '/renkli-takvim/';
mkdirSync(TMP, { recursive: true });
mkdirSync('docs/katalog', { recursive: true });

interface Sprite { day: number; kind: 'color' | 'monochrome'; title: string; colors: Record<string, string>; rows: string[] }

function parse(file: string): Sprite[] {
  const out: Sprite[] = [];
  let cur: (Sprite & { mirror: '' | 'x' | 'xy'; points: string[] }) | null = null;
  const done = () => {
    if (!cur) return;
    let rows = cur.rows;
    if (cur.mirror) rows = rows.map((r) => r + [...r].reverse().join(''));
    if (cur.mirror === 'xy') rows = [...rows, ...[...rows].reverse()];
    const w = rows[0].length;
    rows.forEach((r, i) => { if (r.length !== w) throw new Error(`${cur!.day}. gün "${cur!.title}": satır ${i} genişliği ${r.length} ≠ ${w}`); });
    const grid = rows.map((r) => [...r]);
    for (const p of cur.points) {
      const m = /^(\d+),(\d+)=(.)$/.exec(p);
      if (!m) throw new Error(`nokta? ${p}`);
      grid[+m[2]][+m[1]] = m[3];
    }
    rows = grid.map((r) => r.join(''));
    for (const r of rows) for (const ch of r) if (ch !== '.' && !cur.colors[ch]) throw new Error(`${cur.day}. gün: tanımsız renk "${ch}"`);
    out.push({ day: cur.day, kind: cur.kind, title: cur.title, colors: cur.colors, rows });
    cur = null;
  };
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trimEnd();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('== ')) {
      done();
      const [d, k, title, mir = ''] = line.slice(3).split('|');
      cur = { day: Number(d), kind: k === 'sb' ? 'monochrome' : 'color', title, colors: {}, rows: [], mirror: mir === 'aynaxy' ? 'xy' : mir === 'ayna' ? 'x' : '', points: [] };
    } else if (line.startsWith('renk ')) {
      for (const kv of line.slice(5).trim().split(/\s+/)) { const [c, hex] = kv.split('='); cur!.colors[c] = hex; }
    } else if (line.startsWith('nokta ')) cur!.points.push(...line.slice(6).trim().split(/\s+/));
    else cur!.rows.push(line);
  }
  done();
  return out;
}

function toImage(s: Sprite): RgbaImage {
  const h = s.rows.length, w = s.rows[0].length;
  const d = new Uint8ClampedArray(w * h * 4);
  s.rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === '.') return;
    const n = parseInt(s.colors[ch], 16);
    d.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, 255], (y * w + x) * 4);
  }));
  return { width: w, height: h, data: d };
}

/** Saydam alanı boyanmaz yap ve kullanılmayan palet girdilerini çıkar (eski eserlere dokunmaz). */
function maskAndCompact(t: Template, img: RgbaImage): Template {
  const dec = decodeTemplate(t);
  const cells = Uint8Array.from(dec.cells);
  for (let i = 0; i < cells.length; i++) if (img.data[i * 4 + 3] < 128) cells[i] = BLANK;
  const used = [...new Set([...cells].filter((v) => v !== BLANK))].sort((a, b) => a - b);
  const remap = new Map(used.map((v, i) => [v, i]));
  for (let i = 0; i < cells.length; i++) if (cells[i] !== BLANK) cells[i] = remap.get(cells[i])!;
  return { ...t, palette: used.map((v) => t.palette[v]) as never, cells: encodeCells(cells) };
}

const themes = JSON.parse(readFileSync(SRC + 'temalar.json', 'utf8'));
const months: Record<string, string[]> = {};
const templates: Template[] = [];
const report: string[] = [];

for (const m of readdirSync(SRC).filter((x) => /^\d{4}-\d{2}$/.test(x)).sort()) {
  const file = `${SRC}${m}/eserler.txt`;
  if (!existsSync(file)) continue;
  const sprites = parse(file).sort((a, b) => a.day - b.day);
  const [y, mo] = m.split('-').map(Number);
  const nDays = new Date(y, mo, 0).getDate();
  const days = sprites.map((s) => s.day);
  if (new Set(days).size !== days.length) throw new Error(`${m}: aynı güne iki eser`);
  if (days.some((d) => d < 1 || d > nDays)) throw new Error(`${m}: geçersiz gün`);
  const ids: string[] = [];
  const previews: { file: string; label: string }[] = [];
  for (const s of sprites) {
    const img = toImage(s);
    const id = `t-${m}-${String(s.day).padStart(2, '0')}`;
    const r = convertNatural(s.kind, img, { id, title: s.title, collection: 'takvim', longSide: Math.max(img.width, img.height), colors: 20, crop: { x: 0, y: 0, w: img.width, h: img.height }, symbolSet: 'ton6' });
    let t = maskAndCompact(r.template, img);
    if (t.width !== img.width || t.height !== img.height) throw new Error(`${id}: boyut değişti`);
    const cells = decodeTemplate(t).cells;
    const paintable = [...cells].filter((v) => v !== BLANK).length;
    t = { ...t, difficulty: 'cok-kolay', calendarDay: `${m}-${String(s.day).padStart(2, '0')}`, credit: 'Renkli Anlar özgün mini piksel çizim' } as Template;
    templates.push(t);
    ids.push(id);
    const f = `${TMP}${id}.png`;
    writePng(f, renderPreview(t, Math.max(4, Math.floor(160 / Math.max(t.width, t.height)))));
    previews.push({ file: f, label: `${s.day} · ${s.title}\n${t.width}×${t.height} · ${t.palette.length} ${s.kind === 'color' ? 'renk' : 'ton'} · ${paintable} hücre` });
    report.push(`| ${t.calendarDay} | ${s.title} | ${s.kind === 'color' ? 'Renkli' : 'Siyah-beyaz'} | ${t.width}×${t.height} | ${t.palette.length} | ${paintable} / ${t.width * t.height} |`);
    console.log(`${id} ${s.kind === 'color' ? 'R ' : 'SB'} ${t.width}×${t.height} ${t.palette.length} renk/ton, boyanır ${paintable}/${t.width * t.height} — ${s.title}`);
  }
  months[m] = ids;
  const args: string[] = [];
  for (const p of previews) args.push('-label', p.label, p.file);
  execFileSync('montage', [...args, '-tile', '8x', '-geometry', '150x150+8+8', '-font', 'DejaVu-Sans', '-pointsize', '9', '-background', '#f4efe8', '-filter', 'Point', `docs/katalog/takvim-${m}.png`]);
}

writeFileSync('src/content/generated/takvim.json', JSON.stringify({ themes, months, templates }));
writeFileSync('docs/KATALOG-TAKVIM.md', [
  '# Anı Takvimi — günlük mini boyamalar', '',
  '`npx tsx scripts/build-calendar.ts` ile üretildi. Kaynak: `content-src/takvim/<YYYY-AA>/eserler.txt` (Renkli Anlar için hedef çözünürlükte çizilmiş özgün mini piksel çizimler; telif/lisans sorunu yok). Motor: Doğal Piksel (değiştirilmedi). Saydam alan boyanmaz; ilerlemeye yalnız boyanabilir hücreler girer.', '',
  ...Object.keys(months).map((m) => `![${m}](katalog/takvim-${m}.png)`), '',
  '| Gün | Eser | Tür | Izgara | Renk/ton | Boyanır / toplam hücre |', '|---|---|---|---|---|---|',
  ...report, '',
].join('\n'));
console.log(`\n${templates.length} eser · ${Object.keys(months).join(', ')}`);
