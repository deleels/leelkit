import {
  PDFArray, PDFDict, PDFName, PDFNumber, PDFObjectCopier, PDFRawStream, PDFRef, PDFStream, PDFString, PDFHexString, decodePDFRawStream, type PDFContext, type PDFDocument, type PDFObject, type PDFPage
} from 'pdf-lib';
import { savePdf } from './open-pdf';
import { separatePage } from './page-view';
import { undoPngPredictor } from './pdf-compress/predictor';

const name = (text: string) => PDFName.of(text);
const PAGE_EXTRAS = ['PieceInfo', 'Thumb', 'B', 'AF', 'AA', 'Metadata'];
const NOTE_LINKS = ['Parent', 'P', 'Popup', 'IRT', 'Dest', 'AA', 'PA', 'Kids'];
const FIELD_PARTS = ['FT', 'Ff', 'V', 'DV', 'DA', 'Q', 'Opt', 'MaxLen'];
const NAMED_PARTS = ['XObject', 'Pattern', 'ExtGState', 'Font', 'Shading', 'ColorSpace', 'Properties'];
const USED_WITHOUT_NAME = ['DefaultGray', 'DefaultRGB', 'DefaultCMYK'].map(name);
const HIDDEN_LAYER = name('LeelKitHidden');

function dictOf(object: PDFObject | undefined): PDFDict | undefined {
  if (object instanceof PDFDict) return object;
  return object instanceof PDFStream ? object.dict : undefined;
}

const listOf = (object: PDFObject | undefined) => (object instanceof PDFArray ? object.asArray() : []);

export function contentOf(stream: PDFRawStream): Uint8Array | null {
  const content = decodePDFRawStream(stream).decode();
  const [filter, settings] = ['Filter', 'DecodeParms'].map((key) => stream.dict.lookup(name(key)));
  const inList = settings instanceof PDFArray;
  const steps = (inList ? settings.asArray().map((entry) => stream.dict.context.lookup(entry)) : [settings]).map(dictOf);
  const numberIn = (step: PDFDict | undefined, key: string, usual: number) => {
    const value = step?.lookup(name(key));
    return value instanceof PDFNumber ? value.asNumber() : usual;
  };
  const at = steps.findIndex((step) => numberIn(step, 'Predictor', 1) > 1);
  if (at < 0) return content;
  const filters = filter instanceof PDFArray ? filter.asArray().map((entry) => stream.dict.context.lookup(entry)) : [filter];
  const isLastStep = inList === filter instanceof PDFArray && at === filters.length - 1 && [name('FlateDecode'), name('LZWDecode')].some((kind) => kind === filters[at]);
  const [colors, columns] = [numberIn(steps[at], 'Colors', 1), numberIn(steps[at], 'Columns', 1)];
  const isReadable = numberIn(steps[at], 'Predictor', 1) >= 10 && numberIn(steps[at], 'BitsPerComponent', 8) === 8 && [colors, columns].every((value) => Number.isInteger(value) && value > 0);
  if (!isLastStep || !isReadable) return null;
  const step = Math.min(colors, content.length + 1);
  const across = Math.min(columns, Math.ceil(content.length / step) + 1);
  const row = step * across + 1;
  const rows = Math.ceil(content.length / row);
  const whole = new Uint8Array(rows * row);
  whole.set(content);
  return undoPngPredictor(whole, step, across)?.subarray(0, content.length - rows) ?? null;
}

const namesOfStream = new WeakMap<PDFRawStream, PDFName[] | null>();

function readNames(stream: PDFRawStream): PDFName[] | null {
  const text: string[] = [];
  try {
    const bytes = contentOf(stream);
    if (!bytes) return null;
    for (let at = 0; at < bytes.length; at += 8192) text.push(String.fromCharCode(...bytes.subarray(at, at + 8192)));
  } catch {
    return null;
  }
  return [...text.join('').replaceAll('\0', ' ').matchAll(/\/([^\t\n\f\r /<>[\](){}%]*)/g)].map(([, found]) => name(found));
}

