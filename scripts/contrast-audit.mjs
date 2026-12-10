/**
 * v0.8.2 G2/G5 — otomatik kontrast denetimi (açık ve koyu tema).
 *   node scripts/contrast-audit.mjs [adres] [--json çıktı.json]
 * Her ekrandaki görünür metin öğesi için metin rengi ile gerçek zemin (üst öğelerin düz arka plan
 * renkleri, yarı saydamlar üst üste bindirilerek) arasındaki oranı ölçer. Eşik: normal metin 4.5:1,
 * büyük metin (≥ 24 px ya da ≥ 18.66 px kalın) 3:1. Degrade/resim zeminli öğeler "ölçülemedi" sayılır
 * ve ayrı listelenir (gözle denetim). Devre dışı düğmeler WCAG gereği eşik dışıdır.
 */
import { writeFileSync } from 'node:fs';
import { chromium, devices } from './lib/pw.mjs';

const BASE = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'http://localhost:4173';
const ji = process.argv.indexOf('--json');
const JSON_OUT = ji > 0 ? process.argv[ji + 1] : null;
const ROUTES = ['', 'kesfet', 'dunya/color', 'dunya/monochrome', 'mini', 'takvim', 'surprizler', 'hazirla', 'galeri', 'yolculuk', 'ayarlar', 'atolye', 'boya/n-romantik-kalpli-balon', 'boya/m-baykus'];

const browser = await chromium.launch();
const report = {};
let fails = 0;
for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: theme });
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.waitForTimeout(1200);
  await page.evaluate(async (theme) => {
    const d = await new Promise((ok) => { const r = indexedDB.open('renkli-anlar'); r.onsuccess = () => ok(r.result); });
    await new Promise((ok) => { const tx = d.transaction('kv', 'readwrite'); const s = tx.objectStore('kv'); const g = s.get('settings'); g.onsuccess = () => s.put({ ...(g.result ?? {}), theme }, 'settings'); tx.oncomplete = ok; });
    d.close();
  }, theme);
  for (const route of ROUTES) {
    await page.goto(`${BASE}/#/${route}`);
    await page.waitForTimeout(1300);
    const res = await page.evaluate(() => {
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
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const pageBg = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
      const out = [], unknown = [];
      const seen = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const tn = walker.currentNode;
        if (!tn.textContent.trim()) continue;
        const el = tn.parentElement;
        if (!el || seen.has(el)) continue;
        seen.add(el);
        const cs = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2 || cs.visibility === 'hidden' || rect.bottom < 0 || rect.top > innerHeight * 3) continue;
        if (el.closest('[aria-hidden="true"], .tabbar-hidden, button:disabled, [disabled]')) continue;
        // Görünürlük: atası opacity 0 ya da display none ise atla; etkin opaklık metin rengini yumuşatır
        let op = 1, hidden = false;
        for (let a = el; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none') { hidden = true; break; } op *= Number(s.opacity); }
        if (hidden || op < 0.05) continue;
        // Zemin: üst öğelerin arka planları; degrade/resim görülürse ölçülemez
        const layers = [];
        let unk = null;
        for (let a = el; a; a = a.parentElement) {
          const s = getComputedStyle(a);
          if (s.backgroundImage && s.backgroundImage !== 'none' && !s.backgroundImage.startsWith('url("data:image/svg')) { unk = s.backgroundImage.slice(0, 40); break; }
          const shadow = s.boxShadow.match(/inset 0px 0px 0px (\d{3,})px (rgba?\([^)]+\))/);
          if (shadow) layers.push(parse(shadow[2]));
          const c = parse(s.backgroundColor);
          if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
        }
        const label = (el.textContent || '').trim().slice(0, 40);
        const sel = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
        if (unk) { unknown.push({ sel, label, bg: unk }); continue; }
        let bg = pageBg;
        for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
        let fg = parse(cs.color);
        if (!fg) continue;
        fg = over({ ...fg, a: fg.a * op }, bg);
        const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
        const large = size >= 24 || (size >= 18.66 && bold);
        const r = ratio(fg, bg);
        const need = large ? 3 : 4.5;
        if (r < need) out.push({ sel, label, ratio: Math.round(r * 100) / 100, need, fg: cs.color, bgRgb: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})` });
      }
      return { fails: out, unknown: unknown.length, unknownSample: unknown.slice(0, 4) };
    });
    report[`${theme}:${route || 'ana'}`] = res;
    fails += res.fails.length;
    console.log(`${res.fails.length ? '❌' : '✅'} ${theme === 'dark' ? 'koyu' : 'açık'} · ${route || 'ana sayfa'} — ${res.fails.length} düşük kontrast, ${res.unknown} degrade zeminli (gözle)`);
    for (const f of res.fails) console.log(`    ${f.ratio}:1 < ${f.need} ${f.sel} "${f.label}" ${f.fg} / ${f.bgRgb}`);
  }
  await ctx.close();
}
await browser.close();
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(report, null, 1));
console.log(`\nToplam düşük kontrastlı metin öğesi: ${fails}`);
