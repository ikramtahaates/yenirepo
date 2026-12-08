/** v0.4.0 koleksiyon yardımcıları: eser durumu ve rastgele gizemli eser seçimi. */
import type { Progress, Template } from '../core/types';
import { isLocked } from './registry';

export function statusOf(p: Progress | undefined): 'new' | 'progress' | 'done' {
  if (p?.completedAt) return 'done';
  if (p && p.paintedCount > 0) return 'progress';
  return 'new';
}

/** Rastgele gizem: önce hiç başlanmamış, yoksa yarım kalmış bir eser (kilitli olanlar hariç). */
export function pickMystery(list: Template[], progress: Map<string, Progress>, rnd = Math.random): Template | undefined {
  const open = list.filter((t) => !isLocked(t));
  const fresh = open.filter((t) => statusOf(progress.get(t.id)) === 'new');
  const pool = fresh.length ? fresh : open.filter((t) => statusOf(progress.get(t.id)) === 'progress');
  return pool.length ? pool[Math.floor(rnd() * pool.length)] : undefined;
}
