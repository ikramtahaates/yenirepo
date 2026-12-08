/** v0.3.2 — Doğal Piksel motoru birim testleri. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { decodeTemplate, hexToRgb } from '../src/core/codec';
import { BLANK, type ColorTemplate, type MonoTemplate } from '../src/core/types';
import { coverCrop, type RgbaImage } from '../src/imaging/image';
import { boxResizeSrgb, labQToSrgb8, quantizeLabIM, srgb8ToLabQ } from '../src/imaging/natural';
import { convertNatural, lightSingletonCleanup, looksLikeIllustration, naturalColorsFor } from '../src/imaging/naturalPipeline';
import { deltaE2000, rgbToLab } from '../src/imaging/color';
import { createPack, openPack } from '../src/storage/pack';

const png = (f: string): RgbaImage => { const p = PNG.sync.read(readFileSync(f)); return { width: p.width, height: p.height, data: p.data }; };
const B = (id: string) => ({ id, title: 'T', collection: 'x' });
function solid(w: number, h: number, fn: (x: number, y: number) => [number, number, number, number?]): RgbaImage {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y); d.set([c[0], c[1], c[2], c[3] ?? 255], (y * w + x) * 4); }
  return { width: w, height: h, data: d };
}

describe('ImageMagick referansıyla birebir aynı sonuç (altın dosyalar)', () => {
  // tests/fixtures/im-*.png: ImageMagick 6.9.12 Q16 ile üretildi:
  //   convert in.png -crop … +repage -filter Box -resize WxH! b.png
  //   convert b.png -quantize Lab +dither -colors N out.png
  for (const [name, w, h, n] of [['astronaut', 90, 120, 32], ['anime-portre', 60, 80, 24]] as const)
    it(`${name} ${w}×${h}, en fazla ${n} renk: her hücre ImageMagick ile aynı`, () => {
      const img = png(`content-src/test-images/${name}.png`);
      const ref = png(`tests/fixtures/im-${name}-${w}x${h}-${n}.png`);
      const r = convertNatural('color', img, { ...B('g'), longSide: Math.max(w, h), colors: n, crop: coverCrop(img.width, img.height, 3 / 4) });
      const t = r.template as ColorTemplate, cells = decodeTemplate(t).cells;
      expect([t.width, t.height]).toEqual([w, h]);
      let same = 0;
      const refColors = new Set<number>();
      for (let i = 0; i < w * h; i++) {
        const c = hexToRgb(t.palette[cells[i]].hex);
        if (c[0] === ref.data[i * 4] && c[1] === ref.data[i * 4 + 1] && c[2] === ref.data[i * 4 + 2]) same++;
        refColors.add((ref.data[i * 4] << 16) | (ref.data[i * 4 + 1] << 8) | ref.data[i * 4 + 2]);
      }
      expect(same).toBe(w * h);
      expect(t.palette.length).toBe(refColors.size);
    });
});

describe('Box küçültme ve Lab dönüşümü', () => {
  it('düz renk aynen kalır; 2×2 blok sRGB değerlerinin ortalaması olur (doğrusal ışık değil)', () => {
    const img = solid(4, 2, (x) => (x < 2 ? [0, 0, 0] : [255, 255, 255]));
    const r = boxResizeSrgb(img, { x: 0, y: 0, w: 4, h: 2 }, 2, 1);
    expect([r.data[0], r.data[4]]).toEqual([0, 255]);
    const mix = boxResizeSrgb(solid(2, 2, (x) => (x === 0 ? [0, 0, 0] : [255, 255, 255])), { x: 0, y: 0, w: 2, h: 2 }, 1, 1);
    expect(mix.data[0]).toBeGreaterThanOrEqual(127); // sRGB ortalaması ≈ 127; doğrusal ışıkta ≈ 188 olurdu
    expect(mix.data[0]).toBeLessThanOrEqual(128);
  });

  it('Lab gidiş-dönüş 8 bit renkleri en fazla 1 birim değiştirir', () => {
    for (const c of [[0, 0, 0], [255, 255, 255], [200, 150, 120], [30, 60, 200], [128, 128, 128]] as const) {
      const q = srgb8ToLabQ(c[0], c[1], c[2]), back = labQToSrgb8(q[0], q[1], q[2]);
      for (let k = 0; k < 3; k++) expect(Math.abs(back[k] - c[k])).toBeLessThanOrEqual(1);
    }
  });
});

describe('Lab renk azaltma', () => {
  it('renk sayısı N\'yi aşmaz, belirlenimcidir; N\'den az renkli görüntüde renkler korunur', () => {
    const img = solid(40, 30, (x, y) => [(x * 6) % 256, (y * 8) % 256, ((x + y) * 3) % 256]);
    const a = quantizeLabIM(img, 16), b = quantizeLabIM(img, 16);
    expect(a.palette.length).toBeLessThanOrEqual(16);
    expect(Array.from(a.index)).toEqual(Array.from(b.index));
    const four = solid(20, 20, (x, y) => [[220, 40, 40], [40, 200, 60], [30, 40, 210], [240, 240, 240]][(x < 10 ? 0 : 1) + (y < 10 ? 0 : 2)] as [number, number, number]);
    const q = quantizeLabIM(four, 32);
    expect(q.palette.length).toBe(4);
    for (const c of q.palette) expect([[220, 40, 40], [40, 200, 60], [30, 40, 210], [240, 240, 240]].some((e) => e.every((v, k) => Math.abs(v - c[k]) <= 1))).toBe(true);
  });

  it('saydam pikseller boş hücre olur', () => {
    const img = solid(20, 20, (x) => (x < 10 ? [255, 0, 0, 0] : [0, 0, 255, 255]));
    const t = convertNatural('color', img, { ...B('a'), longSide: 20, colors: 8, crop: { x: 0, y: 0, w: 20, h: 20 } }).template;
    const cells = decodeTemplate(t).cells;
    expect(cells[0]).toBe(BLANK);
    expect(cells[19]).not.toBe(BLANK);
  });
});

describe('Doğal Piksel şablonu', () => {
  const img = png('content-src/test-images/astronaut.png');
  const crop = coverCrop(img.width, img.height, 3 / 4);

  it('90×120 = 10.800 hücre, en fazla 32 renk, kaynak etiketi; kaynağa sadık (düşük ΔE)', () => {
    const r = convertNatural('color', img, { ...B('n'), longSide: 120, colors: 32, crop });
    const t = r.template as ColorTemplate;
    expect([t.width, t.height]).toEqual([90, 120]);
    expect(t.palette.length).toBeLessThanOrEqual(32);
    expect(t.source).toBe('natural');
    expect(r.stats.meanDeltaE as number).toBeLessThan(6);
  });

  it('hafif temizlik yalnız ΔE₀₀ < 4 olan tekil hücreleri değiştirir; belirgin tekil ayrıntı (göz parıltısı) korunur', () => {
    // koyu zeminde tek beyaz hücre (parıltı) + koyu zeminde neredeyse aynı tonda tek hücre
    const pal: [number, number, number][] = [[40, 30, 30], [250, 250, 250], [42, 31, 31]];
    const lab = pal.map((c) => rgbToLab(...c));
    const cells = new Int16Array(25).fill(0);
    cells[6] = 1; cells[18] = 2;
    const changed = lightSingletonCleanup(cells, 5, 5, lab);
    expect(cells[6]).toBe(1); // parıltı korunur
    expect(cells[18]).toBe(0); // görünmez fark birleşir
    expect(changed).toBe(1);
    expect(deltaE2000(lab[0], lab[2])).toBeLessThan(4);
  });

  it('monokrom: Box küçültme → gerçek sembol tonları; açık bölge açık sembol, koyu bölge koyu sembol', () => {
    const grad = solid(80, 60, (x) => { const v = Math.round(255 * (x / 79)); return [v, v, v]; });
    const t = convertNatural('monochrome', grad, { ...B('m'), longSide: 80, symbolSet: 'ton8', crop: { x: 0, y: 0, w: 80, h: 60 } }).template as MonoTemplate;
    const cells = decodeTemplate(t).cells;
    const ink = (x: number) => t.palette[cells[30 * 80 + x]].ink;
    expect(ink(2)).toBeGreaterThan(ink(40));
    expect(ink(40)).toBeGreaterThan(ink(77));
    expect(t.source).toBe('natural');
  });

  it('önerilen renk aralığı 90×120 için 24–36', () => {
    expect(naturalColorsFor(120)).toEqual([24, 36]);
  });

  it('paket dışa/içe aktarımı Doğal Piksel şablonunu taşır', async () => {
    const t = convertNatural('color', img, { ...B('p'), longSide: 80, colors: 20, crop }).template;
    const back = await openPack(await createPack({ name: 'x', templates: [t] }));
    expect(back.templates[0].source).toBe('natural');
    expect(decodeTemplate(back.templates[0]).cells.length).toBe(60 * 80);
  });
});

describe('hazır illüstrasyon algılama', () => {
  it('düz renkli çizim → illüstrasyon; gürültülü fotoğraf → değil', () => {
    expect(looksLikeIllustration(png('content-src/test-images/anime-portre.png'))).toBe(true);
    expect(looksLikeIllustration(png('content-src/test-images/astronaut.png'))).toBe(false);
    expect(looksLikeIllustration(png('content-src/test-images/chelsea.png'))).toBe(false);
  });
});
