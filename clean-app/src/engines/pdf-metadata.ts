import { decodePDFRawStream, PDFArray, PDFDict, type PDFDocument, PDFName, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
import { openPdf } from './open-pdf';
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
  const photo = dict.clone();
  photo.set(FILTER, PDFName.of('DCTDecode'));
  photo.delete(SETTINGS);
  const own = settings instanceof PDFArray && settings.size() > last ? settings.lookup(last) : undefined;
  if (own instanceof PDFDict) photo.set(SETTINGS, own);
  try {
    return PDFRawStream.of(photo, decodePDFRawStream(PDFRawStream.of(outer, stream.contents)).decode());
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
    const { cleaned, removedChunks } = stripJpegMetadata(photo.contents);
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
