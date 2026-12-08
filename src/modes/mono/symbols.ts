/**
 * Monokrom sembol sistemleri.
 *
 * Her sembol, birim hücre (0..1) içinde basit geometrik ilkellerden oluşur.
 * Aynı tanım hem canvas çiziminde, hem SVG palet simgelerinde hem de
 * mürekkep kapsama (ink coverage) hesabında kullanılır.
 *
 * Ton kalibrasyonu: '/' ile '\' tek başına aynı griyi verir (aynı uzunlukta
 * birer çizgi). Bu yüzden her sembolün kalınlık/yarıçap parametresi ikili arama
 * ile hedef kapsama oranına (ink) ayarlanır. Böylece açıktan koyuya tutarlı,
 * algılanabilir bir ton merdiveni oluşur. Dönüştürücü de görseli bu ölçülmüş
 * tonlara göre eşler; yani ekranda görünen ile hesaplanan aynıdır.
 */

export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; w: number }
  | { t: 'disk'; cx: number; cy: number; r: number }
  | { t: 'rect'; x: number; y: number; w: number; h: number };

export interface SymbolDef {
  id: string;
  /** Kullanıcıya gösterilen ad. */
  name: string;
  /** Hedef mürekkep oranı (0..1). */
  target: number;
  /** Parametre (kalınlık/yarıçap) → ilkeller. */
  build: (p: number) => Prim[];
  /** Parametre arama aralığı. */
  range: [number, number];
}

export interface SymbolSystem {
  id: string;
  name: string;
  description: string;
  /** El çizimi ile tanınabilir mi (yalnızca classic6). */
  drawable: boolean;
  symbols: SymbolDef[];
}

const M = 0.16; // kenar boşluğu
const A = M, B = 1 - M;

const line = (x1: number, y1: number, x2: number, y2: number, w: number): Prim => ({ t: 'line', x1, y1, x2, y2, w });
const slash = (w: number, o = 0) => line(A + o, B + o, B + o, A + o, w); // '/' sol-alttan sağ-üste
const back = (w: number, o = 0) => line(A + o, A - o, B + o, B - o, w); // '\'

const classic6: SymbolSystem = {
  id: 'classic6',
  name: 'Klasik 6',
  description: 'Nokta, çizgiler, çapraz ve yıldız tarama ile 6 ton. Kalemle çizilebilir.',
  drawable: true,
  symbols: [
    { id: 'dot', name: 'Nokta', target: 0.07, range: [0.02, 0.3], build: (r) => [{ t: 'disk', cx: 0.5, cy: 0.5, r }] },
    { id: 'slash', name: 'Sağ çapraz', target: 0.17, range: [0.02, 0.4], build: (w) => [slash(w)] },
    { id: 'backslash', name: 'Sol çapraz', target: 0.3, range: [0.02, 0.6], build: (w) => [back(w)] },
    { id: 'cross', name: 'Çapraz tarama', target: 0.45, range: [0.02, 0.5], build: (w) => [slash(w), back(w)] },
    {
      id: 'star', name: 'Yoğun tarama', target: 0.63, range: [0.02, 0.5],
      build: (w) => [slash(w), back(w), line(0.5, A - 0.04, 0.5, B + 0.04, w), line(A - 0.04, 0.5, B + 0.04, 0.5, w)],
    },
    { id: 'fill', name: 'Tam dolu', target: 1, range: [1, 1], build: () => [{ t: 'rect', x: 0, y: 0, w: 1, h: 1 }] },
  ],
};

