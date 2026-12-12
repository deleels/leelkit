import { PDFArray, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
import { optimizeContent } from './content';
import { N, concatBytes, decodeGeneric, hasPredictor, lookup, nameOf } from './pdf-objects';

// Applies the exact content stream optimizer to every page and form XObject.
// Optimized streams are stored uncompressed here; the stream recompression step deflates them.

function rawStream(dictSource: PDFStream, data: Uint8Array, doc: PDFDocument): PDFRawStream {
  const dict = dictSource.dict.clone(doc.context);
  dict.delete(N('Filter'));
  dict.delete(N('DecodeParms'));
  dict.delete(PDFName.Length);
  return PDFRawStream.of(dict, data);
}

export function optimizeContentStreams(doc: PDFDocument): { streams: number; saved: number } {
  const ctx = doc.context;
  let streams = 0;
  let saved = 0;

  // Pages: join a Contents array into one stream so state tracking spans all parts.
  const pageStreams = new Set<PDFRef>();
  for (const page of doc.getPages()) {
    const contents = page.node.get(N('Contents'));
    const resolved = lookup(doc, contents);
    const refs: PDFRef[] = [];
    if (resolved instanceof PDFArray) {
      for (const x of resolved.asArray()) if (x instanceof PDFRef) refs.push(x);
      if (refs.length !== resolved.size()) continue;
    } else if (contents instanceof PDFRef) refs.push(contents);
    else continue;
    const parts: Uint8Array[] = [];
    let ok = true;
    let before = 0;
    for (const ref of refs) {
      const s = ctx.lookup(ref);
      if (!(s instanceof PDFRawStream) || hasPredictor(s.dict, doc)) { ok = false; break; }
      const d = decodeGeneric(s, doc);
      if (!d) { ok = false; break; }
      before += s.contents.length;
      parts.push(d, new Uint8Array([0x0a]));
    }
    if (!ok) continue;
    // A content stream shared by several pages is optimized once.
    if (refs.length === 1 && pageStreams.has(refs[0])) continue;
    const joined = concatBytes(parts);
    const optimized = optimizeContent(joined, { pageDefaults: true });
    if (!optimized) continue;
    const first = ctx.lookup(refs[0]) as PDFRawStream;
    if (refs.length === 1) {
      ctx.assign(refs[0], rawStream(first, optimized, doc));
      pageStreams.add(refs[0]);
    } else {
      const ref = ctx.register(rawStream(first, optimized, doc));
      page.node.set(N('Contents'), ref);
      pageStreams.add(ref);
    }
    streams++;
    saved += Math.max(0, before - optimized.length);
  }

  // Form XObjects (including annotation appearances).
  for (const [ref, obj] of [...ctx.enumerateIndirectObjects()]) {
    if (!(obj instanceof PDFRawStream) || pageStreams.has(ref)) continue;
    if (nameOf(obj.dict.get(N('Subtype'))) !== 'Form') continue;
    if (hasPredictor(obj.dict, doc)) continue;
    const d = decodeGeneric(obj, doc);
    if (!d) continue;
    const optimized = optimizeContent(d);
    if (!optimized || optimized.length >= d.length) continue;
    ctx.assign(ref, rawStream(obj, optimized, doc));
    streams++;
  }
  return { streams, saved };
}
