import * as pdfjsLib from 'pdfjs-dist';
import type { PDFPageProxy } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';

type Matrix = number[];
interface Point { x: number; y: number }
interface PlacedGlyph { isSpace: boolean; isSoftHyphen: boolean; text: string; start: Point; end: Point; readonly ink: Point[]; size: number; isInNote: boolean }
interface Drawing { fnArray: number[]; argsArray: unknown[][] }
interface FontInfo { fontMatrix?: number[]; vertical?: boolean; loadedName?: string; name?: string; isType3Font?: boolean; charProcOperatorList?: Record<string, Drawing> }
interface GlyphInfo { unicode: string; width: number; isSpace: boolean; vmetric?: number[]; fontChar: string; accent?: { fontChar: string; offset: { x: number; y: number } }; operatorListId?: string }
type Edges = [left: number, bottom: number, right: number, top: number];
interface TextState {
  matrix: Matrix; font: FontInfo; size: number; charSpace: number; wordSpace: number; stretch: number; leading: number; rise: number; lineWidth: number; mode: number;
}
export interface TextMatch { text: string; corners: Point[] }

const { OPS, Util: { transform: multiply, applyTransform } } = pdfjsLib;
const UNTURNED: Matrix = [1, 0, 0, 1, 0, 0];
const withoutSpaces = (text: string) => pdfjsLib.normalizeUnicode(text).replace(/\s+/g, '');

function remembering(work: (text: string) => string): (text: string) => string {
  const known = new Map<string, string>();
  return (text) => {
    const before = known.get(text);
    if (before !== undefined) return before;
    const result = work(text);
    known.set(text, result);
    return result;
  };
}

function pointIn(matrix: Matrix, x: number, y: number): Point {
  const [left, top] = applyTransform([x, y], matrix);
  return { x: left, y: top };
}

function edgesAround(points: Point[]): Edges | null {
  if (points.length === 0) return null;
  const [across, up] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  return [Math.min(...across), Math.min(...up), Math.max(...across), Math.max(...up)];
}

const cornersOf = ([left, bottom, right, top]: Edges, matrix: Matrix = UNTURNED) =>
  [[left, bottom], [right, bottom], [right, top], [left, top]].map(([x, y]) => pointIn(matrix, x, y));

function pairs(numbers: number[]): Point[] {
  return Array.from({ length: Math.floor(numbers.length / 2) }, (_, n) => ({ x: numbers[n * 2], y: numbers[n * 2 + 1] }));
}

const PATH_NUMBERS = new Map<number, number>([[OPS.moveTo, 2], [OPS.lineTo, 2], [OPS.curveTo, 6], [OPS.curveTo2, 4], [OPS.curveTo3, 4], [OPS.rectangle, 4]]);
const PICTURES = new Set<number>([OPS.paintImageXObject, OPS.paintImageMaskXObject, OPS.paintInlineImageXObject, OPS.paintSolidColorImageMask]);

function edgesOfDrawing({ fnArray, argsArray }: Drawing): Edges | null {
  if (fnArray[0] === OPS.setCharWidthAndBounds) return edgesAround(pairs((argsArray[0] as number[]).slice(2)));
  const points: Point[] = [];
  const saved: Matrix[] = [];
  let matrix = UNTURNED;
  fnArray.forEach((operation, index) => {
    if (operation === OPS.save) saved.push(matrix);
    else if (operation === OPS.restore) matrix = saved.pop() ?? matrix;
    else if (operation === OPS.transform) matrix = multiply(matrix, argsArray[index] as number[]);
    else if (PICTURES.has(operation)) points.push(...cornersOf([0, 0, 1, 1], matrix));
    else if (operation === OPS.constructPath) {
      const [steps, numbers] = argsArray[index] as [number[], number[]];
      let at = 0;
      for (const step of steps) {
        const used = numbers.slice(at, at += PATH_NUMBERS.get(step) ?? 0);
        const placed = step === OPS.rectangle ? [used[0], used[1], used[0] + used[2], used[1] + used[3]] : used;
        points.push(...pairs(placed).map(({ x, y }) => pointIn(matrix, x, y)));
      }
    }
  });
  return edgesAround(points);
}

const STAND_IN_FAMILIES = /^(arial-?black|calibri|century-?gothic|gill-?sans|impact|itcsymbol|lucida|nuptial|segoe)/i;

