// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFPageLeaf, PDFPageTree, PDFRef, PDFString, StandardFonts, type PDFObject } from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';
import { installNodeCodecs } from '../../scripts/bench/node-codecs';
import { LockedPdfError, openPdf } from '../../src/engines/open-pdf';
import * as assembly from '../../src/engines/pdf-assembly';
import * as crypto from '../../src/engines/pdf-inspect-crypto';
import { inspectPdfMetadata, removePdfMetadata } from '../../src/engines/pdf-metadata';
import * as studio from '../../src/engines/pdf-editor-studio';
import { readPdf } from '../features/files';
import { drawPdf } from '../features/pixels';
import { makePdf } from '../features/samples';

installNodeCodecs();

beforeAll(async () => {
  // @ts-expect-error no types for the worker module
  (globalThis as Record<string, unknown>).pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.mjs');
});

const folder = path.resolve(import.meta.dirname, '../fixtures/locked');
const locked = fs.readdirSync(folder).map((name): [string, Uint8Array] => [name, new Uint8Array(fs.readFileSync(path.join(folder, name)))]);
const opensAlone = locked.filter(([name]) => !name.startsWith('pw-'));
const sides = { top: 9, right: 9, bottom: 9, left: 9 };
const key = (text: string) => PDFName.of(text);
const drawPage: crypto.PageRasterizer = async (page, scale) => {
  const [{ createCanvas }, viewport, size] = [await import('@napi-rs/canvas'), page.getViewport({ scale }), page.getViewport({ scale: 1 })];
  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
  await page.render({ canvasContext: canvas.getContext('2d') as unknown as CanvasRenderingContext2D, viewport }).promise;
  return { bytes: new Uint8Array(canvas.toBuffer('image/png')), format: 'png', widthPt: size.width, heightPt: size.height };
};

const JOBS: Record<string, (bytes: Uint8Array) => Promise<unknown>> = {
  'reading pages and sizes': assembly.inspectPdfMetadata,
  merge: async (bytes) => assembly.mergePdfs([{ bytes: await makePdf([{ text: 'Open' }]) }, { bytes }]),
  split: (bytes) => assembly.splitPdf(bytes, { mode: 'single' }),
  organize: (bytes) => assembly.organizePdfPages(bytes, [{ sourceIndex: 0, rotateDelta: 90 }]),
  delete: (bytes) => assembly.deletePdfPages(bytes, [0]),
  extract: (bytes) => assembly.extractPdfPages(bytes, [0]),
  reverse: assembly.reversePdfPages,
  crop: (bytes) => assembly.cropPdfPages(bytes, sides),
  margins: (bytes) => assembly.addPdfMargins(bytes, sides),
  resize: (bytes) => assembly.resizePdfPages(bytes, { preset: 'A4' }),
  'pages per sheet': (bytes) => assembly.createNUpPdf(bytes, { nUp: 2 }),
  'flatten form': assembly.flattenPdfForms,
  'opening in the editor, signing, redaction and stamps': studio.countPagesToEdit,
  'edit and sign': (bytes) => studio.bakePdfAnnotations(bytes, []),
  redact: (bytes) => studio.exportSecureRedactedPdf(bytes, []),
  watermark: (bytes) => studio.applyWatermarkToPdf(bytes, { text: 'Mark' }),
  'page numbers': (bytes) => studio.applyPageNumbersToPdf(bytes),
  'header and footer': (bytes) => studio.applyHeaderFooterToPdf(bytes, { headerCenter: 'Mark' }),
  date: (bytes) => studio.applyDateStampToPdf(bytes),
  compress: (bytes) => crypto.compressPdf(bytes, 'lossless'),
  protect: (bytes) => crypto.protectPdf(bytes, 'new'),
  'reading details': inspectPdfMetadata,
  'remove details': removePdfMetadata
};

describe.each(Object.entries(JOBS))('%s', (_, job) => {
  it.each(locked)('refuses %s', async (_name, bytes) => {
    const problem = await job(bytes).then(() => null, (error: unknown) => error);
    expect(problem).toBeInstanceOf(LockedPdfError);
    expect((problem as Error).message).toBe(new LockedPdfError().message);
  });
  it('accepts a file that is not locked', async () => {
    await expect(job(await makePdf([{ text: 'One' }, { text: 'Two' }]))).resolves.toBeDefined();
  });
});

it('accepts an open file that holds a locked one', async () => {
  const inner = await encryptPDF(await makePdf([{ text: 'Inside' }]), '', { ownerPassword: 'owner' });
  const doc = await PDFDocument.create();
  doc.addPage();
  doc.context.register(doc.context.stream(inner));
  doc.context.register(doc.context.stream('trailer << /Encrypt << >> >>'));
  expect((await openPdf(await doc.save({ useObjectStreams: false }))).getPageCount()).toBe(1);
});

