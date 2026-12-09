// v0.8.0: eski ve yeni sürümün açılış ve gezinme ölçümü (aynı makine, 4× CPU yavaşlatma, iPhone 13 emülasyonu)
//   node scripts/perf-compare.mjs <adres> [etiket]
import { chromium, devices } from './lib/pw.mjs';
const [BASE = 'http://localhost:4173', TAG = ''] = process.argv.slice(2);
const b = await chromium.launch();
const runs = [];
for (let k = 0; k < 3; k++) {
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let js = 0;
  page.on('response', async (r) => { if (r.url().endsWith('.js')) { try { js += (await r.body()).length; } catch {} } });
  const t0 = Date.now();
  await page.goto(BASE);
  await page.waitForSelector('.worlds');
  const home = Date.now() - t0;
  const fcp = await page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0);
  const jsHome = js;
  const t1 = Date.now();
  await page.click('.world.color');
  await page.waitForSelector('.tcard img');
  const world = Date.now() - t1;
  for (let y = 0; y < 6; y++) { await page.mouse.wheel(0, 1500); await page.waitForTimeout(200); }
  const heap = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0);
  const t2 = Date.now();
  await page.goto(`${BASE}/#/boya/n-romantik-kalpli-balon`);
  await page.waitForFunction(() => window.__paintSession);
  const paint = Date.now() - t2;
  runs.push({ fcp, home, jsHome, world, paint, heap });
  await ctx.close();
}
const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[1];
console.log(JSON.stringify({ tag: TAG, fcpMs: Math.round(med('fcp')), homeReadyMs: med('home'), homeJsKB: Math.round(med('jsHome') / 1024), worldMs: med('world'), paintOpenMs: med('paint'), heapMB: +(med('heap') / 1048576).toFixed(1) }));
await b.close();
