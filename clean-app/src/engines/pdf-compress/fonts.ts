import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFObject, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
import { parseContent, type Op } from './content';
import { getCodecs } from './codecs';
import { N, concatBytes, decodeGeneric, hasPredictor, lookup, nameOf, num } from './pdf-objects';
import { cmapSubtable, codepointsForGlyphs, glyphBytes, hmetrics, numGlyphs, readSfnt, type SfntTables } from './truetype';

// Font subsetting with HarfBuzz (hb-subset). Glyph IDs are kept (RETAIN_GIDS), so content
// streams, CIDToGIDMap and encodings stay valid. A subset is only used when every glyph
// the document shows has byte-identical outlines and metrics in the subset font.

const FLAG_RETAIN_GIDS = 1 << 1;
const FLAG_PASSTHROUGH_UNRECOGNIZED = 1 << 5;
const FLAG_NOTDEF_OUTLINE = 1 << 6;
const FLAG_GLYPH_NAMES = 1 << 7;
const FLAG_NO_LAYOUT_CLOSURE = 1 << 9;
const SETS_DROP_TABLE_TAG = 3;

const tag = (s: string) => ((s.charCodeAt(0) << 24) | (s.charCodeAt(1) << 16) | (s.charCodeAt(2) << 8) | s.charCodeAt(3)) >>> 0;

interface FontUse {
  /** Raw string bytes shown with this font. */
  codes: Set<number>;
  twoByte: boolean;
}

