import { PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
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
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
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

function cleanParts({ context }: PDFDocument): { notes: number; pictures: number } {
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
    const { cleaned, removedChunks } = stripJpegMetadata(object.contents);
    if (removedChunks.length === 0) continue;
    context.assign(ref, PDFRawStream.of(dict, cleaned));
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
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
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