const outlinesByFile = new WeakMap<object, Map<string, Edges | null>>();

function outlineEdges({ commonObjs }: PDFPageProxy, name: string): Edges | null {
  const known = outlinesByFile.get(commonObjs) ?? new Map<string, Edges | null>();
  outlinesByFile.set(commonObjs, known);
  const measured = known.get(name);
  if (measured !== undefined) return measured;
  if (!commonObjs.has(name)) return null;
  const edges = edgesAround(pairs(((commonObjs.get(name) as string).match(/-?[\d.]+(?:e-?\d+)?/gi) ?? []).map(Number)));
  known.set(name, edges);
  return edges;
}

function inkOf(page: PDFPageProxy, font: FontInfo, glyph: GlyphInfo): Edges[] {
  if (font.isType3Font) {
    const drawing = font.charProcOperatorList?.[glyph.operatorListId ?? ''];
    const edges = drawing && edgesOfDrawing(drawing);
    const seen = edges && edgesAround(cornersOf(edges, font.fontMatrix));
    return seen ? [seen] : [];
  }
  const outline = (char: string, x = 0, y = 0): Edges[] => {
    const edges = outlineEdges(page, `${font.loadedName}_path_${char}`);
    return edges ? [[edges[0] + x, edges[1] + y, edges[2] + x, edges[3] + y]] : [];
  };
  const found = [...outline(glyph.fontChar), ...(glyph.accent ? outline(glyph.accent.fontChar, glyph.accent.offset.x, glyph.accent.offset.y) : [])];
  const isUnmeasured = found.length === 0 && Boolean(glyph.unicode.trim());
  if (isUnmeasured || STAND_IN_FAMILIES.test(font.name ?? '')) found.push([-0.35, -0.5, glyph.width / 1000 + 0.35, 1.3]);
  return found;
}

async function placedGlyphs(page: PDFPageProxy): Promise<PlacedGlyph[]> {
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: pdfjsLib.AnnotationMode.ENABLE });
  const glyphs: PlacedGlyph[] = [];
  const saved: TextState[] = [];
  const fresh: TextState = { matrix: UNTURNED, font: {}, size: 0, charSpace: 0, wordSpace: 0, stretch: 1, leading: 0, rise: 0, lineWidth: 1, mode: 0 };
  let state = { ...fresh };
  let isInNote = false;
  let textMatrix = UNTURNED;
  let line: Point = { x: 0, y: 0 };
  let pen: Point = { x: 0, y: 0 };

  const lettersOf = remembering(withoutSpaces);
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
    const { font, size, charSpace, wordSpace, stretch, rise, lineWidth, mode } = state;
    const toPage = multiply(state.matrix, textMatrix);
    const outlined = mode % 4 === 1 || mode % 4 === 2;
    const spread = outlined ? lineWidth / 2 / (Math.hypot(textMatrix[2], textMatrix[3]) || 1) : 0;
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
        const text = lettersOf(part.unicode);
        const [aside, down] = font.vertical ? [(part.vmetric?.[1] ?? 0) * unit, (part.vmetric?.[2] ?? 0) * unit] : [0, 0];
        const { x, y } = pen;
        const measureInk = () => inkOf(page, font, part).flatMap(([left, bottom, right, top]) => {
          const [from, to] = [x - aside + left * size * stretch, x - aside + right * size * stretch];
          const [low, high] = [y - down + rise + bottom * size, y - down + rise + top * size];
          return cornersOf([Math.min(from, to) - spread, Math.min(low, high) - spread, Math.max(from, to) + spread, Math.max(low, high) + spread], toPage);
        });
        glyphs.push({ isSpace: !part.unicode.trim(), isSoftHyphen: part.unicode === '\u00ad', text, start: pointIn(toPage, x, y + rise), end: pointIn(toPage, next.x, next.y + rise), get ink() { return measureInk(); }, size: Math.abs(size) * Math.hypot(toPage[2], toPage[3]), isInNote });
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
      case OPS.beginAnnotation:
        saved.push({ ...state });
        state = { ...fresh, matrix: multiply(Array.from(args[2] as number[]), Array.from(args[3] as number[])) };
        isInNote = true;
        break;
      case OPS.endAnnotation:
        state = saved.pop() ?? state;
        isInNote = false;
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
          if (key === 'LW') state.lineWidth = Number(value);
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
      case OPS.setLineWidth:
        state.lineWidth = args[0];
        break;
      case OPS.setTextRenderingMode:
        state.mode = args[0];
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