const hatch8: SymbolSystem = {
  id: 'hatch8',
  name: 'Tarama 8',
  description: 'Gravür tarzı çapraz tarama ile 8 ton. Daha yumuşak geçişler.',
  drawable: false,
  symbols: [
    { id: 'dot', name: 'Nokta', target: 0.05, range: [0.02, 0.3], build: (r) => [{ t: 'disk', cx: 0.5, cy: 0.5, r }] },
    { id: 'slash', name: 'Tek çizgi', target: 0.12, range: [0.02, 0.4], build: (w) => [slash(w)] },
    { id: 'dslash', name: 'Çift çizgi', target: 0.21, range: [0.02, 0.3], build: (w) => [slash(w, -0.13), slash(w, 0.13)] },
    { id: 'cross', name: 'Çapraz', target: 0.31, range: [0.02, 0.5], build: (w) => [slash(w), back(w)] },
    { id: 'dcross', name: 'Çift çapraz', target: 0.43, range: [0.02, 0.3],
      build: (w) => [slash(w, -0.13), slash(w, 0.13), back(w, -0.13), back(w, 0.13)] },
    { id: 'star', name: 'Yıldız', target: 0.56, range: [0.02, 0.5],
      build: (w) => [slash(w), back(w), line(0.5, A, 0.5, B, w), line(A, 0.5, B, 0.5, w)] },
    { id: 'dense', name: 'Yoğun', target: 0.74, range: [0.02, 0.5],
      build: (w) => [slash(w, -0.12), slash(w, 0.12), back(w, -0.12), back(w, 0.12), line(0.5, A, 0.5, B, w), line(A, 0.5, B, 0.5, w)] },
    { id: 'fill', name: 'Tam dolu', target: 1, range: [1, 1], build: () => [{ t: 'rect', x: 0, y: 0, w: 1, h: 1 }] },
  ],
};

const dotsAt = (pts: [number, number][], r: number): Prim[] => pts.map(([cx, cy]) => ({ t: 'disk', cx, cy, r }));
const stipple6: SymbolSystem = {
  id: 'stipple6',
  name: 'Noktalama 6',
  description: 'Nokta yoğunluğu ile ton (stippling / halftone). Yumuşak ve zarif.',
  drawable: false,
  symbols: [
    { id: 'd1', name: '1 nokta', target: 0.05, range: [0.02, 0.3], build: (r) => dotsAt([[0.5, 0.5]], r) },
    { id: 'd2', name: '2 nokta', target: 0.13, range: [0.02, 0.25], build: (r) => dotsAt([[0.3, 0.3], [0.7, 0.7]], r) },
    { id: 'd3', name: '3 nokta', target: 0.24, range: [0.02, 0.25], build: (r) => dotsAt([[0.28, 0.28], [0.72, 0.4], [0.4, 0.74]], r) },
    { id: 'd4', name: '4 nokta', target: 0.38, range: [0.02, 0.25], build: (r) => dotsAt([[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]], r) },
    { id: 'd5', name: 'Büyük daire', target: 0.6, range: [0.1, 0.6], build: (r) => dotsAt([[0.5, 0.5]], r) },
    { id: 'fill', name: 'Tam dolu', target: 1, range: [1, 1], build: () => [{ t: 'rect', x: 0, y: 0, w: 1, h: 1 }] },
  ],
};

// ---------------------------------------------------------------------------
// v0.3.0 — "Ton" ailesi: algısal olarak daha dengeli ve tutarlı yoğunluk ilerlemesi.
// Klasik 6'da tonlar açık uçta sıkışıyordu (L* ≈ 95, 91, 85, 77, 66 → 10): orta-koyu
// tonlar yoktu. Ton ailesinde sembol yoğunluğu koyu tarafa genişletildi (çerçeveli
// çapraz ⊠ ≈ %80+ mürekkep), tüm çizgiler aynı yönde ilerler (/ → // → × → ✳ → ⊠ → ■):
// uzaktan bakıldığında düzensiz desen yerine tutarlı bir gravür dokusu oluşur.
// Her yeni sembol kolay çizilir ve bir öncekine çizgi EKLENEREK elde edilir.
const frame = (w: number): Prim[] => [line(A, A, B, A, w), line(B, A, B, B, w), line(B, B, A, B, w), line(A, B, A, A, w)];
const tdot: SymbolDef = { id: 'tdot', name: 'Küçük nokta', target: 0.04, range: [0.02, 0.3], build: (r) => [{ t: 'disk', cx: 0.5, cy: 0.5, r }] };
const sym = (id: string, name: string, target: number, range: [number, number], build: (p: number) => Prim[]): SymbolDef => ({ id, name, target, range, build });
const S = {
  tdot,
  dot: (t: number) => sym('dot', 'Nokta', t, [0.02, 0.32], (r) => [{ t: 'disk', cx: 0.5, cy: 0.5, r }]),
  slash: (t: number) => sym('slash', 'Çizgi', t, [0.02, 0.5], (w) => [slash(w)]),
  dslash: (t: number) => sym('dslash', 'Çift çizgi', t, [0.02, 0.32], (w) => [slash(w, -0.14), slash(w, 0.14)]),
  cross: (t: number) => sym('cross', 'Çapraz', t, [0.02, 0.5], (w) => [slash(w), back(w)]),
  dcross: (t: number) => sym('dcross', 'Çift çapraz', t, [0.02, 0.32], (w) => [slash(w, -0.13), slash(w, 0.13), back(w, -0.13), back(w, 0.13)]),
  star: (t: number) => sym('star', 'Yıldız', t, [0.02, 0.5], (w) => [slash(w), back(w), line(0.5, A, 0.5, B, w), line(A, 0.5, B, 0.5, w)]),
  // Kalın yıldız: yıldızla aynı darbeler, daha kalın çizgi (aynı şekilde çizilir, daha koyu ton)
  dstar: (t: number) => sym('dstar', 'Kalın yıldız', t, [0.02, 0.6], (w) => [slash(w), back(w), line(0.5, A, 0.5, B, w), line(A, 0.5, B, 0.5, w)]),
  grid: (t: number) => sym('grid', 'Çerçeveli çapraz', t, [0.02, 0.5], (w) => [...frame(w), slash(w), back(w)]),
  fill: () => sym('fill', 'Tam dolu', 1, [1, 1], () => [{ t: 'rect', x: 0, y: 0, w: 1, h: 1 }]),
};

