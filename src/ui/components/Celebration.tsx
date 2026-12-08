import { useMemo } from 'react';

/** Hafif kutlama: 36 CSS parçacığı (canvas/JS animasyon döngüsü yok). */
export function Celebration() {
  const bits = useMemo(() => {
    const cols = ['#f5a3c0', '#c9b2f2', '#ffd58a', '#9ad9c4', '#ff9f9f', '#a9d6f5'];
    return Array.from({ length: 36 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.8,
      dur: 2.4 + Math.random() * 1.8,
      color: cols[i % cols.length],
      round: i % 3 === 0,
    }));
  }, []);
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b, i) => (
        <i key={i} style={{ left: b.left + '%', background: b.color, animationDelay: b.delay + 's', animationDuration: b.dur + 's', borderRadius: b.round ? '50%' : undefined }} />
      ))}
    </div>
  );
}
