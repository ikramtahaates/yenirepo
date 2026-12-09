/**
 * v0.8.0 özgün piksel sanatı: dünya kapakları, Bize Özel başlığı, ay motifleri, logo ve boş durum
 * görselleri. Hepsi bu dosyada metin ızgarası ya da küçük çizim kuralıyla tanımlı; çalışma anında
 * tuvale çizilip veri adresi olarak önbelleğe alınır (ağ isteği yok, bulanıklaştırma yok).
 */

type Grid = { w: number; h: number; px: (string | null)[] };

function fromRows(rows: string[], pal: Record<string, string>): Grid {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const px: (string | null)[] = [];
  for (const r of rows) for (let x = 0; x < w; x++) { const c = r[x] ?? '.'; px.push(c === '.' ? null : pal[c] ?? null); }
  return { w, h, px };
}

function draw(w: number, h: number, f: (x: number, y: number) => string | null): Grid {
  const px: (string | null)[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.push(f(x, y));
  return { w, h, px };
}

const cache = new Map<string, string>();
/** Izgarayı tam sayı ölçekte tuvale çizer; CSS ayrıca `image-rendering: pixelated` ile büyütür. */
function toUrl(key: string, g: Grid, scale = 8): string {
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = g.w * scale; c.height = g.h * scale;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < g.px.length; i++) {
    const col = g.px[i];
    if (!col) continue;
    ctx.fillStyle = col;
    ctx.fillRect((i % g.w) * scale, Math.floor(i / g.w) * scale, scale, scale);
  }
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}

// ---------------------------------------------------------------------------
// Logo kalbi
const HEART = fromRows([
  '.RR.RR.',
  'RWPRPPR',
  'RPPPPPR',
  '.RPPPR.',
  '..RPR..',
  '...R...',
], { R: '#e07a9f', P: '#f4adc4', W: '#fde7ef' });

// Renkli Dünya: şeritli sıcak hava balonu
const BALLOON = (() => {
  const stripes = ['#e58ba8', '#e58ba8', '#f6b7c9', '#f6b7c9', '#f8d9a6', '#f8d9a6', '#c9e8cf', '#c9e8cf', '#bfa8d6', '#bfa8d6', '#9e80b4', '#9e80b4', '#e58ba8', '#e58ba8', '#f6b7c9', '#f6b7c9'];
  const out = '#7e6580', basket = '#b98a6b', basketHi = '#d8ae8c';
  const inside = (x: number, y: number) => {
    const dx = x + 0.5 - 8, dy = y + 0.5 - 7.4;
    if (y >= 12) { const half = Math.max(0, 6.2 - (y - 11) * 1.6); return Math.abs(dx) < half && y <= 14; }
    return dx * dx + dy * dy <= 7.4 * 7.4;
  };
  return draw(16, 20, (x, y) => {
    if (y <= 14) {
      if (!inside(x, y)) return null;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      if (edge) return out;
      if ((x === 4 && y === 3) || (x === 3 && y === 4)) return '#fff6fa';
      return stripes[x];
    }
    if (y <= 16) return (x === 5 || x === 10) ? out : null;
    if (y >= 17 && x >= 5 && x <= 10) return y === 17 ? basketHi : basket;
    return null;
  });
})();

// Siyah Beyaz Dünya: hilal ve yıldızlar (mürekkep tonları)
const MOON = (() => {
  const D = '#3f3646', M = '#857b8c', L = '#cbc3cf', W = '#f4f0f5';
  const inMoon = (x: number, y: number) => {
    const a = (x + 0.5 - 8) ** 2 + (y + 0.5 - 8) ** 2 <= 49;
    const b = (x + 0.5 - 11) ** 2 + (y + 0.5 - 5.5) ** 2 <= 30;
    return a && !b;
  };
  const stars = new Set(['13,10', '12,10', '14,10', '13,9', '13,11', '14,2', '11,14', '15,6']);
  return draw(17, 17, (x, y) => {
    if (stars.has(`${x},${y}`)) return x === 13 && y === 10 ? W : M;
    if (!inMoon(x, y)) return null;
    const edge = !inMoon(x - 1, y) || !inMoon(x + 1, y) || !inMoon(x, y - 1) || !inMoon(x, y + 1);
    if (edge) return D;
    const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 8);
    if (d > 5.2) return (x + y) % 2 ? M : L;
    return (x + y) % 3 === 0 ? L : W;
  });
})();

