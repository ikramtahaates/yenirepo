/**
 * Boyama oturumu: Board + Renderer + InputController + kayıt + giriş yöntemleri.
 * React arayüzü bu sınıfa abone olur; motor React'tan bağımsızdır.
 *
 * Giriş yöntemleri (aynı motor, istenildiği an değiştirilebilir, ilerleme korunur):
 *  - 'brush' (varsayılan, tablet): AKILLI MANUEL BOYAMA
 *      renkli   → fırça izi, seçili numaradaki uygun hücrelerin alt piksel maskelerine
 *                 kırpılarak işlenir; doluluk eşiğinde (%85) hücre otomatik tamamlanır.
 *      monokrom → el çizimi uygun hücrelere kırpılır, beklenen sembolle geometrik
 *                 olarak karşılaştırılır; yeterli benzerlikte otomatik tamamlanır.
 *  - 'tap' (varsayılan, telefon): DOKUNARAK DOLDURMA — dokunulan/sürüklenen uygun
 *      hücre tamamen dolar (monokromda sembol yerleşir).
 */
import { decodeBits, decodeTemplate, encodeBits } from '../core/codec';
import type { InkStroke, InputMode, Progress, Settings, Template } from '../core/types';
import { saveProgress } from '../storage/db';
import { matchSymbol, recognize, toleranceFor, type Stroke } from '../modes/mono/recognizer';
import { Board } from './Board';
import { deviceDefaultMode } from './device';
import { feedback } from './feedback';
import { InputController, type InputPoint } from './InputController';
import { createPainter, MonoPainter } from './painters';
import { safeCellPx } from './export';
import { Renderer, type RenderTheme } from './Renderer';

export interface SessionState {
  painted: number;
  total: number;
  remaining: number[];
  selected: number;
  complete: boolean;
  canUndo: boolean;
  mystery: boolean;
  inputMode: InputMode;
  lastRecognition: string | null;
  usingPen: boolean;
  justCompleted: boolean;
  partialCells: number;
  /** El (kaydırma) modu: tek parmak/kalem resmi taşır, boyamaz. */
  panMode: boolean;
  /** Etkin görünümde (bölüm veya tüm resim) her palet girdisinin kalan hücresi. */
  remainingInView: number[];
  /** Palette gösterilecek girdiler (bölümde kullanılanlar); numaralar global. */
  paletteVisible: boolean[];
  /** Bölüm bölüm boyama durumu (yoksa null). */
  sections: null | { active: number; done: boolean[]; activePct: number; activeLeft: number; phase: Phase; message: string | null };
  totalPct: number;
}

