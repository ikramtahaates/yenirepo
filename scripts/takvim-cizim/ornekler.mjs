// Haftanın ritminden 8 deneme eseri (uygulamada DEĞİL; kalite ve üslup denemesi).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Tuval } from '../lib/cizim.mjs';
const K = '#3a2e44';
export const ORNEK = {
  'bereli-fok': () => { const t = new Tuval(32, 32), g = '#a9b7cb';
    t.elips(5, 25, 4, 2.6, g).elips(26, 25, 4, 2.6, g).elips(15.5, 22.5, 11, 7.2, g).elips(15.5, 15, 9.2, 7.6, g).golge(g, '#8496b0', '#c5d0de');
    t.elips(15.5, 25, 6.6, 4.4, '#e6ecf3').elips(12.6, 18, 2.9, 2.3, '#eef2f7').elips(18.4, 18, 2.9, 2.3, '#eef2f7');
    t.dik(10, 13, 2, 3, K).dik(20, 13, 2, 3, K).px([[10, 13], [20, 13]], '#ffffff').dik(15, 16, 2, 2, K).px([[9, 17], [22, 17]], '#eeb0bd');
    t.elips(15.5, 7.4, 8.8, 3.9, '#d8607f').golge('#d8607f', '#b3456a', '#ec8ba2').dik(9, 9, 14, 2, '#f6dfe5').golge('#f6dfe5', '#e2bcc8').elips(15.5, 3, 1.9, 1.9, '#fff6f8');
    return t.kontur(K); },
  'salep-fincani': () => { const t = new Tuval(32, 32), c = '#7fa7a0';
    t.elips(15, 27, 13, 2.6, '#e9dfd3').golge('#e9dfd3', '#cdbfb0');
    t.elips(25, 18, 4.6, 4.4, c).elips(25, 18, 2.4, 2.2, null);
    t.dik(5, 13, 20, 6, c).elips(14.5, 19, 9.8, 7, c, (x, y) => y >= 18).golge(c, '#5f8983', '#a5c6c0');
    t.elips(14.5, 13, 9.6, 2.4, '#fff4e2').px([[10, 12], [12, 13], [15, 12], [17, 13], [19, 12], [13, 14], [16, 14]], '#c1814f');
    t.px([[11, 18], [13, 18], [10, 19], [11, 19], [12, 19], [13, 19], [14, 19], [11, 20], [12, 20], [13, 20], [12, 21]], '#fbe3dc');
    t.kontur(K); for (const x of [10, 15, 20]) t.px([[x, 8], [x + 1, 7], [x + 1, 6], [x, 5], [x, 4], [x + 1, 3]], '#d9cfe0');
    return t; },
  kardelen: () => { const t = new Tuval(32, 32), y = '#6f9d6a';
    t.cizgi(13, 28, 12, 12, y, 2).cizgi(12, 12, 9, 8, y, 2).cizgi(18, 28, 20, 9, y, 2).cizgi(20, 9, 23, 6, y, 2);
    t.cokgen([[9, 28], [4, 17], [6, 16], [13, 27]], '#8ab882').cokgen([[20, 28], [27, 16], [29, 18], [24, 28]], '#8ab882').golge('#8ab882', '#5d8a5c').golge(y, '#55804f');
    const cicek = (x, yy) => { t.elips(x, yy, 2, 1.5, '#a9cf92').cokgen([[x - 1, yy], [x + 2, yy], [x + 5, yy + 8], [x + 2, yy + 9], [x + 0.5, yy + 6], [x - 1, yy + 9], [x - 4, yy + 8]], '#f8f6ff'); };
    cicek(8, 9); cicek(24, 7); t.golge('#f8f6ff', '#cfcbe6').px([[8, 16], [9, 16], [24, 14], [25, 14]], '#a9cf92');
    t.elips(16, 30, 15, 3.4, '#e8f1fa').golge('#e8f1fa', '#c4d6ea');
    return t.kontur(K); },
  'yun-yumagi': () => { const t = new Tuval(32, 32), s = '#cdc8d4';
    t.cizgi(5, 4, 27, 27, '#8d8797').cizgi(6, 4, 28, 27, '#5c5666').cizgi(26, 4, 4, 27, '#8d8797').cizgi(25, 4, 3, 27, '#5c5666').elips(5, 4, 1.7, 1.7, '#5c5666').elips(26, 4, 1.7, 1.7, '#5c5666');
    t.elips(15.5, 17, 10.4, 9.6, s).golge(s, '#a39dae', '#ece9f0', 2);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (((x - 15.5) / 9.7) ** 2 + ((y - 17) / 8.9) ** 2 < 1) { const sol = x + y * 0.7 < 28, d = sol ? Math.hypot(x - 2, y - 27) : Math.hypot(x - 31, y - 4); if (Math.round(d) % 4 === 0) t.set(x, y, '#6d6777'); }
    t.px([[23, 26], [24, 27], [25, 28], [24, 29], [23, 30], [22, 30], [21, 30], [20, 29], [19, 29], [18, 29], [17, 30], [16, 30], [15, 30]], '#6d6777');
    return t.kontur('#211d24'); },
  'iki-eldiven': () => { const t = new Tuval(32, 32), e = '#d8607f';
    t.elips(7, 16, 4.8, 6.4, e).dik(3, 16, 9, 8, e).elips(12.2, 18.5, 1.9, 3.2, e).golge(e, '#b3456a', '#ec8ba2');
    t.dik(2, 24, 10, 4, '#fbeef1').golge('#fbeef1', '#dfc0ca'); for (const x of [4, 7]) t.dik(x, 25, 1, 3, '#dfc0ca');
    t.px([[6, 13], [5, 14], [6, 14], [7, 14], [6, 15], [4, 18], [8, 18], [6, 20], [4, 22], [8, 22]], '#fbeef1').ayna();
    const k = '#ffd58a'; ['.XXX..XXX.', 'XXXXXXXXXX', 'XXXXXXXXXX', 'XXXXXXXXXX', '.XXXXXXXX.', '..XXXXXX..', '...XXXX...', '....XX....'].forEach((r, y) => [...r].forEach((v, x) => v === 'X' && t.set(11 + x, 2 + y, k))); t.golge(k, '#e5a94a', '#fff0cc');
    return t.kontur(K); },
  'karli-kasaba': () => { const t = new Tuval(48, 40);
    for (let y = 0; y < 40; y++) for (let x = 0; x < 48; x++) t.set(x, y, y < 9 ? '#2f2f5b' : y < 17 ? '#414079' : y < 24 ? '#5b5796' : '#7a72ad');
    t.elips(38, 7, 4.2, 4.2, '#fdf1c9').elips(36.4, 6, 3.4, 3.4, '#2f2f5b', (x) => x < 37);
    t.px([[5, 4], [12, 8], [20, 3], [27, 9], [31, 4], [44, 14], [9, 13], [23, 13], [16, 6], [46, 4]], '#fdf1c9');
    t.cokgen([[-2, 28], [9, 15], [19, 27], [28, 17], [40, 28], [50, 20], [50, 34], [-2, 34]], '#a9a5d4').cokgen([[5, 19.5], [9, 15], [13, 20], [10, 21], [8, 19.5]], '#eef0fb').cokgen([[24.5, 21], [28, 17], [32, 21], [29, 22], [27, 20.5]], '#eef0fb');
    const ev = (x, y, w, h, d) => { t.dik(x, y, w, h, d).golge(d, '#6f4a5e'); t.cokgen([[x - 1.5, y + 0.5], [x + w / 2, y - h * 0.65], [x + w + 1.5, y + 0.5]], '#f4f6fd'); t.golge('#f4f6fd', '#c9cfe8'); for (let i = 2; i < w - 2; i += 4) t.dik(x + i, y + 2, 2, 3, '#ffd77a'); };
    ev(3, 26, 11, 8, '#a5637a'); ev(17, 24, 13, 10, '#c98a6b'); ev(34, 27, 10, 7, '#8f6a9b'); t.dik(22, 30, 3, 4, '#6f4a5e');
    const cam = (x, y) => { for (let i = 0; i < 3; i++) t.cokgen([[x - 3 - i * 0.6, y + i * 3 + 3.4], [x + 0.5, y + i * 3 - 1.5], [x + 4 + i * 0.6, y + i * 3 + 3.4]], '#3f7566'); t.golge('#3f7566', '#2f5a50').px([[x, y - 1], [x - 1, y + 3], [x + 2, y + 6]], '#f4f6fd'); };
    cam(15, 25); cam(31, 26); cam(46, 25);
    t.cokgen([[-1, 34], [14, 32.6], [30, 34.4], [49, 32.6], [49, 41], [-1, 41]], '#eef2fc'); t.cokgen([[20, 34.5], [26, 34.5], [31, 41], [15, 41]], '#cdd6ee');
    return t.px([[4, 37], [10, 36], [36, 37], [43, 36], [40, 39]], '#cdd6ee'); },
  'kar-kristali': () => { const t = new Tuval(33, 33), c = 16; t.dik(0, 0, 33, 33, '#dfe9f8');
    const e = (d, y, r) => { for (const [a, b] of [[d, y], [y, d]]) t.set(c - a, c - b, r); };
    for (let i = 0; i <= 14; i++) e(i, 0, '#4f79b4'); for (let i = 1; i <= 11; i++) t.set(c - i, c - i, '#4f79b4'); for (const m of [5, 8]) for (let i = 1; i <= 3; i++) e(m + i, m, '#7ea3d6');
    for (const m of [5, 9, 12]) for (let i = 1; i <= (m === 12 ? 2 : m === 9 ? 4 : 3); i++) e(Math.min(m + i, 15), i, m === 9 ? '#4f79b4' : '#7ea3d6');
    t.cokgen([[12, 16], [16, 12], [20.2, 16.2], [16, 20.2]], '#ffffff'); for (const [a, b] of [[3, 3], [6, 3], [12, 7]]) e(a, b, '#e08aa6');
    for (let i = 0; i <= 16; i++) { e(16, i, i % 4 < 2 ? '#4f79b4' : '#aac4e8'); } t.set(c, c, '#e08aa6').px([[c - 1, c], [c, c - 1]], '#f3bccb');
    return t.dort(); },
  'kis-kilimi': () => { const t = new Tuval(33, 33), c = 16, R = ['#fbf1df', '#b8465a', '#fbf1df', '#2f5d72', '#e2a24b', '#2f5d72', '#fbf1df', '#b8465a'];
    for (let y = 0; y < 33; y++) for (let x = 0; x < 33; x++) { const dx = Math.abs(x - c), dy = Math.abs(y - c), d = (dx >> 1) + (dy >> 1); t.set(x, y, d <= 7 ? R[7 - d] : '#8c2f45'); }
    for (const [x, y] of [[3, 5], [4, 5], [5, 5], [4, 4], [4, 6], [5, 9], [8, 4], [3, 10]]) t.set(x, y, '#e2a24b');
    for (let i = 0; i < 33; i++) { const r = (i >> 1) % 2 ? '#fbf1df' : '#2f5d72'; t.set(i, 0, r).set(i, 1, r).set(0, i, r).set(1, i, r); } t.dik(15, 15, 3, 3, '#fbf1df').set(16, 16, '#b8465a');
    return t.dort(); },
};
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [ad, f] of Object.entries(ORNEK)) { const t = f(); writeFileSync(fileURLToPath(new URL(`../../docs/arastirma-v090/gorseller/ornek-${ad}.png`, import.meta.url)), t.png(12)); console.log(ad, `${t.w}×${t.h}`, 'hücre', t.renkler().reduce((a, [, n]) => a + n, 0), 'renk', t.renkler().length); }
