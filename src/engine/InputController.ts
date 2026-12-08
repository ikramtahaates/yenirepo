/**
 * Dokunma / kalem / fare girişi (Pointer Events) → birleşik "darbe" akışı.
 *
 * v0.2.1 — gerçek iPhone'da bulunan hataların kök neden düzeltmeleri:
 *  1. Avuç içi filtresi artık temas boyutuna bakarak PARMAĞI YOK SAYMAZ.
 *     iOS, PointerEvent.width/height değerini temas yarıçapından üretir ve gerçek
 *     parmaklar için sıklıkla 44 px'i aşar; eski filtre dokunma, kıstırma ve
 *     kaydırmanın üçünü birden bozuyordu. Avuç içi yalnızca kalem kullanılırken
 *     (kalem ekranda veya yeni kalktıysa) ve tek dokunuş için varsayılır.
 *  2. Kayıp pointerup koruması: iOS bazen pointerup/pointercancel göndermez.
 *     Yeni bir dokunma dizisinin ilk parmağı (isPrimary) geldiğinde takılı kalmış
 *     eski parmak kayıtları temizlenir; aksi hâlde her dokunuş "ikinci parmak"
 *     sanılıp boyama engelleniyordu.
 *  3. iOS'un kendi kaydırma/yakınlaştırma hareketlerini almaması için tuval üzerinde
 *     touchstart/touchmove/touchend preventDefault (passive: false) — Pointer
 *     Events bundan etkilenmez.
 *  4. Parmak titremesi için hareket eşiği 10 px; yarım darbe iptal penceresi 250 ms.
 *  5. El (kaydırma) modu: tek parmak / kalem / fare resmi taşır, hiç boyamaz.
 *
 * Kurallar:
 *  - Kalem ve sol fare tuşu darbe başlatır (el modunda kaydırır).
 *  - Parmak: "Yalnızca kalem" etkinse veya el modunda tek parmak kaydırır; değilse boyar.
 *  - İki parmak her zaman yakınlaştırma + kaydırmadır; merkez parmakların ortasıdır.
 *  - İkinci parmak, parmakla başlatılmış darbenin ilk 250 ms'si içinde (veya ilk
 *    parmak kıpırdamadan) gelirse o darbe geri alınır: kıstırma asla boya bırakmaz.
 *  - İki parmaktan biri kalkınca kalan parmak kaydırmaya devam eder (boyamaz).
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
  /** Parmaklar boyamasın mı? (Yalnızca kalem modu) */
  fingersPanOnly(penSeen: boolean): boolean;
  /** El (kaydırma) modu: tek işaretçi her zaman kaydırır. */
  panMode(): boolean;
  /** Kamera animasyonu vb. sırasında tüm giriş kilitli (yanlışlıkla boyama/kaydırma olmaz). */
  locked?(): boolean;
}

interface Ptr { id: number; type: string; x: number; y: number; sx: number; sy: number; t0: number; palm: boolean }

export const TENTATIVE_MS = 250;
const TOUCH_SLOP = 10;
const PEN_SLOP = 3;
/** Kalem kalktıktan sonra gelen tek dokunuşun avuç içi sayıldığı süre. */
const PALM_AFTER_PEN_MS = 300;
/** Yalnızca kalem kullanılırken: bundan büyük temas kesin avuç içi sayılır. */
const HUGE_CONTACT_PX = 120;

