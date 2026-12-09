/**
 * Cihaz üzerinde kalıcı kayıt (IndexedDB).
 *
 * Mağazalar:
 *  - progress : şablon başına ilerleme (anahtar: templateId)
 *  - kv       : ayarlar, favoriler, açılan sürprizler, istatistikler
 *  - custom   : cihazda üretilen / içe aktarılan şablonlar (kişisel fotoğraflar dahil)
 *  v0.5.0: kv içindeki ayrılmış "__resetGen" anahtarı sıfırlama kuşağını tutar; kullanıcı verisi
 *  değildir, yedeğe girmez. (Ayrı mağaza açılmadı: şema yükseltmesi, güncelleme sırasında açık kalan
 *  eski bir pencere yüzünden yeni sürümün açılışını bekletebilirdi.)
 *
 * Veri kaybına karşı: navigator.storage.persist() istenir, ayarlardan JSON yedek
 * alınabilir ve geri yüklenebilir. Şema sürümlemesi (DB_VERSION) ile uygulama
 * güncellemelerinde kayıtlar korunur: yalnızca eksik mağazalar eklenir, hiçbir
 * yükseltme adımı veri silmez.
 */
import { openDB, type IDBPDatabase } from 'idb';
import { DEFAULT_SETTINGS, type Progress, type Settings, type Template } from '../core/types';
import { emptyLog, mergeById, mergeLog, type Letter, type PersonalCollection, type SpecialDay, type SurpriseLog } from '../core/personal';
import { applySave, awardBadges, awardMedals, dayKey, emptyJourney, hitGoals, mergeJourney, migrate, summarize, type Goals, type InfoOf, type Journey, type JourneyEvents, type MonthCal, type TplInfo } from '../core/journey';

const DB_NAME = 'renkli-anlar';
const DB_VERSION = 1;
/** Sıfırlama kuşağı (kv içinde ayrılmış anahtar). */
export const GEN_KEY = '__resetGen';

type Store = 'progress' | 'kv' | 'custom';

let dbp: Promise<IDBPDatabase> | null = null;
export function db() {
  dbp ??= openDB(DB_NAME, DB_VERSION, {
    upgrade(d) {
      if (!d.objectStoreNames.contains('progress')) d.createObjectStore('progress', { keyPath: 'templateId' });
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('custom')) d.createObjectStore('custom', { keyPath: 'id' });
    },
    // Başka bir bağlantı şemayı yükseltmek / veritabanını silmek isterse bu bağlantı kapanır;
    // sonraki erişim yeniden açar (yükseltme beklemede kalmaz)
    blocking() { const p = dbp; dbp = null; void p?.then((d) => d.close()); },
  }).then(async (d) => {
    // Bu sekmenin açıldığı andaki sıfırlama kuşağı: bundan farklı bir kuşakta yazılmaz.
    // Yalnız sayfanın ilk açılışında okunur; bağlantı sonradan yeniden açılsa da değişmez.
    if (myGen === null) myGen = ((await d.get('kv', GEN_KEY)) as number | undefined) ?? 0;
    return d;
  });
  return dbp;
}

/** Testler için: bağlantıyı sıfırla (yeni sekme / yeniden yükleme benzetimi). */
export function _resetDb() {
  dbp = null;
  writesBlocked = false;
  myGen = null;
}

/**
 * v0.5.0 — gecikmiş kayıtlara karşı iki kat koruma:
 *  1) writesBlocked: tam sıfırlamayı yapan (veya haberini alan) sekme sayfa yenilenene kadar yazmaz.
 *  2) Sıfırlama kuşağı: her yazma, verisiyle AYNI IndexedDB işleminde kv.__resetGen'i okur; sekmenin
 *     açıldığı kuşaktan farklıysa işlem iptal edilir. IndexedDB çakışan işlemleri sırayla yürüttüğü
 *     için sıfırlamadan sonra sıraya giren hiçbir kayıt (diğer sekmeler, haber gecikse ya da hiç
 *     gelmese bile) yazılamaz; sıfırlamadan önce sıraya girenler ise sıfırlamayla silinir.
 */
let writesBlocked = false;
let myGen: number | null = null;
let onStale: (() => void) | null = null;
export const writesAreBlocked = () => writesBlocked;

function markStale() {
  if (writesBlocked) return;
  writesBlocked = true;
  onStale?.();
}

