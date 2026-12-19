import { encodePdfString } from './bytes';

// Content stream optimizer. Every rewrite here is exact: the page draws the same
// operations with the same values, so rendering and text extraction do not change.
//   - strings use the shorter of literal and hex form,
//   - numbers lose redundant zeros and signs,
//   - separators shrink to the minimum,
//   - single-string TJ becomes Tj, adjacent text-show operators merge,
//   - absolute text positioning (1 0 0 1 x y Tm) becomes relative Td when shorter,
//   - state operators that repeat the current value are dropped,
//   - empty q/Q and BT/ET pairs are dropped.

export type Token =
  | { t: 'num'; s: string }
  | { t: 'name'; s: string }
  | { t: 'str'; b: Uint8Array }
  | { t: 'kw'; s: string }
  | { t: 'arr'; items: Token[] }
  | { t: 'dict'; items: Token[] };

export interface Op {
  op: string;
  args: Token[];
  /** Raw bytes for an inline image (BI ... EI), written back unchanged. */
  raw?: Uint8Array;
}

const isWs = (c: number) => c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09 || c === 0x0c || c === 0x00;
const isDelim = (c: number) => c === 0x28 || c === 0x29 || c === 0x3c || c === 0x3e || c === 0x5b || c === 0x5d || c === 0x7b || c === 0x7d || c === 0x2f || c === 0x25;

export class ContentParseError extends Error {}

/** Canonical exact text for a PDF number token, or null when the token is not a number. */
export function canonicalNumber(tok: string): string | null {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(tok);
  if (!m || (m[2] === '' && (m[3] === undefined || m[3] === ''))) {
    // "-" or "." alone: readers treat these as 0.
    if (tok === '-' || tok === '.' || tok === '+' || tok === '-.' || tok === '+.') return '0';
    return null;
  }
  const sign = m[1] === '-' ? '-' : '';
  const int = m[2].replace(/^0+/, '');
  const frac = (m[3] ?? '').replace(/0+$/, '');
  if (int === '' && frac === '') return '0';
  return sign + int + (frac ? '.' + frac : '');
}

function hexValue(c: number): number {
  if (c >= 0x30 && c <= 0x39) return c - 0x30;
  if (c >= 0x41 && c <= 0x46) return c - 0x37;
  if (c >= 0x61 && c <= 0x66) return c - 0x57;
  return -1;
}

const latin1 = new TextDecoder('latin1');

/** Numbers already in canonical form, which is most of them: no sign of redundant zeros. */
const CANONICAL = /^-?(?:[1-9]\d*)?(?:\.\d*[1-9])?$/;