export class InputController {
  private ptrs = new Map<number, Ptr>();
  private mode: 'idle' | 'stroke' | 'gesture' | 'pan' = 'idle';
  private strokeId = -1;
  private panId = -1;
  private penSeen = false;
  private penDown = false;
  private lastPenUp = -Infinity;
  private moved = false;
  private strokeT0 = 0;
  private gesture: { a: number; b: number; dist: number; cx: number; cy: number } | null = null;
  private space = false;
  /** Teşhis: son kıstırma zamanı. */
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
    // iOS Safari: tuval üzerindeki dokunuşlarda tarayıcının kendi kaydırma,
    // sayfa yakınlaştırma, çift dokunma ve uzun basma davranışlarını kapat.
    for (const t of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'gestureend'])
      el.addEventListener(t, prevent, { passive: false });
    window.addEventListener('keydown', this.key);
    window.addEventListener('keyup', this.key);
    window.addEventListener('blur', this.reset);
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
    for (const t of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'gestureend'])
      el.removeEventListener(t, prevent);
    window.removeEventListener('keydown', this.key);
    window.removeEventListener('keyup', this.key);
    window.removeEventListener('blur', this.reset);
  }

  get usingPen() {
    return this.penSeen;
  }

  /** Teşhis/test: etkin işaretçi sayısı ve durum. */
  get debugState() {
    return { mode: this.mode, pointers: this.ptrs.size, touches: this.touches().length, penDown: this.penDown };
  }

  private local(e: { clientX: number; clientY: number }) {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private pt(e: PointerEvent): InputPoint {
    const { x, y } = this.local(e);
    const p = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return { x, y, p };
  }

  private key = (e: KeyboardEvent) => {
    if (e.code === 'Space') this.space = e.type === 'keydown';
  };

  private touches() {
    return [...this.ptrs.values()].filter((p) => p.type === 'touch');
  }

  /** Uygulama arka plana geçti vb.: tüm durum sıfırlanır (darbe korunur). */
  reset = () => {
    if (this.mode === 'stroke') this.h.strokeEnd(true);
    this.ptrs.clear();
    this.mode = 'idle';
    this.strokeId = this.panId = -1;
    this.gesture = null;
    this.penDown = false;
  };

  private down = (e: PointerEvent) => {
    if (this.h.locked?.()) return;
    const now = performance.now();
    const { x, y } = this.local(e);

    if (e.pointerType === 'touch') {
      // Kayıp pointerup koruması: yeni dokunma dizisinin ilk parmağı → eski parmak kayıtlarını temizle
      if (e.isPrimary) {
        for (const p of [...this.ptrs.values()]) if (p.type === 'touch') this.ptrs.delete(p.id);
        if (this.mode === 'gesture' || (this.mode === 'pan' && this.ptrs.get(this.panId)?.type !== 'pen')) { this.mode = 'idle'; this.gesture = null; }
        if (this.mode === 'stroke' && !this.ptrs.has(this.strokeId)) { this.h.strokeEnd(true); this.mode = 'idle'; this.strokeId = -1; }
      }
      // Avuç içi: yalnızca kalem kullanılırken anlamlıdır
      const penActive = this.penSeen && (this.penDown || now - this.lastPenUp < PALM_AFTER_PEN_MS);
      if (this.penSeen && (e.width > HUGE_CONTACT_PX || e.height > HUGE_CONTACT_PX)) return;
      const palm = penActive && this.touches().length === 0;
      this.ptrs.set(e.pointerId, { id: e.pointerId, type: 'touch', x, y, sx: x, sy: y, t0: now, palm });
      try { this.el.setPointerCapture(e.pointerId); } catch { /* iOS dokunuşları zaten örtük yakalar */ }

      const ts = this.touches();
      if (ts.length >= 2) {
        // İki parmak: süren parmak darbesini iptal et / kalem darbesini bitir
        if (this.mode === 'stroke') {
          const s = this.ptrs.get(this.strokeId);
          if (s?.type === 'touch' && (now - this.strokeT0 < TENTATIVE_MS || !this.moved)) this.h.strokeRevert();
          else this.h.strokeEnd(true);
          this.strokeId = -1;
        }
        this.beginGesture();
        return;
      }
      if (palm) return; // kalem ekrandayken tek dokunuş: ikinci parmak gelirse kıstırma olur
      if (this.mode === 'stroke') return; // kalem/fare darbesi sürüyor
      if (this.h.panMode() || this.h.fingersPanOnly(this.penSeen)) { this.beginPan(e.pointerId); return; }
      this.beginStroke(e);
      return;
    }

    try { this.el.setPointerCapture(e.pointerId); } catch { /* yok say */ }
    this.ptrs.set(e.pointerId, { id: e.pointerId, type: e.pointerType, x, y, sx: x, sy: y, t0: now, palm: false });
    this.h.hover(null, e.pointerType);

    if (e.pointerType === 'pen') {
      this.penSeen = true;
      this.penDown = true;
      if (this.mode === 'gesture') return;
      if (this.mode === 'stroke' && this.ptrs.get(this.strokeId)?.type === 'touch') { this.h.strokeEnd(true); }
      if (this.h.panMode()) { this.beginPan(e.pointerId); return; }
      this.beginStroke(e); // kalem önceliklidir
      return;
    }
    // fare
    if (e.button === 1 || e.button === 2 || this.space || this.h.panMode()) { this.beginPan(e.pointerId); return; }
    if (e.button === 0) this.beginStroke(e);
  };

  private beginStroke(e: PointerEvent) {
    this.moved = false;
    this.mode = 'stroke';
    this.strokeId = e.pointerId;
    this.strokeT0 = performance.now();
    this.h.strokeStart(this.pt(e), e.pointerType);
  }

  private beginPan(id: number) {
    this.mode = 'pan';
    this.panId = id;
  }

  private beginGesture() {
    const ts = this.touches();
    if (ts.length < 2) return;
    const [a, b] = ts;
    this.mode = 'gesture';
    this.panId = -1;
    this.gesture = { a: a.id, b: b.id, dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  private move = (e: PointerEvent) => {
    if (this.h.locked?.()) { if (this.ptrs.size) this.reset(); return; }
    const p = this.ptrs.get(e.pointerId);
    if (!p) {
      if ((e.pointerType === 'pen' || e.pointerType === 'mouse') && e.buttons === 0) this.h.hover(this.local(e), e.pointerType);
      return;
    }
    const { x, y } = this.local(e);
    const prevX = p.x, prevY = p.y;
    p.x = x; p.y = y;

    if (this.mode === 'stroke' && e.pointerId === this.strokeId) {
      if (Math.hypot(x - p.sx, y - p.sy) > (p.type === 'touch' ? TOUCH_SLOP : PEN_SLOP)) this.moved = true;
      const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      const pts = (evs.length ? evs : [e]).map((ce) => this.pt(ce));
      this.h.strokeMove(pts);
      if (p.type !== 'touch') this.h.hover(null, p.type);
      return;
    }
    if (this.mode === 'pan' && e.pointerId === this.panId) {
      this.vp.pan(x - prevX, y - prevY);
      this.h.viewChanged();
      return;
    }
    if (this.mode === 'gesture' && this.gesture && (e.pointerId === this.gesture.a || e.pointerId === this.gesture.b)) {
      const a = this.ptrs.get(this.gesture.a), b = this.ptrs.get(this.gesture.b);
      if (!a || !b) return;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      this.vp.pan(cx - this.gesture.cx, cy - this.gesture.cy);
      if (this.gesture.dist > 8 && dist > 8) this.vp.zoomAt(dist / this.gesture.dist, cx, cy);
      this.gesture.dist = dist;
      this.gesture.cx = cx;
      this.gesture.cy = cy;
      this.lastGestureAt = performance.now();
      this.h.viewChanged();
    }
  };

  /** Bir işaretçi kalktı / iptal edildi. */
  private release(e: PointerEvent, cancelled: boolean) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    this.ptrs.delete(e.pointerId);
    if (p.type === 'pen') { this.penDown = false; this.lastPenUp = performance.now(); }

    if (this.mode === 'stroke' && e.pointerId === this.strokeId) {
      this.h.strokeEnd(cancelled ? true : this.moved);
      this.mode = 'idle';
      this.strokeId = -1;
    } else if (this.mode === 'pan' && e.pointerId === this.panId) {
      this.mode = 'idle';
      this.panId = -1;
    } else if (this.mode === 'gesture') {
      const ts = this.touches();
      if (ts.length >= 2) this.beginGesture();
      else if (ts.length === 1) this.beginPan(ts[0].id); // kalan parmak kaydırmaya devam eder, boyamaz
      else { this.mode = 'idle'; this.gesture = null; }
    }
    if (this.ptrs.size === 0 && this.mode !== 'stroke') { this.mode = 'idle'; this.gesture = null; }
  }

  private up = (e: PointerEvent) => this.release(e, false);
  private cancel = (e: PointerEvent) => this.release(e, true);

  private leave = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') this.h.hover(null, e.pointerType);
  };

  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.h.locked?.()) return;
    const { x, y } = this.local(e);
    if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022));
      this.vp.zoomAt(k, x, y);
    } else this.vp.pan(-e.deltaX, -e.deltaY);
    this.h.viewChanged();
  };
}

function prevent(e: Event) {
  if (e.cancelable) e.preventDefault();
}
