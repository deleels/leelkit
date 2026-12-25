import { PDFName, type PDFDocument } from 'pdf-lib';

export interface CleanupOptions {
  thumbnails?: boolean;
  pieceInfo?: boolean;
  metadata?: boolean;
}

export const DEFAULT_CLEANUP: Required<CleanupOptions> = { thumbnails: true, pieceInfo: true, metadata: false };

export function applyCleanup(doc: PDFDocument, options: CleanupOptions = {}): void {
  const o = { ...DEFAULT_CLEANUP, ...options };
  if (o.metadata) doc.catalog.delete(PDFName.of('Metadata'));
  if (o.pieceInfo) doc.catalog.delete(PDFName.of('PieceInfo'));
  for (const page of doc.getPages()) {
    if (o.thumbnails) page.node.delete(PDFName.of('Thumb'));
    if (o.pieceInfo) page.node.delete(PDFName.of('PieceInfo'));
  }
}
