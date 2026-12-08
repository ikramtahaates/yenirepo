/**
 * InputController — olay düzeyinde deterministik testler.
 * Tarayıcı emülasyonu kullanılmaz: gerçek iOS'ta görülen olay dizileri (büyük
 * temas boyutları, kayıp pointerup, pointercancel, kalem + avuç içi) doğrudan beslenir.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Viewport } from '../src/engine/Viewport';

class FakePointer extends Event {
  constructor(type: string, init: Record<string, unknown>) {
    super(type, { cancelable: true });
    Object.assign(this, { pressure: 0.5, width: 1, height: 1, buttons: 1, button: 0, isPrimary: false, ...init });
  }
}
class FakeEl extends EventTarget {
  style: Record<string, string> = {};
  getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 800 }; }
  setPointerCapture() {}
}

let InputController: typeof import('../src/engine/InputController').InputController;
beforeAll(async () => {
  (globalThis as unknown as { window: EventTarget }).window ??= new EventTarget();
  ({ InputController } = await import('../src/engine/InputController'));
});

let el: FakeEl, vp: Viewport, calls: string[], opts: { pan: boolean; pencilOnly: boolean };
let ic: InstanceType<typeof InputController>;
beforeEach(() => {
  el = new FakeEl();
  vp = new Viewport(40, 40);
  vp.setSize(400, 800);
  vp.fit();
  calls = [];
  opts = { pan: false, pencilOnly: false };
  ic = new InputController(el as unknown as HTMLElement, vp, {
    strokeStart: (_p, t) => calls.push('start:' + t),
    strokeMove: () => calls.push('move'),
    strokeEnd: (moved) => calls.push('end:' + (moved ? 'moved' : 'tap')),
    strokeRevert: () => calls.push('revert'),
    hover: () => {},
    viewChanged: () => {},
    fingersPanOnly: (penSeen) => opts.pencilOnly || penSeen,
    panMode: () => opts.pan,
  });
});

/** Gerçek iPhone parmağı: temas genişliği/yüksekliği ~50–70 px. */
const FINGER = { width: 62, height: 58 };
const ev = (type: string, id: number, x: number, y: number, extra: Record<string, unknown> = {}) =>
  el.dispatchEvent(new FakePointer(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, ...FINGER, ...extra }));
const down = (id: number, x: number, y: number, primary = false, extra = {}) => ev('pointerdown', id, x, y, { isPrimary: primary, ...extra });

describe('gerçek boyutlu parmak (v0.2.0 kök neden: avuç içi filtresi)', () => {
  it('60 px temaslı tek dokunuş boyar (eskiden yok sayılıyordu)', () => {
    down(1, 200, 400, true);
    ev('pointerup', 1, 200, 400);
    expect(calls).toEqual(['start:touch', 'end:tap']);
  });
  it('6 px titreme hâlâ dokunuştur (eşik 10 px)', () => {
    down(1, 200, 400, true);
    ev('pointermove', 1, 206, 403);
    ev('pointerup', 1, 206, 403);
    expect(calls.at(-1)).toBe('end:tap');
  });
  it('tek parmakla sürükleme darbe olarak akar', () => {
    down(1, 100, 400, true);
    for (let k = 1; k <= 5; k++) ev('pointermove', 1, 100 + k * 20, 400);
    ev('pointerup', 1, 200, 400);
    expect(calls.filter((c) => c === 'move').length).toBe(5);
    expect(calls.at(-1)).toBe('end:moved');
  });
});

describe('iki parmak', () => {
  it('kıstırma yakınlaştırır ve ilk parmağın yarım darbesini geri alır (boya kalmaz)', () => {
    const s0 = vp.scale;
    down(1, 170, 400, true);
    down(2, 230, 400);
    for (let k = 1; k <= 6; k++) { ev('pointermove', 1, 170 - k * 15, 400); ev('pointermove', 2, 230 + k * 15, 400); }
    expect(vp.scale).toBeGreaterThan(s0 * 2);
    expect(calls).toContain('revert');
    expect(calls.filter((c) => c.startsWith('end')).length).toBe(0);
  });
  it('iki parmakla her yöne kaydırma', () => {
    vp.zoomAt(4, 200, 400);
    const tx0 = vp.tx, ty0 = vp.ty;
    down(1, 180, 400, true);
    down(2, 220, 400);
    for (let k = 1; k <= 5; k++) { ev('pointermove', 1, 180 - k * 10, 400 - k * 8); ev('pointermove', 2, 220 - k * 10, 400 - k * 8); }
    expect(vp.tx).toBeLessThan(tx0 - 30);
    expect(vp.ty).toBeLessThan(ty0 - 25);
  });
  it('bir parmak kalkınca kalan parmak kaydırmaya devam eder, boyamaz', () => {
    vp.zoomAt(4, 200, 400);
    down(1, 180, 400, true);
    down(2, 220, 400);
    ev('pointerup', 2, 220, 400);
    const tx0 = vp.tx;
    for (let k = 1; k <= 4; k++) ev('pointermove', 1, 180 + k * 15, 400);
    expect(vp.tx).toBeGreaterThan(tx0 + 40);
    expect(calls.filter((c) => c.startsWith('start')).length).toBe(1); // yalnızca ilk (geri alınan) darbe
  });
});

