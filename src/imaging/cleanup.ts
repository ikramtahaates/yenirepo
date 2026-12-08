/**
 * Küçük bölge temizliği.
 * Dağınık tek piksellik alanlar boyamayı yorucu yapar. Ancak bir göz bebeği
 * ya da yıldız gibi yüksek kontrastlı küçük ayrıntılar korunmalıdır. Bu nedenle
 * küçük bölge, yalnızca komşu rengine algısal olarak yakınsa (ΔE < protectDelta)
 * birleştirilir.
 */
import { BLANK } from '../core/types';
import { deltaE2000, type Lab } from './color';

export interface RegionStats {
  regions: number;
  singletons: number;
}

/** 4-bağlantılı bölgeleri etiketler. */
export function labelRegions(cells: Uint8Array, w: number, h: number): { labels: Int32Array; sizes: number[]; colors: number[] } {
  const labels = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  const colors: number[] = [];
  const stack: number[] = [];
  for (let i = 0; i < cells.length; i++) {
    if (labels[i] !== -1) continue;
    const id = sizes.length, v = cells[i];
    let size = 0;
    labels[i] = id;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % w, y = (p / w) | 0;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) if (q >= 0 && labels[q] === -1 && cells[q] === v) { labels[q] = id; stack.push(q); }
    }
    sizes.push(size);
    colors.push(v);
  }
  return { labels, sizes, colors };
}

export function regionStats(cells: Uint8Array, w: number, h: number): RegionStats {
  const { sizes, colors } = labelRegions(cells, w, h);
  let singletons = 0;
  sizes.forEach((s, i) => { if (s === 1 && colors[i] !== BLANK) singletons++; });
  return { regions: sizes.length, singletons };
}

/**
 * minSize'dan küçük bölgeleri en çok sınır paylaştığı komşu bölgenin rengine katar.
 * palette verilirse ve komşu renge uzaklık protectDelta'dan büyükse bölge korunur.
 */
export function removeSmallRegions(
  cells: Uint8Array, w: number, h: number, minSize: number, palette?: Lab[], protectDelta = Infinity, passes = 3,
  /** v0.3.0: detay hücreleri (göz, kaş…) — bu hücreleri içeren küçük bölge, komşusundan
   *  protect.delta'dan fazla farklıysa korunur (genel protectDelta'dan daha düşük eşik). */
  protect?: { mask: Uint8Array; delta: number },
): Uint8Array {
  const out = cells.slice();
  for (let pass = 0; pass < passes; pass++) {
    const { labels, sizes } = labelRegions(out, w, h);
    let changed = 0;
    const visited = new Uint8Array(sizes.length);
    // Etiket → üye listesi (sayma sıralaması ile, O(n))
    const start = new Int32Array(sizes.length + 1);
    for (let k = 0; k < sizes.length; k++) start[k + 1] = start[k] + sizes[k];
    const fillPos = start.slice(0, sizes.length);
    const order = new Int32Array(out.length);
    for (let j = 0; j < out.length; j++) order[fillPos[labels[j]]++] = j;
    for (let i = 0; i < out.length; i++) {
      const id = labels[i];
      if (visited[id] || sizes[id] >= minSize || out[i] === BLANK) continue;
      visited[id] = 1;
      // Bölgenin piksellerini ve komşu renk sayımlarını topla
      const members: number[] = [];
      const border = new Map<number, number>();
      for (let m = start[id]; m < start[id + 1]; m++) {
        const j = order[m];
        members.push(j);
        const x = j % w, y = (j / w) | 0;
        const nb = [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1];
        for (const q of nb) if (q >= 0 && labels[q] !== id && out[q] !== BLANK) border.set(out[q], (border.get(out[q]) ?? 0) + 1);
      }
      if (!border.size) continue;
      const own = out[i];
      // En yakın + en çok temas eden komşu rengi seç
      let best = -1, bestScore = -Infinity;
      for (const [c, cnt] of border) {
        const d = palette ? deltaE2000(palette[own], palette[c]) : 0;
        const score = cnt * 4 - d;
        if (score > bestScore) { bestScore = score; best = c; }
      }
      if (palette && deltaE2000(palette[own], palette[best]) > protectDelta) continue;
      if (protect && palette && protect.delta > 0 && members.some((j) => protect.mask[j]) && deltaE2000(palette[own], palette[best]) > protect.delta) continue;
      for (const j of members) out[j] = best;
      changed++;
    }
    if (!changed) break;
  }
  return out;
}

/** Kullanılmayan palet girdilerini atar ve indeksleri yeniden numaralar. */
export function compactPalette<T>(cells: Uint8Array, palette: T[]): { cells: Uint8Array; palette: T[]; map: number[] } {
  const used = new Array(palette.length).fill(0);
  for (const v of cells) if (v !== BLANK) used[v]++;
  const map: number[] = [];
  const out: T[] = [];
  palette.forEach((p, i) => { if (used[i]) { map[i] = out.length; out.push(p); } else map[i] = -1; });
  const c2 = cells.map((v) => (v === BLANK ? BLANK : map[v]));
  return { cells: c2, palette: out, map };
}