const ton6: SymbolSystem = {
  id: 'ton6', name: 'Ton 6', drawable: true,
  description: '6 ton, dengeli aralıklar: • / × ✳ ⊠ ■ — kolay çizilir, portre ve illüstrasyon için.',
  symbols: [S.dot(0.08), S.slash(0.24), S.cross(0.44), S.star(0.62), S.grid(0.78), S.fill()],
};
const ton8: SymbolSystem = {
  id: 'ton8', name: 'Ton 8', drawable: true,
  description: '8 ton gravür ilerlemesi: · • / // × ✳ ⊠ ■ — fotoğraflar için önerilen.',
  symbols: [S.tdot, S.dot(0.11), S.slash(0.2), S.dslash(0.31), S.cross(0.44), S.star(0.6), S.grid(0.78), S.fill()],
};
const ton10: SymbolSystem = {
  id: 'ton10', name: 'Ton 10', drawable: true,
  description: '10 ton, en yumuşak geçişler: · • / // × ⨯⨯ ✳ ✱ ⊠ ■ — büyük (Usta/Ekstrem) portreler için.',
  symbols: [S.tdot, S.dot(0.09), S.slash(0.16), S.dslash(0.25), S.cross(0.35), S.dcross(0.46), S.star(0.57), S.dstar(0.68), S.grid(0.79), S.fill()],
};

export const SYMBOL_SYSTEMS: Record<string, SymbolSystem> = { classic6, hatch8, stipple6, ton6, ton8, ton10 };

/** Yeni şablonlar için önerilen sistemler (eskiler kayıt uyumluluğu için korunur). */
export const MODERN_SYSTEMS = ['ton6', 'ton8', 'ton10'];

// ---------------------------------------------------------------------------
// Kapsama hesabı ve kalibrasyon
// ---------------------------------------------------------------------------

function segDist2(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1e-9;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = x1 + t * dx - px, ey = y1 + t * dy - py;
  return ex * ex + ey * ey;
}

export function primsContain(prims: Prim[], x: number, y: number): boolean {
  for (const p of prims) {
    if (p.t === 'line') {
      if (segDist2(x, y, p.x1, p.y1, p.x2, p.y2) <= (p.w * p.w) / 4) return true;
    } else if (p.t === 'disk') {
      const dx = x - p.cx, dy = y - p.cy;
      if (dx * dx + dy * dy <= p.r * p.r) return true;
    } else if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return true;
  }
  return false;
}

/** Birim hücrede mürekkep oranı (süper örnekleme). */
export function coverage(prims: Prim[], n = 80): number {
  let hit = 0;
  for (let j = 0; j < n; j++) {
    const y = (j + 0.5) / n;
    for (let i = 0; i < n; i++) if (primsContain(prims, (i + 0.5) / n, y)) hit++;
  }
  return hit / (n * n);
}