export type Phase = 'play' | 'intro' | 'transition' | 'final';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const SYMBOL_CHARS: Record<string, string> = { dot: '•', slash: '/', backslash: '\\', cross: '×', star: '✳', fill: '■' };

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
  private inputMode: InputMode;
  private lastRecognition: string | null = null;
  private justCompleted = false;
  private destroyed = false;
  /** v0.5.0: "Eseri sıfırla" — oturum kaydetmeden kapanır; süren kayıt beklenir. */
  private discarded = false;
  private saving: Promise<unknown> = Promise.resolve();
  /** Dokunarak doldurma: sürüklemede son hücre. */
  private lastCell = -1;
  private strokeStartCell = -1;
  /** Fırça: son örnek (hücre uzayı) ve yarıçap. */
  private last: { x: number; y: number; r: number } | null = null;
  /** Monokrom çizim: bu darbede açık olan hücre parçaları. */
  private openPieces = new Set<number>();
  private touchedAt = new Map<number, number>();
  private evalTimer = 0;
  private panMode = false;
  private phase: Phase = 'play';
  private sectionMessage: string | null = null;
  private savedViewPending = true;
  private reduceMotion = false;
  readonly drawable = true;

  constructor(canvas: HTMLCanvasElement, template: Template, progress: Progress | undefined, settings: Settings, opts: { sections?: boolean } = {}) {
    this.template = template;
    this.settings = settings;
    const dec = decodeTemplate(template);
    const painted = progress ? decodeBits(progress.painted, dec.cells.length) : undefined;
    this.board = new Board(dec, painted);
    this.board.threshold = settings.autoFill;
    if (progress?.ink) for (const [k, v] of Object.entries(progress.ink)) this.board.ink.set(Number(k), v);
    this.board.importMasks(progress?.masks);
    this.board.importMaskPack(progress?.maskPack);
    // Bölüm bölüm boyama: kayıtlıysa onu, yoksa seçimi / şablon varsayılanını kullan
    const wantSections = progress?.sections?.enabled ?? opts.sections ?? template.playMode === 'sections';
    if (wantSections && Math.max(template.width, template.height) >= 120) {
      this.board.activeSection = progress?.sections ? progress.sections.active : -1;
      this.board.enableSections();
    }
    this.reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.board.importPending(progress?.pending);
    const now = Date.now();
    this.progress = progress ?? {
      templateId: template.id, kind: template.kind, painted: '', paintedCount: 0, total: dec.total,
      seconds: 0, mystery: settings.mysteryDefault || !!template.hidden, startedAt: now, updatedAt: now,
    };
    this.inputMode = settings.inputMode === 'auto' ? deviceDefaultMode() : settings.inputMode;

    const painter = createPainter(template);
    const label = template.kind === 'color' ? (i: number) => String(i + 1) : (i: number) => String(i);
    this.renderer = new Renderer(canvas, this.board, painter, label);
    this.renderer.opts = { mystery: this.progress.mystery, gray: settings.monoPreview === 'gray' && this.board.complete };
    this.renderer.inkWidth = 0.09 * settings.penWidth;
    this.applyTheme();
    this.renderer.rebuild();
    const saved = progress?.selected;
    const first = saved !== undefined && this.board.remaining[saved] > 0 ? saved : this.board.remaining.findIndex((r) => r > 0);
    this.renderer.setSelected(Math.max(0, first));
    if (this.board.complete) this.renderer.showGuides = false;

    feedback.sound = settings.sound;
    feedback.haptics = settings.haptics;

    this.board.events = {
      onCellsChanged: (cells) => this.renderer.updateCells(cells),
      onCellsCompleted: (cells, auto) => {
        if (auto) this.renderer.popCells(cells);
        feedback.paint();
      },
      onPaletteDone: (idx) => {
        feedback.colorDone();
        if (this.settings.autoAdvance && !this.board.complete) {
          const next = this.board.nextUnfinished(idx);
          if (next >= 0) this.renderer.setSelected(next);
        }
        this.emit();
      },
      onComplete: () => this.onComplete(),
      onSectionDone: (sec) => void this.onSectionDone(sec),
    };

    this.input = new InputController(canvas, this.renderer.vp, {
      strokeStart: (pt) => this.strokeStart(pt),
      strokeMove: (pts) => this.strokeMove(pts),
      strokeEnd: (moved) => this.strokeEnd(moved),
      strokeRevert: () => { this.board.revertStroke(); this.last = null; this.openPieces.clear(); this.emit(); },
      hover: (pt) => this.hover(pt),
      viewChanged: () => this.renderer.viewMoved(),
      fingersPanOnly: (penSeen) => this.settings.pencilOnly === 'on' || (this.settings.pencilOnly === 'auto' && penSeen && this.inputMode === 'brush'),
      panMode: () => this.panMode,
      locked: () => this.phase !== 'play',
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
      inputMode: this.inputMode,
      lastRecognition: this.lastRecognition,
      usingPen: this.input.usingPen,
      justCompleted: this.justCompleted,
      partialCells: this.board.masks.size + this.board.pending.size,
      panMode: this.panMode,
      remainingInView: Array.from(this.board.remaining, (_, p) => this.board.remainingIn(p)),
      paletteVisible: Array.from(this.board.remaining, (_, p) => this.board.usedInView(p)),
      sections: this.board.sections ? {
        active: this.board.activeSection,
        done: [0, 1, 2, 3].map((k) => this.board.sectionDone(k)),
        activePct: this.board.activeSection >= 0 ? Math.floor((this.board.secPainted[this.board.activeSection] / Math.max(1, this.board.secTotal[this.board.activeSection])) * 100) : 100,
        activeLeft: this.board.activeSection >= 0 ? this.board.secTotal[this.board.activeSection] - this.board.secPainted[this.board.activeSection] : 0,
        phase: this.phase,
        message: this.sectionMessage,
      } : null,
      totalPct: Math.floor((this.board.paintedCount / Math.max(1, this.board.total)) * 100),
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
      dim: v('--dim', 'rgba(128,120,134,0.62)'),
      accent: v('--accent', '#c58ab0'),
      ink: '#211d24',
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
    this.board.threshold = s.autoFill;
    this.renderer.inkWidth = 0.09 * s.penWidth;
    if (s.inputMode !== 'auto' && s.inputMode !== this.inputMode) this.setInputMode(s.inputMode);
    const gray = s.monoPreview === 'gray' && this.board.complete;
    if (gray !== !!this.renderer.opts.gray) { this.renderer.opts = { ...this.renderer.opts, gray }; this.renderer.rebuild(); }
    this.emit();
  }

  // ---- eylemler ----------------------------------------------------------------
  select(i: number) {
    this.flushPendingEvaluation();
    this.renderer.setSelected(i);
    this.progress.selected = i;
    this.emit();
  }

  setInputMode(m: InputMode) {
    this.flushPendingEvaluation();
    this.inputMode = m;
    this.renderer.cursor = null;
    this.renderer.invalidate();
    this.emit();
  }

  /** El (kaydırma) modunu aç/kapat. */
  setPanMode(on: boolean) {
    this.panMode = on;
    this.renderer.cursor = null;
    this.renderer.invalidate();
    this.emit();
  }

  undo() {
    if (!this.board.canUndo()) return;
    clearTimeout(this.evalTimer);
    this.touchedAt.clear();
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
    this.renderer.animateTo(vp.centerOn(x, y, Math.max(vp.scale, this.inputMode === 'brush' ? 56 : 30)));
    setTimeout(() => this.renderer.pulseAt(i), 300);
    this.emit();
  }

  toggleMystery() {
    this.progress.mystery = !this.progress.mystery;
    this.renderer.opts = { ...this.renderer.opts, mystery: this.progress.mystery };
    this.renderer.rebuild();
    this.changed();
  }

  fit() {
    if (this.phase !== 'play') return;
    const vp = this.renderer.vp;
    void this.renderer.animateTo(vp.fitTarget(), 300); // bölümlü modda etkin bölümü sığdırır
  }

  zoom(f: number) {
    if (this.phase !== 'play') return;
    const vp = this.renderer.vp;
    const c = vp.toCell(vp.viewW / 2, vp.viewH / 2);
    this.renderer.animateTo(vp.centerOn(c.cx - 0.5, c.cy - 0.5, vp.scale * f), 220);
  }

  /** Kayıtlı görünümü (yakınlaştırma + konum) geri yükler; ilk boyutlandırmadan sonra çağrılır. */
  restoreView() {
    if (this.board.sections && !this.board.complete) { void this.startSections(); return; }
    this.applySavedView();
  }

  private applySavedView() {
    this.savedViewPending = false;
    const v = this.progress.view;
    if (!v || this.board.complete) return;
    const vp = this.renderer.vp;
    const t = vp.centerOn(v.cx - 0.5, v.cy - 0.5, vp.fitScale() * v.zoom);
    vp.scale = t.scale; vp.tx = t.tx; vp.ty = t.ty;
    vp.clamp();
    this.renderer.viewMoved();
  }

  // ---- giriş akışı ----------------------------------------------------------------
  private brushRadius(p: number): number {
    const vp = this.renderer.vp;
    let r = this.settings.brushSize / 2;
    if (this.settings.pressure && p !== 0.5) r *= 0.45 + 1.1 * p; // Apple Pencil basıncı
    return Math.max(r, 1.5 / vp.scale); // çok uzaktayken bile en az ~3 px'lik iz
  }

  private strokeStart(pt: InputPoint) {
    if (this.board.complete || this.phase !== 'play') return;
    this.renderer.cursor = null;
    this.board.beginStroke();
    const vp = this.renderer.vp;
    const c = vp.toCell(pt.x, pt.y);
    this.strokeStartCell = vp.cellIndexAt(pt.x, pt.y);
    if (this.inputMode === 'tap') {
      this.lastCell = this.strokeStartCell;
      if (this.lastCell >= 0) this.board.tryPaint(this.lastCell, this.renderer.selected);
      return;
    }
    if (this.template.kind === 'monochrome') {
      // Uzun süredir dokunulmayan hücreleri şimdi değerlendir (darbe başlamadan önce)
      const now = performance.now();
      const stale = [...this.touchedAt].filter(([, t]) => now - t > 900).map(([i]) => i);
      clearTimeout(this.evalTimer);
      this.openPieces.clear();
      this.last = { x: c.cx, y: c.cy, r: 0 };
      this.inkSegment(c.cx, c.cy, c.cx, c.cy);
      for (const i of stale) if (!this.openPieces.has(i)) this.evaluateCell(i);
    } else {
      const r = this.brushRadius(pt.p);
      this.last = { x: c.cx, y: c.cy, r };
      this.board.stampSegment(c.cx, c.cy, r, c.cx, c.cy, r, this.renderer.selected);
    }
  }

  private strokeMove(pts: InputPoint[]) {
    if (this.board.complete || !this.board.strokeActive) return;
    const vp = this.renderer.vp;
    if (this.inputMode === 'tap') {
      for (const pt of pts) {
        const i = vp.cellIndexAt(pt.x, pt.y);
        if (i >= 0 && i !== this.lastCell) { this.lastCell = i; this.board.tryPaint(i, this.renderer.selected); }
      }
      return;
    }
    for (const pt of pts) {
      const c = vp.toCell(pt.x, pt.y);
      if (!this.last) continue;
      if (this.template.kind === 'monochrome') {
        this.inkSegment(this.last.x, this.last.y, c.cx, c.cy);
        this.last = { x: c.cx, y: c.cy, r: 0 };
      } else {
        const r = this.brushRadius(pt.p);
        this.board.stampSegment(this.last.x, this.last.y, this.last.r, c.cx, c.cy, r, this.renderer.selected);
        this.last = { x: c.cx, y: c.cy, r };
      }
    }
  }

  private strokeEnd(moved: boolean) {
    if (!this.board.strokeActive) return;
    const n = this.board.strokeLength;
    this.board.endStroke();
    this.last = null;
    this.openPieces.clear();
    // Dokunuş hiçbir şey yapmadıysa ve gri / yanlış hücreye dokunulduysa hafif uyarı
    if (!moved && !n && this.board.isPaintable(this.strokeStartCell)) {
      this.renderer.flashWrong(this.strokeStartCell);
      feedback.wrong();
    }
    if (this.template.kind === 'monochrome' && this.inputMode === 'brush') {
      clearTimeout(this.evalTimer);
      this.evalTimer = window.setTimeout(() => this.flushPendingEvaluation(), 600);
    }
    if (n) { this.touchActive(); this.changed(); } else this.emit();
  }

  private hover(pt: { x: number; y: number } | null) {
    if (!pt || this.inputMode !== 'brush' || this.board.complete || this.panMode) {
      if (this.renderer.cursor) { this.renderer.cursor = null; this.renderer.invalidate(); }
      return;
    }
    const s = this.renderer.vp.scale;
    const r = this.template.kind === 'monochrome' ? Math.max(1.5, (s * this.renderer.inkWidth) / 2) : this.brushRadius(0.5) * s;
    this.renderer.cursor = { x: pt.x, y: pt.y, r };
    this.renderer.invalidate();
  }

  /**
   * Monokrom el çizimi: A→B parçasını kapsadığı her UYGUN hücrenin sınırına kırpar
   * (Liang–Barsky) ve o hücrenin bekleyen çizgisine ekler. Aynı numaralı komşu
   * hücreler bağımsız değerlendirilir.
   */
  private inkSegment(ax: number, ay: number, bx: number, by: number) {
    const sel = this.renderer.selected;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx))), x1 = Math.min(this.board.w - 1, Math.floor(Math.max(ax, bx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by))), y1 = Math.min(this.board.h - 1, Math.floor(Math.max(ay, by)));
    const touched = new Set<number>();
    const q = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * this.board.w + x;
        if (!this.board.isEligible(i, sel)) continue;
        const seg = clipSegment(ax - x, ay - y, bx - x, by - y);
        if (!seg) continue;
        const u0 = q(seg[0]), v0 = q(seg[1]), u1 = q(seg[2]), v1 = q(seg[3]);
        if (this.openPieces.has(i)) {
          if (u1 !== u0 || v1 !== v0) this.board.extendPendingStroke(i, [u1, v1]);
        } else {
          this.board.addPendingStroke(i, u0 === u1 && v0 === v1 ? [u0, v0] : [u0, v0, u1, v1]);
          this.openPieces.add(i);
        }
        touched.add(i);
        this.touchedAt.set(i, performance.now());
      }
    // Bu parçada dokunulmayan hücreler kapanır: geri girilirse yeni çizgi başlar
    for (const i of this.openPieces) if (!touched.has(i)) this.openPieces.delete(i);
    if (touched.size) this.renderer.invalidate();
  }

  /** Bekleyen tüm el çizimlerini beklenen sembolle karşılaştırır. */
  private flushPendingEvaluation() {
    clearTimeout(this.evalTimer);
    for (const i of [...this.touchedAt.keys()]) this.evaluateCell(i);
  }

  private evaluateCell(i: number) {
    this.touchedAt.delete(i);
    const strokes = this.board.pending.get(i);
    if (!strokes?.length || !this.board.isPaintable(i) || this.template.kind !== 'monochrome') return;
    const painter = this.renderer.painter as MonoPainter;
    const sym = painter.symbols[this.board.cells[i]];
    // Sıyırma: komşu hücreye çizilirken bu hücrenin köşesinden/kenarından geçen kısa
    // parçalar (sınırdan girip çıkan, < 0,25 hücre) kasıtlı çizim sayılmaz.
    const pts: Stroke[] = strokes
      .filter((st) => !isGrazing(st))
      .map((st) => {
        const out = [];
        for (let k = 0; k < st.length; k += 2) out.push({ x: st[k] / 255, y: st[k + 1] / 255 });
        return out;
      });
    if (!pts.length) { this.board.clearPending(i); return; }
    const res = matchSymbol(pts, sym.id, sym.prims, toleranceFor(this.board.threshold));
    if (res.accepted) {
      this.lastRecognition = `✓ ${SYMBOL_CHARS[sym.id] ?? sym.name}`;
      const ink: InkStroke[] | undefined = this.settings.keepHandInk && sym.id !== 'fill' ? strokes : undefined;
      this.board.completeRecognized(i, ink);
      this.touchActive();
      this.changed();
      return;
    }
    // Açıkça başka bir sembol çizildiyse nazikçe uyar; değilse kullanıcı eklemeye devam edebilir
    const cls = recognize(pts);
    if (cls.symbol && cls.confidence >= 0.8 && cls.symbol !== sym.id) {
      // Açıkça farklı sembol: mürekkep silinir ki yeniden denenebilsin
      // (son darbe geri alınırsa çizim geri gelir).
      this.lastRecognition = `Bu hücre ${SYMBOL_CHARS[sym.id] ?? sym.name} bekliyor`;
      this.board.clearPending(i);
      this.renderer.flashWrong(i);
      feedback.wrong();
      this.changed();
      return;
    }
    this.lastRecognition = null;
    this.emit();
  }

  // ---- kayıt -------------------------------------------------------------------
  private touchActive() {
    const now = performance.now();
    const dt = (now - this.lastActive) / 1000;
    // v0.6.0: aktif süre — kısa aralar olduğu gibi, 20 sn–2 dk arası (hücre arama) en fazla 20 sn,
    // 2 dakikadan uzun boşluklar hiç sayılmaz (uygulama arka plandayken geçen süre zaten sayılmaz)
    this.progress.seconds += dt <= 20 ? dt : dt <= 120 ? 20 : 0;
    this.lastActive = now;
  }

  private changed() {
    this.emit();
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(this.flush, 700);
  }

  flush = () => {
    clearTimeout(this.saveTimer);
    if (this.discarded) return Promise.resolve();
    const p = this.progress;
    p.painted = encodeBits(this.board.painted);
    p.paintedCount = this.board.paintedCount;
    p.total = this.board.total;
    p.updatedAt = Date.now();
    p.selected = this.renderer.selected;
    if (this.board.ink.size) p.ink = Object.fromEntries(this.board.ink); else delete p.ink;
    // v0.3.0: kısmi maskeler kompakt paket olarak (eski hücre başına biçim taşınır)
    delete p.masks;
    const pack = this.board.exportMaskPack();
    if (pack) p.maskPack = pack; else delete p.maskPack;
    if (this.board.sections) p.sections = { enabled: true, active: this.board.activeSection < 0 ? 4 : this.board.activeSection };
    const pending = this.board.exportPending();
    if (pending) p.pending = pending; else delete p.pending;
    const vp = this.renderer.vp;
    if (vp.viewW > 1) {
      const c = vp.toCell(vp.viewW / 2, vp.viewH / 2);
      p.view = { cx: c.cx, cy: c.cy, zoom: vp.scale / Math.max(1e-6, vp.fitScale()) };
    }
    if (this.board.complete && !p.completedAt) p.completedAt = Date.now();
    this.saving = saveProgress(p).catch((e) => console.error('Kayıt hatası', e));
    return this.saving;
  };

  /**
   * Kaydetmeden kapat (eseri sıfırlamadan önce). Bundan sonra hiçbir zamanlayıcı, sayfa gizlenme
   * olayı veya bölüm geçişi kayıt yazamaz; o ana kadar başlamış kayıt bitince döner. Böylece kayıt
   * silindikten sonra eski ilerleme geri gelemez.
   */
  async discard(): Promise<void> {
    this.discarded = true;
    clearTimeout(this.saveTimer);
    this.destroy();
    await this.saving;
  }

  private onVisibility = () => {
    if (document.visibilityState === 'hidden') { this.input.reset(); this.flushPendingEvaluation(); void this.flush(); }
    else this.lastActive = performance.now();
  };

  private onComplete() {
    if (this.board.sections) {
      // Bölümlü modda final, bölüm geçişinin sonunda gösterilir (onSectionDone → final)
      this.progress.completedAt = Date.now();
      void this.flush();
      return;
    }
    this.justCompleted = true;
    this.renderer.showGuides = false;
    this.renderer.cursor = null;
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

  // ---- bölüm bölüm boyama akışı ------------------------------------------------------
  private dur(ms: number) {
    return this.reduceMotion ? Math.min(ms, 120) : ms;
  }

  /** Açılış: dört parçalı genel görünüm → kamera etkin bölüme yakınlaşır. */
  private async startSections() {
    const b = this.board, r = this.renderer, vp = r.vp;
    if (!b.sections || b.activeSection < 0) return;
    this.phase = 'intro';
    vp.setBounds(null);
    vp.fit();
    r.sectionView = { mode: 'overview', active: b.activeSection, done: [0, 1, 2, 3].map((k) => b.sectionDone(k)), veilActive: true, borderAlpha: 1 };
    r.invalidate();
    this.emit();
    await sleep(this.dur(900));
    if (this.destroyed) return;
    r.sectionView.veilActive = false;
    await r.animateTo(vp.fitTarget(b.sections[b.activeSection]), this.dur(1000), 'inOut');
    this.enterPlay(b.activeSection);
  }

  private enterPlay(sec: number) {
    const b = this.board, r = this.renderer, vp = r.vp;
    vp.setBounds(b.sections![sec]);
    r.sectionView = { mode: 'play', active: sec, done: [0, 1, 2, 3].map((k) => b.sectionDone(k)), veilActive: false, borderAlpha: 1 };
    if (this.savedViewPending) this.applySavedView();
    else { const t = vp.fitTarget(); vp.scale = t.scale; vp.tx = t.tx; vp.ty = t.ty; }
    vp.clamp();
    // Seçili renk bu bölümde yoksa bölümdeki ilk bitmemiş renge geç (numara global kalır)
    const sel = r.selected;
    if (b.remainingIn(sel) === 0) {
      const nx = b.nextUnfinished(sel);
      if (nx >= 0) r.setSelected(nx);
    }
    this.phase = 'play';
    this.sectionMessage = null;
    r.viewMoved();
    this.emit();
  }

  /**
   * Bölüm tamamlandı. ÖNCE kayıt (sonraki bölüm etkin olarak) yapılır, sonra animasyon:
   * uygulama animasyon sırasında kapanırsa açılışta doğru bölümden devam edilir.
   */
  private async onSectionDone(sec: number) {
    const b = this.board, r = this.renderer, vp = r.vp;
    if (this.phase !== 'play') return;
    this.phase = 'transition';
    b.sealUndo();
    const next = b.firstUnfinishedSection(0);
    b.activeSection = next;
    await this.flush();
    this.sectionMessage = `${sec + 1}. bölüm tamamlandı!`;
    feedback.colorDone();
    r.glowSection(sec);
    this.emit();
    await sleep(this.dur(1000));
    if (this.destroyed) return;
    // Uzaklaş: dört parçalı genel görünüm
    vp.setBounds(null);
    r.sectionView = { mode: 'overview', active: next, done: [0, 1, 2, 3].map((k) => b.sectionDone(k)), veilActive: true, borderAlpha: 1 };
    await r.animateTo(vp.fitTarget(), this.dur(1000), 'inOut');
    await sleep(this.dur(800));
    if (this.destroyed) return;
    if (next >= 0) {
      r.sectionView.veilActive = false;
      this.sectionMessage = `${next + 1}. bölüm`;
      this.emit();
      await r.animateTo(vp.fitTarget(b.sections![next]), this.dur(1000), 'inOut');
      this.savedViewPending = false;
      this.enterPlay(next);
    } else await this.finalReveal();
  }

  /** Final: bölüm sınırları erir, resim tek bütün olarak tam ekran görünür. */
  private async finalReveal() {
    const r = this.renderer;
    this.phase = 'final';
    this.sectionMessage = null;
    r.showGuides = false;
    const t0 = performance.now(), d = this.dur(900);
    await new Promise<void>((res) => {
      const step = () => {
        const t = Math.min(1, (performance.now() - t0) / Math.max(1, d));
        if (r.sectionView) r.sectionView.borderAlpha = 1 - t;
        r.invalidate();
        if (t < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    r.sectionView = null;
    await r.animateTo(r.vp.fitTarget(undefined, 24), this.dur(700), 'inOut');
    if (this.settings.monoPreview === 'gray' && this.template.kind === 'monochrome') {
      r.opts = { ...r.opts, gray: true };
      r.rebuild();
    }
    feedback.complete();
    this.justCompleted = true;
    this.phase = 'play';
    this.emit();
  }

  /** Teşhis/test: geçerli aşama. */
  get currentPhase() {
    return this.phase;
  }

  ackCompletion() {
    this.justCompleted = false;
    this.emit();
  }

  /** Yüksek çözünürlüklü PNG (rehber çizgileri ve numaralar olmadan). */
  async exportPng(): Promise<Blob> {
    // Canvas alan sınırı (iOS ~16,7 MP): 300×400 monokromda hücre başına ~11 px
    const want = this.template.kind === 'monochrome' ? 32 : Math.max(16, Math.ceil(2048 / Math.max(this.board.w, this.board.h)));
    const cellPx = safeCellPx(this.board.w, this.board.h, want);
    const c = this.renderer.renderFinal(cellPx, { mystery: false, gray: this.renderer.opts.gray });
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG üretilemedi'))), 'image/png'));
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.flushPendingEvaluation();
    void this.flush();
    this.input.destroy();
    this.renderer.destroy();
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.flush);
    this.listeners.clear();
    const w = window as unknown as { __paintSession?: PaintSession };
    if (w.__paintSession === this) delete w.__paintSession;
  }
}

/** Hücre sınırından girip çıkan çok kısa parça mı? (0..255 normalize koordinatlar) */
export function isGrazing(st: InkStroke): boolean {
  if (st.length < 4) return false; // tek nokta: kasıtlı dokunuş (•)
  const onEdge = (u: number, v: number) => u <= 1 || u >= 254 || v <= 1 || v >= 254;
  const entered = onEdge(st[0], st[1]);
  const exited = onEdge(st[st.length - 2], st[st.length - 1]);
  if (!entered && !exited) return false;
  let len = 0;
  for (let k = 2; k < st.length; k += 2) len += Math.hypot(st[k] - st[k - 2], st[k + 1] - st[k - 1]);
  return len / 255 < 0.25;
}

/** Liang–Barsky: (ax,ay)→(bx,by) parçasını birim kareye [0,1]² kırpar. */
export function clipSegment(ax: number, ay: number, bx: number, by: number): [number, number, number, number] | null {
  const dx = bx - ax, dy = by - ay;
  let t0 = 0, t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [ax, 1 - ax, ay, 1 - ay];
  for (let k = 0; k < 4; k++) {
    if (p[k] === 0) { if (q[k] < 0) return null; continue; }
    const r = q[k] / p[k];
    if (p[k] < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
    else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [ax + t0 * dx, ay + t0 * dy, ax + t1 * dx, ay + t1 * dy];
}
