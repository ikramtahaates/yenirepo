import { describe, expect, it } from 'vitest';
import { recognize, type Stroke } from '../src/modes/mono/recognizer';

const line = (x1: number, y1: number, x2: number, y2: number, n = 10, wobble = 0): Stroke =>
  Array.from({ length: n + 1 }, (_, k) => ({ x: x1 + ((x2 - x1) * k) / n + (k % 2 ? wobble : -wobble), y: y1 + ((y2 - y1) * k) / n }));
const dot = (x = 0.5, y = 0.5): Stroke => [{ x, y }, { x: x + 0.03, y: y + 0.02 }];

describe('el çizimi tanıma', () => {
  it('nokta', () => expect(recognize([dot()]).symbol).toBe('dot'));
  it("'/' (yönden bağımsız)", () => {
    expect(recognize([line(0.2, 0.8, 0.8, 0.2)]).symbol).toBe('slash');
    expect(recognize([line(0.8, 0.2, 0.2, 0.8)]).symbol).toBe('slash');
  });
  it("'\\'", () => expect(recognize([line(0.2, 0.2, 0.8, 0.8)]).symbol).toBe('backslash'));
  it('titrek el ve eğik açı toleransı (±30°)', () => {
    expect(recognize([line(0.25, 0.85, 0.75, 0.25, 12, 0.03)]).symbol).toBe('slash');
    expect(recognize([line(0.15, 0.35, 0.85, 0.75)]).symbol).toBe('backslash'); // ~30°
  });
  it('× çapraz', () => expect(recognize([line(0.2, 0.2, 0.8, 0.8), line(0.2, 0.8, 0.8, 0.2)]).symbol).toBe('cross'));
  it('✳ yıldız', () => {
    expect(recognize([line(0.2, 0.2, 0.8, 0.8), line(0.2, 0.8, 0.8, 0.2), line(0.5, 0.1, 0.5, 0.9), line(0.1, 0.5, 0.9, 0.5)]).symbol).toBe('star');
    expect(recognize([line(0.2, 0.2, 0.8, 0.8), line(0.2, 0.8, 0.8, 0.2), line(0.1, 0.5, 0.9, 0.5)]).symbol).toBe('star');
  });
  it('■ karalama ile doldurma', () => {
    const zig: Stroke = [];
    for (let k = 0; k < 14; k++) zig.push({ x: k % 2 ? 0.9 : 0.1, y: 0.08 + k * 0.064 });
    expect(recognize([zig]).symbol).toBe('fill');
  });
  it('anlamsız karalama tanınmaz', () => {
    const squiggle: Stroke = [{ x: 0.4, y: 0.4 }, { x: 0.55, y: 0.45 }, { x: 0.45, y: 0.55 }, { x: 0.58, y: 0.6 }, { x: 0.42, y: 0.62 }];
    expect(recognize([squiggle]).symbol).toBeNull();
  });
});
