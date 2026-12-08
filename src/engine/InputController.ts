/**
 * Dokunma / kalem / fare girişi (Pointer Events).
 *
 * Kurallar:
 *  - Tek parmak / kalem / sol fare: boyama (sürükleyerek art arda boyama).
 *  - İki parmak: yakınlaştırma + kaydırma. İkinci parmak boyamanın ilk ~160 ms'si
 *    içinde gelirse yapılan boyama geri alınır; böylece kıstırma hareketi
 *    istemeden hücre boyamaz.
 *  - Kalem algılandıktan sonra (ayar açıksa) tek parmak ekranı kaydırır;
 *    kalem ekrana değerken gelen dokunuşlar avuç içi sayılıp yok sayılır.
 *  - Fare: tekerlek = yakınlaştırma, orta/sağ tuş veya Boşluk+sürükle = kaydırma.
 *  - Monokrom "çizim" modunda kalem/fare çizgileri ham olarak iletilir.
 */
import type { Viewport } from './Viewport';

export interface InputHandlers {
  paintStart(): void;
  paintCell(i: number): void;
  paintEnd(tapCell: number | null): void;
  paintRevert(): void;
  drawPoint(x: number, y: number, first: boolean): void;
  drawEnd(): void;
  viewChanged(): void;
  drawMode(): boolean;
  penPansWithFinger(): boolean;
}

interface Ptr { id: number; type: string; x: number; y: number; sx: number; sy: number; t0: number }

const TENTATIVE_MS = 160;

export class InputController {
  private ptrs = new Map<number, Ptr>();
  private mode: 'idle' | 'paint' | 'draw' | 'gesture' | 'pan' = 'idle';
  private penSeen = false;
  private penDown = false;
  private lastCell = -1;
  private firstCell = -1;
  private moved = false;
  private paintT0 = 0;
  private gesture: { dist: number; cx: number; cy: number } | null = null;
  private space = false;

