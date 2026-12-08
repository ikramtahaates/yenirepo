import { calibrate, primsToSvg } from '../../modes/mono/symbols';

/** Kalibre edilmiş sembolü SVG olarak çizer (palet ve açıklamalar için). */
export function SymbolGlyph({ system, id, size = 28 }: { system: string; id: string; size?: number }) {
  const s = calibrate(system).find((x) => x.id === id);
  if (!s) return null;
  return <svg width={size} height={size} viewBox="0 0 1 1" dangerouslySetInnerHTML={{ __html: primsToSvg(s.prims) }} />;
}
