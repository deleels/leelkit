import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFObject,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  decodePDFRawStream
} from 'pdf-lib';
import { unzlibSync } from 'fflate';

export { concatBytes } from './bytes';

// Small helpers shared by the compression modules, plus a compact serializer
// for PDF objects that writes the fewest bytes a reader accepts.

export const N = (name: string) => PDFName.of(name);

export function num(obj: PDFObject | undefined): number | undefined {
  return obj instanceof PDFNumber ? obj.asNumber() : undefined;
}

export function nameOf(obj: PDFObject | undefined): string | undefined {
  return obj instanceof PDFName ? obj.decodeText() : undefined;
}

export function lookup(doc: PDFDocument, obj: PDFObject | undefined): PDFObject | undefined {
  return obj === undefined ? undefined : doc.context.lookup(obj);
}

export function filterNames(dict: PDFDict, doc: PDFDocument): string[] {
  const f = lookup(doc, dict.get(N('Filter')));
  if (f instanceof PDFName) return [f.decodeText()];
  if (f instanceof PDFArray) {
    return f.asArray().map((x) => nameOf(lookup(doc, x)) ?? '?');
  }
  return [];
}

/** Returns the DecodeParms dictionary that applies to the last filter, if any. */
export function lastDecodeParms(dict: PDFDict, doc: PDFDocument): PDFDict | undefined {
  const parms = lookup(doc, dict.get(N('DecodeParms')));
  if (parms instanceof PDFDict) return parms;
  if (parms instanceof PDFArray && parms.size() > 0) {
    const last = lookup(doc, parms.get(parms.size() - 1));
    return last instanceof PDFDict ? last : undefined;
  }
  return undefined;
}

const SIMPLE_FILTERS = new Set(['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode']);

/**
 * Returns the stream's data with every general-purpose filter removed, but with any
 * PNG/TIFF predictor still applied (the caller keeps DecodeParms in that case).
 * Returns null when the stream uses an image filter or cannot be decoded.
 */
export function decodeGeneric(stream: PDFRawStream, doc: PDFDocument): Uint8Array | null {
  const filters = filterNames(stream.dict, doc);
  if (filters.length === 0) return stream.contents;
  if (!filters.every((f) => SIMPLE_FILTERS.has(f))) return null;
  try {
    if (filters.length === 1 && filters[0] === 'FlateDecode') return unzlibSync(stream.contents);
  } catch {
    // fall through to pdf-lib, which tolerates some broken zlib headers
  }
  try {
    // pdf-lib's decoder ignores predictors, which is what we want here.
    return decodePDFRawStream(stream).decode();
  } catch {
    return null;
  }
}

/** True when the stream's predictor parameters are absent or "no predictor". */
export function hasPredictor(dict: PDFDict, doc: PDFDocument): boolean {
  const parms = lastDecodeParms(dict, doc);
  return !!parms && (num(lookup(doc, parms.get(N('Predictor')))) ?? 1) > 1;
}

// ---------------------------------------------------------------------------
// Serializer
// ---------------------------------------------------------------------------

const enc = new TextEncoder();

/** Writes a byte string as a PDF string, choosing literal or hex form, whichever is shorter. */
export function encodePdfString(bytes: Uint8Array): string {
  let lit = '(';
  let litLen = 2;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x28 || b === 0x29 || b === 0x5c) { lit += '\\' + String.fromCharCode(b); litLen += 2; }
    else if (b === 0x0d) { lit += '\\r'; litLen += 2; }
    else { lit += String.fromCharCode(b); litLen += 1; }
  }
  lit += ')';
  const hexLen = 2 + bytes.length * 2;
  if (litLen <= hexLen) return lit;
  let hex = '<';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return hex + '>';
}

/** Formats a number with the fewest characters that parse to the same value. */
export function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  let s = String(value);
  if (s.includes('e')) s = value.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
  if (s.startsWith('0.')) return s.slice(1);
  if (s.startsWith('-0.')) return '-' + s.slice(2);
  return s;
}