function namesIn(streams: PDFObject[]): Set<PDFName> | null {
  const all = new Set<PDFName>();
  for (const stream of streams) {
    if (!(stream instanceof PDFRawStream)) return null;
    if (!namesOfStream.has(stream)) namesOfStream.set(stream, readNames(stream));
    const names = namesOfStream.get(stream);
    if (!names) return null;
    for (const each of names) all.add(each);
  }
  return all;
}

function innerStreams(context: PDFContext, value: PDFDict | undefined): PDFObject[] {
  if (value?.lookup(name('Subtype')) !== name('Type3') || value.lookup(name('Resources'))) return [];
  return (dictOf(value.lookup(name('CharProcs')))?.values() ?? []).map((entry) => context.lookup(entry)!);
}

function drawingsIn(value: PDFObject | undefined): PDFStream[] {
  if (value instanceof PDFStream) return value.dict.lookup(name('Subtype')) === name('Form') || value.dict.has(name('PatternType')) ? [value] : [];
  const mask = dictOf(dictOf(value)?.lookup(name('SMask')))?.lookup(name('G'));
  return mask instanceof PDFStream ? [mask] : [];
}

type Borrowed = Map<PDFObject, PDFName[]>;

function onlyUsed(context: PDFContext, streams: PDFObject[], resources: PDFDict, visited: Borrowed, extra: PDFName[] = []): { used: PDFDict; borrowed: PDFName[] } {
  const names = namesIn(streams);
  if (!names) return { used: resources, borrowed: [] };
  const waiting = [...names, ...extra, ...USED_WITHOUT_NAME];
  const done = new Set<PDFName>();
  const borrowed: PDFName[] = [];
  const result = context.obj({});
  for (const [key, value] of resources.entries()) result.set(key, value);
  const parts = NAMED_PARTS.flatMap((part) => {
    const from = dictOf(resources.lookup(name(part)));
    if (!from) return [];
    const kept = context.obj({});
    result.set(name(part), kept);
    return [{ from, kept }];
  });
  for (let key = waiting.pop(); key; key = waiting.pop()) {
    if (done.has(key)) continue;
    done.add(key);
    const holders = parts.filter(({ from }) => from.has(key));
    if (holders.length === 0) borrowed.push(key);
    for (const { from, kept } of holders) {
      const value = from.get(key)!;
      kept.set(key, value);
      const object = context.lookup(value);
      const inside = innerStreams(context, dictOf(object));
      for (const drawing of drawingsIn(object)) {
        if (drawing.dict.lookup(name('Resources'))) waiting.push(...trimDrawing(context, drawing, visited));
        else inside.push(drawing);
      }
      const more = namesIn(inside);
      if (!more) return { used: resources, borrowed: [] };
      waiting.push(...more);
    }
  }
  return { used: result, borrowed };
}

function trimDrawing(context: PDFContext, drawing: PDFStream, visited: Borrowed): PDFName[] {
  const known = visited.get(drawing);
  if (known) return known;
  visited.set(drawing, []);
  const resources = dictOf(drawing.dict.lookup(name('Resources')));
  const { used, borrowed } = onlyUsed(context, [drawing], resources ?? context.obj({}), visited);
  if (resources) drawing.dict.set(name('Resources'), used);
  visited.set(drawing, borrowed);
  return borrowed;
}

