/**
 * Moda özgü hücre çizimi. Renderer ortak; yalnızca "bir hücre nasıl görünür"
 * sorusu moda göre değişir. Yeni bir oyun türü yeni bir CellPainter demektir.
 */
import { hexToRgb } from '../core/codec';
import { BLANK, type InkStroke, type Template } from '../core/types';
import { calibrate, drawPrims, INK, inkToGraySrgb, PAPER, type CalibratedSymbol } from '../modes/mono/symbols';
import type { Board } from './Board';

export interface CellPainter {
  /** Önbellek katmanında hücre başına piksel. */
  readonly cacheRes: number;
  /** Yakın planda çözünürlüğe bağlı karo önbelleği (LOD) kullanılsın mı (monokrom). */
  readonly lod: boolean;
  /** Bu ölçeğin (CSS px/hücre) üstünde görünen hücreler tek tek vektörel çizilir. */
  readonly vectorAbove: number;
  /** Hücreyi (x, y, s) kutusuna çizer. */
  drawCell(ctx: CanvasRenderingContext2D, board: Board, i: number, x: number, y: number, s: number, opts: DrawOpts): void;
  /** Palet girdisinin numara rengi için zemin parlaklığı (kontrast seçimi). */
  swatchCss(index: number): string;
}

export interface DrawOpts {
  mystery: boolean;
  /** Tamamlanmış monokrom görselin gri ton önizlemesi. */
  gray?: boolean;
  dark?: boolean;
}

export const PAPER_CSS = PAPER;
const PAPER_DARK = '#f3eee6';

function mix(hex: string, toward: [number, number, number], t: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgb(${Math.round(r + (toward[0] - r) * t)},${Math.round(g + (toward[1] - g) * t)},${Math.round(b + (toward[2] - b) * t)})`;
}

export class ColorPainter implements CellPainter {
  readonly cacheRes = 1;
  readonly lod = false;
  readonly vectorAbove = Infinity;
  private hint: string[];
  constructor(private tpl: Extract<Template, { kind: 'color' }>) {
    // Normal (gizemsiz) mod: hedef rengin soluk, gri tonlu hâli
    this.hint = tpl.palette.map((p) => {
      const [r, g, b] = hexToRgb(p.hex);
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const v = Math.round(200 + (l / 255) * 48);
      return mix(p.hex, [v, v, v], 0.82);
    });
  }
  drawCell(ctx: CanvasRenderingContext2D, board: Board, i: number, x: number, y: number, s: number, o: DrawOpts) {
    const v = board.cells[i];
    if (v === BLANK) ctx.fillStyle = PAPER;
    else if (board.painted[i]) ctx.fillStyle = this.tpl.palette[v].hex;
    else ctx.fillStyle = o.mystery ? (o.dark ? PAPER_DARK : PAPER) : this.hint[v];
    ctx.fillRect(x, y, s, s);
  }
  swatchCss(index: number) {
    return this.tpl.palette[index].hex;
  }
}

export class MonoPainter implements CellPainter {
  /**
   * v0.3.0: uzak katman hücre başına 1 piksel (gerçek görünen ton); yakında
   * Renderer çözünürlüğe bağlı sembol karoları üretir (lod). 400×300 bir
   * şablonda eski tam çözünürlüklü sembol önbelleği ~30 MB tutuyordu.
   */
  readonly cacheRes = 1;
  readonly lod = true;
  readonly vectorAbove = Infinity;
  readonly symbols: CalibratedSymbol[];
  private toneCss: string[];
  private hintCss: string[];
  private lineW: number[];
  constructor(tpl: Extract<Template, { kind: 'monochrome' }>) {
    const all = calibrate(tpl.symbolSet);
    this.symbols = tpl.palette.map((p) => all.find((s) => s.id === p.symbol)!);
    this.toneCss = tpl.palette.map((p) => { const g = inkToGraySrgb(p.ink); return `rgb(${g},${g},${g})`; });
    this.hintCss = tpl.palette.map((p) => { const g = Math.round(248 - (248 - inkToGraySrgb(p.ink)) * 0.16); return `rgb(${g},${g},${g})`; });
    this.lineW = this.symbols.map((sy) => Math.max(0.08, ...sy.prims.map((q) => (q.t === 'line' ? q.w : 0))));
  }
  drawCell(ctx: CanvasRenderingContext2D, board: Board, i: number, x: number, y: number, s: number, o: DrawOpts) {
    const v = board.cells[i];
    if (s <= 2.5) {
      // Uzak görünüm: sembolün ekranda (sRGB karışımı) oluşturduğu gerçek gri
      ctx.fillStyle = v === BLANK ? PAPER : board.painted[i] ? this.toneCss[v] : o.mystery ? PAPER : this.hintCss[v];
      ctx.fillRect(x, y, s, s);
      return;
    }
    ctx.fillStyle = PAPER;
    ctx.fillRect(x, y, s, s);
    if (v === BLANK) return;
    if (board.painted[i]) {
      if (o.gray) {
        ctx.fillStyle = this.toneCss[v];
        ctx.fillRect(x, y, s, s);
        return;
      }
      const ink = board.ink.get(i);
      ctx.fillStyle = INK;
      ctx.strokeStyle = INK;
      if (ink && this.symbols[v].id !== 'fill') drawInk(ctx, ink, x, y, s, this.lineW[v]);
      else drawPrims(ctx, this.symbols[v].prims, x, y, s);
    } else if (!o.mystery) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = INK;
      ctx.strokeStyle = INK;
      drawPrims(ctx, this.symbols[v].prims, x, y, s);
      ctx.globalAlpha = 1;
    }
  }
  swatchCss(index: number) {
    return this.toneCss[index];
  }
}

/** Elle çizilmiş mürekkebi hücreye ölçekleyerek çizer. */
export function drawInk(ctx: CanvasRenderingContext2D, strokes: InkStroke[], x: number, y: number, s: number, width = 0.12) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // v0.3.0: el çizimi, sembolün kalibre edilmiş çizgi kalınlığıyla çizilir → uzaktan ton korunur
  ctx.lineWidth = Math.max(0.8, s * width);
  for (const st of strokes) {
    ctx.beginPath();
    if (st.length <= 4) {
      ctx.arc(x + (st[0] / 255) * s, y + (st[1] / 255) * s, Math.max(0.6, s * 0.1), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.moveTo(x + (st[0] / 255) * s, y + (st[1] / 255) * s);
    for (let k = 2; k < st.length; k += 2) ctx.lineTo(x + (st[k] / 255) * s, y + (st[k + 1] / 255) * s);
    ctx.stroke();
  }
}

export function createPainter(t: Template): CellPainter {
  return t.kind === 'color' ? new ColorPainter(t) : new MonoPainter(t);
}
