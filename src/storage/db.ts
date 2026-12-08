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
export async function saveProgress(p: Progress) {
  await write(['progress'], (tx) => tx.objectStore('progress').put(p));
}
export async function deleteProgress(id: string) {
  await write(['progress'], (tx) => tx.objectStore('progress').delete(id));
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
