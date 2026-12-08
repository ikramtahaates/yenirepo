/**
 * Boyama oturumu: Board + Renderer + InputController + kayıt + kalem tanıma.
 * React arayüzü bu sınıfa abone olur; motor React'tan bağımsızdır.
 */
import { decodeBits, decodeTemplate, encodeBits } from '../core/codec';
import type { InkStroke, Progress, Settings, Template } from '../core/types';
import { saveProgress } from '../storage/db';
import { recognize, type Stroke } from '../modes/mono/recognizer';
import { SYMBOL_SYSTEMS } from '../modes/mono/symbols';
import { Board } from './Board';
import { feedback } from './feedback';
import { InputController } from './InputController';
import { createPainter } from './painters';
import { Renderer, type RenderTheme } from './Renderer';

export interface SessionState {
  painted: number;
  total: number;
  remaining: number[];
  selected: number;
  complete: boolean;
  canUndo: boolean;
  mystery: boolean;
  drawMode: boolean;
  lastRecognition: string | null;
  usingPen: boolean;
  justCompleted: boolean;
}

export class PaintSession {
  readonly board: Board;
  readonly renderer: Renderer;
  readonly input: InputController;
  readonly template: Template;
  private listeners = new Set<() => void>();
  private progress: Progress;
  private saveTimer = 0;
  private lastActive = performance.now();
  private settings: Settings;
  private drawMode = false;
  private pending: { cell: number; strokes: number[][] } | null = null;
  private pendingTimer = 0;
  private lastRecognition: string | null = null;
  private justCompleted = false;
  private destroyed = false;
  readonly drawable: boolean;

