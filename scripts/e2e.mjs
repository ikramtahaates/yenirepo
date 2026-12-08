// Uçtan uca etkileşim testleri (Playwright Chromium, cihaz emülasyonu).
// Önce: npm run build && npx vite preview --port 4173
// Kullanım: node scripts/e2e.mjs [http://localhost:4173] [ekran-goruntusu-klasoru]
//
// NOT: Bu testler masaüstü Chromium'da iPhone/iPad/Android EMÜLASYONU ile çalışır.
// Gerçek iOS Safari, gerçek Apple Pencil ve gerçek cihaz performansı burada ölçülemez.
import { chromium, devices } from './lib/pw.mjs';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:4173';
const SHOTS = process.argv[3] || 'docs/screenshots';
mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log(`${ok ? '✅' : '❌'} ${name}${info ? ' — ' + info : ''}`); };

const browser = await chromium.launch();

async function newCtx(device, extra = {}) {
  const ctx = await browser.newContext({ ...device, ...extra });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check('Sayfa hatası yok', false, e.message));
  return { ctx, page };
}

const S = (page, fn, arg) => page.evaluate(fn, arg);
const state = (page) => S(page, () => { const s = window.__paintSession; return { ...s.getState(), scale: s.renderer.vp.scale }; });

/** Bir hücrenin ekran (sayfa) koordinatı. */
async function cellPoint(page, i) {
  return S(page, (i) => {
    const s = window.__paintSession, vp = s.renderer.vp, r = s.renderer.canvas.getBoundingClientRect();
    const x = i % s.board.w, y = Math.floor(i / s.board.w);
    return { x: r.left + vp.tx + (x + 0.5) * vp.scale, y: r.top + vp.ty + (y + 0.5) * vp.scale };
  }, i);
}

async function touch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, k) => ({ x: p.x, y: p.y, id: k, radiusX: 4, radiusY: 4, force: 1 })) });
}

