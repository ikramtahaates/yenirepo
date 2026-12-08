/**
 * Akıllı Manuel Boyama Motoru — kabul testleri (motor düzeyi).
 * Tarayıcıdaki gerçek kalem/dokunma olaylarıyla aynı senaryolar scripts/e2e.mjs içinde de test edilir.
 */
import { describe, expect, it } from 'vitest';
import { decodeTemplate, encodeCells } from '../src/core/codec';
import { BLANK, type ColorTemplate } from '../src/core/types';
import { Board } from '../src/engine/Board';
import { BITS, countBits, M, maskFromBase64, maskToBase64, newMask, stampCapsule } from '../src/engine/coverage';
import { clipSegment } from '../src/engine/PaintSession';
import { matchSymbol, toleranceFor, type Stroke } from '../src/modes/mono/recognizer';
import { calibrate } from '../src/modes/mono/symbols';

// 4×2:  A B C C   (A,B = renk 0, yan yana; C = renk 1)
//       1 1 1 1
function board(cells = [0, 0, 1, 1, 1, 1, 1, 1], w = 4, h = 2) {
  const t: ColorTemplate = { id: 't', kind: 'color', geometry: 'square', title: 'T', collection: 'x', width: w, height: h,
    palette: [{ hex: '#e04070' }, { hex: '#40a0e0' }], cells: encodeCells(Uint8Array.from(cells)) };
  return new Board(decodeTemplate(t));
}
const A = 0, B = 1, C = 2;
/** Hücre (cx,cy) içindeki (u,v) alt pikselinin merkezine tam bir alt piksellik nokta. */
const dotAt = (b: Board, cx: number, cy: number, u: number, v: number, sel = 0) => {
  const x = cx + (u + 0.5) / M, y = cy + (v + 0.5) / M, r = 0.3 / M;
  return b.stampSegment(x, y, r, x, y, r, sel);
};
/** İlk n alt pikseli (satır satır) set eden maske. */
function maskWith(n: number) {
  const m = newMask();
  for (let k = 0; k < n; k++) m[(k / M) | 0] |= 1 << k % M;
  return m;
}

describe('doluluk maskesi', () => {
  it('32×32 bit, 128 bayt', () => {
    expect(BITS).toBe(1024);
    expect(newMask().byteLength).toBe(128);
  });
  it('dikey bant tam olarak kapsadığı sütun sayısı kadar bit set eder', () => {
    const m = newMask();
    // x = 0.25 merkezli, yarıçap 8/32 → [0.0, 0.5] → 16 sütun
    const added = stampCapsule(m, 0, 0, 0.25, -5, 8 / M - 1e-9, 0.25, 5, 8 / M - 1e-9);
    expect(added).toBe(16 * 32);
    expect(countBits(m)).toBe(512);
  });
  it('aynı alanın üzerinden tekrar geçmek doluluğu artırmaz', () => {
    const m = newMask();
    const a = stampCapsule(m, 0, 0, 0.1, 0.5, 0.2, 0.9, 0.5, 0.2);
    for (let k = 0; k < 20; k++) expect(stampCapsule(m, 0, 0, 0.1, 0.5, 0.2, 0.9, 0.5, 0.2)).toBe(0);
    expect(countBits(m)).toBe(a);
  });
  it('mesafe değil alan: uzun zikzak aynı bölgede kalırsa doluluk sabit', () => {
    const m = newMask();
    stampCapsule(m, 0, 0, 0.2, 0.2, 0.15, 0.8, 0.8, 0.15);
    const once = countBits(m);
    for (let k = 0; k < 50; k++) stampCapsule(m, 0, 0, 0.8, 0.8, 0.15, 0.2, 0.2, 0.15);
    expect(countBits(m)).toBe(once);
  });
  it('kayıt kodlaması gidiş-dönüş', () => {
    const m = newMask();
    stampCapsule(m, 0, 0, 0.1, 0.3, 0.2, 0.7, 0.9, 0.1);
    expect(Array.from(maskFromBase64(maskToBase64(m)))).toEqual(Array.from(m));
  });
});

