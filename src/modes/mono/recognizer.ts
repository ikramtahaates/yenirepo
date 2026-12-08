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