export function parseContent(data: Uint8Array): Op[] {
  // Tokens are cut from one string. Bytes from 0x80 decode differently there, so tokens with them are read byte by byte.
  const text = latin1.decode(data);
  const token = (from: number, to: number): string => {
    for (let k = from; k < to; k++) if (data[k] > 0x7f) return String.fromCharCode(...data.subarray(from, to));
    return text.slice(from, to);
  };
  const ops: Op[] = [];
  let i = 0;
  const n = data.length;
  let operands: Token[] = [];
  const containers: Array<{ kind: 'arr' | 'dict'; items: Token[] }> = [];

  const pushToken = (tok: Token) => {
    if (containers.length) containers[containers.length - 1].items.push(tok);
    else operands.push(tok);
  };

  const readLiteral = (): Uint8Array => {
    const out: number[] = [];
    let depth = 1;
    i++;
    while (i < n) {
      const c = data[i];
      if (c === 0x5c) {
        const d = data[i + 1];
        i += 2;
        switch (d) {
          case 0x6e: out.push(0x0a); break;
          case 0x72: out.push(0x0d); break;
          case 0x74: out.push(0x09); break;
          case 0x62: out.push(0x08); break;
          case 0x66: out.push(0x0c); break;
          case 0x28: case 0x29: case 0x5c: out.push(d); break;
          case 0x0d: if (data[i] === 0x0a) i++; break; // line continuation
          case 0x0a: break;
          default:
            if (d >= 0x30 && d <= 0x37) {
              let v = d - 0x30;
              for (let k = 0; k < 2 && data[i] >= 0x30 && data[i] <= 0x37; k++) { v = v * 8 + data[i] - 0x30; i++; }
              out.push(v & 0xff);
            } else if (d !== undefined) out.push(d);
        }
        continue;
      }
      if (c === 0x28) depth++;
      else if (c === 0x29) { depth--; if (depth === 0) { i++; break; } }
      if (c === 0x0d) {
        // An end-of-line in a literal string reads as a single LF.
        out.push(0x0a);
        if (data[i + 1] === 0x0a) i++;
        i++;
        continue;
      }
      out.push(c);
      i++;
    }
    if (depth !== 0) throw new ContentParseError('Unterminated string');
    return Uint8Array.from(out);
  };

  const readHex = (): Uint8Array => {
    i++;
    const out: number[] = [];
    let hi = -1;
    while (i < n && data[i] !== 0x3e) {
      const v = hexValue(data[i]);
      i++;
      if (v < 0) { if (!isWs(data[i - 1])) throw new ContentParseError('Bad hex string'); continue; }
      if (hi < 0) hi = v; else { out.push(hi * 16 + v); hi = -1; }
    }
    if (i >= n) throw new ContentParseError('Unterminated hex string');
    i++;
    if (hi >= 0) out.push(hi * 16);
    return Uint8Array.from(out);
  };

  while (i < n) {
    const c = data[i];
    if (isWs(c)) { i++; continue; }
    if (c === 0x25) { while (i < n && data[i] !== 0x0a && data[i] !== 0x0d) i++; continue; }
    if (c === 0x28) { pushToken({ t: 'str', b: readLiteral() }); continue; }
    if (c === 0x3c) {
      if (data[i + 1] === 0x3c) { containers.push({ kind: 'dict', items: [] }); i += 2; continue; }
      pushToken({ t: 'str', b: readHex() });
      continue;
    }
    if (c === 0x3e) {
      if (data[i + 1] !== 0x3e) throw new ContentParseError('Stray >');
      const top = containers.pop();
      if (!top || top.kind !== 'dict') throw new ContentParseError('Unbalanced >>');
      i += 2;
      pushToken({ t: 'dict', items: top.items });
      continue;
    }
    if (c === 0x5b) { containers.push({ kind: 'arr', items: [] }); i++; continue; }
    if (c === 0x5d) {
      const top = containers.pop();
      if (!top || top.kind !== 'arr') throw new ContentParseError('Unbalanced ]');
      i++;
      pushToken({ t: 'arr', items: top.items });
      continue;
    }
    if (c === 0x7b || c === 0x7d) throw new ContentParseError('Braces in content stream');
    if (c === 0x2f) {
      let j = i + 1;
      while (j < n && !isWs(data[j]) && !isDelim(data[j])) j++;
      pushToken({ t: 'name', s: token(i, j) });
      i = j;
      continue;
    }
    let j = i;
    while (j < n && !isWs(data[j]) && !isDelim(data[j])) j++;
    if (j === i) throw new ContentParseError('Unexpected byte');
    const tok = token(i, j);
    i = j;
    // '+' to '9' covers signs, the point and digits.
    const numText = c < 0x2b || c > 0x39 ? null : tok.length && tok !== '-' && CANONICAL.test(tok) ? tok : canonicalNumber(tok);
    if (numText !== null) { pushToken({ t: 'num', s: numText }); continue; }
    if (tok === 'true' || tok === 'false' || tok === 'null') { pushToken({ t: 'kw', s: tok }); continue; }
    if (containers.length) throw new ContentParseError('Operator inside array or dictionary');
    if (tok === 'BI') {
      const start = i - 2;
      const idPos = findInlineImageEnd(data, i);
      if (idPos < 0) throw new ContentParseError('Inline image without EI');
      ops.push({ op: 'BI', args: [], raw: data.slice(start, idPos) });
      i = idPos;
      operands = [];
      continue;
    }
    ops.push({ op: tok, args: operands });
    operands = [];
  }
  if (containers.length) throw new ContentParseError('Unclosed array or dictionary');
  if (operands.length) {
    // Trailing operands with no operator: keep them so nothing is lost.
    ops.push({ op: '', args: operands });
  }
  return ops;
}

/**
 * Finds the end of an inline image (just past "EI"). Uses the computed data length when
 * the image is unfiltered, and otherwise looks for whitespace + EI + whitespace followed
 * by something that parses as content.
 */
