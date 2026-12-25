import * as pdfjsLib from 'pdfjs-dist';
import type { PDFPageProxy } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';

type Matrix = number[];
interface Point { x: number; y: number }
interface PlacedGlyph { drawn: string; text: string; start: Point; end: Point }
interface FontInfo { fontMatrix?: number[]; vertical?: boolean }
interface GlyphInfo { unicode: string; width: number; isSpace: boolean; vmetric?: number[] }
interface TextState {
  matrix: Matrix; font: FontInfo; size: number; charSpace: number; wordSpace: number; stretch: number; leading: number; rise: number;
}
export interface TextMatch { text: string; corners: Point[] }

const { transform: multiply, applyTransform } = pdfjsLib.Util;
const UNTURNED: Matrix = [1, 0, 0, 1, 0, 0];
const withoutSpaces = (text: string) => pdfjsLib.normalizeUnicode(text).replace(/\s+/g, '');

function pointIn(matrix: Matrix, x: number, y: number): Point {
  const [left, top] = applyTransform([x, y], matrix);
  return { x: left, y: top };
}

async function placedGlyphs(page: PDFPageProxy): Promise<PlacedGlyph[]> {
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: pdfjsLib.AnnotationMode.DISABLE });
  const { OPS } = pdfjsLib;
  const glyphs: PlacedGlyph[] = [];
  const saved: TextState[] = [];
  let state: TextState = { matrix: UNTURNED, font: {}, size: 0, charSpace: 0, wordSpace: 0, stretch: 1, leading: 0, rise: 0 };
  let textMatrix = UNTURNED;
  let line: Point = { x: 0, y: 0 };
  let pen: Point = { x: 0, y: 0 };

  const names = new Set<string>();
  fnArray.forEach((operation, index) => {
    if (operation === OPS.setFont) names.add(argsArray[index][0]);
    if (operation === OPS.setGState) for (const [key, value] of argsArray[index][0]) if (key === 'Font') names.add(value[0]);
  });
  const fonts = new Map(await Promise.all([...names].map(async (name): Promise<[string, FontInfo]> =>
    [name, await new Promise<FontInfo>((resolve) => { page.commonObjs.get(name, resolve); })])));
  const fontNamed = (name: string) => fonts.get(name) ?? {};
  const moveLine = (x: number, y: number) => {
    line = { x: line.x + x, y: line.y + y };
    pen = { ...line };
  };
  const show = (parts: Array<GlyphInfo | number | null>) => {
    const { font, size, charSpace, wordSpace, stretch, rise } = state;
    const toPage = multiply(state.matrix, textMatrix);
    const unit = size * (font.fontMatrix?.[0] ?? 0.001);
    for (const part of parts) {
      if (part === null) continue;
      let advance: number;
      if (typeof part === 'number') {
        advance = (-part * size) / 1000;
      } else {
        const width = font.vertical ? (part.vmetric?.[0] ?? -1000) : part.width;
        advance = width * unit + charSpace + (part.isSpace ? wordSpace : 0);
      }
      const next = font.vertical ? { x: pen.x, y: pen.y + advance } : { x: pen.x + advance * stretch, y: pen.y };
      if (typeof part !== 'number') {
        glyphs.push({ drawn: part.unicode, text: withoutSpaces(part.unicode), start: pointIn(toPage, pen.x, pen.y + rise), end: pointIn(toPage, next.x, next.y + rise) });
      }
      pen = next;
    }
  };

  fnArray.forEach((operation, index) => {
    const args = argsArray[index];
    switch (operation) {
      case OPS.save:
      case OPS.beginGroup:
        saved.push({ ...state });
        break;
      case OPS.paintFormXObjectBegin:
        saved.push({ ...state });
        if (args[0]) state.matrix = multiply(state.matrix, Array.from(args[0] as number[]));
        break;
      case OPS.restore:
      case OPS.endGroup:
      case OPS.paintFormXObjectEnd:
        state = saved.pop() ?? state;
        break;
      case OPS.transform:
        state.matrix = multiply(state.matrix, args);
        break;
      case OPS.beginText:
        textMatrix = UNTURNED;
        line = { x: 0, y: 0 };
        pen = { x: 0, y: 0 };
        break;
      case OPS.setTextMatrix:
        textMatrix = args.length === 6 ? args : Array.from(args[0] as number[]);
        line = { x: 0, y: 0 };
        pen = { x: 0, y: 0 };
        break;
      case OPS.setFont:
        state.font = fontNamed(args[0]);
        state.size = args[1];
        break;
      case OPS.setGState:
        for (const [key, value] of args[0] as Array<[string, [string, number]]>) {
          if (key === 'Font') {
            state.font = fontNamed(value[0]);
            state.size = value[1];
          }
        }
        break;
      case OPS.setCharSpacing:
        state.charSpace = args[0];
        break;
      case OPS.setWordSpacing:
        state.wordSpace = args[0];
        break;
      case OPS.setHScale:
        state.stretch = args[0] / 100;
        break;
      case OPS.setLeading:
        state.leading = -args[0];
        break;
      case OPS.setTextRise:
        state.rise = args[0];
        break;
      case OPS.moveText:
        moveLine(args[0], args[1]);
        break;
      case OPS.setLeadingMoveText:
        state.leading = args[1];
        moveLine(args[0], args[1]);
        break;
      case OPS.nextLine:
        moveLine(0, state.leading);
        break;
      case OPS.showText:
        show(args[0]);
        break;
    }
  });
  return glyphs;
}