/** Collects, per font dictionary ref, every code the document draws with it. */
function collectFontUse(doc: PDFDocument): { use: Map<PDFRef, FontUse>; unsafe: Set<PDFRef> } {
  const use = new Map<PDFRef, FontUse>();
  const unsafe = new Set<PDFRef>();
  const ctx = doc.context;
  const visitedForms = new Set<PDFRef>();

  const fontsOf = (resources: PDFDict | undefined): Map<string, PDFRef> => {
    const map = new Map<string, PDFRef>();
    const fonts = resources ? lookup(doc, resources.get(N('Font'))) : undefined;
    if (fonts instanceof PDFDict) {
      for (const [k, v] of fonts.entries()) if (v instanceof PDFRef) map.set(k.toString(), v);
    }
    return map;
  };

  const markAllUnsafe = (resources: PDFDict | undefined) => {
    for (const ref of fontsOf(resources).values()) unsafe.add(ref);
  };

  const record = (ref: PDFRef, bytes: Uint8Array) => {
    const font = ctx.lookup(ref);
    if (!(font instanceof PDFDict)) return;
    const twoByte = nameOf(font.get(N('Subtype'))) === 'Type0';
    let u = use.get(ref);
    if (!u) { u = { codes: new Set(), twoByte }; use.set(ref, u); }
    if (twoByte) for (let i = 0; i + 1 < bytes.length; i += 2) u.codes.add((bytes[i] << 8) | bytes[i + 1]);
    else for (const b of bytes) u.codes.add(b);
  };

  const visit = (data: Uint8Array | null, resources: PDFDict | undefined, depth: number) => {
    if (!data) { markAllUnsafe(resources); return; }
    let ops: Op[];
    try { ops = parseContent(data); } catch { markAllUnsafe(resources); return; }
    const fonts = fontsOf(resources);
    const xobjects = resources ? lookup(doc, resources.get(N('XObject'))) : undefined;
    let current: PDFRef | undefined;
    const stack: Array<PDFRef | undefined> = [];
    for (const op of ops) {
      switch (op.op) {
        case 'q': stack.push(current); break;
        case 'Q': current = stack.pop(); break;
        case 'Tf': {
          const name = op.args[0];
          current = name && name.t === 'name' ? fonts.get(name.s) : undefined;
          if (name && name.t === 'name' && !current) current = undefined;
          break;
        }
        case 'gs': {
          // An ExtGState can set a font; treat its fonts as unanalyzable.
          const gsName = op.args[0];
          const ext = resources ? lookup(doc, resources.get(N('ExtGState'))) : undefined;
          if (gsName?.t === 'name' && ext instanceof PDFDict) {
            const g = lookup(doc, ext.get(PDFName.of(gsName.s.slice(1))));
            if (g instanceof PDFDict && g.has(N('Font'))) {
              const f = lookup(doc, g.get(N('Font')));
              if (f instanceof PDFArray && f.get(0) instanceof PDFRef) unsafe.add(f.get(0) as PDFRef);
              current = undefined;
            }
          }
          break;
        }
        case 'Tj': case "'": case '"': {
          const s = op.args[op.args.length - 1];
          if (current && s?.t === 'str') record(current, s.b);
          break;
        }
        case 'TJ': {
          const a = op.args[0];
          if (current && a?.t === 'arr') for (const it of a.items) if (it.t === 'str') record(current, it.b);
          break;
        }
        case 'Do': {
          const name = op.args[0];
          if (name?.t !== 'name' || !(xobjects instanceof PDFDict) || depth > 12) break;
          const ref = xobjects.get(PDFName.of(name.s.slice(1)));
          const form = lookup(doc, ref);
          if (!(form instanceof PDFStream) || nameOf(form.dict.get(N('Subtype'))) !== 'Form') break;
          if (ref instanceof PDFRef) {
            if (visitedForms.has(ref)) break;
            visitedForms.add(ref);
          }
          const res = lookup(doc, form.dict.get(N('Resources')));
          visit(form instanceof PDFRawStream && !hasPredictor(form.dict, doc) ? decodeGeneric(form, doc) : null, res instanceof PDFDict ? res : resources, depth + 1);
          break;
        }
      }
    }
  };

  for (const page of doc.getPages()) {
    const res = page.node.Resources();
    const contents = lookup(doc, page.node.get(N('Contents')));
    const parts = contents instanceof PDFArray ? contents.asArray().map((x) => lookup(doc, x)) : [contents];
    const datas: Uint8Array[] = [];
    let ok = true;
    for (const p of parts) {
      if (p === undefined) continue;
      if (!(p instanceof PDFRawStream) || hasPredictor(p.dict, doc)) { ok = false; break; }
      const d = decodeGeneric(p, doc);
      if (!d) { ok = false; break; }
      datas.push(d, new Uint8Array([0x0a]));
    }
    visit(ok ? concatBytes(datas) : null, res, 0);
    // Annotation appearance streams.
    const annots = lookup(doc, page.node.get(N('Annots')));
    if (annots instanceof PDFArray) {
      for (const a of annots.asArray()) {
        const annot = lookup(doc, a);
        if (!(annot instanceof PDFDict)) continue;
        const ap = lookup(doc, annot.get(N('AP')));
        if (!(ap instanceof PDFDict)) continue;
        for (const [, v] of ap.entries()) {
          const entry = lookup(doc, v);
          const forms: PDFObject[] = entry instanceof PDFDict ? entry.entries().map(([, x]) => x) : [v];
          for (const f of forms) {
            const form = lookup(doc, f);
            if (!(form instanceof PDFRawStream)) continue;
            if (f instanceof PDFRef) { if (visitedForms.has(f)) continue; visitedForms.add(f); }
            const r = lookup(doc, form.dict.get(N('Resources')));
            visit(hasPredictor(form.dict, doc) ? null : decodeGeneric(form, doc), r instanceof PDFDict ? r : undefined, 1);
          }
        }
      }
    }
  }

  // Forms we never reached (for example only referenced from patterns or Type 3 glyphs):
  // their fonts may draw anything, so mark them unsafe.
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFStream) || visitedForms.has(ref)) continue;
    const res = lookup(doc, obj.dict.get(N('Resources')));
    if (res instanceof PDFDict) markAllUnsafe(res);
  }
  // Type 3 fonts carry their own resources.
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict && nameOf(obj.get(N('Subtype'))) === 'Type3') {
      const res = lookup(doc, obj.get(N('Resources')));
      if (res instanceof PDFDict) markAllUnsafe(res);
    }
  }
  // Form fields can render any character with their default resources.
  const acro = lookup(doc, doc.catalog.get(N('AcroForm')));
  if (acro instanceof PDFDict) {
    const dr = lookup(doc, acro.get(N('DR')));
    if (dr instanceof PDFDict) markAllUnsafe(dr);
  }
  // Pattern and annotation resources not covered above.
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict && obj.has(N('DA'))) {
      // Annotations or fields with a default appearance string name fonts from /DR.
      const dr = lookup(doc, obj.get(N('DR')));
      if (dr instanceof PDFDict) markAllUnsafe(dr);
    }
  }
  return { use, unsafe };
}

interface FontTarget {
  fileRef: PDFRef;
  file: PDFRawStream;
  fonts: Array<{ ref: PDFRef; dict: PDFDict }>;
  descriptor: PDFDict;
  gids: Set<number>;
  unicodes: Set<number>;
  simple: boolean;
  /** For simple fonts: each cmap route with the glyphs it gave in the original font. */
  routes: Array<{ route: (f: SfntTables) => number[]; expected: number[] }>;
}

