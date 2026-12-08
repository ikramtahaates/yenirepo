/**
 * Moda özgü hücre çizimi. Renderer ortak; yalnızca "bir hücre nasıl görünür"
 * sorusu moda göre değişir. Yeni bir oyun türü yeni bir CellPainter demektir.
 */
import { hexToRgb } from '../core/codec';
import { BLANK, type InkStroke, type Template } from '../core/types';
import { calibrate, drawPrims, INK, inkToGray, PAPER, type CalibratedSymbol } from '../modes/mono/symbols';
import type { Board } from './Board';

export interface CellPainter {
  /** Önbellek katmanında hücre başına piksel. */
  readonly cacheRes: number;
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
  readonly cacheRes: number;
  readonly vectorAbove: number;
  readonly symbols: CalibratedSymbol[];
  constructor(private tpl: Extract<Template, { kind: 'monochrome' }>) {
    const all = calibrate(tpl.symbolSet);
    this.symbols = tpl.palette.map((p) => all.find((s) => s.id === p.symbol)!);
    const maxDim = Math.max(tpl.width, tpl.height);
    this.cacheRes = Math.max(8, Math.min(24, Math.floor(2048 / maxDim)));
    this.vectorAbove = this.cacheRes * 1.25;
  }
  drawCell(ctx: CanvasRenderingContext2D, board: Board, i: number, x: number, y: number, s: number, o: DrawOpts) {
    const v = board.cells[i];
    ctx.fillStyle = PAPER;
    ctx.fillRect(x, y, s, s);
    if (v === BLANK) return;
    if (board.painted[i]) {
      if (o.gray) {
        const g = inkToGray(this.tpl.palette[v].ink);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.fillRect(x, y, s, s);
        return;
      }
      const ink = board.ink.get(i);
      ctx.fillStyle = INK;
      ctx.strokeStyle = INK;
      if (ink && this.symbols[v].id !== 'fill') drawInk(ctx, ink, x, y, s);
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
    const g = inkToGray(this.tpl.palette[index].ink);
    return `rgb(${g},${g},${g})`;
  }
}

/** Elle çizilmiş mürekkebi hücreye ölçekleyerek çizer. */
export function drawInk(ctx: CanvasRenderingContext2D, strokes: InkStroke[], x: number, y: number, s: number) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(0.8, s * 0.12);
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
