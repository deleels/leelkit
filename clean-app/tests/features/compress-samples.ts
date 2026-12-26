import { randomBytes } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { protectPdf } from '../../src/engines/pdf-inspect-crypto';

export interface Upload { name: string; mimeType: string; buffer: Buffer }

export const upload = (name: string, bytes: Uint8Array): Upload => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });

export function photo(seed: number, width = 900, height = 600): Buffer {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  const sky = context.createLinearGradient(0, 0, width, height);
  sky.addColorStop(0, `hsl(${(seed * 67) % 360} 70% 70%)`);
  sky.addColorStop(1, `hsl(${(seed * 67 + 90) % 360} 60% 35%)`);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  let state = seed * 7919 + 1;
  const next = () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
  for (let i = 0; i < 500; i++) {
    context.fillStyle = `hsl(${next() * 360} 60% 50% / 0.35)`;
    context.beginPath();
    context.arc(next() * width, next() * height, 4 + next() * width * 0.06, 0, Math.PI * 2);
    context.fill();
  }
  return canvas.toBuffer('image/jpeg', 98);
}

export async function photoPdf(title: string, seed: number, pages = 2): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let n = 1; n <= pages; n++) {
    const page = doc.addPage([420, 420]);
    page.drawImage(await doc.embedJpg(photo(seed * 10 + n)), { x: 30, y: 90, width: 360, height: 240 });
    page.drawText(`${title} page ${n} of ${pages}`, { x: 30, y: 360, size: 20, font });
  }
  return doc.save();
}

export async function lockedPdf(): Promise<Uint8Array> {
  return protectPdf(await photoPdf('Locked file', 3, 1), 'secret');
}

export async function lockedAgainstChangesPdf(): Promise<Uint8Array> {
  return encryptPDF(await photoPdf('Read only', 6, 1), '', { ownerPassword: 'secret', allowModifying: false });
}

export async function hugePagePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([14000, 14000]);
  page.drawImage(await doc.embedJpg(photo(8)), { x: 0, y: 0, width: 14000, height: 14000 });
  await doc.attach(randomBytes(12 * 2 ** 20), 'padding.bin');
  page.drawRectangle({ x: 0, y: 7000, width: 14000, height: 7000, color: rgb(1, 0, 0) });
  return doc.save();
}

export async function damagedPdf(): Promise<Uint8Array> {
  return (await photoPdf('Damaged file', 4, 1)).slice(0, 400);
}

const ONE_PAGE = ['<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 9 9]>>'];

export function writtenPdf(...rest: string[]): Uint8Array {
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', ...rest];
  let text = '%PDF-1.4\n';
  const starts = objects.map((object, index) => {
    const start = text.length;
    text += `${index + 1} 0 obj${object}endobj\n`;
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${text}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${text.length}\n%%EOF`);
}

export const smallPdf = (): Uint8Array => writtenPdf(...ONE_PAGE);

export const endlessPdf = (): Uint8Array => writtenPdf('<</Type/Pages/Kids[2 0 R]/Count 1>>');

export async function turnedPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 300]);
  page.drawRectangle({ x: 0, y: 0, width: 200, height: 300, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 0, y: 200, width: 200, height: 100, color: rgb(1, 0, 0) });
  page.setRotation(degrees(90));
  return doc.save();
}

export async function croppedPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);
  page.drawRectangle({ x: 0, y: 0, width: 400, height: 400, color: rgb(1, 0, 0) });
  page.drawRectangle({ x: 100, y: 100, width: 200, height: 100, color: rgb(0, 0, 1) });
  page.setCropBox(100, 100, 200, 100);
  return doc.save();
}
