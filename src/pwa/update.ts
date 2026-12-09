/**
 * Uygulama güncellemesi (service worker "prompt" modu): güncelleme yalnız kullanıcı onayıyla etkinleşir,
 * böylece boyama ortasında sayfa kendiliğinden yenilenmez. Kayıtlar IndexedDB'de olduğundan etkilenmez.
 *
 * v0.6.2: otomatik denetim uygulama öne gelince / odaklanınca / internet dönünce de yapılır (en sık
 * 30 sn); Ayarlar'daki "Güncellemeleri denetle" düğmesi beklemeden denetler.
 */
import { registerSW } from 'virtual:pwa-register';

let reg: ServiceWorkerRegistration | undefined;
let updateFn: ((reload?: boolean) => Promise<void>) | null = null;
let last = 0;
const needListeners = new Set<() => void>();
const offlineListeners = new Set<() => void>();

const notifyNeed = () => needListeners.forEach((f) => f());

/** Bildirim bileşeni dinler: yeni sürüm hazır / çevrimdışı kullanıma hazır. */
export function onUpdateReady(cb: () => void) { needListeners.add(cb); return () => { needListeners.delete(cb); }; }
export function onOfflineReady(cb: () => void) { offlineListeners.add(cb); return () => { offlineListeners.delete(cb); }; }

let started = false;
export function startUpdates() {
  if (started || import.meta.env.DEV) return;
  started = true;
  updateFn = registerSW({
    onNeedRefresh: notifyNeed,
    onOfflineReady: () => offlineListeners.forEach((f) => f()),
    onRegisteredSW: (_url, r) => {
      if (!r) return;
      reg = r;
      last = Date.now();
      // iPhone'da ana ekran uygulaması arka plandan dönünce sayfa yeniden yüklenmez ve zamanlayıcılar
      // arka planda durur: yalnız açılışta + saatte bir denetlemek güncellemeyi kaçırıyordu.
      const auto = () => {
        if (r.waiting) { notifyNeed(); return; } // "Sonra" denmiş bekleyen sürüm: yeniden göster
        if (Date.now() - last < 30_000 || !navigator.onLine) return;
        last = Date.now();
        void r.update().catch(() => {});
      };
      setInterval(auto, 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') auto(); });
      window.addEventListener('focus', auto);
      window.addEventListener('online', auto);
    },
  });
}

/** Bekleyen yeni sürümü etkinleştir ve sayfayı yenile. */
export function applyUpdate() { void updateFn?.(true); }

export type CheckResult = 'ready' | 'current' | 'offline' | 'unsupported' | 'error';

/** Elle denetim (Ayarlar): sınırlama yok; yeni sürüm bulunursa indirilmesini bekler. */
export async function checkForUpdates(): Promise<CheckResult> {
  if (!reg) return 'unsupported';
  if (reg.waiting) { notifyNeed(); return 'ready'; }
  if (!navigator.onLine) return 'offline';
  try {
    last = Date.now();
    await reg.update();
  } catch {
    return navigator.onLine ? 'error' : 'offline';
  }
  const sw = reg.installing;
  if (sw) {
    await new Promise<void>((ok) => {
      const t = setTimeout(ok, 30_000);
      sw.addEventListener('statechange', () => { if (sw.state === 'installed' || sw.state === 'redundant') { clearTimeout(t); ok(); } });
    });
  }
  if (reg.waiting) { notifyNeed(); return 'ready'; }
  return 'current';
}
