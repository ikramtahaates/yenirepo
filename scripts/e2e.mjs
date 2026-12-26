// Uçtan uca etkileşim testleri (Playwright Chromium, cihaz emülasyonu).
// Önce: npm run build && npx vite preview --port 4173
// Kullanım: node scripts/e2e.mjs [http://localhost:4173] [ekran-goruntusu-klasoru]
//
// NOT: Bu testler masaüstü Chromium'da iPhone/iPad/Android EMÜLASYONU ile çalışır.
// Gerçek iOS Safari, gerçek Apple Pencil ve gerçek cihaz performansı burada ölçülemez.
import { chromium, devices } from './lib/pw.mjs';
import { mkdirSync, readFileSync } from 'node:fs';
import { runAudit } from './contrast-audit.mjs';

const CATALOG = JSON.parse(readFileSync('src/content/generated/catalog.json', 'utf8'));
const CATALOG_TITLES = new Set(CATALOG.map((t) => t.title));
// v0.8.0: gerçek sürpriz eserler — her kategori ve türün en büyük eseri (src/content/surprise.ts ile aynı kural)
const SURPRISE = (() => { const best = new Map(); for (const t of CATALOG) { const k = `${t.category}|${t.kind}`, b = best.get(k); if (!b || t.width * t.height > b.width * b.height || (t.width * t.height === b.width * b.height && t.id < b.id)) best.set(k, t); } return new Set([...best.values()].map((t) => t.id)); })();
const SURPRISE_TITLES = new Set(CATALOG.filter((t) => SURPRISE.has(t.id)).map((t) => t.title));
const sheetFilter = async (page, label, value) => { await page.click('button[aria-label^="Filtreler"]'); await page.click(`.sheet [aria-label="${label}"] .chip:text-is("${value}")`); await page.click('.sheet .sheet-actions .btn.primary'); await page.waitForTimeout(150); };
const chip = (page, label, text) => page.click(`[aria-label="${label}"] .chip:has-text("${text}")`);
const LEGACY = JSON.parse(readFileSync('src/content/generated/templates.json', 'utf8'));
const TAKVIM = JSON.parse(readFileSync('src/content/generated/takvim.json', 'utf8'));
const MINI = JSON.parse(readFileSync('src/content/generated/mini.json', 'utf8'));

const BASE = process.argv[2] || 'http://localhost:4173';
const SHOTS = process.argv[3] || 'docs/screenshots';
mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log(`${ok ? '✅' : '❌'} ${name}${info ? ' — ' + info : ''}`); };

const browser = await chromium.launch();

// v0.8.0 Atölye sihirbazı: fotoğraf → kadraj → tür → zorluk → önizleme; "Gelişmiş ayarlar" açılır
const KIND_TEXT = { both: 'İkisi birden', color: 'Renkli', mono: 'Siyah-beyaz' };
async function workshop(page, file, { which = 'both', aspect, level = 'Zor', method, open = true } = {}) {
  await page.goto(`${BASE}/#/atolye`);
  await page.waitForSelector('text=Fotoğraf seç');
  await page.setInputFiles('input[aria-label="Fotoğraf dosyası"]', file);
  await page.waitForSelector('.crop-box');
  if (aspect) await page.click(`.edit-tools .chip:has-text("${aspect}")`);
  await page.click('.wizard-foot .btn.primary');
  await page.click(`.kind-card:has-text("${KIND_TEXT[which]}")`);
  await page.click('.wizard-foot .btn.primary');
  if (level) await page.click(`.level:has(b:text-is("${level}"))`);
  await page.click('.wizard-foot .btn.primary');
  await page.waitForSelector('.wizard-body[data-results]');
  if (open) await page.click('summary:has-text("Gelişmiş ayarlar")');
  if (method) { await page.click(`.adv .segmented button:has-text("${method}")`); await page.waitForTimeout(700); }
}
/** Önizleme hazır: istenen türler üretildi, iş sürmüyor. */
const wsDone = (page, which = 'both', timeout = 120000) => page.waitForFunction((w) => {
  const b = document.querySelector('.wizard-body[data-results]');
  return b && !b.dataset.busy && b.dataset.results === (w === 'both' ? 'color,mono' : w === 'color' ? 'color' : 'mono');
}, which, { timeout });
const wsBusy = (page) => page.waitForSelector('.wizard-body[data-busy]', { timeout: 10000 });

