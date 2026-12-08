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

// GERÇEKÇİ PARMAK: iOS'ta PointerEvent.width/height temas yarıçapından gelir ve gerçek parmakta
// ~40–70 px olur. v0.2.0 testleri 4 px yarıçap kullandığı için avuç içi filtresinin parmakları
// yok saydığı hatayı yakalayamamıştı. Artık tüm dokunuşlar 22–30 px yarıçapla gönderilir.
const FINGER_R = [26, 22, 30, 24];
async function touch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, k) => ({ x: p.x, y: p.y, id: k, radiusX: FINGER_R[k % 4], radiusY: FINGER_R[(k + 1) % 4], force: 1 })) });
}
async function tap(cdp, p) {
  await touch(cdp, 'touchStart', [p]);
  await touch(cdp, 'touchEnd', []);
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

  // Açılıştan HEMEN sonra dokunma (v0.2.0'da açılış ekranı ~0,5 sn dokunuşları yutuyordu)
  {
    const p2 = await ctx.newPage();
    await p2.goto(`${BASE}/#/boya/c-balonlar`);
    await p2.waitForFunction(() => window.__paintSession);
    const cdp2 = await ctx.newCDPSession(p2);
    const pt = await p2.evaluate(() => {
      const s = window.__paintSession, b = s.board, vp = s.renderer.vp, r = s.renderer.canvas.getBoundingClientRect();
      const i = b.cells.findIndex((v) => v === s.renderer.selected);
      return { x: r.left + vp.tx + (i % b.w + 0.5) * vp.scale, y: r.top + vp.ty + (Math.floor(i / b.w) + 0.5) * vp.scale };
    });
    await tap(cdp2, pt);
    check('Açılıştan hemen sonra dokunma boyuyor (açılış ekranı engellemiyor)', (await p2.evaluate(() => window.__paintSession.board.paintedCount)) === 1);
    await p2.evaluate(() => window.__paintSession.undo());
    await p2.evaluate(() => window.__paintSession.flush());
    await p2.close();
  }
  await page.goto(`${BASE}/#/boya/c-uyuyan-kedi`);
  await page.waitForFunction(() => window.__paintSession);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/iphone-boyama-baslangic.png` });
  check('Telefonda varsayılan yöntem: dokunarak doldurma', (await state(page)).inputMode === 'tap');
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
  await tap(cdp, p0);
  await page.waitForTimeout(100);
  check('Yanlış renk hücreyi boyamıyor', (await state(page)).painted === 0);

  const p1 = await cellPoint(page, target.right[0]);
  await tap(cdp, p1);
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

  // --- v0.2.1 regresyon: gerçek iPhone dokunma hataları ---
  // (1) Kayıp pointerup: tarayıcı bir parmağın kalktığını bildirmese bile sonraki dokunuş boyar
  await page.evaluate(() => {
    const c = document.querySelector('canvas');
    c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 900, pointerType: 'touch', isPrimary: true, clientX: 30, clientY: 200, width: 60, height: 60, bubbles: true }));
  });
  const before1 = (await state(page)).painted;
  const run2 = await S(page, (sel) => {
    const s = window.__paintSession, b = s.board, r = s.renderer.vp.visibleRange();
    for (let y = r.y0 + 1; y < r.y1; y++) for (let x = r.x0 + 1; x < r.x1; x++) { const i = y * b.w + x; if (b.cells[i] === sel && !b.painted[i]) return i; }
    return -1;
  }, target.sel);
  const cp2 = await cellPoint(page, run2);
  const topEl = await page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return e.tagName + '.' + e.className; }, cp2);
  await tap(cdp, cp2);
  const after1 = (await state(page)).painted;
  check('Kayıp pointerup sonrası dokunuş yine boyuyor', after1 === before1 + 1, `önce=${before1} sonra=${after1} hücre=${run2} hedef=${topEl} ${JSON.stringify(await S(page, () => window.__paintSession.input.debugState))}`);
  await page.click('[aria-label="Geri al"]');

  // (2) İki parmakla kaydırma (yakınken) — her yöne
  const v0 = await S(page, () => ({ tx: window.__paintSession.renderer.vp.tx, ty: window.__paintSession.renderer.vp.ty }));
  const pc0 = (await state(page)).painted;
  const vpS = page.viewportSize(), mx = vpS.width / 2, my = vpS.height / 2.4;
  await touch(cdp, 'touchStart', [{ x: mx - 40, y: my }, { x: mx + 40, y: my }]);
  for (let k = 1; k <= 8; k++) await touch(cdp, 'touchMove', [{ x: mx - 40 - k * 8, y: my + k * 7 }, { x: mx + 40 - k * 8, y: my + k * 7 }]);
  await touch(cdp, 'touchEnd', []);
  const v1 = await S(page, () => ({ tx: window.__paintSession.renderer.vp.tx, ty: window.__paintSession.renderer.vp.ty }));
  check('İki parmakla kaydırma (sola-aşağı)', v1.tx < v0.tx - 30 && v1.ty > v0.ty - 1 + 30, `Δx=${(v1.tx - v0.tx).toFixed(0)} Δy=${(v1.ty - v0.ty).toFixed(0)}`);
  check('İki parmakla kaydırma boya bırakmıyor', (await state(page)).painted === pc0);

  // (3) El (kaydırma) modu: tek parmak resmi taşır, boyamaz
  await page.click('[aria-label="Kaydırma modu"]');
  const v2 = await S(page, () => window.__paintSession.renderer.vp.tx);
  const pc1 = (await state(page)).painted;
  await touch(cdp, 'touchStart', [{ x: mx, y: my }]);
  for (let k = 1; k <= 6; k++) await touch(cdp, 'touchMove', [{ x: mx + k * 12, y: my }]);
  await touch(cdp, 'touchEnd', []);
  const v3 = await S(page, () => window.__paintSession.renderer.vp.tx);
  check('El modunda tek parmakla kaydırma', v3 > v2 + 50, `Δx=${(v3 - v2).toFixed(0)}`);
  check('El modunda dokunuş boyamıyor', (await state(page)).painted === pc1);
  await page.screenshot({ path: `${SHOTS}/iphone-el-modu.png` });
  await page.click('[aria-label^="Kaydırma modu açık"]');
  check('El modu kapanınca tek parmak yine boyuyor', !(await state(page)).panMode);

  // İpucu
  await page.click('[aria-label="İpucu"]');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/iphone-boyama-ipucu.png` });
  check('İpucu kamerayı yakınlaştırıyor', (await state(page)).scale >= 29);

  // Kaydet ve yeniden aç
  const paintedBeforeReload = (await state(page)).painted;
  await S(page, () => window.__paintSession.flush());
  await page.reload();
  await page.waitForFunction(() => window.__paintSession);
  check('Kapatıp açınca ilerleme korunuyor', paintedBeforeReload > 0 && (await state(page)).painted === paintedBeforeReload, `${paintedBeforeReload} hücre`);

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
  await tap(cdp, pl);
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

  // Monokrom, telefon: gerçek boyutlu parmakla dokunarak sembol yerleştirme + kıstırma
  await page.goto(`${BASE}/#/boya/m-baykus`);
  await page.waitForFunction(() => window.__paintSession && window.__paintSession.template.id === 'm-baykus');
  await page.waitForTimeout(300);
  check('Monokrom telefonda varsayılan: Dokun', (await state(page)).inputMode === 'tap');
  {
    const vpM = page.viewportSize(), cx = vpM.width / 2, cy = vpM.height / 2.4;
    const sm0 = (await state(page)).scale;
    await touch(cdp, 'touchStart', [{ x: cx - 30, y: cy }, { x: cx + 30, y: cy }]);
    for (let k = 1; k <= 8; k++) await touch(cdp, 'touchMove', [{ x: cx - 30 - k * 12, y: cy }, { x: cx + 30 + k * 12, y: cy }]);
    await touch(cdp, 'touchEnd', []);
    check('Monokrom: iki parmakla yakınlaştırma', (await state(page)).scale > sm0 * 2 && (await state(page)).painted === 0);
    const mi = await S(page, () => {
      const s = window.__paintSession, b = s.board, r = s.renderer.vp.visibleRange();
      const mid = Math.floor((r.y0 + r.y1) / 2) * b.w + Math.floor((r.x0 + r.x1) / 2);
      s.select(b.cells[mid]);
      return mid;
    });
    await tap(cdp, await cellPoint(page, mi));
    check('Monokrom: gerçek boyutlu parmakla dokununca sembol yerleşiyor', (await state(page)).painted === 1);
    await page.click('[aria-label="Geri al"]');
  }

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
  check('Tablette varsayılan yöntem: akıllı manuel (Çiz)', (await state(page)).inputMode === 'brush');
  const cdp = await ctx.newCDPSession(page);
  const cell = await S(page, () => {
    const s = window.__paintSession, b = s.board;
    const slash = s.template.palette.findIndex((p) => p.symbol === 'slash');
    s.select(slash);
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

// ---------------------------------------------------------------------------
// 4) AKILLI MANUEL BOYAMA — iPad + kalem (kabul testleri)
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPad Pro 11']);
  const cdp = await ctx.newCDPSession(page);
  const pen = (type, x, y, force = 0.5) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force });
  /** Hücre içi kesirli konumun sayfa koordinatı. */
  const at = (i, fx, fy) => S(page, ([i, fx, fy]) => {
    const s = window.__paintSession, vp = s.renderer.vp, r = s.renderer.canvas.getBoundingClientRect();
    const x = i % s.board.w, y = Math.floor(i / s.board.w);
    return { x: r.left + vp.tx + (x + fx) * vp.scale, y: r.top + vp.ty + (y + fy) * vp.scale };
  }, [i, fx, fy]);
  const cov = (i) => S(page, (i) => window.__paintSession.board.coverageOf(i), i);
  async function penLine(pts, force = 0.5) {
    await pen('mousePressed', pts[0].x, pts[0].y, force);
    for (const p of pts.slice(1)) await pen('mouseMoved', p.x, p.y, force);
    await pen('mouseReleased', pts[pts.length - 1].x, pts[pts.length - 1].y, force);
  }
  /** Hücre içinde yatay zikzak: satır sayısı ve yükseklik aralığı. */
  async function zigzag(i, rows, y0, y1, x0 = 0.05, x1 = 0.95) {
    const pts = [];
    for (let k = 0; k < rows; k++) {
      const fy = y0 + ((y1 - y0) * k) / Math.max(1, rows - 1);
      pts.push(await at(i, k % 2 ? x1 : x0, fy), await at(i, k % 2 ? x0 : x1, fy));
    }
    await penLine(pts);
  }

  await page.goto(`${BASE}/#/boya/c-deniz-feneri`);
  await page.waitForFunction(() => window.__paintSession);
  check('iPad varsayılan: akıllı manuel boyama', (await state(page)).inputMode === 'brush');

  // A ve sağ komşusu B aynı renk; A'nın altındaki D farklı renk olsun
  const pick = await S(page, () => {
    const s = window.__paintSession, b = s.board, W = b.w;
    for (let y = 2; y < b.h - 3; y++) for (let x = 2; x < W - 3; x++) {
      const i = y * W + x, v = b.cells[i];
      if (v === 255) continue;
      if (b.cells[i + 1] === v && b.cells[i + W] !== v && b.cells[i + W] !== 255 && b.cells[i - 1] !== v) return { A: i, B: i + 1, D: i + W, v };
    }
    return null;
  });
  await S(page, ({ A, v }) => {
    const s = window.__paintSession; s.select(v);
    const vp = s.renderer.vp, t = vp.centerOn(A % s.board.w, Math.floor(A / s.board.w), 120);
    Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved();
  }, pick);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/ipad-akilli-1-secili-renk-gri-digerleri.png` });

  // (a) Yarı boyama: tamamlanmaz
  await zigzag(pick.A, 4, 0.08, 0.42);
  const c1 = await cov(pick.A);
  check('Kısmen boyanan hücre (%' + Math.round(c1 * 100) + ') tamamlanmıyor', c1 > 0.25 && c1 < 0.84 && !(await S(page, (i) => window.__paintSession.board.painted[i], pick.A)));
  await page.screenshot({ path: `${SHOTS}/ipad-akilli-2-kismi-boyama.png` });

  // (b) Aynı alanı tekrar boyamak doluluğu artırmaz
  await zigzag(pick.A, 4, 0.08, 0.42);
  await zigzag(pick.A, 4, 0.08, 0.42);
  check('Aynı alan tekrar boyandığında doluluk artmıyor', Math.abs((await cov(pick.A)) - c1) < 1e-9, `${(c1 * 100).toFixed(1)}%`);

  // (c) Gri hücreye taşma: A'dan aşağıdaki farklı numaralı D'ye doğru çizgi
  await penLine([await at(pick.A, 0.5, 0.5), await at(pick.D, 0.5, 0.6), await at(pick.D, 0.2, 0.9)]);
  check('Kalem gri hücreye taştığında gri hücre boyanmıyor', (await cov(pick.D)) === 0 && !(await S(page, (i) => window.__paintSession.board.masks.has(i), pick.D)));

  // (d) A'yı doldur, aynı darbe B'nin sol kenarına taşsın: A tamamlanır, B kısmi kalır
  const covB0 = await cov(pick.B);
  const covA0 = await cov(pick.A);
  const pts = [];
  for (let k = 0; k < 9; k++) {
    const fy = 0.05 + k * 0.112;
    pts.push(await at(pick.A, k % 2 ? 1.25 : 0.02, fy), await at(pick.A, k % 2 ? 0.02 : 1.25, fy));
  }
  await penLine(pts);
  const aDone = await S(page, (i) => window.__paintSession.board.painted[i], pick.A);
  const covB = await cov(pick.B);
  check('Eşiği geçen A otomatik tamamlanıyor (%85)', aDone === 1);
  check('Yan yana uygun B bağımsız ilerliyor (kısmi kalıyor)', covB > covB0 && covB < 0.85 && !(await S(page, (i) => window.__paintSession.board.painted[i], pick.B)), `B=%${Math.round(covB * 100)}`);
  await page.waitForTimeout(120);
  await page.screenshot({ path: `${SHOTS}/ipad-akilli-3-otomatik-tamamlama.png` });

  // (e) Otomatik tamamlanan hücre geri alınabiliyor
  await page.click('[aria-label="Geri al"]');
  const afterUndo = await S(page, ({ A, B }) => { const b = window.__paintSession.board; return { a: b.painted[A], ca: b.coverageOf(A), cb: b.coverageOf(B) }; }, pick);
  check('Otomatik tamamlanan hücre geri alınabiliyor', afterUndo.a === 0 && Math.abs(afterUndo.ca - covA0) < 1e-9 && Math.abs(afterUndo.cb - covB0) < 1e-9, `A=%${Math.round(afterUndo.ca * 100)}`);

  // (f) Kalem ekrandayken iki parmakla yakınlaştırma
  const s0 = (await state(page)).scale;
  const masks0 = await S(page, () => window.__paintSession.board.masks.size);
  const p0 = await at(pick.B, 0.3, 0.3);
  await pen('mousePressed', p0.x, p0.y);
  const vpSize = page.viewportSize();
  const mx = vpSize.width / 2, my = vpSize.height / 2;
  await touch(cdp, 'touchStart', [{ x: mx - 40, y: my }, { x: mx + 40, y: my }]);
  for (let k = 1; k <= 6; k++) await touch(cdp, 'touchMove', [{ x: mx - 40 + k * 10, y: my }, { x: mx + 40 - k * 10, y: my }]);
  await touch(cdp, 'touchEnd', []);
  await pen('mouseReleased', p0.x, p0.y);
  const s1 = (await state(page)).scale;
  check('Kalem ekrandayken iki parmakla yakınlaştırma (Chromium emülasyonu)', s1 < s0 * 0.8, `${s0.toFixed(0)} → ${s1.toFixed(0)} px/hücre`);
  check('Yakınlaştırma parmakları boya bırakmıyor', (await S(page, () => window.__paintSession.board.masks.size)) <= masks0 + 1);

  // (g) Zoom sırasında yanlış hücre boyanmıyor: kalem algılandıktan sonra parmak kıstırma
  const snapBefore = await S(page, () => JSON.stringify([...window.__paintSession.board.masks.keys()].sort()));
  await touch(cdp, 'touchStart', [{ x: mx - 60, y: my - 30 }, { x: mx + 60, y: my + 30 }]);
  for (let k = 1; k <= 8; k++) await touch(cdp, 'touchMove', [{ x: mx - 60 - k * 12, y: my - 30 - k * 6 }, { x: mx + 60 + k * 12, y: my + 30 + k * 6 }]);
  await touch(cdp, 'touchEnd', []);
  const snapAfter = await S(page, () => JSON.stringify([...window.__paintSession.board.masks.keys()].sort()));
  check('Zoom sırasında hiçbir hücre boyanmıyor', snapBefore === snapAfter);
  // Tek parmak (kalem görüldükten sonra) kaydırır, boyamaz
  const tx0 = await S(page, () => window.__paintSession.renderer.vp.tx);
  await touch(cdp, 'touchStart', [{ x: mx, y: my }]);
  for (let k = 1; k <= 5; k++) await touch(cdp, 'touchMove', [{ x: mx + k * 20, y: my }]);
  await touch(cdp, 'touchEnd', []);
  check('Kalem modunda tek parmak kaydırır, boyamaz', (await S(page, () => window.__paintSession.renderer.vp.tx)) > tx0 + 50 && snapBefore === (await S(page, () => JSON.stringify([...window.__paintSession.board.masks.keys()].sort()))));

  // (h) Kısmi boyama ve görünüm uygulama kapatılınca korunuyor
  const covA = await cov(pick.A);
  const view = await S(page, () => { const s = window.__paintSession; return { sel: s.renderer.selected, zoom: s.renderer.vp.scale / s.renderer.vp.fitScale() }; });
  await S(page, () => window.__paintSession.flush());
  await page.reload();
  await page.waitForFunction(() => window.__paintSession);
  const after = await S(page, (i) => { const s = window.__paintSession; return { c: s.board.coverageOf(i), sel: s.renderer.selected, zoom: s.renderer.vp.scale / s.renderer.vp.fitScale() }; }, pick.A);
  check('Kısmen boyanmış hücre uygulama kapatılınca kaybolmuyor', Math.abs(after.c - covA) < 1e-9, `%${Math.round(after.c * 100)}`);
  check('Seçili renk ve yakınlaştırma kaydediliyor', after.sel === view.sel && Math.abs(after.zoom - view.zoom) / view.zoom < 0.02, `zoom ${view.zoom.toFixed(2)} → ${after.zoom.toFixed(2)}`);

  // (i) Yöntem değiştirmek ilerlemeyi bozmaz: Dokun moduna geç, kısmi A'ya dokun → tamamlanır
  await page.click('.mode-toggle button:has-text("Dokun")');
  const pa = await at(pick.A, 0.5, 0.5);
  await pen('mousePressed', pa.x, pa.y); await pen('mouseReleased', pa.x, pa.y);
  check('Dokun moduna geçince kısmi hücre korunup dokunarak tamamlanıyor', (await S(page, (i) => window.__paintSession.board.painted[i], pick.A)) === 1);
  check('Yöntem seçimi kaydediliyor', (await page.evaluate(async () => { const r = indexedDB.open('renkli-anlar'); const db = await new Promise((ok) => { r.onsuccess = () => ok(r.result); }); return new Promise((ok) => { const q = db.transaction('kv').objectStore('kv').get('settings'); q.onsuccess = () => ok(q.result?.inputMode); }); })) === 'tap');
  await page.click('.mode-toggle button:has-text("Boya")');

  // (j) Kalem basıncı fırçayı kalınlaştırır
  const pr = await S(page, () => { const s = window.__paintSession; return [s['brushRadius'](0.1), s['brushRadius'](0.5), s['brushRadius'](1)]; });
  check('Basınç hassasiyeti (hafif < nötr < güçlü)', pr[0] < pr[1] && pr[1] < pr[2], pr.map((v) => v.toFixed(3)).join(' < '));

  // Yatay + sağ kenar palet
  await page.setViewportSize({ width: 1194, height: 834 });
  await S(page, () => window.__paintSession.fit());
  await page.click('[aria-label="Paleti taşı"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/ipad-yatay-palet-sag.png` });
  check('Geniş ekranda palet sağ kenara taşınabiliyor', await page.evaluate(() => { const d = document.querySelector('.palette-dock').getBoundingClientRect(); return d.left > 900 && d.height > 500; }));
  await page.click('[aria-label="Paleti taşı"]');
  await page.waitForTimeout(300);
  check('Palet sol kenara taşınabiliyor', await page.evaluate(() => document.querySelector('.palette-dock').getBoundingClientRect().left < 10));
  await page.click('[aria-label="Paleti taşı"]');

  // Monokrom: tek darbede üç bitişik '/' hücresine çapraz çizgi
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.goto(`${BASE}/#/boya/m-gul`);
  await page.waitForFunction(() => window.__paintSession);
  const run = await S(page, () => {
    const s = window.__paintSession, b = s.board, W = b.w;
    const sl = s.template.palette.findIndex((p) => p.symbol === 'slash');
    s.select(sl);
    // Sağ üste doğru çapraz komşu '/' dizisi: (x,y),(x+1,y-1),(x+2,y-2)
    for (let y = 3; y < b.h; y++) for (let x = 0; x < W - 3; x++) {
      const i = y * W + x;
      if (b.cells[i] === sl && b.cells[i - W + 1] === sl && b.cells[i - 2 * W + 2] === sl && !b.painted[i]) {
        const vp = s.renderer.vp, t = vp.centerOn(x + 1, y - 1, 90);
        Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved();
        return [i, i - W + 1, i - 2 * W + 2];
      }
    }
    return null;
  });
  if (run) {
    const a = await at(run[0], 0.12, 0.88), z = await at(run[2], 0.88, 0.12);
    const ptsD = Array.from({ length: 16 }, (_, k) => ({ x: a.x + ((z.x - a.x) * k) / 15 + (k % 2 ? 1.5 : -1.5), y: a.y + ((z.y - a.y) * k) / 15 }));
    await penLine(ptsD);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${SHOTS}/ipad-mono-capraz-canli.png` });
    await page.waitForTimeout(800);
    const done = await S(page, (r) => r.map((i) => window.__paintSession.board.painted[i]), run);
    check('Monokrom: tek çizgi bitişik üç "/" hücresinde ayrı ayrı tanınıyor', done.every((v) => v === 1), done.join(','));
    await page.screenshot({ path: `${SHOTS}/ipad-mono-capraz-sonuc.png` });
  } else check('Monokrom çapraz test için uygun dizi', false);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 5) Büyük görsel performansı (14.700 hücre, Uzman)
// ---------------------------------------------------------------------------
{
  const { execSync } = await import('node:child_process');
  const packPath = `${SHOTS}/../../node_modules/.cache-test-pack.renkli.json`;
  execSync(`npx tsx scripts/make-test-pack.ts ${packPath}`, { stdio: 'ignore' });
  const { ctx, page } = await newCtx(devices['iPad Pro 11']);
  await page.goto(`${BASE}/#/surprizler`);
  await page.waitForSelector('text=Paket içe aktar');
  await page.setInputFiles('input[type=file]', packPath);
  await page.waitForSelector('text=Performans testi');
  for (const id of ['test-buyuk-renkli', 'test-buyuk-mono']) {
    await page.goto(`${BASE}/#/boya/${id}`);
    await page.waitForFunction(() => window.__paintSession, null, { timeout: 15000 });
    const r = await S(page, () => {
      const s = window.__paintSession, r = s.renderer, vp = r.vp, b = s.board;
      const out = { cells: b.total, frame: {}, stamp: 0 };
      for (const zoom of [1, 3, 8, 20]) {
        const t = vp.centerOn(b.w / 2, b.h / 2, vp.fitScale() * zoom); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty });
        r.draw(); r.draw();
        const t0 = performance.now(); for (let k = 0; k < 20; k++) r.draw(); out.frame[zoom + 'x'] = +((performance.now() - t0) / 20).toFixed(2);
      }
      // Fırça: 200 ardışık segment (tipik bir darbe) — yalnızca etkilenen hücreler güncellenir
      if (s.template.kind === 'color') {
        const sel = s.renderer.selected; let i0 = b.cells.indexOf(sel);
        const x0 = i0 % b.w, y0 = Math.floor(i0 / b.w);
        b.beginStroke();
        const t0 = performance.now();
        for (let k = 0; k < 200; k++) b.stampSegment(x0 + (k % 20) * 0.05, y0 + Math.floor(k / 20) * 0.1, 0.2, x0 + ((k + 1) % 20) * 0.05, y0 + Math.floor((k + 1) / 20) * 0.1, 0.2, sel);
        out.stamp = +((performance.now() - t0) / 200).toFixed(3);
        b.revertStroke();
      }
      return out;
    });
    const worst = Math.max(...Object.values(r.frame));
    check(`Büyük görsel (${id}, ${r.cells} hücre) kare süresi`, worst < 16.7, Object.entries(r.frame).map(([k, v]) => `${k}: ${v} ms`).join(', '));
    if (r.stamp) check('Fırça segmenti başına işlem süresi', r.stamp < 1, `${r.stamp} ms/segment`);
  }
  await page.screenshot({ path: `${SHOTS}/ipad-buyuk-gorsel-mono.png` });
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} kontrol başarılı.`);
process.exit(failed.length ? 1 : 0);
