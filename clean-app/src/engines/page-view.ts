import { concatTransformationMatrix, popGraphicsState, pushGraphicsState, type PDFDocument, type PDFEmbeddedPage, type PDFPage } from 'pdf-lib';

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

export function drawAsSeen(page: PDFPage, draw: (view: PageView) => void): void {
  const view = viewOf(page);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...fromSeenToPage(view)));
  draw(view);
  page.pushOperators(popGraphicsState());
}

export async function embedAsSeen(out: PDFDocument, page: PDFPage) {
  const view = viewOf(page);
  const content: PDFEmbeddedPage = await out.embedPage(page, view.edges, fromPageToSeen(view));
  return {
    width: view.width,
    height: view.height,
    drawOn: (target: PDFPage, place: { x: number; y: number; width: number; height: number }) =>
      target.drawPage(content, { x: place.x, y: place.y, xScale: place.width / view.width, yScale: place.height / view.height })
  };
}
