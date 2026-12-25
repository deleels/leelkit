import fs from 'node:fs';
import { crc32 } from 'node:zlib';
import { expect, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface SavedFile { name: string; bytes: Uint8Array }

export async function saveWith(page: Page, name: string | RegExp): Promise<SavedFile> {
  const button = page.getByRole('main').getByRole('button', { name, exact: true }).last();
  await expect(button).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: download.suggestedFilename(), bytes: new Uint8Array(fs.readFileSync(await download.path())) };
}

export async function readPdf(file: SavedFile, password?: string) {
  const doc = await getDocument({ data: file.bytes.slice(), password, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { width, height } = page.getViewport({ scale: 1, rotation: 0 });
    const content = await page.getTextContent();
    const text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
    pages.push({ width: Math.round(width), height: Math.round(height), rotate: page.rotate, text });
  }
  const { info } = (await doc.getMetadata()) as unknown as { info: Record<string, unknown> };
  await doc.destroy();
  return { pages, info };
}

export async function everythingIn(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  const parts = doc.context.enumerateIndirectObjects().map(([, object]) =>
    object.toString() + (object instanceof PDFRawStream && !object.dict.get(PDFName.of('Width')) ? Buffer.from(decodePDFRawStream(object).decode()).toString('latin1') : ''));
  const text = parts.join('\n');
  return text + [...text.matchAll(/<([0-9a-f]+)>/gi)].map(([, hex]) => Buffer.from(hex, 'hex').toString('latin1')).join('\n');
}

export const needsPassword = (file: SavedFile) =>
  getDocument({ data: file.bytes.slice(), verbosity: 0 }).promise.then(() => false, (error: Error) => error.name === 'PasswordException');

export async function allowedIn(file: SavedFile, password?: string): Promise<number[] | null> {
  const doc = await getDocument({ data: file.bytes.slice(), password, verbosity: 0 }).promise;
  const allowed = await doc.getPermissions();
  await doc.destroy();
  return allowed && [...allowed].sort();
}

export const formFieldCount = async (file: SavedFile) => (await PDFDocument.load(file.bytes)).getForm().getFields().length;

export function readZip(file: SavedFile): SavedFile[] {
  return Object.entries(unzipSync(file.bytes)).map(([name, bytes]) => ({ name, bytes }));
}

export function hideTextInPng(png: Uint8Array, text: string): Buffer {
  const body = Buffer.from(`tEXtComment\0${text}`, 'latin1');
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(body.length - 4);
  sum.writeUInt32BE(crc32(body));
  const afterHeader = 33;
  return Buffer.concat([png.subarray(0, afterHeader), length, body, sum, png.subarray(afterHeader)]);
}

export function imageKind({ bytes }: SavedFile): string {
  const head = Buffer.from(bytes.subarray(0, 12)).toString('latin1');
  if (head.startsWith('\x89PNG')) return 'png';
  if (head.startsWith('\xff\xd8\xff')) return 'jpg';
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'webp';
  return 'unknown';
}

export async function readImage(page: Page, file: SavedFile) {
  const size = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes]));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const colours = new Set<number>();
    for (let i = 0; i < pixels.length; i += 4) colours.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
    return { width: image.width, height: image.height, colours: colours.size };
  }, Buffer.from(file.bytes).toString('base64'));
  return { kind: imageKind(file), ...size };
}
