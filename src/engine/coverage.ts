/**
 * Alt piksel doluluk maskeleri (Smart Assisted Coloring).
 *
 * Her kısmen boyanmış hücre M×M (32×32 = 1024) bitlik bir maske taşır:
 * 32 adet Uint32 = 128 bayt. Maske yalnızca kısmen boyanmış hücreler için
 * oluşturulur; tamamlanan hücrenin maskesi silinir (bellek: 15.000 hücrenin
 * tamamı yarım kalsa bile ≈ 1,9 MB).
 *
 * Doluluk = benzersiz set edilmiş bit sayısı / 1024. Aynı yerden tekrar
 * geçmek bitleri yeniden set eder ama sayıyı artırmaz; mesafe veya süre
 * hiçbir şekilde hesaba katılmaz.
 *
 * Fırça izi, ardışık iki örnek nokta arasındaki değişken yarıçaplı bir
 * "kapsül" olarak döşenir: hızlı hareketlerde örnekler arası boşluk kalmaz.
 * Tüm koordinatlar HÜCRE uzayındadır (1 birim = 1 hücre); yakınlaştırma
 * düzeyi veriyi etkilemez.
 */

export const M = 32;
export const BITS = M * M;
export const WORDS = BITS / 32; // satır başına bir Uint32

export function newMask(): Uint32Array {
  return new Uint32Array(WORDS);
}

export function popcount32(v: number): number {
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function countBits(mask: Uint32Array): number {
  let c = 0;
  for (let i = 0; i < mask.length; i++) c += popcount32(mask[i]);
  return c;
}

export function getBit(mask: Uint32Array, u: number, v: number): boolean {
  return ((mask[v] >>> u) & 1) === 1;
}

/**
 * (cx, cy) hücresinin maskesine A→B kapsülünü döşer. A ve B hücre
 * uzayındadır; ra/rb hücre birimi cinsinden yarıçaplardır.
 * Döndürür: yeni set edilen bit sayısı.
 */
export function stampCapsule(
  mask: Uint32Array, cx: number, cy: number,
  ax: number, ay: number, ra: number, bx: number, by: number, rb: number,
): number {
  // Yerel (hücre içi 0..1) koordinatlar
  ax -= cx; ay -= cy; bx -= cx; by -= cy;
  const rmax = Math.max(ra, rb);
  const minX = Math.min(ax, bx) - rmax, maxX = Math.max(ax, bx) + rmax;
  const minY = Math.min(ay, by) - rmax, maxY = Math.max(ay, by) + rmax;
  const u0 = Math.max(0, Math.floor(minX * M)), u1 = Math.min(M - 1, Math.ceil(maxX * M));
  const v0 = Math.max(0, Math.floor(minY * M)), v1 = Math.min(M - 1, Math.ceil(maxY * M));
  if (u0 > u1 || v0 > v1) return 0;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let added = 0;
  for (let v = v0; v <= v1; v++) {
    const py = (v + 0.5) / M;
    let row = mask[v];
    const before = row;
    for (let u = u0; u <= u1; u++) {
      if ((row >>> u) & 1) continue;
      const px = (u + 0.5) / M;
      let t = len2 > 1e-12 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + t * dx - px, ey = ay + t * dy - py;
      const r = ra + (rb - ra) * t;
      if (ex * ex + ey * ey <= r * r) row |= 1 << u;
    }
    if (row !== before) {
      added += popcount32((row ^ before) >>> 0);
      mask[v] = row >>> 0;
    }
  }
  return added;
}

/** Maskenin taban-64 kodlaması (kayıt için). */
export function maskToBase64(mask: Uint32Array): string {
  const bytes = new Uint8Array(mask.buffer, mask.byteOffset, mask.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

export function maskFromBase64(b64: string): Uint32Array {
  const s = atob(b64);
  const bytes = new Uint8Array(WORDS * 4);
  for (let i = 0; i < Math.min(s.length, bytes.length); i++) bytes[i] = s.charCodeAt(i);
  return new Uint32Array(bytes.buffer);
}
