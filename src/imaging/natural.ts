/**
 * Doğal Piksel motoru — çekirdek (v0.3.2).
 *
 * Referans işlem zinciri (ImageMagick):
 *   magick input -filter Box -resize 90x120! base.png
 *   magick base.png -quantize Lab +dither -colors 32 output.png
 *
 * Bu dosya iki adımı ImageMagick 6.9'un algoritmalarına sadık biçimde TypeScript'e taşır:
 *  1) boxResizeSrgb: Box süzgeciyle küçültme. ImageMagick gibi sRGB (gamma) değerlerinin
 *     ortalaması alınır ve pencere [kesik(merkez − destek + ½), kesik(merkez + destek + ½))
 *     kuralıyla seçilir; bütün örneklerin ağırlığı 1'dir.
 *  2) quantizeLabIM: "-quantize Lab +dither -colors N". ImageMagick'in renk ağacı
 *     (octree, 8 düzey) Lab uzayında kurulur: L/100, a/255 + ½, b/255 + ½ (16 bit nicem).
 *     Her düğüm, piksellerin düğüm merkezine uzaklıklarının toplamını (nicemleme hatası)
 *     taşır; en küçük hatalı düğümler üst düğüme katılarak renk sayısı N'ye indirilir
 *     (bazen N'nin altına düşer: ör. 32 → 27–28 gerçek renk). Her renk, düğümündeki
 *     piksellerin ortalamasıdır; pikseller ağaçta en derin düğümün kardeşleri arasında
 *     en yakın renge atanır. Titreşim (dither) yoktur.
 *
 * Kontrast, doygunluk, keskinlik, ten düzeltmesi veya bölge sadeleştirmesi YAPILMAZ.
 * Doğrulama: tests/v032.test.ts ve scripts/natural-report.ts (ImageMagick çıktısıyla hücre hücre).
 */
import type { CropRect, RgbaImage } from './image';

// ---------------------------------------------------------------------------
// 1) Box küçültme (sRGB değerlerinde, ImageMagick penceresi)

const EPS = 1e-12; // MagickEpsilon

function boxWindows(srcLen: number, dst: number): Int32Array {
  // [start, stop) çiftleri (kırpılmış alan koordinatlarında), ImageMagick HorizontalFilter ile aynı
  const out = new Int32Array(dst * 2);
  const factor = dst / srcLen;
  const scale = Math.max(1 / factor + EPS, 1);
  let support = scale * 0.5;
  if (support < 0.5) support = 0.5;
  for (let i = 0; i < dst; i++) {
    const bisect = (i + 0.5) / factor + EPS;
    const start = Math.trunc(Math.max(bisect - support + 0.5, 0));
    const stop = Math.trunc(Math.min(bisect + support + 0.5, srcLen));
    out[i * 2] = start;
    out[i * 2 + 1] = Math.max(stop, start + 1);
  }
  return out;
}

/**
 * Kırpılmış alanı w×h'ye Box süzgeciyle küçültür; sonuç 8 bit sRGB (+ alfa).
 * ImageMagick gibi iki geçişlidir (ölçek oranı büyük olan eksen önce) ve ara sonuç
 * 16 bite yuvarlanır; böylece referans çıktıyla bit düzeyinde aynı sonuç elde edilir.
 */
