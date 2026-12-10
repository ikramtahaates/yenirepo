/**
 * v0.8.0 uygulama iskeleti: dört sekmeli alt gezinme (Ana Sayfa, Keşfet, Atölye, Albümüm), ekran
 * başına kod bölme (yalnız ana sayfa ilk pakette), boyama ve odak ekranlarında gizlenen sekme çubuğu.
 */
import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { useFocusMode } from './focus';
import { useRoute, go } from './router';
import { AppProvider, useApp } from './store';
import { Home } from './screens/Home';
import { UpdateBanner } from './components/UpdateBanner';
import { Cheers } from './components/Cheers';
import { Icon } from './components/Icon';
import { Loading } from './kit';

/**
 * Ekran parçaları: ilk ihtiyaçta yüklenir. Yüklenmiş parça askıya alınmadan (Suspense'in ~300 ms
 * gösterim kısıtlamasına takılmadan) hemen çizilir; yalnız ilk açılışta yükleniyor göstergesi çıkar.
 */
type Mod = Record<string, unknown>;
function part<M extends Mod>(f: () => Promise<M>) {
  let mod: M | undefined;
  let p: Promise<M> | undefined;
  const load = () => (p ??= f().then((m) => (mod = m)));
  return { load, get: () => mod };
}
function screen<M extends Mod, P extends object>(pt: { load(): Promise<M>; get(): M | undefined }, pick: (m: M) => ComponentType<P>) {
  const Lazy = lazy(() => pt.load().then((m) => ({ default: pick(m) })));
  return function Screen(props: P) {
    const m = pt.get();
    if (m) { const C = pick(m); return <C {...props} />; }
    return <Lazy {...props} />;
  };
}
const load = {
  library: part(() => import('./screens/Library')),
  paint: part(() => import('./screens/Paint')),
  album: part(() => import('./screens/Gallery')),
  settings: part(() => import('./screens/Settings')),
  ours: part(() => import('./screens/Surprises')),
  journey: part(() => import('./screens/Journey')),
  calendar: part(() => import('./screens/Calendar')),
  pcol: part(() => import('./screens/PersonalCollection')),
  prepare: part(() => import('./screens/Prepare')),
  workshop: part(() => import('./screens/Workshop')),
};
const Library = screen(load.library, (m) => m.Library);
const Paint = screen(load.paint, (m) => m.Paint);
const Gallery = screen(load.album, (m) => m.Gallery);
const Settings = screen(load.settings, (m) => m.Settings);
const Surprises = screen(load.ours, (m) => m.Surprises);
const Journey = screen(load.journey, (m) => m.Journey);
const Calendar = screen(load.calendar, (m) => m.Calendar);
const PersonalCollectionView = screen(load.pcol, (m) => m.PersonalCollectionView);
const Prepare = screen(load.prepare, (m) => m.Prepare);
const Workshop = screen(load.workshop, (m) => m.Workshop);

type Tab = 'home' | 'explore' | 'workshop' | 'album';
function tabOf(a: string): Tab {
  if (a === 'kesfet' || a === 'dunya' || a === 'mini') return 'explore';
  if (a === 'atolye') return 'workshop';
  if (a === 'galeri' || a === 'yolculuk') return 'album';
  return 'home';
}
const TABS: [Tab, string, string, string][] = [
  ['home', '', 'home', 'Ana Sayfa'],
  ['explore', 'kesfet', 'compass', 'Keşfet'],
  ['workshop', 'atolye', 'wand', 'Atölye'],
  ['album', 'galeri', 'album', 'Albümüm'],
];

function TabBar({ active }: { active: Tab }) {
  return (
    <nav className="tabbar" aria-label="Ana gezinme">
      {TABS.map(([k, path, icon, label]) => (
        <button key={k} className={active === k ? 'on' : ''} aria-current={active === k ? 'page' : undefined}
          onClick={() => {
            // Etkin sekmeye dokunmak sekmenin ilk ekranına döner
            const here = location.hash.replace(/^#\/?/, '');
            go(path, { restore: !(active === k && here !== path), dir: 'tab' });
          }}>
          <Icon name={icon} />{label}
        </button>
      ))}
    </nav>
  );
}

function Screen({ a, b }: { a: string; b?: string }) {
  switch (a) {
    case 'kesfet': return <Library scope="all" />;
    case 'dunya': return <Library scope={b === 'monochrome' ? 'monochrome' : 'color'} fixed />;
    case 'mini': return <Library scope="mini" fixed />;
    case 'boya': return <Paint id={b ?? ''} />;
    case 'galeri': return <Gallery initial={b} />;
    case 'ayarlar': return <Settings />;
    case 'surprizler': return <Surprises />;
    case 'mektup': return <Surprises openLetterId={b} />;
    case 'koleksiyon': return <PersonalCollectionView id={b ?? ''} />;
    case 'hazirla': return <Prepare />;
    case 'yolculuk': return <Journey />;
    case 'takvim': return <Calendar />;
    case 'atolye': return <Workshop />;
    default: return <Home />;
  }
}

function Shell() {
  const { ready } = useApp();
  const [a, b] = useRoute();
  const focus = useFocusMode();
  const painting = a === 'boya';
  const tabs = ready && !painting && !focus;
  useEffect(() => {
    document.documentElement.classList.toggle('has-tabs', tabs);
    document.documentElement.classList.toggle('paint-open', painting);
  }, [tabs, painting]);
  // İlk açılıştan sonra sık kullanılan ekranlar arka planda hazırlanır (çevrimdışı önbellekte de var)
  useEffect(() => {
    if (!ready) return;
    // Boyama ve kütüphane en sık açılan ekranlar: hemen hazırlanır; diğerleri boşta
    const t = setTimeout(() => { void load.paint.load(); void load.library.load(); }, 150);
    const idle = (window as Window & { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
    idle(() => { void load.album.load(); void load.calendar.load(); void load.ours.load(); void load.settings.load(); void load.journey.load(); });
    return () => clearTimeout(t);
  }, [ready]);
  if (!ready) return <div className="page" />;
  return (
    <>
      <Suspense fallback={<div className="page"><Loading /></div>}>
        <Screen key={painting ? 'boya' : `${a ?? ''}/${a === 'mektup' || a === 'galeri' ? '' : b ?? ''}`} a={a ?? ''} b={b} />
      </Suspense>
      {tabs && <TabBar active={tabOf(a ?? '')} />}
    </>
  );
}

export function App() {
  return (
    <AppProvider>
      <Shell />
      <UpdateBanner />
      <Cheers />
    </AppProvider>
  );
}