/** Bölümlü eserde oyun aşaması başladı ve (v0.8.1) çalışma ölçeğine yakınlaşma animasyonu bitti. */
async function playReady(page, timeout = 20000, extra = 'true') {
  await page.waitForFunction((extra) => window.__paintSession?.currentPhase === 'play' && eval(extra), extra, { timeout });
  await page.waitForTimeout(120);
  await page.waitForFunction(() => !window.__paintSession.renderer.animating, null, { timeout: 5000 });
}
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
  check('Renkli dünyada 50 boyama (v0.4.0 koleksiyonu dahil)', (await page.locator('.tcard').count()) === 50, String(await page.locator('.tcard').count()));
  const sealedTitles = await page.locator('.tcard.sealed b').allTextContents();
  const allTitles = await page.locator('.tcard b').allTextContents();
  check('v0.8.0 Yalnız gerçek sürprizler mühürlü (5 renkli), adları gizli; diğerleri gri önizleme ve gerçek adıyla', sealedTitles.length === 5 && sealedTitles.every((x) => !CATALOG_TITLES.has(x))
    && allTitles.every((x) => !SURPRISE_TITLES.has(x)) && allTitles.includes('Palmiyeler Arasında') && (await page.locator('.tcard:not(.sealed) .thumb img').count()) === 45, `${sealedTitles.length} mühürlü`);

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
  await page.click('button[aria-label="Diğer seçenekler"]');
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
  check('Siyah Beyaz Dünya 50 boyama', (await page.locator('.tcard').count()) === 50);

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
  await page.click('.mode-toggle [aria-label="Dokun"]');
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
  // v0.8.2: "Otomatik" palet yatayda yana geçebilir; tuval o zaman paletin bıraktığı genişliğin tamamını kullanır
  const fill = await page.evaluate(() => {
    const c = document.querySelector('canvas').getBoundingClientRect(), d = document.querySelector('.palette-dock')?.getBoundingClientRect();
    const side = (document.querySelector('.paint').className.match(/side-(\w+)/) || [])[1];
    return { side, w: Math.round(c.width), used: Math.round(c.width + (side === 'bottom' || !d ? 0 : d.width)) };
  });
  check('iPad yatay: tuval ekranı dolduruyor', fill.side === 'bottom' ? fill.w > 1100 : fill.used > 1150 && fill.w > 900, JSON.stringify(fill));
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
  // v0.3.2: varsayılan Doğal Piksel; bu test v0.3.0 (Klasik) motorunu doğrular
  await workshop(page, 'content-src/raster/balonlar.png', { method: 'Klasik' });
  // v0.3.0: dönüştürme worker'da; renkli ve monokrom şablon oluşana kadar bekle
  await wsDone(page, 'both', 60000);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/android-atolye.png`, fullPage: true });
  check('Atölye: fotoğraftan iki şablon üretiyor (renkli + siyah-beyaz)', (await page.locator('.wizard-body').getAttribute('data-results')) === 'color,mono' && (await page.locator('.preview-box canvas').count()) >= 1);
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
  // v0.8.2: yeni kullanıcıda palet "Otomatik"; elle taşıma döngüsü çözülen konumdan başlar.
  // Bu bölüm elle taşıma akışını sınar: önce palet alta alınır (alt → sağ → sol → alt).
  const sideNow = () => page.evaluate(() => (document.querySelector('.paint').className.match(/side-(\w+)/) || [])[1]);
  for (let i = 0; i < 3 && (await sideNow()) !== 'bottom'; i++) { await page.click('[aria-label="Paleti taşı"]'); await page.waitForTimeout(200); }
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
  await page.waitForFunction(() => window.__paintSession?.template.id === 'm-gul');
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
  await page.click('button:has-text("Hediye paketi içe aktar")');
  await page.setInputFiles('input[aria-label="Hediye paketi dosyası"]', packPath);
  await page.click('.form-modal button:has-text("İçe aktar")');
  await page.waitForSelector('.form-modal [role=status]:has-text("eklendi")');
  await page.click('.form-modal button:has-text("Kapat")');
  for (const id of ['test-buyuk-renkli', 'test-buyuk-mono']) {
    await page.goto(`${BASE}/#/boya/${id}`);
    // v0.3.0: büyük görsel ilk kez açılınca oyun biçimi sorulur
    await page.waitForSelector('text=Nasıl boyamak istersin?', { timeout: 10000 });
    if (id === 'test-buyuk-renkli') { await page.screenshot({ path: `${SHOTS}/v030-oyun-bicimi-secimi.png` }); check('Büyük görselde oyun biçimi soruluyor (Bölüm Bölüm önerilen)', await page.locator('.choice.on:has-text("Bölüm Bölüm Boya")').count() === 1); }
    await page.click('text=Tüm Resmi Boya');
    await page.waitForFunction(() => window.__paintSession && !window.__paintSession.board.sections, null, { timeout: 15000 });
    const r = await S(page, () => {
      const s = window.__paintSession, r = s.renderer, vp = r.vp, b = s.board;
      const out = { cells: b.total, frame: {}, stamp: 0 };
      for (const zoom of [1, 3, 8, 20]) {
        const t = vp.centerOn(b.w / 2, b.h / 2, vp.fitScale() * zoom); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty });
        for (let k = 0; k < 20; k++) { r.draw(); r.ctx.getImageData(0, 0, 1, 1); }
        const t0 = performance.now(); for (let k = 0; k < 10; k++) { r.draw(); r.ctx.getImageData(0, 0, 1, 1); } out.frame[zoom + 'x'] = +((performance.now() - t0) / 10).toFixed(2);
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
    check(`Büyük görsel (${id}, ${r.cells} hücre) gerçek kare süresi < 33 ms`, worst < 33, Object.entries(r.frame).map(([k, v]) => `${k}: ${v} ms`).join(', '));
    if (r.stamp) check('Fırça segmenti başına işlem süresi', r.stamp < 1, `${r.stamp} ms/segment`);
  }
  await page.screenshot({ path: `${SHOTS}/ipad-buyuk-gorsel-mono.png` });
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 6) v0.3.0 — HD görsel (120.000 hücre, 96 renk) ve dört parçalı bölüm bölüm boyama
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPad Pro 11']);
  const cdp = await ctx.newCDPSession(page);
  const pen = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force: 0.5 });
  const sess = (fn, arg) => S(page, fn, arg);
  const setRange = (label, v) => page.evaluate(([label, v]) => {
    const f = [...document.querySelectorAll('.field')].find((x) => x.querySelector('label')?.textContent.startsWith(label));
    const el = f.querySelector('input[type=range]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [label, v]);
  const idbGet = (store, key) => page.evaluate(async ([store, key]) => { const r = indexedDB.open('renkli-anlar'); const db = await new Promise((ok) => (r.onsuccess = () => ok(r.result))); return new Promise((ok) => { const q = db.transaction(store).objectStore(store).get(key); q.onsuccess = () => ok(q.result); }); }, [store, key]);

  // Atölye: 3:4, Ekstrem, 96 renk, renkli + monokrom
  await workshop(page, 'content-src/test-images/astronaut.png', { aspect: '3:4', level: 'Ekstrem', method: 'Klasik' });
  await wsDone(page, 'both');
  // Dönüştürme sürerken ana iş parçacığının en uzun kare aralığı ölçülür (donma yok mu?)
  await page.evaluate(() => { window.__gap = 0; let last = performance.now(); const tick = (t) => { window.__gap = Math.max(window.__gap, t - last); last = t; if (!window.__stopGap) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await setRange('Renk sayısı', 96);
  const t0 = Date.now();
  await wsBusy(page);
  await wsDone(page, 'both');
  const convMs = Date.now() - t0;
  const uiLatency = Math.round(await page.evaluate(() => { window.__stopGap = true; return window.__gap; }));
  const statsTxt = (await page.locator('.stats').allInnerTexts()).join(' | ');
  check('Atölye: 300×400 = 120.000 hücre (Ekstrem, en-boy oranı korunuyor)', statsTxt.includes('300×400') && statsTxt.includes('120.000'), statsTxt.slice(0, 120));
  const nColors = +(statsTxt.match(/(\d+) renk/) || [0, 0])[1];
  check('Atölye: 96 renge kadar (renk sayısı ≤ 96, > 64)', nColors > 64 && nColors <= 96, `${nColors} renk`);
  check('Dönüştürme ayrı iş parçacığında: arayüz donmuyor (en uzun kare aralığı < 300 ms)', uiLatency < 300, `en uzun kare aralığı ${uiLatency} ms · iki şablon toplam ${convMs} ms`);
  await page.screenshot({ path: `${SHOTS}/v030-atolye-ekstrem.png`, fullPage: true });
  // İptal: yeni bir ayar değişikliği başlat, sonra iptal et
  await setRange('Renk sayısı', 80);
  await page.waitForSelector('.progress-card', { timeout: 10000 });
  await page.click('.progress-card button:has-text("İptal")');
  check('Dönüştürme iptal edilebiliyor', await page.locator('text=İptal edildi.').count() === 1);
  await setRange('Renk sayısı', 96);
  await wsBusy(page);
  await wsDone(page, 'both');
  await page.click('text=Bu cihaza kaydet');
  await page.waitForSelector('text=Bu cihaza kaydedildi');
  const ids = await page.evaluate(async () => { const r = indexedDB.open('renkli-anlar'); const db = await new Promise((ok) => (r.onsuccess = () => ok(r.result))); return new Promise((ok) => { const q = db.transaction('custom').objectStore('custom').getAllKeys(); q.onsuccess = () => ok(q.result); }); });
  const cid = ids.find((x) => x.endsWith('-c')), mid = ids.find((x) => x.endsWith('-m'));

  // 120.000 hücreli görseli aç: giriş → kamera 1. bölüme yakınlaşır
  const o0 = Date.now();
  await page.goto(`${BASE}/#/boya/${cid}`);
  await page.waitForFunction((cid) => window.__paintSession?.template.id === cid && window.__paintSession.currentPhase === 'intro', cid, { timeout: 20000 });
  const openMs = Date.now() - o0;
  const introScale = await sess(() => window.__paintSession.renderer.vp.scale);
  await page.screenshot({ path: `${SHOTS}/v030-bolum-giris.png` });
  check('120.000 hücreli görsel açılıyor (dört parçalı genel görünüm)', (await sess(() => window.__paintSession.board.total)) === 120000, `${openMs} ms`);
  await playReady(page, 8000);
  const play = await sess(() => { const s = window.__paintSession; return { scale: s.renderer.vp.scale, b: s.renderer.vp.bounds, st: s.getState() }; });
  check('Kamera 1. bölüme yakınlaşıyor (bölüm ekranı kaplıyor)', play.scale > introScale * 1.7 && play.b.x0 === 0 && play.b.y0 === 0 && play.b.x1 === 150 && play.b.y1 === 200, `${introScale.toFixed(1)} → ${play.scale.toFixed(1)} px/hücre`);
  check('Bölüm bilgisi: Bölüm 1/4', (await page.locator('.paint-top .title span').innerText()).startsWith('Bölüm 1/4'));
  const palVisible = await page.locator('.palette .swatch').count();
  check('Palette yalnızca 1. bölümde kullanılan renkler (numaralar global)', palVisible > 0 && palVisible <= play.st.paletteVisible.length && palVisible === play.st.paletteVisible.filter(Boolean).length, `${palVisible}/${play.st.paletteVisible.length}`);
  await page.screenshot({ path: `${SHOTS}/v030-bolum1-boyama.png` });

  // Büyük görselde boyama, yakınlaştırma ve kaydırma (gerçek kalem + parmak olayları)
  await sess(() => { const s = window.__paintSession, vp = s.renderer.vp, b = s.board; const sel = s.renderer.selected; const i = b.cells.findIndex((v, k) => v === sel && b.isPaintable(k) && (k % b.w) > 40 && (k % b.w) < 140 && Math.floor(k / b.w) > 40 && Math.floor(k / b.w) < 190); const t = vp.centerOn(i % b.w, Math.floor(i / b.w), 60); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved(); window.__i = i; });
  const ci = await sess(() => window.__i);
  const cp = await cellPoint(page, ci);
  const sz = (await state(page)).scale;
  await pen('mousePressed', cp.x - sz * 0.45, cp.y - sz * 0.3);
  for (let k = 0; k <= 6; k++) { await pen('mouseMoved', cp.x + sz * 0.45, cp.y - sz * 0.3 + k * sz * 0.1); await pen('mouseMoved', cp.x - sz * 0.45, cp.y - sz * 0.25 + k * sz * 0.1); }
  await pen('mouseReleased', cp.x, cp.y);
  check('Büyük görselde kalemle boyama (alan bazlı doluluk)', (await sess((i) => window.__paintSession.board.coverageOf(i), ci)) > 0.3);
  const vpS = page.viewportSize(), mx = vpS.width / 2, my = vpS.height / 2.4;
  const before = await sess(() => ({ s: window.__paintSession.renderer.vp.scale, tx: window.__paintSession.renderer.vp.tx, n: window.__paintSession.board.masks.size }));
  await touch(cdp, 'touchStart', [{ x: mx - 60, y: my }, { x: mx + 60, y: my }]);
  for (let k = 1; k <= 8; k++) await touch(cdp, 'touchMove', [{ x: mx - 60 + k * 5 + k * 6, y: my + k * 4 }, { x: mx + 60 - k * 5 + k * 6, y: my + k * 4 }]);
  await touch(cdp, 'touchEnd', []);
  const after = await sess(() => ({ s: window.__paintSession.renderer.vp.scale, tx: window.__paintSession.renderer.vp.tx, n: window.__paintSession.board.masks.size }));
  check('Büyük görselde iki parmakla yakınlaştırma + kaydırma, boya bırakmadan', after.s < before.s * 0.85 && after.tx !== before.tx && after.n === before.n, `${before.s.toFixed(0)} → ${after.s.toFixed(0)} px/hücre`);

  // Bölüm sınırına taşma: 1. bölümün sağ kenarından 2. bölüme uzanan kalem darbesi
  await sess(() => { const s = window.__paintSession, vp = s.renderer.vp, b = s.board; const y = 100; const t = vp.centerOn(149, y, 40); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); vp.clamp(); s.renderer.viewMoved(); s.select(b.cells[y * b.w + 149]); });
  const e0 = await cellPoint(page, 100 * 300 + 147), e1 = await cellPoint(page, 100 * 300 + 152);
  await pen('mousePressed', e0.x, e0.y);
  for (let k = 1; k <= 10; k++) await pen('mouseMoved', e0.x + ((e1.x - e0.x) * k) / 10, e0.y);
  await pen('mouseReleased', e1.x, e1.y);
  const spill = await sess(() => { const b = window.__paintSession.board; let n = 0; for (const i of b.masks.keys()) if (b.sectionOf(i) !== 0) n++; for (let i = 0; i < b.cells.length; i++) if (b.painted[i] && b.sectionOf(i) !== 0) n++; return n; });
  check('Boyama sırasında diğer bölümlere taşma yok', spill === 0);

  // 1. bölümü bir hücre hariç tamamla; son hücreyi kalemle dokunarak (Dokun modu) bitir
  await sess(() => { const s = window.__paintSession, b = s.board; b.beginStroke(); let last = -1; for (let i = 0; i < b.cells.length; i++) { if (!b.isPaintable(i)) continue; if (last < 0) { last = i; continue; } b.tryPaint(i, b.cells[i]); } b.endStroke(); window.__last = last; s.select(b.cells[last]); s.setInputMode('tap'); const vp = s.renderer.vp; const t = vp.centerOn(last % b.w, Math.floor(last / b.w), 30); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); vp.clamp(); s.renderer.viewMoved(); });
  const lp = await cellPoint(page, await sess(() => window.__last));
  await pen('mousePressed', lp.x, lp.y); await pen('mouseReleased', lp.x, lp.y);
  await page.waitForTimeout(150);
  const tr = await sess(() => ({ phase: window.__paintSession.currentPhase, active: window.__paintSession.board.activeSection, canUndo: window.__paintSession.board.canUndo() }));
  check('Son hücre kaydedildi: bölüm geçişi başladı, aktif bölüm 2', tr.phase === 'transition' && tr.active === 1);
  check('Tamamlanan bölüm geri alınamaz (veri tutarlılığı)', tr.canUndo === false);
  const saved = await idbGet('progress', cid);
  check('Geçiş animasyonundan ÖNCE kayıt: aktif bölüm = 2', saved?.sections?.active === 1, JSON.stringify(saved?.sections));
  check('“1. bölüm tamamlandı!” mesajı', await page.locator('.section-banner', { hasText: '1. bölüm tamamlandı!' }).count() === 1);
  await page.screenshot({ path: `${SHOTS}/v030-bolum-tamamlandi.png` });
  // Animasyon sırasında giriş kilitli: kalem darbesi ve kıstırma etkisiz
  const lockState = await sess(() => ({ n: window.__paintSession.board.paintedCount, s: window.__paintSession.renderer.vp.scale }));
  await pen('mousePressed', mx, my); await pen('mouseMoved', mx + 40, my + 20); await pen('mouseReleased', mx + 40, my + 20);
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${SHOTS}/v030-bolum-genel-gorunum.png` });
  check('Kamera geçişinde yanlışlıkla boyama yapılmıyor', (await sess(() => window.__paintSession.board.paintedCount)) === lockState.n);
  check('Uzaklaşma: dört parçalı genel görünüm', (await sess(() => window.__paintSession.renderer.sectionView?.mode)) === 'overview');
  await playReady(page, 8000);
  const p2 = await sess(() => ({ b: window.__paintSession.renderer.vp.bounds, sec: window.__paintSession.getState().sections }));
  check('Kamera 2. bölüme (sağ üst) yakınlaştı', p2.b.x0 === 150 && p2.b.y0 === 0 && p2.sec.active === 1 && p2.sec.done[0]);
  // v0.8.1: genel ilerleme üst çubuktaki ilerleme göstergesinde ve Bölümler panelinde (üst satır telefonda kısaltıldı)
  const barNow = await page.locator('.paint-top .tbar').getAttribute('aria-valuenow');
  await page.click('.minimap'); const secTxt = await page.locator('.sheet').innerText(); await page.keyboard.press('Escape');
  check('Genel ilerleme gerçek hücre sayısından: %25', barNow === '25' && /Genel ilerleme %25/.test(secTxt), `${barNow} · ${secTxt.slice(0, 80).replace(/\n/g, ' ')}`);
  await page.screenshot({ path: `${SHOTS}/v030-bolum2.png` });

  // 2. bölümü tamamla ve animasyon sırasında uygulamayı yeniden yükle → 3. bölümden devam
  await sess(() => { const b = window.__paintSession.board; b.beginStroke(); for (let i = 0; i < b.cells.length; i++) if (b.isPaintable(i)) b.tryPaint(i, b.cells[i]); b.endStroke(); });
  await page.waitForTimeout(120);
  await page.reload();
  await playReady(page, 20000);
  const rs = await sess(() => ({ active: window.__paintSession.board.activeSection, done: window.__paintSession.getState().sections.done, b: window.__paintSession.renderer.vp.bounds, n: window.__paintSession.board.paintedCount }));
  check('Animasyon yarıda kesilse de ilerleme kaybolmuyor: 3. bölümden (sol alt) devam', rs.active === 2 && rs.done[0] && rs.done[1] && rs.b.x0 === 0 && rs.b.y0 === 200 && rs.n === 60000, JSON.stringify(rs.done));

  // Uygulama yeniden açılınca kısmi boyama, seçili renk ve yakınlaştırma korunur
  await sess(() => { const s = window.__paintSession, b = s.board; s.setInputMode('brush'); const i = b.cells.findIndex((v, k) => b.isPaintable(k)); s.select(b.cells[i]); b.beginStroke(); b.stampSegment(i % b.w + 0.2, Math.floor(i / b.w) + 0.3, 0.2, i % b.w + 0.6, Math.floor(i / b.w) + 0.3, 0.2, b.cells[i]); b.endStroke(); window.__pi = i; const vp = s.renderer.vp; vp.zoomAt(3, vp.viewW / 2, vp.viewH / 2); s.renderer.viewMoved(); });
  const keep = await sess(() => { const s = window.__paintSession; return { c: s.board.coverageOf(window.__pi), sel: s.renderer.selected, z: s.renderer.vp.scale / s.renderer.vp.fitScale(), i: window.__pi }; });
  await sess(() => window.__paintSession.flush());
  await page.reload();
  await playReady(page, 20000);
  const keep2 = await sess((i) => { const s = window.__paintSession; return { c: s.board.coverageOf(i), sel: s.renderer.selected, z: s.renderer.vp.scale / s.renderer.vp.fitScale() }; }, keep.i);
  check('Yeniden açılışta: aktif bölüm, kısmi boyama, seçili renk, zoom korunuyor', Math.abs(keep2.c - keep.c) < 1e-9 && keep2.sel === keep.sel && Math.abs(keep2.z - keep.z) / keep.z < 0.03, `zoom ${keep.z.toFixed(2)}→${keep2.z.toFixed(2)}`);

  // 3. ve 4. bölümü bitir → final
  await sess(() => { const b = window.__paintSession.board; b.beginStroke(); for (let i = 0; i < b.cells.length; i++) if (b.isPaintable(i)) b.tryPaint(i, b.cells[i]); b.endStroke(); });
  await playReady(page, 10000, 'window.__paintSession.board.activeSection === 3');
  check('Bölüm sırası 1 → 2 → 3 → 4', (await sess(() => window.__paintSession.renderer.vp.bounds)).x0 === 150);
  await sess(() => { const b = window.__paintSession.board; b.beginStroke(); for (let i = 0; i < b.cells.length; i++) if (b.isPaintable(i)) b.tryPaint(i, b.cells[i]); b.endStroke(); });
  await page.waitForSelector('.modal', { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/v030-final.png` });
  const fin = await sess(() => ({ sv: window.__paintSession.renderer.sectionView, complete: window.__paintSession.board.complete }));
  check('Final: dört parça birleşti (bölüm sınırları kalktı), kutlama', fin.sv === null && fin.complete && (await page.locator('.confetti').count()) === 1);
  await page.click('text=Seyret');
  await page.goto(`${BASE}/#/galeri`);
  await page.waitForSelector('.tcard');
  const galleryItems = await page.locator('.tcard').count();
  const prog = await idbGet('progress', cid);
  check('Galeride tek eser olarak kayıtlı (4 ayrı eser değil)', galleryItems === 1 && !!prog.completedAt && prog.sections.active === 4, `${galleryItems} eser`);

  // Monokrom: bölümlü + kalemle Ton 10 sembolü
  await page.goto(`${BASE}/#/boya/${mid}`);
  await page.waitForFunction((mid) => window.__paintSession?.template.id === mid && window.__paintSession.currentPhase === 'play', mid, { timeout: 20000 });
  await playReady(page, 20000).catch(() => {});
  const monoInfo = await sess(() => { const s = window.__paintSession, b = s.board; const sl = s.template.palette.findIndex((p) => p.symbol === 'slash'); s.select(sl); const i = b.cells.findIndex((v, k) => v === sl && b.isPaintable(k) && (k % b.w) > 20 && (k % b.w) < 130 && Math.floor(k / b.w) > 20 && Math.floor(k / b.w) < 180); const vp = s.renderer.vp; const t = vp.centerOn(i % b.w, Math.floor(i / b.w), 80); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); vp.clamp(); s.renderer.viewMoved(); return { i, sys: s.template.symbolSet, inMode: s.getState().inputMode, sec: !!s.board.sections }; });
  check('Monokrom büyük görsel bölümlü açılıyor (Ton 10)', monoInfo.sec && monoInfo.sys === 'ton10');
  const mc = await cellPoint(page, monoInfo.i);
  const ms = (await state(page)).scale;
  await pen('mousePressed', mc.x - ms * 0.3, mc.y + ms * 0.3);
  for (let k = 1; k <= 8; k++) await pen('mouseMoved', mc.x - ms * 0.3 + (ms * 0.6 * k) / 8, mc.y + ms * 0.3 - (ms * 0.6 * k) / 8);
  await pen('mouseReleased', mc.x + ms * 0.3, mc.y - ms * 0.3);
  await page.waitForTimeout(900);
  check('Monokrom sembol tanıma (Ton 10 “/” kalemle)', (await sess((i) => window.__paintSession.board.painted[i], monoInfo.i)) === 1);
  await page.screenshot({ path: `${SHOTS}/v030-mono-bolum.png` });

  // Render performansı (sıcak kareler, 120.000 hücre)
  const perf = await sess(() => {
    const s = window.__paintSession, r = s.renderer, vp = r.vp, out = {};
    for (const z of [1, 2, 4, 8, 20]) {
      const t = vp.centerOn(75, 100, vp.fitScale() * z); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty });
      // getImageData çizimi o anda bitirmeye zorlar: yalnızca komut kaydı değil gerçek raster süresi
      for (let k = 0; k < 30; k++) { r.draw(); r.ctx.getImageData(0, 0, 1, 1); }
      const t0 = performance.now(); for (let k = 0; k < 10; k++) { r.draw(); r.ctx.getImageData(0, 0, 1, 1); } out[z + '×'] = +((performance.now() - t0) / 10).toFixed(2);
    }
    out.karoMP = +(r.lodStats.pixels / 1e6).toFixed(1);
    return out;
  });
  const worst = Math.max(...Object.entries(perf).filter(([k]) => k.endsWith('×')).map(([, v]) => v));
  check('120.000 hücre monokrom: gerçek kare süresi < 33 ms (GPU\'suz yazılımsal canvas)', worst < 33, JSON.stringify(perf));
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 7) v0.3.1 — Akıllı illüstrasyon dönüşümü (iki aşamalı)
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  const setRange = (label, v) => page.evaluate(([label, v]) => {
    const f = [...document.querySelectorAll('.field')].find((x) => x.querySelector('label')?.textContent.startsWith(label));
    const el = f.querySelector('input[type=range]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [label, v]);
  const statsTxt = async () => (await page.locator('.stats').allInnerTexts()).join(' | ');
  const tplSig = () => page.evaluate(() => document.querySelector('.wizard-body .ws-preview > .section .preview-box canvas').toDataURL().slice(-200));

  await workshop(page, 'content-src/test-images/sentetik-gozluk-sakal.png', { aspect: '3:4', method: 'Sanatsal — deneysel' });
  check('v0.3.1 Sanatsal motor (deneysel) Gelişmiş ayarlarda seçilebiliyor', await page.locator('.segmented button.on:has-text("Sanatsal — deneysel")').count() === 1);
  check('Beş illüstrasyon tarzı sunuluyor', await page.locator('.profile-grid .profile').count() === 5);
  check('Üç öncelikli boyut sunuluyor (60×80 · 90×120 · 150×200)', await page.locator('.chip:has-text("60×80")').count() === 1 && await page.locator('.chip:has-text("90×120")').count() === 1 && await page.locator('.chip:has-text("150×200")').count() === 1);
  await page.evaluate(() => { window.__gap = 0; let last = performance.now(); const tick = (t) => { window.__gap = Math.max(window.__gap, t - last); last = t; if (!window.__stopGap) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const t0 = Date.now();
  await wsDone(page, 'both');
  const ms = Date.now() - t0;
  const gap = Math.round(await page.evaluate(() => { window.__stopGap = true; return window.__gap; }));
  const st = await statsTxt();
  check('İllüstrasyon + şablon (renkli ve monokrom) üretiliyor: 90×120 = 10.800 hücre', st.includes('90×120') && st.includes('10.800'), `${ms} ms (iki şablon, emülasyon)`);
  await page.click('.wizard-body .segmented button:has-text("Fotoğraf")');
  const photoView = await page.locator('text=1 · Orijinal fotoğraf').count();
  await page.click('.wizard-body .segmented button:has-text("Boyama")');
  check('Orijinal, sadeleştirilmiş illüstrasyon ve boyama şablonu ayrı önizleniyor', photoView === 1 && await page.locator('text=2 · Sadeleştirilmiş illüstrasyon').count() === 1 && await page.locator('text=3 · Boyama şablonu').count() === 1);
  check('İllüstrasyon dönüşümünde arayüz donmuyor (en uzun kare aralığı < 300 ms)', gap < 300, `${gap} ms`);
  const nCol = +(st.match(/(\d+) renk/) || [0, 99])[1];
  check('Renk sayısı hedefte (20 + çizgi ≤ 21)', nCol <= 21 && nCol >= 8, `${nCol} renk`);
  await page.screenshot({ path: `${SHOTS}/v031-atolye-iphone.png`, fullPage: true });
  // Siyah-beyaz önizleme de illüstrasyonu kaynak alır (illüstrasyon önizlemesi Gelişmiş ayarlarda)
  await page.click('.compare-toggle button:has-text("Siyah-beyaz")');
  check('Monokrom motoru illüstrasyonu kaynak olarak kullanıyor (önizlenebilir)', await page.locator('text=Tamamlanınca, uzaktan').count() === 1 && await page.locator('text=2 · Sadeleştirilmiş illüstrasyon').count() === 1);
  await page.click('.compare-toggle button:has-text("Renkli")');

  // Tarz değişimi sonucu değiştirir
  const sig0 = await tplSig();
  await page.click('.profile:has-text("Retro Piksel Sanatı")');
  await wsBusy(page);
  await wsDone(page, 'both');
  check('Tarz değişince şablon değişiyor (Animasyon → Retro)', (await tplSig()) !== sig0);
  // Öncelikli boyut 60×80 / 14 renk
  await page.click('.chip:has-text("60×80")');
  await wsBusy(page);
  await wsDone(page, 'both');
  const st2 = await statsTxt();
  const n2 = +(st2.match(/(\d+) renk/) || [0, 99])[1];
  check('60×80 · 12–16 renk hedefi', st2.includes('60×80') && n2 <= 15, `${n2} renk`);

  // Yöntem karşılaştırması: illüstrasyon ↔ doğrudan aynı boyut ↔ doğrudan Ekstrem
  await page.click('button:has-text("Yöntemler")');
  await page.waitForFunction(() => !document.querySelector('.progress-card') && document.querySelectorAll('.res-grid canvas').length === 3, null, { timeout: 120000 });
  const lbl = (await page.locator('.res-grid').innerText());
  check('Yöntem karşılaştırması: illüstrasyon · doğrudan aynı boyut · doğrudan 120.000 hücre', lbl.includes('İllüstrasyon') && lbl.includes('Doğrudan, aynı boyut') && lbl.includes('120.000'));
  // Karşılaştırma bitti; önizlemeyi yeniden üret (kaydet öncesi sonuçlar hazır olsun)
  await page.click('.chip:has-text("60×80")');
  await page.waitForTimeout(500);
  await wsDone(page, 'both');

  // Kaydet ve boya
  await page.click('text=Bu cihaza kaydet');
  await page.waitForSelector('text=Bu cihaza kaydedildi');
  const saved = await page.evaluate(async () => { const r = indexedDB.open('renkli-anlar'); const db = await new Promise((ok) => (r.onsuccess = () => ok(r.result))); return new Promise((ok) => { const q = db.transaction('custom').objectStore('custom').getAll(); q.onsuccess = () => ok(q.result.map((t) => ({ id: t.id, kind: t.kind, source: t.source, style: t.style, w: t.width, h: t.height }))); }); });
  const c = saved.find((t) => t.kind === 'color'), m = saved.find((t) => t.kind === 'monochrome');
  check('Kaydedilen şablonlar illüstrasyon kaynağını ve tarzını taşıyor', !!c && !!m && c.source === 'illustration' && c.style === 'retro' && m.source === 'illustration', JSON.stringify(c));
  await page.goto(`${BASE}/#/boya/${c.id}`);
  await page.waitForFunction(() => window.__paintSession, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const target = await S(page, () => {
    const s = window.__paintSession, b = s.board;
    let best = -1;
    for (let i = 0; i < b.cells.length && best < 0; i++) { const x = i % b.w, y = Math.floor(i / b.w); if (b.cells[i] !== 255 && x > 5 && y > 5 && x < b.w - 5 && y < b.h - 5 && b.cells[i - 1] === b.cells[i] && b.cells[i + 1] === b.cells[i] && b.cells[i - b.w] === b.cells[i] && b.cells[i + b.w] === b.cells[i]) best = i; }
    s.select(b.cells[best]);
    const vp = s.renderer.vp; const t = vp.centerOn(best % b.w, Math.floor(best / b.w), 40); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved();
    return best;
  });
  await tap(cdp, await cellPoint(page, target));
  await page.waitForTimeout(150);
  check('İllüstrasyon şablonu telefonda dokunarak boyanıyor (emülasyon)', (await state(page)).painted >= 1);
  await S(page, () => window.__paintSession.flush());
  await page.reload();
  await page.waitForFunction(() => window.__paintSession, null, { timeout: 15000 });
  check('İllüstrasyon şablonunun ilerlemesi kaydediliyor', (await state(page)).painted >= 1);
  await page.goto(`${BASE}/#/boya/${m.id}`);
  await page.waitForFunction(() => window.__paintSession && window.__paintSession.board.w === 60, null, { timeout: 15000 });
  check('Monokrom illüstrasyon şablonu açılıyor', true);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 8) v0.3.2 — Doğal Piksel motoru
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  const statsTxt = async () => (await page.locator('.stats').allInnerTexts()).join(' | ');
  const t0 = Date.now();
  await workshop(page, 'content-src/test-images/astronaut.png', { aspect: '3:4' });
  // Önizleme dönüşümü sürerken ana iş parçacığı izlenir (sihirbaz sayfası açıldıktan sonra)
  await page.evaluate(() => { window.__gap = 0; let last = performance.now(); const tick = (t) => { window.__gap = Math.max(window.__gap, t - last); last = t; if (!window.__stopGap) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  check('v0.3.2 Atölye: üç motor (Gelişmiş ayarlarda); varsayılan Doğal Piksel', await page.locator('.segmented button.on:has-text("Doğal Piksel — önerilen")').count() === 1
    && await page.locator('.segmented button:has-text("Klasik")').count() === 1 && await page.locator('.segmented button:has-text("Sanatsal — deneysel")').count() === 1);
  await wsDone(page, 'both');
  const ms = Date.now() - t0;
  const gap = Math.round(await page.evaluate(() => { window.__stopGap = true; return window.__gap; }));
  const st = await statsTxt();
  const nCol = +(st.match(/(\d+) renk/) || [0, 99])[1];
  check('Doğal Piksel: 90×120 = 10.800 hücre, en fazla 32 renk', st.includes('90×120') && st.includes('10.800') && nCol <= 32 && nCol >= 20, `${nCol} renk · ${ms} ms (sihirbaz + renkli + monokrom, emülasyon) · en uzun kare aralığı ${gap} ms`);
  // ImageMagick referansıyla aynı sonuç (tarayıcıda, kullanıcı akışı içinde)
  const saved0 = async () => page.evaluate(async () => { const r = indexedDB.open('renkli-anlar'); const db = await new Promise((ok) => (r.onsuccess = () => ok(r.result))); return new Promise((ok) => { const q = db.transaction('custom').objectStore('custom').getAll(); q.onsuccess = () => ok(q.result); }); });
  await page.click('text=Bu cihaza kaydet');
  await page.waitForSelector('text=Bu cihaza kaydedildi');
  const all = await saved0();
  const c = all.find((t) => t.kind === 'color' && t.source === 'natural'), m = all.find((t) => t.kind === 'monochrome' && t.source === 'natural');
  check('Kaydedilen renkli ve monokrom şablonlar Doğal Piksel kaynağını taşıyor', !!c && !!m);
  {
    const { PNG } = await import('pngjs');
    const { readFileSync } = await import('node:fs');
    const ref = PNG.sync.read(readFileSync('tests/fixtures/im-astronaut-90x120-32.png'));
    // şablon hücrelerini çöz: tarayıcıdaki kod çözücüyle
    const rgb = await page.evaluate(async (id) => {
      const r = indexedDB.open('renkli-anlar'); const db = await new Promise((ok) => (r.onsuccess = () => ok(r.result)));
      const t = await new Promise((ok) => { const q = db.transaction('custom').objectStore('custom').get(id); q.onsuccess = () => ok(q.result); });
      const rle = Array.from(atob(t.cells), (ch) => ch.charCodeAt(0)); const bin = [];
      for (let i = 0; i + 1 < rle.length; i += 2) for (let k = 0; k < rle[i + 1]; k++) bin.push(rle[i]); // (renk, tekrar) çiftleri
      const hex = t.palette.map((p) => [parseInt(p.hex.slice(1, 3), 16), parseInt(p.hex.slice(3, 5), 16), parseInt(p.hex.slice(5, 7), 16)]);
      return { bin, hex, w: t.width, h: t.height };
    }, c.id);
    let same = -1;
    if (rgb.bin.length === rgb.w * rgb.h) { same = 0; for (let i = 0; i < rgb.w * rgb.h; i++) { const p = rgb.hex[rgb.bin[i]]; if (p && p[0] === ref.data[i * 4] && p[1] === ref.data[i * 4 + 1] && p[2] === ref.data[i * 4 + 2]) same++; } }
    check('Tarayıcıda üretilen şablon ImageMagick referansıyla hücre hücre aynı', same === 10800, `${same}/10800`);
  }
  // Motorlar karşılaştırması
  await page.goto(`${BASE}/#/`); await page.reload();
  await workshop(page, 'content-src/test-images/astronaut.png', { aspect: '3:4' });
  await wsDone(page, 'both');
  await page.click('button:has-text("Motorlar")');
  await page.waitForFunction(() => !document.querySelector('.progress-card') && document.querySelectorAll('.res-grid canvas').length === 3, null, { timeout: 120000 });
  const lbl = await page.locator('.res-grid').innerText();
  check('Motorlar karşılaştırması: Doğal Piksel · Klasik · Sanatsal (aynı boyut ve renk bütçesi)', lbl.includes('Doğal Piksel') && lbl.includes('Klasik') && lbl.includes('Sanatsal'));
  await page.screenshot({ path: `${SHOTS}/v032-atolye-iphone.png`, fullPage: true });
  // Hafif temizlik ayarı
  await page.click('.segmented button:has-text("Hafif")');
  await page.waitForTimeout(1200); // Doğal Piksel çok hızlı: ilerleme kartı görünmeden bitebilir
  await wsDone(page, 'both');
  check('Tekil hücre temizliği seçeneği (Kapalı / Hafif) çalışıyor', await page.locator('.segmented button.on:has-text("Hafif")').count() === 1);
  // Hazır illüstrasyon + Sanatsal → yeniden illüstrasyon yok
  await page.goto(`${BASE}/#/`); await page.reload();
  await workshop(page, 'content-src/test-images/anime-portre.png', { method: 'Sanatsal — deneysel' });
  await wsDone(page, 'both');
  check('Hazır illüstrasyon Sanatsal motorda yeniden illüstrasyona dönüştürülmüyor (uyarı + Doğal Piksel)', await page.locator('text=zaten illüstrasyon gibi görünüyor').count() === 1 && await page.locator('text=2 · Sadeleştirilmiş illüstrasyon').count() === 0);
  // Kaydedilen Doğal Piksel şablonunu boya
  await page.goto(`${BASE}/#/boya/${c.id}`);
  // Atölye'de "Bölüm Bölüm" kaydedildi: giriş animasyonu bitip oyun başlayınca boyanır
  await playReady(page, 20000);
  await page.waitForTimeout(300);
  const target = await S(page, () => {
    const s = window.__paintSession, b = s.board;
    let best = -1;
    for (let i = 0; i < b.cells.length && best < 0; i++) { const x = i % b.w, y = Math.floor(i / b.w); if (b.isPaintable(i) && x > 5 && y > 5 && x < b.w - 5 && y < b.h - 5 && b.cells[i - 1] === b.cells[i] && b.cells[i + 1] === b.cells[i]) best = i; }
    s.select(b.cells[best]);
    const vp = s.renderer.vp; const t = vp.centerOn(best % b.w, Math.floor(best / b.w), 40); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved();
    return best;
  });
  await tap(cdp, await cellPoint(page, target));
  await page.waitForTimeout(150);
  check('Doğal Piksel şablonu telefonda dokunarak boyanıyor (emülasyon)', (await state(page)).painted >= 1);
  await page.goto(`${BASE}/#/boya/${m.id}`);
  await page.waitForFunction(() => window.__paintSession && window.__paintSession.board.w === 90, null, { timeout: 15000 });
  check('Doğal Piksel monokrom şablonu açılıyor (Ton 8)', true);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 9) v0.4.0 — Büyük Boyama Koleksiyonu: filtreler, gizem, tembel yükleme, kayıt, çevrimdışı
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  const lazyReq = [];
  page.on('request', (r) => { if (r.url().includes('/koleksiyon/')) lazyReq.push(r.url()); });
  await page.goto(`${BASE}/#/dunya/color`);
  await page.waitForSelector('.tcard');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/v040-renkli-dunya.png` });
  check('v0.4.0 Dünya ekranı hücre verisi indirmeden açılıyor (önizlemeler hafif)', lazyReq.length === 0, `${lazyReq.length} istek`);
  await page.click('button[aria-label^="Filtreler"]');
  const statusChips = (await page.locator('.sheet [aria-label="Durum"] .chip').allTextContents()).join('|');
  const sortChips = (await page.locator('.sheet [aria-label="Sırala"] .chip').allTextContents()).join('|');
  await page.keyboard.press('Escape');
  check('v0.8.1 Durum filtreleri ve sıralama alt panelde (Tümü / Devam eden / Favoriler / Başlanmamış / Biten)',
    statusChips === 'Tümü|Devam eden|Favoriler|Başlanmamış|Biten' && sortChips === 'Önerilen|Kolaydan zora|Zordan kolaya|Ada göre|Son boyanan', `${statusChips} · ${sortChips}`);
  const titles = await page.locator('.tcard b').allTextContents();
  check('v0.8.0 Başlanmamış normal eserler gerçek adıyla, sürprizler gizemli adıyla', titles.every((x) => !SURPRISE_TITLES.has(x)) && titles.includes('Palmiyeler Arasında'));

  await chip(page, 'Kategori', 'Romantik Anlar');
  check('v0.4.0 Kategori filtresi (dünyada tek satır çip; Romantik Anlar: 10 renkli)', (await page.locator('.tcard').count()) === 10);
  await sheetFilter(page, 'Zorluk', 'Zor');
  const romZor = CATALOG.filter((t) => t.kind === 'color' && t.category === 'romantik' && t.difficulty === 'zor').length;
  check('v0.4.0 Kategori + zorluk filtresi birlikte', (await page.locator('.tcard').count()) === romZor, `${romZor} eser`);
  await chip(page, 'Kategori', 'Tümü');
  await sheetFilter(page, 'Zorluk', 'Ekstrem');
  check('v0.4.0 Zorluk filtresi (Ekstrem: 2 renkli)', (await page.locator('.tcard').count()) === 2);
  await sheetFilter(page, 'Zorluk', 'Tümü');

  // Rastgele eser
  await page.click('button[aria-label="Rastgele eser"]');
  await page.waitForTimeout(300);
  check('v0.4.0 Rastgele eser açılıyor', /#\/boya\//.test(page.url()), page.url().split('#')[1]);

  // Koleksiyon eseri gerektiğinde yüklenir ve boyanır
  await page.goto(`${BASE}/#/boya/k-c-2936496`);
  await page.waitForFunction(() => window.__paintSession && window.__paintSession.board.w === 60, null, { timeout: 15000 });
  check('v0.4.0 Koleksiyon eseri ilk açılışta yükleniyor (60×60)', lazyReq.some((u) => u.includes('k-c-2936496.json')));
  await page.waitForTimeout(300);
  const target = await S(page, () => {
    const s = window.__paintSession, b = s.board;
    let best = -1;
    for (let i = 0; i < b.cells.length && best < 0; i++) { const x = i % b.w, y = Math.floor(i / b.w); if (b.isPaintable(i) && x > 3 && y > 3 && x < b.w - 3 && y < b.h - 3 && b.cells[i - 1] === b.cells[i] && b.cells[i + 1] === b.cells[i]) best = i; }
    s.select(b.cells[best]);
    const vp = s.renderer.vp; const t = vp.centerOn(best % b.w, Math.floor(best / b.w), 40); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved();
    return best;
  });
  await tap(cdp, await cellPoint(page, target));
  await page.waitForTimeout(200);
  check('v0.4.0 Koleksiyon eseri dokunarak boyanıyor (emülasyon)', (await state(page)).painted === 1);
  await page.waitForTimeout(1200); // kayıt 0,7 sn sonra yazılır; yüklü makinede sayfa kapanışındaki kayda güvenme
  await page.reload();
  await page.waitForFunction(() => window.__paintSession && window.__paintSession.board.w === 60, null, { timeout: 15000 });
  check('v0.4.0 Koleksiyon eserinde ilerleme kaydediliyor', (await state(page)).painted === 1);
  // Aynı koleksiyon eserini yeniden yüklemeden ikinci kez aç (v0.4.0–v0.5.0 hatası: hücresiz üst bilgi)
  await page.goto(`${BASE}/#/dunya/color`);
  await page.waitForSelector('.tcard');
  await page.goto(`${BASE}/#/boya/k-c-2936496`);
  const reopen = await page.waitForFunction(() => window.__paintSession && window.__paintSession.board.w === 60, null, { timeout: 8000 }).then(() => true, () => false);
  check('v0.4.0 Koleksiyon eseri sayfa yenilenmeden ikinci kez açılıyor', reopen && (await state(page)).painted === 1);

  await page.goto(`${BASE}/#/dunya/color`);
  await page.waitForSelector('.tcard');
  await sheetFilter(page, 'Durum', 'Devam eden');
  check('v0.4.0 "Devam eden" filtresi: başlanan eser (normal eser: gerçek adıyla, ilerleme çizgisiyle)', (await page.locator('.tcard').count()) === 1 && (await page.locator('.tcard b').first().textContent()) === 'Palmiyeler Arasında' && (await page.locator('.tcard .bar').count()) === 1);
  await sheetFilter(page, 'Durum', 'Başlanmamış');
  check('v0.4.0 "Başlanmamış" filtresi', (await page.locator('.tcard').count()) === 49);

  // Küçük bir siyah-beyaz koleksiyon eserini bitir: gerçek ad yalnız tamamlanınca açılır; favoriye ekle
  await page.goto(`${BASE}/#/boya/k-m-2497739`);
  await page.waitForFunction(() => window.__paintSession && window.__paintSession.board.w === 40, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  await S(page, () => {
    const s = window.__paintSession, b = s.board;
    const idx = []; for (let i = 0; i < b.cells.length; i++) if (b.isPaintable(i)) idx.push(i);
    window.__last = idx.pop();
    b.beginStroke(); for (const i of idx) b.tryPaint(i, b.cells[i]); b.endStroke();
    s.select(b.cells[window.__last]);
    const vp = s.renderer.vp, i = window.__last; const t = vp.centerOn(i % b.w, Math.floor(i / b.w), 30); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.invalidate();
  });
  await page.waitForTimeout(150);
  await tap(cdp, await cellPoint(page, await S(page, () => window.__last)));
  await page.waitForSelector('.modal', { timeout: 5000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/v040-tamamlandi.png` });
  check('v0.4.0 Tamamlanınca gerçek ad açılıyor ("Ay Altında Kara Kedi")', await page.locator('.modal h2', { hasText: 'Ay Altında Kara Kedi' }).count() === 1);
  await page.click('.modal button:has-text("Favori")');
  await page.waitForTimeout(400);
  await page.goto(`${BASE}/#/dunya/monochrome`);
  await page.waitForSelector('.tcard');
  await sheetFilter(page, 'Durum', 'Biten');
  check('v0.4.0 "Biten" filtresi: gerçek adıyla görünüyor', (await page.locator('.tcard').count()) === 1 && (await page.locator('.tcard b').first().textContent()) === 'Ay Altında Kara Kedi');
  await sheetFilter(page, 'Durum', 'Favoriler');
  check('v0.4.0 Favoriler filtresi', (await page.locator('.tcard').count()) === 1);
  await sheetFilter(page, 'Durum', 'Tümü');

  // Çevrimdışı: hiç açılmamış eserler önbellekten açılıyor
  await page.evaluate(() => navigator.serviceWorker.ready);
  const precached = await page.evaluate(async () => {
    const keys = await caches.keys();
    let n = 0;
    for (const k of keys) n += (await (await caches.open(k)).keys()).filter((r) => r.url.includes('/koleksiyon/')).length;
    return n;
  });
  check('v0.4.0 89 koleksiyon dosyası çevrimdışı önbellekte', precached === 89, String(precached));
  await ctx.setOffline(true);
  await page.goto(`${BASE}/#/boya/k-m-4030920`);
  await page.reload();
  const offMono = await page.waitForFunction(() => window.__paintSession && window.__paintSession.board.w === 45, null, { timeout: 10000 }).then(() => true, () => false);
  check('v0.4.0 İnternetsiz: daha önce açılmamış siyah-beyaz eser açılıyor', offMono);
  await page.goto(`${BASE}/#/boya/k-c-5251583`);
  const offBig = await page.waitForFunction(() => document.body.innerText.includes('Bölüm Bölüm Boya') || (window.__paintSession && window.__paintSession.board.w > 100), null, { timeout: 15000 }).then(() => true, () => false);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/v040-ekstrem-bolum-secimi.png` });
  check('v0.4.0 İnternetsiz: Ekstrem eser (400×400) açılıyor, bölüm seçimi sunuluyor', offBig);
  await ctx.setOffline(false);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 10) v0.5.0 — Sıfırlama: eseri sıfırla (renkli, monokrom, bölümlü, tamamlanmış), uygulamayı sıfırla
// ---------------------------------------------------------------------------
/** Sayfadan bağımsız IndexedDB okuması (uygulamanın kendi bağlantısından ayrı). */
const idb = (page) => page.evaluate(async () => {
  const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
  const q = (store, fn) => new Promise((ok) => { const x = d.transaction(store).objectStore(store)[fn](); x.onsuccess = () => ok(x.result); });
  // "__resetGen": sıfırlama kuşağı (kullanıcı verisi değil). v0.6.0: açılışta yeniden oluşan BOŞ defter
  // ve o günün yeni "günün boyaması" seçimi eski veri değildir; doluysa sayılır.
  const kvKeys = await q('kv', 'getAllKeys'); // v0.6.1: sıfırlama sonrası yeni günün takvim ataması da eski veri değildir
  const jr = await new Promise((ok) => { const x = d.transaction('kv').objectStore('kv').get('journey'); x.onsuccess = () => ok(x.result); });
  const jEmpty = !jr || (!Object.keys(jr.tp).length && !Object.keys(jr.days).length && !Object.keys(jr.badges).length && !jr.goals.on);
  const r = { progress: await q('progress', 'getAll'), kv: kvKeys.filter((k) => k !== '__resetGen' && k !== 'daily' && k !== 'calendar' && !(k === 'journey' && jEmpty)), custom: (await q('custom', 'getAll')).length };
  const fav = await new Promise((ok) => { const x = d.transaction('kv').objectStore('kv').get('favorites'); x.onsuccess = () => ok(x.result ?? []); });
  d.close();
  return { ...r, fav };
});
const progOf = async (page, id) => (await idb(page)).progress.find((p) => p.templateId === id);
/** Seçili renkteki, ekranda görünen ve yanları aynı renk olan bir hücreyi gerçek dokunuşla boya. */
async function tapPaint(page, cdp, k = 0) {
  const i = await S(page, (k) => {
    const s = window.__paintSession, b = s.board;
    const ok = []; for (let i = 0; i < b.cells.length; i++) { const x = i % b.w; if (b.isPaintable(i) && x > 1 && x < b.w - 2 && b.cells[i - 1] === b.cells[i] && b.cells[i + 1] === b.cells[i]) ok.push(i); }
    const i = ok[(k * 37) % ok.length];
    s.select(b.cells[i]);
    const vp = s.renderer.vp; const t = vp.centerOn(i % b.w, Math.floor(i / b.w), 36); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved();
    return i;
  }, k);
  await page.waitForTimeout(60);
  await tap(cdp, await cellPoint(page, i));
  await page.waitForTimeout(60);
}
async function openWork(page, id, w) {
  await page.goto(`${BASE}/#/boya/${id}`);
  await page.waitForFunction((w) => window.__paintSession && window.__paintSession.board.w === w, w, { timeout: 15000 });
  await page.waitForTimeout(250);
}
async function resetWorkUI(page, { cancelFirst = false } = {}) {
  await page.click('button[aria-label="Diğer seçenekler"]');
  await page.click('.sheet .menu-list button:has-text("Eseri sıfırla")');
  await page.waitForSelector('.modal h2:has-text("Eseri sıfırla")');
  const text = await page.locator('.modal').innerText();
  if (cancelFirst) {
    await page.click('.modal button:has-text("Vazgeç")');
    await page.waitForTimeout(200);
    return text;
  }
  await page.click('.modal button:has-text("Sıfırla")');
  await page.waitForSelector('.modal h2:has-text("Eseri sıfırla")', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(400);
  return text;
}

{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  await page.goto(BASE);
  await page.waitForSelector('.worlds');

  // A) Renkli eser: vazgeç → veri yerinde; sıfırla → 0, kayıt silindi, yeniden açılışta da 0
  await openWork(page, 'c-balonlar', 33);
  for (let k = 0; k < 3; k++) await tapPaint(page, cdp, k);
  await page.waitForTimeout(1000);
  check('v0.5.0 Hazırlık: renkli eserde 3 hücre kaydedildi', (await progOf(page, 'c-balonlar'))?.paintedCount === 3);
  const txt = await resetWorkUI(page, { cancelFirst: true });
  await page.screenshot({ path: `${SHOTS}/v050-eseri-sifirla.png` });
  check('v0.5.0 Eseri sıfırla onayı silinecek ve korunacakları belirtiyor', /boyanan 3 hücre/.test(txt) && /Korunacak/.test(txt) && /geri alınamaz/.test(txt), txt.replace(/\n/g, ' ').slice(0, 160));
  check('v0.5.0 Vazgeç: hiçbir şey silinmedi', (await progOf(page, 'c-balonlar'))?.paintedCount === 3 && (await state(page)).painted === 3);
  await resetWorkUI(page);
  check('v0.5.0 Renkli eser sıfırlandı (ekranda 0 hücre)', (await state(page)).painted === 0 && (await state(page)).total > 0);
  check('v0.5.0 Renkli eserin kaydı silindi', !(await progOf(page, 'c-balonlar')));
  await page.reload();
  await page.waitForFunction(() => window.__paintSession);
  await page.waitForTimeout(800);
  check('v0.5.0 Yeniden açılınca eski ilerleme geri gelmiyor', (await state(page)).painted === 0 && !(await progOf(page, 'c-balonlar')));

  // B) Yarış: boyadıktan hemen sonra (kayıt zamanlayıcısı dolmadan) sıfırla
  await tapPaint(page, cdp, 5); await tapPaint(page, cdp, 6);
  await resetWorkUI(page);
  await page.waitForTimeout(1500);
  check('v0.5.0 Boyadıktan hemen sonra sıfırlama: gecikmiş kayıt ilerlemeyi geri getirmiyor', !(await progOf(page, 'c-balonlar')) && (await state(page)).painted === 0);
  await tapPaint(page, cdp, 7);
  await page.waitForTimeout(1000);
  check('v0.5.0 Sıfırlamadan sonra yeni boyama normal kaydediliyor', (await progOf(page, 'c-balonlar'))?.paintedCount === 1);

  // C) Monokrom koleksiyon eseri
  await openWork(page, 'k-m-4030920', 45);
  await tapPaint(page, cdp, 1); await tapPaint(page, cdp, 2);
  await page.waitForTimeout(1000);
  const m0 = (await progOf(page, 'k-m-4030920'))?.paintedCount;
  await resetWorkUI(page);
  check('v0.5.0 Siyah-beyaz eser sıfırlandı', m0 === 2 && (await state(page)).painted === 0 && !(await progOf(page, 'k-m-4030920')), `önce ${m0}`);

  // D) Dört bölümlü eser: 1. bölümü bitir → sıfırla → bölüm seçimi yeniden sorulur
  await page.goto(`${BASE}/#/boya/k-c-4300726`);
  await page.click('text=Bölüm Bölüm Boya');
  await playReady(page, 20000);
  await page.waitForTimeout(300);
  await S(page, () => {
    const s = window.__paintSession, b = s.board;
    const idx = []; for (let i = 0; i < b.cells.length; i++) if (b.isPaintable(i)) idx.push(i);
    window.__last = idx.pop();
    b.beginStroke(); for (const i of idx) b.tryPaint(i, b.cells[i]); b.endStroke();
    s.select(b.cells[window.__last]);
    const vp = s.renderer.vp, i = window.__last; const t = vp.centerOn(i % b.w, Math.floor(i / b.w), 30); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved();
  });
  await page.waitForTimeout(150);
  await tap(cdp, await cellPoint(page, await S(page, () => window.__last)));
  await page.waitForFunction(() => window.__paintSession.board.activeSection === 1 && window.__paintSession.currentPhase === 'play', null, { timeout: 20000 }).catch(() => {});
  await playReady(page, 20000).catch(() => {});
  await page.waitForTimeout(1200);
  const sp = await progOf(page, 'k-c-4300726');
  check('v0.5.0 Hazırlık: bölümlü eserde 1. bölüm bitti ve kaydedildi', sp?.sections?.active === 1, JSON.stringify(sp?.sections));
  const stxt = await resetWorkUI(page);
  await page.waitForTimeout(300);
  check('v0.5.0 Bölümlü eser sıfırlandı: bölüm ilerlemesi silindi, oyun biçimi yeniden soruluyor',
    /bölüm ilerlemesi/.test(stxt) && !(await progOf(page, 'k-c-4300726')) && (await page.locator('text=Nasıl boyamak istersin?').count()) === 1);
  await page.reload();
  await page.waitForTimeout(1200);
  check('v0.5.0 Bölümlü eser yeniden açılınca sıfırdan (bölüm seçimi, kayıt yok)', (await page.locator('text=Nasıl boyamak istersin?').count()) === 1 && !(await progOf(page, 'k-c-4300726')));

  // E) Tamamlanmış eser: galeriden kalkar, favori korunur, gizemli adına döner
  await openWork(page, 'k-m-2497739', 40);
  await S(page, () => {
    const s = window.__paintSession, b = s.board;
    const idx = []; for (let i = 0; i < b.cells.length; i++) if (b.isPaintable(i)) idx.push(i);
    window.__last = idx.pop();
    b.beginStroke(); for (const i of idx) b.tryPaint(i, b.cells[i]); b.endStroke();
    s.select(b.cells[window.__last]);
    const vp = s.renderer.vp, i = window.__last; const t = vp.centerOn(i % b.w, Math.floor(i / b.w), 30); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved();
  });
  await page.waitForTimeout(150);
  await tap(cdp, await cellPoint(page, await S(page, () => window.__last)));
  await page.waitForSelector('.modal', { timeout: 5000 });
  await page.click('.modal button:has-text("Favori")');
  await page.click('text=Seyret');
  await page.waitForTimeout(900);
  check('v0.5.0 Hazırlık: eser tamamlandı', !!(await progOf(page, 'k-m-2497739'))?.completedAt);
  const ctxt = await resetWorkUI(page);
  check('v0.5.0 Tamamlanmış eser sıfırlandı (onay albümden kalkacağını söylüyor)', /albümden kalkar/.test(ctxt) && !(await progOf(page, 'k-m-2497739')) && (await state(page)).painted === 0 && !(await state(page)).complete);
  check('v0.5.0 Eser sıfırlanınca favori korunuyor', (await idb(page)).fav.includes('k-m-2497739'));
  await page.goto(`${BASE}/#/dunya/monochrome`);
  await page.waitForSelector('.tcard');
  await sheetFilter(page, 'Durum', 'Biten');
  const doneAfter = await page.locator('.tcard').count();
  await sheetFilter(page, 'Durum', 'Favoriler');
  const favTitle = await page.locator('.tcard b').first().textContent(), rec = await progOf(page, 'k-m-2497739');
  const favDone = await page.locator('.tcard .badge').count();
  // Ekrandan çıkınca yeni (boş) oturum 0 hücrelik kayıt bırakabilir. v0.8.0: normal eser başlanmamış hâline (çizgi önizleme, gerçek ad) döner
  check('v0.5.0 Sıfırlanan eser "Biten"den çıktı, başlanmamış hâline döndü, hücresi boyalı değil', doneAfter === 0 && favTitle === 'Ay Altında Kara Kedi' && favDone === 0 && (!rec || (rec.paintedCount === 0 && !rec.completedAt)), `biten=${doneAfter} ad=${favTitle} kayıt=${rec?.paintedCount}`);
  await page.goto(`${BASE}/#/galeri`);
  await page.waitForTimeout(600);
  check('v0.5.0 Galeride sıfırlanan eser yok', (await page.locator('.tcard b', { hasText: 'Ay Altında Kara Kedi' }).count()) === 0);
  await ctx.close();
}

// F) Uygulamayı sıfırla: iki aşamalı onay, açıkça listelenen veriler, ikinci sekme, çevrimdışı
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  await page.goto(BASE);
  await page.waitForSelector('.worlds');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Kişisel veri hazırla: iki eserde ilerleme, koyu tema, favori, kişiselleştirme, bir Bize Özel eser
  await openWork(page, 'c-balonlar', 33);
  await tapPaint(page, cdp, 0); await tapPaint(page, cdp, 1);
  await page.waitForTimeout(1000);
  await page.goto(`${BASE}/#/ayarlar`);
  await page.click('.segmented button:has-text("Koyu")');
  await page.fill('input[placeholder="ör. Sevgilim"]', 'Test Adı');
  const ozel = { ...LEGACY[0], id: 'ozel-e2e', title: 'Bize Özel E2E', collection: 'bize-ozel', hidden: true, custom: true };
  await page.evaluate(async (t) => {
    const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
    await new Promise((ok) => { const tx = d.transaction(['custom', 'kv'], 'readwrite'); tx.objectStore('custom').put(t); tx.objectStore('kv').put(['c-gunbatimi-daglar'], 'favorites'); tx.oncomplete = ok; });
    d.close();
  }, ozel);
  await page.reload();
  // İkinci sekme: açık bir boyama oturumu (kaydedilmemiş son dokunuşla), haber kanalı açık
  const page2 = await ctx.newPage();
  const cdp2 = await ctx.newCDPSession(page2);
  await openWork(page2, 'c-deniz-feneri', 36);
  await tapPaint(page2, cdp2, 0);
  await page2.waitForTimeout(1000);
  await tapPaint(page2, cdp2, 1); // bu kayıt zamanlayıcıda bekliyor
  // Üçüncü sekme: haber kanalı (BroadcastChannel) HİÇ YOK — sıfırlamadan haberi olmayacak
  const page3 = await ctx.newPage();
  await page3.addInitScript(() => { delete window.BroadcastChannel; });
  const cdp3 = await ctx.newCDPSession(page3);
  await openWork(page3, 'c-gunbatimi-daglar', 48);
  await page3.evaluate(() => { window.__eskiSekme = true; });
  const before = await idb(page);
  check('v0.5.0 Hazırlık: kişisel veriler mevcut', before.progress.length >= 2 && before.custom === 1 && before.kv.includes('settings') && before.kv.includes('personal') && before.fav.length === 1,
    `${before.progress.length} ilerleme, ${before.custom} özel, kv=${before.kv}`);

  await page.goto(`${BASE}/#/ayarlar`);
  await page.waitForSelector('text=Uygulamayı sıfırla');
  const lastGroup = await page.evaluate(() => [...document.querySelectorAll('.group-title')].pop()?.textContent);
  check('v0.5.0 "Uygulamayı sıfırla" Ayarlar\'ın en altında (ayrı "Verileri sıfırla" bölümü)', lastGroup === 'Verileri sıfırla');
  await page.click('.btn.danger:has-text("Sıfırla")');
  await page.waitForSelector('.modal h2:has-text("Uygulamayı sıfırla")');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/v050-uygulamayi-sifirla-1.png` });
  const t1 = await page.locator('.modal').innerText();
  check('v0.5.0 1. onay: silinecekler sayılarıyla, korunanlar ayrıca listeleniyor',
    /[23]\s*eserdeki ilerleme/.test(t1) && /1\s*Bize Özel/.test(t1) && /1\s*favori/.test(t1) && /Ayarlar/.test(t1) && /kişiselleştirme/.test(t1) && /Yerleşik 100 eser/.test(t1), t1.replace(/\n/g, ' ').slice(0, 220));
  await page.click('.modal button:has-text("Vazgeç")');
  check('v0.5.0 1. onayda Vazgeç: veri silinmedi', (await idb(page)).progress.length === before.progress.length);
  await page.click('.btn.danger:has-text("Sıfırla")');
  await page.click('.modal button:has-text("Devam et")');
  await page.waitForSelector('.modal h2:has-text("Son onay")');
  const delBtn = page.locator('.modal button:has-text("Her şeyi sil")');
  const disabled0 = await delBtn.isDisabled();
  await page.fill('.reset-confirm', 'SİL');
  const disabled1 = await delBtn.isDisabled();
  await page.screenshot({ path: `${SHOTS}/v050-uygulamayi-sifirla-2.png` });
  check('v0.5.0 2. onay: doğru sözcük yazılmadan silme düğmesi kapalı', disabled0 && disabled1 && (await idb(page)).progress.length === before.progress.length);
  await page.fill('.reset-confirm', 'sıfırla'); // küçük harf de kabul (Türkçe büyük harf: SIFIRLA)
  check('v0.5.0 2. onay: "sıfırla" yazınca düğme açılıyor', !(await delBtn.isDisabled()));
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), delBtn.click()]);
  await page.waitForSelector('.worlds', { timeout: 15000 });
  await page.waitForTimeout(2500); // ikinci sekmenin olası gecikmiş kaydı için bekle
  const after = await idb(page);
  check('v0.5.0 Tam sıfırlama: ilerleme, ayar, favori, kişiselleştirme ve Bize Özel eserler silindi', after.progress.length === 0 && after.custom === 0 && after.kv.length === 0, `kv=${after.kv} ilerleme=${after.progress.length}`);
  check('v0.5.0 Tam sıfırlama sonrası ana sayfa, varsayılan tema ve ad', page.url().endsWith('#/') && (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light' && (await page.locator('text=Test Adı').count()) === 0);
  check('v0.5.0 Diğer sekmedeki açık oturum ilerlemeyi geri getirmedi', !(await progOf(page2, 'c-deniz-feneri')) && (await idb(page2)).progress.length === 0);
  // Haber almayan eski sekme sıfırlamadan SONRA boyamaya devam eder ve kaydetmeye çalışır
  const stillOld = await page3.evaluate(() => window.__eskiSekme === true && !!window.__paintSession);
  await tapPaint(page3, cdp3, 0); await tapPaint(page3, cdp3, 1);
  await page3.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // anında kayıt denemesi
  await page3.waitForTimeout(2500);
  const after3 = await idb(page);
  const reloaded3 = await page3.evaluate(() => window.__eskiSekme !== true).catch(() => true);
  check('v0.5.0 Haberi hiç almayan sekmenin sıfırlamadan sonraki kaydı reddedildi', stillOld && after3.progress.length === 0 && after3.kv.length === 0, `ilerleme=${after3.progress.length} kv=${after3.kv}`);
  check('v0.5.0 Eski sekme farkı ilk kayıt denemesinde anlayıp kaydetmeden yeniden başladı', reloaded3);
  await page3.waitForTimeout(800);
  await page3.close();
  await page.goto(`${BASE}/#/dunya/color`);
  await page.waitForSelector('.tcard');
  const allCards = await page.locator('.tcard').count();
  await sheetFilter(page, 'Durum', 'Başlanmamış');
  check('v0.5.0 Yerleşik eserler duruyor, hepsi başlanmamış (renkli 50)', allCards === 50 && (await page.locator('.tcard').count()) === 50);
  await page.goto(`${BASE}/#/dunya/monochrome`);
  await page.waitForSelector('.tcard');
  check('v0.5.0 Siyah-beyaz 50 eser duruyor; Bize Özel eser silindi', (await page.locator('.tcard').count()) === 50);
  const cache = await page.evaluate(async () => {
    let n = 0, all = 0;
    for (const k of await caches.keys()) { const ks = await (await caches.open(k)).keys(); all += ks.length; n += ks.filter((r) => r.url.includes('/koleksiyon/')).length; }
    return { n, all, sw: !!navigator.serviceWorker.controller };
  });
  check('v0.5.0 Çevrimdışı önbellek ve service worker korunuyor', cache.n === 89 && cache.all >= 100 && cache.sw, JSON.stringify(cache));
  await page2.close();
  await ctx.setOffline(true);
  await page.goto(`${BASE}/#/boya/k-c-2936496`);
  await page.reload();
  const offOk = await page.waitForFunction(() => window.__paintSession && window.__paintSession.board.w === 60, null, { timeout: 10000 }).then(() => true, () => false);
  if (offOk) { await tapPaint(page, cdp, 0); await page.waitForTimeout(1000); }
  check('v0.5.0 Sıfırlamadan sonra internetsiz açılıp boyanıyor ve kaydediliyor', offOk && (await progOf(page, 'k-c-2936496'))?.paintedCount === 1);
  await ctx.setOffline(false);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 11) v0.6.0 — Yolculuğum: günün boyaması, seri, rozetler, hedefler, şişmeyen sayaçlar, tarih değişimi
// ---------------------------------------------------------------------------
const journeyOf = (page) => page.evaluate(async () => {
  const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
  const get = (k) => new Promise((ok) => { const x = d.transaction('kv').objectStore('kv').get(k); x.onsuccess = () => ok(x.result); });
  // v0.6.1: günün boyaması Anı Takvimi atamasından (en son atanan gün)
  const cal = await get('calendar');
  const last = cal ? Object.keys(cal.assign).sort().at(-1) : undefined;
  const r = { j: await get('journey'), daily: last ? { day: last, id: cal.assign[last] } : undefined, cal };
  d.close();
  return r;
});
const sumHw = (j) => Object.values(j?.tp ?? {}).reduce((a, t) => a + t.hw, 0);
/** Kutlama bildirimlerini sayfa ömrü boyunca kaydet (yeniden yüklemede sıfırlanır). */
const logCheers = (p) => p.addInitScript(() => {
  window.__cheers = [];
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('cheer')) window.__cheers.push(n.textContent); })
    .observe(document, { childList: true, subtree: true });
});
async function openAny(page, id) {
  await page.goto(`${BASE}/#/boya/${id}`);
  await page.waitForFunction(() => window.__paintSession || document.body.innerText.includes('Tüm Resmi Boya'), null, { timeout: 15000 });
  if (await page.locator('text=Tüm Resmi Boya').count()) await page.click('text=Tüm Resmi Boya');
  await page.waitForFunction((id) => window.__paintSession && window.__paintSession.board && location.hash.includes(id), id, { timeout: 15000 });
  await page.waitForTimeout(300);
}
async function finishWork(page, cdp) {
  await S(page, () => {
    const s = window.__paintSession, b = s.board;
    const idx = []; for (let i = 0; i < b.cells.length; i++) if (b.isPaintable(i)) idx.push(i);
    window.__last = idx.pop();
    b.beginStroke(); for (const i of idx) b.tryPaint(i, b.cells[i]); b.endStroke();
    s.select(b.cells[window.__last]);
    const vp = s.renderer.vp, i = window.__last; const t = vp.centerOn(i % b.w, Math.floor(i / b.w), 30); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); s.renderer.viewMoved();
  });
  await page.waitForTimeout(150);
  await tap(cdp, await cellPoint(page, await S(page, () => window.__last)));
  await page.waitForSelector('.modal', { timeout: 5000 });
}
// v0.8.2 G3: seri öne çıkan kutuda (.wh-streak), toplamlar ikincil satırda (.journey-totals)
const statOf = (page, label) => page.evaluate((label) => { const s = label === 'güncel seri' ? document.querySelector('.wh-streak') : [...document.querySelectorAll('.stat, .journey-totals > div')].find((x) => x.textContent.includes(label)); return s ? Number(s.querySelector('b').textContent.replace(/\D/g, '')) : NaN; }, label);
/** v0.8.0 Yolculuğum bölümleri: Genel / Rozetler / İlerleme */
const jTab = async (page, name) => { await page.click(`[aria-label="Yolculuğum bölümleri"] button:has-text("${name}")`); await page.waitForTimeout(150); };
const dayParity = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000) % 2; };
const ALL_META = [...LEGACY, ...CATALOG, ...TAKVIM.templates];

{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  await logCheers(page);
  await page.clock.setFixedTime(new Date('2026-12-08T23:56:00'));
  await page.goto(BASE);
  await page.waitForSelector('.worlds');
  const dailyCard = page.locator('.daily-card');
  await dailyCard.waitFor();
  await page.screenshot({ path: `${SHOTS}/v060-ana-ekran-gunun-boyamasi.png` });
  const d1 = (await journeyOf(page)).daily;
  const t1 = ALL_META.find((t) => t.id === d1?.id);
  const title1 = await dailyCard.locator('b').textContent();
  check('v0.6.0 Günün boyaması seçildi ve kaydedildi (yerel gün)', d1?.day === '2026-12-08' && !!t1, JSON.stringify(d1));
  check('v0.6.1 Günün boyaması Anı Takvimi\'nden: Aralık mini eseri, gizemsiz (gerçek ad, soru işareti yok)', d1?.id === 't-2026-12-08' && title1 === t1?.title && (await dailyCard.locator('.q').count()) === 0, title1);
  check('v0.6.0 Günün boyaması uzun değil ve gün türü sırasında', !!t1 && t1.difficulty === 'cok-kolay' && (t1.kind === 'color') === (dayParity('2026-12-08') === 0), `${t1?.difficulty} ${t1?.kind}`);
  await page.reload();
  await dailyCard.waitFor();
  check('v0.6.0 Yeniden açınca günün boyaması değişmiyor', (await journeyOf(page)).daily?.id === d1.id && (await dailyCard.locator('b').textContent()) === title1);
  check('v0.6.0/v0.8.0 Ana ekranda yalnız küçük bir ilerleme alanı (Yolculuğum bağlantısı); alt gezinmede 4 sekme', (await page.locator('button[aria-label="Yolculuğum"]').count()) === 1 && (await page.locator('.tabbar button').count()) === 4);

  // Uygulamayı açmak, eser açıp yakınlaştırmak boyama günü sayılmaz
  await openAny(page, 'c-balonlar');
  await S(page, () => { window.__paintSession.zoom(1.5); window.__paintSession.zoom(1 / 1.5); });
  await page.waitForTimeout(1200);
  await page.goto(`${BASE}/#/`);
  await page.waitForTimeout(500);
  const j0 = (await journeyOf(page)).j;
  check('v0.6.0 Sadece açmak / bakmak boyama günü sayılmıyor', !j0 || Object.keys(j0.days).length === 0, JSON.stringify(j0?.days));

  // Günün boyamasında yarım iş + geri alma ve yeniden boyama şişirmiyor
  await openAny(page, d1.id);
  for (let k = 0; k < 3; k++) await tapPaint(page, cdp, k);
  await page.waitForTimeout(1000);
  await page.click('button[aria-label="Geri al"]');
  await page.waitForTimeout(300);
  await tapPaint(page, cdp, 2);
  await page.waitForTimeout(1000);
  const ja = (await journeyOf(page)).j;
  check('v0.6.0 Geri alıp yeniden boyamak hücre sayısını artırmıyor', ja?.tp[d1.id]?.hw === 3 && ja.days['2026-12-08']?.c === 3, `hw=${ja?.tp[d1.id]?.hw}`);
  check('v0.6.0 Gerçek boyama günü sayıldı; aktif süre kaydedildi', ja?.days['2026-12-08']?.on === 1 && ja.days['2026-12-08'].s > 0 && ja.days['2026-12-08'].s < 60, `${ja?.days['2026-12-08']?.s?.toFixed(1)} sn`);
  check('v0.6.0 İlk hücrede "İlk Dokunuş" rozeti kutlandı (bir kez)', (await page.evaluate(() => window.__cheers.filter((x) => x.includes('İlk Dokunuş')).length)) === 1);

  // Haftalık hedef aç: 1.000 hücre
  await page.goto(`${BASE}/#/yolculuk`);
  await page.waitForSelector('[aria-label="Yolculuğum bölümleri"]'); await jTab(page, 'Genel');
  check('v0.6.0 Yolculuğum: seri 1, hücre 3, hedefler varsayılan kapalı', (await statOf(page, 'güncel seri')) === 1 && (await statOf(page, 'boyanan hücre')) === 3 && (await page.locator('select[aria-label="Boyanan hücre hedefi"]').count()) === 0);
  await page.check('input[aria-label="Haftalık hedefler"]');
  await page.selectOption('select[aria-label="Boyanan hücre hedefi"]', '1000');
  await page.waitForTimeout(300);
  check('v0.6.0 Haftalık hedef isteğe bağlı ayarlanıyor', ((await journeyOf(page)).j?.goals ?? {}).cells === 1000);

  // Gece yarısı geçti: ertesi gün küçük bir eseri bitir
  await page.clock.setFixedTime(new Date('2026-12-09T00:02:00'));
  await openAny(page, 'k-m-2497739');
  await finishWork(page, cdp);
  // Bildirim kayıttan (~0,7 sn) sonra gelir: sabit süre yerine görünmesini bekle (yüklü makinede de)
  await page.waitForSelector('.cheer', { timeout: 4000 }).catch(() => {});
  const cheer = page.locator('.cheer');
  const cheerOk = (await cheer.count()) === 1 && (await cheer.evaluate((e) => getComputedStyle(e).pointerEvents)) === 'none';
  await page.screenshot({ path: `${SHOTS}/v060-rozet-kutlamasi.png` });
  check('v0.6.0 Yeni rozet bildirimi görünüyor ve dokunuşları engellemiyor', cheerOk);
  await page.click('text=Seyret');
  await page.waitForTimeout(9500); // sıradaki bildirimler (rozet → hedef) kendiliğinden kapanır
  const log = await page.evaluate(() => window.__cheers);
  check('v0.6.0 Rozet ve haftalık hedef ayrı ayrı kutlandı', log.some((x) => x.includes('İlk Renk')) && log.some((x) => x.includes('hücre hedefine ulaştın')), log.join(' | '));
  check('v0.6.0 Bildirimler kendiliğinden kapandı', (await page.locator('.cheer').count()) === 0);

  await page.goto(`${BASE}/#/yolculuk`);
  await page.waitForSelector('[aria-label="Yolculuğum bölümleri"]'); await jTab(page, 'Genel');
  await page.screenshot({ path: `${SHOTS}/v060-yolculugum.png`, fullPage: true });
  check('v0.6.0 Gece yarısından sonra seri 2 gün (yerel takvim)', (await statOf(page, 'güncel seri')) === 2);
  const doneStat = await statOf(page, 'tamamlanan eser');
  await jTab(page, 'Rozetler');
  check('v0.6.0 Tamamlanan 1 (siyah-beyaz), rozetler kazanılmış/kilitli ayrışıyor', doneStat === 1 && (await page.locator('.badge-card.earned').count()) >= 3 && (await page.locator('.badge-card.locked').count()) >= 17);

  // Aynı başarı tekrar ödüllendirilmez: sıfırla ve yeniden bitir
  await openAny(page, 'k-m-2497739');
  const nBefore = await page.evaluate(() => window.__cheers.length);
  await resetWorkUI(page);
  await finishWork(page, cdp);
  await page.click('text=Seyret');
  await page.waitForTimeout(600);
  const j2 = (await journeyOf(page)).j;
  const log2 = await page.evaluate((n) => window.__cheers.slice(n), nBefore);
  check('v0.6.0 Sıfırlayıp yeniden bitirmek: tamamlanan ve hücre iki kez sayılmıyor, rozet yeniden verilmiyor',
    Object.values(j2.tp).filter((t) => t.done).length === 1 && j2.tp['k-m-2497739'].hw === 1600 && log2.length === 0, `hw=${j2.tp['k-m-2497739'].hw} yeni bildirim=${log2.join(' | ')}`);

  // Gün değişti: yeni günün boyaması, dünkü yarım boyama yerinde
  await page.goto(`${BASE}/#/`);
  await dailyCard.waitFor();
  const d2 = (await journeyOf(page)).daily;
  check('v0.6.0 Ertesi gün farklı eser ve diğer tür', d2?.day === '2026-12-09' && d2.id !== d1.id && ALL_META.find((t) => t.id === d2.id)?.kind !== t1.kind, JSON.stringify(d2));
  check('v0.6.0 Gün değişince dünkü yarım boyama silinmedi', (await progOf(page, d1.id))?.paintedCount === 3);

  // Çevrimdışı
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.setOffline(true);
  await page.reload();
  await dailyCard.waitFor({ timeout: 10000 });
  const offDaily = (await journeyOf(page)).daily?.id === d2.id;
  await page.goto(`${BASE}/#/yolculuk`);
  const offJ = await page.waitForSelector('.week-hero', { timeout: 8000 }).then(() => true, () => false);
  check('v0.6.0 Çevrimdışı: günün boyaması ve Yolculuğum çalışıyor', offDaily && offJ);
  await ctx.setOffline(false);

  // Tam sıfırlama yeni verileri de siler
  await page.goto(`${BASE}/#/ayarlar`);
  await page.click('.btn.danger:has-text("Sıfırla")');
  await page.click('.modal button:has-text("Devam et")');
  await page.fill('.reset-confirm', 'SIFIRLA');
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('.modal button:has-text("Her şeyi sil")')]);
  await page.waitForSelector('.worlds');
  await page.waitForTimeout(800);
  await page.goto(`${BASE}/#/yolculuk`);
  await page.waitForSelector('[aria-label="Yolculuğum bölümleri"]'); await jTab(page, 'Genel');
  const z = [await statOf(page, 'boyanan hücre'), await statOf(page, 'güncel seri'), await statOf(page, 'tamamlanan eser')];
  await jTab(page, 'Rozetler');
  check('v0.6.0 Tam sıfırlama: rozetler, seri, hücre ve süre sıfır', (await page.locator('.badge-card.earned').count()) === 0 && z.every((x) => x === 0), JSON.stringify(z));
  await ctx.close();
}

// Çoklu sekme: aynı rozet iki sekmede birden kutlanmaz, hücreler iki kez sayılmaz
{
  const ctx = await browser.newContext(devices['iPhone 13']);
  const [p1, p2] = [await ctx.newPage(), await ctx.newPage()];
  for (const p of [p1, p2]) await logCheers(p);
  const [c1, c2] = [await ctx.newCDPSession(p1), await ctx.newCDPSession(p2)];
  await openAny(p1, 'c-balonlar');
  await openAny(p2, 'c-balonlar');
  await Promise.all([tapPaint(p1, c1, 0), tapPaint(p2, c2, 0)]);
  await p1.waitForTimeout(1800);
  const cheersAll = [...(await p1.evaluate(() => window.__cheers)), ...(await p2.evaluate(() => window.__cheers))];
  const jm = (await journeyOf(p1)).j;
  check('v0.6.0 Çoklu sekme: "İlk Dokunuş" yalnız bir sekmede, bir kez', cheersAll.filter((x) => x.includes('İlk Dokunuş')).length === 1, cheersAll.join(' | '));
  check('v0.6.0 Çoklu sekme: aynı hücre iki kez sayılmıyor', sumHw(jm) === 1 && jm.days[Object.keys(jm.days)[0]].c === 1, `hw=${sumHw(jm)}`);
  await ctx.close();
}

// Hareketi Azalt: parçacık yok, bildirim yine okunur
{
  const ctx = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await openAny(page, 'k-m-2497739');
  await finishWork(page, cdp);
  await page.waitForTimeout(900);
  const rm = await page.evaluate(() => ({ bits: document.querySelectorAll('.confetti i').length, glow: !!document.querySelector('.confetti .glow'), cheer: (() => { const c = document.querySelector('.cheer'); return c ? Number(getComputedStyle(c).opacity) : 0; })() }));
  await page.screenshot({ path: `${SHOTS}/v060-hareketi-azalt.png` });
  check('v0.6.0 Hareketi Azalt: parçacık yok, sabit ışıma var, rozet bildirimi görünür', rm.bits === 0 && rm.glow && rm.cheer > 0.9, JSON.stringify(rm));
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 12) v0.6.1 — Anı Takvimi: bugün, geçmiş/gelecek, gri önizleme/gizem, madalya, ay/yıl geçişi
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  await logCheers(page);
  await page.clock.setFixedTime(new Date('2026-12-09T10:00:00'));
  await page.goto(BASE);
  await page.waitForSelector('.worlds');
  const dailyCard = page.locator('.daily-card');
  await dailyCard.waitFor();
  check('v0.6.1 Ana ekran: günün boyaması 9 Aralık mini eseri (gerçek ad, gri önizleme)', (await dailyCard.locator('b').textContent()) === 'Kışlık Kazak' && (await dailyCard.locator('.q').count()) === 0);
  await page.click('button:has-text("Anı Takvimi")');
  await page.waitForSelector('.month-head');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/v061-ani-takvimi.png`, fullPage: true });
  const head = await page.locator('.month-block .month-head').innerText();
  const g = await page.evaluate(() => {
    const days = [...document.querySelectorAll('.month-block .day-grid > *')];
    return { n: days.length, fut: days.filter((d) => d.classList.contains('future')).length, futImg: days.filter((d) => d.classList.contains('future') && d.querySelector('.thumb')).length,
      past: days.filter((d) => !d.classList.contains('future')).length, q: document.querySelectorAll('.month-block .day .q').length, today: document.querySelector('.month-block .day.today .dnum')?.textContent };
  });
  check('v0.6.1 Takvim: Aralık 2026 · Kış Masalı, 31 gün; bugün belirgin', /Aralık 2026/.test(head) && /Kış Masalı/.test(head) && g.n === 31 && g.today === '9' && (await page.locator('.today-card b').textContent()) === 'Kışlık Kazak', head.replace(/\n/g, ' '));
  check('v0.6.1 Gelecek günler sürpriz (resim yok), geçmiş 9 gün erişilebilir, mini eserlerde soru işareti yok', g.fut === 22 && g.futImg === 0 && g.past === 9 && g.q === 0, JSON.stringify(g));
  check('v0.6.1 Gelecek gün tıklanamaz', (await page.locator('.month-block .day.future').first().evaluate((e) => e.tagName)) === 'DIV');
  const a0 = (await journeyOf(page)).cal?.assign ?? {};
  check('v0.6.1 Yalnız bugüne kadarki günler atandı ve kaydedildi', Object.keys(a0).length === 9 && a0['2026-12-01'] === 't-2026-12-01' && !a0['2026-12-10']);

  // Geçmiş günler: 1–7. günlerin eserlerini bitir → bronz madalya bir kez
  for (let d = 1; d <= 7; d++) {
    await page.goto(`${BASE}/#/takvim`);
    await page.waitForSelector('.day-grid');
    await page.click(`.month-block .day[aria-label^="${d}. gün"]`);
    await page.waitForFunction((id) => window.__paintSession && location.hash.includes(id), `t-2026-12-0${d}`, { timeout: 15000 });
    await page.waitForTimeout(250);
    await finishWork(page, cdp);
    await page.click('text=Seyret');
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(800);
  const log = await page.evaluate(() => window.__cheers);
  check('v0.6.1 7 günlük eser tamamlanınca Aralık bronz madalyası bir kez kutlandı', log.filter((x) => x.includes('Bronz')).length === 1 && log.some((x) => x.includes('Aralık 2026 madalyası')), log.filter((x) => /madalya/.test(x)).join(' | '));
  // Bugünün eserinde yarım iş
  await openAny(page, 't-2026-12-09');
  await tapPaint(page, cdp, 0); await tapPaint(page, cdp, 1);
  await page.waitForTimeout(1000);
  await page.goto(`${BASE}/#/takvim`);
  await page.waitForSelector('.day-grid');
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => ({ done: document.querySelectorAll('.month-block .day.done').length, started: document.querySelectorAll('.month-block .day.started .bar').length, medal: document.querySelectorAll('.month-block .month-head .medal-slot.earned').length, prog: document.querySelector('.month-block .mh-prog small')?.textContent }));
  check('v0.6.1 Tamamlananlar ✓, devam eden ilerleme çubuklu, ay ilerlemesi 7/31, bronz kazanıldı', st.done === 7 && st.started === 1 && st.medal === 1 && st.prog === '7/31 gün', JSON.stringify(st));

  // Gün değişti
  await page.clock.setFixedTime(new Date('2026-12-10T08:00:00'));
  await page.reload();
  await page.waitForSelector('.today-card');
  const t10 = await page.locator('.today-card b').textContent();
  const st10 = await page.evaluate(() => ({ started: !!document.querySelector('.month-block .day[aria-label^="9. gün"] .bar'), fut: document.querySelectorAll('.month-block .day.future').length }));
  check('v0.6.1 Ertesi gün: bugün 10 Aralık; dünkü yarım boyama korunuyor', t10 === 'Mum Işığı' && st10.started && st10.fut === 21 && (await progOf(page, 't-2026-12-09'))?.paintedCount === 2, `${t10} ${JSON.stringify(st10)}`);

  // Ay ve yıl değişti: Ocak 2027 (v0.9.0: özgün içeriği var; hazırlanmamış ay denetimi bölüm 20'de Şubat ile)
  await page.clock.setFixedTime(new Date('2027-01-02T09:00:00'));
  await page.reload();
  await page.waitForSelector('.today-card');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/v061-ocak-onceki-ay.png`, fullPage: true });
  const jan = await page.evaluate(() => ({
    head: document.querySelector('.month-block .month-head')?.innerText.replace(/\n/g, ' '),
    note: document.querySelector('.cal-note')?.textContent ?? '',
    days: document.querySelectorAll('.month-block .day-grid > *').length,
    past: document.querySelectorAll('.month-block .day-grid > button').length,
    todayQ: !!document.querySelector('.today-card .q'),
    folds: document.querySelectorAll('details.month-fold').length,
    foldOpen: document.querySelector('details.month-fold')?.open,
  }));
  const todayTitle = await page.locator('.today-card b').textContent();
  const janId = (await journeyOf(page)).cal.assign['2027-01-02'];
  const janT = ALL_META.find((t) => t.id === janId);
  check('v0.9.0 Ocak 2027 · Karlar Ülkesi; "henüz hazırlanmadı" notu yok; 31 gün, 2 geçmiş', /Ocak 2027/.test(jan.head) && /Karlar Ülkesi/.test(jan.head) && !/henüz hazırlanmadı/.test(jan.note) && jan.days === 31 && jan.past === 2, JSON.stringify(jan));
  check('v0.9.0 2 Ocak: günün özgün eseri manifestten', janId === 't-2027-01-02' && todayTitle === janT?.title, `${janId} · ${todayTitle}`);
  check('v0.6.1 Aralık önceki aylar arasında, daraltılmış', jan.folds === 1 && jan.foldOpen === false);
  await page.click('details.month-fold > summary');
  await page.waitForTimeout(400);
  const dec = await page.evaluate(() => ({ days: document.querySelectorAll('details.month-fold .day-grid > button').length, done: document.querySelectorAll('details.month-fold .day.done').length, medal: document.querySelectorAll('details.month-fold .medal-slot.earned').length }));
  check('v0.6.1 Aralık açılınca 31 gün erişilebilir; tamamlananlar ve bronz madalya kalıcı', dec.days === 31 && dec.done === 7 && dec.medal === 1, JSON.stringify(dec));
  const aJan = (await journeyOf(page)).cal.assign;
  const janIds = Object.entries(aJan).filter(([k]) => k.startsWith('2027-01')).map(([, v]) => v);
  check('v0.6.1 Aralık atamaları değişmedi (10–31 sonradan atandı, manifestten)', aJan['2026-12-01'] === 't-2026-12-01' && aJan['2026-12-31'] === 't-2026-12-31' && janIds.length === 2 && new Set(janIds).size === 2);

  // Yolculuğum: madalyalar
  await page.goto(`${BASE}/#/yolculuk`);
  await page.waitForSelector('[aria-label="Yolculuğum bölümleri"]'); await jTab(page, 'Rozetler');
  await page.waitForSelector('.medal-row');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.medal-row')].map((r) => `${r.querySelector('.lbl').firstChild.textContent}:${r.querySelectorAll('.medal-slot.earned').length}`));
  check('v0.6.1 Yolculuğum\'da aylık madalyalar (Ocak 0, Aralık 1)', rows.join(',') === 'Ocak 2027:0,Aralık 2026:1', rows.join(','));

  // Çevrimdışı
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.setOffline(true);
  await page.goto(`${BASE}/#/takvim`);
  await page.reload();
  const off = await page.waitForSelector('.today-card', { timeout: 10000 }).then(() => true, () => false);
  check('v0.6.1 Çevrimdışı: Anı Takvimi açılıyor', off);
  await ctx.setOffline(false);

  // Tam sıfırlama: madalyalar ve atamalar silinir
  await page.goto(`${BASE}/#/ayarlar`);
  await page.click('.btn.danger:has-text("Sıfırla")');
  await page.click('.modal button:has-text("Devam et")');
  await page.fill('.reset-confirm', 'SIFIRLA');
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('.modal button:has-text("Her şeyi sil")')]);
  await page.waitForSelector('.worlds');
  await page.goto(`${BASE}/#/takvim`);
  await page.waitForSelector('.today-card');
  await page.waitForTimeout(400);
  const afterReset = await page.evaluate(() => ({ medals: document.querySelectorAll('.medal-slot.earned').length, done: document.querySelectorAll('.day.done').length }));
  check('v0.6.1 Tam sıfırlama: madalyalar ve tamamlananlar sıfır', afterReset.medals === 0 && afterReset.done === 0, JSON.stringify(afterReset));
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 13) v0.7.0 — Mini Boyama Dünyası, Bize Özel koleksiyonlar, gizli mektuplar, özel günler, hediye paketi
// ---------------------------------------------------------------------------
const injectCustom = (page, t) => page.evaluate(async (t) => {
  const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
  await new Promise((ok) => { const tx = d.transaction('custom', 'readwrite'); tx.objectStore('custom').put(t); tx.oncomplete = ok; });
  d.close();
}, t);
const kvOf = (page, key) => page.evaluate(async (key) => {
  const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
  return new Promise((ok) => { const q = d.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => { d.close(); ok(q.result); }; });
}, key);
const OZEL = { ...LEGACY[4], id: 'ozel-e2e-70', title: 'Bize Özel Anı', collection: 'bize-ozel', hidden: true, custom: true };
let giftFile = '';

