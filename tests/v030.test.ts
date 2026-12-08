/** v0.3.0 — HD görüntü işleme ve bölümlü boyama birim testleri. */
import { describe, expect, it } from 'vitest';
import { decodeTemplate, encodeCells } from '../src/core/codec';
import { BLANK, type ColorTemplate } from '../src/core/types';
import { Board } from '../src/engine/Board';
import { Viewport } from '../src/engine/Viewport';
import { convertToColor } from '../src/imaging/colorPipeline';
import { convertToMono, systemToneL } from '../src/imaging/monoPipeline';
import { LEVELS, PROFILES, levelFor, sectionsAvailable } from '../src/imaging/profiles';
import { oklabToSrgb, srgbToOklab } from '../src/imaging/oklab';
import { calibrate, MODERN_SYSTEMS } from '../src/modes/mono/symbols';
import { matchSymbol, toleranceFor, type Stroke } from '../src/modes/mono/recognizer';
import type { RgbaImage } from '../src/imaging/image';

function tpl(w: number, h: number, fn: (x: number, y: number) => number, colors = 3): ColorTemplate {
  const cells = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells[y * w + x] = fn(x, y);
  return { id: 't', kind: 'color', geometry: 'square', title: 'T', collection: 'x', width: w, height: h,
    palette: Array.from({ length: colors }, (_, i) => ({ hex: ['#e04070', '#40a0e0', '#30c060', '#f0c030'][i % 4] })), cells: encodeCells(cells) };
}

describe('dört parçalı bölümleme', () => {
  for (const [w, h] of [[7, 5], [8, 8], [121, 161], [1, 3]] as const)
    it(`${w}×${h}: her hücre tam olarak bir bölümde, hiçbir hücre kaybolmuyor`, () => {
      const b = new Board(decodeTemplate(tpl(w, h, () => 0, 1)));
      b.enableSections();
      const seen = new Uint8Array(w * h);
      b.sections!.forEach((r) => { for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) seen[y * w + x]++; });
      expect([...seen].every((v) => v === 1)).toBe(true);
      for (let i = 0; i < w * h; i++) { const r = b.sections![b.sectionOf(i)]; const x = i % w, y = (i / w) | 0; expect(x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1).toBe(true); }
      expect(b.secTotal.reduce((a, v) => a + v, 0)).toBe(w * h);
    });

  it('etkin bölüm dışında boyama yapılamaz; fırça sınırı aşınca diğer bölüme taşmaz', () => {
    const b = new Board(decodeTemplate(tpl(10, 10, () => 0, 1)));
    b.enableSections();
    expect(b.activeSection).toBe(0);
    expect(b.tryPaint(7, 0)).toBe(false); // sağ üst
    b.stampSegment(2, 2.5, 0.6, 9, 2.5, 0.6, 0); // sol üstten sağ üste uzanan darbe
    for (const i of b.masks.keys()) expect(b.sectionOf(i)).toBe(0);
    for (let i = 0; i < 100; i++) if (b.sectionOf(i) !== 0) expect(b.painted[i]).toBe(0);
  });

  it('bölümler 1 → 2 → 3 → 4 sırasıyla; bölüm bitince olay bir kez gelir; genel ilerleme gerçek hücre sayısıdır', () => {
    const b = new Board(decodeTemplate(tpl(6, 6, (x, y) => (x + y) % 2, 2)));
    b.enableSections();
    const done: number[] = [];
    b.events = { onSectionDone: (s) => { done.push(s); b.sealUndo(); b.activeSection = b.firstUnfinishedSection(0); } };
    const order: number[] = [];
    while (b.activeSection >= 0) {
      const a = b.activeSection;
      order.push(a);
      for (let i = 0; i < 36; i++) if (b.sectionOf(i) === a && b.isPaintable(i)) b.tryPaint(i, b.cells[i]);
      // etkin bölüm dışında hiçbir hücre boyanmamış olmalı
      for (let i = 0; i < 36; i++) if (b.sectionOf(i) > a) expect(b.painted[i]).toBe(0);
    }
    expect(order).toEqual([0, 1, 2, 3]);
    expect(done).toEqual([0, 1, 2, 3]);
    expect(b.paintedCount).toBe(36);
    expect(b.complete).toBe(true);
  });

  it('palet süzgeci: yalnızca bölümde kullanılan renkler; numaralar (palet indeksleri) global', () => {
    // sol yarı renk 0, sağ yarı renk 2 → 1. bölümde yalnızca 0
    const b = new Board(decodeTemplate(tpl(8, 8, (x) => (x < 4 ? 0 : 2), 3)));
    b.enableSections();
    expect([0, 1, 2].map((p) => b.usedInView(p))).toEqual([true, false, false]);
    expect(b.remainingIn(0)).toBe(16);
    b.activeSection = 1;
    expect([0, 1, 2].map((p) => b.usedInView(p))).toEqual([false, false, true]);
    expect(b.remainingIn(2)).toBe(16);
    expect(b.cells[7]).toBe(2); // sağ üst hücre hâlâ global 2 numara
  });

  it('bölüm tamamlanınca geri alma mühürlenir: tamamlanan bölüm geri alınamaz', () => {
    const b = new Board(decodeTemplate(tpl(4, 4, () => 0, 1)));
    b.enableSections();
    b.events = { onSectionDone: () => b.sealUndo() };
    b.beginStroke();
    for (let i = 0; i < 16; i++) if (b.isPaintable(i)) b.tryPaint(i, 0);
    b.endStroke();
    expect(b.sectionDone(0)).toBe(true);
    expect(b.canUndo()).toBe(false);
    b.undo();
    expect(b.sectionDone(0)).toBe(true);
  });

  it('BLANK hücreler bölüm toplamına girmez; boş bölüm tamamlanmış sayılır', () => {
    const b = new Board(decodeTemplate(tpl(4, 4, (x) => (x < 2 ? 0 : BLANK), 1)));
    b.enableSections();
    expect(b.secTotal[1]).toBe(0);
    expect(b.sectionDone(1)).toBe(true);
  });
});

