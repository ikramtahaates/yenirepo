/// <reference lib="webworker" />
/**
 * Görüntü dönüştürme iş parçacığı (Web Worker). Yüksek çözünürlüklü dönüştürmeler
 * arayüzü dondurmaz; ilerleme bildirir, iptal = worker.terminate().
 * v0.3.1: opts.illustration → iki aşamalı illüstrasyon dönüşümü; illüstrasyon görüntüsü de döner.
 * v0.3.2: opts.natural → Doğal Piksel motoru.
 */
import { convertToColor } from './colorPipeline';
import { convertToMono } from './monoPipeline';
import { convertIllustrated, type IllustratedOpts } from './illustrationPipeline';
import { convertNatural, type NaturalOpts } from './naturalPipeline';

export interface JobRequest {
  id: number;
  kind: 'color' | 'monochrome';
  img: { width: number; height: number; data: Uint8ClampedArray };
  opts: Record<string, unknown> & { id: string; title: string; collection: string; illustration?: boolean; natural?: boolean };
}

const ctx = self as unknown as DedicatedWorkerGlobalScope;
ctx.onmessage = (e: MessageEvent<JobRequest>) => {
  const { id, kind, img, opts } = e.data;
  try {
    const progress = (f: number, stage: string) => ctx.postMessage({ id, type: 'progress', f, stage });
    if (opts.natural) {
      const r = convertNatural(kind, img, opts as unknown as NaturalOpts, progress);
      ctx.postMessage({ id, type: 'done', template: r.template, stats: r.stats });
      return;
    }
    if (opts.illustration) {
      const r = convertIllustrated(kind, img, opts as unknown as IllustratedOpts, progress);
      const im = r.illustration.image;
      const data = new Uint8ClampedArray(im.data); // önbellekteki görüntü korunur; kopya aktarılır
      ctx.postMessage({ id, type: 'done', template: r.template, stats: r.stats, illustration: { width: im.width, height: im.height, data } }, [data.buffer]);
      return;
    }
    const r = kind === 'color' ? convertToColor(img, opts, progress) : convertToMono(img, opts, progress);
    ctx.postMessage({ id, type: 'done', template: r.template, stats: r.stats });
  } catch (err) {
    ctx.postMessage({ id, type: 'error', message: (err as Error).message });
  }
};