/** Kuşak denetimli yazma. Yazıldıysa true; sıfırlama nedeniyle reddedildiyse false. */
/** Yazma işlemi aç; bağlantı kopmuşsa (iOS Safari'de arka planda olabiliyor) bir kez yeniden bağlan. */
async function rwTx(stores: Store[]) {
  const names = [...new Set<Store>([...stores, 'kv'])];
  try {
    return (await db()).transaction(names, 'readwrite');
  } catch {
    dbp = null;
    return (await db()).transaction(names, 'readwrite');
  }
}

async function write(stores: Store[], fn: (tx: Awaited<ReturnType<typeof rwTx>>) => Promise<unknown>): Promise<boolean> {
  if (writesBlocked) return false;
  const tx = await rwTx(stores);
  const gen = ((await tx.objectStore('kv').get(GEN_KEY)) as number | undefined) ?? 0;
  if (gen !== myGen) {
    tx.abort();
    await tx.done.catch(() => {});
    markStale();
    return false;
  }
  await fn(tx);
  await tx.done;
  return true;
}

// ---- İlerleme -------------------------------------------------------------
export async function getProgress(id: string): Promise<Progress | undefined> {
  return (await db()).get('progress', id);
}
export async function allProgress(): Promise<Progress[]> {
  return (await db()).getAll('progress');
}
// ---- v0.6.0 Yolculuğum: ilerleme defteri ---------------------------------------
let infoOf: InfoOf = () => undefined;
let catalogOf: () => { id: string; info: TplInfo }[] = () => [];
/** Uygulama açılışında: defterin kategori/zorluk/kişisel bilgisini okuyabilmesi için (döngüsel bağımlılık yok). */
export function setTemplateInfo(fn: InfoOf, catalog: () => { id: string; info: TplInfo }[]) { infoOf = fn; catalogOf = catalog; }

/** v0.6.1 Anı Takvimi: kayıtlı atamalardan ayların gün gün eserleri (madalyalar için; uygulama verir). */
let calendarOf: (stored: Record<string, string>, today: string) => MonthCal[] = () => [];
export function setCalendar(fn: typeof calendarOf) { calendarOf = fn; }
/** kv.calendar: güne atanmış eserler (bir kez atanır, değişmez). v0.6.0'ın kv.daily kaydı da sayılır. */
interface CalendarKv { assign: Record<string, string> }
async function readCalendar(K: KvStore): Promise<CalendarKv> {
  const cal = (await K.get('calendar')) as CalendarKv | undefined;
  if (cal) return cal;
  const legacy = (await K.get('daily')) as { day: string; id: string } | undefined;
  return { assign: legacy ? { [legacy.day]: legacy.id } : {} };
}

const journeyListeners = new Set<(e: JourneyEvents) => void>();
/** Yeni rozet / ulaşılan haftalık hedef — yalnız artışı kaydeden sekmede bir kez bildirilir. */
export function onJourney(cb: (e: JourneyEvents) => void) { journeyListeners.add(cb); return () => { journeyListeners.delete(cb); }; }

/** Bu sekmenin eser başına son gördüğü süre ve hücre sayısı (sekmeler birbirinin süresini saymaz). */
const seenSec = new Map<string, number>();
const seenPainted = new Map<string, number>();

type KvStore = { get(k: string): Promise<unknown>; put(v: unknown, k: string): Promise<unknown> };
type PStore = { getAll(): Promise<unknown[]> };

/** Defteri oku; hiç yoksa eski kayıtlardan aktar (rozetler sessizce verilir, kutlanmaz). */
async function loadJourney(K: KvStore, P: PStore, now: number): Promise<{ j: Journey; fresh: boolean }> {
  const cur = (await K.get('journey')) as Journey | undefined;
  if (cur) return { j: cur, fresh: false };
  const j = emptyJourney();
  migrate(j, (await P.getAll()) as Progress[], infoOf, now);
  awardBadges(j, { ...summarize(j, dayKey(new Date(now)), catalogOf()), infoOf }, now);
  return { j, fresh: true };
}

function evaluate(j: Journey, now: number, assign: Record<string, string> = {}): JourneyEvents {
  const today = dayKey(new Date(now));
  const goals = hitGoals(j, summarize(j, today, catalogOf()).week);
  const badges = awardBadges(j, { ...summarize(j, today, catalogOf()), infoOf }, now);
  const medals = awardMedals(j, calendarOf(assign, today), now);
  return { badges, goals, medals };
}