export function boxResizeSrgb(img: RgbaImage, crop: CropRect, w: number, h: number): RgbaImage {
  const cx = Math.round(crop.x), cy = Math.round(crop.y), cw = Math.round(crop.w), ch = Math.round(crop.h);
  const W = img.width, d = img.data;
  // kaynak → 16 bit, alfa ön çarpımsız (opak görüntülerde ImageMagick ile aynı)
  const src = new Float64Array(cw * ch * 4);
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      const k = ((cy + y) * W + cx + x) * 4, o = (y * cw + x) * 4;
      src[o] = d[k] * 257; src[o + 1] = d[k + 1] * 257; src[o + 2] = d[k + 2] * 257; src[o + 3] = d[k + 3] * 257;
    }
  const xf = w / cw, yf = h / ch;
  const pass = (a: Float64Array, aw: number, ah: number, horizontal: boolean, dst: number): Float64Array => {
    const win = boxWindows(horizontal ? aw : ah, dst);
    const ow = horizontal ? dst : aw, oh = horizontal ? ah : dst;
    const out = new Float64Array(ow * oh * 4);
    for (let oy = 0; oy < oh; oy++)
      for (let ox = 0; ox < ow; ox++) {
        const t = horizontal ? ox : oy, s0 = win[t * 2], s1 = win[t * 2 + 1], k = 1 / (s1 - s0);
        let r = 0, g = 0, b = 0, al = 0;
        for (let j = s0; j < s1; j++) {
          const i = (horizontal ? oy * aw + j : j * aw + ox) * 4;
          r += a[i]; g += a[i + 1]; b += a[i + 2]; al += a[i + 3];
        }
        const o = (oy * ow + ox) * 4;
        out[o] = clampQ(r * k); out[o + 1] = clampQ(g * k); out[o + 2] = clampQ(b * k); out[o + 3] = clampQ(al * k);
      }
    return out;
  };
  const res = xf > yf ? pass(pass(src, cw, ch, true, w), w, ch, false, h) : pass(pass(src, cw, ch, false, h), cw, h, true, w);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h * 4; i++) out[i] = to8(res[i]);
  return { width: w, height: h, data: out };
}

// ---------------------------------------------------------------------------
// 2) ImageMagick Lab dönüşümleri (16 bit nicem birimi)

const QR = 65535, QS = 1 / 65535;
const D65X = 0.95047, D65Y = 1.0, D65Z = 1.08883;
const CIEEps = 216 / 24389, CIEK = 24389 / 27;
const clampQ = (v: number) => (v <= 0 ? 0 : v >= QR ? QR : Math.floor(v + 0.5));
const toChar = (q: number) => (((q + 128) - ((q + 128) >> 8)) >> 8); // ScaleQuantumToChar (ağaç düğümleri)
/** PNG yazarken 16 → 8 bit: ImageMagick çıktısıyla ölçüldü (kesme). */
const to8 = (q: number) => Math.floor(q / 257);

function decodeGamma(p: number) { // p: nicem
  return p <= 0.0404482362771076 * QR ? p / 12.92 : QR * Math.pow((QS * p + 0.055) / 1.055, 2.4);
}
function encodeGamma(p: number) {
  return p <= 0.0031306684425005883 * QR ? 12.92 * p : QR * (1.055 * Math.pow(QS * p, 1 / 2.4) - 0.055);
}

/** sRGB (8 bit) → ImageMagick Lab nicemleri [L, a, b] (0..65535). */
export function srgb8ToLabQ(r8: number, g8: number, b8: number): [number, number, number] {
  return srgbQToLabQ(r8 * 257, g8 * 257, b8 * 257);
}
/** sRGB (16 bit nicem) → ImageMagick Lab nicemleri. */
export function srgbQToLabQ(rq: number, gq: number, bq: number): [number, number, number] {
  const r = QS * decodeGamma(rq), g = QS * decodeGamma(gq), b = QS * decodeGamma(bq);
  const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
  const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const Z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b;
  const f = (t: number) => (t > CIEEps ? Math.cbrt(t) : (CIEK * t + 16) / 116);
  const x = f(X / D65X), y = f(Y / D65Y), z = f(Z / D65Z);
  const L = (116 * y - 16) / 100, A = (500 * (x - y)) / 255 + 0.5, B = (200 * (y - z)) / 255 + 0.5;
  return [clampQ(QR * L), clampQ(QR * A), clampQ(QR * B)];
}

/** ImageMagick Lab nicemleri → sRGB 8 bit. */
export function labQToSrgb8(Lq: number, Aq: number, Bq: number): [number, number, number] {
  const q = labQToSrgbQ(Lq, Aq, Bq);
  return [to8(q[0]), to8(q[1]), to8(q[2])];
}
/** ImageMagick Lab nicemleri → sRGB 16 bit nicem. */
export function labQToSrgbQ(Lq: number, Aq: number, Bq: number): [number, number, number] {
  const L = 100 * QS * Lq, a = 255 * (QS * Aq - 0.5), b = 255 * (QS * Bq - 0.5);
  let y = (L + 16) / 116, x = y + a / 500, z = y - b / 200;
  x = x * x * x > CIEEps ? x * x * x : (116 * x - 16) / CIEK;
  y = L > CIEK * CIEEps ? y * y * y : L / CIEK;
  z = z * z * z > CIEEps ? z * z * z : (116 * z - 16) / CIEK;
  const X = D65X * x, Y = D65Y * y, Z = D65Z * z;
  const r = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z;
  const g = -0.969266 * X + 1.8760108 * Y + 0.041556 * Z;
  const bb = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;
  return [clampQ(encodeGamma(QR * r)), clampQ(encodeGamma(QR * g)), clampQ(encodeGamma(QR * bb))];
}