// ---------------------------------------------------------------------------
// 1) iPhone: ana ekran, dünya, boyama etkileşimleri
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  await page.goto(BASE);
  await page.waitForSelector('.worlds');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/iphone-ana-ekran.png` });
  check('Ana ekran açılıyor', await page.locator('text=Renkli Dünya').count() > 0 && await page.locator('text=Siyah Beyaz Dünya').count() > 0);
  check('Karşılama mesajı görünüyor', await page.locator('text=Hayatına biraz daha renk').count() > 0);

  await page.click('.world.color');
  await page.waitForSelector('.tcard');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/iphone-renkli-dunya.png` });
  check('Renkli dünyada 6 boyama', (await page.locator('.tcard').count()) === 6, String(await page.locator('.tcard').count()));
  check('Başlıklar sürprizi bozmuyor', (await page.locator('.tcard b', { hasText: 'Gizemli Resim' }).count()) === 6);

  await page.goto(`${BASE}/#/boya/c-uyuyan-kedi`);
  await page.waitForFunction(() => window.__paintSession);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/iphone-boyama-baslangic.png` });
  const cdp = await ctx.newCDPSession(page);

  // Yakınlaştır: iki parmak kıstırma
  const st0 = await state(page);
  const vp = page.viewportSize();
  const cx = vp.width / 2, cy = vp.height / 2;
  await touch(cdp, 'touchStart', [{ x: cx - 30, y: cy }, { x: cx + 30, y: cy }]);
  for (let k = 1; k <= 8; k++) await touch(cdp, 'touchMove', [{ x: cx - 30 - k * 12, y: cy }, { x: cx + 30 + k * 12, y: cy }]);
  await touch(cdp, 'touchEnd', []);
  const st1 = await state(page);
  check('İki parmakla yakınlaştırma', st1.scale > st0.scale * 2, `${st0.scale.toFixed(1)} → ${st1.scale.toFixed(1)} px/hücre`);
  check('Kıstırma hareketi boyama yapmadı', st1.painted === 0, `boyanan=${st1.painted}`);

  // Seçili renge ait bir hücreyi bul, dokun
  const target = await S(page, () => {
    const s = window.__paintSession, b = s.board, vp = s.renderer.vp;
    const r = vp.visibleRange();
    // Görünen alanın ortasındaki hücrenin rengini seç
    const mid = Math.floor((r.y0 + r.y1) / 2) * b.w + Math.floor((r.x0 + r.x1) / 2);
    s.select(b.cells[mid] === 255 ? 0 : b.cells[mid]);
    const sel = s.renderer.selected;
    const wrong = [], right = [];
    for (let y = r.y0 + 1; y < r.y1; y++) for (let x = r.x0 + 1; x < r.x1; x++) {
      const i = y * b.w + x;
      if (b.cells[i] === 255) continue;
      (b.cells[i] === sel ? right : wrong).push(i);
    }
    return { right, wrong, sel };
  });
  const p0 = await cellPoint(page, target.wrong[0]);
  await page.touchscreen.tap(p0.x, p0.y);
  await page.waitForTimeout(100);
  check('Yanlış renk hücreyi boyamıyor', (await state(page)).painted === 0);

  const p1 = await cellPoint(page, target.right[0]);
  await page.touchscreen.tap(p1.x, p1.y);
  await page.waitForTimeout(100);
  check('Doğru renk dokunarak boyanıyor', (await state(page)).painted === 1);

  // Sürükleyerek art arda boyama: aynı renkli ardışık hücreler boyunca
  const run = await S(page, (sel) => {
    const s = window.__paintSession, b = s.board, r = s.renderer.vp.visibleRange();
    for (let y = r.y0 + 1; y < r.y1; y++) {
      let len = 0;
      for (let x = r.x0 + 1; x < r.x1; x++) {
        const i = y * b.w + x;
        if (b.cells[i] === sel && !b.painted[i]) { len++; if (len >= 4) return { a: i - 3, b: i }; } else len = 0;
      }
    }
    return null;
  }, target.sel);
  if (run) {
    const a = await cellPoint(page, run.a), z = await cellPoint(page, run.b);
    await touch(cdp, 'touchStart', [a]);
    await page.waitForTimeout(200);
    for (let k = 1; k <= 10; k++) await touch(cdp, 'touchMove', [{ x: a.x + ((z.x - a.x) * k) / 10, y: a.y }]);
    await touch(cdp, 'touchEnd', []);
    const after = await state(page);
    check('Parmağı sürükleyerek art arda boyama', after.painted >= 5, `boyanan=${after.painted}`);
    await page.click('[aria-label="Geri al"]');
    check('Geri alma son darbeyi geri alıyor', (await state(page)).painted === 1, `boyanan=${(await state(page)).painted}`);
  } else check('Sürükleme testi için uygun satır', false);

  // İpucu
  await page.click('[aria-label="İpucu"]');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/iphone-boyama-ipucu.png` });
  check('İpucu kamerayı yakınlaştırıyor', (await state(page)).scale >= 29);

  // Kaydet ve yeniden aç
  await S(page, () => window.__paintSession.flush());
  await page.reload();
  await page.waitForFunction(() => window.__paintSession);
  check('Kapatıp açınca ilerleme korunuyor', (await state(page)).painted === 1);

  // Neredeyse tamamla: kalan hücrelerin tümünü (birini hariç) motor üzerinden boya
  await S(page, () => {
    const s = window.__paintSession, b = s.board;
    let skip = true;
    b.beginStroke();
    for (let i = 0; i < b.cells.length; i++) {
      if (b.cells[i] === 255 || b.painted[i]) continue;
      if (skip) { skip = false; window.__last = i; continue; }
      b.tryPaint(i, b.cells[i]);
    }
    b.endStroke();
    s.select(b.cells[window.__last]);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/iphone-boyama-neredeyse.png` });
  const last = await S(page, () => window.__last);
  await S(page, (i) => { const s = window.__paintSession, vp = s.renderer.vp; const t = vp.centerOn(i % s.board.w, Math.floor(i / s.board.w), 30); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.invalidate(); }, last);
  await page.waitForTimeout(100);
  const pl = await cellPoint(page, last);
  await page.touchscreen.tap(pl.x, pl.y);
  await page.waitForSelector('.modal', { timeout: 3000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/iphone-tamamlandi.png` });
  check('Tamamlanınca kutlama penceresi', await page.locator('.modal h2', { hasText: 'Mışıl Mışıl Kedi' }).count() === 1);
  await page.click('text=Seyret');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/iphone-tamamlanmis-gorsel.png` });

  await page.goto(`${BASE}/#/galeri`);
  await page.waitForSelector('.tcard');
  await page.waitForTimeout(300);
  check('Galeride tamamlanan görünüyor', (await page.locator('.tcard').count()) === 1);
  await page.click('.tcard');
  await page.waitForSelector('.viewer img');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/iphone-galeri-goruntuleyici.png` });

  await page.goto(`${BASE}/#/`);
  await page.waitForSelector('.worlds');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/iphone-ana-ekran-ilerleme.png`, fullPage: true });

  // Koyu tema
  await page.goto(`${BASE}/#/ayarlar`);
  await page.click('.segmented button:has-text("Koyu")');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/iphone-ayarlar-koyu.png` });
  await page.goto(`${BASE}/#/`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/iphone-ana-ekran-koyu.png` });
  check('Koyu tema uygulanıyor', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark');

  // Çevrimdışı: service worker etkinleştikten sonra internetsiz yeniden yükle
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(500);
  await ctx.setOffline(true);
  await page.goto(`${BASE}/#/boya/c-balonlar`);
  await page.reload();
  const offOk = await page.waitForFunction(() => window.__paintSession, null, { timeout: 5000 }).then(() => true, () => false);
  check('İnternetsiz açılıp boyama yapılabiliyor', offOk);
  await ctx.setOffline(false);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 2) iPad: monokrom dünya, kalem ile çizim tanıma, dikey/yatay
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPad Pro 11']);
  await page.goto(`${BASE}/#/dunya/monochrome`);
  await page.waitForSelector('.tcard');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/ipad-dikey-siyah-beyaz-dunya.png` });
  check('Siyah Beyaz Dünya 5 boyama', (await page.locator('.tcard').count()) === 5);

  await page.goto(`${BASE}/#/boya/m-baykus`);
  await page.waitForFunction(() => window.__paintSession);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/ipad-dikey-monokrom-baslangic.png` });

  // Bölüm: "Çiz" moduna geç, kalemle '/' çiz
  await page.click('.segmented button:has-text("Çiz")');
  const cdp = await ctx.newCDPSession(page);
  const cell = await S(page, () => {
    const s = window.__paintSession, b = s.board;
    const slash = s.template.palette.findIndex((p) => p.symbol === 'slash');
    const W = b.w;
    // ortalara yakın bir '/' hücresi
    let best = -1, bd = 1e9;
    for (let i = 0; i < b.cells.length; i++) if (b.cells[i] === slash) { const d = Math.abs(i % W - W / 2) + Math.abs(Math.floor(i / W) - b.h / 2); if (d < bd) { bd = d; best = i; } }
    const vp = s.renderer.vp; const t = vp.centerOn(best % W, Math.floor(best / W), 70); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.invalidate();
    return best;
  });
  await page.waitForTimeout(200);
  const c = await cellPoint(page, cell);
  const sz = (await state(page)).scale;
  const pen = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  // Önce yanlış sembol (\) çiz
  await pen('mousePressed', c.x - sz * 0.3, c.y - sz * 0.3);
  for (let k = 1; k <= 8; k++) await pen('mouseMoved', c.x - sz * 0.3 + (sz * 0.6 * k) / 8, c.y - sz * 0.3 + (sz * 0.6 * k) / 8);
  await pen('mouseReleased', c.x + sz * 0.3, c.y + sz * 0.3);
  await page.waitForTimeout(900);
  check('Kalem: yanlış sembol (\\) hücreyi doldurmuyor', (await state(page)).painted === 0, `algılanan=${(await state(page)).lastRecognition}`);
  // Doğru sembol (/)
  await pen('mousePressed', c.x - sz * 0.32, c.y + sz * 0.3);
  for (let k = 1; k <= 8; k++) await pen('mouseMoved', c.x - sz * 0.32 + (sz * 0.62 * k) / 8 + (k % 2) * 1.5, c.y + sz * 0.3 - (sz * 0.6 * k) / 8);
  await pen('mouseReleased', c.x + sz * 0.3, c.y - sz * 0.3);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/ipad-kalem-cizim-canli.png` });
  await page.waitForTimeout(800);
  const afterPen = await state(page);
  check('Kalem: elle çizilen "/" tanınıp hücreye işleniyor', afterPen.painted === 1, `algılanan=${afterPen.lastRecognition}`);
  check('Kalem algılanınca usingPen', afterPen.usingPen === true);
  await page.screenshot({ path: `${SHOTS}/ipad-kalem-cizim-sonuc.png` });

  // Dokun moduna dön, tüm resmi tamamla ve sembol görünümünü kaydet
  await page.click('.segmented button:has-text("Dokun")');
  await S(page, () => { const s = window.__paintSession, b = s.board; b.beginStroke(); for (let i = 0; i < b.cells.length; i++) if (b.cells[i] !== 255) b.tryPaint(i, b.cells[i]); b.endStroke(); });
  await page.waitForSelector('.modal');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/ipad-monokrom-tamamlandi.png` });
  await page.click('text=Seyret');
  await S(page, () => { const s = window.__paintSession, vp = s.renderer.vp; vp.zoomAt(6, vp.viewW / 2, vp.viewH / 2); s.renderer.invalidate(); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/ipad-monokrom-yakin-semboller.png` });

  // Yatay
  await page.setViewportSize({ width: 1194, height: 834 });
  await page.goto(`${BASE}/#/boya/c-pencerede-kahve`);
  await page.waitForFunction(() => window.__paintSession);
  await S(page, () => { const s = window.__paintSession; s.toggleMystery(); const vp = s.renderer.vp; vp.zoomAt(1.6, vp.viewW / 2, vp.viewH / 2); s.renderer.invalidate(); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/ipad-yatay-normal-mod.png` });
  check('iPad yatay: tuval ekranı dolduruyor', (await page.evaluate(() => document.querySelector('canvas').getBoundingClientRect().width)) > 1100);
  await page.goto(`${BASE}/#/`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/ipad-yatay-ana-ekran.png` });
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 3) Android telefon: büyük şablon performansı + atölye
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['Pixel 7']);
  await page.goto(`${BASE}/#/atolye`);
  await page.waitForSelector('text=Fotoğraf seç');
  await page.setInputFiles('input[type=file]', 'content-src/raster/balonlar.png');
  await page.waitForSelector('.preview-box canvas', { timeout: 8000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/android-atolye.png`, fullPage: true });
  check('Atölye: fotoğraftan iki şablon üretiyor', (await page.locator('.preview-box canvas').count()) === 2);
  await page.click('text=Bu cihaza kaydet');
  await page.waitForSelector('text=Bu cihaza kaydedildi');
  await page.goto(`${BASE}/#/surprizler`);
  await page.waitForSelector('.tcard');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/android-surprizler.png` });
  check('Özel boyamalar Sürprizlerde gizli görünüyor', (await page.locator('.tcard b', { hasText: 'Bize Özel Bir Anı' }).count()) === 2);

  // Uzman seviyesi büyük şablon: çizim süresi ölçümü (120×120 = 14.400 hücre)
  await page.goto(`${BASE}/#/boya/m-ay-isigi`);
  await page.waitForFunction(() => window.__paintSession);
  const t = await S(page, () => {
    const s = window.__paintSession, r = s.renderer, vp = r.vp;
    const out = {};
    for (const scale of [6, 14, 40]) {
      const tt = vp.centerOn(s.board.w / 2, s.board.h / 2, scale); Object.assign(vp, { scale: tt.scale, tx: tt.tx, ty: tt.ty });
      const t0 = performance.now(); for (let k = 0; k < 30; k++) r.draw(); out[scale] = (performance.now() - t0) / 30;
    }
    return out;
  });
  check('Kare çizim süresi (56×56 monokrom)', Object.values(t).every((v) => v < 16), Object.entries(t).map(([k, v]) => `${k}px/hücre: ${v.toFixed(2)} ms`).join(', '));
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} kontrol başarılı.`);
process.exit(failed.length ? 1 : 0);
