import { PDFArray, PDFDocument, PDFName, PDFRawStream, PDFRef } from 'pdf-lib';
import { CODEC_LOAD_ERROR } from './codecs';
import { N, decodeGeneric, filterNames, hasPredictor, lookup, markOptimal, nameOf } from './pdf-objects';
import type { ContentJob, DeflateItem, ImageTasks } from './tasks';

// Applies the exact content stream optimizer to every page and form XObject, in the workers.

const BATCH_BYTES = 128 * 1024;

interface Work {
  job: ContentJob;
  apply(data: Uint8Array): void;
  /** Compressed size now, when the result only replaces it if smaller. */
  now: number;
}

/** A stream's bytes for a worker, inflated here only when Flate is not its one filter. */
function contentItem(doc: PDFDocument, stream: PDFRawStream): DeflateItem | null {
  if (hasPredictor(stream.dict, doc)) return null;
  const filters = filterNames(stream.dict, doc);
  if (filters.length === 1 && filters[0] === 'FlateDecode') return { bytes: stream.contents, deflated: true };
  const bytes = decodeGeneric(stream, doc);
  return bytes && { bytes, deflated: false };
}

function flateStream(source: PDFRawStream, data: Uint8Array, doc: PDFDocument): PDFRawStream {
  const dict = source.dict.clone(doc.context);
  dict.set(N('Filter'), N('FlateDecode'));
  dict.delete(N('DecodeParms'));
  dict.delete(PDFName.Length);
  return markOptimal(PDFRawStream.of(dict, data));
}

export async function optimizeContentStreams(doc: PDFDocument, tasks: ImageTasks, onProgress?: (done: number, total: number) => void): Promise<number> {
  const ctx = doc.context;
  const work: Work[] = [];
  const pageStreams = new Set<PDFRef>();
  const replaceable = (s: PDFRawStream) => (filterNames(s.dict, doc).join() === 'FlateDecode' ? s.contents.length : Infinity);

  for (const page of doc.getPages()) {
    const contents = page.node.get(N('Contents'));
    const resolved = lookup(doc, contents);
    const refs: PDFRef[] = [];
    if (resolved instanceof PDFArray) {
      for (const x of resolved.asArray()) if (x instanceof PDFRef) refs.push(x);
      if (refs.length !== resolved.size()) continue;
    } else if (contents instanceof PDFRef) refs.push(contents);
    if (!refs.length) continue;
    // A content stream shared by several pages is optimized once.
    if (refs.length === 1 && pageStreams.has(refs[0])) continue;
    const streams = refs.map((r) => ctx.lookup(r)).filter((s): s is PDFRawStream => s instanceof PDFRawStream);
    const parts = streams.map((s) => contentItem(doc, s)).filter((p): p is DeflateItem => p !== null);
    if (parts.length !== refs.length) continue;
    // A Contents array becomes one stream, so state tracking spans all its parts.
    if (refs.length === 1) {
      pageStreams.add(refs[0]);
      work.push({ job: { parts, page: true }, now: replaceable(streams[0]), apply: (data) => ctx.assign(refs[0], flateStream(streams[0], data, doc)) });
    } else {
      work.push({ job: { parts, page: true }, now: Infinity, apply: (data) => page.node.set(N('Contents'), ctx.register(flateStream(streams[0], data, doc))) });
    }
  }

  // Form XObjects (including annotation appearances).
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || pageStreams.has(ref) || nameOf(obj.dict.get(N('Subtype'))) !== 'Form') continue;
    const item = contentItem(doc, obj);
    if (item) work.push({ job: { parts: [item], page: false }, now: replaceable(obj), apply: (data) => ctx.assign(ref, flateStream(obj, data, doc)) });
  }

  const batches: Work[][] = [];
  let room = 0;
  for (const w of work) {
    if (room <= 0) { batches.push([]); room = BATCH_BYTES; }
    batches[batches.length - 1].push(w);
    for (const p of w.job.parts) room -= p.bytes.length * (p.deflated ? 4 : 1);
  }
  let done = 0;
  let optimized = 0;
  const results = await Promise.all(batches.map(async (batch) => {
    const out = await tasks.content(batch.map((w) => w.job)).catch((err: unknown) => {
      // The streams stay as they are, which costs size but not the job.
      if (err instanceof Error && err.name === CODEC_LOAD_ERROR) return batch.map(() => null);
      throw err;
    });
    done += batch.length;
    onProgress?.(done, work.length);
    return out;
  }));
  batches.forEach((batch, b) => batch.forEach((w, i) => {
    const data = results[b][i];
    if (!data || data.length >= w.now) return;
    w.apply(data);
    optimized++;
  }));
  return optimized;
}
