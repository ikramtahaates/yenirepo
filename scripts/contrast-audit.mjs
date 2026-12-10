/**
 * v0.8.2 G2/G5 — otomatik kontrast denetimi (açık ve koyu tema).
 *   node scripts/contrast-audit.mjs [adres] [--json çıktı.json]      (e2e bölüm 19 aynı işlevi çağırır)
 * Metin: görünür her metin öğesinin rengi ile gerçek zemini (üst öğelerin düz arka planları, yarı
 * saydamlar üst üste bindirilerek) — normal metin 4.5:1, büyük metin (≥ 24 px ya da ≥ 18.66 px kalın) 3:1.
 * Arayüz bileşenleri (3:1): simge rengi zeminine karşı, seçili çip/bölümlü düğme dolgusu çevresine
 * karşı, odak halkası sayfa zeminine karşı. Degrade/resim zeminli öğeler ölçülemez; ayrı sayılır
 * (gözle denetim). Devre dışı öğeler WCAG gereği eşik dışıdır. Boyama paletindeki numaralar eserin
 * kendi rengi üstündedir (değiştirilemez): eşiğe ulaşamayanlar zıt renkte haleyle okunur ve "hale"
 * olarak ayrıca raporlanır.
 */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium, devices } from './lib/pw.mjs';

export const ROUTES = ['', 'kesfet', 'dunya/color', 'dunya/monochrome', 'mini', 'takvim', 'surprizler', 'hazirla', 'galeri', 'yolculuk', 'ayarlar', 'atolye', 'boya/n-romantik-kalpli-balon', 'boya/m-baykus'];