describe('otomatik tamamlama eşiği (%85, Dengeli)', () => {
  it('%84 boyanan hücre otomatik tamamlanmıyor', () => {
    const b = board();
    b._injectMask(A, maskWith(859));
    b.beginStroke();
    dotAt(b, 0, 0, 20, 31); // +1 bit → 860/1024 = %83,98
    b.endStroke();
    expect(b.coverageOf(A)).toBeCloseTo(860 / 1024, 6);
    expect(b.painted[A]).toBe(0);
  });
  it('%85 boyanan hücre otomatik tamamlanıyor', () => {
    const b = board();
    b._injectMask(A, maskWith(870)); // %84,96
    b.beginStroke();
    const r = dotAt(b, 0, 0, 31, 31); // +1 → 871/1024 = %85,06
    b.endStroke();
    expect(r.completed).toEqual([A]);
    expect(b.painted[A]).toBe(1);
    expect(b.coverageOf(A)).toBe(1);
    expect(b.masks.has(A)).toBe(false); // maske tamamlanmış duruma geçti
  });
  it('tamamlanan hücre tekrar boyamaya karşı korunur', () => {
    const b = board();
    b._injectMask(A, maskWith(900));
    dotAt(b, 0, 0, 31, 31);
    expect(b.painted[A]).toBe(1);
    const r = b.stampSegment(0, 0.5, 0.5, 1, 0.5, 0.5, 0);
    expect(r.changed).not.toContain(A);
  });
  it('eşik seçenekleri: Rahat %70, Hassas %95, Tamamen manuel %100', () => {
    for (const [th, below, at] of [[0.7, 716, 717], [0.95, 972, 973], [1, 1023, 1024]] as const) {
      const b = board();
      b.threshold = th;
      b._injectMask(A, maskWith(below - 1));
      dotAt(b, 0, 0, (below - 1) % 32, Math.floor((below - 1) / 32));
      expect(b.painted[A]).toBe(0);
      dotAt(b, 0, 0, (at - 1) % 32, Math.floor((at - 1) / 32));
      expect(b.painted[A]).toBe(1);
    }
  });
});

describe('akıllı sınır koruması', () => {
  it('kalem gri (farklı numaralı) hücreye taştığında gri hücre boyanmıyor', () => {
    const b = board();
    b.stampSegment(0.5, 0.5, 0.4, 3.5, 0.5, 0.4, 0); // A→B→C→C boyunca
    expect(b.masks.has(C)).toBe(false);
    expect(b.masks.has(3)).toBe(false);
    expect(b.coverageOf(C)).toBe(0);
  });
  it('seçili numara dışındaki hiçbir hücreye yazılmaz, satır altına taşma da kırpılır', () => {
    const b = board();
    b.stampSegment(0.5, 0.9, 0.6, 1.5, 0.9, 0.6, 0);
    for (let i = 4; i < 8; i++) expect(b.masks.has(i)).toBe(false);
  });
  it('tamamlanmış hücrenin rengi değişmez (darbe onu atlar)', () => {
    const b = board([0, 0, 1, 1, 1, 1, 1, 1]);
    b.tryPaint(C, 1);
    const r = b.stampSegment(2.5, 0.5, 0.6, 2.5, 0.5, 0.6, 1);
    expect(r.changed).not.toContain(C);
  });
});

describe('yan yana aynı renkli hücreler', () => {
  it('örnek: A %90+ → tamamlanır, B ≈%30 kalır, C boyanmaz', () => {
    const b = board();
    b.beginStroke();
    // x ∈ [0, 1.3] dikey bant: A tamamen, B'nin %30'u (10/32 sütun ≈ %31)
    b.stampSegment(0.65, -2, 0.65, 0.65, 3, 0.65, 0);
    b.endStroke();
    expect(b.painted[A]).toBe(1);
    expect(b.painted[B]).toBe(0);
    expect(b.coverageOf(B)).toBeGreaterThan(0.25);
    expect(b.coverageOf(B)).toBeLessThan(0.35);
    expect(b.masks.has(C)).toBe(false);
  });
  it('her hücre bağımsız ilerler; birinin tamamlanması komşusunu tamamlamaz', () => {
    const b = board();
    b.stampSegment(0.5, -1, 0.5, 0.5, 2, 0.5, 0); // yalnızca A
    expect(b.painted[A]).toBe(1);
    expect(b.coverageOf(B)).toBe(0);
  });
  it('aynı hareket içinde eşiğe ulaşan iki hücre de tamamlanır; öncelik yüksek dolulukta', () => {
    const b = board();
    b._injectMask(A, maskWith(800));
    b._injectMask(B, maskWith(860));
    const r = b.stampSegment(-1, 0.99, 0.08, 3, 0.99, 0.08, 0); // iki hücrenin alt kenarı boyunca
    expect(r.completed.length).toBe(2);
    expect(b.coverageOf(A)).toBe(1);
    expect(b.coverageOf(B)).toBe(1);
    expect(r.completed[0]).toBe(B); // daha dolu olan önce
  });
});

