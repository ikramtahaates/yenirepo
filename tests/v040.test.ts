/** v0.4.0 — Büyük Boyama Koleksiyonu: katalog bütünlüğü, gerektiğinde yükleme, filtre yardımcıları. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import catalog from '../src/content/generated/catalog.json';
import builtIn from '../src/content/generated/templates.json';
import { allTemplates, ensureTemplate, isLoaded, loadedTemplate, templateById } from '../src/content/registry';
import { CATEGORIES, categoryOf } from '../src/content/categories';
import { pickMystery, statusOf } from '../src/content/pick';
import { decodeTemplate } from '../src/core/codec';
import { BLANK, type Progress, type Template } from '../src/core/types';

// v0.6.1: Anı Takvimi mini eserleri 100 eserlik koleksiyonun dışında
const ALL = allTemplates().filter((t) => !t.calendarDay && !t.miniCategory); // v0.7.0: Mini Dünya da ayrı
const CAT = catalog as Template[];
const prog = (id: string, painted: number, done = false): Progress =>
  ({ templateId: id, painted: '', paintedCount: painted, total: 100, updatedAt: 1, ...(done ? { completedAt: 2 } : {}) }) as unknown as Progress;

describe('koleksiyon bütünlüğü', () => {
  it('en az 100 eser: 50 renkli + 50 siyah-beyaz; kimlikler benzersiz', () => {
    expect(ALL.length).toBe(100);
    expect(ALL.filter((t) => t.kind === 'color').length).toBe(50);
    expect(ALL.filter((t) => t.kind === 'monochrome').length).toBe(50);
    expect(new Set(ALL.map((t) => t.id)).size).toBe(ALL.length);
  });

  it('beş kategorinin her birinde 10 renkli + 10 siyah-beyaz', () => {
    for (const c of CATEGORIES)
      for (const k of ['color', 'monochrome'] as const)
        expect(ALL.filter((t) => categoryOf(t) === c.id && t.kind === k).length, `${c.id}/${k}`).toBe(10);
  });

  it('zorluk dağılımı: Çok Kolay 10, Kolay 20, Orta 30, Zor 20, Uzman 12, Usta 6, Ekstrem 2', () => {
    const n = (d: string) => ALL.filter((t) => t.difficulty === d).length;
    expect([n('cok-kolay'), n('kolay'), n('orta'), n('zor'), n('uzman'), n('usta'), n('ekstrem')]).toEqual([10, 20, 30, 20, 12, 6, 2]);
  });

  it('zorluk hücre sayısıyla tutarlı; Zor ve üstü dört bölümlü moda uygun (uzun kenar ≥ 120)', () => {
    const order = ['cok-kolay', 'kolay', 'orta', 'zor', 'uzman', 'usta', 'ekstrem'];
    const cells = (t: Template) => t.width * t.height;
    for (const t of CAT) {
      if (order.indexOf(t.difficulty!) >= 3) expect(Math.max(t.width, t.height), t.id).toBeGreaterThanOrEqual(120);
      if (t.difficulty === 'cok-kolay') expect(cells(t)).toBeLessThanOrEqual(2000);
      if (t.difficulty === 'ekstrem') expect(cells(t)).toBeGreaterThanOrEqual(100_000);
    }
    // seviye ortalamaları artan sırada
    const avg = order.map((d) => { const xs = ALL.filter((t) => t.difficulty === d).map(cells); return xs.reduce((a, b) => a + b, 0) / xs.length; });
    for (let i = 1; i < avg.length; i++) expect(avg[i]).toBeGreaterThan(avg[i - 1]);
  });

  it('her koleksiyon eseri: tembel yükleme, dosyası var, hücreler geçerli, lisans ve gizemli başlık', () => {
    const titles = new Set<string>(), mysteries = new Set<string>();
    for (const t of CAT) {
      expect(t.lazy).toBe(true);
      expect(t.cells).toBe('');
      expect(t.license).toBe('CC0-1.0');
      expect(t.sourceUrl).toMatch(/^https:\/\/(images\.)?stockcake\.com\//);
      expect(t.source).toBe('natural');
      expect(t.mysteryTitle && t.mysteryTitle !== t.title).toBeTruthy();
      titles.add(t.title); mysteries.add(t.mysteryTitle!);
      const f = `public/koleksiyon/${t.id}.json`;
      expect(existsSync(f), f).toBe(true);
      const full = { ...t, cells: JSON.parse(readFileSync(f, 'utf8')).cells } as Template;
      const cells = decodeTemplate(full).cells;
      expect(cells.length).toBe(t.width * t.height);
      const used = new Set<number>();
      for (const v of cells) if (v !== BLANK) { expect(v).toBeLessThan(t.palette.length); used.add(v); }
      expect(used.size).toBe(t.palette.length); // kullanılmayan renk/sembol yok
    }
    expect(titles.size).toBe(CAT.length);
    expect(mysteries.size).toBe(CAT.length);
  }, 30_000);

  it('eski 11 eserin kimlikleri ve hücreleri v0.3.2 ile birebir aynı', () => {
    let old: Template[];
    try { old = JSON.parse(execSync('git show 54ffc3b:src/content/generated/templates.json', { encoding: 'utf8' })); } catch { return; }
    expect((builtIn as Template[]).map((t) => [t.id, t.cells, t.width, t.height])).toEqual(old.map((t) => [t.id, t.cells, t.width, t.height]));
    for (const t of old) expect(templateById(t.id)?.cells).toBe(t.cells);
  });
});

describe('gerektiğinde yükleme', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('hücreler ilk açılışta tek kez yüklenir; eşzamanlı istekler birleşir; en fazla 24 eser bellekte', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      const id = decodeURIComponent(url.split('/').pop()!.replace('.json', ''));
      return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(`public/koleksiyon/${id}.json`, 'utf8')) };
    });
    const t = CAT[0];
    expect(isLoaded(t)).toBe(false);
    const [a, b] = await Promise.all([ensureTemplate(t), ensureTemplate(t)]);
    expect(a).toBe(b);
    expect(calls.length).toBe(1);
    expect(a.cells.length).toBeGreaterThan(0);
    expect(isLoaded(t)).toBe(true);
    // ikinci açılış: bellekteki şablon hücreleriyle döner (üst bilgi değil) — v0.6.0 düzeltmesi
    expect(loadedTemplate(t)?.cells.length).toBeGreaterThan(0);
    expect(loadedTemplate(t)?.lazy).toBe(false);
    for (const x of CAT.slice(1, 30)) await ensureTemplate(x);
    expect(isLoaded(t)).toBe(false); // en eski çıkarıldı
    expect(isLoaded(CAT[29])).toBe(true);
    // eski (hücreli) şablonlar hiç yüklenmez
    const legacy = (builtIn as Template[])[0];
    expect(await ensureTemplate(legacy)).toBe(legacy);
  });

  it('çevrimdışı ve önbellekte yoksa anlaşılır hata', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 504, json: async () => ({}) }));
    await expect(ensureTemplate(CAT[40])).rejects.toThrow(/yüklenemedi/);
  });
});

describe('durum ve rastgele gizem', () => {
  it('durum: başlanmamış / devam eden / biten', () => {
    expect(statusOf(undefined)).toBe('new');
    expect(statusOf(prog('a', 0))).toBe('new');
    expect(statusOf(prog('a', 5))).toBe('progress');
    expect(statusOf(prog('a', 100, true))).toBe('done');
  });

  it('rastgele seçim önce başlanmamış eserlerden yapılır; hepsi bittiyse seçim yok', () => {
    const list = CAT.slice(0, 3);
    const p = new Map([[list[0].id, prog(list[0].id, 3)], [list[1].id, prog(list[1].id, 100, true)]]);
    for (let i = 0; i < 10; i++) expect(pickMystery(list, p, () => i / 10)?.id).toBe(list[2].id);
    p.set(list[2].id, prog(list[2].id, 100, true));
    expect(pickMystery(list, p)?.id).toBe(list[0].id);
    p.set(list[0].id, prog(list[0].id, 100, true));
    expect(pickMystery(list, p)).toBeUndefined();
  });
});
