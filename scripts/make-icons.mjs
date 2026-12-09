// Uygulama simgelerini favicon.svg'den üretir (Playwright Chromium).
// v0.8.0: üretilen PNG'ler ardından 96 renkli palet PNG'ye sıkıştırıldı (Pillow, titreşimsiz): 160 KB → 4 KB.
import { chromium } from './lib/pw.mjs';
import { readFileSync } from 'node:fs';
const svg = readFileSync('public/icons/favicon.svg', 'utf8');
const b = await chromium.launch();
const p = await b.newPage();
async function out(file, size, { maskable = false, rounded = true } = {}) {
  await p.setViewportSize({ width: size, height: size });
  // maskable: güvenli alan için içerik %80'e küçültülür, köşeler düz
  const body = maskable
    ? svg.replace('<svg ', `<svg width="${size}" height="${size}" `).replace('rx="16"', 'rx="0"').replace('<g id="heart"', '<g transform="translate(6.4 6.4) scale(0.8)"><g id="heart"').replace('</svg>', '</g></svg>')
    : svg.replace('<svg ', `<svg width="${size}" height="${size}" `).replace('rx="16"', rounded ? 'rx="16"' : 'rx="0"');
  await p.setContent(`<body style="margin:0;background:transparent">${body}</body>`);
  await p.screenshot({ path: `public/icons/${file}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  console.log('✓', file);
}
await out('icon-192.png', 192);
await out('icon-512.png', 512);
await out('icon-maskable-512.png', 512, { maskable: true });
await out('apple-touch-icon.png', 180, { rounded: false }); // iOS köşeleri kendisi yuvarlar
await b.close();
