import { PDFArray, PDFDict, PDFDocument, PDFName, PDFObject, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
import { N, decodeGeneric, num } from './pdf-objects';

// Measures, for every image, the largest size in pixels it is drawn at on any page,
// so images can be downsampled to a target DPI without losing visible detail.

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5]
  ];
}

const DELIMS = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25]);
const isSpace = (c: number) => c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09 || c === 0x0c || c === 0x00;

/**
 * Minimal content-stream scanner. Yields operators with their numeric and name operands,
 * skipping strings, dictionaries and inline image data.
 */
function* scanContent(data: Uint8Array): Generator<{ op: string; nums: number[]; name?: string }> {
  let i = 0;
  let nums: number[] = [];
  let name: string | undefined;
  const n = data.length;
  while (i < n) {
    const c = data[i];
    if (isSpace(c)) { i++; continue; }
    if (c === 0x25) { while (i < n && data[i] !== 0x0a && data[i] !== 0x0d) i++; continue; } // comment
    if (c === 0x28) { // literal string
      let depth = 1; i++;
      while (i < n && depth > 0) {
        if (data[i] === 0x5c) i += 2;
        else { if (data[i] === 0x28) depth++; else if (data[i] === 0x29) depth--; i++; }
      }
      nums = []; continue;
    }
    if (c === 0x3c) { // hex string or dictionary
      if (data[i + 1] === 0x3c) { i += 2; continue; }
      while (i < n && data[i] !== 0x3e) i++;
      i++; nums = []; continue;
    }
    if (c === 0x3e || c === 0x5b || c === 0x5d || c === 0x7b || c === 0x7d) { i++; continue; }
    if (c === 0x2f) { // name
      let j = i + 1;
      while (j < n && !isSpace(data[j]) && !DELIMS.has(data[j])) j++;
      name = String.fromCharCode(...data.subarray(i + 1, j)).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      i = j; continue;
    }
    let j = i;
    while (j < n && !isSpace(data[j]) && !DELIMS.has(data[j])) j++;
    if (j === i) { i++; continue; }
    const tok = String.fromCharCode(...data.subarray(i, Math.min(j, i + 32)));
    i = j;
    const value = Number(tok);
    if (tok !== '' && !Number.isNaN(value) && /^[+-]?(\d|\.)/.test(tok)) { nums.push(value); continue; }
    if (tok === 'true' || tok === 'false' || tok === 'null') continue;
    if (tok === 'ID') { // inline image data runs until whitespace + EI + whitespace
      i++;
      while (i < n - 2 && !(isSpace(data[i]) && data[i + 1] === 0x45 && data[i + 2] === 0x49 && (i + 3 >= n || isSpace(data[i + 3])))) i++;
      i += 3; nums = []; name = undefined; continue;
    }
    yield { op: tok, nums, name };
    nums = []; name = undefined;
  }
}

function streamBytes(obj: PDFObject | undefined, doc?: PDFDocument): Uint8Array | null {
  if (!(obj instanceof PDFRawStream) || !doc) return null;
  return decodeGeneric(obj, doc);
}

