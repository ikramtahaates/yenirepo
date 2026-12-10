/**
 * v0.8.2 G3 — Yolculuğum grafikleri için saf toplama işlevleri.
 *
 * İlkeler (kullanıcı kararı):
 *  - Yalnız defterde GÜNÜ KAYITLI veriden okunur (`j.days`). Hesaplama kuralları (journey.ts) değişmez.
 *  - Günü bilinmeyen eski süre (`legacySec`) hiçbir güne ya da haftaya dağıtılmaz.
 *  - Kaydı olmayan gün "boş" döner (`has: false`); boyanmış gibi gösterilmez.
 */
import { dayNum, keyOfNum, weekKey, type Journey } from './journey';

export interface ChartDay {
  key: string;
  /** Defterde bu günün kaydı var mı. */
  has: boolean;
  /** Aktif boyama saniyesi, yeni boyanan hücre, ilk kez tamamlanan eser. */
  s: number; c: number; d: number;
  /** O gün gerçekten boyama yapıldı. */
  on: boolean;
}

const dayOf = (j: Journey, key: string): ChartDay => {
  const d = j.days[key];
  return d ? { key, has: true, s: d.s, c: d.c, d: d.d, on: !!d.on } : { key, has: false, s: 0, c: 0, d: 0, on: false };
};

/** Son n gün, eskiden yeniye (bugün dahil). */
export function lastDays(j: Journey, today: string, n: number): ChartDay[] {
  const t = dayNum(today);
  return Array.from({ length: n }, (_, i) => dayOf(j, keyOfNum(t - n + 1 + i)));
}

/** Bir günün etkinliği var mı (boş kayıt sayılmaz). */
export const active = (d: ChartDay) => d.has && (d.on || d.s > 0 || d.c > 0 || d.d > 0);

// ---- Son 30 gün: yoğunluk takvimi ---------------------------------------------------------------
export interface HeatCell extends ChartDay {
  /** 0 = kayıt/etkinlik yok; 1–4 = hücre sayısına göre yoğunluk. */
  level: 0 | 1 | 2 | 3 | 4;
  /** Pencere (son n gün) içinde mi; dışındaki hücreler yalnız haftayı tamamlamak için (boş, soluk). */
  inRange: boolean;
  /** Ayın ilk günü ya da takvimin ilk hücresi: ay adı etiketi. */
  monthStart: boolean;
}
export interface Heatmap {
  /** Pazartesiden başlayan haftalar; her biri 7 hücre. */
  weeks: HeatCell[][];
  activeDays: number;
  seconds: number;
  cells: number;
  /** Penceredeki en yoğun günün hücresi (seviye ölçeği bunun oranıdır). */
  max: number;
}

/**
 * Yoğunluk seviyesi hücre sayısının penceredeki en yoğun güne oranıyla (> %75 → 4, > %50 → 3,
 * > %25 → 2, diğer etkin günler 1). En yoğun gün her zaman 4; hücresi olmayan ama boyama ya da
 * tamamlama kaydı olan gün 1 (ör. v0.6.0 öncesinden yalnız tamamlanma günü bilinen eser).
 */
export function heatmap(j: Journey, today: string, n = 30): Heatmap {
  const t = dayNum(today), from = t - n + 1;
  const range = lastDays(j, today, n);
  const max = Math.max(0, ...range.map((d) => d.c));
  const levelOf = (d: ChartDay): HeatCell['level'] => {
    if (!active(d)) return 0;
    const r = max > 0 ? d.c / max : 0;
    return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1;
  };
  const start = dayNum(weekKey(keyOfNum(from)));
  const endDow = (new Date(t * 86_400_000).getUTCDay() + 6) % 7;
  const end = t + (6 - endDow);
  const weeks: HeatCell[][] = [];
  for (let w = start; w <= end; w += 7) {
    const row: HeatCell[] = [];
    for (let k = 0; k < 7; k++) {
      const num = w + k, key = keyOfNum(num), inRange = num >= from && num <= t;
      const d = inRange ? dayOf(j, key) : { key, has: false, s: 0, c: 0, d: 0, on: false };
      row.push({ ...d, level: inRange ? levelOf(d) : 0, inRange, monthStart: inRange && (num === from || key.endsWith('-01')) });
    }
    weeks.push(row);
  }
  const act = range.filter(active);
  return { weeks, activeDays: act.length, seconds: act.reduce((a, d) => a + d.s, 0), cells: act.reduce((a, d) => a + d.c, 0), max };
}

// ---- Haftalık eğilim -----------------------------------------------------------------------------
export interface WeekStat { key: string; s: number; c: number; d: number; days: number; has: boolean }

/** Son n hafta (pazartesi başlangıçlı; bu hafta dahil), eskiden yeniye. */
export function weeklyTrend(j: Journey, today: string, n = 8): WeekStat[] {
  const cur = dayNum(weekKey(today));
  const out: WeekStat[] = Array.from({ length: n }, (_, i) => ({ key: keyOfNum(cur - (n - 1 - i) * 7), s: 0, c: 0, d: 0, days: 0, has: false }));
  const first = cur - (n - 1) * 7, t = dayNum(today);
  for (const [k, v] of Object.entries(j.days)) {
    const num = dayNum(k);
    if (num < first || num > t) continue;
    const w = out[Math.floor((num - first) / 7)];
    w.s += v.s; w.c += v.c; w.d += v.d; w.has = true;
    if (v.on || v.s || v.c || v.d) w.days++;
  }
  return out;
}

/** Eğilim yalnız en az iki haftanın gerçek verisi varsa anlamlıdır. */
export const trendReady = (weeks: WeekStat[]) => weeks.filter((w) => w.has && (w.s > 0 || w.c > 0 || w.d > 0)).length >= 2;

// ---- Metin ---------------------------------------------------------------------------------------
/** Dakika metni: 30 sn altı etkinlik "1 dk'dan az", yoksa yuvarlanmış dakika. */
export function minutesText(sec: number): string {
  if (sec <= 0) return '0 dk';
  if (sec < 60) return "1 dk'dan az";
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk`;
}