describe('geri alma ve kayıt', () => {
  it('tek darbeden etkilenen tüm hücreler (otomatik tamamlanan dahil) önceki hâline döner', () => {
    const b = board();
    b._injectMask(B, maskWith(100));
    b.beginStroke();
    b.stampSegment(0.65, -2, 0.65, 0.65, 3, 0.65, 0);
    b.endStroke();
    expect(b.painted[A]).toBe(1);
    const bBits = Math.round(b.coverageOf(B) * 1024);
    expect(bBits).toBeGreaterThan(100);
    b.undo();
    expect(b.painted[A]).toBe(0);
    expect(b.masks.has(A)).toBe(false);
    expect(Math.round(b.coverageOf(B) * 1024)).toBe(100);
    expect(b.paintedCount).toBe(0);
  });
  it('iki parmak hareketi başlarsa yarım darbe tamamen iptal edilir', () => {
    const b = board();
    b.beginStroke();
    b.stampSegment(0.5, 0.5, 0.3, 1.5, 0.5, 0.3, 0);
    b.revertStroke();
    expect(b.masks.size).toBe(0);
  });
  it('kısmen boyanmış maskeler dışa/içe aktarılınca aynen korunur', () => {
    const b = board();
    b.stampSegment(0.2, 0.2, 0.2, 0.6, 0.4, 0.2, 0);
    const saved = b.exportMasks()!;
    const b2 = board();
    b2.importMasks(saved);
    expect(b2.coverageOf(A)).toBe(b.coverageOf(A));
    expect(Array.from(b2.masks.get(A)!)).toEqual(Array.from(b.masks.get(A)!));
  });
  it('dokunarak doldurma kısmen boyalı hücreyi tamamlar, geri alınca maske geri gelir', () => {
    const b = board();
    b.stampSegment(0.2, 0.2, 0.2, 0.4, 0.4, 0.2, 0);
    const before = b.coverageOf(A);
    b.tryPaint(A, 0);
    expect(b.painted[A]).toBe(1);
    b.undo();
    expect(b.coverageOf(A)).toBe(before);
  });
  it('BLANK hücreler asla uygun değildir', () => {
    const b = board([0, BLANK, 0, 0, 0, 0, 0, 0]);
    b.stampSegment(0, 0.5, 0.6, 3, 0.5, 0.6, 0);
    expect(b.masks.has(1)).toBe(false);
  });
});

describe('monokrom: hücre sınırına kırpma ve geometrik eşleştirme', () => {
  it('Liang–Barsky kırpma', () => {
    expect(clipSegment(-0.5, 0.5, 1.5, 0.5)).toEqual([0, 0.5, 1, 0.5]);
    expect(clipSegment(-1, -1, -0.5, 2)).toBeNull();
    const d = clipSegment(-0.2, 1.2, 1.2, -0.2)!;
    expect(d[0]).toBeCloseTo(0); expect(d[1]).toBeCloseTo(1); expect(d[2]).toBeCloseTo(1); expect(d[3]).toBeCloseTo(0);
  });
  const line = (x1: number, y1: number, x2: number, y2: number): Stroke => Array.from({ length: 11 }, (_, k) => ({ x: x1 + ((x2 - x1) * k) / 10 + (k % 2 ? 0.012 : -0.012), y: y1 + ((y2 - y1) * k) / 10 }));
  const zig: Stroke = []; for (let k = 0; k < 14; k++) zig.push({ x: k % 2 ? 0.88 : 0.12, y: 0.1 + k * 0.06 });
  const drawn: Record<string, Stroke[]> = {
    dot: [[{ x: 0.52, y: 0.47 }, { x: 0.53, y: 0.49 }]],
    slash: [line(0.22, 0.8, 0.8, 0.22)],
    backslash: [line(0.2, 0.2, 0.82, 0.8)],
    cross: [line(0.2, 0.2, 0.8, 0.8), line(0.2, 0.8, 0.8, 0.2)],
    star: [line(0.2, 0.2, 0.8, 0.8), line(0.2, 0.8, 0.8, 0.2), line(0.5, 0.12, 0.5, 0.88), line(0.12, 0.5, 0.88, 0.5)],
    fill: [zig],
  };
  const syms = calibrate('classic6');
  for (const exp of syms)
    it(`beklenen "${exp.id}": yalnızca kendisi kabul edilir`, () => {
      for (const [id, st] of Object.entries(drawn)) expect(matchSymbol(st, exp.id, exp.prims, toleranceFor(0.85)).accepted, `${id} çizildi`).toBe(id === exp.id);
    });
  it('çok kısa çizgi "/" yerine geçmez; yer değiştirmiş çizgi kabul edilmez', () => {
    const s = syms.find((x) => x.id === 'slash')!;
    expect(matchSymbol([line(0.42, 0.58, 0.58, 0.42)], 'slash', s.prims).accepted).toBe(false);
    expect(matchSymbol([line(0.05, 0.55, 0.45, 0.12)], 'slash', s.prims).accepted).toBe(false);
  });
  it('× iki ayrı darbeyle (sırası önemsiz) kabul edilir', () => {
    const s = syms.find((x) => x.id === 'cross')!;
    expect(matchSymbol([line(0.8, 0.2, 0.2, 0.8), line(0.8, 0.8, 0.2, 0.2)], 'cross', s.prims).accepted).toBe(true);
  });
});

describe('monokrom sıyırma filtresi', async () => {
  const { isGrazing } = await import('../src/engine/PaintSession');
  it('kenardan girip çıkan kısa parça sıyırmadır; kasıtlı nokta ve iç çizgi değildir', () => {
    expect(isGrazing([0, 230, 25, 255])).toBe(true); // köşe sıyırma
    expect(isGrazing([128, 128])).toBe(false); // tek dokunuş
    expect(isGrazing([60, 190, 190, 60])).toBe(false); // içte çizilmiş '/'
    expect(isGrazing([0, 255, 255, 0])).toBe(false); // köşeden köşeye uzun çizgi
  });
});
