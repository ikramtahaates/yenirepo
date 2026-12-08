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
/** Kısmi boya yakın karoları için üst sınır (160 × 256×256 px ≈ 42 MB). */
const PARTIAL_TILE_CAP = 160;
/** Monokrom LOD karoları: 16×16 hücre, hücre başına 8/16/32/64 cihaz pikseli. */
const LOD_TILE = 16;
const LOD_BUCKETS = [8, 16, 32, 64];
const LOD_MAX_PIXELS = 10_000_000;
/** Bu ölçeğin (CSS px/hücre) altında monokromda uzak ton katmanı çizilir. */
const LOD_MIN_SCALE = 5;
interface LodTile { c: HTMLCanvasElement; g: CanvasRenderingContext2D; lod: number; tx: number; ty: number; used: number }

/** Bölüm görünümü durumu. */
export interface SectionView {
  /** 'play': yalnızca etkin bölüm görünür; 'overview': dört bölümlü genel görünüm. */
  mode: 'play' | 'overview';
  active: number;
  done: boolean[];
  /** Genel görünümde etkin bölüm de örtülü mü (geçişlerde örtü kaldırılarak açılır). */
  veilActive: boolean;
  /** Bölüm sınırı çizgilerinin görünürlüğü (finalde 0'a iner). */
  borderAlpha: number;
}

