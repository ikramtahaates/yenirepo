/**
 * Cihaz üzerinde kalıcı kayıt (IndexedDB).
 *
 * Mağazalar:
 *  - progress : şablon başına ilerleme (anahtar: templateId)
 *  - kv       : ayarlar, favoriler, açılan sürprizler, istatistikler
 *  - custom   : cihazda üretilen / içe aktarılan şablonlar (kişisel fotoğraflar dahil)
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

let dbp: Promise<IDBPDatabase> | null = null;
export function db() {
  dbp ??= openDB(DB_NAME, DB_VERSION, {
    upgrade(d) {
      if (!d.objectStoreNames.contains('progress')) d.createObjectStore('progress', { keyPath: 'templateId' });
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('custom')) d.createObjectStore('custom', { keyPath: 'id' });
    },
  });
  return dbp;
}

/** Testler için: bağlantıyı sıfırla. */
export function _resetDb() {
  dbp = null;
}

// ---- İlerleme -------------------------------------------------------------
export async function getProgress(id: string): Promise<Progress | undefined> {
  return (await db()).get('progress', id);
}
export async function allProgress(): Promise<Progress[]> {
  return (await db()).getAll('progress');
}
export async function saveProgress(p: Progress) {
  await (await db()).put('progress', p);
}
export async function deleteProgress(id: string) {
  await (await db()).delete('progress', id);
}

// ---- Anahtar-değer --------------------------------------------------------
export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const v = await (await db()).get('kv', key);
  return v === undefined ? fallback : (v as T);
}
export async function kvSet<T>(key: string, value: T) {
  await (await db()).put('kv', value, key);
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
  await (await db()).put('custom', { ...t, custom: true });
}
export async function deleteCustomTemplate(id: string) {
  const d = await db();
  await d.delete('custom', id);
  await d.delete('progress', id);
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
  for (const k of keys) kv[String(k)] = await d.get('kv', k);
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
  const d = await db();
  let np = 0, nc = 0;
  for (const p of b.progress ?? []) {
    const cur = (await d.get('progress', p.templateId)) as Progress | undefined;
    const better = !cur || (p.completedAt && !cur.completedAt) || (!cur.completedAt && p.paintedCount > cur.paintedCount);
    if (better) { await d.put('progress', p); np++; }
  }
  for (const [k, v] of Object.entries(b.kv ?? {})) {
    if (k === 'favorites' || k === 'surprises') {
      const cur = ((await d.get('kv', k)) as string[] | undefined) ?? [];
      await d.put('kv', [...new Set([...cur, ...((v as string[]) ?? [])])], k);
    } else if ((await d.get('kv', k)) === undefined) await d.put('kv', v, k);
  }
  for (const t of b.custom ?? []) { await d.put('custom', t); nc++; }
  return { progress: np, custom: nc };
}
