/**
 * Canvas çizim motoru (iki mod için ortak).
 *
 * Performans yaklaşımı:
 *  - Binlerce DOM öğesi yerine tek <canvas>.
 *  - "Önbellek katmanı": tüm resim hücre başına R piksel olarak ekran dışı bir
 *    canvas'ta tutulur; boyanan hücre yalnızca o hücre kadar yeniden çizilir.
 *    Her karede bu katman tek drawImage ile ölçeklenir.
 *  - Izgara çizgileri ve numaralar yalnızca görünen hücreler için ve yeterince
 *    yakınlaştırıldığında çizilir. Numaralar önceden hazırlanmış bir rakam
 *    atlasından kopyalanır (fillText'ten çok daha hızlı).
 *  - Çizim yalnızca bir şey değiştiğinde (dirty) requestAnimationFrame ile yapılır.
 */
import { BLANK } from '../core/types';
import { hexToRgb } from '../core/codec';
import type { Board } from './Board';
import { M } from './coverage';
import type { CellPainter, DrawOpts } from './painters';
import { Viewport } from './Viewport';

export interface RenderTheme {
  bg: string;
  grid: string;
  number: string;
  highlight: string;
  /** Seçili numara dışındaki tamamlanmamış hücrelerin gri örtüsü. */
  dim: string;
  accent: string;
  ink: string;
  dark: boolean;
}

interface Flash { i: number; t0: number }

