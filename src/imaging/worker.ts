/// <reference lib="webworker" />
/**
 * Görüntü dönüştürme iş parçacığı (Web Worker). Yüksek çözünürlüklü dönüştürmeler
 * arayüzü dondurmaz; ilerleme bildirir, iptal = worker.terminate().
 */
import { convertToColor } from './colorPipeline';
import { convertToMono } from './monoPipeline';

export interface JobRequest {
  id: number;
  kind: 'color' | 'monochrome';
  img: { width: number; height: number; data: Uint8ClampedArray };
  opts: Record<string, unknown> & { id: string; title: string; collection: string };
}

const ctx = self as unknown as DedicatedWorkerGlobalScope;
ctx.onmessage = (e: MessageEvent<JobRequest>) => {
  const { id, kind, img, opts } = e.data;
  try {
    const progress = (f: number, stage: string) => ctx.postMessage({ id, type: 'progress', f, stage });
    const r = kind === 'color' ? convertToColor(img, opts, progress) : convertToMono(img, opts, progress);
    ctx.postMessage({ id, type: 'done', template: r.template, stats: r.stats });
  } catch (err) {
    ctx.postMessage({ id, type: 'error', message: (err as Error).message });
  }
};
