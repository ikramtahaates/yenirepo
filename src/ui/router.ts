/**
 * Küçük hash yönlendirici: her statik barındırmada çalışır. v0.8.0: ekran başına kaydırma konumu
 * saklanır; geri gelince ve alt sekmeye dönünce aynı yerden sürer, yeni ekran en üstten açılır.
 */
import { useEffect, useState } from 'react';

let depth = 0;
const scrolls = new Map<string, number>();
let current = location.hash;
let restoreNext = true; // tarayıcı geri/ileri ve sekme dönüşü: konumu geri yükle
/** v0.8.2 G4: geçiş yönü — ileri (yeni ekran), geri, sekme (yalnız saydamlık). Tarayıcı geri/ileri = geri. */
type NavDir = 'fwd' | 'back' | 'tab';
let dirNext: NavDir = 'back';

window.addEventListener('hashchange', () => { depth++; });
// Konum sürekli kaydedilir (hash değişince eski sayfanın konumu bilinir)
window.addEventListener('scroll', () => { scrolls.set(current, window.scrollY); }, { passive: true });

const parse = () => (location.hash.replace(/^#\/?/, '') || '').split('/').filter(Boolean).map(decodeURIComponent);

export function useRoute(): string[] {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const on = () => {
      const restore = restoreNext;
      restoreNext = true;
      document.documentElement.dataset.nav = dirNext;
      dirNext = 'back';
      current = location.hash;
      setR(parse());
      const y = restore ? scrolls.get(current) ?? 0 : 0;
      // İçerik çizildikten sonra (iki kare) konuma git
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}

/** Yeni ekrana git (en üstten açılır). `restore`: alt sekme gibi dönüşlerde eski konum korunur. */
export function go(path: string, opts: { restore?: boolean; dir?: NavDir } = {}) {
  const h = '#/' + path.replace(/^\//, '');
  if (h === location.hash) return;
  restoreNext = !!opts.restore;
  dirNext = opts.dir ?? (opts.restore ? 'tab' : 'fwd');
  location.hash = h;
}

/** Uygulama içinde geldiysek geri git; doğrudan bağlantıyla açıldıysa üst sayfaya. */
export function back(fallback = '') {
  if (depth > 0) { depth -= 2; history.back(); }
  else go(fallback);
}
