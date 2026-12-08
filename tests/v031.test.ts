/** v0.3.1 — akıllı illüstrasyon dönüşümü birim testleri. */
import { describe, expect, it } from 'vitest';
import { decodeTemplate } from '../src/core/codec';
import type { ColorTemplate, MonoTemplate } from '../src/core/types';
import { convertToColor } from '../src/imaging/colorPipeline';
import { downscaleToCells } from '../src/imaging/downscale';
import { convertIllustrated } from '../src/imaging/illustrationPipeline';
import { ILLUSTRATION_PRESETS, STYLES, illustrate, illustrationColorsFor, type StyleId } from '../src/imaging/illustrate';
import { srgbToOklab } from '../src/imaging/oklab';
import { createPack, openPack } from '../src/storage/pack';
import type { RgbaImage } from '../src/imaging/image';

function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/**
 * Sentetik portre (fotoğraf benzeri gürültülü): gri-yeşil arka plan, ten rengi oval yüz,
 * iki koyu göz, kaşlar, kırmızı dudak + beyaz diş bandı, koyu saç, mavi gömlek.
 */
function portrait(W = 360, H = 480, opts: { eyes?: boolean } = {}): RgbaImage {
  const d = new Uint8ClampedArray(W * H * 4), r = rng(5);
  const cx = W / 2, cy = H * 0.42, rx = W * 0.2, ry = H * 0.2;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let c = [120 + 20 * (x / W), 135, 125 - 15 * (y / H)]; // arka plan gradyanı
      const nx = (x - cx) / rx, ny = (y - cy) / ry;
      if (y > H * 0.72 && Math.abs(x - cx) < W * 0.36 + (y - H * 0.72) * 0.6) c = [55, 90, 160]; // gömlek
      if (nx * nx + ny * ny < 1) {
        const lit = 1 - 0.18 * Math.max(0, nx); // sağ taraf gölgede
        c = [228 * lit, 176 * lit, 146 * lit];
        if (ny < -0.62) c = [60, 42, 32]; // saç
        const eye = (ex: number) => ((x - ex) / (rx * 0.2)) ** 2 + ((y - (cy - ry * 0.12)) / (ry * 0.07)) ** 2 < 1;
        if (opts.eyes !== false && (eye(cx - rx * 0.4) || eye(cx + rx * 0.4))) c = [40, 30, 28];
        const brow = (ex: number) => Math.abs(x - ex) < rx * 0.25 && Math.abs(y - (cy - ry * 0.3)) < ry * 0.03;
        if (opts.eyes !== false && (brow(cx - rx * 0.4) || brow(cx + rx * 0.4))) c = [55, 38, 30];
        const mouthY = cy + ry * 0.5;
        if (Math.abs(x - cx) < rx * 0.38 && Math.abs(y - mouthY) < ry * 0.08) c = [190, 80, 85]; // dudak
        if (Math.abs(x - cx) < rx * 0.3 && Math.abs(y - mouthY) < ry * 0.03) c = [245, 240, 230]; // diş
      }
      const nz = (r() - 0.5) * 14;
      const i = (y * W + x) * 4;
      d[i] = c[0] + nz; d[i + 1] = c[1] + nz; d[i + 2] = c[2] + nz; d[i + 3] = 255;
    }
  return { width: W, height: H, data: d };
}
const base = (id: string) => ({ id, title: 'T', collection: 'x' });
const okOf = (hex: string) => { const v = parseInt(hex.slice(1), 16); return srgbToOklab((v >> 16) & 255, (v >> 8) & 255, v & 255); };

