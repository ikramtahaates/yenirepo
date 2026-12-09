/** Uygulama geneli durum: ayarlar, ilerlemeler, favoriler, kişiselleştirme. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, type Progress, type Settings } from '../core/types';
import * as store from '../storage/db';
import { allTemplates, collectionTemplates, loadCustom } from '../content/registry';
import { CAL_START, daysIn, monthAssignments, monthOf, monthsBetween } from '../content/calendar';
import { categoryOf } from '../content/categories';
import type { JourneyEvents, TplInfo } from '../core/journey';
import { PERSONAL, type PersonalConfig } from '../config/personal';

/** Defterin şablon bilgisi (kategori, zorluk, kişisel mi, yerleşik koleksiyonda mı). */
function infoFor(id: string): TplInfo | undefined {
  const t = allTemplates().find((x) => x.id === id);
  return t ? { kind: t.kind, category: categoryOf(t), difficulty: t.difficulty, custom: !!t.custom, builtIn: !t.custom && !t.calendarDay && !t.miniCategory } : undefined;
}
store.setTemplateInfo(infoFor, () => allTemplates().map((t) => ({ id: t.id, info: infoFor(t.id)! })));
// v0.6.1 Anı Takvimi: madalyalar için ayların gün gün eserleri (kayıtlı atama > manifest > koleksiyon)
store.setCalendar((stored, today) => monthsBetween(CAL_START, monthOf(today)).map((m) => {
  const ids = monthAssignments(m, stored, collectionTemplates()).map((x) => x.id);
  return { month: m, ids, total: daysIn(m) };
}));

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
  /** v0.6.0: bekleyen kutlamalar (yeni rozet, haftalık hedef). */
  cheers: (JourneyEvents & { k: number })[];
  /** v0.7.0: Bize Özel koleksiyonlar, mektuplar, özel günler, açılma kaydı. */
  pdata: store.PersonalData;
  refreshPersonal(): Promise<void>;
  /** Gizemli kişisel koleksiyonlardaki eserler: tamamlanmadan hiçbir yerde önizleme yok. */
  mysteryIds: Set<string>;
  dismissCheer(k: number): void;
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
  const [cheers, setCheers] = useState<(JourneyEvents & { k: number })[]>([]);
  const [pdata, setPdata] = useState<store.PersonalData>({ collections: [], letters: [], days: [], log: { letters: {}, days: {}, collections: {} } });
  const refreshPersonal = useCallback(async () => { try { setPdata(await store.getPersonalData()); } catch { /* depolama yok */ } }, []);
  const mysteryIds = useMemo(() => new Set(pdata.collections.filter((c) => c.mystery).flatMap((c) => c.items)), [pdata]);
  // Rozet ve hedef ayrı ayrı, sırayla kutlanır
  useEffect(() => store.onJourney((e) => setCheers((c) => [
    ...c,
    ...(e.badges.length ? [{ badges: e.badges, goals: [], k: Date.now() + Math.random() }] : []),
    ...(e.goals.length ? [{ badges: [], goals: e.goals, k: Date.now() + Math.random() + 0.5 }] : []),
    ...(e.medals ?? []).map((m, i) => ({ badges: [], goals: [], medals: [m], k: Date.now() + Math.random() + 1 + i })),
  ])), []);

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
        await refreshPersonal();
      } catch (e) {
        console.error('Depolama açılamadı', e);
      }
      setReady(true);
    })();
  }, [refreshProgress, refreshPersonal]);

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
    ready, settings, progress, favorites, personal, customVersion, refreshProgress, refreshCustom, cheers, pdata, refreshPersonal, mysteryIds,
    dismissCheer(k) { setCheers((c) => c.filter((x) => x.k !== k)); },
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
  }), [ready, settings, progress, favorites, personal, customVersion, refreshProgress, refreshCustom, cheers, pdata, refreshPersonal, mysteryIds]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
