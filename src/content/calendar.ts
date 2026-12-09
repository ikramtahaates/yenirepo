/**
 * v0.6.1 — Anı Takvimi: manifest tabanlı aylık günlük eserler.
 *
 *  - Temalar ve ayların günlük eserleri içerik dosyalarından gelir (content-src/takvim → takvim.json);
 *    yeni ay eklemek için kod yazılmaz.
 *  - Manifesti olmayan aylarda (henüz içerik hazırlanmamış) mevcut koleksiyondan uygun eserler seçilir:
 *    renkli/siyah-beyaz günler sırayla, aynı ayda tekrar yok, uzun seviyeler yok. Arayüz bunu açıkça
 *    söyler; hazırlanmamış koleksiyon hazırmış gibi gösterilmez.
 *  - Bir güne atanmış eser kaydedilir ve bir daha değişmez (manifest sonradan gelse bile).
 */
import takvim from './generated/takvim.json';
import type { Difficulty, GameKind, Template } from '../core/types';
import { DAILY_LEVELS, dayNum } from '../core/journey';

export interface MonthTheme { ay: number; ad: string; renk: [string, string]; vurgu: string; simge: string }
export const THEMES = takvim.themes as MonthTheme[];
export const MANIFEST = takvim.months as Record<string, string[]>;
export const CALENDAR_TEMPLATES = takvim.templates as unknown as Template[];
/** Takvimin başladığı ay (v0.6.1). */
export const CAL_START = '2026-12';

const MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const monthOf = (day: string) => day.slice(0, 7);
export const themeOf = (month: string) => THEMES[Number(month.slice(5, 7)) - 1];
export const monthName = (month: string) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
export function daysIn(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate(); // artık yıl dahil (UTC: saat diliminden bağımsız)
}
export function monthDays(month: string): string[] {
  return Array.from({ length: daysIn(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}
export function addMonths(month: string, k: number): string {
  const [y, m] = month.split('-').map(Number);
  const t = y * 12 + (m - 1) + k;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
/** a…b (ikisi dahil) arasındaki aylar. */
export function monthsBetween(a: string, b: string): string[] {
  const out: string[] = [];
  for (let m = a; m <= b && out.length < 600; m = addMonths(m, 1)) out.push(m);
  return out;
}
export const hasManifest = (month: string) => !!MANIFEST[month]?.length;

export interface PoolItem { id: string; kind: GameKind; difficulty?: Difficulty; custom?: boolean; hidden?: boolean; unlockDate?: string; calendarDay?: string }

function idHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Manifesti olmayan gün için koleksiyondan seçim (durumdan bağımsız, belirlenimci): renkli ve
 * siyah-beyaz günler sırayla; her tür kendi sabit karışık sırasında günde bir adım ilerler. Bir ayda
 * bir türden en fazla 16 gün olduğundan ve her türde 40 aday bulunduğundan aynı ayda tekrar olmaz.
 * Kişisel, gizli, tarihe kilitli eserler ve uzun seviyeler havuza girmez.
 */
export function fallbackFor(day: string, pool: PoolItem[]): string | undefined {
  const n = dayNum(day);
  const kind: GameKind = n % 2 === 0 ? 'color' : 'monochrome';
  const list = pool
    .filter((t) => t.kind === kind && !t.custom && !t.hidden && !t.unlockDate && !t.calendarDay && t.difficulty && DAILY_LEVELS.includes(t.difficulty))
    .sort((a, b) => idHash(a.id) - idHash(b.id) || (a.id < b.id ? -1 : 1));
  return list.length ? list[Math.floor(n / 2) % list.length].id : undefined;
}

/** Günün eseri: kayıtlı atama > ayın manifesti > koleksiyondan seçim. */
export function assignmentFor(day: string, stored: Record<string, string>, pool: PoolItem[]): string | undefined {
  if (stored[day]) return stored[day];
  const m = MANIFEST[monthOf(day)];
  const d = Number(day.slice(8, 10));
  return m?.[d - 1] ?? fallbackFor(day, pool);
}

/** Ayın gün gün eserleri (madalya ve arayüz için). */
export function monthAssignments(month: string, stored: Record<string, string>, pool: PoolItem[]): { day: string; id?: string }[] {
  return monthDays(month).map((day) => ({ day, id: assignmentFor(day, stored, pool) }));
}