/** Sayfadaki ölçüm (tarayıcıda çalışır). */
function measure() {
  // rgb()/rgba() ve color-mix sonucu "color(srgb r g b / a)" (0–1 ölçeği)
  const parse = (c) => {
    let m = c.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
    m = c.match(/color\(srgb ([^)]+)\)/);
    if (m) { const p = m[1].split(/[ /]+/).filter(Boolean).map(Number); return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 }; }
    return null;
  };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
  const pageBg = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
  const rgb = (c) => `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
  const desc = (el) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + (typeof el.className === 'object' && el.className.baseVal ? '.' + el.className.baseVal : '');
  /** Öğenin arkasındaki etkin zemin; degrade/resim görülürse null. `from`: ölçüme kendisi dahil mi. */
  const bgOf = (el, self = true) => {
    const layers = [];
    for (let a = self ? el : el.parentElement; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.backgroundImage && s.backgroundImage !== 'none' && !s.backgroundImage.startsWith('url("data:image/svg')) return null;
      const shadow = s.boxShadow.match(/inset 0px 0px 0px (\d{3,})px (rgba?\([^)]+\))/);
      if (shadow) layers.push(parse(shadow[2]));
      const c = parse(s.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    let bg = pageBg;
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return bg;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight * 3) return 0;
    let op = 1;
    for (let a = el; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden') return 0; op *= Number(s.opacity); }
    return op;
  };
  const fails = [], ui = [];
  let unknown = 0, halo = 0;
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!walker.currentNode.textContent.trim() || !el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest('[aria-hidden="true"], button:disabled, [disabled]')) continue;
    const op = visible(el);
    if (op < 0.05) continue;
    if (el.closest('.halo')) { halo++; continue; }
    const bg = bgOf(el);
    if (!bg) { unknown++; continue; }
    const cs = getComputedStyle(el);
    let fg = parse(cs.color);
    if (!fg) continue;
    fg = over({ ...fg, a: fg.a * op }, bg);
    const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
    const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
    const r = ratio(fg, bg);
    if (r < need) fails.push({ sel: desc(el), label: (el.textContent || '').trim().slice(0, 40), ratio: r, need, fg: cs.color, bg: rgb(bg) });
  }
  // Simgeler: düğme içindeki çizgi simgesi zeminine karşı ≥ 3:1
  for (const svg of document.querySelectorAll('button svg, a svg, .lead svg')) {
    const host = svg.closest('button, a, .lead');
    if (!host || host.disabled || host.closest('[aria-hidden="true"]')) continue;
    const op = visible(svg);
    if (op < 0.05) continue;
    const bg = bgOf(svg, false);   // simgenin hemen arkasındaki zemin (ör. sembol kağıdı)
    if (!bg) continue;
    const c = parse(getComputedStyle(svg).color);
    if (!c) continue;
    const r = ratio(over({ ...c, a: c.a * op }, bg), bg);
    if (r < 3) ui.push({ kind: 'simge', sel: desc(host), label: host.getAttribute('aria-label') || host.textContent.trim().slice(0, 30), ratio: r });
  }
  // Seçili durum: dolgu çevresinden ayrışmalı (≥ 3:1) ya da seçim metin rengiyle de belirtilmeli (≥ 3:1)
  for (const on of document.querySelectorAll('.segmented button.on, .chip.on, .chip[aria-checked="true"]')) {
    if (visible(on) < 0.05) continue;
    const bg = bgOf(on), around = bgOf(on, false);
    if (!bg || !around) continue;
    const fill = ratio(bg, around);
    const offBtn = [...on.parentElement.children].find((x) => x !== on && !x.classList.contains('on'));
    const txt = offBtn ? ratio(parse(getComputedStyle(on).color), parse(getComputedStyle(offBtn).color) || bg) : 0;
    // İnce halka (inset gölge) seçimi gösteriyorsa: halka hem kapsülden hem çevresinden ≥ 3:1 ayrışmalı
    const rings = [...getComputedStyle(on).boxShadow.matchAll(/(rgba?\([^)]+\)|color\([^)]+\)) 0px 0px 0px ([\d.]+)px inset/g)].map((m) => parse(m[1])).filter(Boolean);
    const ring = Math.max(0, ...rings.map((c) => Math.min(ratio(over(c, bg), bg), ratio(over(c, around), around))));
    if (fill < 3 && txt < 3 && ring < 3) ui.push({ kind: 'seçili', sel: desc(on), label: on.textContent.trim().slice(0, 30), ratio: Math.max(fill, txt) });
  }
  // Odak halkası (vurgu rengi) sayfa zeminine karşı
  const ring = getComputedStyle(document.documentElement).getPropertyValue('--accent-ref').trim();
  const probe = document.createElement('i'); probe.style.color = ring; document.body.appendChild(probe);
  const rc = parse(getComputedStyle(probe).color); probe.remove();
  const ringRatio = rc ? ratio(rc, pageBg) : 0;
  if (ringRatio < 3) ui.push({ kind: 'odak', sel: ':focus-visible', label: ring, ratio: ringRatio });
  return { fails, ui, unknown, halo };
}

/** İki temada bütün ekranları denetler. */
export async function runAudit(browser, base, { routes = ROUTES, log = console.log } = {}) {
  const report = {};
  let fails = 0, ui = 0, halo = 0, unknown = 0;
  for (const theme of ['light', 'dark']) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: theme });
    const page = await ctx.newPage();
    await page.goto(base);
    await page.waitForTimeout(1200);
    await page.evaluate(async (theme) => {
      const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
      await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'); const s = tx.objectStore('kv'); const g = s.get('settings'); g.onsuccess = () => s.put({ ...(g.result ?? {}), theme }, 'settings'); tx.oncomplete = ok; });
      d.close();
    }, theme);
    for (const route of routes) {
      await page.goto(`${base}/#/${route}`);
      await page.waitForTimeout(1300);
      const res = await page.evaluate(measure);
      report[`${theme}:${route || 'ana'}`] = res;
      fails += res.fails.length; ui += res.ui.length; halo += res.halo; unknown += res.unknown;
      const bad = res.fails.length + res.ui.length;
      log(`${bad ? '❌' : '✅'} ${theme === 'dark' ? 'koyu' : 'açık'} · ${route || 'ana sayfa'} — metin ${res.fails.length}, bileşen ${res.ui.length}${res.halo ? `, hale ${res.halo}` : ''}${res.unknown ? `, degrade zemin ${res.unknown} (gözle)` : ''}`);
      for (const f of res.fails) log(`    metin ${f.ratio}:1 < ${f.need} ${f.sel} "${f.label}" ${f.fg} / ${f.bg}`);
      for (const f of res.ui) log(`    ${f.kind} ${f.ratio}:1 < 3 ${f.sel} "${f.label}"`);
    }
    await ctx.close();
  }
  return { report, fails, ui, halo, unknown };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const BASE = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'http://localhost:4173';
  const ji = process.argv.indexOf('--json');
  const browser = await chromium.launch();
  const r = await runAudit(browser, BASE);
  await browser.close();
  if (ji > 0) writeFileSync(process.argv[ji + 1], JSON.stringify(r.report, null, 1));
  console.log(`\nDüşük kontrast: metin ${r.fails}, arayüz bileşeni ${r.ui}; haleyle okunan palet numarası ${r.halo}; degrade zeminli (gözle) ${r.unknown}`);
  process.exit(r.fails + r.ui ? 1 : 0);
}
