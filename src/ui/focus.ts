/** Odak gerektiren adımlar (Atölye düzenleme, tam ekran okuma) alt sekme çubuğunu gizleyebilir. */
import { useEffect, useSyncExternalStore } from 'react';

let focusCount = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export function useHideTabs(hide: boolean) {
  useEffect(() => {
    if (!hide) return;
    focusCount++; emit();
    return () => { focusCount--; emit(); };
  }, [hide]);
}

export const useFocusMode = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => focusCount > 0);
