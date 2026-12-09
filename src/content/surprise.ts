/**
 * v0.8.0: gerçekten sürpriz kalması gereken yerleşik eserler. 100 eserlik koleksiyonda her kategori ve
 * tür için en büyük (en uzun süren) eser seçilir: 5 kategori × 2 tür = 10 eser. Bunlar bitene kadar
 * mühürlü kartla ve gizemli adıyla görünür; diğer 90 eser gri/çizgi önizlemeli ve gerçek adıyla.
 * Seçim belirlenimcidir (katalogdan hesaplanır); kimlikler ve hücreler değişmez.
 */
import catalog from './generated/catalog.json';

type Meta = { id: string; kind: string; category?: string; width: number; height: number };

export function pickSurprises(list: Meta[]): Set<string> {
  const best = new Map<string, Meta>();
  for (const t of list) {
    if (!t.category) continue;
    const k = `${t.category}|${t.kind}`;
    const b = best.get(k);
    if (!b || t.width * t.height > b.width * b.height || (t.width * t.height === b.width * b.height && t.id < b.id)) best.set(k, t);
  }
  return new Set([...best.values()].map((t) => t.id));
}

export const SURPRISE_IDS: ReadonlySet<string> = pickSurprises(catalog as Meta[]);
