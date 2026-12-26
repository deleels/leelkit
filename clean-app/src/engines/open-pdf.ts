import { ParseSpeeds, PDFDict, PDFDocument, PDFName, PDFPageLeaf, PDFPageTree, PDFRef, type LoadOptions, type PDFObject, type SaveOptions } from 'pdf-lib';
import { separatePage } from './page-view';

const PARTS_BETWEEN_PAUSES = ParseSpeeds.Fast;

export const savePdf = (doc: PDFDocument, options: SaveOptions = {}) => doc.save({ objectsPerTick: PARTS_BETWEEN_PAUSES, ...options });

export class LockedPdfError extends Error {
  constructor(fileName?: string) {
    super(`${fileName ? `"${fileName}"` : 'This PDF'} is locked against changes. Open it in the Unlock PDF tool first, then use the unlocked copy here. If it opens without a password, leave the password box there empty.`);
    this.name = 'LockedPdfError';
  }
}

export function refusePassword(problem: unknown): never {
  if (problem instanceof Error && ['PasswordException', 'PdfPasswordError'].includes(problem.name)) throw new LockedPdfError();
  throw problem;
}

const MARK = [...'/Encrypt'].map((letter) => letter.charCodeAt(0));

const textAt = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));

function* lockMarks(bytes: Uint8Array): Generator<{ inside: boolean; ref?: PDFRef }> {
  for (let at = bytes.indexOf(MARK[0]); at >= 0; at = bytes.indexOf(MARK[0], at + 1)) {
    if (!MARK.every((letter, n) => bytes[at + n] === letter)) continue;
    const value = textAt(bytes, at + MARK.length, 60).replaceAll('\0', ' ');
    const [, number, generation] = /^\s*(\d+)\s+(\d+)\s+R/.exec(value) ?? [];
    if (number) yield { inside: false, ref: PDFRef.of(Number(number), Number(generation)) };
    else if (/^\s*<</.test(value) && textAt(bytes, at, 4096).includes('/Filter')) yield { inside: true };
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

function separateListings(tree: PDFPageTree, treeRef: PDFObject, seen: Set<PDFObject>): void {
  const { context } = tree;
  let kids = tree.Kids();
  if (seen.has(kids)) {
    kids = kids.clone();
    tree.set(PDFName.of('Kids'), kids);
  }
  seen.add(kids);
  kids.asArray().slice().forEach((entry, place) => {
    const listed = context.lookup(entry);
    if (!(listed instanceof PDFPageTree || listed instanceof PDFPageLeaf)) return;
    let node: PDFPageTree | PDFPageLeaf = listed;
    let ref = entry;
    if (seen.has(node)) {
      node = node instanceof PDFPageTree ? PDFPageTree.fromMapWithContext(new Map(node.entries()), context) : node.clone(context);
      node.set(PDFName.of('Parent'), treeRef);
      if (node instanceof PDFPageLeaf) separatePage({ node });
      ref = context.register(node);
      kids.set(place, ref);
    }
    seen.add(node);
    if (node instanceof PDFPageTree) separateListings(node, ref, seen);
  });
}

function giveEachListingItsOwnPage(doc: PDFDocument): void {
  const nodes: PDFObject[] = [];
  const root = doc.catalog.Pages();
  root.traverse((node) => { if (node instanceof PDFDict) nodes.push(node); });
  if (new Set(nodes).size < nodes.length) separateListings(root, doc.catalog.get(PDFName.of('Pages'))!, new Set());
}

export async function openPdf(bytes: Uint8Array, options: LoadOptions = {}): Promise<PDFDocument> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { parseSpeed: PARTS_BETWEEN_PAUSES, ...options, ignoreEncryption: true });
    giveEachListingItsOwnPage(doc);
    doc.getPageCount();
  } catch (problem) {
    if (!lockMarks(bytes).next().done) throw new LockedPdfError();
    throw problem;
  }
  if (isLocked(doc, bytes)) throw new LockedPdfError();
  return doc;
}
