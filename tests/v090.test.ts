/** v0.9.0 — Ocak 2027 "Karlar Ülkesi": 31 özgün günlük eser. */
import { describe, expect, it } from 'vitest';
import takvim from '../src/content/generated/takvim.json';
import mini from '../src/content/generated/mini.json';
import { MANIFEST } from '../src/content/calendar';
import { decodeTemplate } from '../src/core/codec';
import { dayNum } from '../src/core/journey';
import { BLANK, type Template } from '../src/core/types';

const all = takvim.templates as unknown as Template[];
const ocak = all.filter((t) => t.id.startsWith('t-2027-01-'));

describe('v0.9.0 Ocak 2027 içeriği', () => {
  it('31 gün eksiksiz ve sıralı; başlıklar benzersiz (Aralık ve Mini dahil)', () => {
    expect(MANIFEST['2027-01']).toEqual(Array.from({ length: 31 }, (_, i) => `t-2027-01-${String(i + 1).padStart(2, '0')}`));
    const ad = [...all, ...(mini.templates as unknown as Template[])].map((t) => t.title);
    for (const t of ocak) expect(ad.filter((x) => x === t.title), t.title).toHaveLength(1);
  });
  it('renkli ve siyah-beyaz günler Aralık\'tan kesintisiz dönüşümlü', () => {
    for (const t of all) expect(t.kind, t.id).toBe(dayNum(t.calendarDay!) % 2 === 0 ? 'color' : 'monochrome');
  });
  it('boyut ve ayrıntı: hafta içi 450–720, hafta sonu en çok 1.200 hücre; yeterli renk/ton', () => {
    for (const t of ocak) {
      const n = decodeTemplate(t).cells.filter((c) => c !== BLANK).length;
      const hs = [6, 0].includes(new Date(t.calendarDay + 'T12:00:00Z').getUTCDay());
      expect(n, t.title).toBeGreaterThanOrEqual(450);
      expect(n, t.title).toBeLessThanOrEqual(hs ? 1200 : 720);
      expect(t.palette.length, t.title).toBeGreaterThanOrEqual(t.kind === 'color' ? 5 : 4);
    }
  });
});
