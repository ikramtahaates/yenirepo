/**
 * Dokunma / kalem / fare girişi (Pointer Events) → birleşik "darbe" akışı.
 *
 * Kurallar:
 *  - Kalem (pen) ve sol fare tuşu her zaman darbe başlatır.
 *  - Parmak: "Yalnızca kalem" kapalıysa darbe başlatır; açıksa tek parmak
 *    kaydırır. İki parmak her zaman yakınlaştırma + kaydırmadır.
 *  - İkinci parmak bir darbenin ilk ~160 ms'si içinde (veya ilk parmak henüz
 *    kıpırdamadan) gelirse o darbe GERİ ALINIR ve kıstırma başlar.
 *  - Kalem ekrandayken tek dokunuşlar avuç içi sayılır ve yok sayılır. İki parmak
 *    gelirse kalem darbesi bitirilir ve yakınlaştırma yapılır (tarayıcı bu
 *    dokunuşları iletiyorsa; iPadOS Safari kalem basılıyken dokunmaları
 *    engelleyebilir — bkz. docs/KARARLAR.md K-17).
 *  - Çok büyük temas alanı bildiren dokunuşlar (width/height > 44 px) avuç içi sayılır.
 *  - Kalem havadayken (hover) ve fare için fırça önizlemesi bildirilir.
 *  - Hızlı hareketlerde getCoalescedEvents() ile ara örnekler toplanır.
 */
import type { Viewport } from './Viewport';

export interface InputPoint { x: number; y: number; p: number }

export interface InputHandlers {
  strokeStart(pt: InputPoint, pointerType: string): void;
  strokeMove(pts: InputPoint[]): void;
  /** moved=false ise dokunuş (tap) niteliğindedir. */
  strokeEnd(moved: boolean): void;
  strokeRevert(): void;
  hover(pt: { x: number; y: number } | null, pointerType: string): void;
  viewChanged(): void;
  /** Parmaklar boyama yapmasın mı? (kalem görülmüşse ve ayar 'auto' ise de true) */
  fingersPanOnly(penSeen: boolean): boolean;
}

interface Ptr { id: number; type: string; x: number; y: number; sx: number; sy: number; t0: number }

const TENTATIVE_MS = 160;
const PALM_PX = 44;

export class InputController {
  private ptrs = new Map<number, Ptr>();
  private mode: 'idle' | 'stroke' | 'gesture' | 'pan' = 'idle';
  private strokeId = -1;
  private penSeen = false;
  private penDown = false;
  private moved = false;
  private strokeT0 = 0;
  private gesture: { dist: number; cx: number; cy: number } | null = null;
  private space = false;
  /** Son pinch ölçeği (testler/teşhis için). */
  lastGestureAt = 0;

