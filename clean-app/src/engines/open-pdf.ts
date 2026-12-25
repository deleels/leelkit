import { PDFDocument, type LoadOptions } from 'pdf-lib';

export async function openPdf(bytes: Uint8Array, options: LoadOptions = {}): Promise<PDFDocument> {
  const doc = await PDFDocument.load(bytes, { ...options, ignoreEncryption: true });
  if (doc.isEncrypted) throw new Error('This PDF is locked against changes. Open it in the Unlock PDF tool first, then use the unlocked copy here.');
  return doc;
}
