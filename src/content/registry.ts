/**
 * İçerik kayıt defteri: yerleşik şablonlar (derleme zamanında üretilen JSON)
 * + cihazda eklenen özel şablonlar (IndexedDB).
 */
import builtIn from './generated/templates.json';
import type { GameKind, Template } from '../core/types';
import { customTemplates } from '../storage/db';

const BUILT_IN = builtIn as Template[];
let custom: Template[] = [];

export async function loadCustom() {
  try { custom = await customTemplates(); } catch { custom = []; }
  return custom;
}

export function allTemplates(): Template[] {
  return [...BUILT_IN, ...custom];
}

export function templatesOf(kind: GameKind): Template[] {
  return allTemplates().filter((t) => t.kind === kind);
}

export function templateById(id: string): Template | undefined {
  return allTemplates().find((t) => t.id === id);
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
