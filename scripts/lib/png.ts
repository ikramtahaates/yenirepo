import { PNG } from 'pngjs';
import { readFileSync, writeFileSync } from 'node:fs';
import type { RgbaImage } from '../../src/imaging/image';

export function readPng(file: string): RgbaImage {
  const png = PNG.sync.read(readFileSync(file));
  return { width: png.width, height: png.height, data: png.data };
}

export function writePng(file: string, img: RgbaImage) {
  const png = new PNG({ width: img.width, height: img.height });
  png.data = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength);
  writeFileSync(file, PNG.sync.write(png));
}