{
  const { ctx, page } = await newCtx(devices['iPhone 13'], { acceptDownloads: true });
  const cdp = await ctx.newCDPSession(page);
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
  await page.goto(BASE);
  await page.waitForSelector('.worlds');
  check('v0.8.0 Ana ekranda "Dünyanı keşfet": 4 kart (Renkli, Siyah Beyaz, Mini, Bize Özel); alt gezinme 4 sekme', (await page.locator('.worlds .world').count()) === 4 && (await page.locator('.world.mini').count()) === 1 && (await page.locator('.tabbar button').count()) === 4);

  // A) Mini Boyama Dünyası
  await page.click('.world.mini');
  await page.waitForSelector('.tcard');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/v070-mini-dunya.png` });
  const m0 = await page.evaluate(() => ({ n: document.querySelectorAll('.tcard').length, q: document.querySelectorAll('.tcard .q').length, img: document.querySelectorAll('.tcard img').length }));
  check('v0.7.0 Mini Dünya: 100 eser, gri önizlemeli (soru işareti yok)', m0.n === 100 && m0.q === 0 && m0.img === 100, JSON.stringify(m0));
  await chip(page, 'Kategori', 'Tatlı Lezzetler');
  const nCat = await page.locator('.tcard').count();
  await sheetFilter(page, 'Renk türü', 'Siyah-beyaz');
  const nCatMono = await page.locator('.tcard').count();
  await chip(page, 'Kategori', 'Tümü'); await sheetFilter(page, 'Renk türü', 'Renkli ve siyah-beyaz');
  check('v0.7.0 Mini Dünya: kategori (20) ve tür (10) filtreleri', nCat === 20 && nCatMono === 10, `${nCat}/${nCatMono}`);
  await openAny(page, 'n-dostlar-tavsan');
  const total = await S(page, () => window.__paintSession.board.total);
  const grid = await S(page, () => window.__paintSession.board.w * window.__paintSession.board.h);
  await tapPaint(page, cdp, 0); await tapPaint(page, cdp, 1);
  await page.waitForTimeout(1200);
  await page.reload();
  await page.waitForFunction(() => window.__paintSession && window.__paintSession.board);
  await page.waitForTimeout(300);
  check('v0.7.0 Mini eser boyanıyor, kaydediliyor, kapatıp açınca sürüyor; saydam hücre boyanacaklara girmiyor', (await state(page)).painted === 2 && total < grid, `${total}/${grid}`);
  await page.goto(`${BASE}/#/mini`); await page.waitForSelector('.tcard');
  await sheetFilter(page, 'Durum', 'Devam eden');
  check('v0.7.0 Mini Dünya: devam eden filtresi', (await page.locator('.tcard').count()) === 1);
  await openAny(page, 'n-lezzetler-cilek');
  const cilekTotal = await S(page, () => window.__paintSession.board.total);
  await finishWork(page, cdp);
  await page.click('.modal button:has-text("Favori")');
  await page.click('text=Seyret');
  await page.waitForTimeout(800);
  const jj = (await journeyOf(page)).j;
  await page.goto(`${BASE}/#/mini`); await page.waitForSelector('.tcard');
  await sheetFilter(page, 'Durum', 'Favoriler');
  const fav = await page.locator('.tcard').count();
  await sheetFilter(page, 'Durum', 'Biten');
  const done = await page.locator('.tcard').count();
  await page.goto(`${BASE}/#/galeri`); await page.waitForTimeout(600);
  const inGallery = await page.locator('.tcard b', { hasText: 'Taze Çilek' }).count();
  check('v0.7.0 Mini eser bitince favori, biten, galeri; istatistikte boyanabilir hücre kadar', fav === 1 && done === 1 && inGallery === 1 && jj.tp['n-lezzetler-cilek'].hw === cilekTotal && !!jj.tp['n-lezzetler-cilek'].done, `fav=${fav} biten=${done} galeri=${inGallery} hw=${jj.tp['n-lezzetler-cilek'].hw}/${cilekTotal}`);
  await page.goto(`${BASE}/#/yolculuk`); await page.waitForSelector('[aria-label="Yolculuğum bölümleri"]'); await jTab(page, 'İlerleme');
  const jt = await page.locator('.stat-grid').first().innerText();
  const jt2 = await page.locator('.stat-grid').nth(1).innerText();
  check('v0.7.0 Yolculuğum: ana koleksiyon 0/100 (mini ayrı), Mini Dünya 1/100', /Ana koleksiyon · 0\/100/.test(jt) && /1\/100/.test(jt2), (jt + ' | ' + jt2).replace(/\n/g, ' ').slice(0, 160));

  // B) Bize Özel koleksiyon (Hazırla ekranından)
  await injectCustom(page, OZEL);
  await page.goto(`${BASE}/#/hazirla`); await page.reload();
  await page.waitForSelector('text=Yeni koleksiyon');
  await page.click('text=Yeni koleksiyon');
  await page.fill('#col-name', 'İlk Tanıştığımız Gün');
  await page.fill('#col-desc', 'O günden küçük kareler');
  await page.check('text=Sırayla açılsın');
  await page.selectOption('#col-add', 'ozel-e2e-70'); await page.click('.editor button:has-text("Ekle")');
  await page.selectOption('#col-add', 'n-romantik-kalpli-balon'); await page.click('.editor button:has-text("Ekle")');
  await page.click('.order-list li >> nth=0 >> button[aria-label="Aşağı taşı"]');
  await page.fill('#col-msg', 'Hepsini birlikte tamamladık.');
  await page.click('.editor button:has-text("Kaydet")');
  await page.waitForTimeout(300);
  const pc = await kvOf(page, 'pcollections');
  check('v0.7.0 Koleksiyon oluşturuldu; eser sırası değiştirildi', pc?.length === 1 && pc[0].items.join(',') === 'n-romantik-kalpli-balon,ozel-e2e-70' && pc[0].sequential && pc[0].mystery, JSON.stringify(pc?.[0]?.items));
  // C) Mektup: bir esere bağlı
  await page.click('.segmented button:has-text("Mektuplar")');
  await page.click('text=Yeni mektup');
  await page.fill('#let-title', 'Sevgilim');
  await page.fill('#let-body', 'Bu satırları ben yazdım; ilk balonu boyadığında okuyasın diye.');
  await page.selectOption('#let-tpl', 'n-romantik-kalpli-balon');
  await page.click('.editor button:has-text("Kaydet")');
  // D) Özel gün: bugün
  await page.click('.segmented button:has-text("Özel günler")');
  await page.click('text=Yeni özel gün');
  await page.fill('#day-title-in', 'Tanışma günümüz');
  await page.fill('#day-date', '2026-12-10');
  await page.fill('#day-msg', 'Bugün tanıştığımız gün ♡');
  await page.click('.editor button:has-text("Kaydet")');
  await page.waitForTimeout(300);
  await page.goto(`${BASE}/#/surprizler`); await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/v070-bize-ozel.png`, fullPage: true });
  const hub = await page.locator('.page').innerText();
  check('v0.7.0 Bize Özel: koleksiyon, mühürlü mektup (içerik görünmüyor), bugünün sürprizi', /İlk Tanıştığımız Gün/.test(hub) && /Mühürlü mektup/.test(hub) && !/Bu satırları ben yazdım/.test(hub) && /Bugün: Tanışma günümüz/.test(hub));
  await page.click('.page >> text=İlk Tanıştığımız Gün');
  await page.waitForSelector('.grid-cards');
  const colv = await page.evaluate(() => ({ cards: document.querySelectorAll('.grid-cards .tcard').length, locked: document.querySelectorAll('.grid-cards .lock-overlay').length, q: document.querySelectorAll('.grid-cards .q').length, first: document.querySelector('.grid-cards .tcard b')?.textContent }));
  check('v0.7.0 Koleksiyon görünümü: sırayla açılma (2. kilitli), gizemli (soru işareti, gerçek ad yok)', colv.cards === 2 && colv.locked === 1 && colv.q === 2 && !/Kalpli Balon/.test(colv.first), JSON.stringify(colv));
  await page.goto(`${BASE}/#/boya/ozel-e2e-70`); await page.waitForTimeout(500);
  check('v0.7.0 Sırası gelmeyen eser doğrudan da açılmıyor', (await page.locator('text=sırayla açılıyor').count()) === 1);

  // Mektubun koşulu: balonu bitir → tamamlanma penceresinde "mektup açıldı"
  await openAny(page, 'n-romantik-kalpli-balon');
  await finishWork(page, cdp);
  await page.waitForTimeout(500);
  const btn = page.locator('.modal button:has-text("Bir mektup açıldı")');
  check('v0.7.0 Eser bitince "Bir mektup açıldı" bağlantısı', (await btn.count()) === 1);
  await btn.click();
  await page.waitForSelector('.letter-paper');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/v070-mektup.png` });
  const first = await page.evaluate(() => ({ hearts: !!document.querySelector('.letter-hearts'), flap: !!document.querySelector('.env-flap'), text: document.querySelector('.letter-body')?.textContent }));
  await page.click('.letter-paper button:has-text("Kapat")');
  await page.click('.letter-item:has-text("Sevgilim")');
  await page.waitForSelector('.letter-paper');
  const again = await page.evaluate(() => ({ hearts: !!document.querySelector('.letter-hearts'), text: document.querySelector('.letter-body')?.textContent }));
  check('v0.7.0 Mektup ilk açılışta zarf ve kalplerle; yeniden okunuyor (kutlama tekrar yok)', first.hearts && first.flap && /ben yazdım/.test(first.text) && !again.hearts && /ben yazdım/.test(again.text), JSON.stringify({ first, again: again.hearts }));
  await page.click('.letter-paper button:has-text("Kapat")');
  await page.goto(`${BASE}/#/koleksiyon/${pc[0].id}`); await page.waitForSelector('.grid-cards');
  check('v0.7.0 Önceki eser bitince sıradaki açıldı', (await page.locator('.grid-cards .lock-overlay').count()) === 0);
  // Özel gün açılışı (tek sefer)
  await page.goto(`${BASE}/#/`); await page.waitForSelector('.worlds');
  const homeDay = await page.locator('.gift-card:has-text("Tanışma günümüz")').count();
  await page.goto(`${BASE}/#/surprizler`); await page.click('.gift-card:has-text("Tanışma günümüz")');
  await page.waitForSelector('.gift-modal');
  const dayMsg = await page.locator('.gift-modal').innerText();
  await page.click('.gift-modal button:has-text("Kapat")');
  await page.goto(`${BASE}/#/`); await page.waitForSelector('.worlds'); await page.waitForTimeout(300);
  check('v0.7.0 Özel gün: ana ekranda kart, açılınca mesaj, sonra kart kalkıyor', homeDay === 1 && /tanıştığımız gün/.test(dayMsg) && (await page.locator('.gift-card:has-text("Tanışma günümüz")').count()) === 0);

  // F) Hediye paketi hazırla (5 adım) ve indir
  await page.goto(`${BASE}/#/ayarlar`);
  await page.fill('#ps-name', 'Sevgilim');
  await page.goto(`${BASE}/#/hazirla`);
  await page.click('.segmented button:has-text("Hediye paketi")');
  await page.check('.gift-steps label:has-text("İlk Tanıştığımız Gün") input');
  await page.check('.gift-steps label:has-text("Sevgilim") input');
  await page.check('.gift-steps label:has-text("Tanışma günümüz") input');
  await page.check('.gift-steps label:has-text("Kişiselleştirmeyi de ekle") input');
  await page.fill('#gp-p1', 'kalp-2026'); await page.fill('#gp-p2', 'kalp-2026');
  await page.screenshot({ path: `${SHOTS}/v070-hediye-paketi.png`, fullPage: true });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Paketi hazırla ve indir")')]);
  giftFile = '/tmp/renkli-e2e-hediye.renkli.json';
  await dl.saveAs(giftFile);
  const raw = readFileSync(giftFile, 'utf8');
  check('v0.7.0 Hediye paketi şifreli indirildi (içerik düz metin değil)', /"encrypted":true/.test(raw) && !raw.includes('ben yazdım') && !raw.includes('Tanışma'));
  await ctx.close();
}

