/**
 * Yeni sürüm bildirimi. Service worker "prompt" modunda: güncelleme kullanıcı
 * onayıyla etkinleşir; böylece boyama ortasında sayfa kendiliğinden yenilenmez.
 * Kayıtlı ilerleme IndexedDB'de olduğundan güncelleme verileri etkilemez.
 */
import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

let updateFn: ((reload?: boolean) => Promise<void>) | null = null;

export function UpdateBanner() {
  const [need, setNeed] = useState(false);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    updateFn = registerSW({
      onNeedRefresh: () => setNeed(true),
      onOfflineReady: () => { setOffline(true); setTimeout(() => setOffline(false), 4000); },
      onRegisteredSW: (_url, reg) => {
        if (!reg) return;
        // v0.6.2: iPhone'da ana ekran uygulaması arka plandan dönünce sayfa yeniden yüklenmez ve
        // zamanlayıcılar arka planda durur; yalnız açılışta + saatte bir denetlemek güncellemeyi
        // kaçırıyordu. Artık öne gelince, odaklanınca ve internet dönünce de denetlenir (en sık 30 sn).
        let last = Date.now();
        const check = () => {
          if (reg.waiting) { setNeed(true); return; } // "Sonra" denmiş bekleyen sürüm: yeniden göster
          if (Date.now() - last < 30_000 || !navigator.onLine) return;
          last = Date.now();
          void reg.update().catch(() => {});
        };
        setInterval(check, 60 * 60 * 1000);
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
        window.addEventListener('focus', check);
        window.addEventListener('online', check);
      },
    });
  }, []);
  if (!need && !offline) return null;
  return (
    <div style={{ position: 'fixed', left: 12, right: 12, top: 'calc(env(safe-area-inset-top) + 64px)', zIndex: 80, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      {/* Bilgi bildirimi dokunuşları ASLA yakalamaz (v0.2.1: tuvalin üstünü kapatıp boyamayı engelliyordu);
          yalnızca güncelleme düğmeleri tıklanabilir. */}
      <div className="card" style={{ padding: '10px 14px', display: 'flex', gap: 12, alignItems: 'center', pointerEvents: need ? 'auto' : 'none', fontSize: '0.9rem' }}>
        {need ? (
          <>
            <span>Yeni bir sürüm hazır ♡</span>
            <button className="btn small primary" onClick={() => updateFn?.(true)}>Güncelle</button>
            <button className="btn small" onClick={() => setNeed(false)}>Sonra</button>
          </>
        ) : (
          <span>Artık internetsiz de kullanılabilir ✓</span>
        )}
      </div>
    </div>
  );
}
