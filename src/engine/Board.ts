/**
 * Oyun durumu (çizimden bağımsız, saf mantık). İki mod ve iki giriş yöntemi
 * (dokunarak doldurma / akıllı manuel boyama) aynı Board'u kullanır.
 *
 * Hücre durumları:
 *  - boş            : maske yok, painted = 0
 *  - kısmen boyalı  : renkli modda alt piksel maskesi (masks), monokrom modda
 *                     bekleyen el çizimi (pending)
 *  - tamamlanmış    : painted = 1 (maske/bekleyen çizim silinir)
 *
 * Geri alma: her kalem/parmak hareketi (darbe) tek bir kayıt oluşturur. Kayıt,
 * darbenin dokunduğu her hücrenin DARBE ÖNCESİ anlık görüntüsünü tutar; böylece
 * otomatik tamamlanan hücreler de dahil hepsi önceki hâline döner.
 */
import { BLANK, type DecodedTemplate, type InkStroke } from '../core/types';
import { BITS, countBits, maskFromBase64, maskToBase64, newMask, stampCapsule } from './coverage';

interface Snapshot {
  i: number;
  painted: number;
  mask: Uint32Array | null;
  pending: InkStroke[] | null;
  ink: InkStroke[] | undefined;
}

export interface UndoEntry {
  cells: number[];
  prev: Snapshot[];
}

export interface BoardEvents {
  /** Bölüm bölüm boyamada etkin bölüm tamamlandı. */
  onSectionDone?(section: number): void;
  onCellsChanged?(cells: number[]): void;
  onCellsCompleted?(cells: number[], auto: boolean): void;
  onPaletteDone?(paletteIndex: number): void;
  onComplete?(): void;
  onProgress?(painted: number, total: number): void;
}

export interface StampResult {
  /** Maskesi değişen hücreler (tamamlananlar dahil). */
  changed: number[];
  /** Bu adımda otomatik tamamlanan hücreler (doluluk sırasına göre, yüksekten düşüğe). */
  completed: number[];
}

export class Board {
  readonly w: number;
  readonly h: number;
  readonly cells: Uint8Array;
  readonly painted: Uint8Array;
  readonly remaining: Uint32Array;
  readonly total: number;
  paintedCount = 0;
  /** Tamamlanmış hücrelerdeki el çizimi mürekkebi (monokrom, "el çizimini koru"). */
  ink = new Map<number, InkStroke[]>();
  /** Kısmen boyanmış hücrelerin alt piksel maskeleri (renkli manuel boyama). */
  readonly masks = new Map<number, Uint32Array>();
  private maskBits = new Map<number, number>();
  /** Henüz tanınmamış el çizimleri (monokrom manuel çizim). */
  readonly pending = new Map<number, InkStroke[]>();
  /** Otomatik tamamlama eşiği (0..1). 1 = tamamen manuel. */
  threshold = 0.85;
  private undoStack: UndoEntry[] = [];
  private undoBytes = 0;
  private stroke: (UndoEntry & { seen: Set<number> }) | null = null;
  events: BoardEvents = {};

  // ---- bölüm bölüm boyama (v0.3.0) --------------------------------------------
  /** Dört bölüm sınırı: sol üst, sağ üst, sol alt, sağ alt (x1/y1 hariç). */
  sections: { x0: number; y0: number; x1: number; y1: number }[] | null = null;
  /** Etkin bölüm; -1 = bölüm sınırı yok (tüm resim). */
  activeSection = -1;
  private midX = 0;
  private midY = 0;
  secTotal = new Uint32Array(4);
  secPainted = new Uint32Array(4);
  /** [bölüm × palet] kalan hücre sayıları; numaralar global kalır. */
  secRemaining = new Uint32Array(0);
  /** [bölüm × palet] bölümde bu renk/sembol hiç var mı (palet süzgeci). */
  secHas = new Uint8Array(0);

