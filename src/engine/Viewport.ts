/**
 * Yakınlaştırma / kaydırma matematiği. Ekran koordinatı = hücre * scale + (tx, ty).
 * scale: bir hücrenin CSS piksel cinsinden kenar uzunluğu.
 *
 * v0.3.0: isteğe bağlı `bounds` (hücre dikdörtgeni). Bölüm bölüm boyamada kamera
 * etkin bölüme sınırlanır: sığdırma, en küçük/büyük yakınlaştırma ve kaydırma
 * sınırları bu dikdörtgene göre hesaplanır. Boyama verisi hücre uzayında kaldığı
 * için kamera hiçbir veriyi değiştirmez.
 */
export interface CellRect { x0: number; y0: number; x1: number; y1: number }

export class Viewport {
  scale = 10;
  tx = 0;
  ty = 0;
  viewW = 1;
  viewH = 1;
  minScale = 1;
  maxScale = 80;
  bounds: CellRect | null = null;

  constructor(public gridW: number, public gridH: number) {}

  private rect(): CellRect {
    return this.bounds ?? { x0: 0, y0: 0, x1: this.gridW, y1: this.gridH };
  }

  setSize(w: number, h: number) {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.updateLimits();
    this.clamp();
  }

  /** 1× (ekrana sığdır) … en az 20×; büyük görsellerde hücre başına 160 px'e kadar. */
  private updateLimits() {
    const fit = this.fitScale();
    this.minScale = Math.min(fit * 0.8, 4);
    this.maxScale = Math.max(fit * 20, 160);
  }

  setBounds(b: CellRect | null) {
    this.bounds = b;
    this.updateLimits();
  }

  fitScale(pad = 16) {
    const r = this.rect();
    return Math.min((this.viewW - pad * 2) / (r.x1 - r.x0), (this.viewH - pad * 2) / (r.y1 - r.y0));
  }

  /** Verilen dikdörtgeni (varsayılan: sınırlar) ekrana sığdıran hedef. */
  fitTarget(r: CellRect = this.rect(), pad = 16) {
    const s = Math.max(0.3, Math.min((this.viewW - pad * 2) / (r.x1 - r.x0), (this.viewH - pad * 2) / (r.y1 - r.y0)));
    return { scale: s, tx: (this.viewW - (r.x0 + r.x1) * s) / 2, ty: (this.viewH - (r.y0 + r.y1) * s) / 2 };
  }

  fit(pad = 16) {
    const t = this.fitTarget(this.rect(), pad);
    this.scale = t.scale; this.tx = t.tx; this.ty = t.ty;
  }

  zoomAt(factor: number, sx: number, sy: number) {
    const s = Math.max(this.minScale, Math.min(this.maxScale, this.scale * factor));
    const k = s / this.scale;
    this.tx = sx - (sx - this.tx) * k;
    this.ty = sy - (sy - this.ty) * k;
    this.scale = s;
    this.clamp();
  }

  pan(dx: number, dy: number) {
    this.tx += dx;
    this.ty += dy;
    this.clamp();
  }

  /** İçeriğin (sınırlar varsa etkin bölümün) en az bir kısmı ekranda kalsın. */
  clamp() {
    const r = this.rect();
    const left = r.x0 * this.scale, top = r.y0 * this.scale;
    const w = (r.x1 - r.x0) * this.scale, h = (r.y1 - r.y0) * this.scale;
    const m = 60;
    // içerik ekrandan küçükse ortada tutulabilir; büyükse kenarlar m kadar içeri girebilir
    this.tx = Math.min(this.viewW - m - left, Math.max(m - w - left, this.tx));
    this.ty = Math.min(this.viewH - m - top, Math.max(m - h - top, this.ty));
  }

  toCell(sx: number, sy: number): { cx: number; cy: number } {
    return { cx: (sx - this.tx) / this.scale, cy: (sy - this.ty) / this.scale };
  }

  cellIndexAt(sx: number, sy: number): number {
    const { cx, cy } = this.toCell(sx, sy);
    const x = Math.floor(cx), y = Math.floor(cy);
    if (x < 0 || y < 0 || x >= this.gridW || y >= this.gridH) return -1;
    return y * this.gridW + x;
  }

  /** Görünen hücre aralığı (dahil); sınırlar varsa onlarla kesişimi. */
  visibleRange() {
    const r = this.rect();
    const x0 = Math.max(r.x0, Math.floor(-this.tx / this.scale));
    const y0 = Math.max(r.y0, Math.floor(-this.ty / this.scale));
    const x1 = Math.min(r.x1 - 1, Math.floor((this.viewW - this.tx) / this.scale));
    const y1 = Math.min(r.y1 - 1, Math.floor((this.viewH - this.ty) / this.scale));
    return { x0, y0, x1, y1 };
  }

  /** Tüm ızgaradaki görünen aralık (sınırlardan bağımsız; genel görünüm için). */
  visibleRangeAll() {
    return {
      x0: Math.max(0, Math.floor(-this.tx / this.scale)), y0: Math.max(0, Math.floor(-this.ty / this.scale)),
      x1: Math.min(this.gridW - 1, Math.floor((this.viewW - this.tx) / this.scale)), y1: Math.min(this.gridH - 1, Math.floor((this.viewH - this.ty) / this.scale)),
    };
  }

  centerOn(cellX: number, cellY: number, scale: number) {
    const s = Math.max(this.minScale, Math.min(this.maxScale, scale));
    return { scale: s, tx: this.viewW / 2 - (cellX + 0.5) * s, ty: this.viewH / 2 - (cellY + 0.5) * s };
  }
}