  constructor(private el: HTMLElement, private vp: Viewport, private h: InputHandlers) {
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.cancel);
    el.addEventListener('pointerleave', this.leave);
    el.addEventListener('wheel', this.wheel, { passive: false });
    el.addEventListener('contextmenu', prevent);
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
    el.removeEventListener('pointerleave', this.leave);
    el.removeEventListener('wheel', this.wheel);
    el.removeEventListener('contextmenu', prevent);
    el.removeEventListener('gesturestart', prevent as EventListener);
    window.removeEventListener('keydown', this.key);
    window.removeEventListener('keyup', this.key);
  }

  get usingPen() {
    return this.penSeen;
  }

  private local(e: { clientX: number; clientY: number }) {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private pt(e: PointerEvent): InputPoint {
    const { x, y } = this.local(e);
    // Basınç yalnızca kalemde anlamlı; diğerleri için nötr 0.5
    const p = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return { x, y, p };
  }

  private key = (e: KeyboardEvent) => {
    if (e.code === 'Space') this.space = e.type === 'keydown';
  };

  private touches() {
    return [...this.ptrs.values()].filter((p) => p.type === 'touch');
  }

  private isPalm(e: PointerEvent) {
    return e.pointerType === 'touch' && (e.width > PALM_PX || e.height > PALM_PX);
  }

  private down = (e: PointerEvent) => {
    if (this.isPalm(e)) return;
    const { x, y } = this.local(e);
    if (e.pointerType === 'touch' && this.penDown && this.touches().length === 0) {
      // Kalem ekranda: tek dokunuş avuç içi sayılır, ama ikinci parmağa hazır ol
      this.ptrs.set(e.pointerId, { id: e.pointerId, type: 'touch', x, y, sx: x, sy: y, t0: performance.now() });
      return;
    }
    try { this.el.setPointerCapture(e.pointerId); } catch { /* yok say */ }
    this.ptrs.set(e.pointerId, { id: e.pointerId, type: e.pointerType, x, y, sx: x, sy: y, t0: performance.now() });
    this.h.hover(null, e.pointerType);

    if (e.pointerType === 'pen') {
      this.penSeen = true;
      this.penDown = true;
      if (this.mode === 'gesture') return;
      this.begin(e); // kalem önceliklidir (tek parmakla kaydırma sürüyorsa bile)
      return;
    }
    if (e.pointerType === 'mouse') {
      if (e.button === 1 || e.button === 2 || this.space) { this.mode = 'pan'; return; }
      if (e.button === 0) this.begin(e);
      return;
    }
    // dokunma
    const n = this.touches().length;
    if (n >= 2) {
      if (this.mode === 'stroke') {
        const strokeIsTouch = this.ptrs.get(this.strokeId)?.type === 'touch';
        if (strokeIsTouch && (performance.now() - this.strokeT0 < TENTATIVE_MS || !this.moved)) this.h.strokeRevert();
        else this.h.strokeEnd(true);
        this.strokeId = -1;
      }
      this.beginGesture();
      return;
    }
    if (this.mode === 'stroke') return; // kalem/fare darbesi sürüyor
    if (this.h.fingersPanOnly(this.penSeen)) { this.mode = 'pan'; return; }
    this.begin(e);
  };

  private begin(e: PointerEvent) {
    this.moved = false;
    this.mode = 'stroke';
    this.strokeId = e.pointerId;
    this.strokeT0 = performance.now();
    this.h.strokeStart(this.pt(e), e.pointerType);
  }

  private beginGesture() {
    const ts = this.touches();
    if (ts.length < 2) return;
    const [a, b] = ts;
    this.mode = 'gesture';
    this.gesture = { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  private move = (e: PointerEvent) => {
    const p = this.ptrs.get(e.pointerId);
    if (!p) {
      // Kalem havada (hover) veya fare: fırça önizlemesi
      if ((e.pointerType === 'pen' || e.pointerType === 'mouse') && e.buttons === 0) this.h.hover(this.local(e), e.pointerType);
      return;
    }
    const { x, y } = this.local(e);
    const prevX = p.x, prevY = p.y;
    p.x = x; p.y = y;

    // Kalem basılıyken gelen tek dokunuş: ikinci parmak gelene kadar bekle
    if (p.type === 'touch' && this.penDown && this.mode === 'stroke') return;

    if (this.mode === 'stroke' && e.pointerId === this.strokeId) {
      if (Math.hypot(x - p.sx, y - p.sy) > 4) this.moved = true;
      const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      const pts = (evs.length ? evs : [e]).map((ce) => this.pt(ce));
      this.h.strokeMove(pts);
      if (e.pointerType === 'pen' || e.pointerType === 'mouse') this.h.hover(null, e.pointerType);
      return;
    }
    if (this.mode === 'pan') {
      if (p.type === 'pen') return; // kalem asla kaydırmaz
      this.vp.pan(x - prevX, y - prevY);
      this.h.viewChanged();
      return;
    }
    if (this.mode === 'gesture') {
      const ts = this.touches();
      if (ts.length < 2 || !this.gesture) return;
      const [a, b] = ts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      // Merkez parmakların ortasında: önce kaydır, sonra o noktaya göre ölçekle
      this.vp.pan(cx - this.gesture.cx, cy - this.gesture.cy);
      if (this.gesture.dist > 10) this.vp.zoomAt(dist / this.gesture.dist, cx, cy);
      this.gesture = { dist, cx, cy };
      this.lastGestureAt = performance.now();
      this.h.viewChanged();
      return;
    }
    // Kalem basılıyken iki parmak geldi mi?
    if (this.penDown && this.touches().length >= 2 && this.mode === 'stroke') {
      this.h.strokeEnd(true);
      this.strokeId = -1;
      this.beginGesture();
    }
  };

  private up = (e: PointerEvent) => {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    this.ptrs.delete(e.pointerId);
    if (e.pointerType === 'pen') this.penDown = false;
    if (this.mode === 'stroke' && e.pointerId === this.strokeId) {
      this.h.strokeEnd(this.moved);
      this.mode = 'idle';
      this.strokeId = -1;
    } else if (this.mode === 'gesture') {
      if (this.touches().length === 0) { this.mode = 'idle'; this.gesture = null; }
      else if (this.touches().length === 1) this.mode = 'pan';
    } else if (this.mode === 'pan') {
      if (this.ptrs.size === 0) this.mode = 'idle';
    }
    if (this.ptrs.size === 0 && this.mode !== 'stroke') this.mode = 'idle';
  };

  private cancel = (e: PointerEvent) => {
    if (!this.ptrs.has(e.pointerId)) return;
    if (this.mode === 'stroke' && e.pointerId === this.strokeId) { this.h.strokeEnd(true); this.strokeId = -1; this.mode = 'idle'; }
    this.ptrs.delete(e.pointerId);
    if (e.pointerType === 'pen') this.penDown = false;
    if (this.ptrs.size === 0) this.mode = 'idle';
  };

  private leave = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') this.h.hover(null, e.pointerType);
  };

  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    const { x, y } = this.local(e);
    if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022));
      this.vp.zoomAt(k, x, y);
    } else this.vp.pan(-e.deltaX, -e.deltaY);
    this.h.viewChanged();
  };
}

function prevent(e: Event) {
  e.preventDefault();
}
