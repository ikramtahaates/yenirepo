// PWA güncelleme testi: eski sürüm (git ref) → yeni sürüm (çalışma dizini).
// Doğrular: güncelleme bildirimi, "Güncelle" sonrası yeni sürüm, kayıtların korunması,
// eski önbelleklerin temizlenmesi.
// Kullanım: node scripts/update-test.mjs <eski-ref> (ör. 3bc7de1)
import { chromium, devices } from './lib/pw.mjs';
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, existsSync, readFileSync, rmSync, statSync, symlinkSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const OLD = process.argv[2] || '3bc7de1';
const tmp = path.join(os.tmpdir(), 'renkli-update-test');
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const oldDir = path.join(tmp, 'old'), serve = path.join(tmp, 'serve');
const results = [];
const check = (n, ok, info = '') => { results.push(ok); console.log(`${ok ? '✅' : '❌'} ${n}${info ? ' — ' + info : ''}`); };

// 1) Eski sürümü derle (aynı node_modules ile)
execSync(`git worktree add --detach ${oldDir} ${OLD}`, { stdio: 'ignore' });
symlinkSync(path.resolve('node_modules'), path.join(oldDir, 'node_modules'));
execSync('npx vite build', { cwd: oldDir, stdio: 'ignore' });
const oldVer = JSON.parse(readFileSync(path.join(oldDir, 'package.json'))).version;
const newVer = JSON.parse(readFileSync('package.json')).version;
cpSync(path.join(oldDir, 'dist'), serve, { recursive: true });

// 2) Basit statik sunucu (Cloudflare _headers ile aynı önbellek politikası)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  let f = path.join(serve, decodeURIComponent(req.url.split('?')[0]));
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!existsSync(f)) { res.writeHead(404); return res.end(); }
  const noCache = /sw\.js$|index\.html$|webmanifest$/.test(f);
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': noCache ? 'no-cache' : 'public, max-age=31536000, immutable' });
  res.end(readFileSync(f));
}).listen(4180);
const BASE = 'http://localhost:4180';