describe('kayıt biçimleri', () => {
  it('kompakt maske paketi gidiş-dönüş ve eski hücre başına biçim okunuyor', () => {
    const b = new Board(decodeTemplate(tpl(6, 6, () => 0, 1)));
    b.stampSegment(0.2, 0.3, 0.2, 4.6, 0.4, 0.2, 0);
    b.stampSegment(1.2, 3.3, 0.3, 1.6, 3.8, 0.3, 0);
    const pack = b.exportMaskPack()!, legacy = b.exportMasks()!;
    for (const [mode, load] of [['paket', (x: Board) => x.importMaskPack(pack)], ['eski', (x: Board) => x.importMasks(legacy)]] as const) {
      const b2 = new Board(decodeTemplate(tpl(6, 6, () => 0, 1)));
      load(b2);
      expect(b2.masks.size, mode).toBe(b.masks.size);
      for (const [i, m] of b.masks) expect(Array.from(b2.masks.get(i)!), mode).toEqual(Array.from(m));
    }
  });
  it('paket, metin (JSON) olarak taşınabilir ve kısa', () => {
    const b = new Board(decodeTemplate(tpl(40, 40, () => 0, 1)));
    for (let k = 0; k < 40; k++) b.stampSegment(k + 0.2, 0.2, 0.15, k + 0.4, 0.4, 0.15, 0);
    const pack = b.exportMaskPack()!;
    expect(JSON.parse(JSON.stringify(pack)).n).toBe(40);
    expect(pack.bits.length).toBeLessThan(40 * 180);
  });
  it('geri alma geçmişi en fazla 300 adım tutar (bellek sınırı)', () => {
    const b = new Board(decodeTemplate(tpl(30, 30, () => 0, 1)));
    for (let k = 0; k < 400; k++) { b.beginStroke(); b.stampSegment((k % 30) + 0.1, Math.floor(k / 30) + 0.1, 0.05, (k % 30) + 0.2, Math.floor(k / 30) + 0.2, 0.05, 0); b.endStroke(); }
    let n = 0;
    while (b.canUndo()) { b.undo(); n++; }
    expect(n).toBe(300);
  });
});