export async function saveProgress(p: Progress) {
  const id = p.templateId;
  let sec = 0, painted = 0, ev: JourneyEvents | null = null;
  const ok = await write(['progress', 'kv'], async (tx) => {
    const P = tx.objectStore('progress'), K = tx.objectStore('kv');
    const now = Date.now();
    const { j } = await loadJourney(K as unknown as KvStore, P as unknown as PStore, now);
    const prev = (await P.get(id)) as Progress | undefined;
    const baseSec = seenSec.get(id) ?? Math.min(prev?.seconds ?? 0, p.seconds);
    const basePainted = seenPainted.get(id) ?? Math.min(prev?.paintedCount ?? 0, p.paintedCount);
    sec = p.seconds; painted = p.paintedCount;
    const cal = await readCalendar(K as unknown as KvStore);
    const day = dayKey(new Date(now));
    applySave(j, p, { now, day, secDelta: p.seconds - baseSec, paintedUp: p.paintedCount > basePainted, dailyId: cal.assign[day], info: infoOf(id) });
    ev = evaluate(j, now, cal.assign);
    await P.put(p);
    await K.put(j, 'journey');
  });
  if (!ok) return;
  seenSec.set(id, sec);
  seenPainted.set(id, painted);
  const e = ev as JourneyEvents | null;
  if (e && (e.badges.length || e.goals.length || e.medals?.length)) for (const cb of journeyListeners) cb(e);
}
/** Eseri sıfırla / yeniden boya: ilerleme silinir. Defterdeki en yüksek hücre ve tamamlanma KALIR
 *  (yeniden boyanan hücreler ve yeniden bitirme ikinci kez sayılmaz); yalnız süre gözlemi sıfırlanır. */
export async function deleteProgress(id: string) {
  const ok = await write(['progress'], (tx) => tx.objectStore('progress').delete(id));
  if (ok) { seenSec.delete(id); seenPainted.delete(id); }
}

/** Defter (yoksa eski kayıtlardan aktarılarak oluşturulur ve kaydedilir). */
export async function getJourney(): Promise<Journey> {
  const d = await db();
  const cur = (await d.get('kv', 'journey')) as Journey | undefined;
  if (cur) return cur;
  let out: Journey | undefined;
  await write(['progress', 'kv'], async (tx) => {
    const r = await loadJourney(tx.objectStore('kv') as unknown as KvStore, tx.objectStore('progress') as unknown as PStore, Date.now());
    out = r.j;
    if (r.fresh) await tx.objectStore('kv').put(r.j, 'journey');
  });
  if (out) return out;
  // yazma kapalı (sıfırlama): kaydetmeden hesapla
  const j = emptyJourney();
  migrate(j, await d.getAll('progress'), infoOf, Date.now());
  return j;
}

/** Haftalık hedefleri ayarla (isteğe bağlı; kapatılabilir). */
export async function setGoals(goals: Goals) {
  await write(['progress', 'kv'], async (tx) => {
    const { j } = await loadJourney(tx.objectStore('kv') as unknown as KvStore, tx.objectStore('progress') as unknown as PStore, Date.now());
    j.goals = { ...goals };
    await tx.objectStore('kv').put(j, 'journey');
  });
}

/**
 * Anı Takvimi atamaları: verilen günlerden henüz atanmamış olanlara eser atar ve kaydeder; kayıtlı
 * (v0.6.0'ın günün boyaması dahil) atamalar asla değişmez. Bugünün eseri = assign[bugün].
 */
export async function calendarAssign(days: string[], compute: (day: string) => string | undefined): Promise<Record<string, string>> {
  let out: Record<string, string> | undefined;
  const ok = await write(['kv'], async (tx) => {
    const K = tx.objectStore('kv') as unknown as KvStore;
    const cal = await readCalendar(K);
    let changed = !(await K.get('calendar'));
    for (const d of days) if (!cal.assign[d]) { const id = compute(d); if (id) { cal.assign[d] = id; changed = true; } }
    if (changed) await K.put(cal, 'calendar');
    out = cal.assign;
  });
  if (ok && out) return out;
  // yazma kapalı (sıfırlama sürüyor): kaydetmeden hesapla
  const cal = await readCalendar((await db()).transaction('kv').objectStore('kv') as unknown as KvStore);
  const assign = { ...cal.assign };
  for (const d of days) if (!assign[d]) { const id = compute(d); if (id) assign[d] = id; }
  return assign;
}