/** Glyph IDs for a simple TrueType font's codes, through every cmap route a viewer may take. */
function simpleGids(font: SfntTables, codes: Iterable<number>): { gids: Set<number>; routes: Array<(f: SfntTables) => number[]> } {
  const gids = new Set<number>();
  const routes: Array<(f: SfntTables) => number[]> = [];
  const codeList = [...codes];
  const pairs: Array<[number, number, (c: number) => number[]]> = [
    [3, 0, (c) => [c, 0xf000 + c, 0xf100 + c, 0xf200 + c]],
    [1, 0, (c) => [c]],
    [3, 1, (c) => [c]]
  ];
  for (const [p, e, keys] of pairs) {
    const route = (f: SfntTables) => {
      const lk = cmapSubtable(f, p, e);
      if (!lk) return [];
      return codeList.flatMap((c) => keys(c).map((k) => lk(k)));
    };
    for (const g of route(font)) if (g) gids.add(g);
    routes.push(route);
  }
  return { gids, routes };
}

/** Cid -> gid for a CIDFontType2 with Identity or stream CIDToGIDMap. */
function cidToGid(doc: PDFDocument, cidFont: PDFDict): ((cid: number) => number) | null {
  const map = lookup(doc, cidFont.get(N('CIDToGIDMap')));
  if (map === undefined || nameOf(map) === 'Identity') return (cid) => cid;
  if (map instanceof PDFRawStream) {
    const data = decodeGeneric(map, doc);
    if (!data) return null;
    return (cid) => (cid * 2 + 1 < data.length ? (data[cid * 2] << 8) | data[cid * 2 + 1] : 0);
  }
  return null;
}

function subsetTag(seed: number): string {
  let s = '';
  let x = seed >>> 0 || 1;
  for (let i = 0; i < 6; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; s += String.fromCharCode(65 + (x >>> 16) % 26); }
  return s;
}

async function runSubset(hb: WebAssembly.Exports, font: Uint8Array, gids: Set<number>, unicodes: Set<number>, simple: boolean): Promise<Uint8Array | null> {
  const e = hb as Record<string, (...a: number[]) => number> & { memory: WebAssembly.Memory };
  const fontPtr = e.malloc(font.length);
  new Uint8Array(e.memory.buffer).set(font, fontPtr);
  const blob = e.hb_blob_create(fontPtr, font.length, 2, 0, 0);
  const face = e.hb_face_create(blob, 0);
  e.hb_blob_destroy(blob);
  const input = e.hb_subset_input_create_or_fail();
  let result: Uint8Array | null = null;
  try {
    if (!input) return null;
    const glyphSet = e.hb_subset_input_glyph_set(input);
    e.hb_set_add(glyphSet, 0);
    for (const g of gids) e.hb_set_add(glyphSet, g);
    const uniSet = e.hb_subset_input_unicode_set(input);
    for (const u of unicodes) e.hb_set_add(uniSet, u);
    const drop = e.hb_subset_input_set(input, SETS_DROP_TABLE_TAG);
    for (const t of ['GSUB', 'GPOS', 'GDEF', 'JSTF', 'BASE', 'DSIG', 'MATH']) e.hb_set_add(drop, tag(t));
    let flags = FLAG_RETAIN_GIDS | FLAG_NOTDEF_OUTLINE | FLAG_NO_LAYOUT_CLOSURE | FLAG_PASSTHROUGH_UNRECOGNIZED;
    if (simple) flags |= FLAG_GLYPH_NAMES;
    e.hb_subset_input_set_flags(input, flags);
    const subset = e.hb_subset_or_fail(face, input);
    if (!subset) return null;
    const outBlob = e.hb_face_reference_blob(subset);
    const len = e.hb_blob_get_length(outBlob);
    const lenPtr = e.malloc(4);
    const ptr = e.hb_blob_get_data(outBlob, lenPtr);
    if (len > 0 && ptr) result = new Uint8Array(e.memory.buffer, ptr, len).slice();
    e.free(lenPtr);
    e.hb_blob_destroy(outBlob);
    e.hb_face_destroy(subset);
  } finally {
    if (input) e.hb_subset_input_destroy(input);
    e.hb_face_destroy(face);
    e.free(fontPtr);
  }
  return result;
}

