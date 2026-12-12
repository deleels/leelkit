import { PDFName, type PDFDocument } from 'pdf-lib';

export interface CleanupOptions {
  /** Page thumbnails (/Thumb). Viewers draw their own. On by default. */
  thumbnails?: boolean;
  /** Application private data (/PieceInfo), as Illustrator and InDesign write it. On by default. */
  pieceInfo?: boolean;
  /** The XMP metadata stream on the catalog. Off by default. */
  metadata?: boolean;
}

export const DEFAULT_CLEANUP: Required<CleanupOptions> = { thumbnails: true, pieceInfo: true, metadata: false };

/** Removes the entries the options name. Unreachable objects are pruned later by the engine. */
export function applyCleanup(doc: PDFDocument, options: CleanupOptions = {}): void {
  const o = { ...DEFAULT_CLEANUP, ...options };
  if (o.metadata) doc.catalog.delete(PDFName.of('Metadata'));
  if (o.pieceInfo) doc.catalog.delete(PDFName.of('PieceInfo'));
  for (const page of doc.getPages()) {
    if (o.thumbnails) page.node.delete(PDFName.of('Thumb'));
    if (o.pieceInfo) page.node.delete(PDFName.of('PieceInfo'));
  }
}
