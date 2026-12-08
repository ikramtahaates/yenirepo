import { useMemo } from 'react';

/**
 * Tamamlanma kutlaması (v0.6.0): yumuşak ışıma + salınarak süzülen pastel parçacıklar (kalp, yıldız,
 * daire). Yalnız CSS; dokunuşları engellemez. "Hareketi Azalt" açıksa parçacık yok, yalnız sabit ışıma.
 */
export function Celebration() {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bits = useMemo(() => {
    const cols = ['#f5a3c0', '#c9b2f2', '#ffd58a', '#9ad9c4', '#ff9f9f', '#a9d6f5'];
    const shapes = ['♥', '✦', '●', '✿'];
    return Array.from({ length: 30 }, (_, i) => ({
      left: 4 + Math.random() * 92,
      delay: Math.random() * 1.1,
      dur: 3.2 + Math.random() * 2.2,
      sway: (Math.random() * 2 - 1) * 60,
      size: 10 + Math.random() * 10,
      color: cols[i % cols.length],
      shape: shapes[i % shapes.length],
    }));
  }, []);
  return (
    <div className="confetti" aria-hidden>
      <div className="glow" />
      {!reduce && bits.map((b, i) => (
        <i key={i} style={{ left: b.left + '%', color: b.color, fontSize: b.size, animationDelay: b.delay + 's', animationDuration: b.dur + 's', ['--sway' as string]: b.sway + 'px' }}>{b.shape}</i>
      ))}
    </div>
  );
}
