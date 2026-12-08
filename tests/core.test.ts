import { describe, expect, it } from 'vitest';
import { decodeBits, decodeCells, decodeTemplate, encodeBits, encodeCells } from '../src/core/codec';
import { BLANK, type ColorTemplate } from '../src/core/types';
import { Board } from '../src/engine/Board';
import { Viewport } from '../src/engine/Viewport';
import templates from '../src/content/generated/templates.json';

describe('codec', () => {
  it('RLE hücre kodlaması gidiş-dönüş', () => {
    const cells = new Uint8Array(1000).map((_, i) => (i % 97 < 60 ? 3 : i % 7));
    cells[5] = BLANK;
    expect(Array.from(decodeCells(encodeCells(cells), cells.length))).toEqual(Array.from(cells));
  });
  it('uzun koşular (>255) doğru bölünür', () => {
    const cells = new Uint8Array(2000).fill(1);
    expect(decodeCells(encodeCells(cells), 2000).every((v) => v === 1)).toBe(true);
  });
  it('bit dizisi gidiş-dönüş', () => {
    const bits = new Uint8Array(77).map((_, i) => (i * 7) % 3 === 0 ? 1 : 0);
    expect(Array.from(decodeBits(encodeBits(bits), 77))).toEqual(Array.from(bits));
  });
  it('yanlış boyut hata verir', () => {
    expect(() => decodeCells(encodeCells(new Uint8Array(10)), 11)).toThrow();
  });
});

describe('yerleşik içerik', () => {
  it('en az 5 renkli + 5 monokrom şablon', () => {
    const t = templates as { kind: string }[];
    expect(t.filter((x) => x.kind === 'color').length).toBeGreaterThanOrEqual(5);
    expect(t.filter((x) => x.kind === 'monochrome').length).toBeGreaterThanOrEqual(5);
  });
  it('tüm şablonlar çözülür, benzersiz id, geçerli palet', () => {
    const ids = new Set<string>();
    for (const t of templates as ColorTemplate[]) {
      expect(ids.has(t.id)).toBe(false);
      ids.add(t.id);
      const d = decodeTemplate(t);
      expect(d.total).toBeGreaterThan(50);
      for (let k = 0; k < t.palette.length; k++) expect(d.counts[k]).toBeGreaterThanOrEqual(0);
    }
  });
  it('ikiz şablonlar birbirini gösterir', () => {
    const t = templates as { id: string; twinId?: string }[];
    for (const x of t.filter((y) => y.twinId)) expect(t.find((y) => y.id === x.twinId)?.twinId).toBe(x.id);
  });
});

function tiny(): ColorTemplate {
  // 4×2: 0 0 1 1 / 0 B 1 1
  const cells = new Uint8Array([0, 0, 1, 1, 0, BLANK, 1, 1]);
  return { id: 't', kind: 'color', geometry: 'square', title: 'T', collection: 'x', width: 4, height: 2, palette: [{ hex: '#ff0000' }, { hex: '#00ff00' }], cells: encodeCells(cells) };
}

describe('Board', () => {
  it('yanlış renk boyamaz, doğru renk boyar, BLANK boyanmaz', () => {
    const b = new Board(decodeTemplate(tiny()));
    expect(b.total).toBe(7);
    expect(b.tryPaint(0, 1)).toBe(false);
    expect(b.tryPaint(0, 0)).toBe(true);
    expect(b.tryPaint(0, 0)).toBe(false); // ikinci kez
    expect(b.tryPaint(5, 0)).toBe(false);
    expect(b.paintedCount).toBe(1);
  });
  it('darbe geri alma ve iptal', () => {
    const b = new Board(decodeTemplate(tiny()));
    b.beginStroke(); b.tryPaint(0, 0); b.tryPaint(1, 0); b.endStroke();
    b.beginStroke(); b.tryPaint(4, 0); b.revertStroke();
    expect(b.paintedCount).toBe(2);
    b.undo();
    expect(b.paintedCount).toBe(0);
    expect(b.remaining[0]).toBe(3);
  });
  it('renk bitince ve resim bitince olay yayınlar', () => {
    const b = new Board(decodeTemplate(tiny()));
    const done: number[] = []; let complete = 0;
    b.events = { onPaletteDone: (i) => done.push(i), onComplete: () => complete++ };
    [0, 1, 4].forEach((i) => b.tryPaint(i, 0));
    expect(done).toEqual([0]);
    [2, 3, 6, 7].forEach((i) => b.tryPaint(i, 1));
    expect(complete).toBe(1);
    expect(b.complete).toBe(true);
    expect(b.canUndo()).toBe(false);
  });
  it('kayıtlı ilerlemeden geri yükler', () => {
    const p = new Uint8Array(8); p[0] = 1; p[2] = 1; p[5] = 1; // 5 BLANK, sayılmamalı
    const b = new Board(decodeTemplate(tiny()), p);
    expect(b.paintedCount).toBe(2);
    expect(Array.from(b.remaining)).toEqual([2, 3]);
  });
  it('en yakın boyanmamış hücre ve sıradaki renk', () => {
    const b = new Board(decodeTemplate(tiny()));
    expect(b.findNearest(1, 3, 1)).toBe(7);
    [0, 1, 4].forEach((i) => b.tryPaint(i, 0));
    expect(b.nextUnfinished(1)).toBe(1);
  });
});

describe('Viewport', () => {
  it('yakınlaştırmada odak noktası sabit kalır', () => {
    const v = new Viewport(40, 30);
    v.setSize(400, 300); v.fit();
    const before = v.toCell(123, 77);
    v.zoomAt(2.5, 123, 77);
    const after = v.toCell(123, 77);
    expect(after.cx).toBeCloseTo(before.cx, 6);
    expect(after.cy).toBeCloseTo(before.cy, 6);
  });
  it('ekran → hücre indeksi', () => {
    const v = new Viewport(10, 10);
    v.setSize(100, 100); v.scale = 10; v.tx = 0; v.ty = 0;
    expect(v.cellIndexAt(15, 25)).toBe(21);
    expect(v.cellIndexAt(-1, 5)).toBe(-1);
  });
});

describe('yakınlaştırma aralığı', () => {
  it('en az 1×–20× (ekrana sığdır ölçeğine göre), büyük görsellerde 160 px/hücre', () => {
    const v = new Viewport(140, 105);
    v.setSize(834, 1000);
    const fit = v.fitScale();
    expect(v.maxScale / fit).toBeGreaterThanOrEqual(20);
    expect(v.maxScale).toBeGreaterThanOrEqual(160);
    v.fit();
    v.zoomAt(1000, 400, 500);
    expect(v.scale).toBe(v.maxScale);
  });
});
