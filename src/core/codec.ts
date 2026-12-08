import { BLANK, type DecodedTemplate, type Template } from './types';

/** Uint8Array → base64 (tarayıcı ve Node 18+ uyumlu). */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Hücre matrisini çalışma uzunluğu kodlaması (RLE) ile sıkıştırır.
 * Biçim: [değer, uzunluk] çiftleri, uzunluk 1..255.
 * Piksel sanatı büyük düz alanlar içerdiğinden genellikle 3-8 kat küçülür.
 */
export function encodeCells(cells: Uint8Array): string {
  const out: number[] = [];
  let i = 0;
  while (i < cells.length) {
    const v = cells[i];
    let run = 1;
    while (i + run < cells.length && cells[i + run] === v && run < 255) run++;
    out.push(v, run);
    i += run;
  }
  return bytesToBase64(Uint8Array.from(out));
}

export function decodeCells(b64: string, size: number): Uint8Array {
  const rle = base64ToBytes(b64);
  const cells = new Uint8Array(size);
  let p = 0;
  for (let i = 0; i + 1 < rle.length; i += 2) {
    const v = rle[i];
    const run = rle[i + 1];
    cells.fill(v, p, Math.min(size, p + run));
    p += run;
  }
  if (p !== size) throw new Error(`Şablon boyutu uyuşmuyor: ${p} != ${size}`);
  return cells;
}

export function decodeTemplate<T extends Template>(meta: T): DecodedTemplate<T> {
  const cells = decodeCells(meta.cells, meta.width * meta.height);
  const counts = new Uint32Array(meta.palette.length);
  let total = 0;
  for (let i = 0; i < cells.length; i++) {
    const v = cells[i];
    if (v === BLANK) continue;
    if (v >= counts.length) throw new Error(`Geçersiz palet indeksi ${v} (${meta.id})`);
    counts[v]++;
    total++;
  }
  return { meta, cells, counts, total };
}

/** Bit dizisi (boyanmış hücreler) kodlama. */
export function encodeBits(bits: Uint8Array): string {
  const packed = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) if (bits[i]) packed[i >> 3] |= 1 << (i & 7);
  return bytesToBase64(packed);
}

export function decodeBits(b64: string, size: number): Uint8Array {
  const packed = base64ToBytes(b64);
  const bits = new Uint8Array(size);
  for (let i = 0; i < size; i++) bits[i] = (packed[i >> 3] >> (i & 7)) & 1;
  return bits;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

/** Hücre sayısı ve palet boyutuna göre zorluk seviyesi (proje tanımı §9). */
export function difficultyFor(cellCount: number, paletteSize: number) {
  const score = cellCount * (0.6 + paletteSize / 30);
  if (score < 350) return 'cok-kolay' as const;
  if (score < 1000) return 'kolay' as const;
  if (score < 2600) return 'orta' as const;
  if (score < 6500) return 'zor' as const;
  return 'uzman' as const;
}

export const DIFFICULTY_LABEL: Record<string, string> = {
  'cok-kolay': 'Çok kolay',
  kolay: 'Kolay',
  orta: 'Orta',
  zor: 'Zor',
  uzman: 'Uzman',
  usta: 'Usta',
  ekstrem: 'Ekstrem',
};
