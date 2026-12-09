/**
 * Hedef çözünürlükte çizilmiş özgün mini piksel çizimler (Anı Takvimi v0.6.1, Mini Boyama Dünyası v0.7.0).
 *
 * Biçim:
 *   == anahtar|renkli/sb|Başlık[|ayna|aynaxy]
 *   renk X=rrggbb Y=rrggbb …
 *   <satırlar>   "." = saydam (boyanmaz)
 *   nokta x,y=X …   (isteğe bağlı tek piksel düzeltmeleri; aynadan sonra uygulanır)
 *
 * "ayna": satırlar sol yarıdır, sağ yarı yansıtılır (satırlar soldan "." ile tamamlanır: sağ kenar eksen).
 * "aynaxy": ayrıca dikey yansıma. Aynasız çizimlerde kısa satırlar sağdan "." ile tamamlanır.
 * Dönüşüm değiştirilmemiş Doğal Piksel motoruyla yapılır (bu çözünürlükte birebir).
 */
import { convertNatural } from '../../src/imaging/naturalPipeline';
import { decodeTemplate, encodeCells } from '../../src/core/codec';
import { BLANK, type Template } from '../../src/core/types';
import type { RgbaImage } from '../../src/imaging/image';

export interface Sprite { key: string; kind: 'color' | 'monochrome'; title: string; colors: Record<string, string>; rows: string[] }

export function parseSprites(text: string, opts: { pad?: boolean } = {}): Sprite[] {
  const out: Sprite[] = [];
  let cur: (Sprite & { mirror: '' | 'x' | 'xy'; points: string[] }) | null = null;
  const done = () => {
    if (!cur) return;
    let rows = cur.rows;
    if (opts.pad) {
      const w = Math.max(...rows.map((r) => r.length));
      rows = rows.map((r) => (cur!.mirror ? r.padStart(w, '.') : r.padEnd(w, '.')));
    }
    if (cur.mirror) rows = rows.map((r) => r + [...r].reverse().join(''));
    if (cur.mirror === 'xy') rows = [...rows, ...[...rows].reverse()];
    const w = rows[0].length;
    rows.forEach((r, i) => { if (r.length !== w) throw new Error(`"${cur!.key} ${cur!.title}": satır ${i} genişliği ${r.length} ≠ ${w}`); });
    const grid = rows.map((r) => [...r]);
    for (const p of cur.points) {
      const m = /^(\d+),(\d+)=(.)$/.exec(p);
      if (!m) throw new Error(`nokta? ${p}`);
      grid[+m[2]][+m[1]] = m[3];
    }
    rows = grid.map((r) => r.join(''));
    // boş kenar satır/sütunlarını kırp (saydam kenarlar boyanmaz ama ızgarayı büyütmesin)
    if (opts.pad) {
      while (rows.length && /^\.+$/.test(rows[0])) rows.shift();
      while (rows.length && /^\.+$/.test(rows[rows.length - 1])) rows.pop();
      let l = 0, r = rows[0].length;
      while (rows.every((x) => x[l] === '.')) l++;
      while (rows.every((x) => x[r - 1] === '.')) r--;
      rows = rows.map((x) => x.slice(l, r));
    }
    for (const r of rows) for (const ch of r) if (ch !== '.' && !cur.colors[ch]) throw new Error(`"${cur.key}": tanımsız renk "${ch}"`);
    out.push({ key: cur.key, kind: cur.kind, title: cur.title, colors: cur.colors, rows });
    cur = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('== ')) {
      done();
      const [key, k, title, mir = ''] = line.slice(3).split('|');
      cur = { key, kind: k === 'sb' ? 'monochrome' : 'color', title, colors: {}, rows: [], mirror: mir === 'aynaxy' ? 'xy' : mir === 'ayna' ? 'x' : '', points: [] };
    } else if (line.startsWith('renk ')) {
      for (const kv of line.slice(5).trim().split(/\s+/)) { const [c, hex] = kv.split('='); cur!.colors[c] = hex; }
    } else if (line.startsWith('nokta ')) cur!.points.push(...line.slice(6).trim().split(/\s+/));
    else cur!.rows.push(line.trim());
  }
  done();
  return out;
}

/** Uzun kenarı en az `min` hücre olacak şekilde saydam kenarlarla ortalar (boyanacak hücre değişmez). */
export function padToMin(s: Sprite, min: number): Sprite {
  const h = s.rows.length, w = s.rows[0].length;
  if (Math.max(w, h) >= min) return s;
  const W = Math.max(w, w >= h ? min : w), H = Math.max(h, h > w ? min : h);
  const l = Math.floor((W - w) / 2), t = Math.floor((H - h) / 2);
  const blank = '.'.repeat(W);
  const rows = Array.from({ length: H }, (_, y) => (y < t || y >= t + h ? blank : '.'.repeat(l) + s.rows[y - t] + '.'.repeat(W - w - l)));
  return { ...s, rows };
}

export function spriteImage(s: Sprite): RgbaImage {
  const h = s.rows.length, w = s.rows[0].length;
  const d = new Uint8ClampedArray(w * h * 4);
  s.rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === '.') return;
    const n = parseInt(s.colors[ch], 16);
    d.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, 255], (y * w + x) * 4);
  }));
  return { width: w, height: h, data: d };
}

/** Saydam alanı boyanmaz yap ve kullanılmayan palet girdilerini çıkar. */
function maskAndCompact(t: Template, img: RgbaImage): Template {
  const cells = Uint8Array.from(decodeTemplate(t).cells);
  for (let i = 0; i < cells.length; i++) if (img.data[i * 4 + 3] < 128) cells[i] = BLANK;
  const used = [...new Set([...cells].filter((v) => v !== BLANK))].sort((a, b) => a - b);
  const remap = new Map(used.map((v, i) => [v, i]));
  for (let i = 0; i < cells.length; i++) if (cells[i] !== BLANK) cells[i] = remap.get(cells[i])!;
  return { ...t, palette: used.map((v) => t.palette[v]) as never, cells: encodeCells(cells) };
}

/** Çizimi Doğal Piksel motoruyla (değiştirilmeden) şablona çevirir. */
export function spriteTemplate(s: Sprite, id: string, collection: string): Template {
  const img = spriteImage(s);
  const r = convertNatural(s.kind, img, { id, title: s.title, collection, longSide: Math.max(img.width, img.height), colors: 20, crop: { x: 0, y: 0, w: img.width, h: img.height }, symbolSet: 'ton6' });
  const t = maskAndCompact(r.template, img);
  if (t.width !== img.width || t.height !== img.height) throw new Error(`${id}: boyut değişti`);
  return t;
}

export const paintableCount = (t: Template) => [...decodeTemplate(t).cells].filter((v) => v !== BLANK).length;