export type RefMapper = (ref: PDFRef) => string;

const defaultRef: RefMapper = (ref) => `${ref.objectNumber} ${ref.generationNumber} R`;

/** Characters after which a following token needs no separator. */
const SELF_DELIMITED_END = new Set([')', '>', ']', '}']);
const SELF_DELIMITED_START = new Set(['(', '<', '[', '{', '/', ')', '>', ']', '}']);

function join(parts: string[]): string {
  let out = '';
  for (const p of parts) {
    if (out.length === 0) { out = p; continue; }
    const last = out[out.length - 1];
    if (SELF_DELIMITED_END.has(last) || SELF_DELIMITED_START.has(p[0])) out += p;
    else out += ' ' + p;
  }
  return out;
}

/** Serializes a direct object (no stream data) in compact form. */
export function serialize(obj: PDFObject, mapRef: RefMapper = defaultRef): string {
  if (obj instanceof PDFRef) return mapRef(obj);
  if (obj instanceof PDFName) return obj.toString();
  if (obj instanceof PDFNumber) return formatNumber(obj.asNumber());
  if (obj instanceof PDFString || obj instanceof PDFHexString) return encodePdfString(obj.asBytes());
  if (obj instanceof PDFBool) return obj.toString();
  // No toString() here: on a stream it builds a string of the whole image.
  if (obj === PDFNull) return 'null';
  if (obj instanceof PDFArray) return '[' + join(obj.asArray().map((v) => serialize(v, mapRef))) + ']';
  if (obj instanceof PDFDict) {
    const parts: string[] = [];
    for (const [k, v] of obj.entries()) {
      if (v === undefined || v === PDFNull) continue;
      parts.push(k.toString(), serialize(v, mapRef));
    }
    return '<<' + join(parts) + '>>';
  }
  if (obj instanceof PDFStream) return serialize(obj.dict, mapRef);
  return obj.toString();
}

export function toBytes(s: string): Uint8Array {
  // Serialized PDF syntax is Latin-1: each char code is one byte.
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

export { enc as utf8Encoder };

/** Returns the encoded stream bytes of any pdf-lib stream object. */
export function streamData(stream: PDFStream): Uint8Array {
  if (stream instanceof PDFRawStream) return stream.contents;
  stream.updateDict();
  return stream.getContents();
}

/** 32-bit FNV-1a over a byte array, seeded so several hashes can be chained. */
export function fnv1a(bytes: Uint8Array, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Calls fn for every value inside obj (recursively through arrays and dictionaries). */
export function walkValues(obj: PDFObject, fn: (v: PDFObject) => void): void {
  fn(obj);
  if (obj instanceof PDFDict) for (const [, v] of obj.entries()) walkValues(v, fn);
  else if (obj instanceof PDFArray) for (const v of obj.asArray()) walkValues(v, fn);
  else if (obj instanceof PDFStream) walkValues(obj.dict, fn);
}

/** Replaces references in place according to map (string key "n g R"). */
export function remapRefs(obj: PDFObject, map: Map<string, PDFRef>): void {
  if (obj instanceof PDFStream) { remapRefs(obj.dict, map); return; }
  if (obj instanceof PDFDict) {
    for (const [k, v] of obj.entries()) {
      if (v instanceof PDFRef) { const t = map.get(v.toString()); if (t) obj.set(k, t); }
      else remapRefs(v, map);
    }
  } else if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i++) {
      const v = obj.get(i);
      if (v instanceof PDFRef) { const t = map.get(v.toString()); if (t) obj.set(i, t); }
      else remapRefs(v, map);
    }
  }
}

const optimal = new WeakSet<PDFStream>();

/** Marks a stream whose encoder already compressed harder than our deflate, so it is not tried again. */
export function markOptimal<T extends PDFStream>(stream: T): T {
  optimal.add(stream);
  return stream;
}

export const isOptimal = (stream: PDFStream): boolean => optimal.has(stream);