// Alıcı cihaz: içe aktar (yanlış parola, doğru parola, tekrar, mevcut ilerleme korunur, kişiselleştirme seçimi)
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  await page.clock.setFixedTime(new Date('2026-12-11T09:00:00'));
  await openAny(page, 'n-dostlar-kopek');
  await tapPaint(page, cdp, 0); await tapPaint(page, cdp, 1); await tapPaint(page, cdp, 2);
  await page.waitForTimeout(1200);
  await page.goto(`${BASE}/#/surprizler`);
  const doImport = async (pass, apply) => {
    await page.click('button:has-text("Hediye paketi içe aktar")');
    await page.setInputFiles('input[aria-label="Hediye paketi dosyası"]', giftFile);
    await page.fill('#gift-pass', pass);
    await page.click('.form-modal button:has-text("Aç")');
    await page.waitForTimeout(1500);
    const err = await page.locator('.form-modal [role=status]').textContent().catch(() => '');
    if (await page.locator('.form-modal button:has-text("İçe aktar")').count()) {
      if (apply) await page.check('.form-modal label:has-text("Kişiselleştirmeyi de uygula") input');
      await page.click('.form-modal button:has-text("İçe aktar")');
      await page.waitForTimeout(800);
    }
    const msg = await page.locator('.form-modal [role=status]').textContent().catch(() => '');
    await page.click('.form-modal button:has-text("Kapat")');
    return { err, msg };
  };
  const w = await doImport('yanlis-parola', false);
  check('v0.7.0 Yanlış parola: anlaşılır hata, hiçbir şey eklenmedi', /Parola yanlış/.test(w.err) && !(await kvOf(page, 'pcollections')), w.err);
  const r1 = await doImport('kalp-2026', false);
  const r2 = await doImport('kalp-2026', true);
  const pc = await kvOf(page, 'pcollections'), lt = await kvOf(page, 'letters'), dy = await kvOf(page, 'specialDays'), ps = await kvOf(page, 'personal');
  const customs = await page.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); return new Promise((ok) => { const q = d.transaction('custom').objectStore('custom').getAll(); q.onsuccess = () => { d.close(); ok(q.result.length); }; }); });
  check('v0.7.0 Doğru parola: koleksiyon, mektup, özel gün, eser geldi; tekrar içe aktarmada çoğalmadı', /eklendi/.test(r1.msg) && pc?.length === 1 && lt?.length === 1 && dy?.length === 1 && customs === 1 && lt[0].sealed === true, `${r1.msg} | ${pc?.length}/${lt?.length}/${dy?.length}/${customs}`);
  check('v0.7.0 Kişiselleştirme yalnız alıcı seçince uygulandı', ps?.recipientName === 'Sevgilim');
  check('v0.7.0 İçe aktarma mevcut boyama ilerlemesini silmedi', (await progOf(page, 'n-dostlar-kopek'))?.paintedCount === 3);
  await page.goto(`${BASE}/#/surprizler`); await page.waitForTimeout(500);
  const hub = await page.locator('.page').innerText();
  await page.goto(`${BASE}/#/hazirla`); await page.click('.segmented button:has-text("Mektuplar")');
  const ed = await page.locator('.page').innerText();
  check('v0.7.0 Alıcıda mühürlü: mektup içeriği ne Bize Özel’de ne Hazırla’da görünüyor', !/ben yazdım/.test(hub) && !/ben yazdım/.test(ed) && /Mühürlü mektup \(hediye\)/.test(ed));
  // Çevrimdışı: Mini Dünya ve Bize Özel
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.setOffline(true);
  await page.goto(`${BASE}/#/mini`); await page.reload();
  const offMini = await page.waitForSelector('.tcard', { timeout: 10000 }).then(async () => (await page.locator('.tcard').count()) === 100, () => false);
  await page.goto(`${BASE}/#/surprizler`);
  const offHub = await page.waitForSelector('text=Koleksiyonlarımız', { timeout: 8000 }).then(() => true, () => false);
  check('v0.7.0 Çevrimdışı: Mini Dünya ve Bize Özel çalışıyor', offMini && offHub);
  await ctx.setOffline(false);
  // Tam sıfırlama: kişisel veriler de silinir, 231 yerleşik eser kalır
  await page.goto(`${BASE}/#/ayarlar`);
  await page.click('.btn.danger:has-text("Sıfırla")');
  await page.click('.modal button:has-text("Devam et")');
  await page.fill('.reset-confirm', 'SIFIRLA');
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.click('.modal button:has-text("Her şeyi sil")')]);
  await page.waitForSelector('.worlds');
  const after = { pc: await kvOf(page, 'pcollections'), lt: await kvOf(page, 'letters'), dy: await kvOf(page, 'specialDays'), log: await kvOf(page, 'surpriseLog') };
  await page.goto(`${BASE}/#/mini`); await page.waitForSelector('.tcard');
  check('v0.7.0 Tam sıfırlama kişisel verileri siler; Mini Dünya 100 eser yerinde', !after.pc && !after.lt && !after.dy && !after.log && (await page.locator('.tcard').count()) === 100, JSON.stringify(after));
  await ctx.close();
}

