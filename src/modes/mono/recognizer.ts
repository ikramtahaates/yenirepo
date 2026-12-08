/**
 * El çizimi sembol tanıyıcı (Klasik 6 sistemi için, deneysel).
 *
 * Girdi: bir hücreye ait çizgiler, hücreye göre normalize (0..1) koordinatlarda.
 * Yaklaşım (kurallı ve hataya toleranslı):
 *  1. Mürekkep kapsaması yüksekse (karalama) → 'fill'
 *  2. Her çizgi: kısa ise nokta; düz ise yönüne göre '/', '\', yatay, dikey;
 *     düz değilse (kıvrık) karalama.
 *  3. Çizgi kümesinden sembol: nokta(lar) → dot; tek '/' → slash; tek '\' → backslash;
 *     '/' + '\' → cross; 3+ farklı yönlü çizgi → star.
 *
 * Elle yazının yazım tarzı farklılıklarına dayanıklı olmak için açı toleransı
 * geniş (±32°) tutulur ve çizgi yönü (başlangıç-bitiş sırası) önemsenmez.
 */

import type { Prim } from './symbols';

export type Stroke = { x: number; y: number }[];
export type RecognizedSymbol = 'dot' | 'slash' | 'backslash' | 'cross' | 'star' | 'fill';

export interface RecognizeResult {
  symbol: RecognizedSymbol | null;
  confidence: number;
  detail: string;
}

type Kind = 'dot' | 'slash' | 'backslash' | 'h' | 'v' | 'scribble';

function pathLength(s: Stroke) {
  let L = 0;
  for (let i = 1; i < s.length; i++) L += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
  return L;
}

export function classifyStroke(s: Stroke): { kind: Kind; straightness: number; angle: number } {
  const L = pathLength(s);
  const a = s[0], b = s[s.length - 1];
  const chord = Math.hypot(b.x - a.x, b.y - a.y);
  // Ekran koordinatı: y aşağı. '/' sol-alttan sağ-üste → dx ve dy zıt işaretli.
  let ang = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI; // matematiksel açı
  ang = ((ang % 180) + 180) % 180; // yönsüz: 0..180
  const straightness = L > 0 ? chord / L : 1;
  if (L < 0.22 && chord < 0.2) return { kind: 'dot', straightness, angle: ang };
  if (straightness < 0.72) return { kind: 'scribble', straightness, angle: ang };
  const near = (t: number) => Math.min(Math.abs(ang - t), 180 - Math.abs(ang - t)) <= 32;
  if (near(45)) return { kind: 'slash', straightness, angle: ang };
  if (near(135)) return { kind: 'backslash', straightness, angle: ang };
  if (near(0)) return { kind: 'h', straightness, angle: ang };
  return { kind: 'v', straightness, angle: ang };
}

/** Çizgileri 16×16 ızgaraya kalın uçla döker; kapsama oranı. */
export function inkCoverage(strokes: Stroke[], brush = 0.09): number {
  const N = 16;
  const grid = new Uint8Array(N * N);
  for (const s of strokes) {
    const pts = s.length === 1 ? [s[0], s[0]] : s;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * N * 2));
      for (let k = 0; k <= steps; k++) {
        const x = a.x + ((b.x - a.x) * k) / steps, y = a.y + ((b.y - a.y) * k) / steps;
        const r = brush * N;
        for (let gy = Math.floor(y * N - r); gy <= Math.ceil(y * N + r); gy++)
          for (let gx = Math.floor(x * N - r); gx <= Math.ceil(x * N + r); gx++) {
            if (gx < 0 || gy < 0 || gx >= N || gy >= N) continue;
            if ((gx + 0.5 - x * N) ** 2 + (gy + 0.5 - y * N) ** 2 <= r * r) grid[gy * N + gx] = 1;
          }
      }
    }
  }
  let c = 0;
  for (const v of grid) c += v;
  return c / (N * N);
}