describe('kamera sınırları (bölüm)', () => {
  it('fitTarget etkin bölümü sığdırır; kaydırma bölüm dışına kaçmaz', () => {
    const v = new Viewport(400, 300);
    v.setSize(800, 1000);
    v.setBounds({ x0: 200, y0: 0, x1: 400, y1: 150 });
    v.fit();
    const r = v.visibleRange();
    expect(r.x0).toBeGreaterThanOrEqual(200);
    expect(r.y1).toBeLessThanOrEqual(149);
    v.pan(-100000, 0);
    expect(v.tx + 400 * v.scale).toBeGreaterThan(0); // bölümün sağ kenarı ekranda kalır
    expect(v.maxScale / v.fitScale()).toBeGreaterThanOrEqual(20);
  });
});

/** Renkli sentetik test görseli: renk tekerleği + ten tonu oval + ince koyu çizgiler. */
function synthColor(w = 480, h = 360): RgbaImage {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const hue = (x / w) * 6, v = 0.35 + 0.6 * (y / h);
    const c = [Math.abs(hue - 3) - 1, 2 - Math.abs(hue - 2), 2 - Math.abs(hue - 4)].map((t) => Math.max(0, Math.min(1, t)) * v * 255);
    let rgb = c;
    if ((x - 240) ** 2 / 90 ** 2 + (y - 170) ** 2 / 120 ** 2 < 1) rgb = [232 - y * 0.1, 190 - y * 0.1, 160 - y * 0.1];
    if (Math.abs(y - 150) < 2 && Math.abs(x - 210) < 25) rgb = [30, 20, 20]; // "kaş"
    d.set([...rgb, 255], i);
  }
  return { width: w, height: h, data: d };
}

describe('HD dönüştürme', () => {
  it('seviyeler: 40 / 60 / 80 / 120 / 200 / 300 / 400; bölümler Zor ve üstünde', () => {
    expect(LEVELS.map((l) => l.longSide)).toEqual([40, 60, 80, 120, 200, 300, 400]);
    expect(LEVELS.filter((l) => l.sections).map((l) => l.id)).toEqual(['zor', 'uzman', 'usta', 'ekstrem']);
    expect(levelFor(250).id).toBe('uzman');
    expect(sectionsAvailable(119, 80)).toBe(false);
    expect(sectionsAvailable(120, 90)).toBe(true);
  });
  it('400 hücre uzun kenar, en-boy oranı korunur, 96 renge kadar', () => {
    const r = convertToColor(synthColor(), { id: 'x', title: '', collection: '', longSide: 400, colors: 96, profile: 'genel' });
    expect(r.template.width).toBe(400);
    expect(r.template.height).toBe(300);
    expect(r.template.palette.length).toBeLessThanOrEqual(96);
    expect(r.template.palette.length).toBeGreaterThan(60);
    expect(decodeTemplate(r.template).total).toBe(120000);
  });
  it('altı profil gerçekten farklı işleme uygular (aynı girdide farklı hücre haritası)', () => {
    const outs = Object.keys(PROFILES).map((p) => convertToColor(synthColor(240, 180), { id: 'x', title: '', collection: '', longSide: 80, colors: 16, profile: p as never }).template.cells);
    expect(new Set(outs).size).toBe(6);
  });
  it('ince koyu detay ("kaş") detay korumalı küçültmede kaybolmaz', () => {
    const img = synthColor();
    const area = convertToColor(img, { id: 'a', title: '', collection: '', longSide: 60, colors: 12, profile: 'genel', downscale: 'area', minRegion: 1 });
    const det = convertToColor(img, { id: 'b', title: '', collection: '', longSide: 60, colors: 12, profile: 'portre', minRegion: 1 });
    const darkCells = (t: ColorTemplate) => {
      const d = decodeTemplate(t);
      let n = 0;
      for (let x = 22; x < 31; x++) { const v = d.cells[18 * 60 + x]; const hex = t.palette[v].hex; const l = parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16); if (l < 200) n++; }
      return n;
    };
    expect(darkCells(det.template)).toBeGreaterThan(darkCells(area.template));
  });
  it('Oklab gidiş-dönüş', () => {
    for (const rgb of [[0, 0, 0], [255, 255, 255], [220, 160, 130], [20, 90, 200]] as [number, number, number][]) {
      const o = srgbToOklab(...rgb), back = oklabToSrgb(...o);
      back.forEach((v, i) => expect(Math.abs(v - rgb[i])).toBeLessThanOrEqual(1));
    }
  });
  it('monokrom 400 hücre ve tüm yeni sembol sistemleri', () => {
    for (const sys of MODERN_SYSTEMS) {
      const r = convertToMono(synthColor(), { id: 'm', title: '', collection: '', longSide: 400, symbolSet: sys, profile: 'portre' });
      expect(r.template.width).toBe(400);
      expect(r.template.palette.length).toBe(calibrate(sys).length);
    }
  });
});