type Ease = 'out' | 'inOut';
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
  private lod = new Map<string, LodTile>();
  private lodPixels = 0;
  private lodClock = 0;
  sectionView: SectionView | null = null;
  private glow: { s: number; t0: number } | null = null;
  private animResolve: (() => void) | null = null;
  private animEase: Ease = 'out';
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
    this.clearLod();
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

  // Kısmi boya iki kademede tutulur (v0.3.0, bellek sınırlı):
  //  - uzak: hücre başına 1 piksel, renk × doluluk (120.000 hücrede ~0,5 MB)
  //  - yakın: yalnızca görünen 8×8 hücrelik karolar, en fazla PARTIAL_TILE_CAP (LRU);
  //    atılan karo gerektiğinde maskelerden yeniden üretilir.
  private partialOverview: HTMLCanvasElement | null = null;
  private partialOverviewCtx: CanvasRenderingContext2D | null = null;
  private emptyTiles = new Set<number>();
  private tileUsed = new Map<number, number>();
  private tileClock = 0;

  rebuildPartials() {
    for (const t of this.tiles.values()) { t.c.width = t.c.height = 0; }
    this.tiles.clear();
    this.tileUsed.clear();
    this.emptyTiles.clear();
    if (!this.rgb.length) return;
    if (!this.partialOverview) {
      this.partialOverview = document.createElement('canvas');
      this.partialOverview.width = this.board.w;
      this.partialOverview.height = this.board.h;
      this.partialOverviewCtx = this.partialOverview.getContext('2d')!;
    }
    this.partialOverviewCtx!.clearRect(0, 0, this.board.w, this.board.h);
    for (const i of this.board.masks.keys()) this.updatePartial(i);
  }

  private updatePartial(i: number) {
    if (!this.rgb.length) return;
    const x = i % this.board.w, y = (i / this.board.w) | 0;
    const key = this.tileKey(x, y);
    const mask = this.board.masks.get(i);
    // uzak katman
    const g = this.partialOverviewCtx;
    if (g) {
      g.clearRect(x, y, 1, 1);
      if (mask) {
        const [r, gg, b] = this.rgb[this.board.cells[i]];
        g.fillStyle = `rgba(${r},${gg},${b},${this.board.coverageOf(i).toFixed(3)})`;
        g.fillRect(x, y, 1, 1);
      }
    }
    if (mask) this.emptyTiles.delete(key);
    const t = this.tiles.get(key);
    if (!t) return; // karo yoksa görünür olduğunda üretilir
    this.writeCell(t, i, x, y, mask);
  }

  private writeCell(t: Tile, i: number, x: number, y: number, mask: Uint32Array | undefined) {
    const lx = (x % TILE) * M, ly = (y % TILE) * M;
    if (!mask) { t.g.clearRect(lx, ly, M, M); return; }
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

  /** Karoyu maskelerden üretir; içinde hiç kısmi hücre yoksa null. */
  private buildPartialTile(tx: number, ty: number): Tile | null {
    const b = this.board;
    const cells: number[] = [];
    for (let y = ty * TILE; y < Math.min(b.h, (ty + 1) * TILE); y++)
      for (let x = tx * TILE; x < Math.min(b.w, (tx + 1) * TILE); x++) if (b.masks.has(y * b.w + x)) cells.push(y * b.w + x);
    if (!cells.length) return null;
    const c = document.createElement('canvas');
    c.width = TILE * M;
    c.height = TILE * M;
    const t: Tile = { c, g: c.getContext('2d')! };
    for (const i of cells) this.writeCell(t, i, i % b.w, (i / b.w) | 0, b.masks.get(i));
    const key = ty * 100000 + tx;
    this.tiles.set(key, t);
    if (this.tiles.size > PARTIAL_TILE_CAP) {
      const old = [...this.tileUsed.entries()].sort((p, q) => p[1] - q[1]);
      for (const [k] of old) {
        if (this.tiles.size <= PARTIAL_TILE_CAP * 0.8) break;
        if (k === key) continue;
        const v = this.tiles.get(k);
        if (v) { v.c.width = v.c.height = 0; this.tiles.delete(k); }
        this.tileUsed.delete(k);
      }
    }
    return t;
  }

  private drawPartials(range: { x0: number; y0: number; x1: number; y1: number }) {
    if (!this.board.masks.size || !this.rgb.length) return;
    const { ctx, vp } = this;
    const s = vp.scale;
    // Yumuşatma KAPALI: bilinear filtreleme bir alt pikseli komşu hücreye sızdırırdı.
    ctx.imageSmoothingEnabled = false;
    if (s * this.dpr < 10 && this.partialOverview) {
      // Uzakta: hücre başına renk × doluluk (alt piksel ayrıntısı zaten seçilemez)
      this.blitVisible(this.partialOverview, 1, range);
      return;
    }
    const tx0 = Math.floor(range.x0 / TILE), tx1 = Math.floor(range.x1 / TILE);
    const ty0 = Math.floor(range.y0 / TILE), ty1 = Math.floor(range.y1 / TILE);
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const key = ty * 100000 + tx;
        if (this.emptyTiles.has(key)) continue;
        let t = this.tiles.get(key) ?? null;
        if (!t) { t = this.buildPartialTile(tx, ty); if (!t) { this.emptyTiles.add(key); continue; } }
        this.tileUsed.set(key, ++this.tileClock);
        ctx.drawImage(t.c, vp.tx + tx * TILE * s, vp.ty + ty * TILE * s, TILE * s, TILE * s);
      }
  }

  /** Teşhis: kısmi boya karo sayısı. */
  get partialTileCount() {
    return this.tiles.size;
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

  /**
   * Hücre başına R piksellik bir katmanın YALNIZCA görünen hücre aralığını çizer.
   * Tüm ızgarayı (ör. 300×400 hücre × 19 px = 5700×7600) hedefleyip kırpmaya
   * güvenmek yazılımsal canvas'larda kare başına onlarca ms tutuyordu.
   */
  private blitVisible(src: HTMLCanvasElement, R: number, r: { x0: number; y0: number; x1: number; y1: number }) {
    const { ctx, vp } = this;
    const s = vp.scale;
    const w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1;
    if (w <= 0 || h <= 0) return;
    ctx.drawImage(src, r.x0 * R, r.y0 * R, w * R, h * R, vp.tx + r.x0 * s, vp.ty + r.y0 * s, w * s, h * s);
  }

  // ---- monokrom LOD karoları --------------------------------------------------
  private lodPending = false;

  private clearLod() {
    this.lod.clear();
    this.lodPixels = 0;
  }

  /** Görünen karoları uygun çözünürlükte çizer; eksikleri kare bütçesiyle üretir. */
  private drawLod(range: { x0: number; y0: number; x1: number; y1: number }, s: number) {
    const { ctx, vp, board, painter } = this;
    const sDev = s * this.dpr;
    if (sDev > LOD_BUCKETS[LOD_BUCKETS.length - 1] * 1.6) {
      // Çok yakın: görünen az sayıda hücre doğrudan vektörel (en keskin)
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) painter.drawCell(ctx, board, y * board.w + x, vp.tx + x * s, vp.ty + y * s, s, this.opts);
      return;
    }
    const tx0 = Math.floor(range.x0 / LOD_TILE), tx1 = Math.floor(range.x1 / LOD_TILE);
    const ty0 = Math.floor(range.y0 / LOD_TILE), ty1 = Math.floor(range.y1 / LOD_TILE);
    // Çözünürlük: ekran çözünürlüğüne en yakın kova; görünen karoların toplamı bellek
    // bütçesinin %60'ını aşacaksa bir alt kovaya inilir (aksi hâlde at-üret döngüsü olur)
    const nTiles = (tx1 - tx0 + 1) * (ty1 - ty0 + 1);
    let bi = LOD_BUCKETS.findIndex((b) => b >= sDev * 0.75);
    if (bi < 0) bi = LOD_BUCKETS.length - 1;
    while (bi > 0 && nTiles * (LOD_TILE * LOD_BUCKETS[bi]) ** 2 > LOD_MAX_PIXELS * 0.6) bi--;
    const lv = LOD_BUCKETS[bi];
    const deadline = performance.now() + 8;
    // Ölçek ~1:1 ise doğrudan piksel kopyası; değilse bilinear ('low'). 'high' (çok
    // örnekli) filtre yazılımsal canvas'larda kare başına onlarca ms tutuyordu.
    const ratio = sDev / lv;
    ctx.imageSmoothingEnabled = ratio < 0.92 || ratio > 1.08;
    ctx.imageSmoothingQuality = 'low';
    const T = LOD_TILE * s;
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const key = `${lv}:${tx}:${ty}`;
        let t = this.lod.get(key);
        if (!t && performance.now() < deadline) t = this.buildLod(lv, tx, ty);
        if (t) {
          t.used = ++this.lodClock;
          ctx.drawImage(t.c, vp.tx + tx * T, vp.ty + ty * T, (t.c.width / lv) * s, (t.c.height / lv) * s);
        } else {
          // Karo henüz hazır değil: uzak ton katmanından geçici gösterim, sonraki karede üretilir
          this.lodPending = true;
          const cw = Math.min(LOD_TILE, board.w - tx * LOD_TILE), ch = Math.min(LOD_TILE, board.h - ty * LOD_TILE);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(this.cache, tx * LOD_TILE, ty * LOD_TILE, cw, ch, vp.tx + tx * T, vp.ty + ty * T, cw * s, ch * s);
          ctx.imageSmoothingEnabled = ratio < 0.92 || ratio > 1.08;
        }
      }
  }

  private buildLod(lv: number, tx: number, ty: number): LodTile {
    const { board, painter } = this;
    const cw = Math.min(LOD_TILE, board.w - tx * LOD_TILE), ch = Math.min(LOD_TILE, board.h - ty * LOD_TILE);
    const c = document.createElement('canvas');
    c.width = cw * lv;
    c.height = ch * lv;
    const g = c.getContext('2d')!;
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) painter.drawCell(g, board, (ty * LOD_TILE + y) * board.w + tx * LOD_TILE + x, x * lv, y * lv, lv, this.opts);
    const t: LodTile = { c, g, lod: lv, tx, ty, used: ++this.lodClock };
    this.lod.set(`${lv}:${tx}:${ty}`, t);
    this.lodPixels += c.width * c.height;
    // Bellek sınırı: en eski kullanılan karoları at
    if (this.lodPixels > LOD_MAX_PIXELS) {
      const arr = [...this.lod.entries()].sort((a, b) => a[1].used - b[1].used);
      for (const [k, v] of arr) {
        if (this.lodPixels <= LOD_MAX_PIXELS * 0.75) break;
        if (v === t) continue;
        this.lod.delete(k);
        this.lodPixels -= v.c.width * v.c.height;
        v.c.width = v.c.height = 0;
      }
    }
    return t;
  }

  /** Teşhis/performans: karo önbelleği durumu. */
  get lodStats() {
    return { tiles: this.lod.size, pixels: this.lodPixels };
  }

  // ---- bölümler -------------------------------------------------------------------
  private drawSections(now: number) {
    const sv = this.sectionView, secs = this.board.sections;
    if (!sv || !secs) return;
    const { ctx, vp } = this;
    const s = vp.scale;
    const rectOf = (r: { x0: number; y0: number; x1: number; y1: number }) => [vp.tx + r.x0 * s, vp.ty + r.y0 * s, (r.x1 - r.x0) * s, (r.y1 - r.y0) * s] as const;
    if (sv.mode === 'play') {
      // Yalnızca etkin bölüm: dışını arka plan rengiyle kapat
      const [x, y, w, h] = rectOf(secs[sv.active]);
      ctx.fillStyle = this.theme.bg;
      ctx.fillRect(0, 0, vp.viewW, Math.max(0, y));
      ctx.fillRect(0, y + h, vp.viewW, Math.max(0, vp.viewH - y - h));
      ctx.fillRect(0, y, Math.max(0, x), h);
      ctx.fillRect(x + w, y, Math.max(0, vp.viewW - x - w), h);
    } else {
      // Genel görünüm: tamamlanmayan bölümler gizemini korur
      for (let k = 0; k < 4; k++) {
        if (sv.done[k] || (k === sv.active && !sv.veilActive)) continue;
        const [x, y, w, h] = rectOf(secs[k]);
        ctx.fillStyle = this.theme.dark ? '#2b2531' : '#f4ede6';
        ctx.fillRect(x, y, w, h);
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        ctx.strokeStyle = this.theme.dark ? 'rgba(255,255,255,0.05)' : 'rgba(120,90,110,0.07)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let d = -h; d < w + h; d += 14) { ctx.moveTo(x + d, y); ctx.lineTo(x + d - h, y + h); }
        ctx.stroke();
        ctx.restore();
        const r = Math.max(10, Math.min(w, h) * 0.16);
        ctx.fillStyle = k === sv.active ? this.theme.accent : this.theme.dark ? 'rgba(255,255,255,0.14)' : 'rgba(120,90,110,0.16)';
        ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = k === sv.active ? '#fff' : this.theme.dark ? 'rgba(255,255,255,0.7)' : 'rgba(80,60,80,0.7)';
        ctx.font = `700 ${Math.round(r * 1.1)}px ui-rounded, system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(k + 1), x + w / 2, y + h / 2 + 1);
      }
      if (sv.borderAlpha > 0) {
        const mid = secs[0];
        const bx = vp.tx + mid.x1 * s, by = vp.ty + mid.y1 * s;
        const [x0, y0] = [vp.tx, vp.ty], W = this.board.w * s, H = this.board.h * s;
        ctx.save();
        ctx.globalAlpha = sv.borderAlpha;
        ctx.strokeStyle = this.theme.bg;
        ctx.lineWidth = Math.max(2, Math.min(6, s * 0.5));
        ctx.beginPath(); ctx.moveTo(bx, y0); ctx.lineTo(bx, y0 + H); ctx.moveTo(x0, by); ctx.lineTo(x0 + W, by); ctx.stroke();
        ctx.restore();
      }
    }
    if (this.glow) {
      const t = (now - this.glow.t0) / 1100;
      if (t < 1) {
        const [x, y, w, h] = rectOf(secs[this.glow.s]);
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        // Köşegen boyunca kayan yumuşak ışık
        const p = -0.3 + t * 1.6;
        const g = ctx.createLinearGradient(x + w * (p - 0.25), y + h * (p - 0.25), x + w * (p + 0.25), y + h * (p + 0.25));
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${0.55 * (1 - t * 0.6)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
        ctx.restore();
        ctx.strokeStyle = `rgba(255,214,235,${0.9 * (1 - t)})`;
        ctx.lineWidth = 4;
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      }
    }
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
      if (this.lod.size) {
        const tx = Math.floor(x / LOD_TILE), ty = Math.floor(y / LOD_TILE);
        for (const lv of LOD_BUCKETS) {
          const t = this.lod.get(`${lv}:${tx}:${ty}`);
          if (t) this.painter.drawCell(t.g, this.board, i, (x - tx * LOD_TILE) * lv, (y - ty * LOD_TILE) * lv, lv, this.opts);
        }
      }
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

  /** Kamera animasyonu; bitince çözülen bir Promise döndürür (kesilirse de çözülür). */
  animateTo(target: { scale: number; tx: number; ty: number }, d = 450, ease: Ease = 'out'): Promise<void> {
    this.animResolve?.();
    this.animEase = ease;
    if (d <= 0) {
      this.vp.scale = target.scale; this.vp.tx = target.tx; this.vp.ty = target.ty;
      this.anim = null;
      this.viewMoved();
      return Promise.resolve();
    }
    this.anim = { from: { s: this.vp.scale, tx: this.vp.tx, ty: this.vp.ty }, to: target, t0: performance.now(), d };
    this.invalidate();
    return new Promise((res) => { this.animResolve = res; });
  }

  get animating() {
    return !!this.anim;
  }

  /** Bölüm tamamlandı parıltısı. */
  glowSection(sec: number) {
    this.glow = { s: sec, t0: performance.now() };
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
      const e = this.animEase === 'inOut' ? (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) : 1 - Math.pow(1 - t, 3);
      const { from, to } = this.anim;
      // Ölçek logaritmik olarak enterpole edilir: yakınlaşma/uzaklaşma doğal hissettirir
      const ls = Math.log(from.s) + (Math.log(to.scale) - Math.log(from.s)) * e;
      const sc = Math.exp(ls);
      // Ekran merkezindeki hücre noktası düzgün ilerlesin
      const cx0 = (this.vp.viewW / 2 - from.tx) / from.s, cy0 = (this.vp.viewH / 2 - from.ty) / from.s;
      const cx1 = (this.vp.viewW / 2 - to.tx) / to.scale, cy1 = (this.vp.viewH / 2 - to.ty) / to.scale;
      const cx = cx0 + (cx1 - cx0) * e, cy = cy0 + (cy1 - cy0) * e;
      this.vp.scale = sc;
      this.vp.tx = this.vp.viewW / 2 - cx * sc;
      this.vp.ty = this.vp.viewH / 2 - cy * sc;
      this.lastMove = now;
      if (t >= 1) {
        this.anim = null;
        this.vp.scale = to.scale; this.vp.tx = to.tx; this.vp.ty = to.ty;
        this.viewMoved();
        const r = this.animResolve; this.animResolve = null; r?.();
      } else again = true;
    }
    if (this.dirty || again) this.draw(now);
    this.flashes = this.flashes.filter((f) => now - f.t0 < 420);
    this.pops = this.pops.filter((f) => now - f.t0 < POP_MS);
    if (this.glow && now - this.glow.t0 > 1100) this.glow = null;
    if (this.flashes.length || this.pops.length || this.glow || this.lodPending || (this.pulse && now - this.pulse.t0 < 1600)) again = true;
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

    // Kağıt gölgesi — görünen alana kırpılmış dikdörtgende (devasa bir dikdörtgene bulanık
    // gölge uygulamak yüksek yakınlaştırmada kare başına onlarca ms tutuyordu)
    {
      const m = 40;
      const x0 = Math.max(vp.tx, -m), y0 = Math.max(vp.ty, -m);
      const x1 = Math.min(vp.tx + W, vp.viewW + m), y1 = Math.min(vp.ty + H, vp.viewH + m);
      const covers = vp.tx <= 0 && vp.ty <= 0 && vp.tx + W >= vp.viewW && vp.ty + H >= vp.viewH;
      if (covers) {
        // Kâğıt tüm ekranı kaplıyor: kenar görünmez, gölge gereksiz
      } else if (x1 > x0 && y1 > y0) {
        ctx.save();
        ctx.shadowColor = 'rgba(40,25,50,0.16)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 4;
        ctx.fillStyle = '#fbf8f1';
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        ctx.restore();
      }
    }

    const overview = this.sectionView?.mode === 'overview';
    const range = overview ? vp.visibleRangeAll() : vp.visibleRange();
    const guides = this.showGuides && !board.complete;
    this.lodPending = false;
    if (painter.lod && s >= LOD_MIN_SCALE) {
      this.drawLod(range, s);
    } else {
      // Uzak plan: önbelleği ölçekle. Renkli modda keskin piksel; monokromda
      // küçültürken yumuşatma, sembol yoğunluğunun griye dönüşmesini sağlar.
      ctx.imageSmoothingEnabled = painter.lod ? s < 1 : painter.cacheRes > 1 && s < painter.cacheRes;
      ctx.imageSmoothingQuality = 'low';
      this.blitVisible(this.cache, painter.cacheRes, range);
    }
    this.drawPartials(range);

    if (guides) {
      // Seçili numara dışındaki tamamlanmamış hücreler gri örtü altında (boyamaya kapalı)
      ctx.imageSmoothingEnabled = false;
      this.blitVisible(this.tintedMask(), 1, range);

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
    this.drawSections(now);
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
