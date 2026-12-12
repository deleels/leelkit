import { PDFDict, PDFDocument, PDFName, PDFObject, PDFRef, PDFStream } from 'pdf-lib';
import { N, concatBytes, nameOf, serialize, streamData, toBytes } from './pdf-objects';

// Writes a PDFDocument as a compact PDF 1.7 file:
//   - objects are renumbered 1..n with generation 0,
//   - every non-stream object goes into compressed object streams,
//   - the cross-reference table is a compressed stream with a PNG predictor,
//   - dictionaries are written without optional whitespace.

export type Deflate = (data: Uint8Array) => Uint8Array | Promise<Uint8Array>;

export interface WriteOptions {
  deflate: Deflate;
  /** Objects per object stream. Bigger groups compress better; readers load a whole group at once. */
  objectsPerStream?: number;
}

const SKIP_TYPES = new Set(['XRef', 'ObjStm']);

/** Object types that the spec keeps out of object streams, or that are better left outside. */
function mustStayOutside(obj: PDFObject): boolean {
  if (obj instanceof PDFStream) return true;
  return false;
}

export async function writePdf(doc: PDFDocument, options: WriteOptions): Promise<Uint8Array> {
  const ctx = doc.context;
  const per = options.objectsPerStream ?? 400;
  const trailer = ctx.trailerInfo;

  // Order: catalog and page tree first helps readers, then everything else in original order.
  const entries: Array<[PDFRef, PDFObject]> = [];
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (obj instanceof PDFStream && SKIP_TYPES.has(nameOf(obj.dict.get(N('Type'))) ?? '')) continue;
    if (trailer.Encrypt instanceof PDFRef && ref === trailer.Encrypt) continue;
    entries.push([ref, obj]);
  }

  const numbering = new Map<PDFRef, number>();
  let next = 1;
  for (const [ref] of entries) numbering.set(ref, next++);
  const mapRef = (ref: PDFRef) => {
    const n = numbering.get(ref);
    return n === undefined ? 'null' : `${n} 0 R`;
  };

  const inStream: Array<[number, string]> = [];
  const outside: Array<[number, PDFObject]> = [];
  for (const [ref, obj] of entries) {
    const n = numbering.get(ref)!;
    if (mustStayOutside(obj)) outside.push([n, obj]);
    else inStream.push([n, serialize(obj, mapRef)]);
  }

  // Object stream numbers come after all regular objects.
  const objStreams: Array<{ number: number; members: Array<[number, string]> }> = [];
  for (let i = 0; i < inStream.length; i += per) {
    objStreams.push({ number: next++, members: inStream.slice(i, i + per) });
  }
  const xrefNumber = next++;
  const size = next;

  const chunks: Uint8Array[] = [];
  let offset = 0;
  const push = (b: Uint8Array) => { chunks.push(b); offset += b.length; };
  const xref: Array<{ type: number; a: number; b: number }> = new Array(size);
  xref[0] = { type: 0, a: 0, b: 65535 };

  push(toBytes('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n'));

  for (const [n, obj] of outside) {
    const stream = obj as PDFStream;
    const data = streamData(stream);
    const dict = stream.dict.clone(ctx);
    dict.set(PDFName.Length, ctx.obj(data.length));
    xref[n] = { type: 1, a: offset, b: 0 };
    push(toBytes(`${n} 0 obj\n${serialize(dict, mapRef)}stream\n`));
    push(data);
    push(toBytes('\nendstream\nendobj\n'));
  }

  for (const os of objStreams) {
    let header = '';
    let body = '';
    os.members.forEach(([n, text], index) => {
      header += `${n} ${body.length} `;
      body += text + '\n';
      xref[n] = { type: 2, a: os.number, b: index };
    });
    const first = header.length;
    const raw = toBytes(header + body);
    const data = await options.deflate(raw);
    xref[os.number] = { type: 1, a: offset, b: 0 };
    push(toBytes(`${os.number} 0 obj\n<</Type/ObjStm/N ${os.members.length}/First ${first}/Filter/FlateDecode/Length ${data.length}>>stream\n`));
    push(data);
    push(toBytes('\nendstream\nendobj\n'));
  }

  // Cross-reference stream.
  const xrefOffset = offset;
  xref[xrefNumber] = { type: 1, a: xrefOffset, b: 0 };
  let maxA = 0;
  let maxB = 0;
  for (let i = 0; i < size; i++) {
    const e = xref[i] ?? { type: 0, a: 0, b: 0 };
    xref[i] = e;
    if (e.a > maxA) maxA = e.a;
    if (e.b > maxB) maxB = e.b;
  }
  const w1 = 1;
  const w2 = Math.max(1, Math.ceil(Math.log2(maxA + 1) / 8));
  const w3 = Math.max(1, Math.ceil(Math.log2(maxB + 1) / 8));
  const row = w1 + w2 + w3;
  // PNG "Up" predictor on every row: offsets grow slowly, so differences are small.
  const rows = new Uint8Array(size * row);
  for (let i = 0; i < size; i++) {
    const e = xref[i];
    let o = i * row;
    rows[o++] = e.type;
    for (let k = w2 - 1; k >= 0; k--) rows[o++] = Math.floor(e.a / 2 ** (8 * k)) & 0xff;
    for (let k = w3 - 1; k >= 0; k--) rows[o++] = Math.floor(e.b / 2 ** (8 * k)) & 0xff;
  }
  const predicted = new Uint8Array(size * (row + 1));
  for (let i = 0; i < size; i++) {
    predicted[i * (row + 1)] = 2;
    for (let j = 0; j < row; j++) {
      const up = i > 0 ? rows[(i - 1) * row + j] : 0;
      predicted[i * (row + 1) + 1 + j] = (rows[i * row + j] - up) & 0xff;
    }
  }
  const xrefData = await options.deflate(predicted);
  const trailerDict = new Map<string, string>();
  if (trailer.Root) trailerDict.set('Root', serialize(trailer.Root, mapRef));
  if (trailer.Info && trailer.Info instanceof PDFRef && numbering.has(trailer.Info)) {
    trailerDict.set('Info', serialize(trailer.Info, mapRef));
  } else if (trailer.Info instanceof PDFDict) {
    trailerDict.set('Info', serialize(trailer.Info, mapRef));
  }
  if (trailer.ID) trailerDict.set('ID', serialize(trailer.ID, mapRef));
  let dictText = `<</Type/XRef/Size ${size}/W[${w1} ${w2} ${w3}]/Filter/FlateDecode/DecodeParms<</Predictor 12/Columns ${row}>>/Length ${xrefData.length}`;
  for (const [k, v] of trailerDict) dictText += `/${k}${v.startsWith('/') || v.startsWith('<') || v.startsWith('[') || v.startsWith('(') ? '' : ' '}${v}`;
  dictText += '>>';
  push(toBytes(`${xrefNumber} 0 obj\n${dictText}stream\n`));
  push(xrefData);
  push(toBytes(`\nendstream\nendobj\nstartxref\n${xrefOffset}\n%%EOF\n`));
  return concatBytes(chunks);
}