describe('Ton sembol sistemleri', () => {
  for (const sys of MODERN_SYSTEMS)
    it(`${sys}: ekranda görünen ton açıktan koyuya kesin azalır ve sembolleri ayırt edilebilir`, () => {
      const L = systemToneL(sys);
      for (let i = 1; i < L.length; i++) expect(L[i - 1] - L[i]).toBeGreaterThan(2);
      expect(L[0]).toBeGreaterThan(90);
      expect(L[L.length - 1]).toBeLessThan(15);
      const ids = calibrate(sys).map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    });
  it('Ton 6: tonlar Klasik 6\'ya göre çok daha dengeli dağılır (en büyük boşluk daha küçük)', () => {
    const gap = (s: string) => { const L = systemToneL(s); return Math.max(...L.slice(1).map((v, i) => L[i] - v)); };
    expect(gap('ton6')).toBeLessThan(gap('classic6'));
    expect(gap('ton6')).toBeLessThan(25);
  });
  const line = (x1: number, y1: number, x2: number, y2: number): Stroke => Array.from({ length: 11 }, (_, k) => ({ x: x1 + ((x2 - x1) * k) / 10, y: y1 + ((y2 - y1) * k) / 10 }));
  const frame: Stroke = [{ x: 0.16, y: 0.16 }, { x: 0.84, y: 0.16 }, { x: 0.84, y: 0.84 }, { x: 0.16, y: 0.84 }, { x: 0.16, y: 0.16 }];
  const zig: Stroke = []; for (let k = 0; k < 14; k++) zig.push({ x: k % 2 ? 0.88 : 0.12, y: 0.1 + k * 0.06 });
  const drawn: Record<string, Stroke[]> = {
    dot: [[{ x: 0.5, y: 0.5 }, { x: 0.51, y: 0.51 }]],
    slash: [line(0.2, 0.8, 0.8, 0.2)],
    cross: [line(0.2, 0.2, 0.8, 0.8), line(0.2, 0.8, 0.8, 0.2)],
    star: [line(0.2, 0.2, 0.8, 0.8), line(0.2, 0.8, 0.8, 0.2), line(0.5, 0.14, 0.5, 0.86), line(0.14, 0.5, 0.86, 0.5)],
    grid: [frame, line(0.2, 0.2, 0.8, 0.8), line(0.2, 0.8, 0.8, 0.2)],
    fill: [zig],
  };
  it('Ton 6 el çizimi: her sembol kendi çizimiyle kabul, komşu sembol çizimiyle ret', () => {
    const syms = calibrate('ton6');
    for (const exp of syms) {
      expect(matchSymbol(drawn[exp.id], exp.id, exp.prims, toleranceFor(0.85)).accepted, `${exp.id} doğru çizim`).toBe(true);
    }
    const byId = Object.fromEntries(syms.map((s) => [s.id, s]));
    expect(matchSymbol(drawn.slash, 'cross', byId.cross.prims).accepted).toBe(false);
    expect(matchSymbol(drawn.cross, 'star', byId.star.prims).accepted).toBe(false);
    expect(matchSymbol(drawn.star, 'grid', byId.grid.prims).accepted).toBe(false);
    expect(matchSymbol(drawn.fill, 'grid', byId.grid.prims).accepted).toBe(false);
    expect(matchSymbol(drawn.fill, 'star', byId.star.prims).accepted).toBe(false);
    expect(matchSymbol(drawn.dot, 'slash', byId.slash.prims).accepted).toBe(false);
  });
});