function sameGlyphs(orig: SfntTables, sub: SfntTables, gids: Set<number>): boolean {
  if (numGlyphs(sub) === 0) return false;
  for (const g of [0, ...gids]) {
    if (g >= numGlyphs(orig)) continue;
    const a = glyphBytes(orig, g);
    const b = glyphBytes(sub, g);
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    const ma = hmetrics(orig, g);
    const mb = hmetrics(sub, g);
    if (!ma || !mb || ma[0] !== mb[0] || ma[1] !== mb[1]) return false;
  }
  // Header values that affect scaling and hinting must match.
  for (const [t, off, size] of [['head', 18, 2], ['head', 44, 2], ['hhea', 4, 6]] as const) {
    const ta = orig.tables.get(t);
    const tb = sub.tables.get(t);
    if (!ta || !tb) return false;
    for (let i = 0; i < size; i++) if (orig.data[ta.offset + off + i] !== sub.data[tb.offset + off + i]) return false;
  }
  for (const t of ['fpgm', 'prep', 'cvt ']) {
    const ta = orig.tables.get(t);
    const tb = sub.tables.get(t);
    if (!ta && !tb) continue;
    if (!ta || !tb || ta.length !== tb.length) return false;
    for (let i = 0; i < ta.length; i++) if (orig.data[ta.offset + i] !== sub.data[tb.offset + i]) return false;
  }
  return true;
}

/** Keeps only the W entries for CIDs that are shown. */
function pruneW(doc: PDFDocument, cidFont: PDFDict, cids: Set<number>): void {
  const w = lookup(doc, cidFont.get(N('W')));
  if (!(w instanceof PDFArray)) return;
  const widths = new Map<number, number>();
  const items = w.asArray().map((x) => lookup(doc, x));
  for (let i = 0; i < items.length;) {
    const first = num(items[i]);
    const next = items[i + 1];
    if (first === undefined) return;
    if (next instanceof PDFArray) {
      next.asArray().forEach((v, k) => { const n = num(lookup(doc, v)); if (n !== undefined) widths.set(first + k, n); });
      i += 2;
    } else {
      const last = num(next);
      const width = num(items[i + 2]);
      if (last === undefined || width === undefined) return;
      for (let c = first; c <= last; c++) widths.set(c, width);
      i += 3;
    }
  }
  const used = [...cids].filter((c) => widths.has(c)).sort((a, b) => a - b);
  const out: PDFObject[] = [];
  let i = 0;
  while (i < used.length) {
    let j = i;
    while (j + 1 < used.length && used[j + 1] === used[j] + 1) j++;
    const run = used.slice(i, j + 1);
    const allSame = run.every((c) => widths.get(c) === widths.get(run[0]));
    if (allSame && run.length > 2) out.push(PDFNumber.of(run[0]), PDFNumber.of(run[run.length - 1]), PDFNumber.of(widths.get(run[0])!));
    else out.push(PDFNumber.of(run[0]), doc.context.obj(run.map((c) => widths.get(c)!)));
    i = j + 1;
  }
  cidFont.set(N('W'), doc.context.obj(out));
}