interface RunFrame { origin: Point; along: Point; up: Point; size: number; length: number }

function frameOf(item: TextItem, vertical: boolean): RunFrame {
  const [a, b, c, d, x, y] = item.transform as number[];
  const size = Math.hypot(c, d) || item.height || 11;
  const width = Math.hypot(a, b) || 1;
  const height = Math.hypot(c, d) || 1;
  const right = { x: a / width, y: b / width };
  const up = { x: c / height, y: d / height };
  return vertical
    ? { origin: { x, y }, along: { x: -up.x, y: -up.y }, up: right, size, length: item.height }
    : { origin: { x, y }, along: right, up, size, length: item.width };
}

const distance = ({ origin }: RunFrame, axis: Point, point: Point) => (point.x - origin.x) * axis.x + (point.y - origin.y) * axis.y;

function spanOf(item: TextItem, frame: RunFrame, glyphs: PlacedGlyph[], from: number, to: number): [number, number] {
  const whole: [number, number] = [Math.min(0, frame.length), Math.max(0, frame.length)];
  const wanted = withoutSpaces(item.str);
  const first = withoutSpaces(item.str.slice(0, from)).length;
  const last = first + withoutSpaces(item.str.slice(from, to)).length;
  const slack = frame.size * 0.3;
  const spans: Array<[number, number]> = [];
  let read = 0;
  for (const { text, start, end } of glyphs) {
    if (!text || read >= wanted.length || !wanted.startsWith(text, read)) continue;
    const begin = distance(frame, frame.along, start);
    if (begin < whole[0] - slack || begin > whole[1] + slack || Math.abs(distance(frame, frame.up, start)) > slack) continue;
    const finish = distance(frame, frame.along, end);
    for (let n = 0; n < text.length; n++) spans.push([Math.min(begin, finish), Math.max(begin, finish)]);
    read += text.length;
  }
  const inOrder = spans.every(([begin], index) => index === 0 || begin >= spans[index - 1][0] - slack);
  const reachesTheEnd = Math.abs(whole[1] - Math.max(0, ...spans.map(([, finish]) => finish))) < slack * 2;
  if (read !== wanted.length || !inOrder || !reachesTheEnd || first === last) return whole;
  const chosen = spans.slice(first, last);
  return [Math.min(...chosen.map(([begin]) => begin)), Math.max(...chosen.map(([, finish]) => finish))];
}

export async function findTextOnPage(page: PDFPageProxy, query: string, caseSensitive: boolean): Promise<TextMatch[]> {
  const content = await page.getTextContent();
  const items = content.items.filter((item): item is TextItem => 'str' in item);
  const starts: number[] = [];
  let pageText = '';
  for (const item of items) {
    starts.push(pageText.length);
    pageText += item.str + (item.hasEOL ? '\n' : '');
  }
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const flags = caseSensitive ? 'gu' : 'giu';
  const letters = (word: string) => Array.from(word, (letter) => letter.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'));
  const found = [...pageText.matchAll(new RegExp(letters(words.join('')).join('\\s*'), flags))];
  if (found.length === 0) return [];

  const glyphs = await placedGlyphs(page);
  const asTyped = new RegExp(`^${words.map((word) => letters(word).join('')).join('\\s+')}$`, flags.replace('g', ''));
  const asDrawn = new RegExp(words.map((word) => letters(word).join('')).join('\\s*'), flags.replace('g', ''));
  const drawnText = pdfjsLib.normalizeUnicode(glyphs.map(({ drawn }) => drawn).join(''));
  const spacesAreGaps = asDrawn.test(drawnText);
  const matches: TextMatch[] = [];
  for (const { index, 0: text } of found) {
    if (!asTyped.test(text) && !spacesAreGaps) continue;
    items.forEach((item, n) => {
      const from = Math.max(0, index - starts[n]);
      const to = Math.min(item.str.length, index + text.length - starts[n]);
      if (from >= to || !item.str.slice(from, to).trim()) return;
      const style = content.styles[item.fontName];
      const vertical = Boolean(style?.vertical);
      const frame = frameOf(item, vertical);
      const [begin, end] = spanOf(item, frame, glyphs, from, to);
      const above = frame.size * (vertical ? 0.6 : Math.min(1.1, Math.max(0.95, style?.ascent || 0)));
      const below = frame.size * (vertical ? 0.6 : Math.min(0.4, Math.max(0.28, -(style?.descent || 0))));
      const corner = (length: number, height: number) => ({
        x: frame.origin.x + frame.along.x * length + frame.up.x * height,
        y: frame.origin.y + frame.along.y * length + frame.up.y * height
      });
      matches.push({ text: item.str.slice(from, to), corners: [corner(begin, -below), corner(end, -below), corner(end, above), corner(begin, above)] });
    });
  }
  return matches;
}