// ---------------------------------------------------------------------------
// 3) ImageMagick renk ağacı (octree) nicemlemesi

interface Node {
  parent: Node | null;
  child: (Node | null)[];
  id: number;
  level: number;
  unique: number;
  tr: number; tg: number; tb: number;
  err: number;
  color: number;
}

const MAX_DEPTH = 8;

function nodeId(r: number, g: number, b: number, index: number) {
  return ((toChar(r) >> index) & 1) | (((toChar(g) >> index) & 1) << 1) | (((toChar(b) >> index) & 1) << 2);
}

export interface QuantizeResult {
  /** sRGB 8 bit palet (yalnız kullanılan renkler). */
  palette: [number, number, number][];
  /** Her piksel için palet sırası (alfa < ½ olanlar −1). */
  index: Int16Array;
}

/**
 * "-quantize Lab +dither -colors maxColors" eşdeğeri. pixels: RGBA 8 bit.
 * Saydam pikseller (alfa < 128) nicemlemeye katılmaz.
 */
export function quantizeLabIM(img: RgbaImage, maxColors: number): QuantizeResult {
  const n = img.width * img.height, d = img.data;
  const lab = new Int32Array(n * 3);
  const use = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (d[i * 4 + 3] < 128) continue;
    use[i] = 1;
    const q = srgb8ToLabQ(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    lab[i * 3] = q[0]; lab[i * 3 + 1] = q[1]; lab[i * 3 + 2] = q[2];
  }
  const mk = (parent: Node | null, id: number, level: number): Node => ({ parent, child: [null, null, null, null, null, null, null, null], id, level, unique: 0, tr: 0, tg: 0, tb: 0, err: 0, color: -1 });
  const root = mk(null, 0, 0);
  let nodes = 1, colors = 0;
  const mid0 = QR / 2;
  // Ağaç derinliği: log4(renk) + 1 (titreşim yok). Renk sayısı aşılınca ağaç bu derinliğe
  // budanır ve kalan satırlar bu derinliğe kadar sınıflandırılır (ImageMagick 6.9).
  let depth = 1;
  for (let c = maxColors; c !== 0; c >>= 2) depth++;
  // gri tonlu görüntüde ImageMagick tam derinlik (8) kullanır
  let gray = true;
  for (let i = 0; i < n && gray; i++) if (use[i] && (d[i * 4] !== d[i * 4 + 1] || d[i * 4 + 1] !== d[i * 4 + 2])) gray = false;
  if (gray) depth = MAX_DEPTH;
  depth = Math.max(2, Math.min(MAX_DEPTH, depth));
  let maxLevel = MAX_DEPTH;
  const pruneMerge = (node: Node) => {
    for (const c of node.child) if (c) pruneMerge(c);
    if (nodes > maxColors) {
      const p = node.parent!;
      p.unique += node.unique; p.tr += node.tr; p.tg += node.tg; p.tb += node.tb;
      p.child[node.id] = null;
      nodes--;
    }
  };
  const pruneToDepth = (node: Node) => {
    for (const c of node.child) if (c) pruneToDepth(c);
    if (node.level > depth) pruneMerge(node);
  };
  const W = img.width;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!use[i]) continue;
      const r = lab[i * 3], g = lab[i * 3 + 1], b = lab[i * 3 + 2];
      let bisect = (QR + 1) / 2, mr = mid0, mg = mid0, mb = mid0, node = root, index = MAX_DEPTH - 1;
      for (let level = 1; level <= maxLevel; level++) {
        bisect *= 0.5;
        const id = nodeId(r, g, b, index);
        mr += id & 1 ? bisect : -bisect;
        mg += id & 2 ? bisect : -bisect;
        mb += id & 4 ? bisect : -bisect;
        if (!node.child[id]) { node.child[id] = mk(node, id, level); nodes++; if (level === maxLevel) colors++; }
        node = node.child[id]!;
        const er = QS * (r - mr), eg = QS * (g - mg), eb = QS * (b - mb);
        node.err += Math.sqrt(er * er + eg * eg + eb * eb);
        root.err += node.err;
        index--;
      }
      node.unique++;
      node.tr += QS * r; node.tg += QS * g; node.tb += QS * b;
    }
    if (maxLevel === MAX_DEPTH && colors > maxColors) { pruneToDepth(root); maxLevel = depth; }
  }

  // İndirgeme (en küçük hatalı düğümler üst düğüme katılır)
  let pruning = 0, next = 0;
  const reduce = (node: Node) => {
    for (const c of node.child) if (c) reduce(c);
    if (node !== root && node.err <= pruning) pruneMerge(node);
    else {
      if (node.unique > 0) colors++;
      if (node.err < next) next = node.err;
    }
  };
  if (colors > maxColors) {
    // hızlı indirgeme eşiği (ImageMagick: hatalar sıralanır, ~%110 renk bırakılır)
    const errs: number[] = [];
    const flat = (node: Node) => { errs.push(node.err); for (const c of node.child) if (c) flat(c); };
    flat(root);
    errs.sort((a, b) => a - b);
    const keep = Math.floor((110 * (maxColors + 1)) / 100);
    if (nodes > keep) next = errs[nodes - keep];
  }
  while (colors > maxColors) {
    pruning = next;
    next = root.err - 1;
    colors = 0;
    reduce(root);
  }

  // Renk haritası: düğüm ortalaması (Lab nicemi)
  const cmap: [number, number, number][] = [];
  const define = (node: Node) => {
    for (const c of node.child) if (c) define(c);
    if (node.unique > 0) {
      const k = 1 / node.unique;
      cmap.push([clampQ(k * QR * node.tr), clampQ(k * QR * node.tg), clampQ(k * QR * node.tb)]);
      node.color = cmap.length - 1;
    }
  };
  define(root);

  // Atama: en derin düğüm → üst düğümün alt ağacında en yakın renk
  const assign = new Int32Array(n).fill(-1);
  let best = 0, bestD = 0, tr = 0, tg = 0, tb = 0;
  const closest = (node: Node) => {
    for (const c of node.child) if (c) closest(c);
    if (node.unique > 0) {
      const p = cmap[node.color];
      let dd = (p[0] - tr) ** 2;
      if (dd <= bestD) { dd += (p[1] - tg) ** 2; if (dd <= bestD) { dd += (p[2] - tb) ** 2; if (dd <= bestD) { bestD = dd; best = node.color; } } }
    }
  };
  for (let i = 0; i < n; i++) {
    if (!use[i]) continue;
    // ImageMagick sınıflandırmadan sonra görüntüyü sRGB'ye, atamadan önce yeniden Lab'a çevirir
    const s16 = labQToSrgbQ(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]);
    [tr, tg, tb] = srgbQToLabQ(s16[0], s16[1], s16[2]);
    let node = root;
    for (let index = MAX_DEPTH - 1; index > 0; index--) {
      const c = node.child[nodeId(tr, tg, tb, index)];
      if (!c) break;
      node = c;
    }
    bestD = 4 * (QR + 1) * (QR + 1) + 1;
    best = 0;
    closest(node.parent ?? node);
    assign[i] = best;
  }

  // sRGB'ye dönüş; dönüşte aynı 8 bit renge düşen girdiler birleşir (ImageMagick çıktısı gibi)
  const rgb = cmap.map((c) => labQToSrgb8(c[0], c[1], c[2]));
  const keyIdx = new Map<number, number>();
  const palette: [number, number, number][] = [];
  const remap = rgb.map((c) => {
    const k = (c[0] << 16) | (c[1] << 8) | c[2];
    let j = keyIdx.get(k);
    if (j === undefined) { j = palette.length; palette.push(c); keyIdx.set(k, j); }
    return j;
  });
  // yalnız kullanılan renkler
  const usedC = new Uint8Array(palette.length);
  for (let i = 0; i < n; i++) if (assign[i] >= 0) usedC[remap[assign[i]]] = 1;
  const final: [number, number, number][] = [];
  const fin = palette.map((c, j) => (usedC[j] ? (final.push(c), final.length - 1) : -1));
  const index = new Int16Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (assign[i] >= 0) index[i] = fin[remap[assign[i]]];
  return { palette: final, index };
}