/** Rewrites a ToUnicode CMap with only the codes that are shown. */
function pruneToUnicode(doc: PDFDocument, font: PDFDict, codes: Set<number>, twoByte: boolean): void {
  const ref = font.get(N('ToUnicode'));
  const stream = lookup(doc, ref);
  if (!(stream instanceof PDFRawStream) || !(ref instanceof PDFRef)) return;
  const data = decodeGeneric(stream, doc);
  if (!data) return;
  const text = String.fromCharCode(...data.subarray(0, Math.min(data.length, 4 << 20)));
  if (data.length > 4 << 20) return;
  const map = new Map<number, string>();
  const hex = (s: string) => parseInt(s, 16);
  const bfchar = /beginbfchar([\s\S]*?)endbfchar/g;
  const bfrange = /beginbfrange([\s\S]*?)endbfrange/g;
  let m: RegExpExecArray | null;
  while ((m = bfchar.exec(text))) {
    const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g;
    let p: RegExpExecArray | null;
    while ((p = re.exec(m[1]))) map.set(hex(p[1]), p[2]);
  }
  while ((m = bfrange.exec(text))) {
    const body = m[1];
    const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<([0-9a-fA-F]*)>|\[([^\]]*)\])/g;
    let p: RegExpExecArray | null;
    while ((p = re.exec(body))) {
      const lo = hex(p[1]);
      const hi = hex(p[2]);
      if (hi - lo > 65535) return;
      if (p[4] !== undefined) {
        const dst = p[4];
        if (dst.length > 8 && dst.length % 4 !== 0) return;
        // Increment the last byte of the destination for each code.
        const prefix = dst.slice(0, -4);
        const lastVal = parseInt(dst.slice(-4) || '0', 16);
        for (let c = lo; c <= hi; c++) map.set(c, prefix + (lastVal + c - lo).toString(16).padStart(4, '0'));
      } else {
        const arr = (p[5] ?? '').match(/<([0-9a-fA-F]*)>/g) ?? [];
        arr.forEach((h, k) => map.set(lo + k, h.slice(1, -1)));
      }
    }
  }
  if (map.size === 0) return;
  const usedCodes = [...codes].filter((c) => map.has(c)).sort((a, b) => a - b);
  // Only rewrite when every shown code was readable, so text extraction cannot change.
  for (const c of codes) if (!map.has(c)) return;
  const width = twoByte ? 4 : 2;
  const range = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(text);
  const lines: string[] = [
    '/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
    '/CIDSystemInfo<</Registry(Adobe)/Ordering(UCS)/Supplement 0>>def',
    '/CMapName/Adobe-Identity-UCS def /CMapType 2 def',
    `1 begincodespacerange${range ? range[1].trim().replace(/\s+/g, '') : twoByte ? '<0000><FFFF>' : '<00><FF>'}endcodespacerange`
  ];
  for (let i = 0; i < usedCodes.length; i += 100) {
    const chunk = usedCodes.slice(i, i + 100);
    lines.push(`${chunk.length} beginbfchar`);
    lines.push(chunk.map((c) => `<${c.toString(16).padStart(width, '0')}><${map.get(c)}>`).join(''));
    lines.push('endbfchar');
  }
  lines.push('endcmap CMapName currentdict /CMap defineresource pop end end');
  const out = new TextEncoder().encode(lines.join('\n'));
  if (out.length >= data.length) return;
  const dict = doc.context.obj({});
  doc.context.assign(ref, PDFRawStream.of(dict, out));
}

export interface FontSubsetStats {
  fontsSubset: number;
  bytesSaved: number;
}

