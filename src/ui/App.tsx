/**
 * v0.8.0 uygulama iskeleti: dört sekmeli alt gezinme (Ana Sayfa, Keşfet, Atölye, Albümüm), ekran
 * başına kod bölme (yalnız ana sayfa ilk pakette), boyama ve odak ekranlarında gizlenen sekme çubuğu.
 */
import { lazy, Suspense, useEffect } from 'react';
import { useFocusMode } from './focus';
import { useRoute, go } from './router';
import { AppProvider, useApp } from './store';
import { Home } from './screens/Home';
import { UpdateBanner } from './components/UpdateBanner';
import { Cheers } from './components/Cheers';
import { Icon } from './components/Icon';
import { Loading } from './kit';

const load = {
  library: () => import('./screens/Library'),
  paint: () => import('./screens/Paint'),
  album: () => import('./screens/Gallery'),
  settings: () => import('./screens/Settings'),
  ours: () => import('./screens/Surprises'),
  journey: () => import('./screens/Journey'),
  calendar: () => import('./screens/Calendar'),
  pcol: () => import('./screens/PersonalCollection'),
  prepare: () => import('./screens/Prepare'),
  workshop: () => import('./screens/Workshop'),
};
const Library = lazy(() => load.library().then((m) => ({ default: m.Library })));
const Paint = lazy(() => load.paint().then((m) => ({ default: m.Paint })));
const Gallery = lazy(() => load.album().then((m) => ({ default: m.Gallery })));
const Settings = lazy(() => load.settings().then((m) => ({ default: m.Settings })));
const Surprises = lazy(() => load.ours().then((m) => ({ default: m.Surprises })));
const Journey = lazy(() => load.journey().then((m) => ({ default: m.Journey })));
const Calendar = lazy(() => load.calendar().then((m) => ({ default: m.Calendar })));
const PersonalCollectionView = lazy(() => load.pcol().then((m) => ({ default: m.PersonalCollectionView })));
const Prepare = lazy(() => load.prepare().then((m) => ({ default: m.Prepare })));
const Workshop = lazy(() => load.workshop().then((m) => ({ default: m.Workshop })));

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
            go(path, { restore: !(active === k && here !== path) });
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
    const idle = (window as Window & { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1200));
    idle(() => { void load.library(); void load.paint(); void load.album(); });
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