  constructor(private el: HTMLElement, private vp: Viewport, private h: InputHandlers) {
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.cancel);
    el.addEventListener('lostpointercapture', this.cancel);
    el.addEventListener('wheel', this.wheel, { passive: false });
    el.addEventListener('contextmenu', prevent);
    // iOS Safari: sayfa ölçekleme hareketlerini engelle
    el.addEventListener('gesturestart', prevent as EventListener);
    window.addEventListener('keydown', this.key);
    window.addEventListener('keyup', this.key);
  }

  destroy() {
    const el = this.el;
    el.removeEventListener('pointerdown', this.down);
    el.removeEventListener('pointermove', this.move);
    el.removeEventListener('pointerup', this.up);
    el.removeEventListener('pointercancel', this.cancel);
    el.removeEventListener('lostpointercapture', this.cancel);
    el.removeEventListener('wheel', this.wheel);
    el.removeEventListener('contextmenu', prevent);
    el.removeEventListener('gesturestart', prevent as EventListener);
    window.removeEventListener('keydown', this.key);
    window.removeEventListener('keyup', this.key);
  }

  get usingPen() {
    return this.penSeen;
  }

  private local(e: PointerEvent | WheelEvent) {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private key = (e: KeyboardEvent) => {
    if (e.code === 'Space') this.space = e.type === 'keydown';
  };

  private touchCount() {
    let n = 0;
    for (const p of this.ptrs.values()) if (p.type === 'touch') n++;
    return n;
  }

  private down = (e: PointerEvent) => {
    const { x, y } = this.local(e);
    if (e.pointerType === 'touch' && this.penDown) return; // avuç içi
    try { this.el.setPointerCapture(e.pointerId); } catch { /* yok say */ }
    this.ptrs.set(e.pointerId, { id: e.pointerId, type: e.pointerType, x, y, sx: x, sy: y, t0: performance.now() });

    if (e.pointerType === 'pen') {
      this.penSeen = true;
      this.penDown = true;
      if (this.mode === 'gesture' || this.mode === 'pan') return;
      this.startPaintOrDraw(x, y);
      return;
    }
    if (e.pointerType === 'mouse') {
      if (e.button === 1 || e.button === 2 || this.space) { this.mode = 'pan'; return; }
      if (e.button === 0) this.startPaintOrDraw(x, y);
      return;
    }
    // dokunma
    const n = this.touchCount();
    if (n >= 2) {
      if (this.mode === 'paint') {
        if (performance.now() - this.paintT0 < TENTATIVE_MS || !this.moved) this.h.paintRevert();
        else this.h.paintEnd(null);
      } else if (this.mode === 'draw') this.h.drawEnd();
      this.beginGesture();
      return;
    }
    if (this.penSeen && this.h.penPansWithFinger()) { this.mode = 'pan'; return; }
    this.startPaintOrDraw(x, y);
  };

  private startPaintOrDraw(x: number, y: number) {
    this.moved = false;
    if (this.h.drawMode()) {
      this.mode = 'draw';
      this.h.drawPoint(x, y, true);
      return;
    }
    this.mode = 'paint';
    this.paintT0 = performance.now();
    this.h.paintStart();
    const i = this.vp.cellIndexAt(x, y);
    this.firstCell = i;
    this.lastCell = i;
    if (i >= 0) this.h.paintCell(i);
  }

  private beginGesture() {
    const ts = [...this.ptrs.values()].filter((p) => p.type === 'touch');
    if (ts.length < 2) return;
    const [a, b] = ts;
    this.mode = 'gesture';
    this.gesture = { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  private move = (e: PointerEvent) => {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    const events = this.mode === 'draw' && e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const prevX = p.x, prevY = p.y;
    const { x, y } = this.local(e);
    p.x = x; p.y = y;
    if (Math.hypot(x - p.sx, y - p.sy) > 4) this.moved = true;

    switch (this.mode) {
      case 'paint': {
        // Hızlı sürüklemede hücre atlamamak için iki nokta arasını örnekle
        const steps = Math.max(1, Math.ceil(Math.hypot(x - prevX, y - prevY) / Math.max(2, this.vp.scale * 0.4)));
        for (let k = 1; k <= steps; k++) {
          const i = this.vp.cellIndexAt(prevX + ((x - prevX) * k) / steps, prevY + ((y - prevY) * k) / steps);
          if (i >= 0 && i !== this.lastCell) { this.lastCell = i; this.h.paintCell(i); }
        }
        break;
      }
      case 'draw':
        for (const ce of events) { const l = this.local(ce); this.h.drawPoint(l.x, l.y, false); }
        break;
      case 'pan':
        this.vp.pan(x - prevX, y - prevY);
        this.h.viewChanged();
        break;
      case 'gesture': {
        const ts = [...this.ptrs.values()].filter((q) => q.type === 'touch');
        if (ts.length < 2 || !this.gesture) break;
        const [a, b] = ts;
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        this.vp.pan(cx - this.gesture.cx, cy - this.gesture.cy);
        if (this.gesture.dist > 10) this.vp.zoomAt(dist / this.gesture.dist, cx, cy);
        this.gesture = { dist, cx, cy };
        this.h.viewChanged();
        break;
      }
    }
  };

  private up = (e: PointerEvent) => {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    this.ptrs.delete(e.pointerId);
    if (e.pointerType === 'pen') this.penDown = false;
    if (this.mode === 'paint') {
      this.h.paintEnd(!this.moved ? this.firstCell : null);
      this.mode = 'idle';
    } else if (this.mode === 'draw') {
      this.h.drawEnd();
      this.mode = 'idle';
    } else if (this.mode === 'gesture') {
      // Bir parmak kalırsa boyamaya geçme; tüm parmaklar kalkana kadar bekle
      if (this.touchCount() === 0) { this.mode = 'idle'; this.gesture = null; }
      else this.mode = 'pan';
    } else if (this.mode === 'pan') {
      if (this.ptrs.size === 0) this.mode = 'idle';
    }
  };

  private cancel = (e: PointerEvent) => {
    if (!this.ptrs.has(e.pointerId)) return;
    if (this.mode === 'paint') this.h.paintEnd(null);
    if (this.mode === 'draw') this.h.drawEnd();
    this.ptrs.delete(e.pointerId);
    if (e.pointerType === 'pen') this.penDown = false;
    if (this.ptrs.size === 0) this.mode = 'idle';
  };

  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    const { x, y } = this.local(e);
    if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      // ctrl+tekerlek: dokunmatik yüzey kıstırma hareketi
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022));
      this.vp.zoomAt(k, x, y);
    } else this.vp.pan(-e.deltaX, -e.deltaY);
    this.h.viewChanged();
  };
}

function prevent(e: Event) {
  e.preventDefault();
}