export function recognize(strokes: Stroke[]): RecognizeResult {
  const valid = strokes.filter((s) => s.length > 0);
  if (!valid.length) return { symbol: null, confidence: 0, detail: 'boş' };
  const cov = inkCoverage(valid);
  const kinds = valid.map(classifyStroke);
  const scribbles = kinds.filter((k) => k.kind === 'scribble').length;
  const lines = kinds.filter((k) => k.kind !== 'dot' && k.kind !== 'scribble');
  const dots = kinds.filter((k) => k.kind === 'dot').length;
  const set = new Set(lines.map((l) => l.kind));
  const detail = kinds.map((k) => k.kind).join(',') + ` kapsama=${cov.toFixed(2)}`;
  // Karalama + yeterli mürekkep ya da çok yüksek kapsama → dolu kare.
  // Düz çizgilerden oluşan yıldız da yüksek kapsama verebilir; o yüzden
  // yalnızca düz çizgi varsa eşik çok daha yüksek tutulur.
  if ((scribbles > 0 && cov > 0.28) || (scribbles === 0 && cov > 0.72 && lines.length > 6) || cov > 0.8)
    return { symbol: 'fill', confidence: Math.min(1, cov / 0.5), detail };
  if (!lines.length && dots) return { symbol: 'dot', confidence: 0.9, detail };
  if (scribbles && !lines.length) return { symbol: null, confidence: 0, detail };
  if (set.size >= 3 || lines.length >= 3) return { symbol: 'star', confidence: set.size >= 3 ? 0.9 : 0.6, detail };
  if (set.has('slash') && set.has('backslash')) return { symbol: 'cross', confidence: 0.9, detail };
  if (lines.length === 1 || set.size === 1) {
    const k = lines[0].kind;
    if (k === 'slash') return { symbol: 'slash', confidence: lines[0].straightness, detail };
    if (k === 'backslash') return { symbol: 'backslash', confidence: lines[0].straightness, detail };
  }
  // Yatay+dikey (+) yıldızın eksik çizimi olarak kabul edilir
  if (set.has('h') && set.has('v')) return { symbol: 'star', confidence: 0.5, detail };
  return { symbol: null, confidence: 0, detail };
}

// ---------------------------------------------------------------------------
// Beklenen sembolle geometrik karşılaştırma (akıllı manuel çizim)
// ---------------------------------------------------------------------------

const G = 24; // karşılaştırma ızgarası
const TOL = 2; // ızgara birimi (~0,08 hücre) konum toleransı

/**
 * Beklenen sembolün iskeleti: çizgiler merkez hattı (shrink < 1 ise uçlardan
 * kısaltılmış), noktalar küçük disk, dolu kare iç bölge.
 */
function skeleton(prims: Prim[], shrink: number): Uint8Array {
  const out = new Uint8Array(G * G);
  const hw = 0.75 / G;
  for (let gy = 0; gy < G; gy++)
    for (let gx = 0; gx < G; gx++) {
      const x = (gx + 0.5) / G, y = (gy + 0.5) / G;
      for (const p of prims) {
        let hit = false;
        if (p.t === 'line') {
          const mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2;
          const x1 = mx + (p.x1 - mx) * shrink, y1 = my + (p.y1 - my) * shrink;
          const x2 = mx + (p.x2 - mx) * shrink, y2 = my + (p.y2 - my) * shrink;
          const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1e-9;
          let t = ((x - x1) * dx + (y - y1) * dy) / l2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          hit = (x1 + t * dx - x) ** 2 + (y1 + t * dy - y) ** 2 <= hw * hw;
        } else if (p.t === 'disk') {
          // Kapsama için yalnızca merkez yeterli (nokta tek dokunuşla konur)
          const r = shrink < 1 ? 0.03 : Math.max(p.r, 0.1);
          hit = (x - p.cx) ** 2 + (y - p.cy) ** 2 <= r * r;
        } else {
          const m = 0.5 - 0.35 * shrink; // dolu kare: iç bölge
          hit = x >= p.x + m && x <= p.x + p.w - m && y >= p.y + m && y <= p.y + p.h - m;
        }
        if (hit) { out[gy * G + gx] = 1; break; }
      }
    }
  return out;
}

function rasterStrokes(strokes: Stroke[]): Uint8Array {
  const out = new Uint8Array(G * G);
  for (const s of strokes) {
    const pts = s.length === 1 ? [s[0], s[0]] : s;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * G * 2));
      for (let k = 0; k <= steps; k++) {
        const gx = Math.floor((a.x + ((b.x - a.x) * k) / steps) * G), gy = Math.floor((a.y + ((b.y - a.y) * k) / steps) * G);
        if (gx >= 0 && gy >= 0 && gx < G && gy < G) out[gy * G + gx] = 1;
      }
    }
  }
  return out;
}

function dilate(m: Uint8Array, k: number): Uint8Array {
  const out = new Uint8Array(m.length);
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      if (!m[y * G + x]) continue;
      for (let dy = -k; dy <= k; dy++)
        for (let dx = -k; dx <= k; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < G && yy < G && dx * dx + dy * dy <= k * k + 1) out[yy * G + xx] = 1;
        }
    }
  return out;
}

export interface MatchResult {
  score: number;
  precision: number;
  recall: number;
  accepted: boolean;
  detail: string;
}

/** Tolerans: [en az isabet (precision), en az kapsama (recall)] — otomatik tamamlama ayarıyla eşleşir. */
export function toleranceFor(threshold: number): [number, number] {
  if (threshold <= 0.7) return [0.6, 0.62];
  if (threshold <= 0.85) return [0.7, 0.72];
  if (threshold < 1) return [0.8, 0.82];
  return [0.88, 0.9];
}

