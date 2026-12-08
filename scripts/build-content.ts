/**
 * Yerleşik içerik üretimi: content-src/raster/*.png → src/content/generated/templates.json
 * Ayrıca docs/previews/ altına kalite kontrol önizlemeleri yazar.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { convertToColorV1 as convertToColor } from '../src/imaging/colorPipelineV1';
import { convertToMonoV1 as convertToMono } from '../src/imaging/monoPipelineV1';
import { renderPreview } from '../src/imaging/preview';
import type { Template } from '../src/core/types';
import { readPng, writePng } from './lib/png';

const catalog = JSON.parse(readFileSync('content-src/catalog.json', 'utf8'));
const out: Template[] = [];
mkdirSync('docs/previews', { recursive: true });
mkdirSync('src/content/generated', { recursive: true });

for (const item of catalog.items) {
  const img = readPng(`content-src/raster/${item.source}.png`);
  const twin = item.color && item.mono;
  if (item.color) {
    const { revealMessage, ...opts } = item.color;
    const r = convertToColor(img, opts);
    const t = { ...r.template, ...(revealMessage ? { revealMessage } : {}), ...(twin ? { twinId: item.mono.id } : {}), credit: 'Renkli Anlar özgün illüstrasyon' };
    out.push(t);
    writePng(`docs/previews/${t.id}.png`, renderPreview(t, 8));
    console.log(`🎨 ${t.id.padEnd(26)} ${t.width}×${t.height}  renk=${r.stats.colors}  ΔE=${r.stats.meanDeltaE.toFixed(2)}  tekil=${r.stats.singletons}  ${t.difficulty}  ${r.stats.ms}ms`);
  }
  if (item.mono) {
    const { revealMessage, ...opts } = item.mono;
    const r = convertToMono(img, opts);
    const t = { ...r.template, ...(revealMessage ? { revealMessage } : {}), ...(twin ? { twinId: item.color.id } : {}), credit: 'Renkli Anlar özgün illüstrasyon' };
    out.push(t);
    writePng(`docs/previews/${t.id}.png`, renderPreview(t, 12));
    console.log(`✒️  ${t.id.padEnd(26)} ${t.width}×${t.height}  dağılım=${r.stats.distribution.join('/')}  tekil=${r.stats.singletons}  ${t.difficulty}  ${r.stats.ms}ms`);
  }
}
writeFileSync('src/content/generated/templates.json', JSON.stringify(out));
console.log(`\n${out.length} şablon yazıldı.`);