/** Kısmi boya karosu: TILE×TILE hücre, hücre başına M piksel. */
const TILE = 8;
const POP_MS = 380;
interface Tile { c: HTMLCanvasElement; g: CanvasRenderingContext2D }

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  readonly vp: Viewport;
  private cache: HTMLCanvasElement;
  private cctx: CanvasRenderingContext2D;
  private mask: HTMLCanvasElement;
  private mctx: CanvasRenderingContext2D;
  private atlas: HTMLCanvasElement | null = null;
  private atlasKey = '';
  private dpr = 1;
  private dirty = true;
  private raf = 0;
  private flashes: Flash[] = [];
  private pops: Flash[] = [];
  private tiles = new Map<number, Tile>();
  private cellImg: ImageData | null = null;
  private rgb: [number, number, number][] = [];
  /** Fırça önizleme halkası (ekran koordinatı, CSS px). */
  cursor: { x: number; y: number; r: number } | null = null;
  /** Monokrom bekleyen çizim kalınlığı (hücre oranı). */
  inkWidth = 0.09;
  private pulse: { i: number; t0: number } | null = null;
  private anim: { from: { s: number; tx: number; ty: number }; to: { scale: number; tx: number; ty: number }; t0: number; d: number } | null = null;
  private numLayer: HTMLCanvasElement | null = null;
  private num = { valid: false, scale: 0, tx: 0, ty: 0 };
  private lastMove = 0;
  private settleTimer = 0;
  selected = 0;
  opts: DrawOpts = { mystery: true };
  showGuides = true;
  /** Ekran koordinatlarında, henüz tanınmamış kalem çizgileri. */
  liveInk: number[][] = [];
  liveInkWidth = 2;
  theme: RenderTheme = { bg: '#f6f1ea', grid: 'rgba(60,50,70,0.16)', number: '#6b6475', highlight: 'rgba(150,120,210,0.38)', dim: 'rgba(128,120,134,0.62)', accent: '#c58ab0', ink: '#211d24', dark: false };

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly board: Board,
    readonly painter: CellPainter,
    readonly label: (i: number) => string,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.vp = new Viewport(board.w, board.h);
    const R = painter.cacheRes;
    this.cache = document.createElement('canvas');
    this.cache.width = board.w * R;
    this.cache.height = board.h * R;
    this.cctx = this.cache.getContext('2d')!;
    this.mask = document.createElement('canvas');
    this.mask.width = board.w;
    this.mask.height = board.h;
    this.mctx = this.mask.getContext('2d')!;
    const meta = board.tpl.meta;
    if (meta.kind === 'color') this.rgb = meta.palette.map((p) => hexToRgb(p.hex));
    this.rebuild();
  }

  resize(cssW: number, cssH: number, refit = false) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    const first = this.vp.viewW <= 1;
    this.vp.setSize(cssW, cssH);
    if (first || refit) this.vp.fit();
    this.invalidate();
  }

  /** Önbellek ve vurgu katmanlarını baştan çizer. */
  rebuild() {
    const R = this.painter.cacheRes;
    for (let i = 0; i < this.board.cells.length; i++) {
      this.painter.drawCell(this.cctx, this.board, i, (i % this.board.w) * R, ((i / this.board.w) | 0) * R, R, this.opts);
    }
    this.rebuildPartials();
    this.rebuildMask();
    this.invalidate();
  }

  // ---- kısmi boya (alt piksel maskeleri) -------------------------------------
  private tileKey(x: number, y: number) {
    return Math.floor(y / TILE) * 100000 + Math.floor(x / TILE);
  }

  rebuildPartials() {
    for (const t of this.tiles.values()) t.g.clearRect(0, 0, t.c.width, t.c.height);
    for (const i of this.board.masks.keys()) this.updatePartial(i);
  }

  /** Bir hücrenin maskesini karo katmanına yazar (yalnızca o hücre güncellenir). */
  private updatePartial(i: number) {
    if (!this.rgb.length) return;
    const x = i % this.board.w, y = (i / this.board.w) | 0;
    const key = this.tileKey(x, y);
    const mask = this.board.masks.get(i);
    let t = this.tiles.get(key);
    const lx = (x % TILE) * M, ly = (y % TILE) * M;
    if (!mask) {
      if (t) t.g.clearRect(lx, ly, M, M);
      return;
    }
    if (!t) {
      const c = document.createElement('canvas');
      c.width = TILE * M;
      c.height = TILE * M;
      t = { c, g: c.getContext('2d')! };
      this.tiles.set(key, t);
    }
    this.cellImg ??= new ImageData(M, M);
    const d = this.cellImg.data;
    const [r, g, b] = this.rgb[this.board.cells[i]];
    for (let v = 0; v < M; v++) {
      const row = mask[v];
      for (let u = 0; u < M; u++) {
        const o = (v * M + u) * 4;
        if ((row >>> u) & 1) { d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255; }
        else d[o + 3] = 0;
      }
    }
    t.g.putImageData(this.cellImg, lx, ly);
  }

  private drawPartials(range: { x0: number; y0: number; x1: number; y1: number }) {
    if (!this.tiles.size) return;
    const { ctx, vp } = this;
    const s = vp.scale;
    // Yumuşatma KAPALI: bilinear filtreleme bir alt pikseli komşu hücreye
    // sızdırırdı. Keskin alt pikseller sınır korumasını görüntüde de birebir tutar.
    ctx.imageSmoothingEnabled = false;
    const tx0 = Math.floor(range.x0 / TILE), tx1 = Math.floor(range.x1 / TILE);
    const ty0 = Math.floor(range.y0 / TILE), ty1 = Math.floor(range.y1 / TILE);
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = this.tiles.get(ty * 100000 + tx);
        if (!t) continue;
        ctx.drawImage(t.c, vp.tx + tx * TILE * s, vp.ty + ty * TILE * s, TILE * s, TILE * s);
      }
  }

  /** Monokrom: henüz tanınmamış el çizimleri, hücre sınırına kırpılarak. */
  private drawPending(range: { x0: number; y0: number; x1: number; y1: number }) {
    if (!this.board.pending.size) return;
    const { ctx, vp, board } = this;
    const s = vp.scale;
    ctx.save();
    ctx.strokeStyle = this.theme.ink;
    ctx.fillStyle = this.theme.ink;
    ctx.globalAlpha = 0.82;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, s * this.inkWidth);
    for (const [i, strokes] of board.pending) {
      const x = i % board.w, y = (i / board.w) | 0;
      if (x < range.x0 || x > range.x1 || y < range.y0 || y > range.y1) continue;
      const ox = vp.tx + x * s, oy = vp.ty + y * s;
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, s, s);
      ctx.clip(); // akıllı sınır koruması: mürekkep hücre dışına taşmaz
      for (const st of strokes) {
        ctx.beginPath();
        ctx.moveTo(ox + (st[0] / 255) * s, oy + (st[1] / 255) * s);
        if (st.length <= 2) ctx.lineTo(ox + (st[0] / 255) * s + 0.01, oy + (st[1] / 255) * s);
        for (let k = 2; k < st.length; k += 2) ctx.lineTo(ox + (st[k] / 255) * s, oy + (st[k + 1] / 255) * s);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /** Otomatik tamamlanan hücreler için küçük geçiş animasyonu. */
  popCells(cells: number[]) {
    const t0 = performance.now();
    for (const i of cells) this.pops.push({ i, t0 });
    if (this.pops.length > 400) this.pops.splice(0, this.pops.length - 400);
    this.invalidate();
  }

  rebuildMask() {
    this.num.valid = false;
    const { w, h } = this.board;
    const img = this.mctx.createImageData(w, h);
    for (let i = 0; i < this.board.cells.length; i++) {
      const v = this.board.cells[i];
      if (v !== BLANK && v !== this.selected && !this.board.painted[i]) img.data[i * 4 + 3] = 255;
    }
    this.mctx.putImageData(img, 0, 0);
    this.invalidate();
  }

  updateCells(cells: number[]) {
    const R = this.painter.cacheRes;
    for (const i of cells) {
      const x = i % this.board.w, y = (i / this.board.w) | 0;
      this.painter.drawCell(this.cctx, this.board, i, x * R, y * R, R, this.opts);
      this.updatePartial(i);
      const v = this.board.cells[i];
      const on = v !== BLANK && v !== this.selected && !this.board.painted[i];
      if (on) this.mctx.fillRect(x, y, 1, 1);
      else this.mctx.clearRect(x, y, 1, 1);
      if (!this.board.painted[i]) this.num.valid = false; // geri alınan hücrenin numarası yeniden çizilmeli
      else if (this.num.valid && this.numLayer) {
        const d = this.dpr, sc = this.num.scale;
        this.numLayer.getContext('2d')!.clearRect(Math.floor((this.num.tx + x * sc) * d), Math.floor((this.num.ty + y * sc) * d), Math.ceil(sc * d) + 1, Math.ceil(sc * d) + 1);
      }
    }
    this.invalidate();
  }

  setSelected(i: number) {
    this.selected = i;
    this.num.valid = false;
    this.rebuildMask();
  }

  flashWrong(i: number) {
    this.flashes.push({ i, t0: performance.now() });
    this.invalidate();
  }

  pulseAt(i: number) {
    this.pulse = { i, t0: performance.now() };
    this.invalidate();
  }

  animateTo(target: { scale: number; tx: number; ty: number }, d = 450) {
    this.anim = { from: { s: this.vp.scale, tx: this.vp.tx, ty: this.vp.ty }, to: target, t0: performance.now(), d };
    this.invalidate();
  }

  /** Görünüm (yakınlaştırma/kaydırma) değişti: numara katmanı hareket bitince yenilenir. */
  viewMoved() {
    this.lastMove = performance.now();
    clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => this.invalidate(), 140);
    this.invalidate();
  }

  invalidate() {
    this.dirty = true;
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private frame = (now: number) => {
    this.raf = 0;
    let again = false;
    if (this.anim) {
      const t = Math.min(1, (now - this.anim.t0) / this.anim.d);
      const e = 1 - Math.pow(1 - t, 3);
      const { from, to } = this.anim;
      this.vp.scale = from.s + (to.scale - from.s) * e;
      this.vp.tx = from.tx + (to.tx - from.tx) * e;
      this.vp.ty = from.ty + (to.ty - from.ty) * e;
      this.lastMove = now;
      if (t >= 1) { this.anim = null; this.vp.clamp(); this.viewMoved(); }
      else again = true;
    }
    if (this.dirty || again) this.draw(now);
    this.flashes = this.flashes.filter((f) => now - f.t0 < 420);
    this.pops = this.pops.filter((f) => now - f.t0 < POP_MS);
    if (this.flashes.length || this.pops.length || (this.pulse && now - this.pulse.t0 < 1600)) again = true;
    if (again) this.raf = requestAnimationFrame(this.frame);
  };

  draw(now = performance.now()) {
    this.dirty = false;
    const { ctx, vp, board, painter } = this;
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = this.theme.bg;
    ctx.fillRect(0, 0, vp.viewW, vp.viewH);
    const s = vp.scale;
    const W = board.w * s, H = board.h * s;

    // Kağıt gölgesi
    ctx.save();
    ctx.shadowColor = 'rgba(40,25,50,0.16)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#fbf8f1';
    ctx.fillRect(vp.tx, vp.ty, W, H);
    ctx.restore();

    const range = vp.visibleRange();
    const guides = this.showGuides && !board.complete;
    if (s > painter.vectorAbove) {
      // Yakın plan: görünen hücreleri vektörel çiz (keskin semboller)
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          painter.drawCell(ctx, board, y * board.w + x, vp.tx + x * s, vp.ty + y * s, s, this.opts);
        }
    } else {
      // Uzak plan: önbelleği ölçekle. Renkli modda keskin piksel; monokromda
      // küçültürken yumuşatma, sembol yoğunluğunun griye dönüşmesini sağlar.
      ctx.imageSmoothingEnabled = painter.cacheRes > 1 && s < painter.cacheRes;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.cache, vp.tx, vp.ty, W, H);
    }
    this.drawPartials(range);

    if (guides) {
      // Seçili numara dışındaki tamamlanmamış hücreler gri örtü altında (boyamaya kapalı)
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.tintedMask(), vp.tx, vp.ty, W, H);

      if (s >= 6) this.drawGrid(range, Math.min(1, (s - 5) / 8));
      if (s >= 11) this.drawNumberLayer(range, now);
    }

    this.drawPending(range);

    // Otomatik tamamlama geçişi: hücre hafifçe parlar ve bir halka yayılır
    for (const f of this.pops) {
      const t = Math.min(1, (now - f.t0) / POP_MS);
      const x = f.i % board.w, y = (f.i / board.w) | 0;
      const px = vp.tx + x * s, py = vp.ty + y * s;
      ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - t) * (1 - t)})`;
      ctx.fillRect(px, py, s, s);
      if (s >= 10) {
        const g = 1 + t * 0.35;
        ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - t)})`;
        ctx.lineWidth = Math.max(1, s * 0.08);
        ctx.strokeRect(px + (s - s * g) / 2, py + (s - s * g) / 2, s * g, s * g);
      }
    }

    // Yanlış dokunuş
    for (const f of this.flashes) {
      const t = (now - f.t0) / 420;
      const x = f.i % board.w, y = (f.i / board.w) | 0;
      ctx.fillStyle = `rgba(220,80,100,${0.45 * (1 - t)})`;
      ctx.fillRect(vp.tx + x * s, vp.ty + y * s, s, s);
    }
    // İpucu nabzı
    if (this.pulse) {
      const t = (now - this.pulse.t0) / 1600;
      if (t < 1) {
        const x = this.pulse.i % board.w, y = (this.pulse.i / board.w) | 0;
        const cx = vp.tx + (x + 0.5) * s, cy = vp.ty + (y + 0.5) * s;
        for (const k of [0, 0.33]) {
          const tt = (t * 2 + k) % 1;
          ctx.strokeStyle = `rgba(197,110,160,${1 - tt})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, s * 0.6 + tt * 34, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else this.pulse = null;
    }
    // Canlı kalem mürekkebi
    if (this.liveInk.length) {
      ctx.strokeStyle = '#211d24';
      ctx.fillStyle = '#211d24';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(1.2, s * 0.1 * this.liveInkWidth);
      for (const st of this.liveInk) {
        ctx.beginPath();
        ctx.moveTo(st[0], st[1]);
        for (let k = 2; k < st.length; k += 2) ctx.lineTo(st[k], st[k + 1]);
        if (st.length === 2) ctx.lineTo(st[0] + 0.1, st[1] + 0.1);
        ctx.stroke();
      }
    }
    // Fırça önizleme halkası (kalem havada / fare)
    if (this.cursor) {
      ctx.strokeStyle = this.theme.dark ? 'rgba(255,255,255,0.7)' : 'rgba(40,30,50,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(this.cursor.x, this.cursor.y, Math.max(2, this.cursor.r), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private tintCanvas: HTMLCanvasElement | null = null;
  /** Gri örtü maskesini tema rengine boyar. */
  private tintedMask(): HTMLCanvasElement {
    // Maske siyah-alfa; 'source-in' ile renklendirilmiş kopyası tutulur.
    if (!this.tintCanvas) {
      this.tintCanvas = document.createElement('canvas');
      this.tintCanvas.width = this.board.w;
      this.tintCanvas.height = this.board.h;
    }
    const t = this.tintCanvas.getContext('2d')!;
    t.globalCompositeOperation = 'copy';
    t.drawImage(this.mask, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = this.theme.dim;
    t.fillRect(0, 0, this.board.w, this.board.h);
    t.globalCompositeOperation = 'source-over';
    return this.tintCanvas;
  }

  private drawGrid(r: { x0: number; y0: number; x1: number; y1: number }, alpha: number) {
    const { ctx, vp } = this;
    const s = vp.scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = this.theme.grid;
    ctx.lineWidth = 1 / this.dpr;
    ctx.beginPath();
    const top = vp.ty + r.y0 * s, bottom = vp.ty + (r.y1 + 1) * s;
    const left = vp.tx + r.x0 * s, right = vp.tx + (r.x1 + 1) * s;
    for (let x = r.x0; x <= r.x1 + 1; x++) {
      const px = Math.round((vp.tx + x * s) * this.dpr) / this.dpr + 0.5 / this.dpr;
      ctx.moveTo(px, top); ctx.lineTo(px, bottom);
    }
    for (let y = r.y0; y <= r.y1 + 1; y++) {
      const py = Math.round((vp.ty + y * s) * this.dpr) / this.dpr + 0.5 / this.dpr;
      ctx.moveTo(left, py); ctx.lineTo(right, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  /** Rakam atlası: her palet etiketi için bir hücre; ölçek değiştikçe yeniden üretilir. */
  private getAtlas(fontPx: number) {
    const n = this.board.remaining.length;
    const key = `${fontPx}|${this.dpr}|${this.theme.number}|${n}`;
    if (this.atlas && this.atlasKey === key) return this.atlas;
    const slot = Math.ceil(fontPx * 1.6 * this.dpr);
    const hgt = Math.ceil(fontPx * 1.4 * this.dpr);
    const c = this.atlas ?? document.createElement('canvas');
    c.width = slot * n;
    c.height = hgt * 2;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      g.font = `500 ${fontPx * this.dpr}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
      g.fillStyle = this.theme.number;
      g.fillText(this.label(i), slot * i + slot / 2, hgt / 2 + this.dpr);
      g.font = `700 ${fontPx * this.dpr}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
      g.fillStyle = '#3a2f45';
      g.fillText(this.label(i), slot * i + slot / 2, hgt * 1.5 + this.dpr);
    }
    this.atlas = c;
    this.atlasKey = key;
    return c;
  }

  /**
   * Numaralar ekran boyutunda bir katmanda önbelleklenir. Görünüm hareket
   * ederken eski katman dönüştürülerek gösterilir; hareket durunca (≈140 ms)
   * keskin hâli yeniden üretilir. Boyanan hücreler katmandan tek tek silinir.
   */
  private drawNumberLayer(r: { x0: number; y0: number; x1: number; y1: number }, now: number) {
    const { ctx, vp } = this;
    const W = this.canvas.width, H = this.canvas.height;
    if (!this.numLayer) this.numLayer = document.createElement('canvas');
    const L = this.numLayer;
    const same = this.num.valid && this.num.scale === vp.scale && this.num.tx === vp.tx && this.num.ty === vp.ty && L.width === W && L.height === H;
    const moving = now - this.lastMove < 120;
    if (!same && (!moving || !this.num.valid)) {
      if (L.width !== W || L.height !== H) { L.width = W; L.height = H; }
      const g = L.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      this.drawNumbers(g, r);
      this.num = { valid: true, scale: vp.scale, tx: vp.tx, ty: vp.ty };
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, (vp.scale - 10) / 6);
    if (this.num.scale === vp.scale && this.num.tx === vp.tx && this.num.ty === vp.ty) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(L, 0, 0);
    } else {
      // Eski katmanı yeni görünüme dönüştür (hareket sırasında)
      const k = vp.scale / this.num.scale;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(L, vp.tx - this.num.tx * k, vp.ty - this.num.ty * k, (W / this.dpr) * k, (H / this.dpr) * k);
    }
    ctx.restore();
  }

  private drawNumbers(ctx: CanvasRenderingContext2D, r: { x0: number; y0: number; x1: number; y1: number }) {
    const { vp, board } = this;
    const s = vp.scale;
    const fontPx = Math.round(Math.min(26, s * 0.42));
    const atlas = this.getAtlas(fontPx);
    const slot = atlas.width / board.remaining.length, hgt = atlas.height / 2;
    const dpr = this.dpr;
    // Cihaz pikseline hizalı 1:1 kopyalama: ölçekleme/filtreleme yok (yazılımsal
    // canvas'larda bile hızlı). Dönüşüm geçici olarak birim matrise alınır.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const ox = (vp.tx + 0.5 * s) * dpr - slot / 2, oy = (vp.ty + 0.5 * s) * dpr - hgt / 2;
    const step = s * dpr;
    for (let y = r.y0; y <= r.y1; y++) {
      const py = Math.round(oy + y * step);
      const row0 = y * board.w;
      for (let x = r.x0; x <= r.x1; x++) {
        const i = row0 + x;
        const v = board.cells[i];
        if (v === BLANK || board.painted[i]) continue;
        const row = v === this.selected ? hgt : 0;
        ctx.drawImage(atlas, v * slot, row, slot, hgt, Math.round(ox + x * step), py, slot, hgt);
      }
    }
    ctx.restore();
  }

  /** Tamamlanmış görseli yüksek çözünürlükte (rehbersiz) bir canvas'a çizer. */
  renderFinal(cellPx: number, opts: DrawOpts = { mystery: false }): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.board.w * cellPx;
    c.height = this.board.h * cellPx;
    const g = c.getContext('2d')!;
    for (let i = 0; i < this.board.cells.length; i++)
      this.painter.drawCell(g, this.board, i, (i % this.board.w) * cellPx, ((i / this.board.w) | 0) * cellPx, cellPx, opts);
    return c;
  }
}