// ---- Anahtar-değer --------------------------------------------------------
export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const v = await (await db()).get('kv', key);
  return v === undefined ? fallback : (v as T);
}
export async function kvSet<T>(key: string, value: T) {
  await write(['kv'], (tx) => tx.objectStore('kv').put(value, key));
}

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await kvGet<Partial<Settings>>('settings', {})) };
}
export async function saveSettings(s: Settings) {
  await kvSet('settings', s);
}

export async function getFavorites(): Promise<string[]> {
  return kvGet<string[]>('favorites', []);
}
export async function toggleFavorite(id: string): Promise<string[]> {
  const f = await getFavorites();
  const next = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
  await kvSet('favorites', next);
  return next;
}

// ---- Özel şablonlar -------------------------------------------------------
export async function customTemplates(): Promise<Template[]> {
  return (await db()).getAll('custom');
}
export async function saveCustomTemplate(t: Template) {
  await write(['custom'], (tx) => tx.objectStore('custom').put({ ...t, custom: true }));
}
export async function deleteCustomTemplate(id: string) {
  await write(['custom', 'progress'], (tx) => Promise.all([tx.objectStore('custom').delete(id), tx.objectStore('progress').delete(id)]));
  seenSec.delete(id); seenPainted.delete(id);
}

// ---- v0.7.0 Bize Özel: kişisel koleksiyonlar, gizli mektuplar, özel günler ----------------------
// Yalnız bu cihazda (kv); kuşak denetimli yazma. Koleksiyon/mektup/özel gün silmek eserlere ve
// boyama kayıtlarına dokunmaz.
export interface PersonalData { collections: PersonalCollection[]; letters: Letter[]; days: SpecialDay[]; log: SurpriseLog }
export async function getPersonalData(): Promise<PersonalData> {
  const d = await db();
  return {
    collections: ((await d.get('kv', 'pcollections')) as PersonalCollection[] | undefined) ?? [],
    letters: ((await d.get('kv', 'letters')) as Letter[] | undefined) ?? [],
    days: ((await d.get('kv', 'specialDays')) as SpecialDay[] | undefined) ?? [],
    log: { ...emptyLog(), ...(((await d.get('kv', 'surpriseLog')) as SurpriseLog | undefined) ?? {}) },
  };
}
async function kvUpdate<T>(key: string, fallback: T, fn: (cur: T) => T): Promise<boolean> {
  return write(['kv'], async (tx) => {
    const K = tx.objectStore('kv');
    await K.put(fn(((await K.get(key)) as T | undefined) ?? fallback), key);
  });
}
const upsert = <T extends { id: string }>(list: T[], x: T) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]);
export const savePersonalCollection = (c: PersonalCollection) => kvUpdate<PersonalCollection[]>('pcollections', [], (a) => upsert(a, c));
export const deletePersonalCollection = (id: string) => kvUpdate<PersonalCollection[]>('pcollections', [], (a) => a.filter((x) => x.id !== id));
export const saveLetter = (l: Letter) => kvUpdate<Letter[]>('letters', [], (a) => upsert(a, l));
export const deleteLetter = (id: string) => kvUpdate<Letter[]>('letters', [], (a) => a.filter((x) => x.id !== id));
export const saveSpecialDay = (x: SpecialDay) => kvUpdate<SpecialDay[]>('specialDays', [], (a) => upsert(a, x));
export const deleteSpecialDay = (id: string) => kvUpdate<SpecialDay[]>('specialDays', [], (a) => a.filter((y) => y.id !== id));

/** Sürprizi açıldı olarak işaretle. İlk kez açıldıysa true (kutlama yalnız bir kez; çoklu sekmede de). */
export async function markOpened(kind: keyof SurpriseLog, key: string): Promise<boolean> {
  let fresh = false;
  await write(['kv'], async (tx) => {
    const K = tx.objectStore('kv');
    const log = { ...emptyLog(), ...(((await K.get('surpriseLog')) as SurpriseLog | undefined) ?? {}) };
    if (log[kind][key]) return;
    log[kind] = { ...log[kind], [key]: Date.now() };
    fresh = true;
    await K.put(log, 'surpriseLog');
  });
  return fresh;
}

