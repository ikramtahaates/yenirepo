/**
 * v0.8.0 görsel denetim: aynı örnek verilerle (kişisel olmayan) ekranların telefon ve tablet görüntüleri.
 *   npx tsx scripts/ui-shots.ts <adres> <çıktı klasörü> [eski]   (eski: v0.7.0 rotalarıyla)
 * Örnek ilerleme kayıtları kod çözücüyle üretilip IndexedDB'ye yazılır; iki sürüm aynı veriyi görür.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { decodeTemplate, encodeBits } from '../src/core/codec';
import { BLANK, type Template } from '../src/core/types';
// @ts-expect-error — .mjs yardımcı
import { chromium, devices } from './lib/pw.mjs';

const [BASE = 'http://localhost:4173', OUT = 'docs/screenshots/v080', MODE = 'yeni'] = process.argv.slice(2);
const OLD = MODE === 'eski';
const ONLY_DARK = MODE === 'koyu';   // v0.8.2 G2: yalnız koyu tema turu
mkdirSync(OUT, { recursive: true });
const mini = JSON.parse(readFileSync('src/content/generated/mini.json', 'utf8')).templates as Template[];
const takvim = JSON.parse(readFileSync('src/content/generated/takvim.json', 'utf8')).templates as Template[];
const legacy = JSON.parse(readFileSync('src/content/generated/templates.json', 'utf8')) as Template[];
const all = [...mini, ...takvim, ...legacy];
const T = (id: string) => all.find((t) => t.id === id)!;
const NOW = new Date('2026-12-09T19:00:00').getTime();

function prog(t: Template, f: number, ago: number) {
  const d = decodeTemplate(t);
  const idx: number[] = [];
  for (let i = 0; i < d.cells.length; i++) if (d.cells[i] !== BLANK) idx.push(i);
  const bits = new Uint8Array(d.cells.length);
  const n = Math.round(idx.length * f);
  for (let k = 0; k < n; k++) bits[idx[k]] = 1;
  return { templateId: t.id, kind: t.kind, painted: encodeBits(bits), paintedCount: n, total: idx.length, seconds: n, mystery: false, startedAt: NOW - ago - 3e6, updatedAt: NOW - ago, ...(n >= idx.length ? { completedAt: NOW - ago } : {}) };
}
const PROGRESS = [
  prog(T('n-dostlar-uyuyan-kedi'), 1, 9e6), prog(T('n-lezzetler-cilek'), 1, 8e6), prog(T('n-cicekler-lale'), 1, 7e6),
  prog(T('n-nesneler-kitap'), 1, 6e6), prog(T('t-2026-12-01'), 1, 5e6), prog(T('c-uyuyan-kedi'), 1, 4e6),
  prog(T('t-2026-12-03'), 0.6, 3e6), prog(T('m-baykus'), 0.3, 2e6), prog(T('n-romantik-kalpli-balon'), 0.45, 1e6),
];
const KV: [string, unknown][] = [
  ['favorites', ['n-lezzetler-cilek', 'n-dostlar-uyuyan-kedi']],
  ['personal', { recipientName: 'Sevgilim' }],
  ['pcollections', [{ id: 'ornek', name: 'İlk Baharımız', description: 'Örnek koleksiyon', items: ['n-cicekler-papatya', 'n-cicekler-gul', 'n-romantik-cicek-buketi'], mystery: false, sequential: true, createdAt: NOW, updatedAt: NOW }]],
  ['letters', [{ id: 'm1', title: 'Örnek mektup', body: 'Bu, tasarımı denemek için örnek bir metindir.\nGerçek mektuplar yalnız senin yazdıklarındır.', unlock: {}, createdAt: NOW }, { id: 'm2', title: 'Kilitli', body: 'x', unlock: { templateId: 'n-romantik-kalpli-balon' }, createdAt: NOW }]],
  ['specialDays', [{ id: 'g1', title: 'Tanışma günümüz', date: '12-24', yearly: true, message: 'Örnek', createdAt: NOW }]],
];

const browser = await chromium.launch();
const errors: string[] = [];
async function session(device: Record<string, unknown>, theme: 'light' | 'dark' = 'light') {
  device = { ...device };
  const ctx = await browser.newContext({ ...device, colorScheme: theme, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e: Error) => errors.push(e.message));
  await page.clock.setFixedTime(new Date(NOW));
  await page.goto(BASE);
  await page.waitForTimeout(1200);
  await page.evaluate(async ({ P, KV }: { P: unknown[]; KV: [string, unknown][] }) => {
    const d: IDBDatabase = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
    await new Promise((ok) => { const tx = d.transaction(['progress', 'kv'], 'readwrite'); for (const p of P) tx.objectStore('progress').put(p); for (const [k, v] of KV) tx.objectStore('kv').put(v, k); tx.objectStore('kv').delete('journey'); tx.oncomplete = ok; });
    d.close();
  }, { P: PROGRESS, KV });
  if (theme === 'dark') await page.evaluate(async () => {
    const d: IDBDatabase = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
    await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'); const s = tx.objectStore('kv'); const g = s.get('settings'); g.onsuccess = () => { s.put({ ...(g.result ?? {}), theme: 'dark' }, 'settings'); }; tx.oncomplete = ok; });
    d.close();
  });
  await page.reload();
  await page.waitForTimeout(1500);
  return { ctx, page };
}
async function shot(page: any, name: string, route: string, prep?: () => Promise<void>, full = false) {
  await page.goto(`${BASE}/#/${route}`);
  await page.waitForTimeout(900);
  if (prep) await prep();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
}

const PHONE = devices['iPhone 13'];
const TABLET = { viewport: { width: 1024, height: 1366 }, userAgent: devices['iPad Pro 11'].userAgent, hasTouch: true, isMobile: true };
const TABLET_LAND = { ...TABLET, viewport: { width: 1366, height: 1024 } };
// v0.8.2 G2: koyu tema bütün telefon ekranlarında (eskiden 4 ekran) ve yatay tablette
const RUNS = ([['telefon', PHONE, 'light'], ['tablet', TABLET, 'light'], ['tablet-yatay', TABLET_LAND, 'light'], ['koyu', PHONE, 'dark'], ['koyu-tablet', TABLET_LAND, 'dark']] as const)
  .filter(([, , th]) => (ONLY_DARK ? th === 'dark' : OLD ? th === 'light' : true));
for (const [tag, dev, theme] of RUNS) {
  const { ctx, page } = await session(dev, theme);
  await shot(page, `${tag}-ana-sayfa`, '', undefined, true);
  if (!OLD) await shot(page, `${tag}-kesfet`, 'kesfet');
  await shot(page, `${tag}-renkli-dunya`, 'dunya/color');
  await shot(page, `${tag}-siyah-beyaz-dunya`, 'dunya/monochrome');
  await shot(page, `${tag}-mini-dunya`, 'mini');
  await shot(page, `${tag}-boyama-renkli`, 'boya/n-romantik-kalpli-balon', async () => { await page.waitForTimeout(800); });
  await shot(page, `${tag}-boyama-monokrom`, 'boya/m-baykus', async () => { await page.waitForTimeout(800); });
  await shot(page, `${tag}-boyama-bolumlu`, 'boya/k-c-4237909', async () => {
    await page.waitForTimeout(1500);
    const b = page.locator('text=Bölüm Bölüm Boya');
    if (await b.count()) await b.click();
    await page.waitForTimeout(3800); // giriş animasyonu + (v0.8.1) çalışma ölçeğine yakınlaşma
  });
  await shot(page, `${tag}-takvim`, 'takvim', undefined, true);
  await shot(page, `${tag}-bize-ozel`, 'surprizler', undefined, true);
  await shot(page, `${tag}-mektup`, 'mektup/m1', async () => { await page.waitForTimeout(1800); });
  await shot(page, `${tag}-hazirla`, 'hazirla', undefined, true);
  await shot(page, `${tag}-hediye-paketi`, 'hazirla', async () => { await page.click('button:has-text("Hediye paketi")'); }, true);
  await shot(page, `${tag}-albumum`, 'galeri', undefined, true);
  await shot(page, `${tag}-yolculugum`, 'yolculuk', undefined, true);
  await shot(page, `${tag}-ayarlar`, 'ayarlar', undefined, true);
  if (!OLD) {
    // Alt panel ve iletişim kutusu durumları
    await shot(page, `${tag}-kesfet-filtre`, 'kesfet', async () => { const b = page.locator('.filter-btn').first(); if (await b.count()) await b.click(); });
    await shot(page, `${tag}-boyama-bolumler`, 'boya/k-c-4237909', async () => {
      await page.waitForTimeout(1500);
      const b = page.locator('text=Bölüm Bölüm Boya'); if (await b.count()) await b.click();
      await page.waitForTimeout(3800);
      const s = page.locator('.minimap'); if (await s.count()) await s.first().click();
    });
    await shot(page, `${tag}-sifirla-onay`, 'ayarlar', async () => { const b = page.locator('.danger-zone .btn.danger'); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); } });
  }
  // Atölye
  await shot(page, `${tag}-atolye-1`, 'atolye');
  await page.setInputFiles('input[type=file]', 'content-src/test-images/chelsea.png');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${tag}-atolye-2.png` });
  if (!OLD) {
    for (const k of [3, 4]) { await page.click('.wizard-foot .btn.primary'); await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/${tag}-atolye-${k}.png`, fullPage: k === 4 }); }
    await page.click('.wizard-foot .btn.primary');
    await page.waitForSelector('.preview-box canvas', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${tag}-atolye-5.png`, fullPage: true });
  } else {
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${OUT}/${tag}-atolye-2.png`, fullPage: true });
  }
  await ctx.close();
}
await browser.close();
console.log(errors.length ? `Sayfa hataları: ${[...new Set(errors)].join(' | ')}` : 'Sayfa hatası yok');