const browser = await chromium.launch();
const ctx = await browser.newContext(devices['iPhone 13']);
const page = await ctx.newPage();
try {
  // 3) Eski sürüm: kur, SW kontrolü al, kayıt oluştur
  await page.goto(`${BASE}/#/boya/c-deniz-feneri`);
  await page.waitForFunction(() => window.__paintSession);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => window.__paintSession && navigator.serviceWorker.controller);
  const saved = await page.evaluate(async () => {
    const s = window.__paintSession, b = s.board, sel = s.renderer.selected;
    let n = 0;
    b.beginStroke();
    for (let i = 0; i < b.cells.length && n < 12; i++) if (b.cells[i] === sel && !b.painted[i]) { b.tryPaint(i, sel); n++; }
    b.endStroke();
    // bir hücreyi yarım boya (alt piksel maskesi)
    const j = b.cells.findIndex((v, i) => v === sel && !b.painted[i]);
    b.beginStroke(); b.stampSegment(j % b.w + 0.2, Math.floor(j / b.w) + 0.3, 0.2, j % b.w + 0.7, Math.floor(j / b.w) + 0.3, 0.2, sel); b.endStroke();
    await s.flush();
    return { painted: b.paintedCount, partial: b.coverageOf(j), j, keys: await caches.keys() };
  });
  await page.goto(`${BASE}/#/ayarlar`);
  await page.click('.segmented button:has-text("Koyu")');
  await page.waitForTimeout(300);
  const verOld = await page.locator('text=/^\\d+\\.\\d+\\.\\d+ ·/').first().textContent();
  check(`Eski sürüm çalışıyor (${oldVer})`, verOld.startsWith(oldVer), verOld);
  // v0.6.0 günün boyaması kaydı (varsa) — güncellemeden sonra takvimde aynı kalmalı
  await page.goto(`${BASE}/#/`);
  await page.waitForTimeout(1200);
  const oldDaily = await page.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); return new Promise((ok) => { const q = d.transaction('kv').objectStore('kv').get('daily'); q.onsuccess = () => { d.close(); ok(q.result); }; }); });

  // v0.7.0+ kişisel veriler (koleksiyon, mektup, özel gün, favori, kişiselleştirme) ve yolculuk defteri:
  // güncellemeden sonra birebir aynı kalmalı
  const KV_KEYS = ['pcollections', 'letters', 'specialDays', 'favorites', 'personal', 'surpriseLog', 'journey'];
  const kvSnap = () => page.evaluate(async (keys) => {
    const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
    const out = {};
    for (const k of keys) out[k] = await new Promise((ok) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result ?? null); });
    d.close();
    if (out.journey) out.journey = { tp: out.journey.tp, badges: out.journey.badges, medals: out.journey.medals ?? null };
    return JSON.stringify(out);
  }, KV_KEYS);
  if (Number(oldVer.split('.')[1]) >= 7) {
    await page.evaluate(async () => {
      const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
      await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'); const s = tx.objectStore('kv');
        s.put([{ id: 'k1', name: 'Test koleksiyonu', items: ['n-dostlar-tavsan'], mystery: true, sequential: false, createdAt: 1, updatedAt: 1 }], 'pcollections');
        s.put([{ id: 'l1', title: 'Test mektubu', body: 'metin', unlock: { templateId: 'n-dostlar-tavsan' }, createdAt: 1 }], 'letters');
        s.put([{ id: 'g1', title: 'Test günü', date: '12-24', yearly: true, createdAt: 1 }], 'specialDays');
        s.put(['c-deniz-feneri'], 'favorites');
        tx.oncomplete = ok; });
      d.close();
    });
  }
  // Geriye dönük uyumluluk: eski sürüm yeni "auto" palet değerini okursa paleti altta gösterir
  await page.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'); const s = tx.objectStore('kv'); const g = s.get('settings'); g.onsuccess = () => s.put({ ...(g.result ?? {}), paletteSide: 'auto' }, 'settings'); tx.oncomplete = ok; }); d.close(); });
  await page.goto(`${BASE}/#/boya/c-deniz-feneri`); await page.reload();
  await page.waitForFunction(() => window.__paintSession, null, { timeout: 15000 });
  const oldAuto = await page.evaluate(() => { const d = document.querySelector('.palette-dock').getBoundingClientRect(); return { bottom: Math.abs(d.bottom - innerHeight) < 4, swatches: document.querySelectorAll('.palette .swatch').length }; });
  check(`Eski sürüm (${oldVer}) yeni "Otomatik" palet değerinde paleti altta gösteriyor`, oldAuto.bottom && oldAuto.swatches > 0, JSON.stringify(oldAuto));
  // Eski sürümün kaydettiği "Alt" değerine geri dön (güncellemeden sonra korunmalı)
  await page.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'); const s = tx.objectStore('kv'); const g = s.get('settings'); g.onsuccess = () => s.put({ ...(g.result ?? {}), paletteSide: 'bottom' }, 'settings'); tx.oncomplete = ok; }); d.close(); });
  await page.goto(`${BASE}/#/`);
  await page.waitForTimeout(600);
  const kvBefore = await kvSnap();

  // 4) Sunucuya yeni sürümü koy (Cloudflare'in dala gönderimden sonra yaptığı gibi)
  rmSync(serve, { recursive: true, force: true });
  cpSync('dist', serve, { recursive: true });

  // 5) Uygulamayı yeniden aç: güncelleme bildirimi beklenir
  await page.goto(`${BASE}/#/`);
  await page.reload();
  const banner = await page.waitForSelector('text=Yeni bir sürüm hazır', { timeout: 20000 }).then(() => true, () => false);
  check('Yeni sürüm bildirimi görünüyor', banner);
  await page.screenshot({ path: 'docs/screenshots/guncelleme-bildirimi.png' });
  if (banner) {
    await Promise.all([page.waitForEvent('load', { timeout: 15000 }).catch(() => null), page.click('text=Güncelle')]);
    await page.waitForTimeout(800);
  }
  await page.goto(`${BASE}/#/ayarlar`);
  await page.waitForTimeout(500);
  const verNew = await page.locator('text=/^\\d+\\.\\d+\\.\\d+ ·/').first().textContent();
  check(`Güncelle sonrası yeni sürüm (${newVer})`, verNew.startsWith(newVer), verNew);
  check('Tema ayarı korundu', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
  // v0.6.1+: v0.6.0'ın kaydettiği günün boyaması Anı Takvimi'nde aynı kalır (önceden atanmış gün değişmez)
  if (oldDaily && Number(newVer.split('.')[2] ?? 0) + Number(newVer.split('.')[1]) * 100 >= 601) {
    await page.goto(`${BASE}/#/`);
    await page.waitForTimeout(1500);
    const cal = await page.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); return new Promise((ok) => { const q = d.transaction('kv').objectStore('kv').get('calendar'); q.onsuccess = () => { d.close(); ok(q.result); }; }); });
    check('Önceki günün boyaması takvimde korundu', cal?.assign?.[oldDaily.day] === oldDaily.id, `${oldDaily.day}: ${oldDaily.id} → ${cal?.assign?.[oldDaily.day]}`);
  }

  await page.goto(`${BASE}/#/boya/c-deniz-feneri`);
  await page.waitForFunction(() => window.__paintSession);
  const after = await page.evaluate((j) => { const b = window.__paintSession.board; return { painted: b.paintedCount, partial: b.coverageOf(j) }; }, saved.j);
  check('Boyanmış hücreler korundu', after.painted === saved.painted, `${saved.painted} → ${after.painted}`);
  check('Yarım boyanmış hücre (maske) korundu', Math.abs(after.partial - saved.partial) < 1e-9, `%${Math.round(saved.partial * 100)}`);
  const palAfter = await page.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); return new Promise((ok) => { const q = d.transaction('kv').objectStore('kv').get('settings'); q.onsuccess = () => { d.close(); ok(q.result?.paletteSide); }; }); });
  check('Kayıtlı palet tercihi ("Alt") güncellemede değişmedi', palAfter === 'bottom', String(palAfter));
  check('Kişisel veriler ve yolculuk defteri birebir korundu (koleksiyon, mektup, özel gün, favori, rozet)', (await kvSnap()) === kvBefore, kvBefore.slice(0, 120));
  const keysNew = await page.evaluate(() => caches.keys());
  check('Eski önbellek temizlendi, tek precache kaldı', keysNew.filter((k) => k.includes('precache')).length === 1, keysNew.join(', '));
  // Çevrimdışı yeni sürüm
  await ctx.setOffline(true);
  await page.reload();
  const off = await page.waitForFunction(() => window.__paintSession, null, { timeout: 8000 }).then(() => true, () => false);
  check('Güncellemeden sonra çevrimdışı çalışıyor', off);
  // v0.6.0+: eski ilerleme "Yolculuğum" defterine aktarılıyor (çevrimdışıyken de)
  if (Number(newVer.split('.')[1]) >= 6 && Number(oldVer.split('.')[1]) < 6) {
    await page.goto(`${BASE}/#/yolculuk`);
    await page.waitForSelector('.stat');
    const cells = await page.evaluate(() => { const s = [...document.querySelectorAll('.stat')].find((x) => x.textContent.includes('boyanan hücre')); return Number(s.querySelector('b').textContent.replace(/\D/g, '')); });
    check('Eski ilerleme Yolculuğum\'a aktarıldı (çevrimdışı)', cells === saved.painted, `${cells} hücre`);
  }
  await ctx.setOffline(false);
} finally {
  await browser.close();
  server.close();
  execSync(`git worktree remove --force ${oldDir}`, { stdio: 'ignore' });
}
const fail = results.filter((r) => !r).length;
console.log(`\n${results.length - fail}/${results.length} güncelleme kontrolü başarılı.`);
process.exit(fail ? 1 : 0);
