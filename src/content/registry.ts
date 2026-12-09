/**
 * İçerik kayıt defteri:
 *  - eski yerleşik şablonlar (templates.json, hücreleriyle birlikte; v0.1–v0.3)
 *  - v0.4.0 koleksiyonu: catalog.json yalnız üst bilgi taşır (cells boş, lazy: true);
 *    hücreler koleksiyon/<id>.json dosyasından gerektiğinde yüklenir (çevrimdışı önbellekte)
 *  - cihazda eklenen özel şablonlar (IndexedDB)
 */
import builtIn from './generated/templates.json';
import catalog from './generated/catalog.json';
import type { Difficulty, GameKind, Template } from '../core/types';
import { customTemplates } from '../storage/db';
import { CALENDAR_TEMPLATES } from './calendar';
import mini from './generated/mini.json';

/** v0.7.0 Mini Boyama Dünyası: 100 küçük eser (ana koleksiyondan ve takvimden ayrı). */
export const MINI_TEMPLATES = mini.templates as unknown as Template[];
export const MINI_CATEGORIES = mini.categories as { id: string; name: string }[];

/**
 * v0.4.0 zorluk ölçeği (hücre sayısı + renk sayısı + hücre dağılımı) eski 11 yerleşik eseri yeniden
 * sınıflandırır. Yalnız üst bilgi değişir: kimlikler, hücreler ve kayıtlar aynı kalır.
 */
export const LEGACY_DIFFICULTY: Record<string, Difficulty> = {
  'c-gunbatiminda-iki-kisi': 'cok-kolay', 'c-uyuyan-kedi': 'cok-kolay',
  'c-balonlar': 'kolay', 'c-pencerede-kahve': 'kolay', 'c-deniz-feneri': 'kolay', 'c-gunbatimi-daglar': 'kolay', 'm-uyuyan-kedi': 'kolay',
  'm-ay-isigi': 'orta', 'm-baykus': 'orta', 'm-gul': 'orta', 'm-fincan-mum': 'orta',
};

const BUILT_IN = [
  ...(builtIn as Template[]).map((t) => (LEGACY_DIFFICULTY[t.id] ? { ...t, difficulty: LEGACY_DIFFICULTY[t.id] } : t)),
  ...(catalog as Template[]),
];
let custom: Template[] = [];

export async function loadCustom() {
  try { custom = await customTemplates(); } catch { custom = []; }
  return custom;
}

/** Yerleşik eserler (100 koleksiyon + 31 takvim + 100 mini = 231) ve cihazdaki kişisel eserler. */
export function allTemplates(): Template[] {
  return [...BUILT_IN, ...CALENDAR_TEMPLATES, ...MINI_TEMPLATES, ...custom];
}

/** 100 eserlik koleksiyon (takvim mini eserleri hariç). */
export function collectionTemplates(): Template[] {
  return BUILT_IN;
}

/** Renkli / Siyah Beyaz Dünya: takvim ve Mini Dünya eserleri dünyalarda görünmez (kendi ekranlarında). */
export function templatesOf(kind: GameKind): Template[] {
  return allTemplates().filter((t) => t.kind === kind && !t.calendarDay && !t.miniCategory);
}

/** Üst bilgi (koleksiyon şablonlarında hücreler henüz yüklenmemiş olabilir). */
export function templateById(id: string): Template | undefined {
  return allTemplates().find((t) => t.id === id);
}

// ---------------------------------------------------------------------------
// Gerektiğinde yükleme (bellek sınırlı: en son kullanılan 24 şablon tutulur)

const LOADED = new Map<string, Template>();
const LIMIT = 24;
const inflight = new Map<string, Promise<Template>>();

export function isLoaded(t: Template): boolean {
  return !t.lazy || LOADED.has(t.id);
}

/** Bellekteki tam şablon (hücreleriyle); koleksiyon eseri yüklenmemişse undefined. */
export function loadedTemplate(t: Template): Template | undefined {
  return t.lazy ? LOADED.get(t.id) : t;
}

/** Hücreleriyle tam şablon. Koleksiyon şablonu ise dosyadan yüklenir (önbellekten, çevrimdışı da). */
export async function ensureTemplate(t: Template): Promise<Template> {
  if (!t.lazy) return t;
  const hit = LOADED.get(t.id);
  if (hit) { LOADED.delete(t.id); LOADED.set(t.id, hit); return hit; }
  let p = inflight.get(t.id);
  if (!p) {
    p = (async () => {
      const r = await fetch(`koleksiyon/${encodeURIComponent(t.id)}.json`);
      if (!r.ok) throw new Error(`Boyama yüklenemedi (${r.status})`);
      const data = (await r.json()) as { cells: string };
      const full: Template = { ...t, cells: data.cells, lazy: false };
      LOADED.set(t.id, full);
      while (LOADED.size > LIMIT) LOADED.delete(LOADED.keys().next().value!);
      return full;
    })().finally(() => inflight.delete(t.id));
    inflight.set(t.id, p);
  }
  return p;
}

/** Günün boyaması: tarihe göre belirlenimci seçim (her gün aynı cihazda aynı sonuç). */
export function dailyTemplate(date = new Date()): Template | undefined {
  const pool = BUILT_IN.filter((t) => !t.unlockDate);
  if (!pool.length) return undefined;
  const key = date.getFullYear() * 400 + date.getMonth() * 31 + date.getDate();
  return pool[(key * 2654435761) % pool.length];
}

/** Kilitli mi (özel tarihe bağlı sürprizler). */
export function isLocked(t: Template, now = new Date()): boolean {
  if (!t.unlockDate) return false;
  return now < new Date(t.unlockDate + 'T00:00:00');
}