// Mini Boyama Dünyası: minik kedi ve çiçek
const KITTY = fromRows([
  '.K........K......',
  'KPK......KPK.....',
  'KPPKKKKKKPPK..f..',
  'KWWWWWWWWWWK.fYf.',
  'KWKWWWWWWKWK..f..',
  'KWWWWNNWWWWK..g..',
  'KCWWWWWWWWCK.gg..',
  '.KWWWWWWWWK...g..',
  '..KKKKKKKK....g..',
], { K: '#5d4a63', P: '#f4adc4', W: '#fff9f2', N: '#e58ba8', C: '#f9d3df', f: '#bfa8d6', Y: '#f8d9a6', g: '#8cc79b' });

// Bize Özel: mühürlü zarf ve kalpler
const ENVELOPE = (() => {
  const W = '#fffaf4', E = '#c9a8b8', F = '#f4e3ea', R = '#e07a9f', P = '#f4adc4';
  const env = draw(18, 12, (x, y) => {
    if (y < 1 || y > 11 || x < 1 || x > 16) return null;
    if (y === 1 || y === 11 || x === 1 || x === 16) return E;
    const flap = Math.abs(x + 0.5 - 8.5) <= (7 - (y - 1) * 1.2);
    if (flap && y <= 6) return Math.abs(Math.abs(x + 0.5 - 8.5) - (7 - (y - 1) * 1.2)) < 1 ? E : F;
    return W;
  });
  // mühür kalbi
  const seal: [number, number, string][] = [[7, 6, R], [8, 6, R], [10, 6, R], [11, 6, R], [7, 7, R], [8, 7, P], [9, 7, R], [10, 7, R], [11, 7, R], [8, 8, R], [9, 8, R], [10, 8, R], [9, 9, R], [9, 6, null as unknown as string]];
  for (const [x, y, c] of seal) if (c) env.px[y * env.w + x] = c;
  return env;
})();
const FLOAT_HEARTS = fromRows([
  '.......................',
  '...................r.r.',
  '...................rrr.',
  '..p.p...............r..',
  '..ppp..................',
  '...p...................',
], { r: '#e58ba8', p: '#d6b8e6' });

function composite(base: Grid, over: Grid, ox: number, oy: number, w: number, h: number): Grid {
  const px: (string | null)[] = new Array(w * h).fill(null);
  for (let y = 0; y < base.h; y++) for (let x = 0; x < base.w; x++) { const c = base.px[y * base.w + x]; if (c) px[(y + oy) * w + x + ox] = c; }
  for (let y = 0; y < over.h; y++) for (let x = 0; x < over.w && x < w; x++) { const c = over.px[y * over.w + x]; if (c) px[y * w + x] = c; }
  return { w, h, px };
}
const OURS = composite(ENVELOPE, FLOAT_HEARTS, 2, 4, 23, 16);

// Atölye: fotoğraf çerçevesi
const PHOTO = fromRows([
  '.KKKKKKKKKKKKK.',
  'KWWWWWWWWWWWWWK',
  'KWSSSSSSSSSSSWK',
  'KWSSSSSSSYYSSWK',
  'KWSSSSSSSYYSSWK',
  'KWSSSSSSSSSSSWK',
  'KWSSSGSSSSSSSWK',
  'KWSSGGGSSSGSSWK',
  'KWSGGGGGSGGGSWK',
  'KWGGGGGGGGGGGWK',
  'KWWWWWWWWWWWWWK',
  'KWWWWWWWWWRWWWK',
  '.KKKKKKKKKKKKK.',
], { K: '#7e6580', W: '#fffaf4', S: '#eddaf3', Y: '#f8d9a6', G: '#a9d6b4', R: '#e58ba8' });

