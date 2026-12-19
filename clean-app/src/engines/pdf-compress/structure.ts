import { PDFArray, PDFDict, PDFDocument, PDFName, PDFObject, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
import {
  N,
  bytesEqual,
  decodeGeneric,
  filterNames,
  fnv1a,
  hasPredictor,
  isOptimal,
  lastDecodeParms,
  nameOf,
  remapRefs,
  serialize,
  streamData
} from './pdf-objects';
import { deflate, deflateAll } from './deflate';


// Structure cleanup that never changes how a page looks.

/** Every indirect object reachable from the trailer. */
export function collectReachable(doc: PDFDocument): Set<PDFRef> {
  const seen = new Set<PDFRef>();
  const stack: PDFObject[] = [];
  const { Root, Info } = doc.context.trailerInfo;
  for (const o of [Root, Info]) if (o) stack.push(o);
  while (stack.length) {
    const obj = stack.pop()!;
    if (obj instanceof PDFRef) {
      if (seen.has(obj)) continue;
      seen.add(obj);
      const target = doc.context.lookup(obj);
      if (target) stack.push(target);
    } else if (obj instanceof PDFDict) {
      for (const [, v] of obj.entries()) stack.push(v);
    } else if (obj instanceof PDFArray) {
      for (const v of obj.asArray()) stack.push(v);
    } else if (obj instanceof PDFStream) {
      stack.push(obj.dict);
    }
  }
  return seen;
}

export function removeUnreachable(doc: PDFDocument): number {
  const reachable = collectReachable(doc);
  let removed = 0;
  for (const [ref] of doc.context.enumerateIndirectObjects()) {
    if (!reachable.has(ref)) { doc.context.delete(ref); removed++; }
  }
  return removed;
}

/** Objects whose identity matters (page tree, fields, annotations), so they are never merged. */
function isIdentityObject(obj: PDFObject): boolean {
  const dict = obj instanceof PDFStream ? obj.dict : obj instanceof PDFDict ? obj : undefined;
  if (!dict) return false;
  const type = nameOf(dict.get(N('Type')));
  if (type === 'Page' || type === 'Pages' || type === 'Catalog' || type === 'Annot' || type === 'StructElem') return true;
  if (dict.has(N('Parent')) || dict.has(N('Kids')) || dict.has(N('FT')) || dict.has(N('P'))) return true;
  return false;
}

/**
 * Merges indirect objects that are byte-identical (same dictionary and same stream data),
 * repeating until nothing changes, so that objects pointing at merged objects merge too.
 * Returns the number of objects removed.
 */
export function dedupeObjects(doc: PDFDocument): number {
  const ctx = doc.context;
  let total = 0;
  for (let round = 0; round < 8; round++) {
    const buckets = new Map<string, Array<{ ref: PDFRef; text: string; data?: Uint8Array }>>();
    const map = new Map<string, PDFRef>();
    for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
      if (isIdentityObject(obj)) continue;
      const text = serialize(obj);
      let data: Uint8Array | undefined;
      let h = 0;
      if (obj instanceof PDFStream) {
        data = streamData(obj);
        // A sample is enough to separate different streams. Equal samples are compared in full.
        const step = Math.max(1, Math.floor(data.length / 64));
        h = fnv1a(Uint8Array.from({ length: Math.min(64, data.length) }, (_, i) => data![i * step]));
      }
      const key = `${h}:${data?.length ?? -1}:${text}`;
      const list = buckets.get(key);
      if (!list) { buckets.set(key, [{ ref, text, data }]); continue; }
      const twin = list.find((c) => c.text === text && (c.data === undefined ? data === undefined : data !== undefined && bytesEqual(c.data, data)));
      if (twin) map.set(ref.toString(), twin.ref);
      else list.push({ ref, text, data });
    }
    if (map.size === 0) break;
    for (const [, obj] of ctx.enumerateIndirectObjects()) remapRefs(obj, map);
    const t = ctx.trailerInfo;
    for (const key of ['Root', 'Info'] as const) {
      const v = t[key];
      if (v instanceof PDFRef && map.has(v.toString())) t[key] = map.get(v.toString())!;
    }
    for (const key of map.keys()) {
      const [n, g] = key.split(' ').map(Number);
      ctx.delete(PDFRef.of(n, g));
    }
    total += map.size;
  }
  return total;
}

/** Streams whose data we can decode and re-deflate without changing meaning. */
function isRecompressible(stream: PDFRawStream, doc: PDFDocument): boolean {
  if (isOptimal(stream)) return false;
  const type = nameOf(stream.dict.get(N('Type')));
  if (type === 'XRef' || type === 'ObjStm') return false;
  const filters = filterNames(stream.dict, doc);
  return filters.every((f) => ['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'].includes(f));
}

/**
 * Re-deflates every stream that uses general-purpose filters, or none, and keeps the result
 * when it is smaller. Predictor parameters are kept because the predicted bytes are kept.
 */
export async function recompressStreams(doc: PDFDocument, onProgress?: (done: number, total: number) => void): Promise<number> {
  let saved = 0;
  const ctx = doc.context;
  const streams = [...ctx.enumerateIndirectObjects()].filter((e): e is [PDFRef, PDFRawStream] => {
    const s = e[1];
    if (!(s instanceof PDFRawStream) || !isRecompressible(s, doc)) return false;
    const filters = filterNames(s.dict, doc);
    // Predictor parameters only stay valid when Flate or LZW was the filter they belonged to.
    return !hasPredictor(s.dict, doc) || (filters.length === 1 && (filters[0] === 'FlateDecode' || filters[0] === 'LZWDecode'));
  });
  const decode = (s: PDFRawStream) => decodeGeneric(s, doc);
  const items = streams.map(([, s]) => {
    const filters = filterNames(s.dict, doc);
    if (filters.length === 1 && filters[0] === 'FlateDecode') return { bytes: s.contents, deflated: true };
    return { bytes: decode(s), deflated: false };
  });
  const usable = items.flatMap((item, i) => (item.bytes ? [{ i, bytes: item.bytes, deflated: item.deflated }] : []));
  const packed = new Array<Uint8Array | null>(streams.length).fill(null);
  (await deflateAll(usable, onProgress)).forEach((p, k) => { packed[usable[k].i] = p; });
  for (let i = 0; i < streams.length; i++) {
    const [ref, obj] = streams[i];
    let data = packed[i];
    if (!data && items[i].deflated) {
      // Damaged zlib data: pdf-lib's decoder may still read it.
      const raw = decode(obj);
      data = raw && await deflate(raw);
    }
    if (!data) continue;
    const filters = filterNames(obj.dict, doc);
    const predictor = hasPredictor(obj.dict, doc);
    const current = obj.contents.length;
    if (data.length + 12 >= current && filters.length === 1 && filters[0] === 'FlateDecode') continue;
    if (data.length + 12 >= current && filters.length === 0) continue;
    if (data.length >= current && filters.length > 0) continue;
    const dict = obj.dict.clone(ctx);
    dict.set(N('Filter'), N('FlateDecode'));
    dict.delete(PDFName.Length);
    if (predictor) {
      const parms = lastDecodeParms(obj.dict, doc)!;
      dict.set(N('DecodeParms'), parms);
    } else {
      dict.delete(N('DecodeParms'));
    }
    saved += current - data.length;
    ctx.assign(ref, PDFRawStream.of(dict, data));
  }
  return saved;
}
