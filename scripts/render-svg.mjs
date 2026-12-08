// SVG illüstrasyonları Playwright Chromium ile PNG'ye dönüştürür.
// Kullanım: node scripts/render-svg.mjs [uzunKenarPx=720]
import { chromium } from './lib/pw.mjs';
import { readdir, readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const SRC = 'content-src/svg';
const OUT = 'content-src/raster';
const LONG = Number(process.argv[2] || 720);
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const f of (await readdir(SRC)).filter((f) => f.endsWith('.svg'))) {
  const svg = await readFile(path.join(SRC, f), 'utf8');
  const vb = svg.match(/viewBox="([\d.\s-]+)"/)[1].split(/\s+/).map(Number);
  const s = LONG / Math.max(vb[2], vb[3]);
  const w = Math.round(vb[2] * s), h = Math.round(vb[3] * s);
  await page.setViewportSize({ width: w, height: h });
  const sized = svg.replace(/width="[\d.]+"/, `width="${w}"`).replace(/height="[\d.]+"/, `height="${h}"`);
  await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`);
  await page.screenshot({ path: path.join(OUT, f.replace('.svg', '.png')), omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
  console.log('✓', f, `${w}×${h}`);
}
await browser.close();
