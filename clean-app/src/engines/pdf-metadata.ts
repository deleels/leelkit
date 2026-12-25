import { PDFArray, PDFDict, type PDFDocument, PDFName, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
import { openPdf } from './open-pdf';
import { contentOf } from './page-copy';
import { stripJpegMetadata } from './photo-details';

export interface PdfMetadataSnapshot {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate: string;
  modificationDate: string;
  hasXmpMetadata: boolean;
  xmpBytes: number;
  infoEntryCount: number;
}

export async function inspectPdfMetadata(pdfBytes: Uint8Array): Promise<PdfMetadataSnapshot> {
  const doc = await openPdf(pdfBytes, { updateMetadata: false });
  const xmpObj = doc.catalog.lookup(PDFName.of('Metadata'));
  const hasXmpMetadata = doc.catalog.has(PDFName.of('Metadata'));
  const xmpBytes = xmpObj instanceof PDFStream ? xmpObj.sizeInBytes() : 0;

  let infoEntryCount = 0;
  const infoRef = doc.context.trailerInfo.Info;
  const infoObj = infoRef ? doc.context.lookup(infoRef) : undefined;
  if (infoObj instanceof PDFDict) {
    infoEntryCount = infoObj.keys().length;
  }

  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    creationDate: doc.getCreationDate()?.toISOString() ?? '',
    modificationDate: doc.getModificationDate()?.toISOString() ?? '',
    hasXmpMetadata,
    xmpBytes,
    infoEntryCount
  };
}

const [FILTER, SETTINGS] = [PDFName.of('Filter'), PDFName.of('DecodeParms')];

const fromFirstMark = (bytes: Uint8Array) => bytes.subarray(Math.max(0, bytes.findIndex((code) => ![0, 9, 10, 12, 13, 32].includes(code))));

function isDamagedText(bytes: Uint8Array, kind: unknown): boolean {
  const isHex = kind === PDFName.of('ASCIIHexDecode');
  if (!isHex && kind !== PDFName.of('ASCII85Decode')) return false;
  const end = bytes.indexOf((isHex ? '>' : '~').charCodeAt(0));
  const allowed = isHex ? /[\0\s\da-f]/i : /[\0\s!-uz]/;
  const isAllowed = Array.from({ length: 256 }, (_, code) => allowed.test(String.fromCharCode(code)));
  return !bytes.subarray(0, end < 0 ? undefined : end).every((code) => isAllowed[code]);
}

function photoIn(stream: PDFRawStream): PDFRawStream {
  const { dict } = stream;
  const filters = dict.lookup(FILTER);
  const last = filters instanceof PDFArray ? filters.size() - 1 : 0;
  if (!(filters instanceof PDFArray) || last < 1 || filters.lookup(last) !== PDFName.of('DCTDecode')) return stream;
  const settings = dict.lookup(SETTINGS);
  const outer = dict.clone();
  const outerFilters = filters.clone();
  outerFilters.remove(last);
  outer.set(FILTER, outerFilters);
  if (settings instanceof PDFArray && settings.size() > last) {
    const outerSettings = settings.clone();
    while (outerSettings.size() > last) outerSettings.remove(outerSettings.size() - 1);
    outer.set(SETTINGS, outerSettings);
  }
  const photo = dict.clone();
  photo.set(FILTER, PDFName.of('DCTDecode'));
  photo.delete(SETTINGS);
  const own = settings instanceof PDFArray && settings.size() > last ? settings.lookup(last) : undefined;
  if (own instanceof PDFDict) photo.set(SETTINGS, own);
  if (isDamagedText(stream.contents, filters.lookup(0))) return stream;
  try {
    const content = contentOf(PDFRawStream.of(outer, stream.contents));
    return content ? PDFRawStream.of(photo, content) : stream;
  } catch {
    return stream;
  }
}

export function cleanParts({ context }: PDFDocument): { notes: number; pictures: number } {
  const metadata = PDFName.of('Metadata');
  const removed = { notes: 0, pictures: 0 };
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFStream ? object.dict : object;
    if (!(dict instanceof PDFDict)) continue;
    if (dict.has(metadata)) {
      const note = dict.get(metadata);
      dict.delete(metadata);
      if (note instanceof PDFRef) context.delete(note);
      removed.notes++;
    }
    if (!(object instanceof PDFRawStream) || dict.lookup(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;
    const photo = photoIn(object);
    const { cleaned, removedChunks } = stripJpegMetadata(fromFirstMark(photo.contents));
    if (removedChunks.length === 0) continue;
    context.assign(ref, PDFRawStream.of(photo.dict, cleaned));
    removed.pictures++;
  }
  return removed;
}

export async function removePdfMetadata(pdfBytes: Uint8Array): Promise<{
  bytes: Uint8Array;
  before: PdfMetadataSnapshot;
  after: PdfMetadataSnapshot;
  removedFields: string[];
}> {
  const before = await inspectPdfMetadata(pdfBytes);
  const doc = await openPdf(pdfBytes, { updateMetadata: false });
  const removedFields: string[] = [];

  const isMarked = doc.catalog.has(PDFName.of('Metadata'));
  const { notes, pictures } = cleanParts(doc);
  if (isMarked) removedFields.push('XMP /Metadata');
  if (notes > Number(isMarked)) removedFields.push('Details of pages and pictures');
  if (pictures > 0) removedFields.push('Details inside photos');

  const infoRef = doc.context.trailerInfo.Info;
  const infoObj = infoRef ? doc.context.lookup(infoRef) : undefined;
  if (infoObj instanceof PDFDict) {
    for (const k of infoObj.keys()) {
      removedFields.push(k.decodeText().replace(/^\//, ''));
      infoObj.delete(k);
    }
  }
  if (infoRef instanceof PDFRef) {
    doc.context.delete(infoRef);
  }
  doc.context.trailerInfo.Info = undefined;

  const bytes = await doc.save({ useObjectStreams: false });
  const after = await inspectPdfMetadata(bytes);
  return { bytes, before, after, removedFields };
}
