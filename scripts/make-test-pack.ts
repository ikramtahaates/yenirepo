/**
 * Test için büyük ("Uzman") şablon paketi üretir: 15.000 hücreye yakın renkli ve
 * monokrom şablon. Kullanım: npx tsx scripts/make-test-pack.ts <çıktı.json>
 */
import { writeFileSync } from 'node:fs';
import { convertToColor } from '../src/imaging/colorPipeline';
import { convertToMono } from '../src/imaging/monoPipeline';
import { readPng } from './lib/png';

const out = process.argv[2] || 'test-pack.renkli.json';
const img = readPng('content-src/raster/gunbatimi-daglar.png');
const c = convertToColor(img, { id: 'test-buyuk-renkli', title: 'Büyük Test (Renkli)', collection: 'sanat', longSide: 140, colors: 30, minRegion: 2 });
const m = convertToMono(img, { id: 'test-buyuk-mono', title: 'Büyük Test (Monokrom)', collection: 'm-sanat', longSide: 140 });
writeFileSync(out, JSON.stringify({ app: 'renkli-anlar-paket', version: 1, encrypted: false, payload: { name: 'Performans testi', templates: [c.template, m.template] } }));
console.log(`${out}: renkli ${c.template.width}×${c.template.height}=${c.template.width * c.template.height}, monokrom ${m.template.width}×${m.template.height}`);