  constructor(public readonly tpl: DecodedTemplate, painted?: Uint8Array) {
    this.w = tpl.meta.width;
    this.h = tpl.meta.height;
    this.cells = tpl.cells;
    this.total = tpl.total;
    this.painted = painted ? painted.slice() : new Uint8Array(this.cells.length);
    this.remaining = tpl.counts.slice();
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i] === BLANK) { this.painted[i] = 0; continue; }
      if (this.painted[i]) { this.remaining[this.cells[i]]--; this.paintedCount++; }
    }
  }

  get complete() {
    return this.paintedCount >= this.total;
  }

  /**
   * Bölümleri kurar. Bölme noktası ceil(w/2), ceil(h/2): tek sayılı boyutlarda
   * hiçbir hücre kaybolmaz ve hiçbir hücre iki bölüme girmez.
   */
  enableSections() {
    const mx = Math.ceil(this.w / 2), my = Math.ceil(this.h / 2);
    this.midX = mx; this.midY = my;
    this.sections = [
      { x0: 0, y0: 0, x1: mx, y1: my }, { x0: mx, y0: 0, x1: this.w, y1: my },
      { x0: 0, y0: my, x1: mx, y1: this.h }, { x0: mx, y0: my, x1: this.w, y1: this.h },
    ];
    const P = this.remaining.length;
    this.secTotal = new Uint32Array(4);
    this.secPainted = new Uint32Array(4);
    this.secRemaining = new Uint32Array(4 * P);
    this.secHas = new Uint8Array(4 * P);
    for (let i = 0; i < this.cells.length; i++) {
      const v = this.cells[i];
      if (v === BLANK) continue;
      const s = this.sectionOf(i);
      this.secHas[s * P + v] = 1;
      this.secTotal[s]++;
      if (this.painted[i]) this.secPainted[s]++;
      else this.secRemaining[s * P + v]++;
    }
    // Sıra her zaman 1 → 2 → 3 → 4: ilk tamamlanmamış bölüm
    if (this.activeSection < 0 || this.activeSection > 3 || this.sectionDone(this.activeSection)) this.activeSection = this.firstUnfinishedSection(0);
  }

  /** Etkin bölümde (bölüm yoksa tümünde) bu palet girdisi kullanılıyor mu. */
  usedInView(p: number): boolean {
    if (!this.sections || this.activeSection < 0) return true;
    return this.secHas[this.activeSection * this.remaining.length + p] === 1;
  }

  sectionOf(i: number): number {
    const x = i % this.w, y = (i / this.w) | 0;
    return (y < this.midY ? 0 : 2) + (x < this.midX ? 0 : 1);
  }

  sectionDone(s: number) {
    return this.secPainted[s] >= this.secTotal[s];
  }

  firstUnfinishedSection(from = 0): number {
    for (let k = 0; k < 4; k++) { const s = (from + k) % 4; if (!this.sectionDone(s)) return s; }
    return -1;
  }

  /** Etkin bölümde (bölüm yoksa tüm resimde) palet girdisinin kalan hücresi. */
  remainingIn(p: number): number {
    if (!this.sections || this.activeSection < 0) return this.remaining[p];
    return this.secRemaining[this.activeSection * this.remaining.length + p];
  }

  isPaintable(i: number) {
    if (i < 0 || i >= this.cells.length || this.cells[i] === BLANK || this.painted[i]) return false;
    // Bölüm bölüm boyamada yalnızca etkin bölüm boyanabilir (diğerlerine taşma olmaz)
    if (this.sections && this.activeSection >= 0 && this.sectionOf(i) !== this.activeSection) return false;
    return true;
  }

  /** Hücre seçili numaraya göre boyanabilir mi (gri hücreler kapalıdır). */
  isEligible(i: number, paletteIndex: number) {
    return this.isPaintable(i) && this.cells[i] === paletteIndex;
  }

  /** 0..1 doluluk (tamamlanmış = 1). */
  coverageOf(i: number): number {
    if (this.painted[i]) return 1;
    return (this.maskBits.get(i) ?? 0) / BITS;
  }

  // ---- darbe ve anlık görüntü -------------------------------------------------
  beginStroke() {
    this.stroke = { cells: [], prev: [], seen: new Set() };
  }

  private snap(i: number) {
    const s = this.stroke;
    if (!s || s.seen.has(i)) return;
    s.seen.add(i);
    s.cells.push(i);
    const m = this.masks.get(i);
    const p = this.pending.get(i);
    s.prev.push({ i, painted: this.painted[i], mask: m ? m.slice() : null, pending: p ? p.map((x) => x.slice()) : null, ink: this.ink.get(i) });
  }

  endStroke() {
    if (this.stroke && this.stroke.cells.length) {
      const { cells, prev } = this.stroke;
      this.undoStack.push({ cells, prev });
      this.undoBytes += entryBytes(prev);
      // Bellek sınırı: en fazla 300 adım ve ~16 MB anlık görüntü
      while (this.undoStack.length > 300 || (this.undoBytes > 16 * 1024 * 1024 && this.undoStack.length > 1)) {
        this.undoBytes -= entryBytes(this.undoStack.shift()!.prev);
      }
    }
    this.stroke = null;
  }

  /** Geri alma geçmişini mühürle (ör. bölüm tamamlandı: tamamlanan bölüm geri alınamaz). */
  sealUndo() {
    this.undoStack = [];
    this.undoBytes = 0;
    // Süren darbe de mühürlenir: tamamlanan bölümün son hücresi geri alınamaz
    if (this.stroke) this.stroke = { cells: [], prev: [], seen: new Set() };
  }

  /** Henüz onaylanmamış darbeyi geri alır (ör. iki parmak hareketi başladı). */
  revertStroke() {
    const s = this.stroke;
    this.stroke = null;
    if (s) this.restore(s.prev);
  }

  get strokeLength() {
    return this.stroke?.cells.length ?? 0;
  }

  get strokeActive() {
    return this.stroke !== null;
  }

  canUndo() {
    return this.undoStack.length > 0 && !this.complete;
  }

  undo(): number[] {
    const e = this.undoStack.pop();
    if (!e) return [];
    this.undoBytes -= entryBytes(e.prev);
    this.restore(e.prev);
    return e.cells;
  }

  private restore(prev: Snapshot[]) {
    if (!prev.length) return;
    for (const s of prev) {
      const i = s.i;
      if (this.painted[i] && !s.painted) {
        this.painted[i] = 0;
        this.paintedCount--;
        this.remaining[this.cells[i]]++;
        if (this.sections) { const sec = this.sectionOf(i); this.secPainted[sec]--; this.secRemaining[sec * this.remaining.length + this.cells[i]]++; }
      }
      if (s.ink) this.ink.set(i, s.ink); else this.ink.delete(i);
      if (s.mask) { this.masks.set(i, s.mask.slice()); this.maskBits.set(i, countBits(s.mask)); }
      else { this.masks.delete(i); this.maskBits.delete(i); }
      if (s.pending) this.pending.set(i, s.pending.map((x) => x.slice()));
      else this.pending.delete(i);
    }
    const cells = prev.map((s) => s.i);
    this.events.onCellsChanged?.(cells);
    this.events.onProgress?.(this.paintedCount, this.total);
  }

  // ---- tamamlama ----------------------------------------------------------------
  private completeCell(i: number, ink?: InkStroke[]) {
    this.snap(i);
    this.painted[i] = 1;
    this.paintedCount++;
    this.masks.delete(i);
    this.maskBits.delete(i);
    this.pending.delete(i);
    if (ink) this.ink.set(i, ink);
    if (this.sections) { const sec = this.sectionOf(i); this.secPainted[sec]++; this.secRemaining[sec * this.remaining.length + this.cells[i]]--; }
    return --this.remaining[this.cells[i]];
  }

  private afterComplete(cells: number[], auto: boolean) {
    if (!cells.length) return;
    this.events.onCellsChanged?.(cells);
    this.events.onCellsCompleted?.(cells, auto);
    this.events.onProgress?.(this.paintedCount, this.total);
    const done = new Set<number>();
    for (const i of cells) if (this.remainingIn(this.cells[i]) === 0) done.add(this.cells[i]);
    for (const p of done) this.events.onPaletteDone?.(p);
    if (this.sections && this.activeSection >= 0 && this.sectionDone(this.activeSection)) this.events.onSectionDone?.(this.activeSection);
    if (this.complete) this.events.onComplete?.();
  }

  /**
   * Dokunarak doldurma: hücreyi seçili palet girdisiyle tamamen boyar.
   * Kısmen boyanmış hücre de tamamlanır. Doğruysa true.
   */
  tryPaint(i: number, paletteIndex: number, ink?: InkStroke[]): boolean {
    if (!this.isEligible(i, paletteIndex)) return false;
    const standalone = !this.stroke;
    if (standalone) this.beginStroke();
    this.completeCell(i, ink);
    if (standalone) this.endStroke();
    this.afterComplete([i], false);
    return true;
  }

  /**
   * Akıllı manuel boyama: A→B fırça kapsülünü, kapsadığı ve SEÇİLİ numaraya
   * sahip her uygun hücrenin maskesine ayrı ayrı döşer (akıllı sınır koruması:
   * gri, farklı numaralı ve tamamlanmış hücrelere hiçbir şey yazılmaz).
   * Eşiğe ulaşan hücreler en yüksek doluluktan başlayarak tamamlanır.
   */
  stampSegment(ax: number, ay: number, ra: number, bx: number, by: number, rb: number, paletteIndex: number): StampResult {
    const r = Math.max(ra, rb);
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)), x1 = Math.min(this.w - 1, Math.floor(Math.max(ax, bx) + r));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r)), y1 = Math.min(this.h - 1, Math.floor(Math.max(ay, by) + r));
    const changed: number[] = [];
    const reached: number[] = [];
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * this.w + x;
        if (!this.isEligible(i, paletteIndex)) continue;
        let m = this.masks.get(i);
        // Kapsül hücreye hiç değmiyorsa anlık görüntü almadan geç
        if (!m) {
          const probe = newMask();
          if (!stampCapsule(probe, x, y, ax, ay, ra, bx, by, rb)) continue;
          this.snap(i);
          m = probe;
          this.masks.set(i, m);
          this.maskBits.set(i, countBits(m));
        } else {
          const before = this.maskBits.get(i) ?? 0;
          // Değişiklik olacaksa önce anlık görüntü al
          const trial = m.slice();
          const add = stampCapsule(trial, x, y, ax, ay, ra, bx, by, rb);
          if (!add) continue;
          this.snap(i);
          m.set(trial);
          this.maskBits.set(i, before + add);
        }
        changed.push(i);
        if ((this.maskBits.get(i) ?? 0) / BITS >= this.threshold - 1e-9) reached.push(i);
      }
    // Öncelik: en yüksek doluluk
    reached.sort((a, b) => (this.maskBits.get(b) ?? 0) - (this.maskBits.get(a) ?? 0));
    for (const i of reached) this.completeCell(i);
    if (changed.length) this.events.onCellsChanged?.(changed);
    this.afterComplete(reached, true);
    return { changed, completed: reached };
  }

  // ---- monokrom bekleyen el çizimi -------------------------------------------
  addPendingStroke(i: number, stroke: InkStroke) {
    if (!this.isPaintable(i)) return;
    this.snap(i);
    const list = this.pending.get(i) ?? [];
    list.push(stroke);
    this.pending.set(i, list);
  }

  /** Mevcut (son) bekleyen çizgiye nokta ekler. */
  extendPendingStroke(i: number, pts: number[]) {
    const list = this.pending.get(i);
    if (!list?.length) return;
    list[list.length - 1].push(...pts);
  }

  clearPending(i: number) {
    if (!this.pending.has(i)) return;
    this.snap(i);
    this.pending.delete(i);
    this.events.onCellsChanged?.([i]);
  }

  /** Tanınan sembolle hücreyi tamamlar (darbe dışından da çağrılabilir). */
  completeRecognized(i: number, ink?: InkStroke[]): boolean {
    if (!this.isPaintable(i)) return false;
    this.completeCell(i, ink);
    this.afterComplete([i], true);
    return true;
  }

  // ---- arama -------------------------------------------------------------------
  findNearest(paletteIndex: number, fromX: number, fromY: number): number {
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i] !== paletteIndex || !this.isPaintable(i)) continue;
      const x = i % this.w, y = (i / this.w) | 0;
      const d = (x - fromX) ** 2 + (y - fromY) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  nextUnfinished(after: number): number {
    const n = this.remaining.length;
    for (let k = 1; k <= n; k++) {
      const j = (after + k) % n;
      if (this.remainingIn(j) > 0) return j;
    }
    return -1;
  }

  // ---- kayıt -------------------------------------------------------------------
  exportMasks(): Record<number, string> | undefined {
    if (!this.masks.size) return undefined;
    const o: Record<number, string> = {};
    for (const [i, m] of this.masks) o[i] = maskToBase64(m);
    return o;
  }

  /**
   * v0.3.0 kompakt kayıt: tüm kısmi maskeler tek bir ikili blokta
   * (indeksler Uint32 + maske bitleri), base64. Hücre başına nesne/anahtar yükü yok.
   */
  exportMaskPack(): { idx: string; bits: string; n: number } | undefined {
    if (!this.masks.size) return undefined;
    const n = this.masks.size;
    const idx = new Uint32Array(n), bits = new Uint32Array(n * 32);
    let k = 0;
    for (const [i, m] of this.masks) { idx[k] = i; bits.set(m, k * 32); k++; }
    return { idx: u8ToB64(new Uint8Array(idx.buffer)), bits: u8ToB64(new Uint8Array(bits.buffer)), n };
  }

  importMaskPack(p: { idx: string; bits: string; n: number } | undefined) {
    if (!p) return;
    const idx = new Uint32Array(b64ToU8(p.idx).buffer), bits = new Uint32Array(b64ToU8(p.bits).buffer);
    for (let k = 0; k < p.n; k++) {
      const i = idx[k];
      if (!this.isPaintableIgnoringSection(i)) continue;
      const m = bits.slice(k * 32, k * 32 + 32);
      this.masks.set(i, m);
      this.maskBits.set(i, countBits(m));
    }
  }

  private isPaintableIgnoringSection(i: number) {
    return i >= 0 && i < this.cells.length && this.cells[i] !== BLANK && !this.painted[i];
  }

  importMasks(o: Record<string, string> | undefined) {
    if (!o) return;
    for (const [k, v] of Object.entries(o)) {
      const i = Number(k);
      if (!this.isPaintableIgnoringSection(i)) continue;
      const m = maskFromBase64(v);
      this.masks.set(i, m);
      this.maskBits.set(i, countBits(m));
    }
  }

  exportPending(): Record<number, InkStroke[]> | undefined {
    return this.pending.size ? Object.fromEntries(this.pending) : undefined;
  }

  importPending(o: Record<string, InkStroke[]> | undefined) {
    if (!o) return;
    for (const [k, v] of Object.entries(o)) if (this.isPaintableIgnoringSection(Number(k))) this.pending.set(Number(k), v);
  }

  /** Testler için: bir hücreye doğrudan maske yerleştirir. */
  _injectMask(i: number, m: Uint32Array) {
    this.masks.set(i, m);
    this.maskBits.set(i, countBits(m));
  }
}

function entryBytes(prev: Snapshot[]): number {
  let b = 0;
  for (const s of prev) b += 48 + (s.mask ? s.mask.byteLength : 0) + (s.pending ? s.pending.reduce((a, x) => a + x.length * 8, 0) : 0);
  return b;
}

function u8ToB64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000)));
  return btoa(s);
}
function b64ToU8(b64: string): Uint8Array {
  const s = atob(b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
