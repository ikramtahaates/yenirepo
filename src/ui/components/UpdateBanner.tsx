/**
 * Yeni sürüm bildirimi. Service worker "prompt" modunda: güncelleme kullanıcı
 * onayıyla etkinleşir; böylece boyama ortasında sayfa kendiliğinden yenilenmez.
 * Kayıtlı ilerleme IndexedDB'de olduğundan güncelleme verileri etkilemez.
 */
import { useEffect, useState } from 'react';
import { applyUpdate, onOfflineReady, onUpdateReady, startUpdates } from '../../pwa/update';

export function UpdateBanner() {
  const [need, setNeed] = useState(false);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const offA = onUpdateReady(() => setNeed(true));
    const offB = onOfflineReady(() => { setOffline(true); setTimeout(() => setOffline(false), 4000); });
    startUpdates();
    return () => { offA(); offB(); };
  }, []);
  if (!need && !offline) return null;
  // Bilgi bildirimi dokunuşları ASLA yakalamaz (v0.2.1: tuvalin üstünü kapatıp boyamayı engelliyordu);
  // yalnızca güncelleme düğmeleri tıklanabilir.
  return need ? (
    <div className="toast-top" role="status">
      <span>Yeni bir sürüm hazır ♡</span>
      <button className="btn small primary" onClick={applyUpdate}>Güncelle</button>
      <button className="btn small soft" onClick={() => setNeed(false)}>Sonra</button>
    </div>
  ) : (
    <div className="toast-top info" role="status">Artık internetsiz de kullanılabilir ✓</div>
  );
}