const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;

const ROW_HEIGHT = 10;

function finderFor(glyphs: PlacedGlyph[]): (frame: RunFrame, low: number, high: number, slack: number) => number[] {
  const everyIndex = glyphs.map((_, index) => index);
  const rows = new Map<number, number[]>();
  const unplaced: number[] = [];
  glyphs.forEach(({ start }, index) => {
    if (!Number.isFinite(start.x) || !Number.isFinite(start.y)) return unplaced.push(index);
    const row = Math.floor(start.y / ROW_HEIGHT);
    const others = rows.get(row);
    if (others) others.push(index);
    else rows.set(row, [index]);
  });
  return ({ origin, along, up }, low, high, slack) => {
    const turn = along.x * up.y - along.y * up.x;
    const heights = [low, high].flatMap((length) => [-slack, slack].map((rise) => origin.y + (along.x * rise - up.x * length) / turn));
    const [first, last] = [Math.floor((Math.min(...heights) - 1) / ROW_HEIGHT), Math.floor((Math.max(...heights) + 1) / ROW_HEIGHT)];
    if (Math.abs(turn) < 0.01 || !Number.isSafeInteger(first) || !Number.isSafeInteger(last) || last - first >= rows.size) return everyIndex;
    const near = [...unplaced];
    for (let row = first; row <= last; row++) for (const index of rows.get(row) ?? []) near.push(index);
    return near.sort((a, b) => a - b);
  };
}

function glyphsOf(item: TextItem, frame: RunFrame, glyphs: PlacedGlyph[], near: ReturnType<typeof finderFor>, taken: Set<number>): { all: PlacedGlyph[]; byLetter: number[] | null } {
  const [low, high] = [Math.min(0, frame.length), Math.max(0, frame.length)];
  const wanted = withoutSpaces(item.str);
  const slack = frame.size * 0.3;
  const all: PlacedGlyph[] = [];
  const byLetter: number[] = [];
  let furthest = 0;
  let previous = -Infinity;
  let inOrder = true;
  near(frame, low - slack, high + slack, slack).forEach((index) => {
    const glyph = glyphs[index];
    const begin = distance(frame, frame.along, glyph.start);
    if (!glyph.text || begin < low - slack || begin > high + slack || Math.abs(distance(frame, frame.up, glyph.start)) > slack) return;
    all.push(glyph);
    if (byLetter.length >= wanted.length || taken.has(index) || !wanted.startsWith(glyph.text, byLetter.length)) return;
    const finish = distance(frame, frame.along, glyph.end);
    if (Math.min(begin, finish) < previous - slack) inOrder = false;
    previous = Math.min(begin, finish);
    furthest = Math.max(furthest, begin, finish);
    for (let n = 0; n < glyph.text.length; n++) byLetter.push(index);
  });
  const isSure = byLetter.length === wanted.length && inOrder && Math.abs(high - furthest) < slack * 2 && !RIGHT_TO_LEFT.test(item.str);
  if (isSure) for (const index of byLetter) taken.add(index);
  return { all, byLetter: isSure ? byLetter : null };
}

const SAME_LETTERS: Array<[RegExp, string]> = [
  [/[\u00ad\u2010-\u2015\u2212\ufe58\ufe63\uff0d]/g, '-'],
  [/[\u2018\u2019\u201b\u00b4\u0060]/g, "'"],
  [/[\u201c\u201d]/g, '"'],
  [/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '']
];
const plain = (text: string) => SAME_LETTERS.reduce((result, [from, to]) => result.replace(from, to), text).normalize('NFKD');