describe('illüstrasyon (1. aşama)', () => {
  it('çalışma çözünürlüğü hücreye tam bölünür, renk sayısı hedefi aşmaz (+1 çizgi)', () => {
    const img = portrait();
    for (const [w, h, k] of [[60, 80, 14], [90, 120, 20]] as const) {
      const r = illustrate(img, { x: 0, y: 0, w: 360, h: 480 }, w, h, { style: 'anime', colors: k });
      expect(r.image.width).toBe(w * r.F);
      expect(r.image.height).toBe(h * r.F);
      expect(r.info.colors).toBeLessThanOrEqual(k + 1);
      expect(r.image.width * r.image.height).toBeLessThanOrEqual(260_000);
    }
  });

  it('beş tarz da çalışır ve birbirinden farklı sonuç verir', () => {
    const img = portrait();
    const outs = (Object.keys(STYLES) as StyleId[]).map((s) => illustrate(img, { x: 0, y: 0, w: 360, h: 480 }, 60, 80, { style: s, colors: 14 }).image.data);
    for (let a = 0; a < outs.length; a++)
      for (let b = a + 1; b < outs.length; b++) {
        let diff = 0;
        for (let i = 0; i < outs[a].length; i += 4) if (outs[a][i] !== outs[b][i]) diff++;
        expect(diff).toBeGreaterThan(outs[a].length / 4 / 20);
      }
  });

  it('siyah beyaz illüstrasyon gridir ve sınırlı tonlu', () => {
    const r = illustrate(portrait(), { x: 0, y: 0, w: 360, h: 480 }, 60, 80, { style: 'siyahbeyaz', colors: 14 });
    const tones = new Set<number>();
    for (let i = 0; i < r.image.data.length; i += 4) { expect(Math.abs(r.image.data[i] - r.image.data[i + 2])).toBeLessThan(4); tones.add(r.image.data[i]); }
    expect(tones.size).toBeLessThanOrEqual(STYLES.siyahbeyaz.gray + 1);
  });

  it('yüz bulunur; göz hizasında koyu hat yoksa ten bölgesi yüz sayılmaz', () => {
    const crop = { x: 0, y: 0, w: 360, h: 480 };
    expect(illustrate(portrait(), crop, 90, 120, { style: 'anime', colors: 20 }).info.face).toBe(true);
    expect(illustrate(portrait(360, 480, { eyes: false }), crop, 90, 120, { style: 'anime', colors: 20 }).info.face).toBe(false);
  });

  it('aynı girdi → aynı çıktı (belirlenimci)', () => {
    const img = portrait(), crop = { x: 0, y: 0, w: 360, h: 480 };
    const a = illustrate(img, crop, 60, 80, { style: 'retro', colors: 12 }).image.data;
    const b = illustrate(img, crop, 60, 80, { style: 'retro', colors: 12 }).image.data;
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it('önerilen renk aralıkları öncelikli hedeflerle uyumlu', () => {
    expect(illustrationColorsFor(80)).toEqual([12, 16]);
    expect(illustrationColorsFor(120)).toEqual([16, 24]);
    expect(illustrationColorsFor(200)).toEqual([24, 32]);
    for (const p of ILLUSTRATION_PRESETS) { const [a, b] = illustrationColorsFor(p.longSide); expect(p.colors).toBeGreaterThanOrEqual(a); expect(p.colors).toBeLessThanOrEqual(b); }
  });
});

describe('iki aşamalı dönüşüm (2. aşama: mevcut piksel motoru)', () => {
  const img = portrait();
  const crop = { x: 0, y: 0, w: 360, h: 480 };

  it('90×120 renkli şablon: boyut, renk sınırı, kaynak etiketi', () => {
    const r = convertIllustrated('color', img, { ...base('c'), longSide: 120, colors: 20, crop, style: 'anime' });
    const t = r.template as ColorTemplate;
    expect([t.width, t.height]).toEqual([90, 120]);
    expect(t.palette.length).toBeLessThanOrEqual(21);
    expect(t.source).toBe('illustration');
    expect(t.style).toBe('anime');
    expect(r.illustration.image.width).toBe(90 * r.illustration.F);
  });

  it('yüz hatları hücrelere geçer: sol ve sağ gözde tenden koyu hücre, ağızda kırmızı ton', () => {
    const t = convertIllustrated('color', img, { ...base('f'), longSide: 120, colors: 20, crop, style: 'anime' }).template as ColorTemplate;
    const cells = decodeTemplate(t).cells;
    const L = (x: number, y: number) => okOf(t.palette[cells[y * 90 + x]].hex);
    const skinL = L(45, 50)[0];
    const eyeY = Math.round(120 * (0.42 - 0.2 * 0.12));
    const darkIn = (x0: number, x1: number) => { for (let y = eyeY - 2; y <= eyeY + 2; y++) for (let x = x0; x <= x1; x++) if (L(x, y)[0] < skinL - 0.2) return true; return false; };
    expect(darkIn(33, 40)).toBe(true); // sol göz (cx − 0,4·rx ≈ 37)
    expect(darkIn(50, 57)).toBe(true); // sağ göz (≈ 52)
    const mouthY = Math.round(120 * (0.42 + 0.2 * 0.5));
    let red = false;
    for (let y = mouthY - 2; y <= mouthY + 2; y++) for (let x = 38; x <= 52; x++) { const c = L(x, y); if (c[1] > 0.06) red = true; }
    expect(red).toBe(true);
  });

  it('aynı hücre bütçesinde doğrudan dönüşümden daha az bölge; tekil hücre çok az', () => {
    const ill = convertIllustrated('color', img, { ...base('i'), longSide: 120, colors: 24, crop, style: 'anime' });
    const dir = convertToColor(img, { ...base('d'), longSide: 120, colors: 24, crop, profile: 'portre' });
    expect(ill.stats.regions as number).toBeLessThan(dir.stats.regions);
    // tekil hücreler (çoğu çapraz çizgi basamağı) hücrelerin %0,5'ini aşmaz
    expect(ill.stats.singletons as number).toBeLessThan(90 * 120 * 0.005);
  });

  it('monokrom illüstrasyon kaynağı: geçerli sembol şablonu, arka plan açık', () => {
    const r = convertIllustrated('monochrome', img, { ...base('m'), longSide: 80, colors: 14, crop, style: 'anime', symbolSet: 'ton8' });
    const t = r.template as MonoTemplate;
    expect(t.kind).toBe('monochrome');
    expect([t.width, t.height]).toEqual([60, 80]);
    const cells = decodeTemplate(t).cells;
    // köşe (arka plan) hücresi, yüzün ortasındaki hücreden daha koyu bir sembol almaz
    const ink = (x: number, y: number) => t.palette[cells[y * 60 + x]].ink;
    expect(ink(2, 2)).toBeLessThanOrEqual(ink(30, 34) + 0.25);
  });

  it('paket dışa/içe aktarımı illüstrasyon şablonlarını taşır', async () => {
    const t = convertIllustrated('color', img, { ...base('p'), longSide: 80, colors: 14, crop, style: 'pastel' }).template;
    const back = await openPack(await createPack({ name: 'x', templates: [t] }));
    expect(back.templates[0].source).toBe('illustration');
    expect(back.templates[0].style).toBe('pastel');
  });
});

describe("'flat' küçültme ve ten havuzu düzeltmesi", () => {
  it("'flat' yeni ara renk üretmez ve ince koyu çizgiyi korur", () => {
    const W = 40, H = 40, d = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) { const x = i % W; const c = x < 20 ? [220, 120, 100] : [100, 160, 220]; d.set([...c, 255], i * 4); }
    for (let y = 0; y < H; y++) d.set([20, 20, 30, 255], (y * W + 13) * 4); // 1 px koyu çizgi (hücrenin %25'i)
    const g = downscaleToCells({ width: W, height: H, data: d }, { x: 0, y: 0, w: W, h: H }, 10, 10, { method: 'flat', minorityMin: 0.24, darkDelta: 0.08, edgeDelta: 0.03 });
    const keys = new Set<string>();
    for (let i = 0; i < 100; i++) keys.add(Array.from(g.lab.slice(i * 3, i * 3 + 3), (v) => v.toFixed(2)).join());
    expect(keys.size).toBe(3);
    expect(g.lab[3 * 3]).toBeLessThan(0.3); // 4. sütun (x = 12..15): çizgi seçildi
  });

  it('skinBoost = 1 iken ten hücreleri renk azaltmaya katılır (griye düşmez)', () => {
    const W = 80, H = 80, d = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) { const x = i % W; const c = x < 40 ? [225, 175, 145] : [90, 90, 95]; d.set([...c, 255], i * 4); }
    const t = convertToColor({ width: W, height: H, data: d }, { ...base('s'), longSide: 20, colors: 4, skinBoost: 1, smooth: 0 }).template;
    const ok = t.palette.map((p) => okOf(p.hex));
    expect(ok.some((c) => Math.hypot(c[1], c[2]) > 0.04 && c[0] > 0.75)).toBe(true);
  });
});
