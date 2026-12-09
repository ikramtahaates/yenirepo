/** v0.8.0 arayüz dönüşümü: önizleme kuralları, sürpriz seçimi, önizleme atlası, başlık temizliği, ayarlar. */
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { baseKind, previewKind, previewPixels } from '../src/core/preview';
import { cleanTitle } from '../src/core/title';
import { pickSurprises, SURPRISE_IDS } from '../src/content/surprise';
import { DEFAULT_SETTINGS, type Progress, type Template } from '../src/core/types';
import catalog from '../src/content/generated/catalog.json';
import previews from '../src/content/generated/previews.json';
import mini from '../src/content/generated/mini.json';
import takvim from '../src/content/generated/takvim.json';
import legacy from '../src/content/generated/templates.json';

const CAT = catalog as unknown as Template[];
const MINI = mini.templates as unknown as Template[];
const CAL = takvim.templates as unknown as Template[];
const LEG = legacy as unknown as Template[];
const p = (o: Partial<Progress>): Progress => ({ templateId: 'x', kind: 'color', painted: '', paintedCount: 0, total: 10, seconds: 0, mystery: false, startedAt: 0, updatedAt: 0, ...o });

describe('v0.8.0 önizleme kuralları', () => {
  const color = LEG.find((t) => t.kind === 'color')!;
  const mono = LEG.find((t) => t.kind === 'monochrome')!;
  it('tamamlanan: gerçek sonuç; gizemli: mühürlü; devam eden: ilerleme; başlanmamış: gri/çizgi', () => {
    expect(previewKind(color, p({ completedAt: 1, paintedCount: 10 }), true)).toBe('final');
    expect(previewKind(color, p({ paintedCount: 3 }), true)).toBe('sealed');
    expect(previewKind(color, undefined, true)).toBe('sealed');
    expect(previewKind(color, p({ paintedCount: 3 }), false)).toBe('progress');
    expect(previewKind(color, p({ paintedCount: 0 }), false)).toBe('gray');
    expect(previewKind(mono, undefined, false)).toBe('line');
  });
  it('mini ve takvim eserleri (renkli ve siyah-beyaz) gri tonlu; siyah-beyaz koleksiyon eseri çizgi', () => {
    for (const t of [...MINI, ...CAL]) expect(baseKind(t)).toBe('gray');
    expect(baseKind(CAT.find((t) => t.kind === 'monochrome')!)).toBe('line');
    expect(baseKind(CAT.find((t) => t.kind === 'color')!)).toBe('gray');
  });
  it('gri önizleme saydam hücreleri saydam bırakır ve renk vermez (yalnız gri)', () => {
    const t = MINI.find((x) => x.kind === 'color')!;
    const px = previewPixels(t, 'gray');
    let transparent = 0, colored = 0;
    for (let i = 0; i < px.data.length; i += 4) {
      if (px.data[i + 3] === 0) transparent++;
      else if (px.data[i] !== px.data[i + 1] || px.data[i + 1] !== px.data[i + 2]) colored++;
    }
    expect(transparent).toBeGreaterThan(0);
    expect(colored).toBe(0);
    expect(px.w).toBe(t.width);
  });
  it('çizgi önizleme sonuç tonlarını vermez: yalnız iki ton (çizgi ve kağıt)', () => {
    const px = previewPixels(mono, 'line');
    const tones = new Set<number>();
    for (let i = 0; i < px.data.length; i += 4) if (px.data[i + 3]) tones.add(px.data[i]);
    expect([...tones].sort()).toEqual([124, 247]);
  });
  it('büyük eser önizlemesi en fazla 96 piksele küçülür', () => {
    const big = { ...CAT.find((t) => t.width * t.height > 40000)! };
    big.cells = JSON.parse(readFileSync(`public/koleksiyon/${big.id}.json`, 'utf8')).cells;
    const px = previewPixels(big, baseKind(big), 96);
    expect(Math.max(px.w, px.h)).toBeLessThanOrEqual(96);
  });
});

describe('v0.8.0 gerçek sürpriz eserler', () => {
  it('her kategori ve tür için bir eser: 10 eser, belirlenimci', () => {
    expect(SURPRISE_IDS.size).toBe(10);
    const keys = new Set([...SURPRISE_IDS].map((id) => { const t = CAT.find((x) => x.id === id)!; return `${t.category}|${t.kind}`; }));
    expect(keys.size).toBe(10);
    expect([...pickSurprises([...CAT].reverse() as never)].sort()).toEqual([...SURPRISE_IDS].sort());
  });
  it('seçilen eser kendi grubunun en büyüğü; kimlikler ve hücreler değişmedi (katalog 89 eser)', () => {
    expect(CAT.length).toBe(89);
    for (const id of SURPRISE_IDS) {
      const t = CAT.find((x) => x.id === id)!;
      const group = CAT.filter((x) => x.category === t.category && x.kind === t.kind);
      expect(Math.max(...group.map((x) => x.width * x.height))).toBe(t.width * t.height);
    }
  });
  it('önizleme atlası sürpriz eserleri içermez, diğer 79 eseri içerir', () => {
    const items = (previews as unknown as { items: Record<string, number[]> }).items;
    for (const id of SURPRISE_IDS) expect(items[id]).toBeUndefined();
    expect(Object.keys(items).length).toBe(79);
    for (const t of CAT) if (!SURPRISE_IDS.has(t.id)) expect(items[t.id]?.length).toBe(4);
    expect(existsSync('public/onizleme/koleksiyon.png')).toBe(true);
  });
});

describe('v0.8.0 başlıklar', () => {
  it('iPhone fotoğraf kimlikleri ve dosya adları başlık olmaz', () => {
    for (const s of ['FEE0D2FE-CBCF-4333-B073-D1BC09150AAB', 'IMG_1234', 'IMG_1234 (2)', 'DSC01234', 'PXL_20261208_101010', 'Ekran Resmi 2026-12-08 10.10.10', 'WhatsApp Image 2026-12-08', '20261208_101010', 'u-mabc12-c', 'k-c-4333609', '', '   '])
      expect(cleanTitle(s, 'Bize Özel Bir Anı')).toBe('Bize Özel Bir Anı');
  });
  it('gerçek adlar korunur', () => {
    for (const s of ['Kalpli Balon', 'Imagine', 'Photo booth anımız', 'İlk tanıştığımız gün', 'Deniz 2024']) expect(cleanTitle(s)).toBe(s);
  });
});

describe('v0.8.0 ayarlar', () => {
  it('yeni palet ayarları varsayılan kapalı; eski ayarlar korunur', () => {
    expect(DEFAULT_SETTINGS.hideDoneColors).toBe(false);
    expect(DEFAULT_SETTINGS.bigPalette).toBe(false);
    expect(DEFAULT_SETTINGS.mysteryDefault).toBe(true);
    expect(DEFAULT_SETTINGS.autoFill).toBe(0.85);
  });
});
