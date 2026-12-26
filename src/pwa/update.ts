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

export type CheckResult = 'ready' | 'current' | 'slow' | 'stuck' | 'offline' | 'unsupported' | 'error';

/** Söz verilen sürede bitmezse 'zaman' (iOS'ta registration.update() bazen hiç sonuçlanmıyor). */
const within = <T,>(p: Promise<T>, ms: number): Promise<T | 'zaman'> =>
  Promise.race([p, new Promise<'zaman'>((ok) => setTimeout(() => ok('zaman'), ms))]);

/** Sunucudaki sürüm; service worker'dan bağımsız ikinci kaynak. Okunamazsa null. */
async function serverVersion(): Promise<string | null> {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(`./surum.json?t=${Date.now()}`, { cache: 'no-store', signal: c.signal });
    return r.ok ? String((await r.json()).surum) : null;
  } catch { return null; } finally { clearTimeout(t); }
}

/**
 * Elle denetim (Ayarlar). v0.9.1: her adımın süre sınırı var, düğme "Denetleniyor…"da kalamaz; "güncel"
 * yalnız sunucudaki sürüm gerçekten aynıysa denir. 'stuck': yeni sürüm var ama tarayıcı indirmiyor.
 */
export async function checkForUpdates(): Promise<CheckResult> {
  if (!('serviceWorker' in navigator)) return 'unsupported';
  if (!navigator.onLine) return reg?.waiting ? (notifyNeed(), 'ready') : 'offline';
  if (!reg) { const r = await within(navigator.serviceWorker.getRegistration(), 4000); if (r && r !== 'zaman') reg = r; }
  if (reg?.waiting) { notifyNeed(); return 'ready'; }
  last = Date.now();
  if (reg) await within(reg.update().catch(() => undefined), 12_000);
  for (const end = Date.now() + 40_000; reg?.installing && Date.now() < end;) await new Promise((ok) => setTimeout(ok, 300));
  if (reg?.waiting) { notifyNeed(); return 'ready'; }
  if (reg?.installing) return 'slow';
  const v = await serverVersion();
  if (reg?.waiting) { notifyNeed(); return 'ready'; }
  if (v === null) return navigator.onLine ? 'error' : 'offline';
  return v === __APP_VERSION__ ? 'current' : 'stuck';
}

/**
 * Takılan güncelleme için son çare: service worker kaydı kaldırılıp sayfa ağdan yüklenir. Boyamalar,
 * mektuplar ve ayarlar IndexedDB'dedir, dokunulmaz. Sunucuya ulaşılamıyorsa hiçbir şey kaldırılmaz.
 */
export async function forceUpdate(): Promise<boolean> {
  if ((await serverVersion()) === null) return false;
  const r = reg ?? (await within(navigator.serviceWorker.getRegistration(), 4000));
  if (r && r !== 'zaman') await within(r.unregister(), 4000);
  location.reload();
  return true;
}
