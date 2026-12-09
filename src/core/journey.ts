/**
 * v0.6.0 — Yolculuğum: ilerleme defteri, seri, rozetler, haftalık hedefler (saf mantık; tarayıcıdan bağımsız).
 *
 * Sayaçlar ŞİŞMEZ ilkesi:
 *  - Hücre: eser başına "en yüksek boyanmış hücre" (hw). Geri alma, yeniden boyama ve eser sıfırlamadan
 *    sonra yeniden boyanan hücreler yeni hücre sayılmaz. Toplam = Σ hw.
 *  - Tamamlanan eser: eser başına bir kez (done). Sıfırlanıp yeniden bitirilse de bir kez.
 *  - Süre: yalnız bu sekmenin bu oturumdaki aktif boyama süresi artışı (sekmeler birbirinin süresini saymaz).
 *  - Hepsi kaydın kendisiyle AYNI IndexedDB işleminde, veritabanındaki defterle karşılaştırılarak yazılır:
 *    iki sekme aynı artışı iki kez sayamaz.
 */
import type { Difficulty, GameKind } from './types';

// ---- Tarih: yerel takvim günü ----------------------------------------------------------------
/** Yerel takvim günü "YYYY-AA-GG" (saat dilimi o anki cihaz ayarı). */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Takvim günü numarası: saat diliminden ve yaz saatinden bağımsız (gün farkı = sayı farkı). */
export function dayNum(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}
export function keyOfNum(n: number): string {
  const d = new Date(n * 86_400_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
/** Haftanın ilk günü (pazartesi) — haftalık hedeflerin anahtarı. */
export function weekKey(key: string): string {
  const n = dayNum(key);
  const dow = (new Date(n * 86_400_000).getUTCDay() + 6) % 7; // pazartesi = 0
  return keyOfNum(n - dow);
}

// ---- Veri ----------------------------------------------------------------------------------------
export interface TplLedger {
  /** En yüksek boyanmış hücre (high-water). */
  hw: number;
  /** İlk tamamlanma zamanı (ms). */
  done?: number;
  k: 'c' | 'm';
  /** Kişisel (Bize Özel / Atölye) eser. */
  own?: 1;
  /** Bölüm bölüm tamamlandı. */
  sec?: 1;
}
export interface DayStat {
  /** Yeni (daha önce sayılmamış) boyanan hücre. */
  c: number;
  /** Aktif boyama saniyesi. */
  s: number;
  /** İlk kez tamamlanan eser. */
  d: number;
  /** O gün gerçekten boyama yapıldı (en az bir hücre boyandı). */
  on?: 1;
}
export interface Goals {
  on: boolean;
  /** Haftalık hedefler; tanımsız = kapalı. */
  minutes?: number;
  cells?: number;
  works?: number;
}
export interface Journey {
  v: 1;
  tp: Record<string, TplLedger>;
  days: Record<string, DayStat>;
  /** v0.6.0 öncesinden aktarılan, günü bilinmeyen aktif süre (s). */
  legacySec: number;
  /** Kazanılan rozetler: id → kazanma zamanı (ms). */
  badges: Record<string, number>;
  goals: Goals;
  /** Kutlanan haftalık hedefler: hafta → hedef anahtarları (her hedef haftada bir kez). */
  goalHits: Record<string, string[]>;
  /** Günün boyamasının tamamlandığı günler. */
  dailyDone: string[];
  /** Aktarım zamanı (ms) — eski kayıtlardan. */
  migratedAt?: number;
  /** v0.6.1 Anı Takvimi aylık madalyaları: ay → kademe → kazanma zamanı (ms). */
  medals?: Record<string, Partial<Record<MedalTier, number>>>;
}

/** Aylık madalya kademeleri: bronz 7, gümüş 15, altın 25 gün; özel = ayın bütün eserleri. */
export type MedalTier = 'bronz' | 'gumus' | 'altin' | 'ozel';
export const MEDAL_TIERS: { tier: MedalTier; name: string; need: (total: number) => number }[] = [
  { tier: 'bronz', name: 'Bronz', need: () => 7 },
  { tier: 'gumus', name: 'Gümüş', need: () => 15 },
  { tier: 'altin', name: 'Altın', need: () => 25 },
  { tier: 'ozel', name: 'Özel', need: (total) => total },
];
export interface MonthCal { month: string; ids: (string | undefined)[]; total: number }

/** Ayın tamamlanan günlük eserleri: her eser bir kez (aynı gün/eser iki kez sayılmaz). */
export function monthDone(j: Journey, ids: (string | undefined)[]): number {
  return new Set(ids.filter((id): id is string => !!id && !!j.tp[id]?.done)).size;
}

/** Yeni kazanılan aylık madalyalar (her ay her kademe bir kez; eski aylarınki de sonradan kazanılabilir). */
export function awardMedals(j: Journey, months: MonthCal[], now: number): { month: string; tier: MedalTier }[] {
  const out: { month: string; tier: MedalTier }[] = [];
  for (const m of months) {
    const done = monthDone(j, m.ids);
    for (const t of MEDAL_TIERS) {
      const need = t.need(m.total);
      if (need > 0 && done >= need && !j.medals?.[m.month]?.[t.tier]) {
        ((j.medals ??= {})[m.month] ??= {})[t.tier] = now;
        out.push({ month: m.month, tier: t.tier });
      }
    }
  }
  return out;
}

export const emptyJourney = (): Journey => ({ v: 1, tp: {}, days: {}, legacySec: 0, badges: {}, goals: { on: false }, goalHits: {}, dailyDone: [] });

/** Defterin bilmesi gereken şablon özellikleri (kayıt katmanına uygulama tarafından verilir). */
export interface TplInfo {
  kind: GameKind;
  category?: string;
  difficulty?: Difficulty;
  custom?: boolean;
  /** Yerleşik koleksiyon eseri mi (100'lük koleksiyon). */
  builtIn: boolean;
}
export type InfoOf = (id: string) => TplInfo | undefined;

/** Kayıt sırasında defterin gördüğü ilerleme alanları. */
export interface SaveLike {
  templateId: string;
  kind: GameKind;
  paintedCount: number;
  seconds: number;
  completedAt?: number;
  sections?: { enabled: boolean };
}

export interface JourneyEvents {
  badges: string[];
  goals: (keyof Omit<Goals, 'on'>)[];
  /** v0.6.1 */
  medals?: { month: string; tier: MedalTier }[];
}

// ---- Kayıt → defter --------------------------------------------------------------------------------
/**
 * Bir ilerleme kaydını deftere işler (yerinde değiştirir).
 * secDelta ve paintedUp çağıranın (sekmenin) kendi gözleminden gelir; hücre ve tamamlanma
 * artışları defterdeki hw/done ile karşılaştırılarak bulunur.
 */
export function applySave(j: Journey, p: SaveLike, o: { now: number; day: string; secDelta: number; paintedUp: boolean; dailyId?: string; info?: TplInfo }) {
  const t = (j.tp[p.templateId] ??= { hw: 0, k: p.kind === 'color' ? 'c' : 'm' });
  if (o.info?.custom) t.own = 1;
  const day = (j.days[o.day] ??= { c: 0, s: 0, d: 0 });
  const newCells = Math.max(0, p.paintedCount - t.hw);
  if (newCells) { t.hw = p.paintedCount; day.c += newCells; }
  if (o.secDelta > 0) day.s += o.secDelta;
  if (o.paintedUp || newCells) day.on = 1;
  if (p.completedAt && !t.done) {
    t.done = p.completedAt;
    if (p.sections?.enabled) t.sec = 1;
    day.d += 1;
    day.on = 1;
    if (o.dailyId === p.templateId && !j.dailyDone.includes(o.day)) j.dailyDone.push(o.day);
  }
  // boş gün kaydı bırakma
  if (!day.c && !day.s && !day.d && !day.on) delete j.days[o.day];
}

/**
 * v0.6.0 öncesi kayıtlardan yalnız doğrulanabilen bilgiler aktarılır:
 *  - eser başına boyanmış hücre (hw) ve tamamlanma (done; tamamlanma günü biliniyor → o gün boyama günü)
 *  - toplam aktif süre (günü bilinmediği için legacySec; günlük grafiklere girmez)
 * Başlama/son kayıt zamanları boyama kanıtı değildir (yakınlaştırma da kaydeder): kullanılmaz.
 */
export function migrate(j: Journey, progress: SaveLike[], infoOf: InfoOf, now: number) {
  for (const p of progress) {
    const info = infoOf(p.templateId);
    const t: TplLedger = { hw: p.paintedCount, k: p.kind === 'color' ? 'c' : 'm' };
    if (info?.custom) t.own = 1;
    if (p.completedAt) {
      t.done = p.completedAt;
      if (p.sections?.enabled) t.sec = 1;
      const k = dayKey(new Date(p.completedAt));
      const d = (j.days[k] ??= { c: 0, s: 0, d: 0 });
      d.d += 1; d.on = 1;
    }
    j.tp[p.templateId] = t;
    j.legacySec += Math.max(0, p.seconds || 0);
  }
  j.migratedAt = now;
}

// ---- Seri ------------------------------------------------------------------------------------------
export interface Streak { current: number; longest: number; today: boolean }
/**
 * Seri: art arda boyama yapılan takvim günleri. Bugün henüz boyanmadıysa dünkü seri sürüyor sayılır
 * (gün bitmeden seri "bozulmaz"). Takvim günü numaralarıyla hesaplanır: gece yarısı, yaz saati ve
 * saat dilimi değişikliği günleri kaydırmaz.
 */
export function streak(j: Journey, today: string): Streak {
  const nums = Object.entries(j.days).filter(([, d]) => d.on).map(([k]) => dayNum(k)).sort((a, b) => a - b);
  let longest = 0, run = 0, prev = NaN;
  for (const n of nums) { run = n === prev + 1 ? run + 1 : n === prev ? run : 1; prev = n; longest = Math.max(longest, run); }
  const set = new Set(nums), t = dayNum(today);
  let end = set.has(t) ? t : set.has(t - 1) ? t - 1 : NaN, current = 0;
  while (!Number.isNaN(end) && set.has(end)) { current++; end--; }
  return { current, longest, today: set.has(t) };
}

// ---- Özet ------------------------------------------------------------------------------------------
export interface Summary {
  completed: number; completedColor: number; completedMono: number;
  cells: number; seconds: number;
  streak: Streak;
  collectionDone: number; collectionTotal: number;
  byCategory: Record<string, { done: number; total: number }>;
  byDifficulty: Record<string, { done: number; total: number }>;
  days: { key: string; c: number; s: number; d: number; on: boolean }[]; // son 30 gün, eskiden yeniye
  week: { minutes: number; cells: number; works: number; key: string };
}

export function summarize(j: Journey, today: string, catalog: { id: string; info: TplInfo }[]): Summary {
  const done = Object.entries(j.tp).filter(([, t]) => t.done);
  const builtIn = catalog.filter((c) => c.info.builtIn);
  const doneSet = new Set(done.map(([id]) => id));
  const byCategory: Summary['byCategory'] = {}, byDifficulty: Summary['byDifficulty'] = {};
  for (const c of builtIn) {
    if (c.info.category) { const r = (byCategory[c.info.category] ??= { done: 0, total: 0 }); r.total++; if (doneSet.has(c.id)) r.done++; }
    if (c.info.difficulty) { const r = (byDifficulty[c.info.difficulty] ??= { done: 0, total: 0 }); r.total++; if (doneSet.has(c.id)) r.done++; }
  }
  const t = dayNum(today);
  const days = Array.from({ length: 30 }, (_, i) => {
    const key = keyOfNum(t - 29 + i), d = j.days[key];
    return { key, c: d?.c ?? 0, s: d?.s ?? 0, d: d?.d ?? 0, on: !!d?.on };
  });
  const wk = weekKey(today), wn = dayNum(wk);
  let wm = 0, wc = 0, ww = 0;
  for (const [k, d] of Object.entries(j.days)) { const n = dayNum(k); if (n >= wn && n <= t) { wm += d.s; wc += d.c; ww += d.d; } }
  return {
    completed: done.length,
    completedColor: done.filter(([, x]) => x.k === 'c').length,
    completedMono: done.filter(([, x]) => x.k === 'm').length,
    cells: Object.values(j.tp).reduce((s, x) => s + x.hw, 0),
    seconds: j.legacySec + Object.values(j.days).reduce((s, d) => s + d.s, 0),
    streak: streak(j, today),
    collectionDone: builtIn.filter((c) => doneSet.has(c.id)).length,
    collectionTotal: builtIn.length,
    byCategory, byDifficulty, days,
    week: { minutes: wm / 60, cells: wc, works: ww, key: wk },
  };
}

// ---- Rozetler --------------------------------------------------------------------------------------
export interface Badge {
  id: string;
  name: string;
  desc: string;
  /** Rozet simgesi (tek karakter) ve pastel renk çifti. */
  glyph: string;
  hue: [string, string];
  test(s: BadgeCtx): boolean;
}
export interface BadgeCtx extends Summary { j: Journey; infoOf: InfoOf }

const doneWith = (s: BadgeCtx, f: (t: TplLedger, info?: TplInfo) => boolean) =>
  Object.entries(s.j.tp).some(([id, t]) => t.done && f(t, s.infoOf(id)));
const catDone = (s: BadgeCtx, cat: string) => s.byCategory[cat]?.done ?? 0;

const P = {
  pink: ['#ffd6e4', '#f5a3c0'], lilac: ['#e7dcff', '#c9b2f2'], peach: ['#ffe4cc', '#ffbf8f'], mint: ['#d4f3e8', '#9ad9c4'],
  sky: ['#dcefff', '#a9d6f5'], butter: ['#fff1c2', '#ffd58a'], rose: ['#ffdede', '#ff9f9f'], sage: ['#e3efd9', '#b7d39c'],
} as const satisfies Record<string, [string, string]>;

export const BADGES: Badge[] = [
  { id: 'ilk-dokunus', name: 'İlk Dokunuş', desc: 'İlk hücreni boya.', glyph: '✎', hue: [...P.sky], test: (s) => s.cells >= 1 },
  { id: 'ilk-renk', name: 'İlk Renk', desc: 'İlk eserini tamamla.', glyph: '✿', hue: [...P.pink], test: (s) => s.completed >= 1 },
  { id: 'renklerin-ustasi', name: 'Renklerin Ustası', desc: '10 renkli eser tamamla.', glyph: '◐', hue: [...P.peach], test: (s) => s.completedColor >= 10 },
  { id: 'siyah-beyazin-buyusu', name: 'Siyah Beyazın Büyüsü', desc: '10 siyah-beyaz eser tamamla.', glyph: '✒', hue: [...P.lilac], test: (s) => s.completedMono >= 10 },
  { id: 'bin-nokta', name: 'Bin Renkli Nokta', desc: '1.000 hücre boya.', glyph: '⁘', hue: [...P.butter], test: (s) => s.cells >= 1_000 },
  { id: 'on-bin-adim', name: 'On Bin Adım', desc: '10.000 hücre boya.', glyph: '❖', hue: [...P.mint], test: (s) => s.cells >= 10_000 },
  { id: 'sabirli-sanatci', name: 'Sabırlı Sanatçı', desc: '100.000 hücre boya.', glyph: '✺', hue: [...P.rose], test: (s) => s.cells >= 100_000 },
  { id: 'piksel-denizi', name: 'Piksel Denizi', desc: '500.000 hücre boya.', glyph: '≋', hue: [...P.sky], test: (s) => s.cells >= 500_000 },
  { id: 'dort-parca', name: 'Dört Parça Bir Bütün', desc: 'Bir eseri bölüm bölüm tamamla.', glyph: '⊞', hue: [...P.sage], test: (s) => doneWith(s, (t) => !!t.sec) },
  { id: 'zirveye-tirmanis', name: 'Zirveye Tırmanış', desc: 'Bir Uzman ya da Usta eser tamamla.', glyph: '▲', hue: [...P.lilac], test: (s) => doneWith(s, (_, i) => i?.difficulty === 'uzman' || i?.difficulty === 'usta') },
  { id: 'buyuk-basyapit', name: 'Büyük Başyapıt', desc: 'Bir Ekstrem eser tamamla.', glyph: '♛', hue: [...P.butter], test: (s) => doneWith(s, (_, i) => i?.difficulty === 'ekstrem') },
  { id: 'hatiralarin-sanatcisi', name: 'Hatıraların Sanatçısı', desc: 'Kendi fotoğrafından bir eser tamamla.', glyph: '♡', hue: [...P.pink], test: (s) => doneWith(s, (t) => !!t.own) },
  { id: 'uc-gunluk-ritim', name: 'Üç Günlük Ritim', desc: '3 gün art arda boya.', glyph: '❦', hue: [...P.peach], test: (s) => s.streak.longest >= 3 },
  { id: 'bir-haftalik-huzur', name: 'Bir Haftalık Huzur', desc: '7 gün art arda boya.', glyph: '☾', hue: [...P.lilac], test: (s) => s.streak.longest >= 7 },
  { id: 'bir-ay-boyunca', name: 'Bir Ay Boyunca', desc: '30 gün art arda boya.', glyph: '☀', hue: [...P.butter], test: (s) => s.streak.longest >= 30 },
  { id: 'bir-saatlik-dinginlik', name: 'Bir Saatlik Dinginlik', desc: 'Toplam 1 saat boya.', glyph: '◔', hue: [...P.mint], test: (s) => s.seconds >= 3_600 },
  { id: 'on-saatlik-yolculuk', name: 'On Saatlik Yolculuk', desc: 'Toplam 10 saat boya.', glyph: '◕', hue: [...P.sky], test: (s) => s.seconds >= 36_000 },
  { id: 'romantik-ruh', name: 'Romantik Ruh', desc: 'Romantik Anlar\'dan 5 eser tamamla.', glyph: '❤', hue: [...P.rose], test: (s) => catDone(s, 'romantik') >= 5 },
  { id: 'dostlarin-dostu', name: 'Dostların Dostu', desc: 'Minik Dostlar\'dan 5 eser tamamla.', glyph: '❀', hue: [...P.peach], test: (s) => catDone(s, 'minik-dostlar') >= 5 },
  { id: 'doganin-sesi', name: 'Doğanın Sesi', desc: 'Doğa ve Manzara\'dan 5 eser tamamla.', glyph: '❧', hue: [...P.sage], test: (s) => catDone(s, 'doga') >= 5 },
  { id: 'huzur-kosesi', name: 'Huzur Köşesi', desc: 'Huzurlu Köşeler\'den 5 eser tamamla.', glyph: '☕', hue: [...P.butter], test: (s) => catDone(s, 'huzurlu') >= 5 },
  { id: 'hayalperest', name: 'Hayalperest', desc: 'Hayal Dünyası\'ndan 5 eser tamamla.', glyph: '✧', hue: [...P.lilac], test: (s) => catDone(s, 'hayal') >= 5 },
  { id: 'gunun-isigi', name: 'Günün Işığı', desc: 'Bir günün boyamasını aynı gün bitir.', glyph: '✦', hue: [...P.butter], test: (s) => s.j.dailyDone.length >= 1 },
  { id: 'ilk-hedef', name: 'Küçük Bir Söz', desc: 'Bir haftalık hedefe ulaş.', glyph: '◎', hue: [...P.mint], test: (s) => Object.values(s.j.goalHits).some((g) => g.length > 0) },
  { id: 'koleksiyonun-yarisi', name: 'Koleksiyonun Yarısı', desc: '100 eserlik koleksiyonun yarısını tamamla.', glyph: '◑', hue: [...P.sky], test: (s) => s.collectionTotal > 0 && s.collectionDone * 2 >= s.collectionTotal },
  { id: 'tum-renkli-anlar', name: 'Tüm Renkli Anlar', desc: 'Koleksiyonun tamamını bitir.', glyph: '❂', hue: [...P.pink], test: (s) => s.collectionTotal > 0 && s.collectionDone >= s.collectionTotal },
];

/** Yeni kazanılan rozetleri işler ve döndürür (her rozet bir kez; kazanılan asla geri alınmaz). */
export function awardBadges(j: Journey, ctx: Omit<BadgeCtx, 'j'>, now: number): string[] {
  const s: BadgeCtx = { ...ctx, j };
  const out: string[] = [];
  for (const b of BADGES) if (!j.badges[b.id] && b.test(s)) { j.badges[b.id] = now; out.push(b.id); }
  return out;
}

/** Bu hafta ilk kez ulaşılan hedefler (her hedef haftada bir kez kutlanır). */
export function hitGoals(j: Journey, week: Summary['week']): JourneyEvents['goals'] {
  const g = j.goals;
  if (!g.on) return [];
  const hits = (j.goalHits[week.key] ??= []);
  const out: JourneyEvents['goals'] = [];
  const check = (k: 'minutes' | 'cells' | 'works', v: number) => { const target = g[k]; if (target && v >= target && !hits.includes(k)) { hits.push(k); out.push(k); } };
  check('minutes', week.minutes); check('cells', week.cells); check('works', week.works);
  if (!hits.length) delete j.goalHits[week.key];
  return out;
}

// ---- Yedek birleştirme -----------------------------------------------------------------------------
/** Yedekten gelen defteri mevcutla birleştirir: aynı geçmiş iki kez sayılmaz (gün başına en büyük değer). */
export function mergeJourney(a: Journey | undefined, b: Journey | undefined): Journey {
  if (!a) return structuredClone(b ?? emptyJourney());
  if (!b) return a;
  const out = structuredClone(a);
  for (const [id, t] of Object.entries(b.tp)) {
    const c = out.tp[id];
    if (!c) { out.tp[id] = { ...t }; continue; }
    c.hw = Math.max(c.hw, t.hw);
    if (t.done && (!c.done || t.done < c.done)) c.done = t.done;
    if (t.sec) c.sec = 1;
    if (t.own) c.own = 1;
  }
  for (const [k, d] of Object.entries(b.days)) {
    const c = out.days[k];
    out.days[k] = c ? { c: Math.max(c.c, d.c), s: Math.max(c.s, d.s), d: Math.max(c.d, d.d), ...(c.on || d.on ? { on: 1 as const } : {}) } : { ...d };
  }
  out.legacySec = Math.max(a.legacySec, b.legacySec);
  for (const [id, at] of Object.entries(b.badges)) out.badges[id] = Math.min(out.badges[id] ?? Infinity, at);
  for (const [w, g] of Object.entries(b.goalHits)) out.goalHits[w] = [...new Set([...(out.goalHits[w] ?? []), ...g])];
  out.dailyDone = [...new Set([...out.dailyDone, ...b.dailyDone])];
  for (const [m, tiers] of Object.entries(b.medals ?? {}))
    for (const [t, at] of Object.entries(tiers)) {
      const cur = ((out.medals ??= {})[m] ??= {});
      cur[t as MedalTier] = Math.min(cur[t as MedalTier] ?? Infinity, at as number);
    }
  if (!a.goals.on && b.goals.on) out.goals = { ...b.goals };
  return out;
}

/** Günün boyaması için aday havuzu: günlük bir görev için fazla uzun olmayan seviyeler. */
export const DAILY_LEVELS: Difficulty[] = ['cok-kolay', 'kolay', 'orta', 'zor'];

/**
 * Günün boyaması: renkli ve siyah-beyaz günler sırayla; önce hiç başlanmamış, yoksa bitmemiş eserler;
 * aynı gün için belirlenimci. Seçim ayrıca kaydedilir: gün içinde uygulama yeniden açılsa ya da eser
 * bitse de değişmez. Yarım kalan boyamalar gün değişince silinmez (yalnız seçim değişir).
 */
export function pickDaily(day: string, pool: { id: string; kind: GameKind; difficulty?: Difficulty; custom?: boolean; unlockDate?: string }[], state: (id: string) => 'new' | 'progress' | 'done', avoid?: string): string | undefined {
  const n = dayNum(day);
  const kind: GameKind = n % 2 === 0 ? 'color' : 'monochrome';
  const base = pool.filter((t) => !t.custom && !t.unlockDate && t.difficulty && DAILY_LEVELS.includes(t.difficulty) && t.id !== avoid);
  const ofKind = base.filter((t) => t.kind === kind);
  const tiers = [ofKind.filter((t) => state(t.id) === 'new'), ofKind.filter((t) => state(t.id) !== 'done'), base.filter((t) => state(t.id) !== 'done'), base];
  const list = tiers.find((x) => x.length);
  if (!list) return undefined;
  // Kimlikten türetilen sabit karışık sıra üzerinde dönen sıra: aynı türdeki ardışık günler (iki günde
  // bir) havuz tükenene kadar hep farklı esere denk gelir
  const order = [...list].sort((a, b) => idHash(a.id) - idHash(b.id) || (a.id < b.id ? -1 : 1));
  return order[Math.floor(n / 2) % order.length].id;
}

function idHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}
