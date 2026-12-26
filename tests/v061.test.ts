/** v0.6.1 — Anı Takvimi: içerik, takvim hesapları, atamalar, aylık madalyalar, kayıt güvenliği. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../src/storage/db';
import takvim from '../src/content/generated/takvim.json';
import {
  addMonths, assignmentFor, CAL_START, daysIn, fallbackFor, hasManifest, MANIFEST, monthAssignments, monthDays, monthOf, monthsBetween, THEMES,
} from '../src/content/calendar';
import { allTemplates, collectionTemplates, templatesOf } from '../src/content/registry';
import { awardMedals, dayKey, emptyJourney, mergeJourney, monthDone, type Journey, type TplInfo } from '../src/core/journey';
import { decodeTemplate } from '../src/core/codec';
import { BLANK, type Progress, type Template } from '../src/core/types';

const POOL = collectionTemplates();
// Aralık 2026 (v0.6.1). Ocak 2027'nin ölçütleri tests/v090.test.ts'te.
const CAL = (takvim.templates as unknown as Template[]).filter((t) => t.calendarDay?.startsWith('2026-12'));
const info = (id: string): TplInfo | undefined => {
  const t = allTemplates().find((x) => x.id === id);
  return t ? { kind: t.kind, difficulty: t.difficulty, custom: !!t.custom, builtIn: !t.custom && !t.calendarDay } : undefined;
};
db.setTemplateInfo(info, () => allTemplates().map((t) => ({ id: t.id, info: info(t.id)! })));
db.setCalendar((stored, today) => monthsBetween(CAL_START, monthOf(today)).map((m) => ({ month: m, ids: monthAssignments(m, stored, POOL).map((x) => x.id), total: daysIn(m) })));

const prog = (id: string, painted: number, extra: Partial<Progress> = {}): Progress => ({
  templateId: id, kind: id.includes('-m-') || id.startsWith('m-') ? 'monochrome' : 'color', painted: '', paintedCount: painted, total: painted,
  seconds: 0, mystery: false, startedAt: 1, updatedAt: 2, ...extra,
});
const at = (iso: string) => vi.setSystemTime(new Date(iso));
async function freshDb() {
  (await db.db()).close();
  db._resetDb();
  await new Promise<void>((ok, err) => { const r = indexedDB.deleteDatabase('renkli-anlar'); r.onsuccess = () => ok(); r.onerror = () => err(r.error); });
  db._resetDb();
}

describe('Aralık 2026 mini eserleri', () => {
  it('31 gün, 31 benzersiz eser; 16 renkli + 15 siyah-beyaz; gün sırasıyla', () => {
    expect(MANIFEST['2026-12']).toHaveLength(31);
    expect(new Set(MANIFEST['2026-12']).size).toBe(31);
    expect(CAL.filter((t) => t.kind === 'color')).toHaveLength(16);
    expect(CAL.filter((t) => t.kind === 'monochrome')).toHaveLength(15);
    CAL.forEach((t, i) => expect(t.calendarDay).toBe(`2026-12-${String(i + 1).padStart(2, '0')}`));
  });
  it('16–48 hücre ızgara; renkli 6–20 renk; saydam (boyanmaz) alan var; kullanılmayan renk/sembol yok', () => {
    for (const t of CAL) {
      expect(Math.max(t.width, t.height), t.id).toBeGreaterThanOrEqual(16);
      expect(Math.max(t.width, t.height), t.id).toBeLessThanOrEqual(48);
      if (t.kind === 'color') { expect(t.palette.length, t.id).toBeGreaterThanOrEqual(6); expect(t.palette.length, t.id).toBeLessThanOrEqual(20); }
      const d = decodeTemplate(t);
      expect(d.cells.length).toBe(t.width * t.height);
      expect([...d.cells].some((v) => v === BLANK), t.id).toBe(true);
      expect(d.total, t.id).toBe([...d.cells].filter((v) => v !== BLANK).length); // ilerleme yalnız boyanabilir hücre
      expect(new Set([...d.cells].filter((v) => v !== BLANK)).size, t.id).toBe(t.palette.length);
    }
  });
  it('mini eserler koleksiyon dünyalarında görünmez; 100 eserlik koleksiyon değişmedi; gizemsiz (gri önizleme uygun)', () => {
    expect(collectionTemplates()).toHaveLength(100);
    expect(templatesOf('color').concat(templatesOf('monochrome')).some((t) => t.calendarDay)).toBe(false);
    for (const t of CAL) { expect(t.mysteryTitle).toBeUndefined(); expect(t.hidden).toBeFalsy(); }
  });
  it('12 ay teması tanımlı ve istenen adlarla', () => {
    expect(THEMES.map((t) => t.ad)).toEqual(['Karlar Ülkesi', 'Aşkın Renkleri', 'Baharın İlk Çiçekleri', 'Yağmur ve Huzur', 'Çiçek Bahçesi', 'Yaz Başlangıcı', 'Deniz ve Tatil', 'Yıldızlı Geceler', 'Sonbahara Yolculuk', 'Büyülü Orman', 'Kahve ve Kitaplar', 'Kış Masalı']);
  });
});

describe('takvim hesapları: ay/yıl geçişi, şubat, artık yıl', () => {
  it('ay uzunlukları', () => {
    expect([daysIn('2026-12'), daysIn('2027-02'), daysIn('2028-02'), daysIn('2100-02'), daysIn('2000-02'), daysIn('2027-04')]).toEqual([31, 28, 29, 28, 29, 30]);
    expect(monthDays('2028-02').at(-1)).toBe('2028-02-29');
  });
  it('ay ekleme ve aralık (yıl geçişi)', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(monthsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
  it('manifestli ayda gün = manifest; manifestsiz aylarda koleksiyondan, aynı ayda tekrar yok, uzun seviye ve kişisel yok', () => {
    expect(assignmentFor('2026-12-05', {}, POOL)).toBe('t-2026-12-05');
    expect(assignmentFor('2027-01-05', {}, POOL)).toBe('t-2027-01-05');
    expect(hasManifest('2027-02')).toBe(false);
    for (const m of monthsBetween('2027-02', '2028-12')) {
      const ids = monthAssignments(m, {}, POOL).map((x) => x.id!);
      expect(ids.every(Boolean), m).toBe(true);
      expect(new Set(ids).size, m).toBe(ids.length);
      for (const id of ids) {
        const t = POOL.find((x) => x.id === id)!;
        expect(['cok-kolay', 'kolay', 'orta', 'zor']).toContain(t.difficulty);
        expect(t.custom || t.hidden).toBeFalsy();
      }
    }
  });
  it('renkli ve siyah-beyaz günler dengeli (manifestsiz ay)', () => {
    const kinds = monthAssignments('2027-03', {}, POOL).map((x) => POOL.find((t) => t.id === x.id)!.kind);
    expect(Math.abs(kinds.filter((k) => k === 'color').length - kinds.filter((k) => k === 'monochrome').length)).toBeLessThanOrEqual(1);
  });
  it('kayıtlı atama her şeyin önüne geçer (önceden atanmış gün değişmez)', () => {
    expect(assignmentFor('2026-12-09', { '2026-12-09': 'k-c-2936496' }, POOL)).toBe('k-c-2936496');
    expect(fallbackFor('2027-02-01', POOL)).toBe(assignmentFor('2027-02-01', {}, POOL));
    // v0.9.0: Ocak içeriği gelmeden önce yedek eser atanmış gün değişmez
    expect(assignmentFor('2027-01-01', { '2027-01-01': 'k-m-3382147' }, POOL)).toBe('k-m-3382147');
  });
});

describe('aylık madalyalar (saf)', () => {
  const month = { month: '2026-12', ids: MANIFEST['2026-12'], total: 31 };
  const finish = (j: Journey, n: number, from = 0) => { for (const id of MANIFEST['2026-12'].slice(from, from + n)) j.tp[id] = { hw: 10, k: 'c', done: 5 }; };
  it('7 → bronz, 15 → gümüş, 25 → altın, hepsi → özel; her kademe bir kez', () => {
    const j = emptyJourney();
    finish(j, 6);
    expect(awardMedals(j, [month], 1)).toEqual([]);
    finish(j, 1, 6);
    expect(awardMedals(j, [month], 2)).toEqual([{ month: '2026-12', tier: 'bronz' }]);
    expect(awardMedals(j, [month], 3)).toEqual([]);
    finish(j, 24, 7);
    expect(awardMedals(j, [month], 4).map((x) => x.tier)).toEqual(['gumus', 'altin', 'ozel']);
    expect(awardMedals(j, [month], 5)).toEqual([]);
  });
  it('aynı eser iki güne atanmış olsa da bir kez sayılır', () => {
    const j = emptyJourney();
    j.tp['t-2026-12-01'] = { hw: 1, k: 'c', done: 1 };
    expect(monthDone(j, ['t-2026-12-01', 't-2026-12-01', undefined])).toBe(1);
  });
  it('yedek birleştirme madalyaları korur, ikiye katlamaz', () => {
    const j = emptyJourney(); finish(j, 7); awardMedals(j, [month], 9);
    const m = mergeJourney(emptyJourney(), j);
    expect(m.medals).toEqual(j.medals);
    expect(mergeJourney(j, j).medals).toEqual(j.medals);
  });
});

describe('kayıt katmanı: atamalar, madalyalar, sekmeler, sıfırlama', () => {
  beforeEach(async () => { vi.useFakeTimers({ toFake: ['Date'] }); at('2026-12-09T10:00:00'); await freshDb(); });
  afterEach(() => vi.useRealTimers());

  it("v0.6.0'ın kayıtlı günün boyaması korunur; diğer günler manifestten", async () => {
    const d = await db.db();
    await d.put('kv', { day: '2026-12-09', id: 'k-m-3593565' }, 'daily'); // v0.6.0 kaydı
    const days = monthDays('2026-12').filter((x) => x <= '2026-12-09');
    const a = await db.calendarAssign(days, (x) => assignmentFor(x, {}, POOL));
    expect(a['2026-12-09']).toBe('k-m-3593565');
    expect(a['2026-12-03']).toBe('t-2026-12-03');
    // sonra manifest başka bir şey önerse de değişmez
    expect((await db.calendarAssign(['2026-12-09'], () => 'x'))['2026-12-09']).toBe('k-m-3593565');
  });

  it('geçmiş günlerin eserlerine erişilir; gelecek günler atanmaz (sürpriz)', async () => {
    const a = await db.calendarAssign(monthDays('2026-12').filter((x) => x <= dayKey()), (x) => assignmentFor(x, {}, POOL));
    expect(Object.keys(a).sort().at(-1)).toBe('2026-12-09');
    expect(a['2026-12-01']).toBe('t-2026-12-01');
  });

  it('7 günlük eser bitince bronz madalya bir kez; çoklu sekmede de bir kez', async () => {
    await db.calendarAssign(monthDays('2026-12').filter((x) => x <= '2026-12-09'), (x) => assignmentFor(x, {}, POOL));
    vi.resetModules();
    const B = await import('../src/storage/db');
    B.setTemplateInfo(info, () => allTemplates().map((t) => ({ id: t.id, info: info(t.id)! })));
    B.setCalendar((stored, today) => monthsBetween(CAL_START, monthOf(today)).map((m) => ({ month: m, ids: monthAssignments(m, stored, POOL).map((x) => x.id), total: daysIn(m) })));
    await B.db();
    const ev: string[] = [];
    const offA = db.onJourney((e) => ev.push(...(e.medals ?? []).map((m) => m.tier))), offB = B.onJourney((e) => ev.push(...(e.medals ?? []).map((m) => m.tier)));
    for (const id of MANIFEST['2026-12'].slice(0, 6)) await db.saveProgress(prog(id, 50, { completedAt: 3 }));
    expect(ev).toEqual([]);
    // 7. eser iki sekmede aynı anda bitiyor
    const last = prog(MANIFEST['2026-12'][6], 50, { completedAt: 4 });
    await Promise.all([db.saveProgress(last), B.saveProgress(last), db.saveProgress(last)]);
    offA(); offB();
    expect(ev).toEqual(['bronz']);
    expect((await db.getJourney()).medals?.['2026-12']?.bronz).toBeTruthy();
  });

  it('eser sıfırlanıp yeniden bitirilince madalya ilerlemesi ikinci kez gelmez', async () => {
    const id = MANIFEST['2026-12'][0];
    await db.saveProgress(prog(id, 50, { completedAt: 3 }));
    await db.deleteProgress(id);
    await db.saveProgress(prog(id, 50, { completedAt: 9 }));
    const j = await db.getJourney();
    expect(monthDone(j, MANIFEST['2026-12'])).toBe(1);
  });

  it('eski ayın madalyası sonradan kazanılır (ay değiştikten sonra)', async () => {
    await db.calendarAssign(monthDays('2026-12'), (x) => assignmentFor(x, {}, POOL));
    at('2027-01-15T10:00:00');
    for (const id of MANIFEST['2026-12'].slice(0, 7)) await db.saveProgress(prog(id, 50, { completedAt: Date.now() }));
    const j = await db.getJourney();
    expect(j.medals?.['2026-12']?.bronz).toBeTruthy();
    expect(j.medals?.['2027-01']).toBeUndefined();
  });

  it('gece yarısı: günün eseri yerel güne göre değişir, yarım kalan boyama korunur', async () => {
    at('2026-12-09T23:59:00');
    const a1 = await db.calendarAssign([dayKey()], (x) => assignmentFor(x, {}, POOL));
    await db.saveProgress(prog(a1['2026-12-09'], 20, { total: 400 } as never));
    at('2026-12-10T00:01:00');
    const a2 = await db.calendarAssign([dayKey()], (x) => assignmentFor(x, {}, POOL));
    expect(a2['2026-12-10']).toBe('t-2026-12-10');
    expect(a2['2026-12-09']).toBe(a1['2026-12-09']);
    expect((await db.getProgress(a1['2026-12-09']))?.paintedCount).toBe(20);
  });

  it('saat dilimi değişince gün anahtarı yerel takvime göre', () => {
    const old = process.env.TZ;
    try {
      process.env.TZ = 'Asia/Tokyo';
      expect(dayKey(new Date('2026-12-31T16:30:00Z'))).toBe('2027-01-01');
      process.env.TZ = 'America/Los_Angeles';
      expect(dayKey(new Date('2026-12-31T16:30:00Z'))).toBe('2026-12-31');
    } finally { process.env.TZ = old; }
  });

  it('yedek takvim atamalarını ve madalyaları içerir; tam sıfırlama ikisini de siler', async () => {
    await db.calendarAssign(monthDays('2026-12').filter((x) => x <= '2026-12-09'), (x) => assignmentFor(x, {}, POOL));
    for (const id of MANIFEST['2026-12'].slice(0, 7)) await db.saveProgress(prog(id, 50, { completedAt: 3 }));
    const b = await db.exportBackup(true);
    expect(Object.keys(b.kv)).toEqual(expect.arrayContaining(['calendar', 'journey']));
    expect((b.kv.journey as Journey).medals?.['2026-12']?.bronz).toBeTruthy();
    await db.resetAllData();
    (await db.db()).close(); db._resetDb();
    expect(await db.kvGet('calendar', null)).toBeNull();
    expect((await db.getJourney()).medals).toBeUndefined();
    await db.importBackup(b);
    expect((await db.getJourney()).medals?.['2026-12']?.bronz).toBeTruthy();
    expect((await db.kvGet<{ assign: Record<string, string> }>('calendar', { assign: {} })).assign['2026-12-01']).toBe('t-2026-12-01');
  });

  it('sıfırlamadan sonra eski sekme takvim atamasını ve madalyayı yazamaz (v0.5.0 kuşağı)', async () => {
    vi.resetModules();
    const B = await import('../src/storage/db');
    await B.db();
    await db.resetAllData();
    await B.calendarAssign(['2026-12-09'], () => 'x');
    await B.saveProgress(prog(MANIFEST['2026-12'][0], 50, { completedAt: 3 }));
    expect(await db.kvGet('calendar', null)).toBeNull();
    expect(await db.kvGet('journey', null)).toBeNull();
  });
});
