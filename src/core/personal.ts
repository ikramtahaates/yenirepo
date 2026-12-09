/**
 * v0.7.0 — Bize Özel koleksiyonlar, gizli mektuplar, özel gün sürprizleri (saf mantık; tarayıcıdan bağımsız).
 *
 * Hepsi yalnız bu cihazda (IndexedDB kv) tutulur; hiçbir sunucuya gönderilmez. Tarihe bağlı kilitler
 * cihaz saatine dayanır: saat ileri alınarak erken açılabilir — bunlar güvenlik kilidi değil, sürprizdir.
 */
import { dayKey, dayNum } from './journey';

export interface PersonalCollection {
  id: string;
  name: string;
  description?: string;
  /** İsteğe bağlı anı tarihi (YYYY-AA-GG). */
  date?: string;
  /** Eser kimlikleri, gösterim sırasıyla. */
  items: string[];
  /** Gizemli: tamamlanmayan eserin resmi (soluk önizleme dahil) gösterilmez. */
  mystery: boolean;
  /** Sırayla açılır: bir eser, öncekiler tamamlanınca açılır. */
  sequential: boolean;
  completionMessage?: string;
  /** Hediye paketiyle geldi: alıcının düzenleme ekranında içerikler gizli tutulur. */
  sealed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface LetterUnlock {
  /** Bu tarihte (YYYY-AA-GG, yerel gün) veya sonra. */
  date?: string;
  /** Bu eser tamamlanınca. */
  templateId?: string;
  /** Bu kişisel koleksiyon tamamlanınca. */
  collectionId?: string;
}
export interface Letter {
  id: string;
  title: string;
  body: string;
  /** Tanımlı koşulların HEPSİ sağlanınca açılır; koşul yoksa hemen okunabilir. */
  unlock: LetterUnlock;
  sealed?: boolean;
  createdAt: number;
}

export interface SpecialDay {
  id: string;
  title: string;
  /** Her yıl: "AA-GG"; bir kez: "YYYY-AA-GG". */
  date: string;
  yearly: boolean;
  message?: string;
  templateId?: string;
  collectionId?: string;
  letterId?: string;
  sealed?: boolean;
  createdAt: number;
}

/** Açılan sürprizler (her biri bir kez kutlanır): kimlik/anahtar → zaman (ms). */
export interface SurpriseLog {
  letters: Record<string, number>;
  days: Record<string, number>;
  collections: Record<string, number>;
}
export const emptyLog = (): SurpriseLog => ({ letters: {}, days: {}, collections: {} });

export type IsDone = (templateId: string) => boolean;

// ---- Koleksiyonlar ---------------------------------------------------------------------------------
export function collectionProgress(c: PersonalCollection, isDone: IsDone): { done: number; total: number; complete: boolean } {
  const done = c.items.filter(isDone).length;
  return { done, total: c.items.length, complete: c.items.length > 0 && done === c.items.length };
}
/** Sırayla açılan koleksiyonda eser açık mı (öncekilerin hepsi tamamlandıysa). */
export function itemUnlocked(c: PersonalCollection, index: number, isDone: IsDone): boolean {
  if (!c.sequential) return true;
  return c.items.slice(0, index).every(isDone);
}
/** Sırayı değiştir: öğeyi bir yukarı/aşağı taşır (kayıtlara dokunmaz). */
export function moveItem(items: string[], index: number, delta: -1 | 1): string[] {
  const j = index + delta;
  if (j < 0 || j >= items.length) return items;
  const out = [...items];
  [out[index], out[j]] = [out[j], out[index]];
  return out;
}

// ---- Mektuplar -------------------------------------------------------------------------------------
export interface UnlockCtx { today: string; isDone: IsDone; collections: PersonalCollection[] }
export function letterReady(l: Letter, ctx: UnlockCtx): boolean {
  const u = l.unlock;
  if (u.date && ctx.today < u.date) return false;
  if (u.templateId && !ctx.isDone(u.templateId)) return false;
  if (u.collectionId) {
    const c = ctx.collections.find((x) => x.id === u.collectionId);
    if (!c || !collectionProgress(c, ctx.isDone).complete) return false;
  }
  return true;
}
/** Kilitli mektubun içeriğini ele vermeyen ipucu. */
export function letterHint(l: Letter, ctx: UnlockCtx): string {
  const parts: string[] = [];
  if (l.unlock.date && ctx.today < l.unlock.date) parts.push(`${formatDay(l.unlock.date)} tarihinde`);
  if (l.unlock.templateId && !ctx.isDone(l.unlock.templateId)) parts.push('bir boyama tamamlanınca');
  if (l.unlock.collectionId) {
    const c = ctx.collections.find((x) => x.id === l.unlock.collectionId);
    if (!c || !collectionProgress(c, ctx.isDone).complete) parts.push(c ? `“${c.name}” tamamlanınca` : 'bir koleksiyon tamamlanınca');
  }
  return parts.length ? parts.join(' ve ') + ' açılacak' : '';
}

// ---- Özel günler -----------------------------------------------------------------------------------
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** Bir yıldaki tarih: 29 Şubat artık olmayan yılda 28 Şubat'ta kutlanır. */
export function dateInYear(md: string, year: number): string {
  let [m, d] = md.split('-').map(Number);
  if (m === 2 && d === 29 && !isLeap(year)) d = 28;
  return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
/** Bugün ya da daha önce gerçekleşmiş en son tekrar (yoksa undefined). */
export function lastOccurrence(day: SpecialDay, today: string): string | undefined {
  if (!day.yearly) return day.date <= today ? day.date : undefined;
  const y = Number(today.slice(0, 4));
  const thisYear = dateInYear(day.date, y);
  return thisYear <= today ? thisYear : dateInYear(day.date, y - 1);
}
/** Sonraki tekrar (bugün dahil). */
export function nextOccurrence(day: SpecialDay, today: string): string | undefined {
  if (!day.yearly) return day.date >= today ? day.date : undefined;
  const y = Number(today.slice(0, 4));
  const thisYear = dateInYear(day.date, y);
  return thisYear >= today ? thisYear : dateInYear(day.date, y + 1);
}
export const occurrenceKey = (day: SpecialDay, occ: string) => `${day.id}@${occ}`;

export interface DueDay { day: SpecialDay; occ: string; key: string; isToday: boolean }
/**
 * Açılmayı bekleyen özel günler: bugün olanlar ve kaçırılmış (henüz açılmamış) son tekrarlar.
 * Kaçırılan sürpriz kaybolmaz. Özel gün oluşturulmadan önceki tekrarlar sayılmaz.
 */
export function dueDays(days: SpecialDay[], today: string, log: SurpriseLog): DueDay[] {
  const out: DueDay[] = [];
  for (const d of days) {
    const occ = lastOccurrence(d, today);
    if (!occ) continue;
    if (d.yearly && occ < dayKey(new Date(d.createdAt)) && occ !== today) continue;
    const key = occurrenceKey(d, occ);
    if (log.days[key]) continue;
    out.push({ day: d, occ, key, isToday: occ === today });
  }
  return out.sort((a, b) => (a.occ < b.occ ? 1 : -1));
}
/** Önümüzdeki günler (içerik açığa çıkmadan yalnız tarih ve "sürpriz var" bilgisi için). */
export function upcomingDays(days: SpecialDay[], today: string, within = 366): { day: SpecialDay; occ: string; inDays: number }[] {
  return days
    .map((d) => ({ day: d, occ: nextOccurrence(d, today)! }))
    .filter((x) => x.occ && x.occ > today)
    .map((x) => ({ ...x, inDays: dayNum(x.occ) - dayNum(today) }))
    .filter((x) => x.inDays <= within)
    .sort((a, b) => a.inDays - b.inDays);
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** "2027-02-14" → "14 Şubat 2027"; "02-14" → "14 Şubat". */
export function formatDay(d: string): string {
  const p = d.split('-').map(Number);
  return p.length === 3 ? `${p[2]} ${MONTHS[p[1] - 1]} ${p[0]}` : `${p[1]} ${MONTHS[p[0] - 1]}`;
}

/** Yeni kimlik (cihazda benzersiz; paketlerle taşınır). */
export function newId(prefix: string): string {
  const r = crypto.getRandomValues(new Uint8Array(6));
  return `${prefix}-${Date.now().toString(36)}-${[...r].map((b) => b.toString(36).padStart(2, '0')).join('')}`;
}

// ---- Birleştirme (yedek ve hediye paketi) ----------------------------------------------------------
/** Kimliğe göre birleştir: mevcut kayıt korunur (yedek) ya da gelen kazanır (paket: hazırlayan günceller). */
export function mergeById<T extends { id: string }>(cur: T[] = [], add: T[] = [], prefer: 'current' | 'incoming' = 'current'): T[] {
  const map = new Map(cur.map((x) => [x.id, x]));
  for (const x of add) if (!map.has(x.id) || prefer === 'incoming') map.set(x.id, prefer === 'incoming' && map.has(x.id) ? { ...map.get(x.id)!, ...x } : x);
  return [...map.values()];
}
export function mergeLog(a: SurpriseLog = emptyLog(), b: SurpriseLog = emptyLog()): SurpriseLog {
  const m = (x: Record<string, number>, y: Record<string, number>) => {
    const o = { ...x };
    for (const [k, v] of Object.entries(y)) o[k] = Math.min(o[k] ?? Infinity, v);
    return o;
  };
  return { letters: m(a.letters, b.letters), days: m(a.days, b.days), collections: m(a.collections ?? {}, b.collections ?? {}) };
}