function trimPage({ node }: PDFPage): void {
  const { context } = node;
  const visited: Borrowed = new Map();
  const borrowed: PDFName[] = [];
  for (const entry of node.Annots()?.asArray() ?? []) {
    const looks = dictOf(dictOf(context.lookup(entry))?.lookup(name('AP')))?.values() ?? [];
    for (const look of looks.map((ref) => context.lookup(ref))) {
      const drawings = look instanceof PDFStream ? [look] : (dictOf(look)?.values() ?? []).map((ref) => context.lookup(ref));
      for (const drawing of drawings) if (drawing instanceof PDFStream) borrowed.push(...trimDrawing(context, drawing, visited));
    }
  }
  const contents = node.Contents();
  const streams = (contents instanceof PDFArray ? contents.asArray().map((entry) => context.lookup(entry)) : [contents]).filter((stream): stream is PDFStream => stream instanceof PDFStream);
  const resources = node.Resources();
  if (resources) node.set(name('Resources'), onlyUsed(context, streams, resources, visited, borrowed).used);
}

function standAlone(field: PDFDict): void {
  const names: string[] = [];
  let level: PDFDict | undefined = field;
  for (let steps = 0; level && steps < 50; steps++) {
    const part = level.lookup(name('T'));
    if (part instanceof PDFString || part instanceof PDFHexString) names.unshift(part.decodeText());
    for (const key of FIELD_PARTS) {
      const value = level.get(name(key));
      if (value && !field.has(name(key))) field.set(name(key), value);
    }
    level = dictOf(level.lookup(name('Parent')));
  }
  if (names.length > 0) field.set(name('T'), PDFHexString.fromText(names.join('_')));
}

function cutTies(page: PDFPage): void {
  const { node } = page;
  const { context } = node;
  for (const extra of PAGE_EXTRAS) node.delete(name(extra));
  trimPage(page);
  for (const entry of node.Annots()?.asArray() ?? []) {
    const note = dictOf(context.lookup(entry));
    if (!note) continue;
    if (note.lookup(name('Subtype')) === name('Widget')) standAlone(note);
    for (const link of NOTE_LINKS) note.delete(name(link));
    const action = dictOf(note.lookup(name('A')));
    if (action && action.lookup(name('S')) !== name('URI')) note.delete(name('A'));
    action?.delete(name('Next'));
  }
}

export function markHiddenLayers(source: PDFDocument): void {
  const layers = dictOf(source.catalog.lookup(name('OCProperties')));
  const settings = dictOf(layers?.lookup(name('D')));
  if (!layers || !settings) return;
  const shown = new Set(listOf(settings.lookup(name('ON'))));
  const hidden = settings.lookup(name('BaseState')) === name('OFF')
    ? listOf(layers.lookup(name('OCGs'))).filter((layer) => !shown.has(layer))
    : listOf(settings.lookup(name('OFF')));
  for (const layer of hidden) dictOf(source.context.lookup(layer))?.set(HIDDEN_LAYER, source.context.obj(true));
}

const notesOf = (doc: PDFDocument) => doc.getPages().flatMap(({ node }) => node.Annots()?.asArray() ?? []);

function topOf(context: PDFContext, entry: PDFObject): PDFObject {
  let top = entry;
  for (let steps = 0; steps < 50; steps++) {
    const parent = dictOf(context.lookup(top))?.get(name('Parent'));
    if (!dictOf(context.lookup(parent))) break;
    top = parent!;
  }
  return top;
}

