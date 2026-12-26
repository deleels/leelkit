import path from 'node:path';
import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { SavedFile } from './files';

export type Picture = Canvas;
export interface Box { x: number; y: number; width: number; height: number }
export type Colour = [red: number, green: number, blue: number];

const fonts = `${path.resolve(import.meta.dirname, '../../node_modules/pdfjs-dist/standard_fonts').replaceAll('\\', '/')}/`;

export async function drawPdf(file: Pick<SavedFile, 'bytes'>, scale = 1, password?: string): Promise<Picture[]> {
  const doc = await getDocument({ data: file.bytes.slice(), password, verbosity: 0, standardFontDataUrl: fonts, disableFontFace: true }).promise;
  const pictures = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context as unknown as CanvasRenderingContext2D, viewport }).promise;
    pictures.push(canvas);
  }
  await doc.destroy();
  return pictures;
}

export async function drawImage(file: Pick<SavedFile, 'bytes'>): Promise<Picture> {
  const image = await loadImage(Buffer.from(file.bytes));
  const canvas = createCanvas(image.width, image.height);
  canvas.getContext('2d').drawImage(image, 0, 0);
  return canvas;
}

export function cut(picture: Picture, box: Box, width = Math.round(box.width), height = Math.round(box.height)): Picture {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  if (width === box.width && height === box.height) {
    context.putImageData(picture.getContext('2d').getImageData(box.x, box.y, width, height), 0, 0);
    return canvas;
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, box.x, box.y, box.width, box.height, 0, 0, width, height);
  return canvas;
}

export const pixelsOf = (picture: Picture) => picture.getContext('2d').getImageData(0, 0, picture.width, picture.height).data;

export function colourAt(picture: Picture, x: number, y: number): Colour {
  const [red, green, blue] = picture.getContext('2d').getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
  return [red, green, blue];
}

export function shareOf(picture: Picture, colour: Colour, tolerance = 12): number {
  const pixels = pixelsOf(picture);
  let same = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (colour.every((value, channel) => Math.abs(pixels[i + channel] - value) <= tolerance)) same++;
  }
  return same / (pixels.length / 4);
}

function nearest(from: Picture, to: Picture, slip: number): Float32Array {
  const [a, b] = [pixelsOf(from), pixelsOf(to)];
  const [sameA, sameB] = [new Uint32Array(a.buffer, a.byteOffset, a.length / 4), new Uint32Array(b.buffer, b.byteOffset, b.length / 4)];
  const { width, height } = from;
  const apart = (i: number, k: number) => (Math.abs(a[i] - b[k]) + Math.abs(a[i + 1] - b[k + 1]) + Math.abs(a[i + 2] - b[k + 2]) + Math.abs(a[i + 3] - b[k + 3])) / 3;
  const result = new Float32Array(width * height);
  for (let at = 0; at < result.length; at++) {
    if (sameA[at] === sameB[at]) continue;
    let least = apart(at * 4, at * 4);
    const x = at % width;
    const y = (at - x) / width;
    for (let down = Math.max(0, y - slip); down <= Math.min(height - 1, y + slip); down++) {
      for (let across = Math.max(0, x - slip); across <= Math.min(width - 1, x + slip); across++) {
        least = Math.min(least, apart(at * 4, (down * width + across) * 4));
      }
    }
    result[at] = least;
  }
  return result;
}

export function worstDifference(first: Picture, second: Picture, except: Box[] = [], { tile = 32, slip = 0 } = {}): number {
  if (first.width !== second.width || first.height !== second.height) {
    throw new Error(`The pictures have different sizes: ${first.width}x${first.height} and ${second.width}x${second.height}.`);
  }
  const [gone, added] = [nearest(first, second, slip), nearest(second, first, slip)];
  const across = Math.max(1, Math.round(first.width / tile));
  const down = Math.max(1, Math.round(first.height / tile));
  const sums = new Float64Array(across * down);
  const counts = new Float64Array(sums.length);
  for (let y = 0; y < first.height; y++) {
    const boxes = except.filter((box) => y >= box.y && y < box.y + box.height);
    const row = Math.min(down - 1, Math.floor(y / tile)) * across;
    for (let x = 0; x < first.width; x++) {
      if (boxes.some((box) => x >= box.x && x < box.x + box.width)) continue;
      const at = row + Math.min(across - 1, Math.floor(x / tile));
      const dot = y * first.width + x;
      sums[at] += Math.max(gone[dot], added[dot]);
      counts[at]++;
    }
  }
  return Math.max(...sums.map((sum, at) => (counts[at] > 0 ? sum / counts[at] : 0)));
}

export function blackOver(marks: Picture, picture: Picture, margin = 12): { uncovered: number; around: Box[] } {
  const [wanted, found] = [pixelsOf(marks), pixelsOf(picture)];
  let uncovered = 0;
  let [top, bottom] = [Infinity, -1];
  const columns = new Set<number>();
  for (let i = 0; i < wanted.length; i += 4) {
    if (wanted[i] < 250 || wanted[i + 1] > 5 || wanted[i + 2] < 250) continue;
    if (found[i] + found[i + 1] + found[i + 2] > 0) uncovered++;
    const [x, y] = [(i / 4) % marks.width, Math.floor(i / 4 / marks.width)];
    columns.add(x);
    [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
  }
  const around: Box[] = [];
  for (const x of [...columns].sort((a, b) => a - b)) {
    const last = around.at(-1);
    if (last && x + margin <= last.x + last.width + margin * 2) last.width = x + margin - last.x;
    else around.push({ x: x - margin, y: top - margin, width: margin * 2, height: bottom - top + margin * 2 });
  }
  return { uncovered, around };
}

export function detail(picture: Picture): number {
  const pixels = pixelsOf(picture);
  let sum = 0;
  for (let i = 4; i < pixels.length; i += 4) sum += Math.abs(pixels[i] - pixels[i - 4]);
  return sum / (pixels.length / 4);
}
