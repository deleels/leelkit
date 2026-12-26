import { createCanvas } from '@napi-rs/canvas';
import { expect } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { SavedFile } from './files';
import { cut, drawPdf, pixelsOf, worstDifference, type Box, type Picture } from './pixels';

export function onPaper(width: number, height: number, ...placed: [picture: Picture, box: Box][]): Picture {
  const paper = createCanvas(width, height);
  const context = paper.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  for (const [picture, box] of placed) context.drawImage(picture, box.x, box.y, box.width, box.height);
  return paper;
}

export const scaled = (picture: Picture, width: number, height: number) => cut(picture, { x: 0, y: 0, width: picture.width, height: picture.height }, width, height);

export function turnedRight(picture: Picture): Picture {
  const turned = createCanvas(picture.height, picture.width);
  const context = turned.getContext('2d');
  context.translate(picture.height, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(picture, 0, 0);
  return turned;
}

export function expectSame(saved: Picture, expected: Picture, what: string, limit = 12) {
  expect([saved.width, saved.height], `size of ${what}`).toEqual([expected.width, expected.height]);
  expect(worstDifference(expected, saved, [], { slip: 1 }), `difference of ${what}`).toBeLessThan(limit);
}

export interface Change { left: number; top: number; right: number; bottom: number; strongest: number }

export function changeBetween(before: Picture, after: Picture): Change | null {
  const [a, b] = [pixelsOf(before), pixelsOf(after)];
  const change = { left: Infinity, top: Infinity, right: -1, bottom: -1, strongest: 0 };
  for (let i = 0; i < a.length; i += 4) {
    const apart = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    if (apart < 24) continue;
    const [x, y] = [(i / 4) % before.width, Math.floor(i / 4 / before.width)];
    change.left = Math.min(change.left, x);
    change.top = Math.min(change.top, y);
    change.right = Math.max(change.right, x + 1);
    change.bottom = Math.max(change.bottom, y + 1);
    change.strongest = Math.max(change.strongest, apart);
  }
  return change.right < 0 ? null : change;
}

export interface Words { left: number; middle: number; right: number; baseline: number; ink: number }

export async function wordsOn(file: SavedFile): Promise<Record<string, Words>[]> {
  const pictures = await drawPdf(file, 2);
  const doc = await getDocument({ data: file.bytes.slice(), verbosity: 0 }).promise;
  const pages = [];
  for (const [n, picture] of pictures.entries()) {
    const { items } = await (await doc.getPage(n + 1)).getTextContent();
    const words: Record<string, Words> = {};
    for (const item of items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [left, baseline] = [item.transform[4], picture.height / 2 - item.transform[5]];
      const pixels = pixelsOf(cut(picture, { x: Math.floor(left * 2), y: Math.floor((baseline - item.height * 0.7) * 2), width: Math.ceil(item.width * 2), height: Math.ceil(item.height * 1.4) }));
      const dark = pixels.filter((value, i) => i % 4 === 1 && value < 128).length;
      words[item.str] = { left, middle: left + item.width / 2, right: left + item.width, baseline, ink: dark / (pixels.length / 4) };
    }
    pages.push(words);
  }
  await doc.destroy();
  return pages;
}

export function expectAt(words: Words | undefined, side: 'left' | 'middle' | 'right', x: number, baseline: number) {
  expect(words, 'the words are on the page').toBeDefined();
  expect(Math.abs(words![side] - x), `${side} of the words is at ${words![side]}, not ${x}`).toBeLessThan(1.5);
  expect(Math.abs(words!.baseline - baseline), `the words are at height ${words!.baseline}, not ${baseline}`).toBeLessThan(1.5);
  expect(words!.ink, 'the words can be seen').toBeGreaterThan(0.08);
}
