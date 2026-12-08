/**
 * Yakınlaştırma / kaydırma matematiği. Ekran koordinatı = hücre * scale + (tx, ty).
 * scale: bir hücrenin CSS piksel cinsinden kenar uzunluğu.
 */
export class Viewport {
  scale = 10;
  tx = 0;
  ty = 0;
  viewW = 1;
  viewH = 1;
  minScale = 1;
  maxScale = 80;

  constructor(public gridW: number, public gridH: number) {}

  setSize(w: number, h: number) {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    // 1× (ekrana sığdır) … en az 20×; büyük görsellerde hücre başına 160 px'e kadar
    const fit = this.fitScale();
    this.minScale = Math.min(fit * 0.8, 4);
    this.maxScale = Math.max(fit * 20, 160);
    this.clamp();
  }

  fitScale(pad = 16) {
    return Math.min((this.viewW - pad * 2) / this.gridW, (this.viewH - pad * 2) / this.gridH);
  }

  fit(pad = 16) {
    this.scale = Math.max(0.5, this.fitScale(pad));
    this.tx = (this.viewW - this.gridW * this.scale) / 2;
    this.ty = (this.viewH - this.gridH * this.scale) / 2;
  }

  /** Ekran noktası (sx, sy) sabit kalacak şekilde ölçekle. */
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

  /** Resmin en az bir kısmı ekranda kalsın. */
  clamp() {
    const w = this.gridW * this.scale, h = this.gridH * this.scale;
    const m = 60;
    this.tx = Math.min(this.viewW - m, Math.max(m - w, this.tx));
    this.ty = Math.min(this.viewH - m, Math.max(m - h, this.ty));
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

  /** Görünen hücre aralığı (dahil). */
  visibleRange() {
    const x0 = Math.max(0, Math.floor(-this.tx / this.scale));
    const y0 = Math.max(0, Math.floor(-this.ty / this.scale));
    const x1 = Math.min(this.gridW - 1, Math.floor((this.viewW - this.tx) / this.scale));
    const y1 = Math.min(this.gridH - 1, Math.floor((this.viewH - this.ty) / this.scale));
    return { x0, y0, x1, y1 };
  }

  /** Bir hücreyi ortalayacak hedef durum. */
  centerOn(cellX: number, cellY: number, scale: number) {
    const s = Math.max(this.minScale, Math.min(this.maxScale, scale));
    return { scale: s, tx: this.viewW / 2 - (cellX + 0.5) * s, ty: this.viewH / 2 - (cellY + 0.5) * s };
  }
}
