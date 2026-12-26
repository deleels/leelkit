import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument, PDFName, PDFRawStream, StandardFonts, degrees, rgb } from 'pdf-lib';

export interface SamplePage {
  text: string;
  secret?: string;
  after?: string;
  size?: [width: number, height: number];
  turned?: 0 | 90 | 180 | 270;
  visible?: [x: number, y: number, width: number, height: number];
  bare?: boolean;
  band?: [red: number, green: number, blue: number];
  pictures?: { bytes: Uint8Array; lab?: boolean; x: number; y: number; width: number; height: number }[];
}

export async function makePdf(pages: SamplePage[], { paintSecret = false } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const { text, secret = '', after = '', size = [400, 600] as [number, number], turned = 0, visible, bare = false, band, pictures = [] } of pages) {
    const page = doc.addPage(size);
    const { width, height } = page.getSize();
    if (!bare) {
      page.drawRectangle({ x: 0, y: height - 60, width: 60, height: 60, color: rgb(1, 0, 0) });
      page.drawRectangle({ x: width - 60, y: height - 60, width: 60, height: 60, color: rgb(0, 0.6, 0) });
      page.drawRectangle({ x: 0, y: 0, width: 60, height: 60, color: rgb(0, 0, 1) });
      page.drawRectangle({ x: width - 60, y: 0, width: 60, height: 60, color: rgb(1, 0.6, 0) });
    }
    if (band) page.drawRectangle({ x: width / 2 - 50, y: height - 150, width: 100, height: 60, color: rgb(...band) });
    for (const { bytes, lab, ...box } of pictures) {
      const picture = await (bytes[0] === 0xff ? doc.embedJpg(new Uint8Array(bytes)) : doc.embedPng(bytes));
      page.drawImage(picture, box);
      if (!lab) continue;
      await picture.embed();
      (doc.context.lookup(picture.ref) as PDFRawStream).dict.set(PDFName.of('ColorSpace'), doc.context.obj(['Lab', { WhitePoint: [0.9505, 1, 1.089], Range: [-100, 100, -100, 100] }]));
    }
    const at = { x: 80, y: height / 2, size: 16 };
    const line = text + secret + after;
    page.drawText(line, { ...at, font });
    for (let from = secret && paintSecret ? line.indexOf(secret) : -1; from >= 0; from = line.indexOf(secret, from + 1)) {
      const start = at.x + font.widthOfTextAtSize(line.slice(0, from), at.size);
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

export function softPhoto(width: number, height: number): Buffer {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const wave = Math.sin(x / 9 + Math.sin(y / 23) * 3) * 22 + Math.sin(y / 6 + x / 31) * 16;
      image.data.set([110 + (x / width) * 90 + wave, 90 + (y / height) * 90 + wave, 150 - (x / width) * 70 + wave * 0.7, 255], (y * width + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toBuffer('image/jpeg', 98);
}
