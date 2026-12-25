import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { zlibSync } from 'fflate';
import type { Rect, RgbaImage } from '../../src/core/types.js';

export type Rgb = readonly [number, number, number];
export const yellow = [255, 255, 57] as const;
export const magenta = [255, 57, 156] as const;

export function bitmap(width: number, height: number, color: Rgb = [0, 0, 0]): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = color[0];
    data[i + 1] = color[1];
    data[i + 2] = color[2];
    data[i + 3] = 255;
  }
  return { width, height, data };
}

export function pixel(image: RgbaImage, x: number, y: number, color: Rgb): void {
  if (x < 0 || x >= image.width || y < 0 || y >= image.height) return;
  image.data.set(color, 4 * (y * image.width + x));
}

export function paint(image: RgbaImage, area: Rect, color: Rgb): void {
  for (let y = area.y; y < area.y + area.height; y++) {
    for (let x = area.x; x < area.x + area.width; x++) pixel(image, x, y, color);
  }
}

export function paintGlyphs(image: RgbaImage, glyphs: readonly string[], x: number, y: number, color: Rgb): void {
  for (const glyph of glyphs) {
    const rows = glyph.split('/');
    rows.forEach((row, dy) => [...row].forEach((bit, dx) => {
      if (bit === '#') pixel(image, x + dx, y + dy, color);
    }));
    x += rows[0]!.length + 1;
  }
}

export interface PngSpec {
  readonly depth: number;
  readonly color: number;
  readonly scanlines: readonly number[] | Uint8Array;
  readonly width?: number;
  readonly height?: number;
  readonly interlace?: number;
  readonly transparency?: readonly number[];
  readonly palette?: readonly number[];
  readonly chunkOrder?: readonly ('PLTE' | 'tRNS' | 'IDAT')[];
  readonly corruptAdler?: boolean;
  readonly padding?: readonly number[];
  readonly level?: 0 | 6;
}

export function png({ depth, color, scanlines, width = 2, height = 1, interlace = 0, transparency, palette, corruptAdler,
  padding = [], level = 6, chunkOrder = ['PLTE', 'tRNS', 'IDAT'] }: PngSpec): Uint8Array {
  function chunk(type: string, data: Uint8Array): Uint8Array {
    const bytes = new Uint8Array(data.length + 12);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, data.length);
    bytes.set(new TextEncoder().encode(type), 4);
    bytes.set(data, 8);
    let crc = -1;
    for (const byte of bytes.subarray(4, -4)) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    view.setUint32(bytes.length - 4, ~crc);
    return bytes;
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([depth, color], 8);
  header[12] = interlace;
  const compressed = zlibSync(scanlines instanceof Uint8Array ? scanlines : Uint8Array.from(scanlines), { level });
  if (corruptAdler) compressed[compressed.length - 1] = compressed[compressed.length - 1]! ^ 1;
  const parts = {
    PLTE: palette ? [chunk('PLTE', Uint8Array.from(palette))] : [],
    tRNS: transparency ? [chunk('tRNS', Uint8Array.from(transparency))] : [],
    IDAT: [chunk('IDAT', compressed.subarray(0, -2)), chunk('IDAT', Uint8Array.of(...compressed.subarray(-2), ...padding))],
  };
  const chunks = [
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', header),
    ...chunkOrder.flatMap(type => parts[type]),
    chunk('IEND', new Uint8Array()),
  ];
  const bytes = new Uint8Array(chunks.reduce((len, part) => len + part.length, 0));
  let offset = 0;
  for (const part of chunks) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}

export function sample(name: string): Uint8Array {
  return readFileSync(fileURLToPath(new URL(`../fixtures/samples/${name}`, import.meta.url)));
}

export function encodeBmp24(image: RgbaImage): Buffer {
  const { width, height, data } = image;
  const stride = Math.ceil(width * 3 / 4) * 4;
  const bytes = Buffer.alloc(54 + stride * height);
  bytes.write('BM');
  bytes.writeUInt32LE(bytes.length, 2);
  bytes.writeUInt32LE(54, 10);
  bytes.writeUInt32LE(40, 14);
  bytes.writeInt32LE(width, 18);
  bytes.writeInt32LE(height, 22);
  bytes.writeUInt16LE(1, 26);
  bytes.writeUInt16LE(24, 28);
  bytes.writeUInt32LE(stride * height, 34);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = 54 + (height - 1 - y) * stride + x * 3;
      bytes[dst] = data[src + 2]!;
      bytes[dst + 1] = data[src + 1]!;
      bytes[dst + 2] = data[src]!;
    }
  }
  return bytes;
}