export interface CalibratedSymbol {
  id: string;
  name: string;
  prims: Prim[];
  /** Ölçülen mürekkep oranı. */
  ink: number;
}

const calibrated = new Map<string, CalibratedSymbol[]>();

/** Sistemin sembollerini hedef mürekkep oranlarına göre kalibre eder (önbellekli). */
export function calibrate(systemId: string): CalibratedSymbol[] {
  const hit = calibrated.get(systemId);
  if (hit) return hit;
  const sys = SYMBOL_SYSTEMS[systemId];
  if (!sys) throw new Error(`Bilinmeyen sembol sistemi: ${systemId}`);
  const out = sys.symbols.map((s) => {
    let [lo, hi] = s.range;
    if (lo === hi) {
      const prims = s.build(lo);
      return { id: s.id, name: s.name, prims, ink: coverage(prims) };
    }
    for (let k = 0; k < 18; k++) {
      const mid = (lo + hi) / 2;
      if (coverage(s.build(mid), 80) < s.target) lo = mid;
      else hi = mid;
    }
    const prims = s.build((lo + hi) / 2);
    return { id: s.id, name: s.name, prims, ink: coverage(prims) };
  });
  calibrated.set(systemId, out);
  return out;
}

// ---------------------------------------------------------------------------
// Çizim
// ---------------------------------------------------------------------------

export const INK = '#211d24';
export const PAPER = '#fbf8f1';

/** Sembolü (x,y) konumunda s boyutlu hücreye çizer. */
export function drawPrims(ctx: CanvasRenderingContext2D, prims: Prim[], x: number, y: number, s: number) {
  for (const p of prims) {
    if (p.t === 'line') {
      ctx.lineWidth = Math.max(0.6, p.w * s);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + p.x1 * s, y + p.y1 * s);
      ctx.lineTo(x + p.x2 * s, y + p.y2 * s);
      ctx.stroke();
    } else if (p.t === 'disk') {
      ctx.beginPath();
      ctx.arc(x + p.cx * s, y + p.cy * s, Math.max(0.5, p.r * s), 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Dolu hücreler komşularıyla boşluksuz birleşsin diye hafif taşırılır.
      ctx.fillRect(x + p.x * s - 0.25, y + p.y * s - 0.25, p.w * s + 0.5, p.h * s + 0.5);
    }
  }
}

/** Palet ve önizlemeler için SVG işaretlemesi (viewBox 0 0 1 1). */
export function primsToSvg(prims: Prim[], color = 'currentColor'): string {
  return prims
    .map((p) => {
      if (p.t === 'line')
        return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${color}" stroke-width="${p.w}" stroke-linecap="round"/>`;
      if (p.t === 'disk') return `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" fill="${color}"/>`;
      return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="0.08" fill="${color}"/>`;
    })
    .join('');
}

/** Mürekkep oranından ekran gri değerine (sRGB 0..255), kağıt ve mürekkep rengi dikkate alınarak. */
export function inkToGray(ink: number): number {
  // Doğrusal ışıkta karışım, sonra sRGB'ye.
  const paperL = 0.94, inkL = 0.012;
  const lin = paperL * (1 - ink) + inkL * ink;
  const s = lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(1, s)) * 255);
}

/**
 * v0.3.0: EKRANDA GERÇEKTE görünen ton. Tarayıcı tuvali (drawImage küçültme), görüntü
 * görüntüleyiciler ve galeri önizlemeleri pikselleri sRGB değerleri üzerinden ortalar;
 * bu yüzden uzaktan görünen gri, doğrusal ışık karışımından (inkToGray) belirgin şekilde
 * daha koyudur. Ton eşleme, gri önizleme ve uzak görünüm bu fonksiyonu kullanır; böylece
 * hesaplanan ton = oyun motorunun ekranda ürettiği ton.
 * (Kağıt #fbf8f1 ≈ 248, mürekkep #211d24 ≈ 31 gri düzeyi.)
 */
export function inkToGraySrgb(ink: number): number {
  return Math.round(248 * (1 - ink) + 31 * ink);
}
