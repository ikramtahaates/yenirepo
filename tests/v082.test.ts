/** v0.8.2 G3 — Yolculuğum grafik toplamları: yalnız günü kayıtlı veri, eski süre dağıtılmaz. */
import { describe, expect, it } from 'vitest';
import { dayNum, emptyJourney, keyOfNum, migrate, type Journey } from '../src/core/journey';
import { active, heatmap, lastDays, minutesText, trendReady, weeklyTrend } from '../src/core/journeyCharts';

const TODAY = '2026-12-10'; // perşembe
const T = dayNum(TODAY);
const k = (back: number) => keyOfNum(T - back);

/** n gün boyunca (bugünden geriye) her gün farklı değerle defter. */
function withDays(n: number, step = 1): Journey {
  const j = emptyJourney();
  for (let i = 0; i < n; i += step) j.days[k(i)] = { c: (i + 1) * 10, s: (i + 1) * 60, d: i % 3 === 0 ? 1 : 0, on: 1 };
  return j;
}

describe('v0.8.2 G3 Yolculuğum grafikleri', () => {
  it('boş defter: hiçbir gün etkin değil, eğilim gösterilmez', () => {
    const j = emptyJourney();
    const d7 = lastDays(j, TODAY, 7);
    expect(d7).toHaveLength(7);
    expect(d7[6].key).toBe(TODAY);
    expect(d7.every((d) => !d.has && !active(d))).toBe(true);
    const h = heatmap(j, TODAY);
    expect(h.activeDays).toBe(0);
    expect(h.weeks.flat().every((c) => c.level === 0)).toBe(true);
    expect(trendReady(weeklyTrend(j, TODAY))).toBe(false);
  });

  it('1 gün: değerler defterle birebir, en yoğun gün seviye 4', () => {
    const j = emptyJourney();
    j.days[TODAY] = { c: 120, s: 600, d: 1, on: 1 };
    const d7 = lastDays(j, TODAY, 7);
    expect(d7.filter(active)).toEqual([{ key: TODAY, has: true, s: 600, c: 120, d: 1, on: true }]);
    const h = heatmap(j, TODAY);
    expect(h.activeDays).toBe(1);
    expect(h.cells).toBe(120);
    expect(h.seconds).toBe(600);
    const cell = h.weeks.flat().find((c) => c.key === TODAY)!;
    expect(cell.level).toBe(4);
    expect(trendReady(weeklyTrend(j, TODAY))).toBe(false); // tek hafta
  });

  it('10 gün: 7 günlük pencere ve 30 günlük takvim toplamları; iki hafta → eğilim gösterilir', () => {
    const j = withDays(10);
    const d7 = lastDays(j, TODAY, 7);
    expect(d7.map((d) => d.c)).toEqual([70, 60, 50, 40, 30, 20, 10]);
    expect(d7.reduce((a, d) => a + d.s, 0)).toBe((1 + 2 + 3 + 4 + 5 + 6 + 7) * 60);
    const h = heatmap(j, TODAY);
    expect(h.activeDays).toBe(10);
    expect(h.cells).toBe(Object.values(j.days).reduce((a, d) => a + d.c, 0));
    // Pazartesi başlangıçlı haftalar, her biri 7 gün; ilk hücre pazartesi
    expect(h.weeks.every((w) => w.length === 7)).toBe(true);
    expect(new Date(h.weeks[0][0].key + 'T12:00:00Z').getUTCDay()).toBe(1);
    // Pencere dışındaki hücreler boş ve işaretli
    const flat = h.weeks.flat();
    expect(flat.filter((c) => c.inRange)).toHaveLength(30);
    expect(flat.filter((c) => !c.inRange).every((c) => c.level === 0 && !c.has)).toBe(true);
    // Seviyeler: en yoğun (100 hücre) 4, en az (10) 1
    expect(flat.find((c) => c.key === k(9))!.level).toBe(4);
    expect(flat.find((c) => c.key === TODAY)!.level).toBe(1);
    const w = weeklyTrend(j, TODAY);
    expect(w).toHaveLength(8);
    expect(w[7].key).toBe('2026-12-07');
    expect(w.reduce((a, x) => a + x.c, 0)).toBe(h.cells);
    expect(trendReady(w)).toBe(true);
  });

  it('60 gün: 30 gün penceresi dışı sayılmaz; 8 hafta toplamı yalnız pencere içi', () => {
    const j = withDays(60);
    const h = heatmap(j, TODAY);
    expect(h.activeDays).toBe(30);
    let c30 = 0;
    for (let i = 0; i < 30; i++) c30 += j.days[k(i)].c;
    expect(h.cells).toBe(c30);
    const w = weeklyTrend(j, TODAY);
    const first = dayNum(w[0].key);
    let c8 = 0;
    for (const [key, d] of Object.entries(j.days)) if (dayNum(key) >= first) c8 += d.c;
    expect(w.reduce((a, x) => a + x.c, 0)).toBe(c8);
    expect(w.every((x) => x.days <= 7)).toBe(true);
    expect(w.slice(0, 7).every((x) => x.days === 7)).toBe(true);
    expect(w[7].days).toBe(4); // pazartesi–perşembe
  });

  it('eski (günü bilinmeyen) süre hiçbir güne ya da haftaya dağıtılmaz', () => {
    const j = emptyJourney();
    migrate(j, [{ templateId: 'x', kind: 'color', paintedCount: 50, seconds: 7200 }], () => undefined, Date.now());
    expect(j.legacySec).toBe(7200);
    expect(lastDays(j, TODAY, 30).every((d) => !d.has)).toBe(true);
    expect(weeklyTrend(j, TODAY).every((w) => w.s === 0 && !w.has)).toBe(true);
    expect(heatmap(j, TODAY).seconds).toBe(0);
  });

  it('eski kayıttan yalnız tamamlanma günü bilinen gün etkin (seviye 1), süresi 0', () => {
    const j = emptyJourney();
    const done = new Date(TODAY + 'T15:00:00').getTime();
    migrate(j, [{ templateId: 'x', kind: 'color', paintedCount: 50, seconds: 900, completedAt: done }], () => undefined, done);
    const cell = heatmap(j, TODAY).weeks.flat().find((c) => c.key === TODAY)!;
    expect(cell.level).toBe(1);
    expect(cell.s).toBe(0);
  });

  it('dakika metni', () => {
    expect(minutesText(0)).toBe('0 dk');
    expect(minutesText(20)).toBe("1 dk'dan az");
    expect(minutesText(90)).toBe('2 dk');
    expect(minutesText(3720)).toBe('1 sa 2 dk');
  });
});