function findInlineImageEnd(data: Uint8Array, from: number): number {
  const n = data.length;
  let i = from;
  // Find the ID operator.
  let idAt = -1;
  while (i < n - 1) {
    if (data[i] === 0x49 && data[i + 1] === 0x44 && isWs(data[i - 1]) && (i + 2 >= n || isWs(data[i + 2]))) { idAt = i; break; }
    if (data[i] === 0x28) return -1; // strings in inline image dictionaries are unusual; give up
    i++;
  }
  if (idAt < 0) return -1;
  const header = String.fromCharCode(...data.subarray(from, idAt));
  let dataStart = idAt + 3;
  if (data[idAt + 2] === 0x0d && data[idAt + 3] === 0x0a) dataStart = idAt + 4;
  const hasFilter = /\/(F|Filter)\b/.test(header);
  const w = /\/(W|Width)\s+(\d+)/.exec(header);
  const h = /\/(H|Height)\s+(\d+)/.exec(header);
  const bpc = /\/(BPC|BitsPerComponent)\s+(\d+)/.exec(header);
  const imageMask = /\/(IM|ImageMask)\s+true/.test(header);
  const cs = /\/(CS|ColorSpace)\s*\/(\w+)/.exec(header);
  if (!hasFilter && w && h && (bpc || imageMask) && (cs || imageMask)) {
    const comps = imageMask ? 1 : cs![2] === 'RGB' || cs![2] === 'DeviceRGB' ? 3 : cs![2] === 'CMYK' || cs![2] === 'DeviceCMYK' ? 4 : cs![2] === 'G' || cs![2] === 'DeviceGray' ? 1 : -1;
    if (comps > 0) {
      const bits = imageMask ? 1 : Number(bpc![2]);
      const len = Math.ceil((Number(w[2]) * comps * bits) / 8) * Number(h[2]);
      let e = dataStart + len;
      while (e < n && isWs(data[e])) e++;
      if (data[e] === 0x45 && data[e + 1] === 0x49 && (e + 2 >= n || isWs(data[e + 2]) || isDelim(data[e + 2]))) return e + 2;
    }
  }
  for (let e = dataStart; e < n - 1; e++) {
    if (data[e] === 0x45 && data[e + 1] === 0x49 && isWs(data[e - 1]) && (e + 2 >= n || isWs(data[e + 2]))) {
      // Check that what follows looks like content: printable ASCII for a short while.
      let ok = true;
      for (let k = e + 2; k < Math.min(n, e + 40); k++) {
        const b = data[k];
        if (b > 0x7e || (b < 0x20 && !isWs(b))) { ok = false; break; }
      }
      if (ok) return e + 2;
    }
  }
  return -1;
}

// ---------------------------------------------------------------------------
// Writer
// ---------------------------------------------------------------------------

function tokenText(tok: Token): string {
  switch (tok.t) {
    case 'num': return tok.s.startsWith('0.') ? tok.s.slice(1) : tok.s.startsWith('-0.') ? '-' + tok.s.slice(2) : tok.s;
    case 'name': return tok.s;
    case 'kw': return tok.s;
    case 'str': return encodePdfString(tok.b);
    case 'arr': return '[' + joinTokens(tok.items.map(tokenText)) + ']';
    case 'dict': return '<<' + joinTokens(tok.items.map(tokenText)) + '>>';
  }
}

const ENDS = new Set([')', '>', ']']);
const STARTS = new Set(['(', '<', '[', '/', ')', '>', ']']);

function joinTokens(parts: string[]): string {
  let out = '';
  for (const p of parts) {
    if (!out) { out = p; continue; }
    if (ENDS.has(out[out.length - 1]) || STARTS.has(p[0])) out += p;
    else out += ' ' + p;
  }
  return out;
}

