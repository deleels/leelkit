import { createCanvas } from '@napi-rs/canvas';
import { expect } from '@playwright/test';
import { cut, pixelsOf, worstDifference, type Box, type Picture } from './pixels';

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
