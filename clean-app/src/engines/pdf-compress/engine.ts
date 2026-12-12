import { PDFDocument } from 'pdf-lib';
import { deflate9, getCodecs } from './codecs';
import { optimizeContentStreams } from './content-pass';
import { subsetFonts } from './fonts';
import { dedupeObjects, recompressStreams, removeUnreachable } from './structure';
import { writePdf } from './writer';

export type EngineStage = 'structure' | 'images' | 'fonts' | 'content' | 'write';

export interface StructureOptions {
  /** Use Zopfli for streams up to this many decoded bytes. 0 turns it off. */
  zopfliLimit: number;
  zopfliIterations: number;
}

/** Structure-only pass shared by every level: content streams, dedupe, recompression, compact writer. */
export async function finishDocument(doc: PDFDocument, options: StructureOptions): Promise<Uint8Array> {
  dedupeObjects(doc);
  await subsetFonts(doc);
  optimizeContentStreams(doc);
  dedupeObjects(doc);
  removeUnreachable(doc);
  const codecs = options.zopfliLimit > 0 ? await getCodecs() : null;
  const strong = codecs ? (d: Uint8Array) => codecs.zopfli(d, options.zopfliIterations) : undefined;
  await recompressStreams(doc, { deflate: deflate9, strongDeflate: strong, strongLimit: options.zopfliLimit });
  const objectDeflate = async (d: Uint8Array) => {
    const a = deflate9(d);
    if (!strong || d.length > options.zopfliLimit) return a;
    const b = await strong(d);
    return b.length < a.length ? b : a;
  };
  return writePdf(doc, { deflate: objectDeflate });
}