  constructor(canvas: HTMLCanvasElement, template: Template, progress: Progress | undefined, settings: Settings) {
    this.template = template;
    this.settings = settings;
    const dec = decodeTemplate(template);
    const painted = progress ? decodeBits(progress.painted, dec.cells.length) : undefined;
    this.board = new Board(dec, painted);
    if (progress?.ink) for (const [k, v] of Object.entries(progress.ink)) this.board.ink.set(Number(k), v);
    const now = Date.now();
    this.progress = progress ?? {
      templateId: template.id, kind: template.kind, painted: '', paintedCount: 0, total: dec.total,
      seconds: 0, mystery: settings.mysteryDefault || !!template.hidden, startedAt: now, updatedAt: now,
    };
    this.drawable = template.kind === 'monochrome' && !!SYMBOL_SYSTEMS[template.symbolSet]?.drawable;
    this.drawMode = this.drawable && settings.monoInput === 'draw';

    const painter = createPainter(template);
    const label = template.kind === 'color' ? (i: number) => String(i + 1) : (i: number) => String(i);
    this.renderer = new Renderer(canvas, this.board, painter, label);
    this.renderer.opts = { mystery: this.progress.mystery, gray: settings.monoPreview === 'gray' && this.board.complete };
    this.renderer.liveInkWidth = settings.penWidth;
    this.applyTheme();
    this.renderer.rebuild();
    const first = this.board.remaining.findIndex((r) => r > 0);
    this.renderer.setSelected(Math.max(0, first));

    feedback.sound = settings.sound;
    feedback.haptics = settings.haptics;

    this.board.events = {
      onCellsChanged: (cells) => this.renderer.updateCells(cells),
      onPaletteDone: (idx) => {
        feedback.colorDone();
        if (this.settings.autoAdvance && !this.board.complete) {
          const next = this.board.nextUnfinished(idx);
          if (next >= 0) this.renderer.setSelected(next);
        }
        this.emit();
      },
      onComplete: () => this.onComplete(),
    };

    this.input = new InputController(canvas, this.renderer.vp, {
      paintStart: () => this.board.beginStroke(),
      paintCell: (i) => {
        if (this.board.complete) return;
        if (this.board.tryPaint(i, this.renderer.selected)) { feedback.paint(); this.touchActive(); }
      },
      paintEnd: (tapCell) => {
        const n = this.board.strokeLength;
        this.board.endStroke();
        if (tapCell !== null && n === 0 && this.board.isPaintable(tapCell)) {
          this.renderer.flashWrong(tapCell);
          feedback.wrong();
        }
        if (n) this.changed();
        else this.emit();
      },
      paintRevert: () => { this.board.revertStroke(); this.emit(); },
      drawPoint: (x, y, first) => this.drawPoint(x, y, first),
      drawEnd: () => this.drawEnd(),
      viewChanged: () => this.renderer.viewMoved(),
      drawMode: () => this.drawMode && !this.board.complete,
      penPansWithFinger: () => this.settings.penPansWithFinger,
    });

    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.flush);
    // Otomatik testler ve hata ayıklama için erişim noktası
    (window as unknown as { __paintSession?: PaintSession }).__paintSession = this;
  }

  // ---- durum -----------------------------------------------------------------
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const l of this.listeners) l();
  }
  getState(): SessionState {
    return {
      painted: this.board.paintedCount,
      total: this.board.total,
      remaining: Array.from(this.board.remaining),
      selected: this.renderer.selected,
      complete: this.board.complete,
      canUndo: this.board.canUndo(),
      mystery: this.progress.mystery,
      drawMode: this.drawMode,
      lastRecognition: this.lastRecognition,
      usingPen: this.input.usingPen,
      justCompleted: this.justCompleted,
    };
  }

  get seconds() {
    return this.progress.seconds;
  }

  applyTheme() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
    const theme: RenderTheme = {
      bg: v('--canvas-bg', '#f6f1ea'),
      grid: v('--grid', 'rgba(60,50,70,0.16)'),
      number: '#6b6475',
      highlight: v('--highlight', 'rgba(150,120,210,0.38)'),
      accent: v('--accent', '#c58ab0'),
      dark: document.documentElement.dataset.theme === 'dark',
    };
    this.renderer.theme = theme;
    this.renderer.opts = { ...this.renderer.opts, dark: theme.dark };
    this.renderer.invalidate();
  }

  updateSettings(s: Settings) {
    this.settings = s;
    feedback.sound = s.sound;
    feedback.haptics = s.haptics;
    this.renderer.liveInkWidth = s.penWidth;
    const gray = s.monoPreview === 'gray' && this.board.complete;
    if (gray !== !!this.renderer.opts.gray) { this.renderer.opts = { ...this.renderer.opts, gray }; this.renderer.rebuild(); }
  }

  // ---- eylemler ----------------------------------------------------------------
  select(i: number) {
    this.renderer.setSelected(i);
    this.emit();
  }

  undo() {
    if (!this.board.canUndo()) return;
    this.board.undo();
    this.changed();
  }

  /** Seçili rengin (bitti ise sıradakinin) ekrana en yakın hücresini gösterir. */
  hint() {
    if (this.board.complete) return;
    let sel = this.renderer.selected;
    if (this.board.remaining[sel] === 0) {
      sel = this.board.nextUnfinished(sel);
      if (sel < 0) return;
      this.renderer.setSelected(sel);
    }
    const vp = this.renderer.vp;
    const c = vp.toCell(vp.viewW / 2, vp.viewH / 2);
    const i = this.board.findNearest(sel, c.cx, c.cy);
    if (i < 0) return;
    const x = i % this.board.w, y = (i / this.board.w) | 0;
    this.renderer.animateTo(vp.centerOn(x, y, Math.max(vp.scale, 30)));
    setTimeout(() => this.renderer.pulseAt(i), 300);
    this.emit();
  }

  toggleMystery() {
    this.progress.mystery = !this.progress.mystery;
    this.renderer.opts = { ...this.renderer.opts, mystery: this.progress.mystery };
    this.renderer.rebuild();
    this.changed();
  }

  setDrawMode(on: boolean) {
    this.drawMode = on && this.drawable;
    this.emit();
  }

  fit() {
    const vp = this.renderer.vp;
    this.renderer.animateTo(vp.centerOn((this.board.w - 1) / 2, (this.board.h - 1) / 2, vp.fitScale()), 300);
  }

  zoom(f: number) {
    const vp = this.renderer.vp;
    this.renderer.animateTo({ ...vp.centerOn(vp.toCell(vp.viewW / 2, vp.viewH / 2).cx - 0.5, vp.toCell(vp.viewW / 2, vp.viewH / 2).cy - 0.5, vp.scale * f) }, 220);
  }

  // ---- kalemle çizim (monokrom) --------------------------------------------------
  private drawPoint(x: number, y: number, first: boolean) {
    const vp = this.renderer.vp;
    if (first) {
      const cell = vp.cellIndexAt(x, y);
      if (this.pending && this.pending.cell !== cell) this.finalizeDrawing();
      clearTimeout(this.pendingTimer);
      if (!this.pending) this.pending = { cell, strokes: [] };
      this.pending.strokes.push([x, y]);
    } else if (this.pending) {
      const st = this.pending.strokes[this.pending.strokes.length - 1];
      st.push(x, y);
    }
    this.renderer.liveInk = this.pending?.strokes ?? [];
    this.renderer.invalidate();
  }

  private drawEnd() {
    clearTimeout(this.pendingTimer);
    this.pendingTimer = window.setTimeout(() => this.finalizeDrawing(), 650);
  }

  private finalizeDrawing() {
    clearTimeout(this.pendingTimer);
    const p = this.pending;
    this.pending = null;
    this.renderer.liveInk = [];
    this.renderer.invalidate();
    if (!p || p.cell < 0 || this.template.kind !== 'monochrome') return;
    const vp = this.renderer.vp;
    const cx = p.cell % this.board.w, cy = (p.cell / this.board.w) | 0;
    const strokes: Stroke[] = p.strokes.map((s) => {
      const pts = [];
      for (let k = 0; k < s.length; k += 2) pts.push({ x: (s[k] - vp.tx) / vp.scale - cx, y: (s[k + 1] - vp.ty) / vp.scale - cy });
      return pts;
    });
    const res = recognize(strokes);
    const names: Record<string, string> = { dot: '•', slash: '/', backslash: '\\', cross: '×', star: '✳', fill: '■' };
    this.lastRecognition = res.symbol ? names[res.symbol] : '?';
    if (!this.board.isPaintable(p.cell)) { this.emit(); return; }
    const target = this.board.cells[p.cell];
    const want = this.template.palette[target] as { symbol: string };
    if (res.symbol && res.symbol === want.symbol) {
      const ink: InkStroke[] | undefined = this.settings.keepHandInk
        ? strokes.map((s) => simplify(s).flatMap((q) => [clamp255(q.x * 255), clamp255(q.y * 255)]))
        : undefined;
      this.board.tryPaint(p.cell, target, ink);
      feedback.paint();
      this.touchActive();
      this.changed();
    } else {
      this.renderer.flashWrong(p.cell);
      feedback.wrong();
      this.emit();
    }
  }

  // ---- kayıt -------------------------------------------------------------------
  private touchActive() {
    const now = performance.now();
    const dt = (now - this.lastActive) / 1000;
    this.progress.seconds += Math.min(dt, 20); // uzun aralar boyama süresine sayılmaz
    this.lastActive = now;
  }

  private changed() {
    this.emit();
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(this.flush, 700);
  }

  flush = () => {
    clearTimeout(this.saveTimer);
    const p = this.progress;
    p.painted = encodeBits(this.board.painted);
    p.paintedCount = this.board.paintedCount;
    p.total = this.board.total;
    p.updatedAt = Date.now();
    if (this.board.ink.size) p.ink = Object.fromEntries(this.board.ink);
    else delete p.ink;
    if (this.board.complete && !p.completedAt) p.completedAt = Date.now();
    return saveProgress(p).catch((e) => console.error('Kayıt hatası', e));
  };

  private onVisibility = () => {
    if (document.visibilityState === 'hidden') void this.flush();
    else this.lastActive = performance.now();
  };

  private onComplete() {
    this.justCompleted = true;
    this.renderer.showGuides = false;
    if (this.settings.monoPreview === 'gray' && this.template.kind === 'monochrome') {
      this.renderer.opts = { ...this.renderer.opts, gray: true };
      this.renderer.rebuild();
    }
    this.renderer.animateTo({ ...this.renderer.vp.centerOn((this.board.w - 1) / 2, (this.board.h - 1) / 2, this.renderer.vp.fitScale(24)) }, 700);
    feedback.complete();
    this.progress.completedAt = Date.now();
    void this.flush();
    this.emit();
  }

  ackCompletion() {
    this.justCompleted = false;
    this.emit();
  }

  /** Yüksek çözünürlüklü PNG (rehber çizgileri ve numaralar olmadan). */
  async exportPng(): Promise<Blob> {
    const cellPx = this.template.kind === 'monochrome' ? 32 : Math.max(16, Math.ceil(2048 / Math.max(this.board.w, this.board.h)));
    const c = this.renderer.renderFinal(cellPx, { mystery: false, gray: this.renderer.opts.gray });
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG üretilemedi'))), 'image/png'));
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.pending) this.finalizeDrawing();
    void this.flush();
    this.input.destroy();
    this.renderer.destroy();
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.flush);
    this.listeners.clear();
  }
}

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** Nokta sayısını azalt (kayıt boyutu için): ~0.04 hücre aralıklarla örnekle. */
function simplify(s: Stroke): Stroke {
  if (s.length <= 2) return s;
  const out = [s[0]];
  for (let i = 1; i < s.length - 1; i++) {
    const l = out[out.length - 1];
    if (Math.hypot(s[i].x - l.x, s[i].y - l.y) > 0.04) out.push(s[i]);
  }
  out.push(s[s.length - 1]);
  return out;
}
