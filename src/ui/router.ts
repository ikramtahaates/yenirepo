/** Küçük hash yönlendirici: her statik barındırmada (GitHub Pages dahil) çalışır. */
import { useEffect, useState } from 'react';

let depth = 0;
window.addEventListener('hashchange', () => { depth++; });

const parse = () => (location.hash.replace(/^#\/?/, '') || '').split('/').filter(Boolean).map(decodeURIComponent);

export function useRoute(): string[] {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const on = () => { setR(parse()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}

export function go(path: string) {
  location.hash = '#/' + path.replace(/^\//, '');
}

/** Uygulama içinde geldiysek geri git; doğrudan bağlantıyla açıldıysa üst sayfaya. */
export function back(fallback = '') {
  if (depth > 0) { depth -= 2; history.back(); }
  else go(fallback);
}