// Hareketi Azalt: mektupta zarf/kalp animasyonu yok, metin okunur
{
  const ctx = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(BASE); await page.waitForSelector('.worlds');
  await page.evaluate(async () => {
    const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
    await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put([{ id: 'm-rm', title: 'Kısa not', body: 'Okunaklı metin.', unlock: {}, createdAt: 1 }], 'letters'); tx.oncomplete = ok; });
    d.close();
  });
  await page.goto(`${BASE}/#/mektup/m-rm`); await page.reload();
  await page.waitForSelector('.letter-paper');
  const rm = await page.evaluate(() => ({ hearts: getComputedStyle(document.querySelector('.letter-hearts') ?? document.body).display, flap: document.querySelector('.env-flap') ? getComputedStyle(document.querySelector('.env-flap')).display : 'none', op: Number(getComputedStyle(document.querySelector('.letter-paper')).opacity) }));
  check('v0.7.0 Hareketi Azalt: mektup animasyonsuz, metin görünür', rm.hearts === 'none' && rm.flap === 'none' && rm.op > 0.9, JSON.stringify(rm));
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 14) v0.8.0 — Arayüz dönüşümü: gezinme, taşma/çakışma/dokunma hedefi denetimi, boyama ekranı, Atölye
// ---------------------------------------------------------------------------
{
  // A) Ekran genişlikleri: yatay taşma yok, dokunma hedefleri ≥ 44 px, alt sekme içeriği kapatmıyor
  const ROUTES = ['', 'kesfet', 'dunya/color', 'dunya/monochrome', 'mini', 'takvim', 'surprizler', 'hazirla', 'galeri', 'yolculuk', 'ayarlar', 'atolye', 'boya/n-romantik-kalpli-balon', 'boya/m-baykus'];
  const audit = (page) => page.evaluate(async () => {
    const W = innerWidth, bad = [], small = [];
    const scrollers = (el) => { for (let e = el.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
    for (const el of document.querySelectorAll('.page *, .paint *, .tabbar *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      if ((r.right > W + 1 || r.left < -1) && !scrollers(el)) bad.push((el.className || el.tagName).toString().slice(0, 40));
    }
    for (const el of document.querySelectorAll('button, a[href], select, [role=radio], [role=tab]')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || el.closest('[aria-hidden=true]') || getComputedStyle(el).visibility === 'hidden') continue;
      if (r.right < 0 || r.left > W) continue; // yatay şeritte ekran dışındaki
      if (r.width < 43.5 || r.height < 43.5) small.push(`${(el.getAttribute('aria-label') || el.textContent || el.className).toString().trim().slice(0, 24)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    // Alt sekme çubuğu: sayfa sonuna kaydırınca son içerik çubuğun üstünde kalır
    let covered = false;
    const tab = document.querySelector('.tabbar');
    if (tab) {
      // content-visibility bölümleri çizildikçe yükseklik değişir: dip sabitlenene kadar kaydır
      for (let k = 0, h = -1; k < 8 && h !== document.documentElement.scrollHeight; k++) { h = document.documentElement.scrollHeight; window.scrollTo(0, h); await new Promise((r) => setTimeout(r, 120)); }
      const items = [...document.querySelectorAll('.page button, .page a, .page input, .page .card, .page .tcard')].filter((e) => e.getBoundingClientRect().height > 0);
      const last = items.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
      if (last && last.getBoundingClientRect().bottom > tab.getBoundingClientRect().top + 1 && !last.closest('.wizard-foot')) covered = true;
      window.scrollTo(0, 0);
    }
    return { overflow: document.documentElement.scrollWidth > W + 1, bad: [...new Set(bad)].slice(0, 6), small: [...new Set(small)].slice(0, 8), covered };
  });
  const sizes = [[320, 640], [375, 667], [390, 844], [430, 932], [768, 1024], [1024, 1366], [1366, 1024]];
  const problems = [];
  for (const [w, h] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 1100, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => check('Sayfa hatası yok', false, e.message));
    await page.goto(BASE); await page.waitForSelector('.worlds');
    for (const r of ROUTES) {
      await page.goto(`${BASE}/#/${r}`);
      await page.waitForTimeout(r.startsWith('boya') ? 900 : 500);
      const a = await audit(page);
      if (a.overflow || a.bad.length || a.small.length || a.covered) problems.push(`${w}px #/${r}: ${a.overflow ? 'yatay kaydırma ' : ''}${a.bad.length ? 'taşan ' + a.bad.join(',') + ' ' : ''}${a.small.length ? 'küçük ' + a.small.join(', ') + ' ' : ''}${a.covered ? 'sekme çubuğu içeriği kapatıyor' : ''}`);
    }
    await ctx.close();
  }
  if (problems.length) console.log(problems.join('\n'));
  check('v0.8.0 320–1366 px, 14 ekran: yatay taşma yok, dokunma hedefleri ≥ 44 px, alt sekme içeriği kapatmıyor', problems.length === 0, problems.slice(0, 6).join(' | '));
}

{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  await page.goto(BASE); await page.waitForSelector('.worlds');
  // B) Gezinme: dört sekme; boyamada sekme çubuğu yok; filtre ve kaydırma konumu korunuyor; geri hareketi
  check('v0.8.0 Alt gezinme: Ana Sayfa, Keşfet, Atölye, Albümüm', (await page.locator('.tabbar button').allTextContents()).join('|') === 'Ana Sayfa|Keşfet|Atölye|Albümüm');
  await page.click('.tabbar button:has-text("Keşfet")');
  await page.waitForSelector('.library .tcard');
  await chip(page, 'Tür', 'Mini');
  await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(300);
  await page.click('.tabbar button:has-text("Albümüm")'); await page.waitForTimeout(400);
  await page.click('.tabbar button:has-text("Keşfet")'); await page.waitForTimeout(700);
  const kept = await page.evaluate(() => ({ mini: document.querySelector('[aria-label="Tür"] .chip.on')?.textContent, y: Math.round(scrollY) }));
  check('v0.8.0 Sekmeler arasında filtre ve kaydırma konumu korunuyor', kept.mini === 'Mini' && kept.y > 600, JSON.stringify(kept));
  await page.locator('.library .tcard').first().click();
  await page.waitForFunction(() => window.__paintSession);
  check('v0.8.0 Boyama ekranında alt gezinme gizli', (await page.locator('.tabbar').count()) === 0);
  await page.goBack(); await page.waitForTimeout(700);
  check('v0.8.0 Tarayıcı geri hareketi Keşfet’e döndürüyor (filtre korunmuş)', /#\/kesfet$/.test(page.url()) && (await page.locator('[aria-label="Tür"] .chip.on').textContent()) === 'Mini');

  // C) Boyama ekranı: ince üst çubuk, teknik kimlik yok, ⋯ menüsü, odak modu, biten renkleri gizleme, büyük palet
  await openAny(page, 'n-dostlar-tavsan');
  const top = await page.evaluate(() => ({ title: document.querySelector('.paint-top .title b').textContent, h: document.querySelector('.paint-top').getBoundingClientRect().height, canvas: document.querySelector('.canvas-wrap').getBoundingClientRect().height, vh: innerHeight }));
  check('v0.8.0 Boyama: tuval ekranın en büyük bölümü (≥ %60), üst çubuk ince, ad kullanıcı dostu', top.canvas / top.vh >= 0.6 && top.title === 'Pamuk Tavşan', JSON.stringify(top));
  await page.click('button[aria-label="Diğer seçenekler"]');
  const menu = await page.locator('.sheet .menu-list button').allTextContents();
  check('v0.8.0 ⋯ menüsü: ipucu, önizleme, odak, biten renkler, büyük palet, sıfırla', ['İpucu', 'önizleme', 'Odak modu', 'Biten renkleri', 'palet', 'Eseri sıfırla'].every((k) => menu.some((m) => m.includes(k))), menu.join(' / ').slice(0, 160));
  await page.click('.sheet .menu-list button:has-text("Büyük palet")');
  check('v0.8.0 Büyük palet seçeneği paleti büyütüyor', (await page.locator('.palette.big').count()) === 1);
  await page.click('.sheet .menu-list button:has-text("Odak modu")');
  const foc = await page.evaluate(() => ({ top: !!document.querySelector('.paint-top'), palette: !!document.querySelector('.palette .swatch'), undo: !!document.querySelector('[aria-label="Geri al"]') }));
  check('v0.8.0 Odak modu: üst çubuk gizli, palet ve geri al erişilebilir', !foc.top && foc.palette && foc.undo, JSON.stringify(foc));
  await page.click('button:has-text("Odaktan çık")');
  // Bir rengi bitir → "Biten renkleri gizle"
  const doneColor = await S(page, () => { const s = window.__paintSession, b = s.board; const v = b.cells.find((c) => c !== 255); b.beginStroke(); for (let i = 0; i < b.cells.length; i++) if (b.cells[i] === v) b.tryPaint(i, v); b.endStroke(); s.select(b.cells.find((c) => c !== 255 && c !== v)); return v; });
  await page.waitForTimeout(300);
  const n0 = await page.locator('.palette .swatch').count();
  await page.click('button[aria-label="Diğer seçenekler"]');
  await page.click('.sheet .menu-list button:has-text("Biten renkleri gizle")');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const n1 = await page.locator('.palette .swatch').count();
  check('v0.8.0 Biten renkleri gizleme: tamamlanan renk paletten kalkıyor', n1 === n0 - 1 && (await page.locator('.swatch.done').count()) === 0, `${n0} → ${n1} (renk ${doneColor})`);
  await page.click('button[aria-label="Diğer seçenekler"]');
  await page.click('.sheet .menu-list button:has-text("Biten renkleri göster")');
  await page.click('.sheet .menu-list button:has-text("Normal palet")');
  await page.keyboard.press('Escape');
  // Ekranla boya (motor API'si kayıt tetiklemez): yarım kalan eser olarak kaydedilsin
  await page.reload(); await page.waitForFunction(() => window.__paintSession);
  await tapPaint(page, cdp, 0); await page.waitForTimeout(1200);

  // D) Teknik kimlik başlık olmuyor (iPhone fotoğraf adıyla kaydedilmiş eski kişisel eser)
  await injectCustom(page, { ...LEGACY[1], id: 'u-uuid-test-c', title: 'FEE0D2FE-CBCF-4333-B073-D1BC09150AAB', collection: 'bize-ozel', custom: true });
  await page.goto(`${BASE}/#/`); await page.reload(); await page.waitForSelector('.worlds');
  await openAny(page, 'u-uuid-test-c');
  await finishWork(page, cdp);
  const ttl = await page.locator('.modal h2').textContent();
  await page.click('text=Seyret');
  await page.goto(`${BASE}/#/galeri`); await page.waitForTimeout(600);
  const albumTitles = await page.locator('.tcard b').allTextContents();
  check('v0.8.0 Teknik kimlik (FEE0D2FE-…) hiçbir yerde başlık olarak görünmüyor', ttl === 'Bize Özel Bir Anı' && !albumTitles.some((x) => /FEE0D2FE/.test(x)) && albumTitles.includes('Bize Özel Bir Anı'), `${ttl} | ${albumTitles.join(',')}`);
  check('v0.8.0 Albümüm: Tamamlananlar ve Yarım kalanlar sekmeleri', (await page.locator('[aria-label="Albüm"] button').allTextContents()).join('|').startsWith('Tamamlananlar|Yarım kalanlar'));
  await page.click('[aria-label="Albüm"] button:has-text("Yarım kalanlar")');
  check('v0.8.0 Yarım kalanlar sekmesinde başlanan eser var', (await page.locator('.tcard').count()) >= 1);

  // E) Atölye sihirbazı: adımlar, sekme çubuğu adımlarda gizli, geri dönünce seçimler korunuyor
  await page.goto(`${BASE}/#/atolye`);
  await page.waitForSelector('text=Fotoğraf seç');
  const tabsStep1 = await page.locator('.tabbar').count();
  await page.setInputFiles('input[aria-label="Fotoğraf dosyası"]', 'content-src/test-images/chelsea.png');
  await page.waitForSelector('.crop-box');
  const tabsStep2 = await page.locator('.tabbar').count();
  await page.click('.edit-tools .chip:has-text("Kare")');
  await page.click('.wizard-foot .btn.primary');
  await page.click('.kind-card:has-text("Siyah-beyaz")');
  await page.click('.wizard-foot .btn.primary');
  await page.click('.level:has(b:text-is("Kolay"))');
  const lvTimes = await page.locator('.level .time').allTextContents();
  await page.click('.wizard-foot .btn.soft'); await page.click('.wizard-foot .btn.soft');
  const keptAspect = await page.locator('.edit-tools .chip.on').textContent();
  await page.click('.wizard-foot .btn.primary');
  const keptKind = await page.locator('.kind-card.on b').textContent();
  await page.click('.wizard-foot .btn.primary');
  const keptLevel = await page.locator('.level.on b').textContent();
  check('v0.8.0 Atölye: sekme çubuğu yalnız 1. adımda; geri dönünce seçimler korunuyor; zorlukta tahmini süre aralığı', tabsStep1 === 1 && tabsStep2 === 0 && keptAspect === 'Kare' && keptKind === 'Siyah-beyaz' && keptLevel === 'Kolay' && lvTimes.length === 7 && lvTimes.every((x) => /^yaklaşık .+–.+/.test(x)), `${keptAspect}/${keptKind}/${keptLevel} · ${lvTimes[0]}`);
  await page.click('.wizard-foot .btn.primary');
  await wsDone(page, 'mono');
  check('v0.8.0 Atölye önizlemesi: fotoğraf ↔ boyama karşılaştırması, teknik ayrıntılar Gelişmiş ayarlar içinde', (await page.locator('.wizard-body .segmented button').count()) >= 2 && !(await page.locator('.stats').isVisible().catch(() => false)));
  await page.click('.wizard-foot .btn.primary:has-text("Boyamaya başla")');
  await page.waitForFunction(() => window.__paintSession && window.__paintSession.template.kind === 'monochrome', null, { timeout: 15000 });
  check('v0.8.0 "Boyamaya başla" eseri kaydedip boyama ekranını açıyor', /#\/boya\/u-/.test(page.url()));
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 15) v0.8.1 — Aşama 1: bölümlü eser, Keşfet filtreleri, mobil boyama araçları, Atölye alt çubuğu
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  await page.goto(BASE); await page.waitForSelector('.worlds');
  // A) Gerçek bölümlü eser (265×151, koleksiyondan): giriş → çalışma ölçeği → bölüm geçişi → yeniden açılış
  await page.goto(`${BASE}/#/boya/k-c-4237909`);
  await page.waitForSelector('text=Bölüm Bölüm Boya'); await page.click('text=Bölüm Bölüm Boya');
  await playReady(page, 15000);
  await page.waitForTimeout(900);
  const p1 = await S(page, () => { const s = window.__paintSession, vp = s.renderer.vp, b = s.board; const sel = s.renderer.selected; let vis = 0; for (let i = 0; i < b.cells.length; i++) { if (!b.isPaintable(i) || b.cells[i] !== sel) continue; const x = vp.tx + (i % b.w + 0.5) * vp.scale, y = vp.ty + (Math.floor(i / b.w) + 0.5) * vp.scale; if (x > 0 && y > 0 && x < vp.viewW && y < vp.viewH) vis++; } return { scale: vp.scale, fit: vp.fitTarget().scale, active: b.activeSection, b: vp.bounds, vis }; });
  await page.screenshot({ path: `${SHOTS}/v081-bolumlu-calisma-olcegi.png` });
  check('v0.8.1 Bölümlü eser: bölüme girişte çalışma ölçeği (numaralar okunur, seçili rengin hücreleri görünür)', p1.scale >= 20 && p1.fit < 12 && p1.active === 0 && p1.vis > 0 && p1.b.x1 === 133, JSON.stringify(p1));
  await page.click('.minimap');
  const rows = await page.locator('.sheet .sec-row').allInnerTexts();
  check('v0.8.1 Bölümler paneli: 4 bölüm, durumları ve yüzdeleri', rows.length === 4 && /Şu an boyanıyor/.test(rows[0]) && /Sırası gelince açılır/.test(rows[1]), rows.join(' | ').replace(/\n/g, ' ').slice(0, 160));
  await page.keyboard.press('Escape');
  // 1. bölümü bitir → otomatik geçiş → 2. bölümde de çalışma ölçeği
  await S(page, () => { const b = window.__paintSession.board; b.beginStroke(); for (let i = 0; i < b.cells.length; i++) if (b.isPaintable(i)) b.tryPaint(i, b.cells[i]); b.endStroke(); });
  await page.waitForFunction(() => window.__paintSession.board.activeSection === 1 && window.__paintSession.currentPhase === 'play', null, { timeout: 15000 });
  await page.waitForTimeout(900);
  const p2 = await S(page, () => { const s = window.__paintSession; return { scale: s.renderer.vp.scale, b: s.renderer.vp.bounds, done: s.getState().sections.done }; });
  check('v0.8.1 Bölüm geçişi: 2. bölüm açıldı, kamera yine çalışma ölçeğinde, 1. bölüm tamam', p2.scale >= 20 && p2.done[0] && !p2.done[1] && p2.b.x0 > 0, JSON.stringify(p2));
  // Kullanıcının kendi yakınlaştırması korunur (otomatik yakınlaşma yalnız sığdırma konumunda)
  await S(page, () => { const s = window.__paintSession, vp = s.renderer.vp; const t = vp.centerOn((vp.bounds.x0 + vp.bounds.x1) / 2, (vp.bounds.y0 + vp.bounds.y1) / 2, 9); Object.assign(vp, { scale: t.scale, tx: t.tx, ty: t.ty }); vp.clamp(); s.renderer.viewMoved(); s.flush(); });
  const userScale = await S(page, () => window.__paintSession.renderer.vp.scale);
  await page.waitForTimeout(1200); // kayıt (görünüm dahil) yazılsın; sayfa kapanışındaki kayda güvenme
  await page.reload();
  await playReady(page, 20000);
  await page.waitForTimeout(900);
  const p3 = await S(page, () => ({ scale: window.__paintSession.renderer.vp.scale, active: window.__paintSession.board.activeSection, painted: window.__paintSession.board.paintedCount }));
  check('v0.8.1 Yeniden açılışta 2. bölümden devam; kullanıcının yakınlaştırması korunuyor, ilerleme kaybolmuyor', p3.active === 1 && Math.abs(p3.scale - userScale) / userScale < 0.05 && p3.painted > 0, `${userScale.toFixed(1)} → ${p3.scale.toFixed(1)} · ${p3.painted} hücre`);

  // B) Boyama araçları telefonda: 390 px'te ikon + metin, etkin araç belirgin, görünüm denetimleri çakışmıyor
  await page.goto(`${BASE}/#/boya/n-dostlar-tavsan`);
  await page.waitForFunction(() => window.__paintSession);
  await page.waitForTimeout(400);
  const tools = await page.evaluate(() => {
    const lbls = [...document.querySelectorAll('.mode-toggle .lbl')].map((e) => e.getBoundingClientRect().width);
    const on = document.querySelector('.mode-toggle button.on'), off = document.querySelector('.mode-toggle button:not(.on)');
    const bg = (e) => getComputedStyle(e).backgroundColor;
    const rect = (e) => e.getBoundingClientRect();
    const zs = [...document.querySelectorAll('.float-ctrl .icon-btn')].map(rect);
    const dock = rect(document.querySelector('.palette-dock'));
    const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    let clash = false;
    for (let i = 0; i < zs.length; i++) { if (zs[i].bottom > dock.top) clash = true; for (let j = i + 1; j < zs.length; j++) if (overlap(zs[i], zs[j])) clash = true; }
    const sw = [...document.querySelectorAll('.swatch')].map(rect);
    return { lbls, distinct: bg(on) !== bg(off), clash, swatchMin: Math.min(...sw.map((r) => Math.min(r.width, r.height))), htmlOverflow: getComputedStyle(document.documentElement).overflow };
  });
  check('v0.8.1 Boyama (390 px): Dokun/Boya ikon + metin, etkin araç ayrışıyor, renk hedefleri ≥ 56 px, yakınlaştırma denetimleri çakışmıyor, sayfa kaydırması kapalı', tools.lbls.every((w) => w > 20) && tools.distinct && !tools.clash && tools.swatchMin >= 56 && tools.htmlOverflow === 'hidden', JSON.stringify(tools));
  await ctx.close();
}
{
  // C) 320 px: etiketler sığmayınca yalnız ikon, düğmeler yine ≥ 44 px
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/#/boya/n-dostlar-tavsan`); await page.waitForFunction(() => window.__paintSession);
  const n = await page.evaluate(() => ({ lbl: [...document.querySelectorAll('.mode-toggle .lbl')].map((e) => e.getBoundingClientRect().width), btn: [...document.querySelectorAll('.mode-toggle button')].map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)), sw: document.documentElement.scrollWidth }));
  check('v0.8.1 Boyama (320 px): yalnız ikon, düğmeler ≥ 44 px, taşma yok', n.lbl.every((w) => w === 0) && n.btn.every((x) => x >= 44) && n.sw <= 320, JSON.stringify(n));
  await ctx.close();
}
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  await page.goto(BASE); await page.waitForSelector('.worlds');
  // D) Keşfet: arama + tek filtre satırı; durum ve sıralama alt panelde; etkin filtre satırda kaldırılabilir
  await page.goto(`${BASE}/#/kesfet`); await page.waitForSelector('.library .tcard');
  const head = await page.evaluate(() => ({ tools: document.querySelector('.lib-tools').getBoundingClientRect().height, rows: document.querySelectorAll('.lib-tools .chips').length, firstSection: document.querySelector('.library .section-head').getBoundingClientRect().top }));
  check('v0.8.1 Keşfet: arama + tek filtre satırı (filtre alanı ≤ 110 px, ilk kategori ekranın üst yarısında)', head.rows === 1 && head.tools <= 110 && head.firstSection < 260, JSON.stringify(head));
  await sheetFilter(page, 'Durum', 'Başlanmamış');
  const activeChip = await page.locator('.lib-row .chip.active-filter').allTextContents();
  const nNew = await page.locator('.tcard').count();
  await sheetFilter(page, 'Sırala', 'Ada göre');
  const firstTitles = await page.locator('.library .section').first().locator('.tcard b').allTextContents();
  const sorted = [...firstTitles].sort((a, b) => a.localeCompare(b, 'tr'));
  await page.click('.lib-row .chip.active-filter:has-text("Başlanmamış")');
  const after = { chips: await page.locator('.lib-row .chip.active-filter').allTextContents(), more: await page.locator('.library .section-head .more').count() };
  check('v0.8.1 Keşfet: durum ve sıralama alt panelde çalışıyor; etkin filtre satırda görünüyor ve dokununca kalkıyor', activeChip.includes('Başlanmamış') && nNew > 0 && JSON.stringify(firstTitles) === JSON.stringify(sorted) && !after.chips.includes('Başlanmamış') && after.more > 0, `${nNew} başlanmamış · ${firstTitles.slice(0, 3).join(', ')} · sonra ${JSON.stringify(after)}`);
  await sheetFilter(page, 'Sırala', 'Önerilen');

  // E) Atölye: alt çubuk içeriği kapatmıyor (zorluk listesinin sonuna kadar), klavye açıkken gizleniyor
  await page.goto(`${BASE}/#/atolye`); await page.waitForSelector('text=Fotoğraf seç');
  await page.setInputFiles('input[aria-label="Fotoğraf dosyası"]', 'content-src/test-images/chelsea.png');
  await page.waitForSelector('.crop-box');
  await page.click('.wizard-foot .btn.primary'); await page.click('.wizard-foot .btn.primary');
  await page.waitForSelector('.level-list');
  const lv = await page.evaluate(async () => {
    window.scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 200));
    const last = [...document.querySelectorAll('.level')].pop().getBoundingClientRect();
    const foot = document.querySelector('.wizard-foot').getBoundingClientRect();
    return { lastBottom: Math.round(last.bottom), footTop: Math.round(foot.top), timesOk: [...document.querySelectorAll('.level .time')].every((e) => e.getBoundingClientRect().width > 0) };
  });
  check('v0.8.1 Atölye zorluk: son seçenek alt çubuğun üstünde kalıyor (içerik arkasına girmiyor)', lv.lastBottom <= lv.footTop && lv.timesOk, JSON.stringify(lv));
  await page.click('.wizard-foot .btn.primary');
  await page.waitForSelector('#ws-title');
  await page.focus('#ws-title');
  await page.waitForTimeout(150);
  const footWhileTyping = await page.locator('.wizard-foot').count();
  await page.evaluate(() => document.activeElement.blur());
  await page.waitForTimeout(150);
  check('v0.8.1 Atölye: metin alanı odaktayken (klavye) alt çubuk gizli, sonra geri geliyor', footWhileTyping === 0 && (await page.locator('.wizard-foot').count()) === 1);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// 16) v0.8.2 — Aşama 2: iPad/tablet düzeni, otomatik palet, yön değişimi
// ---------------------------------------------------------------------------
{
  const tab = async (w, h, settings) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, userAgent: devices['iPad Pro 11'].userAgent });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => check('Sayfa hatası yok', false, e.message));
    await page.goto(BASE); await page.waitForSelector('.worlds');
    if (settings) {
      await page.evaluate(async (st) => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(st, 'settings'); tx.oncomplete = ok; }); d.close(); }, settings);
      await page.reload(); await page.waitForSelector('.worlds');
    }
    return { ctx, page };
  };
  const paintInfo = (page) => page.evaluate(() => { const c = document.querySelector('.canvas-wrap').getBoundingClientRect(); const s = window.__paintSession; return { cls: document.querySelector('.paint').className, cw: Math.round(c.width), ch: Math.round(c.height), fit: +s.renderer.vp.fitScale().toFixed(2), painted: s.board.paintedCount }; });
  // A) Yeni kullanıcı (ayar kaydı yok), yatay iPad, kare eser: palet otomatik olarak yanda, tuval daha büyük
  {
    const { ctx, page } = await tab(1194, 834);
    await openAny(page, 'n-romantik-kalpli-balon');
    const a = await paintInfo(page);
    const bottomFit = Math.min(1194 - 32, 834 - 64 - 150 - 32) / 16;
    check('v0.8.2 Yatay iPad, yeni kullanıcı: palet otomatik yanda; kare eser alttaki palete göre ≥ %15 büyük', a.cls.includes('side-right') && a.fit >= bottomFit * 1.15, `${a.cls} · ${a.fit} px/hücre (alt palette ~${bottomFit.toFixed(1)})`);
    // Yön değişimi: dikeye dönünce palet alta geçer, eser görünür kalır, ilerleme aynı
    // Tablette varsayılan yöntem "Boya" (fırça): bir hücreyi doğrudan boya
    await S(page, () => { const s = window.__paintSession, b = s.board; const i = b.cells.findIndex((v, k) => b.isPaintable(k)); s.select(b.cells[i]); b.beginStroke(); b.tryPaint(i, b.cells[i]); b.endStroke(); });
    await page.waitForTimeout(300);
    const before = await paintInfo(page);
    await page.setViewportSize({ width: 834, height: 1194 }); await page.waitForTimeout(700);
    const b = await paintInfo(page);
    const vis = await S(page, () => { const s = window.__paintSession, vp = s.renderer.vp; const x0 = vp.tx, y0 = vp.ty, x1 = vp.tx + s.board.w * vp.scale, y1 = vp.ty + s.board.h * vp.scale; return x1 > 0 && y1 > 0 && x0 < vp.viewW && y0 < vp.viewH; });
    check('v0.8.2 Yön değişimi (yatay → dikey): palet alta geçiyor, eser görünür, ilerleme korunuyor', b.cls.includes('side-bottom') && vis && b.painted === before.painted && b.painted > 0, `${b.cls} · ${b.cw}×${b.ch} · görünür=${vis} · ${before.painted}→${b.painted}`);
    await ctx.close();
  }
  // B) Kayıtlı "Alt" tercihi (eski kullanıcı) korunur
  {
    const { ctx, page } = await tab(1194, 834, { theme: 'light', paletteSide: 'bottom' });
    await openAny(page, 'n-romantik-kalpli-balon');
    const a = await paintInfo(page);
    const st = await page.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); return new Promise((ok) => { const q = d.transaction('kv').objectStore('kv').get('settings'); q.onsuccess = () => { d.close(); ok(q.result); }; }); });
    check('v0.8.2 Kayıtlı "Alt" tercihi korunuyor (tahminle değiştirilmiyor)', a.cls.includes('side-bottom') && st.paletteSide === 'bottom');
    await ctx.close();
  }
  // C) Tablet düzenleri: ana sayfa iki sütun, Keşfet arama + filtre tek satır ve genişliğe göre sütun
  {
    const { ctx, page } = await tab(1366, 1024);
    await page.goto(`${BASE}/#/`); await page.waitForTimeout(500);
    const home = await page.evaluate(() => { const m = document.querySelector('.home-main').getBoundingClientRect(), s = document.querySelector('.home-side').getBoundingClientRect(); return { sideBySide: s.left > m.right - 1 && Math.abs(s.top - m.top) < 80, used: (s.right - m.left) / innerWidth }; });
    await page.goto(`${BASE}/#/kesfet`); await page.waitForSelector('.library .tcard');
    const lib = await page.evaluate(() => { const sb = document.querySelector('.lib-tools .searchbar').getBoundingClientRect(), row = document.querySelector('.lib-tools .lib-row').getBoundingClientRect(); const g = document.querySelector('.library .grid-cards'); return { oneLine: Math.abs(sb.top - row.top) < 10, cols: getComputedStyle(g).gridTemplateColumns.split(' ').length }; });
    check('v0.8.2 1366 px: ana sayfa iki sütun (ekranın ≥ %85\'i kullanılıyor), Keşfet arama + filtre tek satır, 6 sütun', home.sideBySide && home.used >= 0.85 && lib.oneLine && lib.cols === 6, JSON.stringify({ home, lib }));
    await ctx.close();
  }
  {
    const { ctx, page } = await tab(834, 1194);
    await page.goto(`${BASE}/#/kesfet`); await page.waitForSelector('.library .tcard');
    const cols = await page.evaluate(() => getComputedStyle(document.querySelector('.library .grid-cards')).gridTemplateColumns.split(' ').length);
    await page.goto(`${BASE}/#/boya/n-romantik-kalpli-balon`); await page.waitForFunction(() => window.__paintSession);
    const p = await paintInfo(page);
    check('v0.8.2 Dikey iPad (834 px): Keşfet 3–4 sütun; kare eserde palet altta (eser orada daha büyük)', cols >= 3 && cols <= 4 && p.cls.includes('side-bottom'), `${cols} sütun · ${p.cls}`);
    await ctx.close();
  }
}

