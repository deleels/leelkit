import { PDFDict, PDFDocument, PDFName, PDFRef, type LoadOptions } from 'pdf-lib';

const LOCKED = 'This PDF is locked against changes. Open it in the Unlock PDF tool first, then use the unlocked copy here.';
const MARK = [...'/Encrypt'].map((letter) => letter.charCodeAt(0));

function* lockMarks(bytes: Uint8Array): Generator<{ inside: boolean; ref?: PDFRef }> {
  for (let at = bytes.indexOf(MARK[0]); at >= 0; at = bytes.indexOf(MARK[0], at + 1)) {
    if (!MARK.every((letter, n) => bytes[at + n] === letter)) continue;
    const value = String.fromCharCode(...bytes.subarray(at + MARK.length, at + MARK.length + 60)).replaceAll('\0', ' ');
    const [, number, generation] = /^\s*(\d+)\s+(\d+)\s+R/.exec(value) ?? [];
    if (number) yield { inside: false, ref: PDFRef.of(Number(number), Number(generation)) };
    else if (/^\s*<</.test(value)) yield { inside: true };
  }
}

function isLocked(doc: PDFDocument, bytes: Uint8Array): boolean {
  if (doc.isEncrypted) return true;
  for (const { inside, ref } of lockMarks(bytes)) {
    const lock = ref && doc.context.lookup(ref);
    if (inside || (lock instanceof PDFDict && lock.has(PDFName.of('O')) && lock.has(PDFName.of('U')))) return true;
  }
  return false;
}

export async function openPdf(bytes: Uint8Array, options: LoadOptions = {}): Promise<PDFDocument> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ...options, ignoreEncryption: true });
    doc.getPageCount();
  } catch (problem) {
    if (!lockMarks(bytes).next().done) throw new Error(LOCKED);
    throw problem;
  }
  if (isLocked(doc, bytes)) throw new Error(LOCKED);
  return doc;
}
