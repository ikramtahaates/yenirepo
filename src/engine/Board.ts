/**
 * Oyun durumu (çizimden bağımsız, saf mantık): hangi hücre boyandı, kalanlar,
 * geri alma yığını, ipucu arama. İki mod da aynı Board'u kullanır.
 */
import { BLANK, type DecodedTemplate, type InkStroke } from '../core/types';

export interface UndoEntry {
  cells: number[];
}

export interface BoardEvents {
  onCellsChanged?(cells: number[]): void;
  onPaletteDone?(paletteIndex: number): void;
  onComplete?(): void;
  onProgress?(painted: number, total: number): void;
}

export class Board {
  readonly w: number;
  readonly h: number;
  readonly cells: Uint8Array;
  readonly painted: Uint8Array;
  readonly remaining: Uint32Array;
  readonly total: number;
  paintedCount = 0;
  /** Elle çizilmiş mürekkep (monokrom). */
  ink = new Map<number, InkStroke[]>();
  private undoStack: UndoEntry[] = [];
  private stroke: number[] | null = null;
  events: BoardEvents = {};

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

  isPaintable(i: number) {
    return i >= 0 && i < this.cells.length && this.cells[i] !== BLANK && !this.painted[i];
  }

  beginStroke() {
    this.stroke = [];
  }

  /** Hücreyi seçili palet girdisiyle boyamayı dener. Doğruysa true. */
  tryPaint(i: number, paletteIndex: number, ink?: InkStroke[]): boolean {
    if (!this.isPaintable(i) || this.cells[i] !== paletteIndex) return false;
    this.painted[i] = 1;
    this.paintedCount++;
    if (ink) this.ink.set(i, ink);
    const left = --this.remaining[paletteIndex];
    if (this.stroke) this.stroke.push(i);
    else this.undoStack.push({ cells: [i] });
    this.events.onCellsChanged?.([i]);
    this.events.onProgress?.(this.paintedCount, this.total);
    if (left === 0) this.events.onPaletteDone?.(paletteIndex);
    if (this.complete) this.events.onComplete?.();
    return true;
  }

  endStroke() {
    if (this.stroke && this.stroke.length) {
      this.undoStack.push({ cells: this.stroke });
      if (this.undoStack.length > 300) this.undoStack.shift();
    }
    this.stroke = null;
  }

  /** Henüz yapılmış, onaylanmamış darbeyi geri alır (iki parmak hareketi başlarsa). */
  revertStroke() {
    if (!this.stroke) return;
    const cells = this.stroke;
    this.stroke = null;
    this.unpaint(cells);
  }

  get strokeLength() {
    return this.stroke?.length ?? 0;
  }

  canUndo() {
    return this.undoStack.length > 0 && !this.complete;
  }

  undo(): number[] {
    const e = this.undoStack.pop();
    if (!e) return [];
    this.unpaint(e.cells);
    return e.cells;
  }

  private unpaint(cells: number[]) {
    for (const i of cells) {
      if (!this.painted[i]) continue;
      this.painted[i] = 0;
      this.paintedCount--;
      this.remaining[this.cells[i]]++;
      this.ink.delete(i);
    }
    this.events.onCellsChanged?.(cells);
    this.events.onProgress?.(this.paintedCount, this.total);
  }

  /** Verilen palet girdisinin, (fromX, fromY)'ye en yakın boyanmamış hücresi. */
  findNearest(paletteIndex: number, fromX: number, fromY: number): number {
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i] !== paletteIndex || this.painted[i]) continue;
      const x = i % this.w, y = (i / this.w) | 0;
      const d = (x - fromX) ** 2 + (y - fromY) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /** Bitmemiş ilk palet girdisi (verilen indeksten sonra, döngüsel). */
  nextUnfinished(after: number): number {
    const n = this.remaining.length;
    for (let k = 1; k <= n; k++) {
      const j = (after + k) % n;
      if (this.remaining[j] > 0) return j;
    }
    return -1;
  }
}