export interface GiftContent {
  templates: Template[];
  collections?: PersonalCollection[];
  letters?: Letter[];
  specialDays?: SpecialDay[];
  personal?: Record<string, unknown>;
}
export interface GiftResult { templates: number; templatesKept: number; collections: number; letters: number; days: number; personal: boolean }
/**
 * Hediye paketini içe aktar (tek işlem; sıfırlama kuşağı denetimli).
 *  - Aynı kimlikli eser zaten varsa DOKUNULMAZ (hücreler değişip ilerleme bozulmasın) → mükerrer yok.
 *  - Koleksiyon/mektup/özel gün kimliğe göre güncellenir (aynı paket tekrar içe aktarılınca çoğalmaz);
 *    alıcıda "mühürlü" olarak işaretlenir (düzenleme ekranında kilitli içerik görünmez).
 *  - Boyama ilerlemeleri, açılmış mektuplar ve diğer kişisel kayıtlar silinmez.
 *  - Kişiselleştirme yalnız alıcı açıkça seçerse uygulanır.
 */
export async function importGift(g: GiftContent, opts: { applyPersonal: boolean }): Promise<GiftResult> {
  const r: GiftResult = { templates: 0, templatesKept: 0, collections: 0, letters: 0, days: 0, personal: false };
  const seal = <T extends object>(xs: T[] = []) => xs.map((x) => ({ ...x, sealed: true }));
  const ok = await write(['custom', 'kv'], async (tx) => {
    const C = tx.objectStore('custom'), K = tx.objectStore('kv');
    for (const t of g.templates) {
      if (await C.get(t.id)) { r.templatesKept++; continue; }
      await C.put({ ...t, custom: true });
      r.templates++;
    }
    const put = async <T extends { id: string }>(key: string, add: T[] | undefined, count: (n: number) => void) => {
      if (!add?.length) return;
      const cur = ((await K.get(key)) as T[] | undefined) ?? [];
      const merged = mergeById(cur, seal(add) as T[], 'incoming');
      count(add.length);
      await K.put(merged, key);
    };
    await put('pcollections', g.collections, (n) => (r.collections = n));
    await put('letters', g.letters, (n) => (r.letters = n));
    await put('specialDays', g.specialDays, (n) => (r.days = n));
    if (opts.applyPersonal && g.personal) {
      const cur = ((await K.get('personal')) as Record<string, unknown> | undefined) ?? {};
      await K.put({ ...cur, ...g.personal }, 'personal');
      r.personal = true;
    }
  });
  if (!ok) throw new Error('Uygulama başka bir pencerede sıfırlandı; sayfa yenilendikten sonra tekrar dene.');
  return r;
}

// ---- Sıfırlama (v0.5.0) ---------------------------------------------------
export interface DataSummary {
  /** İlerleme kaydı olan eser sayısı (renkli, siyah-beyaz, bölümlü). */
  progress: number;
  completed: number;
  /** Atölye'de üretilen / içe aktarılan (Bize Özel) eserler. */
  custom: number;
  favorites: number;
}

/** Tam sıfırlamada silinecek verilerin özeti (onay penceresinde gösterilir). */
export async function dataSummary(): Promise<DataSummary> {
  const d = await db();
  const progress = (await d.getAll('progress')) as Progress[];
  return {
    progress: progress.length,
    completed: progress.filter((p) => p.completedAt).length,
    custom: await d.count('custom'),
    favorites: ((await d.get('kv', 'favorites')) as string[] | undefined)?.length ?? 0,
  };
}

const CHANNEL = 'renkli-anlar';

/**
 * Uygulamayı sıfırla: tüm ilerleme, ayar, favori, kişiselleştirme ve Bize Özel eserler tek bir
 * IndexedDB işleminde silinir (ya hepsi ya hiçbiri). Uygulama dosyaları, yerleşik eserler ve
 * çevrimdışı önbellek (Cache Storage) bu veritabanında değildir; dokunulmaz.
 * Sonrasında bu sekmede yazma kapanır; açık diğer sekmeler haber alıp yeniden yüklenir.
 */