export async function subsetFonts(doc: PDFDocument): Promise<FontSubsetStats> {
  // Reading every page for the glyphs it shows only pays off with a TrueType font to subset.
  const embedded = doc.context.enumerateIndirectObjects().some(([, o]) => o instanceof PDFDict && o.has(N('FontFile2')));
  if (!embedded) return { fontsSubset: 0, bytesSaved: 0 };
  const { use, unsafe } = collectFontUse(doc);
  const targets = new Map<PDFRef, FontTarget>();
  const blocked = new Set<PDFRef>();
  const ctx = doc.context;
  const sfntCache = new Map<PDFRef, SfntTables | null>();
  const sfntOf = (ref: PDFRef, file: PDFRawStream) => {
    if (!sfntCache.has(ref)) {
      const data = decodeGeneric(file, doc);
      sfntCache.set(ref, data ? readSfnt(data) : null);
    }
    return sfntCache.get(ref)!;
  };

  // Every font dict in the document that points at a font file must be analyzable.
  for (const [fontRef, fontObj] of ctx.enumerateIndirectObjects()) {
    if (!(fontObj instanceof PDFDict) || nameOf(fontObj.get(N('Type'))) !== 'Font') continue;
    const subtype = nameOf(fontObj.get(N('Subtype')));
    let descriptorDict: PDFDict | undefined;
    let cidFont: PDFDict | undefined;
    if (subtype === 'Type0') {
      const desc = lookup(doc, fontObj.get(N('DescendantFonts')));
      const d0 = desc instanceof PDFArray ? lookup(doc, desc.get(0)) : undefined;
      if (!(d0 instanceof PDFDict)) continue;
      cidFont = d0;
      const fd = lookup(doc, d0.get(N('FontDescriptor')));
      if (fd instanceof PDFDict) descriptorDict = fd;
    } else if (subtype === 'TrueType') {
      const fd = lookup(doc, fontObj.get(N('FontDescriptor')));
      if (fd instanceof PDFDict) descriptorDict = fd;
    } else {
      continue;
    }
    if (!descriptorDict) continue;
    const fileRef = descriptorDict.get(N('FontFile2'));
    if (!(fileRef instanceof PDFRef)) continue;
    const file = ctx.lookup(fileRef);
    if (!(file instanceof PDFRawStream)) continue;
    const u = use.get(fontRef);
    const reject = () => blocked.add(fileRef);
    if (unsafe.has(fontRef)) { reject(); continue; }
    const sfnt = sfntOf(fileRef, file);
    if (!sfnt || !sfnt.tables.has('glyf')) { reject(); continue; }
    let t = targets.get(fileRef);
    if (!t) {
      t = { fileRef, file, fonts: [], descriptor: descriptorDict, gids: new Set(), unicodes: new Set(), simple: subtype === 'TrueType', routes: [] };
      targets.set(fileRef, t);
    }
    t.fonts.push({ ref: fontRef, dict: fontObj });
    if (!u) continue; // embedded but never shown
    if (subtype === 'Type0') {
      const encName = nameOf(lookup(doc, fontObj.get(N('Encoding'))));
      if (encName !== 'Identity-H' && encName !== 'Identity-V') { reject(); continue; }
      if (nameOf(cidFont!.get(N('Subtype'))) !== 'CIDFontType2') { reject(); continue; }
      const map = cidToGid(doc, cidFont!);
      if (!map) { reject(); continue; }
      for (const cid of u.codes) t.gids.add(map(cid));
    } else {
      t.simple = true;
      const { gids, routes } = simpleGids(sfnt, u.codes);
      for (const g of gids) t.gids.add(g);
      for (const route of routes) t.routes.push({ route, expected: route(sfnt) });
    }
  }

  let fontsSubset = 0;
  let bytesSaved = 0;
  let hb: WebAssembly.Exports | null = null;
  for (const t of targets.values()) {
    if (blocked.has(t.fileRef)) continue;
    const sfnt = sfntOf(t.fileRef, t.file)!;
    if (t.simple) {
      for (const [p, e] of [[3, 1], [3, 0], [1, 0], [3, 10], [0, 3], [0, 4]] as const) {
        for (const c of codepointsForGlyphs(sfnt, p, e, new Set([...t.gids]))) t.unicodes.add(c);
      }
    }
    if (!hb) {
      // Without HarfBuzz the fonts stay whole. The rest of the file still gets compressed.
      try { hb = await (await getCodecs()).harfbuzz(); } catch { break; }
    }
    let subset: Uint8Array | null = null;
    try {
      subset = await runSubset(hb, sfnt.data, t.gids, t.unicodes, t.simple);
    } catch {
      subset = null;
    }
    if (!subset || subset.length >= sfnt.data.length) continue;
    const sub = readSfnt(subset);
    if (!sub || !sameGlyphs(sfnt, sub, t.gids)) continue;
    let routesOk = true;
    for (const { route, expected } of t.routes) {
      const got = route(sub);
      // A route that existed must give the same glyphs; a route that vanished is not allowed.
      if (expected.length && (got.length !== expected.length || got.some((g, i) => g !== expected[i]))) { routesOk = false; break; }
    }
    if (!routesOk) continue;
    const dict = ctx.obj({ Length1: subset.length });
    ctx.assign(t.fileRef, PDFRawStream.of(dict, subset));
    bytesSaved += t.file.contents.length;
    fontsSubset++;
    // Tag the font names as subsets.
    const name = nameOf(t.descriptor.get(N('FontName')));
    if (name && !/^[A-Z]{6}\+/.test(name)) {
      const tagged = `${subsetTag(t.fileRef.objectNumber * 7919 + subset.length)}+${name}`;
      t.descriptor.set(N('FontName'), N(tagged));
      for (const { dict: f } of t.fonts) {
        f.set(N('BaseFont'), N(tagged));
        const desc = lookup(doc, f.get(N('DescendantFonts')));
        const d0 = desc instanceof PDFArray ? lookup(doc, desc.get(0)) : undefined;
        if (d0 instanceof PDFDict) d0.set(N('BaseFont'), N(tagged));
      }
    }
    // Trim per-glyph tables to the codes shown.
    for (const { ref: fRef, dict: f } of t.fonts) {
      const u = use.get(fRef);
      if (!u) continue;
      if (nameOf(f.get(N('Subtype'))) === 'Type0') {
        const desc = lookup(doc, f.get(N('DescendantFonts')));
        const d0 = desc instanceof PDFArray ? lookup(doc, desc.get(0)) : undefined;
        if (d0 instanceof PDFDict) pruneW(doc, d0, u.codes);
      }
      pruneToUnicode(doc, f, u.codes, u.twoByte);
    }
  }
  return { fontsSubset, bytesSaved };
}
