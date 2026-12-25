import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export interface SamplePage {
  text: string;
  secret?: string;
  after?: string;
  size?: [width: number, height: number];
  turned?: 0 | 90 | 180 | 270;
  visible?: [x: number, y: number, width: number, height: number];
}

export async function makePdf(pages: SamplePage[], { paintSecret = false } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const { text, secret = '', after = '', size = [400, 600] as [number, number], turned = 0, visible } of pages) {
    const page = doc.addPage(size);
    const { width, height } = page.getSize();
    page.drawRectangle({ x: 0, y: height - 60, width: 60, height: 60, color: rgb(1, 0, 0) });
    page.drawRectangle({ x: width - 60, y: height - 60, width: 60, height: 60, color: rgb(0, 0.6, 0) });
    page.drawRectangle({ x: 0, y: 0, width: 60, height: 60, color: rgb(0, 0, 1) });
    page.drawRectangle({ x: width - 60, y: 0, width: 60, height: 60, color: rgb(1, 0.6, 0) });
    const at = { x: 80, y: height / 2, size: 16 };
    page.drawText(text + secret + after, { ...at, font });
    if (paintSecret && secret) {
      const start = at.x + font.widthOfTextAtSize(text, at.size);
      page.drawRectangle({ x: start, y: at.y - 3, width: font.widthOfTextAtSize(secret, at.size), height: 15, color: rgb(1, 0, 1) });
    }
    if (visible) page.setCropBox(...visible);
    page.setRotation(degrees(turned));
  }
  return doc.save();
}

export function checkered(width: number, height: number, side = 7): Buffer {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  for (let y = 0; y < height; y += side) {
    for (let x = 0; x < width; x += side) {
      const light = (x / side + y / side) % 2 === 0;
      context.fillStyle = light ? `rgb(250, ${Math.round((x / width) * 255)}, ${Math.round((y / height) * 255)})` : 'rgb(20, 60, 90)';
      context.fillRect(x, y, side, side);
    }
  }
  return canvas.toBuffer('image/png');
}