export async function resetAllData(): Promise<void> {
  writesBlocked = true;
  const tx = await rwTx(['progress', 'kv', 'custom']);
  const kv = tx.objectStore('kv');
  const gen = ((await kv.get(GEN_KEY)) as number | undefined) ?? 0;
  // Temizlik ve kuşak artışı tek işlemde: ya hepsi ya hiçbiri
  await Promise.all([tx.objectStore('progress').clear(), kv.clear(), tx.objectStore('custom').clear(), kv.put(gen + 1, GEN_KEY), tx.done]);
  try { const ch = new BroadcastChannel(CHANNEL); ch.postMessage({ type: 'reset' }); ch.close(); } catch { /* eski tarayıcı */ }
}

/** Başka bir sekmede sıfırlama yapılırsa: bu sekmede yazmayı kapat ve haber ver. */
/** Başka bir sekmede sıfırlama yapılırsa (haberle ya da ilk yazma denemesinde kuşak farkıyla
 *  anlaşılır): bu sekmede yazma kapanır ve cb çağrılır (uygulama kaydetmeden yeniden yüklenir). */
export function onExternalReset(cb: () => void): () => void {
  onStale = cb;
  if (typeof BroadcastChannel === 'undefined') return () => { onStale = null; };
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e) => { if (e.data?.type === 'reset') markStale(); };
  return () => { ch.close(); onStale = null; };
}

// ---- Kalıcılık ve yedek ---------------------------------------------------
export async function requestPersistence(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

export interface Backup {
  app: 'renkli-anlar';
  version: 1;
  createdAt: string;
  progress: Progress[];
  kv: Record<string, unknown>;
  custom: Template[];
}

export async function exportBackup(includeCustom = true): Promise<Backup> {
  const d = await db();
  const keys = await d.getAllKeys('kv');
  const kv: Record<string, unknown> = {};
  for (const k of keys) if (k !== GEN_KEY) kv[String(k)] = await d.get('kv', k);
  return {
    app: 'renkli-anlar',
    version: 1,
    createdAt: new Date().toISOString(),
    progress: await d.getAll('progress'),
    kv,
    custom: includeCustom ? await d.getAll('custom') : [],
  };
}

/** Yedeği birleştirerek geri yükler: daha yeni ilerleme kazanır, hiçbir şey silinmez. */
export async function importBackup(b: Backup): Promise<{ progress: number; custom: number }> {
  if (b?.app !== 'renkli-anlar') throw new Error('Bu dosya bir Renkli Anlar yedeği değil.');
  let np = 0, nc = 0;
  // Tek işlem: ya tamamı geri yüklenir ya hiçbiri; başka sekmede sıfırlama olduysa reddedilir
  const ok = await write(['progress', 'kv', 'custom'], async (tx) => {
    const P = tx.objectStore('progress'), K = tx.objectStore('kv'), C = tx.objectStore('custom');
    for (const p of b.progress ?? []) {
      const cur = (await P.get(p.templateId)) as Progress | undefined;
      const better = !cur || (p.completedAt && !cur.completedAt) || (!cur.completedAt && p.paintedCount > cur.paintedCount);
      if (better) { await P.put(p); np++; }
    }
    for (const [k, v] of Object.entries(b.kv ?? {})) {
      if (k === GEN_KEY) continue; // kuşak yedekten gelmez
      if (k === 'journey') { await K.put(mergeJourney((await K.get(k)) as Journey | undefined, v as Journey), k); continue; }
      if (k === 'pcollections' || k === 'letters' || k === 'specialDays') { await K.put(mergeById(((await K.get(k)) as { id: string }[] | undefined) ?? [], v as { id: string }[]), k); continue; }
      if (k === 'surpriseLog') { await K.put(mergeLog((await K.get(k)) as SurpriseLog | undefined, v as SurpriseLog), k); continue; }
      if (k === 'favorites' || k === 'surprises') {
        const cur = ((await K.get(k)) as string[] | undefined) ?? [];
        await K.put([...new Set([...cur, ...((v as string[]) ?? [])])], k);
      } else if ((await K.get(k)) === undefined) await K.put(v, k);
    }
    for (const t of b.custom ?? []) { await C.put(t); nc++; }
  });
  if (!ok) throw new Error('Uygulama başka bir pencerede sıfırlandı; sayfa yenilendikten sonra tekrar dene.');
  return { progress: np, custom: nc };
}