// Albüm boş durumu: çerçeve içinde kalp
const FRAME = fromRows([
  'BBBBBBBBBBBBB',
  'BWWWWWWWWWWWB',
  'BWWRR.RRWWWWB',
  'BWRPPRPPRWWWB',
  'BWRPPPPPRWWWB',
  'BWWRPPPRWWWWB',
  'BWWWRPRWWWWWB',
  'BWWWWRWWWWWWB',
  'BWWWWWWWWWWWB',
  'BBBBBBBBBBBBB',
], { B: '#c9a27f', W: '#fffaf4', R: '#e07a9f', P: '#f4adc4' });

// ---------------------------------------------------------------------------
// Ay motifleri (Anı Takvimi başlıkları): a = ay vurgusu, b = koyu ton, c = beyaz, d = ikincil
const MOTIFS: string[][] = [
  ['....a....', '.a..a..a.', '..a.a.a..', '...aca...', 'aaaacaaaa', '...aca...', '..a.a.a..', '.a..a..a.', '....a....'],
  ['.........', '.aa...aa.', 'acaa.aaaa', 'aaaaaaaaa', 'aaaaaaaaa', '.aaaaaaa.', '..aaaaa..', '...aaa...', '....a....'],
  ['...a.a...', '..aaaaa..', '..aaaaa..', '...aaa...', '....d....', '.dd.d....', '..ddd.dd.', '....ddd..', '....d....'],
  ['....a....', '..aaaaa..', '.aaaaaaa.', 'aaaaaaaaa', 'a.aa.aa.a', '....b....', '....b....', '..b.b....', '...b.....'],
  ['...a.a...', '..aaaaa..', '.aaadaaa.', '..aaaaa..', '...a.a...', '....b....', '..b.b....', '...bb....', '....b....'],
  ['....a....', '.a.....a.', '...aaa...', '..aaaaa..', 'a.aacaa.a', '..aaaaa..', '...aaa...', '.a.....a.', '....a....'],
  ['....a....', '....aa...', '....aca..', '....aaaa.', '....b....', '.ddddddd.', '..ddddd..', 'a.a.a.a.a', '.a.a.a.a.'],
  ['....a....', '....a....', '...aca...', 'aaaaaaaaa', '.aaaaaaa.', '..aaaaa..', '..aa.aa..', '.aa...aa.', '.a.....a.'],
  ['......aa.', '....aaaa.', '...aaaaa.', '..aaabaa.', '.aaabaaa.', '.aabaaa..', '.abaaa...', 'b.aa.....', '.........'],
  ['...aaa...', '.aaaaaaa.', 'aacaaacaa', 'aaaaaaaaa', '.aaaacaa.', '...ddd...', '...ddd...', '...ddd...', '..ddddd..'],
  ['..d.d....', '...d.d...', '.........', 'aaaaaaa..', 'aaaaaaaaa', 'acaaaaa.a', 'aaaaaaaaa', '.aaaaa...', 'bbbbbbb..'],
  ['....d....', '....a....', '...aaa...', '..aacaa..', '...aaa...', '..aaaaa..', '.aaaaaca.', 'aaaaaaaaa', '....b....'],
];
const MOTIF_SECOND = ['#ffffff', '#ffffff', '#7fb36f', '#6d5a4f', '#7fb36f', '#ffffff', '#c98a5c', '#ffffff', '#8b5a32', '#efe2cf', '#b9a08c', '#e7b84a'];

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return '#' + [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

export const art = {
  heart: () => toUrl('heart', HEART, 6),
  balloon: () => toUrl('balloon', BALLOON, 8),
  moon: () => toUrl('moon', MOON, 8),
  kitty: () => toUrl('kitty', KITTY, 8),
  envelope: () => toUrl('ours', OURS, 8),
  photo: () => toUrl('photo', PHOTO, 8),
  frame: () => toUrl('frame', FRAME, 8),
  /** Ayın motifi (1–12), temanın vurgu rengiyle. */
  motif: (month: number, accent: string) => {
    const rows = MOTIFS[(month - 1 + 12) % 12];
    return toUrl(`m${month}${accent}`, fromRows(rows, { a: accent, b: shade(accent, 0.62), c: '#ffffff', d: MOTIF_SECOND[(month - 1 + 12) % 12] }), 8);
  },
};