// ---------------------------------------------------------------------------
// 17) v0.8.2 G3 — Yolculuğum grafikleri: yalnız günü kayıtlı veri, değerler defterle birebir
// ---------------------------------------------------------------------------
{
  const NOW = new Date('2026-12-10T19:00:00').getTime();
  const key = (back) => { const d = new Date(NOW - back * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const seed = async (page, j) => {
    await page.evaluate(async (j) => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ ...j, migratedAt: 1 }, 'journey'); tx.oncomplete = ok; }); d.close(); }, j);
    await page.goto(`${BASE}/#/yolculuk`); await page.reload(); await page.waitForSelector('.week-hero');
  };
  const base = () => ({ v: 1, tp: {}, days: {}, legacySec: 0, badges: {}, goals: { on: false }, goalHits: {}, dailyDone: [] });
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  await page.clock.setFixedTime(new Date(NOW));
  await page.goto(BASE); await page.waitForTimeout(800);
  // Boş defter: büyük boş kutu yerine kısa açıklama; eğilim yok
  await seed(page, base());
  const empty = await page.evaluate(() => ({ notes: document.querySelectorAll('.chart-empty').length, bars: document.querySelectorAll('.b7').length, trend: !!document.querySelector('.bars8'), hero: document.querySelector('.wh-v').textContent }));
  check('v0.8.2 Yolculuğum boş defter: 7 ve 30 gün için kısa açıklama, grafik ve eğilim yok', empty.notes === 2 && empty.bars === 0 && !empty.trend && empty.hero === '0 dk', JSON.stringify(empty));
  // 10 gün veri (+ eski, günü bilinmeyen 57 dk): çubuk ve takvim değerleri defterle birebir
  const j = base();
  for (let i = 0; i < 10; i++) j.days[key(i)] = { c: (i + 1) * 11, s: (i + 1) * 120, d: i === 0 ? 1 : 0, on: 1 };
  j.legacySec = 3420;
  await seed(page, j);
  const v = await page.evaluate(() => ({
    bars: [...document.querySelectorAll('.b7')].map((b) => b.getAttribute('aria-label')),
    heat: [...document.querySelectorAll('.hc:not(.out)')].filter((c) => !c.closest('.heat-legend')).map((c) => c.className.match(/l(\d)/)[1]),
    aside: document.querySelector('.heat')?.getAttribute('aria-label'),
    trend: document.querySelectorAll('.b8').length,
    legacy: [...document.querySelectorAll('.journey-note')].some((n) => n.textContent.includes('57 dk')),
  }));
  const want = Array.from({ length: 7 }, (_, k) => 6 - k).map((i) => `${(i + 1) * 2} dk · ${(i + 1) * 11} hücre`);
  check('v0.8.2 Son 7 gün çubukları defterle birebir (dakika ve hücre)', v.bars.length === 7 && v.bars.every((t, k) => t.includes(want[k])), v.bars[6]);
  const active = v.heat.filter((l) => l !== '0').length;
  check('v0.8.2 Son 30 gün: yalnız 10 kayıtlı gün renkli, kayıtsız günler boş; en yoğun gün en koyu', v.heat.length === 30 && active === 10 && v.heat[20] === '4' && v.aside.includes('10 gün') && v.aside.includes('1 sa 50 dk') && v.aside.includes('605 hücre'), `${active} renkli · ${v.aside}`);
  check('v0.8.2 Eski (günü bilinmeyen) süre grafiklere dağıtılmıyor, notla açıklanıyor; 2 hafta veriyle eğilim görünüyor', v.legacy && !v.aside.includes('2 sa 47') && v.trend === 8);
  // Çubuğa dokununca o günün değeri
  await page.click('.b7:nth-child(3)');
  const cap = await page.locator('.chart-card .chart-cap').first().textContent();
  check('v0.8.2 Çubuğa dokununca o günün değerleri yazıyor', cap.includes('10 dk') && cap.includes('55 hücre'), cap);
  // Tek hafta: eğilim gösterilmez
  const one = base(); one.days[key(0)] = { c: 5, s: 60, d: 0, on: 1 };
  await seed(page, one);
  check('v0.8.2 Tek haftalık veride haftalık eğilim gösterilmiyor', (await page.locator('.bars8').count()) === 0);
  await ctx.close();
  // 320 px: grafiklerde yatay taşma yok
  const n = await newCtx({ ...devices['iPhone SE'], viewport: { width: 320, height: 640 } });
  await n.page.clock.setFixedTime(new Date(NOW));
  await n.page.goto(BASE); await n.page.waitForTimeout(800);
  await seed(n.page, j);
  const ov = await n.page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check('v0.8.2 Yolculuğum 320 px: yatay taşma yok', ov[0] <= ov[1], ov.join(' / '));
  await n.ctx.close();
}

