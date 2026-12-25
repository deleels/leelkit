import { PDFArray, PDFDict, PDFName, PDFRawStream, PDFRef, PDFStream, decodePDFRawStream, type PDFContext, type PDFDocument, type PDFObject, type PDFPage } from 'pdf-lib';

const name = (text: string) => PDFName.of(text);
const PAGE_EXTRAS = ['PieceInfo', 'Thumb', 'B', 'AF', 'AA', 'Metadata'];
const NOTE_LINKS = ['Parent', 'P', 'Popup', 'IRT', 'Dest', 'AA', 'Kids'];

function dictOf(object: PDFObject | undefined): PDFDict | undefined {
  if (object instanceof PDFDict) return object;
  return object instanceof PDFStream ? object.dict : undefined;
}

function drawnNames(streams: PDFObject[]): Set<string> | null {
  const text: string[] = [];
  for (const stream of streams) {
    if (!(stream instanceof PDFRawStream)) return null;
    try {
      text.push(new TextDecoder('latin1').decode(decodePDFRawStream(stream).decode()));
    } catch {
      return null;
    }
  }
  return new Set([...text.join('\n').matchAll(/\/([^\s/<>[\](){}%]+)\s+Do\b/g)].map(([, found]) => PDFName.of(found).decodeText()));
}

function keepDrawn(context: PDFContext, streams: PDFObject[], resources: PDFDict | undefined, visited: Set<PDFObject>): PDFDict | undefined {
  const pictures = dictOf(context.lookup(resources?.get(name('XObject'))));
  if (!resources || !pictures) return resources;
  const names = drawnNames(streams);
  if (!names) return resources;
  const kept = context.obj({});
  const waiting = [...names];
  for (let text = waiting.pop(); text !== undefined; text = waiting.pop()) {
    const key = name(text);
    const value = pictures.get(key);
    if (!value || kept.has(key)) continue;
    kept.set(key, value);
    const drawing = context.lookup(value);
    if (!(drawing instanceof PDFStream) || drawing.dict.lookup(name('Subtype')) !== name('Form')) continue;
    const own = dictOf(drawing.dict.lookup(name('Resources')));
    if (own) {
      if (visited.has(drawing)) continue;
      visited.add(drawing);
      const smaller = keepDrawn(context, [drawing], own, visited);
      if (smaller) drawing.dict.set(name('Resources'), smaller);
    } else {
      const inside = drawnNames([drawing]);
      if (!inside) return resources;
      waiting.push(...inside);
    }
  }
  const result = context.obj({});
  for (const [key, value] of resources.entries()) result.set(key, value);
  result.set(name('XObject'), kept);
  return result;
}

function keepDrawnPictures({ node }: PDFPage): void {
  const { context } = node;
  const contents = node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((entry) => context.lookup(entry)!) : contents ? [contents] : [];
  const resources = keepDrawn(context, streams, node.Resources(), new Set());
  if (resources) node.set(name('Resources'), resources);
}

function cutTies(page: PDFPage): void {
  const { node } = page;
  const { context } = node;
  for (const extra of PAGE_EXTRAS) node.delete(name(extra));
  keepDrawnPictures(page);
  for (const entry of node.Annots()?.asArray() ?? []) {
    const note = dictOf(context.lookup(entry));
    if (!note) continue;
    for (const link of NOTE_LINKS) note.delete(name(link));
    const action = dictOf(note.lookup(name('A')));
    if (action && action.lookup(name('S')) !== name('URI')) note.delete(name('A'));
    action?.delete(name('Next'));
  }
}

export async function copyPageAlone(out: PDFDocument, source: PDFDocument, index: number): Promise<PDFPage> {
  cutTies(source.getPage(index));
  const [copied] = await out.copyPages(source, [index]);
  return out.addPage(copied);
}

export async function removeStrayObjects(doc: PDFDocument): Promise<void> {
  await doc.flush();
  const { context } = doc;
  const pages = new Set(doc.getPages().map(({ ref }) => ref));
  const notes = new Set(doc.getPages().flatMap(({ node }) => node.Annots()?.asArray() ?? []));
  const keepField = (entry: PDFObject, visited: Set<PDFObject>): boolean => {
    const field = dictOf(context.lookup(entry));
    if (!field || visited.has(field)) return false;
    visited.add(field);
    const children = field.lookup(name('Kids'));
    if (!(children instanceof PDFArray)) return notes.has(entry);
    const kept = children.asArray().filter((child) => keepField(child, visited));
    field.set(name('Kids'), context.obj(kept));
    return kept.length > 0;
  };
  const visited = new Set<PDFObject>();
  for (const note of notes) {
    let top = dictOf(context.lookup(note));
    for (let parent = dictOf(top?.lookup(name('Parent'))), steps = 0; parent && steps < 50; steps++) {
      top = parent;
      parent = dictOf(top.lookup(name('Parent')));
    }
    if (top?.lookup(name('Kids')) instanceof PDFArray) keepField(context.getObjectRef(top) ?? top, visited);
  }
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

export async function saveOnlyThesePages(doc: PDFDocument): Promise<Uint8Array> {
  for (const page of doc.getPages()) {
    page.node.delete(name('PieceInfo'));
    keepDrawnPictures(page);
  }
  await removeStrayObjects(doc);
  return doc.save();
}
