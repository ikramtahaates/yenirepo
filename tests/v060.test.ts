/** v0.6.0 — Motivasyon ve İlerleme: defter, seri, rozetler, hedefler, günün boyaması, kayıt güvenliği. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../src/storage/db';
import {
  BADGES, applySave, awardBadges, dayKey, dayNum, emptyJourney, hitGoals, mergeJourney, migrate, pickDaily, streak, summarize, weekKey,
  type Journey, type TplInfo,
} from '../src/core/journey';
import catalog from '../src/content/generated/catalog.json';
import builtIn from '../src/content/generated/templates.json';
import { categoryOf } from '../src/content/categories';
import { LEGACY_DIFFICULTY } from '../src/content/registry';
import type { Progress, Template } from '../src/core/types';

const ALL = [...(builtIn as Template[]).map((t) => ({ ...t, difficulty: LEGACY_DIFFICULTY[t.id] ?? t.difficulty })), ...(catalog as Template[])];
const info = (id: string): TplInfo | undefined => {
  if (id.startsWith('ozel')) return { kind: 'color', custom: true, builtIn: false };
  const t = ALL.find((x) => x.id === id);
  return t ? { kind: t.kind, category: categoryOf(t), difficulty: t.difficulty, custom: false, builtIn: true } : undefined;
};
const CAT = ALL.map((t) => ({ id: t.id, info: info(t.id)! }));
db.setTemplateInfo(info, () => CAT);

const prog = (id: string, painted: number, extra: Partial<Progress> = {}): Progress => ({
  templateId: id, kind: id.startsWith('k-m') || id.startsWith('m-') ? 'monochrome' : 'color', painted: '', paintedCount: painted, total: 2000,
  seconds: 0, mystery: true, startedAt: 1, updatedAt: 2, ...extra,
});
const at = (iso: string) => vi.setSystemTime(new Date(iso));

async function freshDb() {
  (await db.db()).close();
  db._resetDb();
  await new Promise<void>((ok, err) => { const r = indexedDB.deleteDatabase('renkli-anlar'); r.onsuccess = () => ok(); r.onerror = () => err(r.error); });
  db._resetDb();
}

// ---------------------------------------------------------------------------------------------------
describe('yerel takvim günü, gece yarısı, yaz saati ve saat dilimi', () => {
  it('gün numarası takvim gününe göre: yaz saati geçişinde de ardışık günler 1 fark', () => {
    expect(dayNum('2026-03-30') - dayNum('2026-03-29')).toBe(1); // Avrupa yaz saati
    expect(dayNum('2026-11-02') - dayNum('2026-11-01')).toBe(1); // ABD kış saati
    expect(dayNum('2027-01-01') - dayNum('2026-12-31')).toBe(1);
    expect(dayNum('2028-03-01') - dayNum('2028-02-28')).toBe(2); // artık yıl
  });
  it('hafta pazartesi başlar', () => {
    expect(weekKey('2026-12-08')).toBe('2026-12-07'); // salı → pazartesi
    expect(weekKey('2026-12-13')).toBe('2026-12-07'); // pazar
    expect(weekKey('2026-12-14')).toBe('2026-12-14');
  });
  it('yerel gün anahtarı cihazın saat dilimine göre (UTC değil)', () => {
    const old = process.env.TZ;
    try {
      process.env.TZ = 'Pacific/Kiritimati'; // UTC+14
      expect(dayKey(new Date('2026-12-08T12:00:00Z'))).toBe('2026-12-09');
      process.env.TZ = 'Pacific/Pago_Pago'; // UTC−11
      expect(dayKey(new Date('2026-12-08T12:00:00Z'))).toBe('2026-12-08');
    } finally { process.env.TZ = old; }
  });
});

describe('seri', () => {
  const j = (keys: string[]): Journey => { const x = emptyJourney(); for (const k of keys) x.days[k] = { c: 1, s: 0, d: 0, on: 1 }; return x; };
  it('art arda günler; bugün henüz boyanmadıysa dünkü seri sürer; boşluk seriyi bitirir', () => {
    const x = j(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06', '2026-12-07']);
    expect(streak(x, '2026-12-07')).toEqual({ current: 3, longest: 3, today: true });
    expect(streak(x, '2026-12-08')).toEqual({ current: 3, longest: 3, today: false });
    expect(streak(x, '2026-12-09').current).toBe(0);
    expect(streak(x, '2026-12-09').longest).toBe(3);
  });
  it('yalnız boyama yapılan günler sayılır (uygulamayı açmak, süresiz kayıt sayılmaz)', () => {
    const x = j(['2026-12-06']);
    x.days['2026-12-07'] = { c: 0, s: 0, d: 0 };
    expect(streak(x, '2026-12-07').current).toBe(1);
  });
  it('ay ve yıl geçişinde kesintisiz', () => {
    expect(streak(j(['2026-12-30', '2026-12-31', '2027-01-01']), '2027-01-01').current).toBe(3);
  });
});

describe('defter: sayaçlar şişmez', () => {
  const base = { now: 1, day: '2026-12-08', secDelta: 0, paintedUp: true };
  it('geri alma ve yeniden boyama yeni hücre sayılmaz', () => {
    const x = emptyJourney();
    applySave(x, prog('c-balonlar', 10), base);
    applySave(x, prog('c-balonlar', 7), { ...base, paintedUp: false }); // geri al
    applySave(x, prog('c-balonlar', 10), base); // yeniden boya
    applySave(x, prog('c-balonlar', 12), base);
    expect(x.tp['c-balonlar'].hw).toBe(12);
    expect(x.days['2026-12-08'].c).toBe(12);
  });
  it('eser sıfırlanıp yeniden boyanınca hücreler ve tamamlanma ikinci kez sayılmaz; gün yine boyama günüdür', () => {
    const x = emptyJourney();
    applySave(x, prog('c-uyuyan-kedi', 1280, { completedAt: 5 }), base);
    applySave(x, prog('c-uyuyan-kedi', 30), { ...base, day: '2026-12-09' }); // sıfırla, yeniden boya
    applySave(x, prog('c-uyuyan-kedi', 1280, { completedAt: 9 }), { ...base, day: '2026-12-09' });
    const s = summarize(x, '2026-12-09', CAT);
    expect([s.cells, s.completed]).toEqual([1280, 1]);
    expect(x.days['2026-12-09'].on).toBe(1);
    expect(x.days['2026-12-09'].c).toBe(0);
  });
  it('süre artışı günlere işlenir; boş kayıt gün bırakmaz', () => {
    const x = emptyJourney();
    applySave(x, prog('c-balonlar', 0), { ...base, paintedUp: false });
    expect(x.days).toEqual({});
    applySave(x, prog('c-balonlar', 3), { ...base, secDelta: 42 });
    expect(x.days['2026-12-08'].s).toBe(42);
  });
  it('bölümlü tamamlama ve günün boyaması işaretlenir', () => {
    const x = emptyJourney();
    applySave(x, prog('k-c-4300726', 14400, { completedAt: 3, sections: { enabled: true, active: 4 } }), { ...base, dailyId: 'k-c-4300726' });
    expect(x.tp['k-c-4300726'].sec).toBe(1);
    expect(x.dailyDone).toEqual(['2026-12-08']);
  });
});

describe('eski kayıtlardan aktarım: yalnız doğrulanabilen', () => {
  it('hücre ve tamamlanma aktarılır; tamamlanma günü boyama günüdür; süre günsüz eklenir; başka gün uydurulmaz', () => {
    const x = emptyJourney();
    const done = new Date(2026, 10, 20, 21, 0).getTime();
    migrate(x, [prog('c-uyuyan-kedi', 1280, { completedAt: done, seconds: 900, startedAt: 100, updatedAt: done }), prog('c-balonlar', 40, { seconds: 120, updatedAt: Date.now() })], info, 7);
    const s = summarize(x, '2026-12-08', CAT);
    expect([s.cells, s.completed, s.seconds]).toEqual([1320, 1, 1020]);
    expect(Object.keys(x.days)).toEqual(['2026-11-20']);
    expect(x.days['2026-11-20']).toEqual({ c: 0, s: 0, d: 1, on: 1 });
    expect(x.legacySec).toBe(1020);
  });
});

describe('rozetler', () => {
  it('en az 20 özgün rozet; istenen 8 rozet var; kimlik ve adlar benzersiz', () => {
    expect(BADGES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
    expect(new Set(BADGES.map((b) => b.name)).size).toBe(BADGES.length);
    for (const n of ['İlk Renk', 'Renklerin Ustası', 'Siyah Beyazın Büyüsü', 'Sabırlı Sanatçı', 'Dört Parça Bir Bütün', 'Büyük Başyapıt', 'Bir Haftalık Huzur', 'Hatıraların Sanatçısı'])
      expect(BADGES.some((b) => b.name === n), n).toBe(true);
  });
  it('her rozet bir kez verilir; koşul gerçekleşince', () => {
    const x = emptyJourney();
    const ctx = () => ({ ...summarize(x, '2026-12-08', CAT), infoOf: info });
    expect(awardBadges(x, ctx(), 1)).toEqual([]);
    applySave(x, prog('c-balonlar', 1452, { completedAt: 2 }), { now: 2, day: '2026-12-08', secDelta: 0, paintedUp: true });
    expect(awardBadges(x, ctx(), 2).sort()).toEqual(['bin-nokta', 'ilk-dokunus', 'ilk-renk']);
    expect(awardBadges(x, ctx(), 3)).toEqual([]);
    applySave(x, prog('k-c-5251583', 160000, { completedAt: 4 }), { now: 4, day: '2026-12-08', secDelta: 0, paintedUp: true });
    applySave(x, prog('ozel-1', 50, { completedAt: 4 }), { now: 4, day: '2026-12-08', secDelta: 0, paintedUp: true, info: info('ozel-1') });
    expect(awardBadges(x, ctx(), 4).sort()).toEqual(['buyuk-basyapit', 'hatiralarin-sanatcisi', 'on-bin-adim', 'sabirli-sanatci']);
  });
  it('seri ve koleksiyon rozetleri', () => {
    const x = emptyJourney();
    for (let i = 1; i <= 7; i++) x.days[`2026-12-0${i}`] = { c: 1, s: 0, d: 0, on: 1 };
    expect(awardBadges(x, { ...summarize(x, '2026-12-07', CAT), infoOf: info }, 1)).toEqual(expect.arrayContaining(['uc-gunluk-ritim', 'bir-haftalik-huzur']));
  });
});

describe('haftalık hedefler', () => {
  it('kapalıyken yok; hedefe ilk ulaşınca bir kez; yeni haftada yeniden', () => {
    const x = emptyJourney();
    x.days['2026-12-08'] = { c: 6000, s: 3700, d: 1, on: 1 };
    expect(hitGoals(x, summarize(x, '2026-12-08', CAT).week)).toEqual([]);
    x.goals = { on: true, minutes: 60, cells: 5000 };
    expect(hitGoals(x, summarize(x, '2026-12-08', CAT).week)).toEqual(['minutes', 'cells']);
    expect(hitGoals(x, summarize(x, '2026-12-09', CAT).week)).toEqual([]);
    x.days['2026-12-14'] = { c: 5000, s: 0, d: 0, on: 1 };
    expect(hitGoals(x, summarize(x, '2026-12-14', CAT).week)).toEqual(['cells']);
  });
  it('ulaşılamayan hedef iz bırakmaz (ceza, kayıp yok)', () => {
    const x = emptyJourney();
    x.goals = { on: true, works: 5 };
    expect(hitGoals(x, summarize(x, '2026-12-08', CAT).week)).toEqual([]);
    expect(x.goalHits).toEqual({});
  });
});

describe('günün boyaması', () => {
  const pool = ALL.map((t) => ({ id: t.id, kind: t.kind, difficulty: t.difficulty }));
  const nothing = () => 'new' as const;
  it('aynı gün aynı eser; renkli ve siyah-beyaz günler sırayla; Usta/Ekstrem/Uzman ve kişisel eserler yok', () => {
    const days = Array.from({ length: 60 }, (_, i) => keyOfDay(i));
    const picks = days.map((d) => pickDaily(d, pool, nothing)!);
    expect(pickDaily(days[0], pool, nothing)).toBe(picks[0]);
    const kinds = picks.map((id) => ALL.find((t) => t.id === id)!.kind);
    expect(kinds.filter((k) => k === 'color').length).toBe(30);
    for (let i = 1; i < kinds.length; i++) expect(kinds[i]).not.toBe(kinds[i - 1]);
    for (const id of picks) expect(['cok-kolay', 'kolay', 'orta', 'zor']).toContain(ALL.find((t) => t.id === id)!.difficulty);
    // havuz tükenene kadar her gün farklı eser
    expect(new Set(picks).size).toBe(60);
  });
  it('önce başlanmamış eserler; hepsi bittiyse yine de bir eser önerilir', () => {
    const d = '2026-12-08';
    const first = pickDaily(d, pool, nothing)!;
    const second = pickDaily(d, pool, (id) => (id === first ? 'progress' : 'new'))!;
    expect(second).not.toBe(first);
    expect(pickDaily(d, pool, () => 'done')).toBeTruthy();
  });
});
function keyOfDay(i: number) { const d = new Date(2026, 11, 1 + i); return dayKey(d); }

describe('yedek birleştirme', () => {
  it('aynı geçmiş iki kez sayılmaz (birleştirme kendisiyle değişmez)', () => {
    const x = emptyJourney();
    applySave(x, prog('c-balonlar', 300, { completedAt: 3 }), { now: 3, day: '2026-12-08', secDelta: 600, paintedUp: true });
    x.badges['ilk-renk'] = 3;
    const m = mergeJourney(x, structuredClone(x));
    expect(summarize(m, '2026-12-08', CAT)).toEqual(summarize(x, '2026-12-08', CAT));
    expect(m.badges).toEqual(x.badges);
  });
});

// ---------------------------------------------------------------------------------------------------
describe('kayıt katmanı: şişmeyen sayaçlar, sekmeler, aktarım, yedek, sıfırlama', () => {
  beforeEach(async () => { vi.useFakeTimers({ toFake: ['Date'] }); at('2026-12-08T10:00:00'); await freshDb(); });
  afterEach(() => vi.useRealTimers());

  it('geri alma, yeniden boyama, eser sıfırlama: hücre ve tamamlanma bir kez; süre yalnız aktif artış', async () => {
    await db.saveProgress(prog('c-balonlar', 10, { seconds: 30 }));
    await db.saveProgress(prog('c-balonlar', 6, { seconds: 35 })); // geri al
    await db.saveProgress(prog('c-balonlar', 10, { seconds: 40 })); // yeniden boya
    await db.deleteProgress('c-balonlar'); // eseri sıfırla
    await db.saveProgress(prog('c-balonlar', 10, { seconds: 12 }));
    const j = await db.getJourney();
    expect(j.tp['c-balonlar'].hw).toBe(10);
    expect(Math.round(j.days['2026-12-08'].s)).toBe(52); // 40 + 12
  });

  it('gece yarısı: 23:59 ve 00:01 kayıtları iki ayrı gün; seri 2', async () => {
    at('2026-12-08T23:59:30');
    await db.saveProgress(prog('c-balonlar', 3, { seconds: 10 }));
    at('2026-12-09T00:00:30');
    await db.saveProgress(prog('c-balonlar', 5, { seconds: 20 }));
    const j = await db.getJourney();
    expect(Object.keys(j.days).sort()).toEqual(['2026-12-08', '2026-12-09']);
    expect([j.days['2026-12-08'].c, j.days['2026-12-09'].c]).toEqual([3, 2]);
    expect(streak(j, '2026-12-09').current).toBe(2);
  });

  it('saat dilimi değişince (yolculuk) geçmiş günler kaymaz; yeni kayıt o anki yerel güne yazılır', async () => {
    const old = process.env.TZ;
    try {
      process.env.TZ = 'Europe/Istanbul';
      at('2026-12-08T22:30:00Z'); // İstanbul 9 Aralık 01:30
      await db.saveProgress(prog('c-balonlar', 3));
      process.env.TZ = 'America/New_York';
      at('2026-12-09T03:00:00Z'); // New York 8 Aralık 22:00
      await db.saveProgress(prog('c-balonlar', 5));
      const j = await db.getJourney();
      expect(Object.keys(j.days).sort()).toEqual(['2026-12-08', '2026-12-09']);
      expect(streak(j, '2026-12-09').longest).toBe(2);
    } finally { process.env.TZ = old; }
  });

  it('çoklu sekme: aynı eser iki sekmede kaydedilince hücre ve tamamlanma iki kez sayılmaz; rozet bir kez kutlanır', async () => {
    vi.resetModules();
    const B = await import('../src/storage/db');
    B.setTemplateInfo(info, () => CAT);
    await B.db();
    const evA: string[] = [], evB: string[] = [];
    const offA = db.onJourney((e) => evA.push(...e.badges)), offB = B.onJourney((e) => evB.push(...e.badges));
    const done = prog('c-balonlar', 1452, { completedAt: 5, seconds: 100 });
    await Promise.all([db.saveProgress(done), B.saveProgress({ ...done, seconds: 90 }), db.saveProgress({ ...done, seconds: 110 }), B.saveProgress({ ...done, seconds: 95 })]);
    offA(); offB();
    const j = await db.getJourney();
    expect(j.tp['c-balonlar'].hw).toBe(1452);
    expect(summarize(j, '2026-12-08', CAT).completed).toBe(1);
    expect(j.days['2026-12-08'].d).toBe(1);
    const all = [...evA, ...evB];
    expect(all.filter((b) => b === 'ilk-renk').length).toBe(1);
    // her sekme yalnız kendi süresini sayar: 110 (A) + 95 (B) — birbirini saymaz, toplam gerçek süreyi aşmaz
    expect(j.days['2026-12-08'].s).toBeLessThanOrEqual(110 + 95);
  });

  it('eski (v0.5.0) kayıtlar ilk açılışta aktarılır; rozetler sessizce verilir', async () => {
    const d = await db.db();
    await d.put('progress', prog('c-uyuyan-kedi', 1280, { completedAt: new Date(2026, 10, 20).getTime(), seconds: 600 }));
    await d.put('kv', ['c-uyuyan-kedi'], 'favorites');
    const ev: string[] = [];
    const off = db.onJourney((e) => ev.push(...e.badges));
    const j = await db.getJourney();
    off();
    expect(j.migratedAt).toBeTruthy();
    expect(j.tp['c-uyuyan-kedi']).toMatchObject({ hw: 1280, k: 'c' });
    expect(j.badges['ilk-renk']).toBeTruthy();
    expect(ev).toEqual([]);
    expect(await db.getFavorites()).toEqual(['c-uyuyan-kedi']); // favoriler korunur
    expect((await db.getProgress('c-uyuyan-kedi'))?.paintedCount).toBe(1280); // kayıt değişmez
  });

  it('günün boyaması kaydedilir: aynı gün başka seçim önerilse de değişmez; ertesi gün değişir (v0.6.1: takvim ataması)', async () => {
    expect((await db.calendarAssign(['2026-12-08'], () => 'a'))['2026-12-08']).toBe('a');
    expect((await db.calendarAssign(['2026-12-08'], () => 'b'))['2026-12-08']).toBe('a');
    expect((await db.calendarAssign(['2026-12-09'], () => 'c'))['2026-12-09']).toBe('c');
  });

  it('haftalık hedef kutlaması bir kez; hedefler kapatılabilir', async () => {
    await db.setGoals({ on: true, cells: 100 });
    const goals: string[] = [];
    const off = db.onJourney((e) => goals.push(...e.goals));
    await db.saveProgress(prog('c-balonlar', 60));
    await db.saveProgress(prog('c-balonlar', 120));
    await db.saveProgress(prog('c-balonlar', 200));
    off();
    expect(goals).toEqual(['cells']);
    await db.setGoals({ on: false });
    expect((await db.getJourney()).goals.on).toBe(false);
  });

  it('yedek yeni verileri içerir; geri yükleme sayaçları ikiye katlamaz', async () => {
    await db.saveProgress(prog('c-balonlar', 1452, { completedAt: 5, seconds: 300 }));
    await db.calendarAssign(['2026-12-08'], () => 'c-balonlar');
    const b = await db.exportBackup(true);
    expect(Object.keys(b.kv)).toEqual(expect.arrayContaining(['journey', 'calendar']));
    const before = summarize(await db.getJourney(), '2026-12-08', CAT);
    await db.importBackup(b);
    expect(summarize(await db.getJourney(), '2026-12-08', CAT)).toEqual(before);
  });

  it('tam sıfırlama yeni ilerleme verilerini ve başarıları da siler', async () => {
    await db.saveProgress(prog('c-balonlar', 1452, { completedAt: 5 }));
    await db.calendarAssign(['2026-12-08'], () => 'c-balonlar');
    expect(Object.keys((await db.getJourney()).badges).length).toBeGreaterThan(0);
    await db.resetAllData();
    (await db.db()).close(); db._resetDb();
    expect(await db.kvGet('journey', null)).toBeNull();
    expect(await db.kvGet('calendar', null)).toBeNull();
    const j = await db.getJourney();
    expect([Object.keys(j.badges).length, Object.keys(j.tp).length, Object.keys(j.days).length]).toEqual([0, 0, 0]);
  });

  it('sıfırlamadan sonra eski sekme defteri de yazamaz (v0.5.0 güvenliği korunur)', async () => {
    vi.resetModules();
    const B = await import('../src/storage/db');
    B.setTemplateInfo(info, () => CAT);
    await B.db();
    await db.resetAllData();
    await B.saveProgress(prog('c-balonlar', 1452, { completedAt: 5 }));
    await B.setGoals({ on: true, works: 1 });
    expect(await db.kvGet('journey', null)).toBeNull();
  });
});