// ---------------------------------------------------------------------------
// 18) v0.8.2 G4 — hareket: aşağı sürükleyerek kapanan alt panel, geçiş yönü, Hareketi Azalt, akıcılık
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const cdp = await ctx.newCDPSession(page);
  const touch = async (pts) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
    for (const p of pts.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const path = (x, y0, y1, n = 12) => Array.from({ length: n + 1 }, (_, i) => ({ x, y: y0 + ((y1 - y0) * i) / n }));
  const openSheet = async () => { await page.click('.filter-btn'); await page.waitForSelector('.sheet'); await page.waitForTimeout(400); };
  await page.goto(`${BASE}/#/kesfet`); await page.waitForSelector('.library .tcard');
  // Yön: ileri / geri / sekme
  await page.click('.tabbar button:has-text("Atölye")'); await page.waitForTimeout(100);
  const navTab = await page.evaluate(() => document.documentElement.dataset.nav);
  await page.goto(`${BASE}/#/kesfet`); await page.waitForSelector('.library .tcard');
  await page.click('.library .tcard'); await page.waitForTimeout(100);
  const navFwd = await page.evaluate(() => document.documentElement.dataset.nav);
  await page.goBack(); await page.waitForSelector('.library .tcard');
  const navBack = await page.evaluate(() => document.documentElement.dataset.nav);
  check('v0.8.2 Geçiş yönü: sekme yalnız saydamlık, ileri sağdan, geri soldan', navTab === 'tab' && navFwd === 'fwd' && navBack === 'back', `${navTab}/${navFwd}/${navBack}`);
  // Aşağı sürükle → kapanır
  await openSheet();
  let box = await page.locator('.sheet').boundingBox();
  await touch(path(box.x + box.width / 2, box.y + 20, box.y + 320));
  await page.waitForTimeout(400);
  const closed = (await page.locator('.sheet').count()) === 0;
  // Kısa sürükleme → yerine döner
  await openSheet();
  box = await page.locator('.sheet').boundingBox();
  await touch(path(box.x + box.width / 2, box.y + 20, box.y + 50, 4));
  await page.waitForTimeout(400);
  const back1 = await page.evaluate(() => { const s = document.querySelector('.sheet'); return s ? getComputedStyle(s).transform : 'yok'; });
  check('v0.8.2 Alt panel aşağı sürükleyince kapanıyor; kısa sürüklemede yerine dönüyor', closed && (back1 === 'none' || back1 === 'matrix(1, 0, 0, 1, 0, 0)'), `kapandı=${closed} · ${back1}`);
  // İçerik kaydırılmışken aşağı hareket paneli kapatmaz, içeriği kaydırır; yukarı hareket de kaydırır
  const scrollable = await page.evaluate(() => { const s = document.querySelector('.sheet'); s.scrollTop = 160; return s.scrollHeight > s.clientHeight && s.scrollTop > 0; });
  box = await page.locator('.sheet').boundingBox();
  await touch(path(box.x + box.width / 2, box.y + box.height / 2 - 60, box.y + box.height / 2 + 60, 8));
  await page.waitForTimeout(400);
  const afterScroll = await page.evaluate(() => { const s = document.querySelector('.sheet'); return s ? { open: true, top: s.scrollTop, tf: getComputedStyle(s).transform } : { open: false }; });
  check('v0.8.2 Kaydırılmış alt panelde aşağı hareket kaydırır, paneli kapatmaz (kaydırmayla çakışma yok)', !scrollable || (afterScroll.open && afterScroll.top < 160 && (afterScroll.tf === 'none' || afterScroll.tf.endsWith(', 0)'))), JSON.stringify({ scrollable, ...afterScroll }));
  // Akıcılık: 4× CPU yavaşlatmada ekran geçişi sırasında kare aralığı
  await page.keyboard.press('Escape');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const gaps = [];
  for (const [from, to] of [['ayarlar', 'yolculuk'], ['yolculuk', 'ayarlar'], ['galeri', 'ayarlar']]) {
    await page.goto(`${BASE}/#/${from}`); await page.waitForSelector('.page'); await page.waitForTimeout(800);
    gaps.push(await page.evaluate(async (to) => {
      location.hash = '#/' + to;
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));   // yeni ekran çizildi
      let last = performance.now(), max = 0; const t0 = last;
      await new Promise((ok) => { const f = (t) => { max = Math.max(max, t - last); last = t; if (t - t0 < 320) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); });
      return Math.round(max);
    }, to));
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  check('v0.8.2 4× CPU yavaşlatmada geçiş animasyonu sırasında kare aralığı < 50 ms', Math.max(...gaps) < 50, gaps.join(' / ') + ' ms');
  await ctx.close();
  // Hareketi Azalt: bütün geçiş ve animasyon süreleri 0
  const r = await newCtx(devices['iPhone 13'], { reducedMotion: 'reduce' });
  await r.page.goto(`${BASE}/#/kesfet`); await r.page.waitForSelector('.library .tcard');
  await r.page.click('.filter-btn'); await r.page.waitForSelector('.sheet');
  const dur = await r.page.evaluate(() => {
    const ms = (v) => Math.max(...v.split(',').map((x) => parseFloat(x) * (x.trim().endsWith('ms') ? 1 : 1000)));
    const q = (sel) => { const e = document.querySelector(sel); if (!e) return 0; const cs = getComputedStyle(e); return Math.max(ms(cs.animationDuration), ms(cs.transitionDuration), ms(cs.animationDelay)); };
    return { page: q('.page'), sheet: q('.sheet'), scrim: q('.sheet-scrim'), chip: q('.chip'), bar: q('.bar i'), card: q('.tcard') };
  });
  check('v0.8.2 Hareketi Azalt: sayfa, alt panel, çip, kart ve çubuk geçişleri 0 ms', Object.values(dur).every((v) => v <= 0.02), JSON.stringify(dur));
  await r.ctx.close();
}