describe('iOS olay anormallikleri', () => {
  it('kayıp pointerup: takılı kalan eski parmak sonraki dokunuşu "ikinci parmak" yapmaz', () => {
    down(1, 100, 100, true); // pointerup hiç gelmiyor
    calls.length = 0;
    down(7, 200, 400, true); // yeni dokunma dizisi (isPrimary)
    ev('pointerup', 7, 200, 400);
    // eski darbe sessizce kapanır (boyası korunur, uyarı yok), yeni dokunuş normal boyar
    expect(calls).toEqual(['end:moved', 'start:touch', 'end:tap']);
  });
  it('pointercancel darbeyi güvenle bitirir ve durumu sıfırlar', () => {
    down(1, 100, 400, true);
    ev('pointermove', 1, 140, 400);
    ev('pointercancel', 1, 140, 400);
    expect(calls.at(-1)).toBe('end:moved'); // zorla bitiş: "yanlış hücre" uyarısı verilmez
    expect(ic.debugState).toMatchObject({ mode: 'idle', pointers: 0 });
    down(2, 200, 400, true);
    expect(calls.at(-1)).toBe('start:touch');
  });
  it('uygulama arka plana geçince (blur) tüm parmaklar temizlenir', () => {
    down(1, 100, 400, true);
    down(2, 200, 400);
    (window as unknown as EventTarget).dispatchEvent(new Event('blur'));
    expect(ic.debugState.pointers).toBe(0);
  });
  it('tuval üzerindeki touchstart/touchmove varsayılanı engellenir (iOS kaydırma/yakınlaştırma almasın)', () => {
    for (const t of ['touchstart', 'touchmove', 'gesturestart']) {
      const e = new Event(t, { cancelable: true });
      el.dispatchEvent(e);
      expect(e.defaultPrevented, t).toBe(true);
    }
  });
});

describe('el (kaydırma) modu ve yalnızca kalem', () => {
  it('el modunda tek parmak kaydırır, hiç boyamaz', () => {
    opts.pan = true;
    vp.zoomAt(3, 200, 400);
    const tx0 = vp.tx;
    down(1, 200, 400, true);
    for (let k = 1; k <= 4; k++) ev('pointermove', 1, 200 + k * 20, 400);
    ev('pointerup', 1, 280, 400);
    expect(vp.tx).toBeGreaterThan(tx0 + 60);
    expect(calls).toEqual([]);
  });
  it('yalnızca kalem: parmak kaydırır, kalem boyar', () => {
    opts.pencilOnly = true;
    down(1, 200, 400, true);
    ev('pointerup', 1, 200, 400);
    expect(calls).toEqual([]);
    el.dispatchEvent(new FakePointer('pointerdown', { pointerId: 9, pointerType: 'pen', clientX: 200, clientY: 400, isPrimary: true }));
    expect(calls).toEqual(['start:pen']);
  });
});

describe('tablet: kalem + parmak', () => {
  const pen = (type: string, x: number, y: number) => el.dispatchEvent(new FakePointer(type, { pointerId: 50, pointerType: 'pen', clientX: x, clientY: y, isPrimary: true, pressure: 0.6 }));
  it('kalem çizerken avuç içi (tek dokunuş) yok sayılır, kalem kesintisiz devam eder', () => {
    pen('pointerdown', 100, 100);
    down(3, 300, 600, true, { width: 90, height: 110 }); // avuç
    ev('pointermove', 3, 310, 610);
    pen('pointermove', 140, 120);
    pen('pointerup', 140, 120);
    expect(calls).toEqual(['start:pen', 'move', 'end:moved']);
  });
  it('kalem ekrandayken iki parmak: kalem darbesi biter, yakınlaştırma yapılır', () => {
    pen('pointerdown', 100, 100);
    const s0 = vp.scale;
    down(3, 180, 400, true);
    down(4, 220, 400);
    for (let k = 1; k <= 5; k++) { ev('pointermove', 3, 180 - k * 15, 400); ev('pointermove', 4, 220 + k * 15, 400); }
    expect(calls).toEqual(['start:pen', 'end:moved']);
    expect(vp.scale).toBeGreaterThan(s0 * 1.5);
  });
  it('kalem kalktıktan hemen sonra (<300 ms) gelen tek dokunuş avuç içidir; sonra parmak kaydırır', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    pen('pointerdown', 100, 100);
    pen('pointerup', 100, 100);
    calls.length = 0;
    down(3, 200, 400, true);
    ev('pointerup', 3, 200, 400);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(400);
    vp.zoomAt(3, 200, 400);
    const tx0 = vp.tx;
    down(4, 200, 400, true);
    ev('pointermove', 4, 260, 400);
    expect(calls).toEqual([]); // kalem görüldü → parmak kaydırır (fingersPanOnly)
    expect(vp.tx).toBeGreaterThan(tx0 + 40);
    vi.useRealTimers();
  });
  it('kalem kullanılırken çok büyük temas (> 120 px) yok sayılır; telefonda büyük temas kabul edilir', () => {
    pen('pointerdown', 100, 100); pen('pointerup', 100, 100);
    calls.length = 0;
    down(5, 200, 400, true, { width: 150, height: 150 });
    expect(ic.debugState.touches).toBe(0);
  });
});
