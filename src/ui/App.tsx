import { lazy, Suspense } from 'react';
import { useRoute } from './router';
import { AppProvider, useApp } from './store';
import { Home } from './screens/Home';
import { World } from './screens/World';
import { Paint } from './screens/Paint';
import { Gallery } from './screens/Gallery';
import { Settings } from './screens/Settings';
import { Surprises } from './screens/Surprises';
import { UpdateBanner } from './components/UpdateBanner';
import { Journey } from './screens/Journey';
import { Calendar } from './screens/Calendar';
import { Mini } from './screens/Mini';
import { PersonalCollectionView } from './screens/PersonalCollection';
import { Prepare } from './screens/Prepare';
import { Cheers } from './components/Cheers';

// Atölye görüntü işleme kodunu içerir: yalnızca açıldığında yüklenir.
const Workshop = lazy(() => import('./screens/Workshop').then((m) => ({ default: m.Workshop })));

function Router() {
  const { ready } = useApp();
  const [a, b] = useRoute();
  if (!ready) return <div className="page" />;
  switch (a) {
    case 'dunya': return <World kind={b === 'monochrome' ? 'monochrome' : 'color'} />;
    case 'boya': return <Paint id={b} />;
    case 'galeri': return <Gallery initial={b} />;
    case 'ayarlar': return <Settings />;
    case 'surprizler': return <Surprises />;
    case 'mektup': return <Surprises openLetterId={b} />;
    case 'koleksiyon': return <PersonalCollectionView id={b} />;
    case 'hazirla': return <Prepare />;
    case 'mini': return <Mini />;
    case 'yolculuk': return <Journey />;
    case 'takvim': return <Calendar />;
    case 'atolye': return <Suspense fallback={<div className="page muted">Atölye hazırlanıyor…</div>}><Workshop /></Suspense>;
    default: return <Home />;
  }
}

export function App() {
  return (
    <AppProvider>
      <Router />
      <UpdateBanner />
      <Cheers />
    </AppProvider>
  );
}
