/** Ana ekrandaki iki dünyanın dekoratif çizimleri (saf SVG). */
import { calibrate, primsToSvg } from '../../modes/mono/symbols';

const PIX = [
  '..aa.aa.',
  '.abbabba',
  '.abbbbba',
  '..abbba.',
  '...aba..',
  '....a...',
];

export function ColorWorldArt() {
  const cols: Record<string, string> = { a: '#e45c86', b: '#ff9fb8' };
  const dots = ['#ffcf6e', '#ff8fa3', '#b893f0', '#7fd1e8', '#8fdca0', '#ff9f6e'];
  return (
    <svg className="art" viewBox="172 8 144 116" preserveAspectRatio="xMaxYMin meet" aria-hidden>
      <g transform="translate(206 20)">
        {PIX.flatMap((row, y) => [...row].map((ch, x) => ch !== '.' ? <rect key={`${x}-${y}`} x={x * 11} y={y * 11} width={10} height={10} rx={2} fill={cols[ch]} /> : null))}
      </g>
      {dots.map((c, i) => <circle key={c} cx={196 + i * 20} cy={110 + (i % 2) * 10} r={7} fill={c} stroke="#fff" strokeWidth={2} />)}
    </svg>
  );
}

export function MonoWorldArt() {
  const syms = calibrate('classic6');
  // Sağ üstte, koyuya doğru ilerleyen küçük bir sembol merdiveni
  const cells: { x: number; y: number; s: number }[] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 8; x++) {
      const d = Math.hypot(x - 7.2, y - 0.4);
      const s = Math.max(0, Math.min(5, Math.round(5.6 - d * 0.85)));
      cells.push({ x, y, s });
    }
  return (
    <svg className="art" viewBox="172 8 144 116" preserveAspectRatio="xMaxYMin meet" aria-hidden style={{ color: 'currentColor' }}>
      <g transform="translate(176 12)" opacity={0.85}>
        {cells.map((c) => (
          <g key={`${c.x}-${c.y}`} transform={`translate(${c.x * 17} ${c.y * 17}) scale(16)`} dangerouslySetInnerHTML={{ __html: primsToSvg(syms[c.s].prims) }} />
        ))}
      </g>
    </svg>
  );
}
