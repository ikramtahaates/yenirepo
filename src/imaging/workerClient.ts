/** Dönüştürme worker istemcisi: sıra, ilerleme ve iptal. */
import type { Template } from '../core/types';
import type { RgbaImage } from './image';

export interface JobResult { template: Template; stats: Record<string, unknown> & { ms: number }; illustration?: RgbaImage }
type Progress = (f: number, stage: string) => void;

export class ConversionWorker {
  private w: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, { res: (r: JobResult) => void; rej: (e: Error) => void; onProgress?: Progress }>();

  private ensure() {
    if (this.w) return this.w;
    this.w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.w.onmessage = (e) => {
      const m = e.data, p = this.pending.get(m.id);
      if (!p) return;
      if (m.type === 'progress') p.onProgress?.(m.f, m.stage);
      else if (m.type === 'done') { this.pending.delete(m.id); p.res({ template: m.template, stats: m.stats, illustration: m.illustration }); }
      else { this.pending.delete(m.id); p.rej(new Error(m.message)); }
    };
    this.w.onerror = (e) => { for (const p of this.pending.values()) p.rej(new Error(e.message || 'Dönüştürme hatası')); this.pending.clear(); };
    return this.w;
  }

  run(kind: 'color' | 'monochrome', img: RgbaImage, opts: Record<string, unknown> & { id: string; title: string; collection: string }, onProgress?: Progress): Promise<JobResult> {
    const id = ++this.seq;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej, onProgress });
      // Görüntü verisi kopyalanarak gönderilir (aynı görsel birden çok işte kullanılır)
      this.ensure().postMessage({ id, kind, img: { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) }, opts });
    });
  }

  /** Süren tüm işleri iptal eder (worker sonlandırılır, sonraki işte yeniden açılır). */
  cancel() {
    this.w?.terminate();
    this.w = null;
    for (const p of this.pending.values()) p.rej(new Error('İptal edildi'));
    this.pending.clear();
  }

  destroy() {
    this.cancel();
  }
}