// ---------------------------------------------------------------------------
// 19) v0.8.2 G5 — erişilebilirlik: kontrast (iki tema), erişilebilir adlar, odak, metin %130
// ---------------------------------------------------------------------------
{
  const A11Y_ROUTES = ['', 'kesfet', 'dunya/color', 'mini', 'takvim', 'surprizler', 'hazirla', 'galeri', 'yolculuk', 'ayarlar', 'atolye', 'boya/n-romantik-kalpli-balon', 'boya/m-baykus', 'boya/k-c-4237909'];
  const audit = await runAudit(browser, BASE, { log: () => {} });
  const bad = Object.entries(audit.report).flatMap(([k, r]) => [...r.fails.map((f) => `${k} ${f.sel} ${f.ratio}`), ...r.ui.map((f) => `${k} ${f.kind} ${f.sel} ${f.ratio}`)]);
  check('v0.8.2 Kontrast: iki temada bütün ekranlarda metin ≥ 4.5:1 (büyük 3:1), simge/seçili durum/odak ≥ 3:1', bad.length === 0, bad.length ? bad.slice(0, 4).join(' | ') : `hale ile okunan palet numarası ${audit.halo}, degrade zeminli metin ${audit.unknown} (gözle denetlendi)`);
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  // Erişilebilir ad: her düğme, bağlantı, alan ve seçim kutusu adlandırılmış
  const unnamed = [];
  for (const r of A11Y_ROUTES) {
    await page.goto(`${BASE}/#/${r}`); await page.waitForTimeout(1100);
    if (r.startsWith('boya/k-')) { const b = page.locator('text=Bölüm Bölüm Boya'); if (await b.count()) { await b.click(); await page.waitForTimeout(1500); } }
    unnamed.push(...(await page.evaluate((r) => [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=radio], [role=option], [role=progressbar]')].filter((el) => {
      if (el.closest('[aria-hidden="true"]') || el.hidden || (el.type === 'file')) return false;
      const lab = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title') || (el.labels && el.labels.length) || el.textContent.trim() || el.querySelector('img[alt]:not([alt=""])');
      return !lab;
    }).map((el) => `${r || 'ana'}:${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`), r)));
  }
  check('v0.8.2 Ekran okuyucu: bütün düğme, bağlantı, alan ve ilerleme göstergeleri adlandırılmış', unnamed.length === 0, unnamed.slice(0, 5).join(', '));
  // Odak: alt panel açılınca odak içeri taşınır, Tab içeride döner, Esc ile kapanır ve odak açan düğmeye döner
  await page.goto(`${BASE}/#/kesfet`); await page.waitForSelector('.filter-btn');
  await page.focus('.filter-btn'); await page.keyboard.press('Enter'); await page.waitForSelector('.sheet');
  const inside = [];
  for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); inside.push(await page.evaluate(() => !!document.activeElement.closest('.sheet'))); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const back = await page.evaluate(() => ({ closed: !document.querySelector('.sheet'), focus: document.activeElement.classList.contains('filter-btn') }));
  check('v0.8.2 Odak: alt panelde Tab içeride döner (40 adım), Esc kapatır, odak açan düğmeye döner', inside.every(Boolean) && back.closed && back.focus, JSON.stringify(back));
  // Pencere (Ayarlar → sıfırla): odak içeride, Esc ile kapanır, odak geri döner
  await page.goto(`${BASE}/#/ayarlar`); await page.waitForSelector('.danger-zone .btn.danger');
  await page.focus('.danger-zone .btn.danger'); await page.keyboard.press('Enter'); await page.waitForSelector('.modal');
  const inModal = await page.evaluate(() => !!document.activeElement.closest('.modal'));
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  const stillIn = await page.evaluate(() => !!document.activeElement.closest('.modal'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const mBack = await page.evaluate(() => ({ closed: !document.querySelector('.modal'), focus: document.activeElement.matches('.danger-zone .btn.danger') }));
  check('v0.8.2 Odak: onay penceresinde odak içeride kalır, Esc kapatır, odak geri döner', inModal && stillIn && mBack.closed && mBack.focus, JSON.stringify({ inModal, stillIn, ...mBack }));
  // Görünür odak halkası (klavye)
  await page.goto(`${BASE}/#/`); await page.waitForTimeout(800);
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => { const cs = getComputedStyle(document.activeElement); return { tag: document.activeElement.tagName, style: cs.outlineStyle, w: parseFloat(cs.outlineWidth) }; });
  check('v0.8.2 Klavye odağında görünür halka (≥ 2 px)', ring.style !== 'none' && ring.w >= 2, JSON.stringify(ring));
  await ctx.close();
  // Metin %130: taşma ve kesilme yok (320 ve 390 px)
  const over = [];
  for (const dev of [devices['iPhone 13'], { ...devices['iPhone SE'], viewport: { width: 320, height: 640 } }]) {
    const t = await newCtx(dev);
    await t.page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '130%'; }); });
    for (const r of A11Y_ROUTES) {
      await t.page.goto(`${BASE}/#/${r}`); await t.page.waitForTimeout(1100);
      over.push(...(await t.page.evaluate(([r, w]) => [...document.querySelectorAll('body *')].filter((el) => {
        const rc = el.getBoundingClientRect(), cs = getComputedStyle(el);
        if (!rc.width || cs.visibility === 'hidden' || el.closest('.hscroll, .chips, .palette, .lib-row, canvas, .canvas-wrap')) return false;
        return rc.right > innerWidth + 1 || (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis');
      }).slice(0, 2).map((el) => `${w}:${r || 'ana'}:${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`), [r, dev.viewport.width])));
    }
    await t.ctx.close();
  }
  check('v0.8.2 Metin %130 (320 ve 390 px): 14 ekranda yatay taşma ve kesilme yok', over.length === 0, over.slice(0, 5).join(', '));
}

// ---------------------------------------------------------------------------
// 20) v0.9.0 — Ocak 2027 içeriği; hazırlanmamış ay (Şubat); önceden atanmış gün değişmez
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  const git = async (iso) => {
    await page.clock.setFixedTime(new Date(iso)); await page.goto(`${BASE}/#/takvim`); await page.reload();
    await page.waitForSelector('.today-card'); await page.waitForTimeout(400);
    return page.evaluate(() => ({ ad: document.querySelector('.today-card b').textContent, not: document.querySelector('.cal-note')?.textContent ?? '', gelecek: [...document.querySelectorAll('.month-block .day.future')].map((d) => (d.getAttribute('aria-label') ?? '') + d.textContent).join(' '), n: document.querySelectorAll('.month-block .day.future').length, q: !!document.querySelector('.today-card .q') }));
  };
  const ocak = ALL_META.filter((t) => t.id.startsWith('t-2027-01-'));
  const g3 = await git('2027-01-03T10:00:00');
  check('v0.9.0 3 Ocak: "Buz Çinisi"; gelecek 28 günün adı görünmüyor', g3.ad === 'Buz Çinisi' && g3.n === 28 && !ocak.slice(3).some((t) => g3.gelecek.includes(t.title)), `${g3.ad} · ${g3.n}`);
  await page.screenshot({ path: `${SHOTS}/v090-ocak-takvim.png`, fullPage: true });
  const g31 = await git('2027-01-31T10:00:00');
  check('v0.9.0 31 Ocak: "Hayat Ağacı", not yok', g31.ad === 'Hayat Ağacı' && g31.n === 0 && !/henüz hazırlanmadı/.test(g31.not), g31.ad);
  // Hazırlanmamış ay (Ocak'tan taşındı): not görünür, koleksiyondan seçim önizleme kuralına uyar
  const sub = await git('2027-02-01T10:00:00');
  const subId = (await journeyOf(page)).cal.assign['2027-02-01'], subT = ALL_META.find((t) => t.id === subId), surpriz = SURPRISE.has(subId);
  check('v0.6.1 Şubat 2027: içerik hazır değil notu; koleksiyondan seçim önizleme kuralına uyuyor', /henüz hazırlanmadı/.test(sub.not) && !!subT && !subT.calendarDay && (surpriz ? sub.q && sub.ad !== subT.title : !sub.q && sub.ad === subT.title), `${subId} · ${sub.ad}`);
  await ctx.close();
  // Gün numarası çizimin üstüne binmez, çizim karttan taşmaz (320/390 px, iki tema); çevrimdışı bildirimi başlığı örtmez
  const cak = [];
  for (const w of [320, 390]) for (const tema of ['light', 'dark']) {
    const n = await newCtx({ ...devices['iPhone 13'], viewport: { width: w, height: 844 }, colorScheme: tema });
    await n.page.clock.setFixedTime(new Date('2027-01-31T10:00:00')); await n.page.goto(`${BASE}/#/takvim`); await n.page.waitForSelector('.month-block .day');
    const bil = await n.page.waitForSelector('.toast-top', { timeout: 15000 }).then(() => n.page.evaluate(() => document.querySelector('.toast-top').getBoundingClientRect().top > document.querySelector('.month-head').getBoundingClientRect().top), () => null);
    if (bil === false) cak.push(`${w} bildirim başlığın üstünde`);
    await n.page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; })); await n.page.waitForTimeout(900);
    cak.push(...(await n.page.evaluate((w) => [...document.querySelectorAll('.day')].filter((d) => { const i = d.querySelector('.thumb img'); if (!i) return false; const g = document.createRange(); g.selectNodeContents(d.querySelector('.dnum')); const a = g.getBoundingClientRect(), t = i.getBoundingClientRect(), k = d.getBoundingClientRect(); return (t.top < a.bottom - 3 && t.left < a.right) || t.bottom > k.bottom - 4; }).map((d) => `${w}:${d.querySelector('.dnum').textContent}`), w)));
    await n.ctx.close();
  }
  check('v0.9.0 Takvim kartı: numara çizime binmiyor, çizim taşmıyor; bildirim başlığı örtmüyor (320/390 px, açık/koyu)', cak.length === 0, cak.slice(0, 8).join(', '));
  // Ocak içeriği gelmeden yedek eser atanmış gün: atama korunur
  const b = await newCtx(devices['iPhone 13']);
  await b.page.clock.setFixedTime(new Date('2027-01-01T10:00:00')); await b.page.goto(`${BASE}/#/takvim`); await b.page.waitForSelector('.today-card');
  await b.page.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); }); await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'), k = tx.objectStore('kv'), c = k.openCursor(); c.onsuccess = () => { const u = c.result; if (!u) return; if (u.value?.assign) u.update({ ...u.value, assign: { ...u.value.assign, '2027-01-01': 'k-m-3382147' } }); u.continue(); }; tx.oncomplete = ok; }); d.close(); });
  await b.page.reload(); await b.page.waitForSelector('.today-card'); await b.page.waitForTimeout(400);
  const kal = (await journeyOf(b.page)).cal.assign['2027-01-01'], kalAd = await b.page.locator('.today-card b').textContent();
  check('v0.9.0 Önceden yedek eser atanmış 1 Ocak değişmiyor', kal === 'k-m-3382147' && kalAd !== 'Yılın İlk Sabahı', `${kal} · ${kalAd}`);
  await b.ctx.close();
}

// ---------------------------------------------------------------------------
// 21) v0.9.1 — "Denetle" takılmıyor: tarayıcının güncelleme isteği hiç sonuçlanmasa da
// ---------------------------------------------------------------------------
{
  const { ctx, page } = await newCtx(devices['iPhone 13']);
  await page.goto(`${BASE}/#/boya/n-dostlar-uyuyan-kedi`); await page.waitForFunction(() => window.__paintSession);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await S(page, () => { const s = window.__paintSession, b = s.board, i = b.cells.findIndex((c) => c !== 255); b.beginStroke(); b.tryPaint(i, b.cells[i]); b.endStroke(); return s.flush(); });
  await page.addInitScript(() => { ServiceWorkerRegistration.prototype.update = () => new Promise(() => {}); });
  const ayar = async () => { await page.goto(`${BASE}/#/ayarlar`); await page.reload(); await page.click('button:has-text("Denetle")'); };
  await ayar();
  const guncel = await page.waitForSelector('text=Uygulama güncel', { timeout: 25000 }).then(() => true, () => false);
  await page.route('**/surum.json*', (r) => r.fulfill({ json: { surum: '9.9.9' } }));
  await ayar();
  const takili = await page.waitForSelector('text=Yeni sürüm var ama inmedi', { timeout: 25000 }).then(() => true, () => false);
  check('v0.9.1 Güncelleme isteği yanıtsız kalsa da "Denetle" sonuç veriyor (güncel / takılan sürüm)', guncel && takili, `${guncel}/${takili}`);
  await page.evaluate(() => { window.__eski = 1; }); await page.click('button:has-text("Yenile")');
  await page.waitForFunction(() => !window.__eski && document.querySelector('.page'), null, { timeout: 15000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto(`${BASE}/#/boya/n-dostlar-uyuyan-kedi`); await page.waitForFunction(() => window.__paintSession); await page.waitForTimeout(500);
  const kalan = (await state(page)).painted;
  await page.unroute('**/surum.json*'); await page.route('**/surum.json*', (r) => r.abort());
  await ayar(); const hata = await page.waitForSelector('text=Denetlenemedi', { timeout: 25000 }).then(() => true, () => false);
  check('v0.9.1 "Yenile" sayfayı ağdan açıyor, boyama korunuyor; sunucuya ulaşılamazsa açık hata', kalan === 1 && hata, `${kalan} hücre · ${hata}`);
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} kontrol başarılı.`);
process.exit(failed.length ? 1 : 0);