it.each(opensAlone)('Unlock and Change password open %s with an empty password', async (_, bytes) => {
  const unlocked = await crypto.unlockPdf(bytes, '', { scale: 1, rasterizer: drawPage });
  expect(unlocked).toMatchObject({ wasEncrypted: true });
  const [before, after] = (await Promise.all([bytes, unlocked.bytes].map((file) => drawPdf({ bytes: file })))).map((pages) => pages.map((page) => page.toBuffer('image/png').length));
  expect(after).toHaveLength(before.length);
  expect(Math.min(...after)).toBeGreaterThan(5000);
  await expect(assembly.organizePdfPages(unlocked.bytes, [{ sourceIndex: 0 }])).resolves.toBeDefined();
  const changed = await crypto.changePdfPassword(bytes, { oldPassword: '', newPassword: 'new', rasterizer: drawPage });
  await expect(drawPdf(changed, 1, 'new')).resolves.toHaveLength(before.length);
});

const textsOf = async (bytes: Uint8Array) => (await readPdf({ name: '', bytes })).pages.map(({ text }) => text.trim().split(/\s+/));

async function twiceListed(kind: 'page' | 'branch') {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([300, 300]);
  page.drawText('Same', { font, x: 100, y: 200 });
  const root = doc.catalog.Pages();
  let twin: PDFObject = page.ref;
  if (kind === 'branch') {
    const branch = PDFPageTree.withContext(doc.context, doc.catalog.get(key('Pages')) as PDFRef);
    branch.set(key('Kids'), doc.context.obj([page.ref]));
    branch.set(key('Count'), doc.context.obj(1));
    twin = doc.context.register(branch);
    page.node.set(key('Parent'), twin);
  }
  root.set(key('Kids'), doc.context.obj([twin, twin]));
  root.set(key('Count'), doc.context.obj(2));
  return doc.save({ useObjectStreams: false });
}

describe.each(['page', 'branch'] as const)('a %s that the file lists twice', (kind) => {
  it('becomes two pages that share only their content', async () => {
    const doc = await openPdf(await twiceListed(kind));
    const [first, second] = doc.getPages().map(({ node }) => node);
    expect(first).not.toBe(second);
    expect(first).toBeInstanceOf(PDFPageLeaf);
    for (const part of ['Contents', 'Resources']) expect(first.lookup(key(part))).not.toBe(second.lookup(key(part)));
    expect(first.lookup(key('Contents'), PDFArray).get(0)).toBe(second.lookup(key('Contents'), PDFArray).get(0));
    expect(first.Parent()!.Kids().asArray()).toContain(doc.getPage(0).ref);
    expect(second.Parent()!.Kids().asArray()).toContain(doc.getPage(1).ref);
  });

  it('gets one number on each page and turns one page only', async () => {
    const source = await twiceListed(kind);
    expect(await textsOf(await studio.applyPageNumbersToPdf(source, { format: 'n-only' }))).toEqual([['Same', '1'], ['Same', '2']]);
    const turned = await PDFDocument.load(await assembly.organizePdfPages(source, [{ sourceIndex: 0 }, { sourceIndex: 1, rotateDelta: 90 }]));
    expect(turned.getPages().map((page) => page.getRotation().angle)).toEqual([0, 90]);
  });
});

it('leaves a file without repeated pages exactly as it was', async () => {
  const source = await makePdf([{ text: 'One' }, { text: 'Two' }]);
  const save = async (doc: PDFDocument) => Buffer.from(await doc.save());
  const plain = await save(await PDFDocument.load(source, { updateMetadata: false }));
  expect((await save(await openPdf(source, { updateMetadata: false }))).equals(plain)).toBe(true);
});

it.each(['one list for all pages', 'one page listed twice'])('flattening a form with %s keeps its look and leaves no trace of the fields', async (kind) => {
  const doc = await PDFDocument.create();
  const pages = [doc.addPage([300, 300]), doc.addPage([300, 300])];
  const form = doc.getForm();
  pages.forEach((page, n) => {
    const field = form.createTextField(`field ${n}`);
    field.setText(`Answer ${n}`);
    field.addToPage(page, { x: 20, y: 100 + n * 60, width: 120, height: 30 });
  });
  const notes = pages.map(({ node }) => node.Annots()!.get(0));
  if (kind === 'one page listed twice') {
    form.removeField(form.getTextField('field 1'));
    doc.catalog.Pages().set(key('Kids'), doc.context.obj([pages[0].ref, pages[0].ref]));
  } else {
    const shared = doc.context.register(doc.context.obj(notes));
    for (const { node } of pages) node.set(key('Annots'), shared);
  }
  const source = await doc.save({ useObjectStreams: false });
  const { bytes } = await assembly.flattenPdfForms(source);
  const saved = await PDFDocument.load(bytes);
  for (const { node } of saved.getPages()) expect(node.Annots()?.asArray() ?? []).toEqual([]);
  expect(saved.context.enumerateIndirectObjects().some(([, object]) => object instanceof PDFDict && object.get(key('T')) instanceof PDFString)).toBe(false);
  const [before, after] = await Promise.all([source, bytes].map(async (file) => (await drawPdf({ bytes: file })).map((page) => page.toBuffer('image/png').toString('base64'))));
  expect(after).toEqual(before);
});

it('Flatten pages in Compress names the lock of a PDF that needs a password', async () => {
  const [, bytes] = locked.find(([name]) => name.startsWith('pw-'))!;
  await expect(crypto.compressPdf(bytes, 'flatten', { rasterizer: drawPage })).rejects.toThrow(new LockedPdfError().message);
});