const wordsIn = (query: string) => plain(query).trim().split(/\s+/).filter(Boolean);
const letters = (word: string) => Array.from(word, (letter) => letter.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'));

function patternFor(words: string[], caseSensitive: boolean, hyphen = '-'): RegExp {
  const parts = letters(words.join('')).map((letter) => (letter === '-' ? hyphen : letter));
  return new RegExp(parts.join('(?:-?\\s*\\n\\s*|\\s*)'), caseSensitive ? 'gu' : 'giu');
}

async function findNotesOnPage(page: PDFPageProxy, words: string[], caseSensitive: boolean): Promise<TextMatch[]> {
  const pattern = patternFor(words, caseSensitive);
  return (await page.getAnnotations()).flatMap((note) => {
    const texts = [note.fieldValue, note.contentsObj?.str, note.titleObj?.str, note.textContent, note.textContent?.join?.(' ')].flat();
    const found = texts.find((text): text is string => typeof text === 'string' && plain(text).search(pattern) >= 0);
    return found && Array.isArray(note.rect) ? [{ text: found, corners: cornersOf(note.rect as Edges) }] : [];
  });
}

function isInside(point: Point, corners: Point[]): boolean {
  const sides = corners.map((from, n) => {
    const to = corners[(n + 1) % corners.length];
    return ((to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x)) / (Math.hypot(to.x - from.x, to.y - from.y) || 1);
  });
  return sides.every((side) => side >= -0.5) || sides.every((side) => side <= 0.5);
}

function breakBetween(before: PlacedGlyph | undefined, after: PlacedGlyph): string {
  if (!before) return '';
  if (before.isInNote !== after.isInNote) return '\n\n';
  const gap = Math.hypot(after.start.x - before.end.x, after.start.y - before.end.y);
  const size = Math.max(before.size, after.size);
  if (gap < size * 0.25) return '';
  return gap < size * 2 ? ' ' : '\n';
}

function findDrawnText(glyphs: PlacedGlyph[], words: string[], caseSensitive: boolean, known: TextMatch[]): TextMatch[] {
  const owners: number[] = [];
  const plainLetter = remembering(plain);
  let drawnText = '';
  let previous: PlacedGlyph | undefined;
  glyphs.forEach((glyph, index) => {
    const text = breakBetween(previous, glyph) + (glyph.isSpace ? ' ' : plainLetter(glyph.text));
    for (let k = 0; k < text.length; k++) owners.push(index);
    drawnText += text;
    previous = glyph;
  });
  const pattern = new RegExp(words.map((word) => letters(word).join('')).join('\\s*'), caseSensitive ? 'gu' : 'giu');
  return [...drawnText.matchAll(pattern)].flatMap(({ 0: text, index }) => {
    const lines: PlacedGlyph[][] = [];
    for (const glyph of new Set(owners.slice(index, index + text.length))) {
      const last = lines.at(-1)?.at(-1);
      if (last && !breakBetween(last, glyphs[glyph]).includes('\n')) lines.at(-1)!.push(glyphs[glyph]);
      else lines.push([glyphs[glyph]]);
    }
    return lines.flatMap((line) => {
      const ink = line.flatMap((glyph) => glyph.ink);
      const edges = edgesAround([...ink, ...line.flatMap(({ start, end }) => [start, end])]);
      if (!edges || ink.length === 0 || known.some(({ corners }) => ink.every((point) => isInside(point, corners)))) return [];
      const spare = Math.max(...line.map(({ size }) => size)) * 0.1;
      const [left, bottom, right, top] = [edges[0] - spare, edges[1] - spare, edges[2] + spare, edges[3] + spare];
      return [{ text: text.trim(), corners: cornersOf([left, bottom, right, top]) }];
    });
  });
}

export async function findOnPage(page: PDFPageProxy, query: string, caseSensitive: boolean): Promise<TextMatch[]> {
  const words = wordsIn(query);
  if (words.length === 0) return [];
  const glyphs = await placedGlyphs(page);
  const known = [...await findTextOnPage(page, words, caseSensitive, glyphs.filter(({ isInNote }) => !isInNote)), ...await findNotesOnPage(page, words, caseSensitive)];
  return [...known, ...findDrawnText(glyphs, words, caseSensitive, known)];
}

async function findTextOnPage(page: PDFPageProxy, words: string[], caseSensitive: boolean, drawn: PlacedGlyph[]): Promise<TextMatch[]> {
  const content = await page.getTextContent();
  const items = content.items.filter((item): item is TextItem => 'str' in item);
  const places: Array<{ item: number; letter: number }> = [];
  let pageText = '';
  const plainLetter = remembering(plain);
  items.forEach((item, n) => {
    let letter = 0;
    for (const char of item.str) {
      const simple = plainLetter(char);
      for (let k = 0; k < simple.length; k++) places.push({ item: n, letter });
      pageText += simple;
      letter += char.length;
    }
    if (item.hasEOL) {
      places.push({ item: n, letter: item.str.length });
      pageText += '\n';
    }
  });

  const hyphen = drawn.some(({ isSoftHyphen }) => isSoftHyphen) ? '-?' : '-';
  const pattern = patternFor(words, caseSensitive, hyphen);
  const wordEnds = new Set(words.map((_, n) => Array.from(words.slice(0, n + 1).join('')).length));
  const found: Array<[from: number, to: number]> = [];
  for (let match = pattern.exec(pageText); match; match = pattern.exec(pageText)) {
    found.push([match.index, match.index + match[0].length]);
    pattern.lastIndex = match.index + (pageText.codePointAt(match.index)! > 0xffff ? 2 : 1);
  }
  if (found.length === 0) return [];

  const taken = new Set<number>();
  const near = finderFor(drawn);
  const runs = items.map((item) => {
    const vertical = Boolean(content.styles[item.fontName]?.vertical);
    const frame = frameOf(item, vertical);
    return { vertical, frame, ...glyphsOf(item, frame, drawn, near, taken) };
  });
  const glyphAt = (at: number) => {
    const { item, letter } = places[at];
    return runs[item].byLetter?.[withoutSpaces(items[item].str.slice(0, letter)).length];
  };
  const hasSpaceInsideWord = ([from, to]: [number, number]) => {
    let count = 0;
    let previous: number | undefined;
    for (let at = from; at < to; at++) {
      if (/\s/.test(pageText[at]) || (pageText[at] >= '\udc00' && pageText[at] <= '\udfff')) continue;
      const current = glyphAt(at);
      if (count > 0 && !wordEnds.has(count) && previous !== undefined && current !== undefined) {
        const [before, after] = [drawn[previous], drawn[current]];
        const { frame } = runs[places[at].item];
        const [gapStart, gapEnd] = [distance(frame, frame.along, before.end), distance(frame, frame.along, after.start)];
        const isGap = gapEnd - gapStart > frame.size * 0.12 && Math.abs(distance(frame, frame.up, before.end)) < frame.size * 0.3;
        if (isGap && drawn.slice(previous + 1, current).some(({ isSpace }) => isSpace)) return true;
      }
      previous = current;
      count++;
    }
    return false;
  };

  const wanted: Array<[number, number]> = [];
  for (const range of found) {
    if (hasSpaceInsideWord(range)) continue;
    const last = wanted.at(-1);
    if (last && range[0] < last[1]) last[1] = Math.max(last[1], range[1]);
    else wanted.push(range);
  }

  const matches: TextMatch[] = [];
  for (const [start, end] of wanted) {
    const touched = new Map<number, [number, number]>();
    for (let at = start; at < end; at++) {
      const { item, letter } = places[at];
      if (!items[item].str.slice(letter).trim() || /\s/.test(pageText[at])) continue;
      const known = touched.get(item);
      touched.set(item, [known?.[0] ?? letter, letter + String.fromCodePoint(items[item].str.codePointAt(letter)!).length]);
    }
    for (const [n, [from, to]] of touched) {
      const item = items[n];
      const { vertical, frame, all, byLetter } = runs[n];
      const style = content.styles[item.fontName];
      const first = withoutSpaces(item.str.slice(0, from)).length;
      const chosen = byLetter?.slice(first, first + withoutSpaces(item.str.slice(from, to)).length).map((index) => drawn[index]);
      const exact = chosen && chosen.length > 0 ? chosen : null;
      const ends = exact ? exact.flatMap((glyph) => [glyph.start, glyph.end].map((point) => distance(frame, frame.along, point))) : [0, frame.length];
      const ink = (exact ?? all).flatMap((glyph) => glyph.ink);
      const along = [...ends, ...ink.map((point) => distance(frame, frame.along, point))];
      const height = [
        frame.size * (vertical ? 0.6 : Math.min(1.1, Math.max(0.95, style?.ascent || 0))),
        -frame.size * (vertical ? 0.6 : Math.min(0.4, Math.max(0.28, -(style?.descent || 0)))),
        ...ink.map((point) => distance(frame, frame.up, point))
      ];
      const corner = (length: number, up: number) => ({
        x: frame.origin.x + frame.along.x * length + frame.up.x * up,
        y: frame.origin.y + frame.along.y * length + frame.up.y * up
      });
      const [left, right, below, above] = [Math.min(...along), Math.max(...along), Math.min(...height), Math.max(...height)];
      matches.push({ text: item.str.slice(from, to), corners: [corner(left, below), corner(right, below), corner(right, above), corner(left, above)] });
    }
  }
  return matches;
}
