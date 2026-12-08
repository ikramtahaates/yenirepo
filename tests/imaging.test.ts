import { describe, expect, it } from 'vitest';
import { deltaE2000, labToRgb, rgbToLab } from '../src/imaging/color';
import { kmeans, medianCut } from '../src/imaging/quantize';
import { removeSmallRegions } from '../src/imaging/cleanup';
import { convertToColor } from '../src/imaging/colorPipeline';
import { convertToMono } from '../src/imaging/monoPipeline';
import { decodeTemplate } from '../src/core/codec';
import { calibrate, inkToGray, SYMBOL_SYSTEMS } from '../src/modes/mono/symbols';
import type { RgbaImage } from '../src/imaging/image';

describe('renk bilimi', () => {
  it('CIEDE2000 — Sharma et al. referans çiftleri', () => {
    const cases: [number[], number[], number][] = [
      [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
      [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
      [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
      [[50, 2.5, 0], [56, -27, -3], 31.903],
      [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
      [[22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
    ];
    for (const [a, b, e] of cases) expect(deltaE2000(a as never, b as never)).toBeCloseTo(e, 3);
  });
  it('Lab ↔ sRGB gidiş-dönüş', () => {
    for (const rgb of [[0, 0, 0], [255, 255, 255], [200, 30, 90], [12, 180, 240]] as [number, number, number][]) {
      const lab = rgbToLab(...rgb);
      const back = labToRgb(...lab);
      back.forEach((v, i) => expect(Math.abs(v - rgb[i])).toBeLessThanOrEqual(1));
    }
  });
});

function samples(colors: [number, number, number][], each: number) {
  const n = colors.length * each;
  const lab = new Float32Array(n * 3);
  colors.forEach((c, k) => { const l = rgbToLab(...c); for (let j = 0; j < each; j++) lab.set(l, (k * each + j) * 3); });
  return { lab, weight: new Float32Array(n).fill(1), n };
}

describe('renk azaltma', () => {
  const cols: [number, number, number][] = [[230, 40, 40], [40, 200, 80], [40, 80, 230], [250, 220, 60]];
  it('K-Means belirgin kümeleri bulur ve tekrarlanabilir', () => {
    const s = samples(cols, 30);
    const a = kmeans(s, 4, 3), b = kmeans(s, 4, 3);
    expect(a).toEqual(b);
    for (const c of cols) expect(Math.min(...a.map((x) => deltaE2000(x, rgbToLab(...c))))).toBeLessThan(1);
  });
  it('Median Cut belirgin kümeleri bulur', () => {
    const m = medianCut(samples(cols, 30), 4);
    for (const c of cols) expect(Math.min(...m.map((x) => deltaE2000(x, rgbToLab(...c))))).toBeLessThan(1);
  });
  it('küçük bölge temizliği: benzer benek silinir, yüksek kontrastlı ayrıntı korunur', () => {
    const palette = [rgbToLab(200, 200, 200), rgbToLab(205, 200, 198), rgbToLab(10, 10, 10)];
    const cells = new Uint8Array(25).fill(0);
    cells[6] = 1;  // benzer renk benek → silinmeli
    cells[18] = 2; // siyah "göz bebeği" → korunmalı
    const out = removeSmallRegions(cells, 5, 5, 2, palette, 22);
    expect(out[6]).toBe(0);
    expect(out[18]).toBe(2);
  });
});

/** Sentetik test görseli: yatay gri gradyan + renkli daire. */
function synth(w = 120, h = 90): RgbaImage {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, g = Math.round((x / (w - 1)) * 255);
    const inCircle = (x - 60) ** 2 + (y - 45) ** 2 < 20 ** 2;
    d.set(inCircle ? [220, 60, 120, 255] : [g, g, g, 255], i);
  }
  return { width: w, height: h, data: d };
}

describe('renkli dönüştürme hattı', () => {
  it('en-boy oranını korur, palet sınırına uyar, geçerli şablon üretir', () => {
    const r = convertToColor(synth(), { id: 'x', title: 'X', collection: 'c', longSide: 40, colors: 10 });
    expect(r.template.width).toBe(40);
    expect(r.template.height).toBe(30);
    expect(r.template.palette.length).toBeLessThanOrEqual(10);
    expect(decodeTemplate(r.template).total).toBe(1200);
    expect(r.stats.meanDeltaE).toBeLessThan(6);
  });
  it('K-Means, Median Cut\'tan kötü değil (ΔE)', () => {
    const k = convertToColor(synth(), { id: 'a', title: '', collection: '', longSide: 40, colors: 8, method: 'kmeans', minRegion: 1 });
    const m = convertToColor(synth(), { id: 'b', title: '', collection: '', longSide: 40, colors: 8, method: 'mediancut', minRegion: 1 });
    expect(k.stats.meanDeltaE).toBeLessThanOrEqual(m.stats.meanDeltaE + 0.5);
  });
  it('sabit palet modu yalnızca verilen renkleri kullanır', () => {
    const pal = ['#000000', '#ffffff', '#dd3c78'];
    const r = convertToColor(synth(), { id: 'f', title: '', collection: '', longSide: 30, method: 'fixed', fixedPalette: pal });
    for (const p of r.template.palette) expect(pal).toContain(p.hex);
  });
  it('saydam alanlar numarasız kalır', () => {
    const img = synth(40, 40);
    for (let i = 0; i < 40 * 10; i++) img.data[i * 4 + 3] = 0; // üst 10 satır saydam
    const r = convertToColor(img, { id: 't', title: '', collection: '', longSide: 20, colors: 6 });
    const d = decodeTemplate(r.template);
    expect(d.total).toBe(20 * 15);
  });
});

describe('monokrom sembol sistemi', () => {
  for (const id of Object.keys(SYMBOL_SYSTEMS)) {
    it(`${id}: mürekkep oranları kesin artan ve hedefe yakın`, () => {
      const syms = calibrate(id);
      for (let i = 1; i < syms.length; i++) expect(syms[i].ink).toBeGreaterThan(syms[i - 1].ink + 0.04);
      SYMBOL_SYSTEMS[id].symbols.forEach((s, i) => expect(Math.abs(syms[i].ink - s.target)).toBeLessThan(0.03));
    });
  }
  it("classic6: '/' ve '\\' farklı gri tonlar üretir (kalınlık ile)", () => {
    const [, slash, back] = calibrate('classic6');
    expect(back.ink - slash.ink).toBeGreaterThan(0.1);
    expect(inkToGray(slash.ink) - inkToGray(back.ink)).toBeGreaterThan(10);
  });
});

describe('monokrom dönüştürme hattı', () => {
  it('soldan sağa açılan gradyan → seviyeler soldan sağa azalır (koyudan açığa)', () => {
    const r = convertToMono(synth(), { id: 'm', title: '', collection: '', longSide: 40, clahe: 0, sharpen: 0 });
    const d = decodeTemplate(r.template);
    const row = 2; // dairenin dışında
    const levels = Array.from(d.cells.slice(row * 40, row * 40 + 40));
    expect(levels[0]).toBe(r.template.palette.length - 1);
    expect(levels[39]).toBe(0);
    for (let i = 1; i < 40; i++) expect(levels[i]).toBeLessThanOrEqual(levels[i - 1]);
  });
  it('tüm sembol sistemleri ve titreşim yöntemleri geçerli şablon üretir', () => {
    for (const symbolSet of Object.keys(SYMBOL_SYSTEMS))
      for (const dither of ['none', 'ordered', 'diffusion'] as const) {
        const r = convertToMono(synth(), { id: 'm', title: '', collection: '', longSide: 32, symbolSet, dither });
        expect(decodeTemplate(r.template).total).toBe(32 * 24);
        expect(r.template.palette.length).toBe(SYMBOL_SYSTEMS[symbolSet].symbols.length);
      }
  });
  it('hata dağıtma tek hücreli benekleri artırır; despeckle azaltır', () => {
    const a = convertToMono(synth(), { id: 'a', title: '', collection: '', longSide: 40, dither: 'diffusion', ditherStrength: 1, despeckle: false });
    const b = convertToMono(synth(), { id: 'b', title: '', collection: '', longSide: 40, dither: 'none', despeckle: true });
    expect(a.stats.singletons).toBeGreaterThan(b.stats.singletons);
  });
});