export function writeContent(ops: Op[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  let text = '';
  const flush = () => {
    if (!text) return;
    const b = new Uint8Array(text.length);
    for (let k = 0; k < text.length; k++) b[k] = text.charCodeAt(k) & 0xff;
    chunks.push(b);
    text = '';
  };
  for (const op of ops) {
    if (op.raw) {
      text += '\n';
      flush();
      chunks.push(op.raw);
      text += '\n';
      continue;
    }
    const parts = op.args.map(tokenText);
    if (op.op) parts.push(op.op);
    const line = joinTokens(parts);
    text += line + '\n';
    if (text.length > 65536) flush();
  }
  flush();
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

// ---------------------------------------------------------------------------
// Exact decimal arithmetic for Tm -> Td.
// ---------------------------------------------------------------------------

function decParts(s: string): { v: bigint; scale: number } {
  const neg = s.startsWith('-');
  const body = neg ? s.slice(1) : s;
  const [int, frac = ''] = body.split('.');
  const v = BigInt((int || '0') + frac);
  return { v: neg ? -v : v, scale: frac.length };
}

export function decSub(a: string, b: string): string {
  const x = decParts(a);
  const y = decParts(b);
  const scale = Math.max(x.scale, y.scale);
  const xv = x.v * 10n ** BigInt(scale - x.scale);
  const yv = y.v * 10n ** BigInt(scale - y.scale);
  return decFormat(xv - yv, scale);
}

export function decAdd(a: string, b: string): string {
  return decSub(a, b.startsWith('-') ? b.slice(1) : b === '0' ? '0' : '-' + b);
}

function decFormat(v: bigint, scale: number): string {
  const neg = v < 0n;
  let digits = (neg ? -v : v).toString();
  if (scale > 0) {
    digits = digits.padStart(scale + 1, '0');
    const int = digits.slice(0, digits.length - scale);
    const frac = digits.slice(digits.length - scale).replace(/0+$/, '');
    digits = frac ? `${int}.${frac}` : int;
  }
  if (digits === '0') return '0';
  return (neg ? '-' : '') + digits;
}

// ---------------------------------------------------------------------------
// Optimizer
// ---------------------------------------------------------------------------

interface GState {
  [key: string]: string | null;
}

const STATE_OPS: Record<string, string> = {
  Tc: 'Tc', Tw: 'Tw', Tz: 'Tz', TL: 'TL', Ts: 'Ts', Tr: 'Tr', Tf: 'Tf',
  w: 'w', J: 'J', j: 'j', M: 'M', d: 'd', ri: 'ri', i: 'i',
  g: 'fill', rg: 'fill', k: 'fill', G: 'stroke', RG: 'stroke', K: 'stroke'
};

const PAGE_DEFAULTS: GState = {
  Tc: 'Tc 0', Tw: 'Tw 0', Tz: 'Tz 100', TL: 'TL 0', Ts: 'Ts 0', Tr: 'Tr 0',
  w: 'w 1', J: 'J 0', j: 'j 0', M: 'M 10', d: 'd [] 0', i: 'i 0',
  fill: 'g 0', stroke: 'G 0'
};

function argsKey(op: Op): string {
  return op.op + ' ' + op.args.map(tokenText).join(' ');
}

export interface OptimizeOptions {
  /** True for page content, where the initial graphics state is the default one. */
  pageDefaults?: boolean;
}

export function optimizeOps(input: Op[], options: OptimizeOptions = {}): Op[] {
  // Pass 1: merge text-show operators and simplify TJ arrays.
  const ops: Op[] = [];
  for (const op of input) {
    if (op.op === 'TJ' && op.args.length === 1 && op.args[0].t === 'arr') {
      const items: Token[] = [];
      for (const it of op.args[0].items) {
        if (it.t === 'num' && it.s === '0') continue;
        const last = items[items.length - 1];
        if (it.t === 'str' && last && last.t === 'str') {
          const merged = new Uint8Array(last.b.length + it.b.length);
          merged.set(last.b); merged.set(it.b, last.b.length);
          items[items.length - 1] = { t: 'str', b: merged };
        } else items.push(it);
      }
      if (items.length === 1 && items[0].t === 'str') ops.push({ op: 'Tj', args: [items[0]] });
      else ops.push({ op: 'TJ', args: [{ t: 'arr', items }] });
      continue;
    }
    ops.push(op);
  }
  // Merge consecutive Tj / TJ.
  const merged: Op[] = [];
  for (const op of ops) {
    const prev = merged[merged.length - 1];
    if (prev && (op.op === 'Tj' || op.op === 'TJ') && (prev.op === 'Tj' || prev.op === 'TJ') && op.args.length === 1 && prev.args.length === 1) {
      const a = prev.op === 'Tj' ? [prev.args[0]] : prev.args[0].t === 'arr' ? prev.args[0].items : null;
      const b = op.op === 'Tj' ? [op.args[0]] : op.args[0].t === 'arr' ? op.args[0].items : null;
      if (a && b) {
        const items: Token[] = [...a];
        for (const it of b) {
          const last = items[items.length - 1];
          if (it.t === 'str' && last && last.t === 'str') {
            const m = new Uint8Array(last.b.length + it.b.length);
            m.set(last.b); m.set(it.b, last.b.length);
            items[items.length - 1] = { t: 'str', b: m };
          } else items.push(it);
        }
        merged[merged.length - 1] = items.length === 1 && items[0].t === 'str'
          ? { op: 'Tj', args: [items[0]] }
          : { op: 'TJ', args: [{ t: 'arr', items }] };
        continue;
      }
    }
    merged.push(op);
  }

  // Pass 2: state tracking.
  const out: Op[] = [];
  let gs: GState = options.pageDefaults ? { ...PAGE_DEFAULTS } : {};
  const stack: GState[] = [];
  let tlm: { x: string; y: string } | null = null; // known translation-only line matrix
  let inText = false;
  for (const op of merged) {
    switch (op.op) {
      case 'q': stack.push({ ...gs }); out.push(op); continue;
      case 'Q': gs = stack.pop() ?? {}; out.push(op); continue;
      case 'BT': inText = true; tlm = { x: '0', y: '0' }; out.push(op); continue;
      case 'ET': inText = false; tlm = null; out.push(op); continue;
      case 'gs': gs = {}; out.push(op); continue;
      case 'cs': case 'scn': case 'sc': gs.fill = null; out.push(op); continue;
      case 'CS': case 'SCN': case 'SC': gs.stroke = null; out.push(op); continue;
      case 'T*': case "'": tlm = null; out.push(op); continue;
      case '"': tlm = null; gs.Tw = null; gs.Tc = null; out.push(op); continue;
      case 'TD':
      case 'Td': {
        if (op.op === 'TD') gs.TL = null;
        if (tlm && op.args.length === 2 && op.args.every((a) => a.t === 'num')) {
          tlm = { x: decAdd(tlm.x, (op.args[0] as { s: string }).s), y: decAdd(tlm.y, (op.args[1] as { s: string }).s) };
        } else tlm = null;
        out.push(op);
        continue;
      }
      case 'Tm': {
        const a = op.args;
        if (a.length === 6 && a.every((x) => x.t === 'num')) {
          const s = a.map((x) => (x as { s: string }).s);
          const translation = s[0] === '1' && s[1] === '0' && s[2] === '0' && s[3] === '1';
          if (translation && tlm && inText) {
            const dx = decSub(s[4], tlm.x);
            const dy = decSub(s[5], tlm.y);
            const td: Op = { op: 'Td', args: [{ t: 'num', s: dx }, { t: 'num', s: dy }] };
            tlm = { x: s[4], y: s[5] };
            if (argsKey(td).length < argsKey(op).length) { out.push(td); continue; }
            out.push(op);
            continue;
          }
          tlm = translation ? { x: s[4], y: s[5] } : null;
        } else tlm = null;
        out.push(op);
        continue;
      }
    }
    const slot = STATE_OPS[op.op];
    if (slot) {
      const key = argsKey(op);
      if (gs[slot] === key) continue;
      gs[slot] = key;
      out.push(op);
      continue;
    }
    out.push(op);
  }

  // Pass 3: drop empty q/Q and BT/ET pairs.
  let changed = true;
  let list = out;
  while (changed) {
    changed = false;
    const next: Op[] = [];
    for (const op of list) {
      const prev = next[next.length - 1];
      if (prev && !prev.raw && ((prev.op === 'q' && op.op === 'Q') || (prev.op === 'BT' && op.op === 'ET'))) {
        next.pop();
        changed = true;
        continue;
      }
      next.push(op);
    }
    list = next;
  }
  return list;
}

/** Parses, optimizes and rewrites a content stream. Returns null when the stream cannot be parsed safely. */
export function optimizeContent(data: Uint8Array, options: OptimizeOptions = {}): Uint8Array | null {
  let ops: Op[];
  try {
    ops = parseContent(data);
  } catch {
    return null;
  }
  return writeContent(optimizeOps(ops, options));
}
