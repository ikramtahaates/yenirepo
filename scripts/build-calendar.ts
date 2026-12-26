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
import { renderPreview } from '../src/imaging/preview';
import type { Template } from '../src/core/types';
import { writePng } from './lib/png';
import { paintableCount, parseSprites, spriteTemplate } from './lib/sprites';

const SRC = 'content-src/takvim/';
const TMP = (process.env.TMPDIR ?? '/tmp') + '/renkli-takvim/';
mkdirSync(TMP, { recursive: true });
mkdirSync('docs/katalog', { recursive: true });

function parse(file: string) {
  return parseSprites(readFileSync(file, 'utf8')).map((s) => ({ ...s, day: Number(s.key) }));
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
    const id = `t-${m}-${String(s.day).padStart(2, '0')}`;
    let t = spriteTemplate(s, id, 'takvim');
    const paintable = paintableCount(t);
    // Hafta sonu sahneleri ve motifler daha uzun: 700 hücre üstü "kolay"
    t = { ...t, difficulty: paintable > 700 ? 'kolay' : 'cok-kolay', calendarDay: `${m}-${String(s.day).padStart(2, '0')}`, credit: 'Renkli Anlar özgün mini piksel çizim' } as Template;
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
