/**
 * v0.8.0: 100 eserlik koleksiyonun (hücreleri ayrı dosyada duran) başlanmamış eser önizlemelerini
 * tek bir atlasa çizer: renkli eserler soluk gri, siyah-beyazlar çizgi (kontur). Seçilmiş sürpriz
 * eserler atlasa hiç girmez. Uygulama atlası bir kez yükler (çevrimdışı önbellekte), her eser için
 * ayrı dosya indirmez.
 *   npx tsx scripts/build-previews.ts
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { PNG } from 'pngjs';
import { baseKind, previewPixels } from '../src/core/preview';
import { SURPRISE_IDS } from '../src/content/surprise';
import type { Template } from '../src/core/types';

const catalog = JSON.parse(readFileSync('src/content/generated/catalog.json', 'utf8')) as Template[];
const SLOT = 96, COLS = 10;
const items = catalog.filter((t) => !SURPRISE_IDS.has(t.id));
const rows = Math.ceil(items.length / COLS);
const png = new PNG({ width: COLS * SLOT, height: rows * SLOT });
png.data.fill(0);
const map: Record<string, [number, number, number, number]> = {};
items.forEach((meta, k) => {
  const full = { ...meta, cells: JSON.parse(readFileSync(`public/koleksiyon/${meta.id}.json`, 'utf8')).cells, lazy: false } as Template;
  const px = previewPixels(full, baseKind(full), SLOT);
  const ox = (k % COLS) * SLOT, oy = Math.floor(k / COLS) * SLOT;
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) {
    const s = (y * px.w + x) * 4, d = ((oy + y) * png.width + ox + x) * 4;
    png.data[d] = px.data[s]; png.data[d + 1] = px.data[s + 1]; png.data[d + 2] = px.data[s + 2]; png.data[d + 3] = px.data[s + 3];
  }
  map[meta.id] = [ox, oy, px.w, px.h];
});
mkdirSync('public/onizleme', { recursive: true });
const buf = PNG.sync.write(png, { colorType: 4, deflateLevel: 9 });
writeFileSync('public/onizleme/koleksiyon.png', buf);
writeFileSync('src/content/generated/previews.json', JSON.stringify({ atlas: 'onizleme/koleksiyon.png', items: map }));
console.log(`${items.length} önizleme · sürpriz ${SURPRISE_IDS.size} · ${(buf.length / 1024).toFixed(1)} KB`);
