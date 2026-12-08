/** Uygulama geneli durum: ayarlar, ilerlemeler, favoriler, kişiselleştirme. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, type Progress, type Settings } from '../core/types';
import * as store from '../storage/db';
import { loadCustom } from '../content/registry';
import { PERSONAL, type PersonalConfig } from '../config/personal';

interface AppState {
  ready: boolean;
  settings: Settings;
  setSettings(s: Partial<Settings>): void;
  progress: Map<string, Progress>;
  refreshProgress(): Promise<void>;
  favorites: string[];
  toggleFavorite(id: string): void;
  personal: PersonalConfig;
  setPersonal(p: Partial<PersonalConfig>): void;
  customVersion: number;
  refreshCustom(): Promise<void>;
}

const Ctx = createContext<AppState>(null!);
export const useApp = () => useContext(Ctx);

export function applyTheme(theme: Settings['theme']) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1b1720' : '#f8f3ee');
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setS] = useState<Settings>(DEFAULT_SETTINGS);
  const [progress, setProgress] = useState<Map<string, Progress>>(new Map());
  const [favorites, setFavorites] = useState<string[]>([]);
  const [personal, setP] = useState<PersonalConfig>(PERSONAL);
  const [customVersion, setCustomVersion] = useState(0);

  const refreshProgress = useCallback(async () => {
    const all = await store.allProgress();
    setProgress(new Map(all.map((p) => [p.templateId, p])));
  }, []);
  const refreshCustom = useCallback(async () => {
    await loadCustom();
    setCustomVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [s, f, p] = await Promise.all([store.getSettings(), store.getFavorites(), store.kvGet<Partial<PersonalConfig>>('personal', {})]);
        setS(s);
        applyTheme(s.theme);
        setFavorites(f);
        setP({ ...PERSONAL, ...p });
        await loadCustom();
        await refreshProgress();
      } catch (e) {
        console.error('Depolama açılamadı', e);
      }
      setReady(true);
    })();
  }, [refreshProgress]);

  // v0.5.0: başka bir sekmede "Uygulamayı sıfırla" yapılırsa bu sekme kaydetmeden yeniden başlar
  useEffect(() => store.onExternalReset(() => { location.replace(location.pathname + location.search + '#/'); location.reload(); }), []);

  useEffect(() => {
    if (settings.theme !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [settings.theme]);

  const value = useMemo<AppState>(() => ({
    ready, settings, progress, favorites, personal, customVersion, refreshProgress, refreshCustom,
    setSettings(patch) {
      setS((cur) => {
        const next = { ...cur, ...patch };
        void store.saveSettings(next);
        if (patch.theme) applyTheme(next.theme);
        return next;
      });
    },
    toggleFavorite(id) {
      void store.toggleFavorite(id).then(setFavorites);
    },
    setPersonal(patch) {
      setP((cur) => {
        const next = { ...cur, ...patch };
        void store.kvSet('personal', next);
        return next;
      });
    },
  }), [ready, settings, progress, favorites, personal, customVersion, refreshProgress, refreshCustom]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
