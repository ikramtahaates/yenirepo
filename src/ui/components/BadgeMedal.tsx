import type { Badge } from '../../core/journey';

/** Pastel rozet: kazanılmışsa renkli degrade, kilitliyse soluk ve gri. */
export function BadgeMedal({ b, earned, size = 56, shine }: { b: Badge; earned: boolean; size?: number; shine?: boolean }) {
  return (
    <span
      className={'medal' + (earned ? ' earned' : ' locked') + (shine ? ' shine' : '')}
      style={{ width: size, height: size, fontSize: size * 0.42, ...(earned ? { background: `radial-gradient(circle at 35% 30%, #fff8 0 18%, transparent 19%), linear-gradient(145deg, ${b.hue[0]}, ${b.hue[1]})` } : {}) }}
      aria-hidden
    >
      {b.glyph}
    </span>
  );
}
