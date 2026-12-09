// v0.6.2 — "arka plandan dönüşte güncelleme" testi (gerçek service worker, Chromium emülasyonu).
// iPhone'da ana ekran uygulaması öne gelince sayfa yeniden yüklenmez: yeni sürüm, sayfa YENİLENMEDEN
// fark edilmeli; "Sonra" denirse bir sonraki öne gelişte bildirim yeniden çıkmalı.
// Önce: npm run build. Kullanım: node scripts/resume-update-test.mjs
import { chromium, devices } from './lib/pw.mjs';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const serve = mkdtempSync(path.join(os.tmpdir(), 'renkli-resume-'));
cpSync('dist', serve, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
let swRequests = 0;
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/sw.js') swRequests++;
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(serve, p);
  if (!existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(readFileSync(f));
}).listen(4181);
const BASE = 'http://localhost:4181';
const results = [];
const check = (n, ok, info = '') => { results.push(ok); console.log(`${ok ? '✅' : '❌'} ${n}${info ? ' — ' + info : ''}`); };
/** Uygulama arka plana gidip geri gelir (sayfa yeniden yüklenmeden). */
const resume = (page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  document.dispatchEvent(new Event('visibilitychange'));
});

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext(devices['iPhone 13']);
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.waitForSelector('.worlds');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Gerçek kullanımdaki gibi: uygulama service worker denetiminde açılmış olsun (ikinci açılış)
  await page.reload();
  await page.waitForSelector('.worlds');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForTimeout(1500);
  const loads = await page.evaluate(() => performance.getEntriesByType('navigation').length);

  await page.waitForTimeout(3000); // tarayıcının açılıştaki kendi denetimi bitsin
  const c0 = swRequests;
  await resume(page); await resume(page); // 30 sn içinde: uygulama yeniden denetlemez (fazla istek yok)
  await page.waitForTimeout(2000);
  check('Açılıştan hemen sonra öne gelişte gereksiz denetim yok', swRequests === c0, `${swRequests - c0} istek`);
  // Sunucuya yeni sürüm (sw.js değişir)
  appendFileSync(path.join(serve, 'sw.js'), '\n// yeni sürüm\n');

  await page.waitForTimeout(27_000);
  const c1 = swRequests;
  await resume(page);
  const shown = await page.waitForSelector('text=Yeni bir sürüm hazır', { timeout: 20000 }).then(() => true, () => false);
  const reloaded = await page.evaluate((n) => window.performance.getEntriesByType('navigation').length !== n || !document.querySelector('.worlds'), loads);
  check('Sayfa yenilenmeden, öne gelince yeni sürüm denetleniyor ve bildirim çıkıyor', shown && !reloaded && swRequests > c1, `${swRequests - c1} istek`);

  await page.click('text=Sonra');
  await page.waitForTimeout(500);
  const hidden = await page.locator('text=Yeni bir sürüm hazır').count();
  if (process.env.DEBUG) console.log(await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { waiting: r?.waiting?.state, installing: r?.installing?.state, active: r?.active?.state, regs: (await navigator.serviceWorker.getRegistrations()).length }; }));
  await resume(page);
  const again = await page.waitForSelector('text=Yeni bir sürüm hazır', { timeout: 5000 }).then(() => true, () => false);
  check('"Sonra" denince kapanıyor; bir sonraki öne gelişte yeniden çıkıyor', hidden === 0 && again);

  await Promise.all([page.waitForEvent('load', { timeout: 15000 }).catch(() => null), page.click('text=Güncelle')]);
  await page.waitForTimeout(1200);
  const waiting = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);
  check('"Güncelle" ile yeni sürüme geçiliyor (bekleyen sürüm kalmıyor)', !waiting);
  await ctx.close();

  // Ayarlar → Güncellemeler → Denetle (elle; bekleme sınırı yok)
  const ctx2 = await browser.newContext(devices['iPhone 13']);
  const p2 = await ctx2.newPage();
  await p2.goto(BASE);
  await p2.waitForSelector('.worlds');
  await p2.evaluate(() => navigator.serviceWorker.ready);
  await p2.reload();
  await p2.waitForFunction(() => !!navigator.serviceWorker.controller);
  await p2.goto(`${BASE}/#/ayarlar`);
  const status = () => p2.locator('.item:has-text("Güncellemeler") small').textContent();
  const btn = p2.locator('.item:has-text("Güncellemeler") button');
  await btn.click();
  await p2.waitForFunction(() => !/Denetleniyor/.test(document.querySelector('.item small[role=status]')?.textContent ?? ''), null, { timeout: 30000 });
  check('Ayarlar: güncelken "Uygulama güncel"', /güncel/.test(await status()), await status());
  await ctx2.setOffline(true);
  await btn.click();
  await p2.waitForTimeout(500);
  check('Ayarlar: internet yokken açıklayıcı mesaj', /İnternet bağlantısı yok/.test(await status()), await status());
  await ctx2.setOffline(false);
  appendFileSync(path.join(serve, 'sw.js'), '\n// bir yeni sürüm daha\n');
  const r0 = swRequests;
  await btn.click(); // 30 sn beklemeden
  await p2.waitForFunction(() => !/Denetleniyor/.test(document.querySelector('.item small[role=status]')?.textContent ?? ''), null, { timeout: 30000 });
  const ready = /Yeni bir sürüm hazır/.test(await status()) && (await p2.locator('button:has-text("Şimdi güncelle")').count()) === 1;
  await p2.screenshot({ path: 'docs/screenshots/v062-ayarlar-guncelleme.png' });
  check('Ayarlar: yeni sürüm hemen bulunuyor, "Şimdi güncelle" çıkıyor', ready && swRequests > r0, await status());
  await Promise.all([p2.waitForEvent('load', { timeout: 15000 }).catch(() => null), p2.click('button:has-text("Şimdi güncelle")')]);
  await p2.waitForTimeout(1200);
  check('Ayarlar: "Şimdi güncelle" ile yeni sürüme geçiliyor', !(await p2.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)));
  await ctx2.close();
} finally {
  await browser.close();
  server.close();
  rmSync(serve, { recursive: true, force: true });
}
console.log(`\n${results.filter(Boolean).length}/${results.length} öne geliş güncelleme kontrolü başarılı.`);
process.exit(results.every(Boolean) ? 0 : 1);
