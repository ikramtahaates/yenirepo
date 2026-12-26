// Piksel çizim kiti: şekiller + iki tonlu gölge + kontur. Bütün eserler aynı ışık ve kontur kuralıyla çıkar.
import { deflateSync } from 'node:zlib';
export class Tuval {
  constructor(w, h) { this.w = w; this.h = h; this.g = Array.from({ length: h }, () => Array(w).fill(null)); }
  at(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.g[y][x] : null; }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.g[y][x] = c; return this; }
  dik(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  elips(cx, cy, rx, ry, c, sart) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && (!sart || sart(x, y))) this.g[y][x] = c; return this; }
  cizgi(x0, y0, x1, y1, c, k = 1) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 || 1; for (let i = 0; i <= n; i++) for (let a = 0; a < k; a++) this.set(x0 + ((x1 - x0) * i) / n + a, y0 + ((y1 - y0) * i) / n, c); return this; }
  cokgen(p, c) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { let ic = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ic = !ic; } if (ic) this.g[y][x] = c; } return this; }
  px(l, c) { for (const [x, y] of l) this.set(x, y, c); return this; }
  ayna() { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w >> 1; x++) this.g[y][this.w - 1 - x] = this.g[y][x]; return this; }
  dort() { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.g[y][x] = this.g[Math.min(y, this.h - 1 - y)][Math.min(x, this.w - 1 - x)]; return this; }
  /** Işık sol üstten: rengin sağ/alt kenarı koyu, sol üst kenarı açık ton. */
  golge(c, koyu, acik, k = 1) { const s = this.g.map((r) => [...r]), is = (x, y) => s[y]?.[x] === c; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (is(x, y)) { let d = false, l = false; for (let i = 1; i <= k; i++) { if (!is(x, y + i) || !is(x + i, y)) d = true; if (!is(x, y - i) && !is(x - 1, y)) l = true; } if (d) this.g[y][x] = koyu; else if (l && acik) this.g[y][x] = acik; } return this; }
  kontur(c) { const s = this.g.map((r) => [...r]); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!s[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => s[y + b]?.[x + a])) this.g[y][x] = c; return this; }
  renkler() { const m = new Map(); for (const r of this.g) for (const c of r) if (c) m.set(c, (m.get(c) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); }
  png(olcek = 10, zemin = null) {
    const W = this.w * olcek, H = this.h * olcek, ham = Buffer.alloc((W * 4 + 1) * H), rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = this.g[(y / olcek) | 0][(x / olcek) | 0] ?? zemin, o = y * (W * 4 + 1) + 1 + x * 4; if (c) { const [r, g, b] = rgb(c); ham[o] = r; ham[o + 1] = g; ham[o + 2] = b; ham[o + 3] = 255; } }
    const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    const crc = (b) => { let c = ~0; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
    const par = (t, d) => { const l = Buffer.alloc(4), e = Buffer.alloc(4), g = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); e.writeUInt32BE(crc(g)); return Buffer.concat([l, g, e]); };
    const i = Buffer.alloc(13); i.writeUInt32BE(W, 0); i.writeUInt32BE(H, 4); i[8] = 8; i[9] = 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), par('IHDR', i), par('IDAT', deflateSync(ham)), par('IEND', Buffer.alloc(0))]);
  }
}