const CLASSIC_IDS = new Set(['dot', 'slash', 'backslash', 'cross', 'star', 'fill']);

/**
 * Kullanıcının bir hücredeki çizimini beklenen sembolün geometrisiyle karşılaştırır.
 *  - isabet (precision): çizilen mürekkebin ne kadarı beklenen iskelete yakın
 *    → yanlış yön, fazladan çizgi, yanlış konum cezalandırılır
 *  - kapsama (recall): beklenen iskeletin (uçlardan %15 kısaltılmış) ne kadarı çizimle
 *    kapsanıyor → eksik veya çok kısa çizgi cezalandırılır
 *  İkisi de eşiği geçmelidir. Klasik 6'da kural tabanlı sınıflandırıcı kesin
 *  olarak başka bir sembol görürse kabul edilmez.
 */
export function matchSymbol(strokes: Stroke[], expectedId: string, prims: Prim[], tol: [number, number] = [0.7, 0.72]): MatchResult {
  const valid = strokes.filter((s) => s.length);
  if (!valid.length) return { score: 0, precision: 0, recall: 0, accepted: false, detail: 'boş' };
  const user = rasterStrokes(valid);
  const full = dilate(skeleton(prims, 1), TOL);
  const core = skeleton(prims, 0.7);
  const isFill = prims.some((p) => p.t === 'rect');
  const userNear = dilate(user, TOL);
  let u = 0, uIn = 0, s = 0, sHit = 0;
  for (let k = 0; k < G * G; k++) {
    if (user[k]) { u++; if (full[k]) uIn++; }
    if (core[k]) { s++; if (userNear[k]) sHit++; }
  }
  const precision = u ? uIn / u : 0;
  const recall = s ? sHit / s : 0;
  // Darbe bazlı kapsama: beklenen sembolün HER çizgisi ayrı ayrı yeterince çizilmiş olmalı
  // (ör. ⊠ için çerçevenin dört kenarı; toplam oran tek başına yanıltıcıdır)
  let minPart = 1;
  for (const p of prims) {
    if (p.t !== 'line') continue;
    const part = skeleton([p], 0.7);
    let ps = 0, ph = 0;
    for (let k = 0; k < G * G; k++) if (part[k]) { ps++; if (userNear[k]) ph++; }
    if (ps) minPart = Math.min(minPart, ph / ps);
  }
  const score = Math.min(precision, recall, minPart + 0.25);
  let accepted = precision >= tol[0] && recall >= tol[1] && minPart >= tol[1] - 0.02;
  let detail = `isabet=${precision.toFixed(2)} kapsama=${recall.toFixed(2)}`;
  // Dolu kare: iskelet yakınlığı yetmez, gerçek mürekkep kapsaması da gerekir
  if (isFill) {
    const cov = inkCoverage(valid);
    detail += ` mürekkep=${cov.toFixed(2)}`;
    if (cov < 0.3 + (tol[1] - 0.72) * 0.6) accepted = false;
  }
  // Kural tabanlı sınıflandırıcı
  const cls = recognize(valid);
  detail += ` sınıf=${cls.symbol ?? '?'} parça=${minPart.toFixed(2)}`;
  // Klasik kimliklerde kesin farklı sembol → ret
  if (CLASSIC_IDS.has(expectedId) && cls.symbol && cls.symbol !== expectedId && cls.confidence >= 0.8) accepted = false;
  // Tüm sistemlerde: beklenen sembolün kendi çiziminden belirgin şekilde yoğun karalama
  // (karalayarak doldurma) yalnızca ■ yerine geçer
  if (!isFill) {
    // Boşluk kontrolü: sembolün İÇ bölgesinde boş kalması gereken yerler (ör. ⊠'nın dört
    // üçgeni) mürekkeplenmemeli — karalama ile ⊠'yı ayıran tek güvenilir ölçü budur
    const nearLines = dilate(skeleton(prims, 1), 1);
    let hN = 0, hInk = 0;
    for (let gy = 0; gy < G; gy++)
      for (let gx = 0; gx < G; gx++) {
        const cx = (gx + 0.5) / G, cy = (gy + 0.5) / G, k = gy * G + gx;
        if (cx < 0.2 || cx > 0.8 || cy < 0.2 || cy > 0.8 || nearLines[k]) continue;
        hN++;
        if (user[k]) hInk++;
      }
    detail += ` iç-boşluk=${hInk}/${hN}`;
    if (hN >= 4 && hInk / hN > 0.25) accepted = false;
    const own = inkCoverage(prims.flatMap((p): Stroke[] => (p.t === 'line' ? [[{ x: p.x1, y: p.y1 }, { x: p.x2, y: p.y2 }]] : p.t === 'disk' ? [[{ x: p.cx, y: p.cy }]] : [])));
    if (inkCoverage(valid) > own + 0.22) accepted = false;
  }
  return { score, precision, recall, accepted, detail };
}