export function keepLayersAndFields(out: PDFDocument, sources: PDFDocument[]): void {
  const { context } = out;
  const layers = context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFDict && object.get(name('Type')) === name('OCG'));
  if (layers.length > 0) {
    const hidden = layers.filter(([, layer]) => (layer as PDFDict).delete(HIDDEN_LAYER)).map(([ref]) => ref);
    out.catalog.set(name('OCProperties'), context.obj({ OCGs: layers.map(([ref]) => ref), D: { Order: layers.map(([ref]) => ref), OFF: hidden } }));
  }
  const fields = [...new Set(notesOf(out).filter((entry) => dictOf(context.lookup(entry))?.lookup(name('Subtype')) === name('Widget')).map((entry) => topOf(context, entry)))];
  if (fields.length === 0 || out.catalog.has(name('AcroForm'))) return;
  const form = context.obj({ Fields: fields });
  const fonts = context.obj({});
  for (const source of sources) {
    const original = dictOf(source.catalog.lookup(name('AcroForm')));
    const known = dictOf(dictOf(original?.lookup(name('DR')))?.lookup(name('Font')));
    const copier = PDFObjectCopier.for(source.context, context);
    for (const [key, font] of known?.entries() ?? []) if (!fonts.has(key)) fonts.set(key, copier.copy(font));
    const look = original?.lookup(name('DA'));
    if (!form.has(name('DA')) && (look instanceof PDFString || look instanceof PDFHexString)) form.set(name('DA'), look.clone());
  }
  form.set(name('DR'), context.obj({ Font: fonts }));
  out.catalog.set(name('AcroForm'), context.register(form));
}

export async function copyPageAlone(out: PDFDocument, source: PDFDocument, index: number): Promise<PDFPage> {
  cutTies(source.getPage(index));
  const [copied] = await out.copyPages(source, [index]);
  return out.addPage(copied);
}

function dropFieldsOfOtherPages(doc: PDFDocument): void {
  const { context } = doc;
  const notes = new Set(notesOf(doc));
  const visited = new Set<PDFObject>();
  const isKept = (entry: PDFObject): boolean => {
    const field = dictOf(context.lookup(entry));
    if (!field || visited.has(field)) return false;
    visited.add(field);
    const children = field.lookup(name('Kids'));
    if (!(children instanceof PDFArray)) return notes.has(entry);
    const kept = children.asArray().filter(isKept);
    field.set(name('Kids'), context.obj(kept));
    return kept.length > 0;
  };
  for (const top of new Set([...notes].map((note) => topOf(context, note)))) if (!notes.has(top)) isKept(top);
}

function renameTwins(doc: PDFDocument): void {
  const taken = new Set<string>();
  for (const top of new Set(notesOf(doc).map((note) => topOf(doc.context, note)))) {
    const field = dictOf(doc.context.lookup(top));
    const title = field?.lookup(name('T'));
    if (!field || !(title instanceof PDFString || title instanceof PDFHexString) || !(field.has(name('FT')) || field.has(name('Kids')))) continue;
    const text = title.decodeText();
    let free = text;
    for (let count = 2; taken.has(free); count++) free = `${text}_${count}`;
    taken.add(free);
    if (free !== text) field.set(name('T'), PDFHexString.fromText(free));
  }
}

export async function removeStrayObjects(doc: PDFDocument): Promise<void> {
  await doc.flush();
  const { context } = doc;
  const pages = new Set(doc.getPages().map(({ ref }) => ref));
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (object instanceof PDFDict && object.get(name('Type')) === name('Page') && !pages.has(ref)) context.delete(ref);
  }
  const used = new Set<PDFRef>();
  const waiting: Array<PDFObject | undefined> = Object.values(context.trailerInfo);
  while (waiting.length > 0) {
    const object = waiting.pop();
    if (object instanceof PDFRef) {
      if (used.has(object)) continue;
      used.add(object);
      waiting.push(context.lookup(object));
    } else if (object instanceof PDFArray) {
      waiting.push(...object.asArray());
    } else {
      waiting.push(...(dictOf(object)?.values() ?? []));
    }
  }
  for (const [ref] of context.enumerateIndirectObjects()) if (!used.has(ref)) context.delete(ref);
}

export async function saveOnlyThesePages(doc: PDFDocument, sources: PDFDocument[]): Promise<Uint8Array> {
  for (const page of doc.getPages()) {
    page.node.delete(name('PieceInfo'));
    separatePage(page);
    trimPage(page);
  }
  dropFieldsOfOtherPages(doc);
  renameTwins(doc);
  keepLayersAndFields(doc, sources);
  await removeStrayObjects(doc);
  return savePdf(doc);
}
