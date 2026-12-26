/** v0.7.0 — Mini Boyama Dünyası, Bize Özel koleksiyonlar, gizli mektuplar, özel günler, hediye paketleri. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../src/storage/db';
import mini from '../src/content/generated/mini.json';
import { allTemplates, collectionTemplates, MINI_TEMPLATES, templatesOf } from '../src/content/registry';
import { CALENDAR_TEMPLATES } from '../src/content/calendar';
import {
  collectionProgress, dateInYear, dueDays, emptyLog, itemUnlocked, lastOccurrence, letterReady, mergeById, moveItem, nextOccurrence, upcomingDays,
  type Letter, type PersonalCollection, type SpecialDay,
} from '../src/core/personal';
import { dayKey, emptyJourney, summarize, applySave, type TplInfo } from '../src/core/journey';
import { decodeTemplate } from '../src/core/codec';
import { BLANK, type Progress, type Template } from '../src/core/types';
import { createPack, openPack, packNeedsPassword } from '../src/storage/pack';
import legacy from '../src/content/generated/templates.json';

const MINI = mini.templates as unknown as Template[];
const info = (id: string): TplInfo | undefined => {
  const t = allTemplates().find((x) => x.id === id);
  return t ? { kind: t.kind, difficulty: t.difficulty, custom: !!t.custom, builtIn: !t.custom && !t.calendarDay && !t.miniCategory } : undefined;
};
db.setTemplateInfo(info, () => allTemplates().map((t) => ({ id: t.id, info: info(t.id)! })));
const prog = (id: string, painted: number, extra: Partial<Progress> = {}): Progress => ({
  templateId: id, kind: 'color', painted: '', paintedCount: painted, total: painted, seconds: 0, mystery: false, startedAt: 1, updatedAt: 2, ...extra,
});
const col = (items: string[], extra: Partial<PersonalCollection> = {}): PersonalCollection => ({ id: 'kol-1', name: 'İlk Tanıştığımız Gün', items, mystery: true, sequential: false, createdAt: 1, updatedAt: 1, ...extra });
async function freshDb() {
  (await db.db()).close(); db._resetDb();
  await new Promise<void>((ok, err) => { const r = indexedDB.deleteDatabase('renkli-anlar'); r.onsuccess = () => ok(); r.onerror = () => err(r.error); });
  db._resetDb();
}

describe('Mini Boyama Dünyası içeriği', () => {
  it('100 benzersiz eser; 50 renkli + 50 siyah-beyaz; her kategoride 10 + 10', () => {
    expect(MINI).toHaveLength(100);
    expect(new Set(MINI.map((t) => t.id)).size).toBe(100);
    expect(MINI.filter((t) => t.kind === 'color')).toHaveLength(50);
    for (const c of mini.categories) {
      const xs = MINI.filter((t) => t.miniCategory === c.id);
      expect([xs.filter((t) => t.kind === 'color').length, xs.filter((t) => t.kind === 'monochrome').length], c.name).toEqual([10, 10]);
    }
    expect(mini.categories.map((c) => c.name)).toEqual(['Minik Dostlar', 'Tatlı Lezzetler', 'Çiçekler ve Doğa', 'Romantik Anlar', 'Sevimli Nesneler']);
  });
  it('ızgara 16–48; renkli 6–20 renk; gereksiz arka plan yok; ilerleme yalnız boyanabilir hücre; kullanılmayan renk yok', () => {
    let withBlank = 0;
    for (const t of MINI) {
      const L = Math.max(t.width, t.height);
      expect(L, t.id).toBeGreaterThanOrEqual(16);
      expect(L, t.id).toBeLessThanOrEqual(48);
      if (t.kind === 'color') { expect(t.palette.length, t.id).toBeGreaterThanOrEqual(6); expect(t.palette.length, t.id).toBeLessThanOrEqual(20); }
      else expect(t.palette.length, t.id).toBeGreaterThanOrEqual(3);
      const d = decodeTemplate(t);
      if ([...d.cells].some((v) => v === BLANK)) withBlank++;
      // 16'ya tamamlanan küçük çizimler dışında kenarlarda tamamen boş satır/sütun yok
      if (L > 16) {
        const row = (y: number) => [...d.cells.slice(y * t.width, (y + 1) * t.width)].some((v) => v !== BLANK);
        const colN = (x: number) => Array.from({ length: t.height }, (_, y) => d.cells[y * t.width + x]).some((v) => v !== BLANK);
        if (t.width === L) expect(colN(0) && colN(t.width - 1), t.id).toBe(true); else expect(row(0) && row(t.height - 1), t.id).toBe(true);
      }
      expect(d.total, t.id).toBe([...d.cells].filter((v) => v !== BLANK).length);
      expect(new Set([...d.cells].filter((v) => v !== BLANK)).size, t.id).toBe(t.palette.length);
    }
    expect(withBlank).toBeGreaterThanOrEqual(95); // neredeyse hepsinde saydam (boyanmaz) arka plan
  });
  it('262 yerleşik eser: 100 koleksiyon + 62 takvim (Aralık, Ocak) + 100 mini; adlar ve kimlikler benzersiz; Aralık eserleri tekrar edilmedi', () => {
    const builtIn = allTemplates().filter((t) => !t.custom);
    expect(builtIn).toHaveLength(262);
    expect(new Set(builtIn.map((t) => t.id)).size).toBe(262);
    const calTitles = new Set(CALENDAR_TEMPLATES.map((t) => t.title));
    expect(MINI.filter((t) => calTitles.has(t.title))).toEqual([]);
    expect(new Set(MINI.map((t) => t.title)).size).toBe(100);
  });
  it('mini eserler dünyalarda görünmez; 100 eserlik koleksiyon ayrı; gizemsiz (gri önizleme uygun)', () => {
    expect(collectionTemplates()).toHaveLength(100);
    expect([...templatesOf('color'), ...templatesOf('monochrome')].some((t) => t.miniCategory)).toBe(false);
    for (const t of MINI) { expect(t.mysteryTitle).toBeUndefined(); expect(t.hidden).toBeFalsy(); expect(t.lazy).toBeFalsy(); }
    expect(MINI_TEMPLATES).toBe(MINI_TEMPLATES);
  });
  it('istatistik: mini tamamlamalar toplamlara girer, ana koleksiyon yüzdesini değiştirmez; saydam hücre sayılmaz', () => {
    const j = emptyJourney();
    const t = MINI[0], paint = decodeTemplate(t).total;
    applySave(j, prog(t.id, paint, { completedAt: 5 }), { now: 5, day: '2026-12-10', secDelta: 30, paintedUp: true });
    const s = summarize(j, '2026-12-10', allTemplates().map((x) => ({ id: x.id, info: info(x.id)! })));
    expect([s.completed, s.cells, s.collectionDone, s.collectionTotal]).toEqual([1, paint, 0, 100]);
    expect(paint).toBeLessThan(t.width * t.height);
  });
});

describe('kişisel koleksiyon mantığı', () => {
  it('sıralama değişir, kayıtlara dokunmaz; sınırda değişmez', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
  it('sırayla açılma: önceki tamamlanınca; isteğe bağlı', () => {
    const done = new Set(['a']);
    const c = col(['a', 'b', 'c'], { sequential: true });
    expect([0, 1, 2].map((i) => itemUnlocked(c, i, (x) => done.has(x)))).toEqual([true, true, false]);
    expect(itemUnlocked({ ...c, sequential: false }, 2, () => false)).toBe(true);
    expect(collectionProgress(c, (x) => done.has(x))).toEqual({ done: 1, total: 3, complete: false });
    expect(collectionProgress(col([]), () => true).complete).toBe(false);
  });
});

describe('mektuplar ve özel günler', () => {
  const L = (unlock: Letter['unlock']): Letter => ({ id: 'm', title: 'T', body: 'B', unlock, createdAt: 1 });
  const ctx = (today: string, done: string[] = [], cols: PersonalCollection[] = []) => ({ today, isDone: (x: string) => done.includes(x), collections: cols });
  it('tarihe, esere, koleksiyona bağlı; birden fazla koşul birlikte', () => {
    expect(letterReady(L({}), ctx('2026-12-10'))).toBe(true);
    expect(letterReady(L({ date: '2027-02-14' }), ctx('2027-02-13'))).toBe(false);
    expect(letterReady(L({ date: '2027-02-14' }), ctx('2027-02-14'))).toBe(true);
    expect(letterReady(L({ templateId: 'x' }), ctx('2026-12-10'))).toBe(false);
    expect(letterReady(L({ templateId: 'x' }), ctx('2026-12-10', ['x']))).toBe(true);
    const c = col(['a', 'b']);
    expect(letterReady(L({ collectionId: 'kol-1' }), ctx('2026-12-10', ['a'], [c]))).toBe(false);
    expect(letterReady(L({ collectionId: 'kol-1' }), ctx('2026-12-10', ['a', 'b'], [c]))).toBe(true);
    expect(letterReady(L({ date: '2027-01-01', templateId: 'x' }), ctx('2027-01-01'))).toBe(false); // tarih tamam, eser değil
    expect(letterReady(L({ date: '2027-01-01', templateId: 'x' }), ctx('2026-12-31', ['x']))).toBe(false); // eser tamam, tarih değil
    expect(letterReady(L({ date: '2027-01-01', templateId: 'x' }), ctx('2027-01-01', ['x']))).toBe(true);
  });
  it('gece yarısı ve saat dilimi: yerel güne göre', () => {
    const old = process.env.TZ;
    try {
      process.env.TZ = 'Europe/Istanbul';
      const at = new Date('2027-02-13T21:30:00Z'); // İstanbul 14 Şubat 00:30
      expect(letterReady(L({ date: '2027-02-14' }), ctx(dayKey(at)))).toBe(true);
      process.env.TZ = 'America/New_York'; // aynı an New York'ta 13 Şubat
      expect(letterReady(L({ date: '2027-02-14' }), ctx(dayKey(at)))).toBe(false);
    } finally { process.env.TZ = old; }
  });
  const D = (date: string, yearly: boolean, createdAt = 0): SpecialDay => ({ id: 'g', title: 'Gün', date, yearly, createdAt });
  it('her yıl / bir kez; yıl değişimi; 29 Şubat artık olmayan yılda 28 Şubat', () => {
    expect(lastOccurrence(D('02-14', true), '2027-02-13')).toBe('2026-02-14');
    expect(lastOccurrence(D('02-14', true), '2027-02-14')).toBe('2027-02-14');
    expect(nextOccurrence(D('01-01', true), '2026-12-31')).toBe('2027-01-01');
    expect(lastOccurrence(D('2027-06-01', false), '2027-05-31')).toBeUndefined();
    expect(dateInYear('02-29', 2027)).toBe('2027-02-28');
    expect(dateInYear('02-29', 2028)).toBe('2028-02-29');
  });
  it('kaçırılan sürpriz kaybolmaz; açılınca bir daha gösterilmez; oluşturulmadan önceki tekrar sayılmaz', () => {
    const d = D('12-01', true, new Date(2025, 0, 1).getTime());
    expect(dueDays([d], '2026-12-10', emptyLog()).map((x) => [x.occ, x.isToday])).toEqual([['2026-12-01', false]]);
    expect(dueDays([d], '2026-12-10', { ...emptyLog(), days: { 'g@2026-12-01': 1 } })).toEqual([]);
    const late = D('12-01', true, new Date(2026, 11, 5).getTime()); // 5 Aralık'ta oluşturuldu
    expect(dueDays([late], '2026-12-10', emptyLog())).toEqual([]);
    expect(dueDays([D('12-10', true, new Date(2026, 11, 9).getTime())], '2026-12-10', emptyLog())[0].isToday).toBe(true);
    expect(upcomingDays([D('02-14', true)], '2026-12-10')[0]).toMatchObject({ occ: '2027-02-14', inDays: 66 });
  });
});

describe('kayıt katmanı: koleksiyonlar, açılma kaydı, yedek, sıfırlama', () => {
  beforeEach(freshDb);
  it('koleksiyon oluştur, düzenle, sil: eserler ve boyama kayıtları etkilenmez', async () => {
    await db.saveCustomTemplate({ ...(legacy as Template[])[0], id: 'ozel-1' });
    await db.saveProgress(prog('ozel-1', 7));
    await db.savePersonalCollection(col(['ozel-1', MINI[0].id]));
    await db.savePersonalCollection({ ...col(['ozel-1', MINI[0].id]), name: 'Yeni ad', items: [MINI[0].id, 'ozel-1'] });
    let p = await db.getPersonalData();
    expect(p.collections).toHaveLength(1);
    expect(p.collections[0]).toMatchObject({ name: 'Yeni ad', items: [MINI[0].id, 'ozel-1'] });
    await db.deletePersonalCollection('kol-1');
    p = await db.getPersonalData();
    expect(p.collections).toEqual([]);
    expect((await db.customTemplates()).map((t) => t.id)).toEqual(['ozel-1']);
    expect((await db.getProgress('ozel-1'))?.paintedCount).toBe(7);
  });
  it('mektup açılışı ve tamamlanma kutlaması yalnız bir kez (iki sekmede eşzamanlı da)', async () => {
    vi.resetModules();
    const B = await import('../src/storage/db');
    await B.db();
    const r = await Promise.all([db.markOpened('letters', 'm-1'), B.markOpened('letters', 'm-1'), db.markOpened('letters', 'm-1')]);
    expect(r.filter(Boolean)).toHaveLength(1);
    expect((await db.getPersonalData()).log.letters['m-1']).toBeTruthy();
    expect(await db.markOpened('collections', 'kol-1')).toBe(true);
    expect(await db.markOpened('collections', 'kol-1')).toBe(false);
  });
  it('yedek yeni kayıtları içerir; geri yükleme birleştirir, çoğaltmaz', async () => {
    await db.savePersonalCollection(col(['a']));
    await db.saveLetter({ id: 'm-1', title: 'T', body: 'B', unlock: {}, createdAt: 1 });
    await db.saveSpecialDay({ id: 'g-1', title: 'Gün', date: '02-14', yearly: true, createdAt: 1 });
    await db.markOpened('letters', 'm-1');
    const b = await db.exportBackup(true);
    expect(Object.keys(b.kv)).toEqual(expect.arrayContaining(['pcollections', 'letters', 'specialDays', 'surpriseLog']));
    await db.importBackup(b);
    await db.importBackup(b);
    const p = await db.getPersonalData();
    expect([p.collections.length, p.letters.length, p.days.length]).toEqual([1, 1, 1]);
    await db.resetAllData();
    (await db.db()).close(); db._resetDb();
    const q = await db.getPersonalData();
    expect([q.collections.length, q.letters.length, q.days.length, Object.keys(q.log.letters).length]).toEqual([0, 0, 0, 0]);
    await db.importBackup(b);
    expect((await db.getPersonalData()).log.letters['m-1']).toBeTruthy(); // açılmış mektup durumu yedekten döner
  });
  it('sıfırlamadan sonra eski sekme koleksiyon, mektup, özel gün, hediye yazamaz', async () => {
    vi.resetModules();
    const B = await import('../src/storage/db');
    await B.db();
    await db.resetAllData();
    await B.savePersonalCollection(col(['a']));
    await B.saveLetter({ id: 'm-1', title: 'T', body: 'B', unlock: {}, createdAt: 1 });
    await B.saveSpecialDay({ id: 'g', title: 'G', date: '02-14', yearly: true, createdAt: 1 });
    expect(await B.markOpened('letters', 'm-1')).toBe(false);
    await expect(B.importGift({ templates: [] }, { applyPersonal: false })).rejects.toThrow(/sıfırlandı/);
    for (const k of ['pcollections', 'letters', 'specialDays', 'surpriseLog']) expect(await db.kvGet(k, null), k).toBeNull();
  });
});

describe('hediye paketi', () => {
  beforeEach(freshDb);
  afterEach(() => vi.restoreAllMocks());
  const ozel = { ...(legacy as Template[])[0], id: 'ozel-hediye', title: 'Bize Özel Anı', collection: 'bize-ozel', hidden: true } as Template;
  const payload = () => ({
    name: 'Sana bir hediye', templates: [ozel], format: 2 as const,
    collections: [col(['ozel-hediye', MINI[1].id], { id: 'kol-h' })],
    letters: [{ id: 'm-h', title: 'Sevgilim', body: 'Bu mektubu ben yazdım.', unlock: { collectionId: 'kol-h' }, createdAt: 1 }],
    specialDays: [{ id: 'g-h', title: 'Tanışma günümüz', date: '05-12', yearly: true, createdAt: 1 }],
    personal: { recipientName: 'Sevgilim', relationshipStart: '2024-05-12' },
  });

  it('şifreli paket: doğru parola açar; yanlış parola ve bozuk dosya anlaşılır hata', async () => {
    const text = await createPack(payload(), 'gizli-parola');
    expect(packNeedsPassword(text)).toBe(true);
    expect(text).not.toContain('Bu mektubu ben yazdım');
    const p = await openPack(text, 'gizli-parola');
    expect([p.collections?.length, p.letters?.[0].body, p.personal?.recipientName]).toEqual([1, 'Bu mektubu ben yazdım.', 'Sevgilim']);
    await expect(openPack(text, 'yanlis')).rejects.toThrow(/Parola yanlış/);
    await expect(openPack(text.slice(0, text.length - 40) + '"}', 'gizli-parola')).rejects.toThrow();
    await expect(openPack('{bozuk', 'x')).rejects.toThrow(/okunamadı/);
    await expect(openPack(JSON.stringify({ app: 'baska' }))).rejects.toThrow(/Renkli Anlar paketi değil/);
  });
  it('eski (v1) paketler açılır; geçersiz yeni alanlar reddedilir', async () => {
    const v1 = JSON.stringify({ app: 'renkli-anlar-paket', version: 1, encrypted: false, payload: { name: 'Eski', templates: [ozel] } });
    const p = await openPack(v1);
    expect([p.templates.length, p.collections]).toEqual([1, undefined]);
    const bad = await createPack({ ...payload(), letters: [{ id: 'x' } as never] });
    await expect(openPack(bad)).rejects.toThrow(/geçersiz/);
  });
  it('içe aktarma: tekrarında mükerrer yok; mevcut ilerleme ve eser korunur; mühürlü; kişiselleştirme yalnız seçilirse', async () => {
    await db.saveCustomTemplate(ozel);
    await db.saveProgress(prog('ozel-hediye', 12));
    await db.kvSet('personal', { recipientName: 'Eski ad' });
    const pk = await openPack(await createPack(payload(), 'p'), 'p');
    const r1 = await db.importGift(pk, { applyPersonal: false });
    expect(r1).toMatchObject({ templates: 0, templatesKept: 1, collections: 1, letters: 1, days: 1, personal: false });
    const r2 = await db.importGift(pk, { applyPersonal: false });
    expect(r2.templates).toBe(0);
    const p = await db.getPersonalData();
    expect([p.collections.length, p.letters.length, p.days.length]).toEqual([1, 1, 1]);
    expect(p.letters[0].sealed).toBe(true);
    expect((await db.customTemplates()).length).toBe(1);
    expect((await db.getProgress('ozel-hediye'))?.paintedCount).toBe(12);
    expect(await db.kvGet<{ recipientName: string }>('personal', { recipientName: '' })).toMatchObject({ recipientName: 'Eski ad' });
    await db.importGift(pk, { applyPersonal: true });
    expect(await db.kvGet<{ recipientName: string }>('personal', { recipientName: '' })).toMatchObject({ recipientName: 'Sevgilim', relationshipStart: '2024-05-12' });
  });
  it('açılmış mektup, paket yeniden içe aktarılınca yeniden kapanmaz (açılma kaydı korunur)', async () => {
    const pk = await openPack(await createPack(payload()), undefined);
    await db.importGift(pk, { applyPersonal: false });
    await db.markOpened('letters', 'm-h');
    await db.importGift(pk, { applyPersonal: false });
    expect((await db.getPersonalData()).log.letters['m-h']).toBeTruthy();
  });
  it('kimliğe göre birleştirme', () => {
    expect(mergeById([{ id: 'a', n: 1 }], [{ id: 'a', n: 2 }, { id: 'b', n: 3 }]).map((x) => x.n)).toEqual([1, 3]);
    expect(mergeById([{ id: 'a', n: 1 }], [{ id: 'a', n: 2 }], 'incoming').map((x) => x.n)).toEqual([2]);
  });
});