function pageContentBytes(doc: PDFDocument, contents: PDFObject | undefined): Uint8Array | null {
  const resolved = doc.context.lookup(contents);
  const parts: Uint8Array[] = [];
  const list = resolved instanceof PDFArray ? resolved.asArray().map((x) => doc.context.lookup(x)) : [resolved];
  for (const part of list) {
    const bytes = streamBytes(part, doc);
    if (!bytes) return null;
    parts.push(bytes, new Uint8Array([0x0a]));
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/**
 * Walks a content stream and records, for every image it draws, the largest size
 * in pixels it is shown at for the given DPI. Recurses into form XObjects.
 */
function measureImageUse(
  doc: PDFDocument,
  data: Uint8Array,
  resources: PDFDict | undefined,
  base: Matrix,
  dpi: number,
  caps: Map<string, { w: number; h: number }>,
  depth: number
): void {
  const xobjects = resources ? doc.context.lookup(resources.get(N('XObject'))) : undefined;
  if (!(xobjects instanceof PDFDict)) return;
  let ctm = base;
  const stack: Matrix[] = [];
  for (const { op, nums, name } of scanContent(data)) {
    if (op === 'q') stack.push(ctm);
    else if (op === 'Q') ctm = stack.pop() ?? base;
    else if (op === 'cm' && nums.length >= 6) ctm = multiply(nums.slice(-6) as Matrix, ctm);
    else if (op === 'Do' && name) {
      const ref = xobjects.get(PDFName.of(name));
      const target = doc.context.lookup(ref);
      if (!(target instanceof PDFStream)) continue;
      const subtype = target.dict.get(N('Subtype'));
      const kind = subtype instanceof PDFName ? subtype.decodeText() : '';
      if (kind === 'Image' && ref instanceof PDFRef) {
        const w = Math.ceil((Math.hypot(ctm[0], ctm[1]) / 72) * dpi);
        const h = Math.ceil((Math.hypot(ctm[2], ctm[3]) / 72) * dpi);
        const key = ref.toString();
        const prev = caps.get(key);
        caps.set(key, { w: Math.max(prev?.w ?? 0, w, 16), h: Math.max(prev?.h ?? 0, h, 16) });
      } else if (kind === 'Form' && depth < 6) {
        const formData = streamBytes(target, doc);
        if (!formData) continue;
        const m = doc.context.lookup(target.dict.get(N('Matrix')));
        const formMatrix = m instanceof PDFArray && m.size() === 6 ? (m.asArray().map((x) => num(x) ?? 0) as Matrix) : IDENTITY;
        const formRes = doc.context.lookup(target.dict.get(N('Resources')));
        measureImageUse(doc, formData, formRes instanceof PDFDict ? formRes : resources, multiply(formMatrix, ctm), dpi, caps, depth + 1);
      }
    }
  }
}

/** Maps each image ref to the largest pixel box it needs at the target DPI. */
export function imagePixelCaps(doc: PDFDocument, dpi: number): { caps: Map<string, { w: number; h: number }>; fallback: { w: number; h: number } } {
  const caps = new Map<string, { w: number; h: number }>();
  const pageCaps = new Map<string, { w: number; h: number }>();
  let fallback = { w: 0, h: 0 };
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const long = Math.ceil((Math.max(width, height) / 72) * dpi);
    const box = { w: long, h: long };
    if (box.w > fallback.w) fallback = box;
    const resources = page.node.Resources();
    let measured = false;
    try {
      // Without XObjects the page draws no images, so its content is not worth reading.
      const draws = doc.context.lookup(resources?.get(N('XObject'))) instanceof PDFDict;
      const data = draws ? pageContentBytes(doc, page.node.get(N('Contents'))) : null;
      if (!draws) measured = true;
      else if (data) {
        // User space includes /UserUnit when set; otherwise 1 unit = 1/72 inch.
        const unit = num(page.node.get(N('UserUnit'))) ?? 1;
        measureImageUse(doc, data, resources, [unit, 0, 0, unit, 0, 0], dpi, caps, 0);
        measured = true;
      }
    } catch {
      measured = false;
    }
    if (!measured) {
      // Could not read this page's drawing commands: fall back to the page size for its images.
      const xobjects = resources ? doc.context.lookup(resources.get(N('XObject'))) : undefined;
      if (!(xobjects instanceof PDFDict)) continue;
      for (const [, value] of xobjects.entries()) {
        if (value instanceof PDFRef) pageCaps.set(value.toString(), box);
      }
    }
  }
  for (const [key, box] of pageCaps) {
    const prev = caps.get(key);
    if (!prev || prev.w < box.w) caps.set(key, box);
  }
  return { caps, fallback };
}

