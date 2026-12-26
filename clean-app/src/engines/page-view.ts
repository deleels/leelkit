import {
  PDFArray, PDFDict, PDFName, PDFNumber, PDFStream, concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState, type PDFDocument, type PDFEmbeddedPage, type PDFPage
} from 'pdf-lib';

type Matrix = [number, number, number, number, number, number];

interface Edges {
  left: number;
  bottom: number;
  right: number;
  top: number;
}

export interface PageView {
  width: number;
  height: number;
  turned: 0 | 90 | 180 | 270;
  edges: Edges;
}

function edgesOf({ x, y, width, height }: { x: number; y: number; width: number; height: number }): Edges {
  return { left: Math.min(x, x + width), bottom: Math.min(y, y + height), right: Math.max(x, x + width), top: Math.max(y, y + height) };
}

export function viewOf(page: PDFPage): PageView {
  const [paper, visible] = [edgesOf(page.getMediaBox()), edgesOf(page.getCropBox())];
  const shared = {
    left: Math.max(paper.left, visible.left),
    bottom: Math.max(paper.bottom, visible.bottom),
    right: Math.min(paper.right, visible.right),
    top: Math.min(paper.top, visible.top)
  };
  const edges = shared.right > shared.left && shared.top > shared.bottom ? shared : paper;
  const [across, up] = [edges.right - edges.left, edges.top - edges.bottom];
  const turned = (((Math.round(page.getRotation().angle / 90) * 90) % 360 + 360) % 360) as PageView['turned'];
  const sideways = turned === 90 || turned === 270;
  return { width: sideways ? up : across, height: sideways ? across : up, turned, edges };
}

function fromSeenToPage({ turned, edges: { left, bottom, right, top } }: PageView): Matrix {
  if (turned === 90) return [0, 1, -1, 0, right, bottom];
  if (turned === 180) return [-1, 0, 0, -1, right, top];
  if (turned === 270) return [0, -1, 1, 0, left, top];
  return [1, 0, 0, 1, left, bottom];
}

function fromPageToSeen({ turned, edges: { left, bottom, right, top } }: PageView): Matrix {
  if (turned === 90) return [0, -1, 1, 0, -bottom, right];
  if (turned === 180) return [-1, 0, 0, -1, right, top];
  if (turned === 270) return [0, 1, -1, 0, top, -left];
  return [1, 0, 0, 1, -left, -bottom];
}

export function seenBoxOnPage(view: PageView, box: { x: number; y: number; width: number; height: number }) {
  const [a, b, c, d, e, f] = fromSeenToPage(view);
  const corner = (x: number, y: number) => ({ x: a * x + c * y + e, y: b * x + d * y + f });
  const [start, end] = [corner(box.x, box.y), corner(box.x + box.width, box.y + box.height)];
  return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) };
}

export function separatePage({ node }: Pick<PDFPage, 'node'>): void {
  for (const key of ['Contents', 'Annots']) {
    const list = node.lookup(PDFName.of(key));
    if (list instanceof PDFArray) node.set(PDFName.of(key), list.clone());
  }
  const resources = node.Resources()?.clone();
  if (!resources) return;
  node.set(PDFName.of('Resources'), resources);
  for (const key of ['Font', 'XObject', 'ExtGState']) {
    const part = resources.lookup(PDFName.of(key));
    if (part instanceof PDFDict) resources.set(PDFName.of(key), part.clone());
  }
}

export function drawAsSeen(page: PDFPage, draw: (view: PageView) => void): void {
  separatePage(page);
  const view = viewOf(page);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...fromSeenToPage(view)));
  draw(view);
  page.pushOperators(popGraphicsState());
}

const HIDDEN_FLAGS = 2 | 32;

function numbersIn(dict: PDFDict, key: string, count: number): number[] | null {
  const list = dict.lookup(PDFName.of(key));
  if (!(list instanceof PDFArray) || list.size() !== count) return null;
  const numbers = list.asArray().map((_, n) => list.lookup(n));
  return numbers.every((entry) => entry instanceof PDFNumber) ? numbers.map((entry) => (entry as PDFNumber).asNumber()) : null;
}

function lookOf(note: PDFDict): PDFStream | null {
  const looks = note.lookup(PDFName.of('AP'));
  const normal = looks instanceof PDFDict ? looks.lookup(PDFName.of('N')) : undefined;
  const state = note.lookup(PDFName.of('AS'));
  const look = normal instanceof PDFDict && state instanceof PDFName ? normal.lookup(state) : normal;
  return look instanceof PDFStream ? look : null;
}

export function drawNotes(page: PDFPage, isWanted: (note: PDFDict) => boolean = () => true): void {
  const { node } = page;
  const { context } = node;
  for (const entry of node.Annots()?.asArray() ?? []) {
    const note = context.lookup(entry);
    if (!(note instanceof PDFDict) || note.lookup(PDFName.of('Subtype')) === PDFName.of('Popup') || !isWanted(note)) continue;
    const flags = note.lookup(PDFName.of('F'));
    if (flags instanceof PDFNumber && flags.asNumber() & HIDDEN_FLAGS) continue;
    const look = lookOf(note);
    const rect = numbersIn(note, 'Rect', 4);
    const box = look && numbersIn(look.dict, 'BBox', 4);
    if (!look || !rect || !box) continue;
    const [a, b, c, d, e, f] = numbersIn(look.dict, 'Matrix', 6) ?? [1, 0, 0, 1, 0, 0];
    const corners = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
    const [left, bottom] = [0, 1].map((axis) => Math.min(...corners.map((corner) => corner[axis])));
    const [width, height] = [Math.max(...corners.map(([x]) => x)) - left, Math.max(...corners.map(([, y]) => y)) - bottom];
    if (!width || !height) continue;
    const [across, up] = [Math.abs(rect[2] - rect[0]) / width, Math.abs(rect[3] - rect[1]) / height];
    look.dict.set(PDFName.of('Type'), PDFName.of('XObject'));
    look.dict.set(PDFName.of('Subtype'), PDFName.of('Form'));
    const drawing = node.newXObject('Note', context.getObjectRef(look) ?? context.register(look));
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(across, 0, 0, up, Math.min(rect[0], rect[2]) - left * across, Math.min(rect[1], rect[3]) - bottom * up),
      drawObject(drawing),
      popGraphicsState()
    );
  }
}

export async function embedAsSeen(out: PDFDocument, page: PDFPage) {
  separatePage(page);
  page.pushOperators(pushGraphicsState(), popGraphicsState());
  drawNotes(page);
  page.node.delete(PDFName.of('Annots'));
  const view = viewOf(page);
  const content: PDFEmbeddedPage = await out.embedPage(page, view.edges, fromPageToSeen(view));
  return {
    width: view.width,
    height: view.height,
    drawOn: (target: PDFPage, place: { x: number; y: number; width: number; height: number }) =>
      target.drawPage(content, { x: place.x, y: place.y, xScale: place.width / view.width, yScale: place.height / view.height })
  };
}
