const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export function utf8ToBytes(input: string): Uint8Array {
  return textEncoder.encode(input);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  return textDecoder.decode(bytes);
}

// --- Base64 (Standard & URL-Safe, UTF-8 safe) ---

export interface Base64EncodeOptions {
  urlSafe?: boolean;
  omitPadding?: boolean;
}

export function encodeBase64Bytes(bytes: Uint8Array, options: Base64EncodeOptions = {}): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  let out = btoa(binary);
  if (options.urlSafe) {
    out = out.replace(/\+/g, '-').replace(/\//g, '_');
  }
  if (options.omitPadding) {
    out = out.replace(/=+$/, '');
  }
  return out;
}

export function encodeBase64(input: string, options: Base64EncodeOptions = {}): string {
  return encodeBase64Bytes(utf8ToBytes(input), options);
}

export function decodeBase64ToBytes(input: string): Uint8Array {
  const cleaned = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (cleaned.length === 0) return new Uint8Array(0);
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new Error('Invalid Base64 characters');
  }
  const padNeeded = (4 - (cleaned.length % 4)) % 4;
  if (padNeeded === 3) {
    throw new Error('Invalid Base64 length');
  }
  const padded = cleaned.includes('=') ? cleaned : cleaned + '='.repeat(padNeeded);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function decodeBase64(input: string): string {
  try {
    return bytesToUtf8(decodeBase64ToBytes(input));
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Invalid Base64')) {
      throw err;
    }
    throw new Error('Decoded bytes are not valid UTF-8 text');
  }
}

// --- RFC 4648 Base32 ---

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export interface Base32EncodeOptions {
  padding?: boolean;
  lowercase?: boolean;
}

export function encodeBase32Bytes(bytes: Uint8Array, options: Base32EncodeOptions = {}): string {
  const { padding = true, lowercase = false } = options;
  if (bytes.length === 0) return '';
  let bits = 0;
  let value = 0;
  let out = '';

  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  if (padding) {
    while (out.length % 8 !== 0) {
      out += '=';
    }
  }
  return lowercase ? out.toLowerCase() : out;
}

export function encodeBase32(input: string, options: Base32EncodeOptions = {}): string {
  return encodeBase32Bytes(utf8ToBytes(input), options);
}

export function decodeBase32ToBytes(input: string): Uint8Array {
  const cleaned = input.replace(/[\s-]+/g, '').replace(/=+$/, '').toUpperCase();
  if (cleaned.length === 0) return new Uint8Array(0);
  if (!/^[A-Z2-7]+$/.test(cleaned)) {
    throw new Error('Invalid Base32 characters (expected A-Z and 2-7)');
  }
  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function decodeBase32(input: string): string {
  try {
    return bytesToUtf8(decodeBase32ToBytes(input));
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Invalid Base32')) {
      throw err;
    }
    throw new Error('Decoded Base32 bytes are not valid UTF-8 text');
  }
}

// --- Hexadecimal ---

export type HexSeparator = 'space' | 'none' | 'colon' | 'prefix';

export interface HexEncodeOptions {
  uppercase?: boolean;
  separator?: HexSeparator;
}

export function encodeHexBytes(bytes: Uint8Array, options: HexEncodeOptions = {}): string {
  const { uppercase = false, separator = 'space' } = options;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    let hex = bytes[i].toString(16).padStart(2, '0');
    if (uppercase) hex = hex.toUpperCase();
    parts.push(separator === 'prefix' ? `0x${hex}` : hex);
  }
  if (separator === 'none') return parts.join('');
  if (separator === 'colon') return parts.join(':');
  return parts.join(' ');
}

export function encodeHex(input: string, options: HexEncodeOptions = {}): string {
  return encodeHexBytes(utf8ToBytes(input), options);
}

export function decodeHexToBytes(input: string): Uint8Array {
  const trimmed = input.trim();
  if (!trimmed) return new Uint8Array(0);
  const cleaned = trimmed
    .replace(/0x/gi, '')
    .replace(/\\x/gi, '')
    .replace(/[\s:,-]+/g, '');
  if (cleaned.length === 0) return new Uint8Array(0);
  if (cleaned.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(cleaned)) {
    throw new Error('Invalid hexadecimal string (must have even number of 0-9, a-f digits)');
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes[i / 2] = parseInt(cleaned.slice(i, i + 2), 16);
  }
  return bytes;
}

export function decodeHex(input: string): string {
  try {
    return bytesToUtf8(decodeHexToBytes(input));
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Invalid hexadecimal')) {
      throw err;
    }
    throw new Error('Decoded hex bytes are not valid UTF-8 text');
  }
}

// --- Binary (8-bit bytes) ---

export function encodeBinary(input: string, spaced = true): string {
  const bytes = utf8ToBytes(input);
  const bits: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    bits.push(bytes[i].toString(2).padStart(8, '0'));
  }
  return spaced ? bits.join(' ') : bits.join('');
}

export function decodeBinary(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const hasSpaces = /\s/.test(trimmed);
  let chunks: string[];
  if (hasSpaces) {
    chunks = trimmed.split(/\s+/).filter(Boolean);
  } else {
    if (trimmed.length % 8 !== 0) {
      throw new Error('Continuous binary string length must be a multiple of 8');
    }
    chunks = trimmed.match(/.{8}/g) ?? [];
  }
  const bytes = new Uint8Array(chunks.length);
  for (let i = 0; i < chunks.length; i++) {
    if (!/^[01]{1,8}$/.test(chunks[i])) {
      throw new Error(`Invalid binary byte "${chunks[i]}"`);
    }
    bytes[i] = parseInt(chunks[i], 2);
  }
  try {
    return bytesToUtf8(bytes);
  } catch {
    throw new Error('Decoded binary bytes are not valid UTF-8 text');
  }
}

// --- Octal ---

export function encodeOctal(input: string, padTo3 = true): string {
  const bytes = utf8ToBytes(input);
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    const oct = bytes[i].toString(8);
    parts.push(padTo3 ? oct.padStart(3, '0') : oct);
  }
  return parts.join(' ');
}

export function decodeOctal(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const tokens = trimmed.replace(/\\([0-7]{1,3})/g, ' $1 ').trim().split(/[\s,]+/).filter(Boolean);
  const bytes = new Uint8Array(tokens.length);
  for (let i = 0; i < tokens.length; i++) {
    if (!/^[0-7]{1,3}$/.test(tokens[i])) {
      throw new Error(`Invalid octal token "${tokens[i]}"`);
    }
    const val = parseInt(tokens[i], 8);
    if (val > 255) {
      throw new Error(`Octal byte "${tokens[i]}" exceeds 377 (255)`);
    }
    bytes[i] = val;
  }
  try {
    return bytesToUtf8(bytes);
  } catch {
    throw new Error('Decoded octal bytes are not valid UTF-8 text');
  }
}

// --- ASCII Converter & Reference Table (0-127) ---

export type AsciiFormat = 'dec' | 'hex' | 'oct' | 'bin';

export function textToAsciiCodes(input: string, format: AsciiFormat = 'dec'): string {
  const out: string[] = [];
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp > 127) {
      throw new Error(`Character "${ch}" (U+${cp.toString(16).toUpperCase()}) is outside 7-bit ASCII (0–127)`);
    }
    switch (format) {
      case 'dec':
        out.push(String(cp));
        break;
      case 'hex':
        out.push(cp.toString(16).toUpperCase().padStart(2, '0'));
        break;
      case 'oct':
        out.push(cp.toString(8).padStart(3, '0'));
        break;
      case 'bin':
        out.push(cp.toString(2).padStart(8, '0'));
        break;
    }
  }
  return out.join(' ');
}

export function asciiCodesToText(input: string, format: AsciiFormat = 'dec'): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const tokens = trimmed.split(/[\s,]+/).filter(Boolean);
  let out = '';
  for (const tok of tokens) {
    const clean = tok.replace(/^0[xXbBoO]/, '');
    const radix = format === 'dec' ? 10 : format === 'hex' ? 16 : format === 'oct' ? 8 : 2;
    const pattern =
      format === 'dec'
        ? /^\d+$/
        : format === 'hex'
          ? /^[0-9a-fA-F]+$/
          : format === 'oct'
            ? /^[0-7]+$/
            : /^[01]+$/;
    if (!pattern.test(clean)) {
      throw new Error(`Invalid ${format.toUpperCase()} token "${tok}"`);
    }
    const code = parseInt(clean, radix);
    if (code < 0 || code > 127) {
      throw new Error(`Code ${tok} (${code}) is outside ASCII range 0–127`);
    }
    out += String.fromCharCode(code);
  }
  return out;
}

export interface AsciiEntry {
  dec: number;
  hex: string;
  oct: string;
  bin: string;
  symbol: string;
  category: 'Control' | 'Printable' | 'Digit' | 'Uppercase' | 'Lowercase' | 'Symbol';
  description: string;
}

const CONTROL_NAMES: readonly [string, string][] = [
  ['NUL', 'Null character'],
  ['SOH', 'Start of Heading'],
  ['STX', 'Start of Text'],
  ['ETX', 'End of Text'],
  ['EOT', 'End of Transmission'],
  ['ENQ', 'Enquiry'],
  ['ACK', 'Acknowledge'],
  ['BEL', 'Bell / Alert'],
  ['BS', 'Backspace'],
  ['HT', 'Horizontal Tab'],
  ['LF', 'Line Feed'],
  ['VT', 'Vertical Tab'],
  ['FF', 'Form Feed'],
  ['CR', 'Carriage Return'],
  ['SO', 'Shift Out'],
  ['SI', 'Shift In'],
  ['DLE', 'Data Link Escape'],
  ['DC1', 'Device Control 1 (XON)'],
  ['DC2', 'Device Control 2'],
  ['DC3', 'Device Control 3 (XOFF)'],
  ['DC4', 'Device Control 4'],
  ['NAK', 'Negative Acknowledge'],
  ['SYN', 'Synchronous Idle'],
  ['ETB', 'End of Transmission Block'],
  ['CAN', 'Cancel'],
  ['EM', 'End of Medium'],
  ['SUB', 'Substitute'],
  ['ESC', 'Escape'],
  ['FS', 'File Separator'],
  ['GS', 'Group Separator'],
  ['RS', 'Record Separator'],
  ['US', 'Unit Separator']
];

const SYMBOL_NAMES: Record<number, string> = {
  32: 'Space',
  33: 'Exclamation mark',
  34: 'Double quote',
  35: 'Number sign (hash)',
  36: 'Dollar sign',
  37: 'Percent sign',
  38: 'Ampersand',
  39: 'Apostrophe (single quote)',
  40: 'Left parenthesis',
  41: 'Right parenthesis',
  42: 'Asterisk',
  43: 'Plus sign',
  44: 'Comma',
  45: 'Hyphen-minus',
  46: 'Period (dot)',
  47: 'Slash (solidus)',
  58: 'Colon',
  59: 'Semicolon',
  60: 'Less-than sign',
  61: 'Equals sign',
  62: 'Greater-than sign',
  63: 'Question mark',
  64: 'At sign',
  91: 'Left square bracket',
  92: 'Backslash',
  93: 'Right square bracket',
  94: 'Caret (circumflex)',
  95: 'Underscore',
  96: 'Grave accent (backtick)',
  123: 'Left curly brace',
  124: 'Vertical bar (pipe)',
  125: 'Right curly brace',
  126: 'Tilde',
  127: 'Delete (DEL)'
};

export const ASCII_TABLE: readonly AsciiEntry[] = Array.from({ length: 128 }, (_, dec) => {
  const hex = dec.toString(16).toUpperCase().padStart(2, '0');
  const oct = dec.toString(8).padStart(3, '0');
  const bin = dec.toString(2).padStart(8, '0');

  if (dec < 32) {
    const [sym, desc] = CONTROL_NAMES[dec];
    return { dec, hex, oct, bin, symbol: sym, category: 'Control', description: desc };
  }
  if (dec === 127) {
    return { dec, hex, oct, bin, symbol: 'DEL', category: 'Control', description: SYMBOL_NAMES[127] };
  }
  const ch = String.fromCharCode(dec);
  if (dec >= 48 && dec <= 57) {
    return { dec, hex, oct, bin, symbol: ch, category: 'Digit', description: `Digit ${ch}` };
  }
  if (dec >= 65 && dec <= 90) {
    return { dec, hex, oct, bin, symbol: ch, category: 'Uppercase', description: `Latin Capital Letter ${ch}` };
  }
  if (dec >= 97 && dec <= 122) {
    return { dec, hex, oct, bin, symbol: ch, category: 'Lowercase', description: `Latin Small Letter ${ch}` };
  }
  return {
    dec,
    hex,
    oct,
    bin,
    symbol: dec === 32 ? 'SP' : ch,
    category: 'Symbol',
    description: SYMBOL_NAMES[dec] ?? `ASCII ${dec}`
  };
});

// --- HTML Entities ---

const NAMED_ENCODE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '\u00a0': '&nbsp;',
  '\u00a9': '&copy;',
  '\u00ae': '&reg;',
  '\u2122': '&trade;',
  '\u20ac': '&euro;',
  '\u00a3': '&pound;',
  '\u00a5': '&yen;',
  '\u00a2': '&cent;',
  '\u00b0': '&deg;',
  '\u00b1': '&plusmn;',
  '\u00d7': '&times;',
  '\u00f7': '&divide;',
  '\u2013': '&ndash;',
  '\u2014': '&mdash;',
  '\u2018': '&lsquo;',
  '\u2019': '&rsquo;',
  '\u201c': '&ldquo;',
  '\u201d': '&rdquo;',
  '\u2026': '&hellip;',
  '\u2190': '&larr;',
  '\u2191': '&uarr;',
  '\u2192': '&rarr;',
  '\u2193': '&darr;'
};

const NAMED_DECODE_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
  euro: '\u20ac',
  pound: '\u00a3',
  yen: '\u00a5',
  cent: '\u00a2',
  sect: '\u00a7',
  deg: '\u00b0',
  plusmn: '\u00b1',
  times: '\u00d7',
  divide: '\u00f7',
  micro: '\u00b5',
  para: '\u00b6',
  middot: '\u00b7',
  laquo: '\u00ab',
  raquo: '\u00bb',
  ndash: '\u2013',
  mdash: '\u2014',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  bull: '\u2022',
  hellip: '\u2026',
  larr: '\u2190',
  uarr: '\u2191',
  rarr: '\u2192',
  darr: '\u2193',
  harr: '\u2194',
  infin: '\u221e',
  ne: '\u2260',
  le: '\u2264',
  ge: '\u2265'
};

export type HtmlEncodeMode = 'minimal' | 'named-and-non-ascii' | 'numeric-dec' | 'numeric-hex';

export function encodeHtmlEntities(input: string, mode: HtmlEncodeMode = 'named-and-non-ascii'): string {
  let out = '';
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (mode === 'minimal') {
      if (ch === '&' || ch === '<' || ch === '>' || ch === '"' || ch === "'") {
        out += NAMED_ENCODE_MAP[ch];
      } else {
        out += ch;
      }
    } else if (mode === 'named-and-non-ascii') {
      if (NAMED_ENCODE_MAP[ch]) {
        out += NAMED_ENCODE_MAP[ch];
      } else if (cp > 127) {
        out += `&#${cp};`;
      } else {
        out += ch;
      }
    } else if (mode === 'numeric-dec') {
      if (ch === '&' || ch === '<' || ch === '>' || ch === '"' || ch === "'" || cp > 127) {
        out += `&#${cp};`;
      } else {
        out += ch;
      }
    } else {
      if (ch === '&' || ch === '<' || ch === '>' || ch === '"' || ch === "'" || cp > 127) {
        out += `&#x${cp.toString(16).toUpperCase()};`;
      } else {
        out += ch;
      }
    }
  }
  return out;
}

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]+);/g, (full, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const cp = parseInt(body.slice(2), 16);
      if (Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff) {
        return String.fromCodePoint(cp);
      }
      return full;
    }
    if (body.startsWith('#')) {
      const cp = parseInt(body.slice(1), 10);
      if (Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff) {
        return String.fromCodePoint(cp);
      }
      return full;
    }
    return NAMED_DECODE_MAP[body] ?? NAMED_DECODE_MAP[body.toLowerCase()] ?? full;
  });
}

// --- URL Encoder & Decoder ---

export interface UrlOptions {
  mode?: 'component' | 'full';
  plusForSpace?: boolean;
}

export function encodeUrl(input: string, options: UrlOptions = {}): string {
  const { mode = 'component', plusForSpace = false } = options;
  const encoded = mode === 'full' ? encodeURI(input) : encodeURIComponent(input);
  return plusForSpace ? encoded.replace(/%20/g, '+') : encoded;
}

export function decodeUrl(input: string, options: UrlOptions = {}): string {
  const { mode = 'component', plusForSpace = true } = options;
  const normalized = plusForSpace ? input.replace(/\+/g, '%20') : input;
  try {
    return mode === 'full' ? decodeURI(normalized) : decodeURIComponent(normalized);
  } catch {
    throw new Error('Malformed percent-encoded URL sequence');
  }
}

// --- ITU Morse Code + Web Audio playback ---

const MORSE_ENCODE_MAP: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  '0': '-----',
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
  '.': '.-.-.-',
  ',': '--..--',
  '?': '..--..',
  "'": '.----.',
  '!': '-.-.--',
  '/': '-..-.',
  '(': '-.--.',
  ')': '-.--.-',
  '&': '.-...',
  ':': '---...',
  ';': '-.-.-.',
  '=': '-...-',
  '+': '.-.-.',
  '-': '-....-',
  _: '..--.-',
  '"': '.-..-.',
  $: '...-..-',
  '@': '.--.-.'
};

const MORSE_DECODE_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(MORSE_ENCODE_MAP).map(([ch, code]) => [code, ch])
);

export function encodeMorse(input: string): string {
  const words = input.trim().split(/\s+/).filter(Boolean);
  return words
    .map((word) => {
      const letters: string[] = [];
      for (const ch of word.toUpperCase()) {
        const mapped = MORSE_ENCODE_MAP[ch];
        if (mapped) {
          letters.push(mapped);
        }
      }
      return letters.join(' ');
    })
    .filter(Boolean)
    .join(' / ');
}

export function decodeMorse(input: string): string {
  const normalized = input
    .trim()
    .replace(/[·•]/g, '.')
    .replace(/[−—–]/g, '-');
  if (!normalized) return '';
  const words = normalized.split(/\s*\/\s*|\s{3,}/);
  return words
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((code) => MORSE_DECODE_MAP[code] ?? '?')
        .join('')
    )
    .filter(Boolean)
    .join(' ');
}

export interface MorsePlaybackHandle {
  stop: () => void;
  durationMs: number;
}

export function playMorseAudio(
  morse: string,
  options: { wpm?: number; frequency?: number; onDone?: () => void } = {}
): MorsePlaybackHandle {
  const { wpm = 18, frequency = 650, onDone } = options;
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this environment');
  }

  const unitSec = 1.2 / Math.max(5, Math.min(40, wpm));
  const ctx = new AudioCtx();
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.connect(ctx.destination);

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, ctx.currentTime);
  osc.connect(gain);

  let cursor = ctx.currentTime + 0.04;
  const tokens = morse.trim().split(/(\s+|\/)/);

  for (const tok of tokens) {
    if (!tok) continue;
    if (tok === '/') {
      cursor += unitSec * 4;
      continue;
    }
    if (/^\s+$/.test(tok)) {
      cursor += unitSec * 2;
      continue;
    }
    for (let i = 0; i < tok.length; i++) {
      const sym = tok[i];
      if (sym !== '.' && sym !== '-') continue;
      const len = sym === '.' ? unitSec : unitSec * 3;
      gain.gain.setValueAtTime(0, cursor);
      gain.gain.linearRampToValueAtTime(0.25, cursor + 0.005);
      gain.gain.setValueAtTime(0.25, cursor + len - 0.005);
      gain.gain.linearRampToValueAtTime(0, cursor + len);
      cursor += len + unitSec;
    }
  }

  const totalMs = Math.max(100, Math.ceil((cursor - ctx.currentTime + 0.05) * 1000));
  osc.start();
  osc.stop(cursor + 0.05);

  let stopped = false;
  const timer = window.setTimeout(() => {
    if (!stopped) {
      stopped = true;
      void ctx.close().catch(() => undefined);
      onDone?.();
    }
  }, totalMs);

  return {
    durationMs: totalMs,
    stop: () => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(timer);
      try {
        osc.stop();
      } catch {
        // Ignore already-stopped oscillator
      }
      void ctx.close().catch(() => undefined);
      onDone?.();
    }
  };
}

// --- ROT13 & ROT47 ---

export function transformRot13(input: string): string {
  return input.replace(/[A-Za-z]/g, (ch) => {
    const base = ch <= 'Z' ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + 13) % 26) + base);
  });
}

export function transformRot47(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 33 && code <= 126) {
      out += String.fromCharCode(((code - 33 + 47) % 94) + 33);
    } else {
      out += input[i];
    }
  }
  return out;
}

// --- Unicode Escape Converter & Code-Point Converter ---

export type UnicodeEscapeStyle = 'js-es6' | 'js-utf16' | 'u-plus' | 'css';

export function encodeUnicodeEscapes(
  input: string,
  style: UnicodeEscapeStyle = 'js-es6',
  escapeAscii = false
): string {
  let out = '';
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (!escapeAscii && cp >= 0x20 && cp <= 0x7e) {
      out += ch;
      continue;
    }
    const hex = cp.toString(16).toUpperCase();
    if (style === 'js-es6') {
      out += cp <= 0xffff ? `\\u${hex.padStart(4, '0')}` : `\\u{${hex}}`;
    } else if (style === 'js-utf16') {
      for (let i = 0; i < ch.length; i++) {
        out += `\\u${ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')}`;
      }
    } else if (style === 'u-plus') {
      out += `U+${hex.padStart(4, '0')} `;
    } else {
      out += `\\${hex} `;
    }
  }
  return style === 'u-plus' || style === 'css' ? out.trimEnd() : out;
}

export function decodeUnicodeEscapes(input: string): string {
  // Handle \u{XXXXX}, \uXXXX (including surrogate pairs automatically via string concatenation), and U+XXXX
  let decoded = input.replace(/\\u\{([0-9a-fA-F]{1,6})\}/g, (full, hex: string) => {
    const cp = parseInt(hex, 16);
    if (cp > 0x10ffff) return full;
    return String.fromCodePoint(cp);
  });
  decoded = decoded.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  );
  decoded = decoded.replace(/\bU\+([0-9a-fA-F]{4,6})\b/gi, (full, hex: string) => {
    const cp = parseInt(hex, 16);
    if (cp > 0x10ffff) return full;
    return String.fromCodePoint(cp);
  });
  return decoded;
}

export function textToCodePoints(input: string, radix: 16 | 10 = 16): string {
  const parts: string[] = [];
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (radix === 16) {
      parts.push(`U+${cp.toString(16).toUpperCase().padStart(4, '0')}`);
    } else {
      parts.push(String(cp));
    }
  }
  return parts.join(' ');
}

export function codePointsToText(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const tokens = trimmed.split(/[\s,]+/).filter(Boolean);
  let out = '';
  for (const tok of tokens) {
    let cp: number;
    if (/^(?:U\+|0x|\\u)/i.test(tok)) {
      const hex = tok.replace(/^(?:U\+|0x|\\u)/i, '').replace(/^\{|\}$/g, '');
      if (!/^[0-9a-fA-F]{1,6}$/.test(hex)) {
        throw new Error(`Invalid code point "${tok}"`);
      }
      cp = parseInt(hex, 16);
    } else if (/^\d+$/.test(tok)) {
      cp = parseInt(tok, 10);
    } else if (/^[0-9a-fA-F]{4,6}$/.test(tok)) {
      cp = parseInt(tok, 16);
    } else {
      throw new Error(`Invalid code point "${tok}"`);
    }
    if (cp < 0 || cp > 0x10ffff) {
      throw new Error(`Code point ${tok} out of Unicode range (0..10FFFF)`);
    }
    out += String.fromCodePoint(cp);
  }
  return out;
}

// --- Unicode Inspector ---

export interface UnicodeCharInfo {
  index: number;
  char: string;
  codePoint: number;
  hex: string;
  utf8Bytes: string;
  utf16Units: string;
  jsEscape: string;
  htmlEntity: string;
  block: string;
}

export function detectUnicodeBlock(cp: number): string {
  if (cp <= 0x007f) return cp < 0x20 || cp === 0x7f ? 'ASCII Control' : 'Basic Latin';
  if (cp <= 0x00ff) return 'Latin-1 Supplement';
  if (cp <= 0x024f) return 'Latin Extended';
  if (cp >= 0x0370 && cp <= 0x03ff) return 'Greek and Coptic';
  if (cp >= 0x0400 && cp <= 0x04ff) return 'Cyrillic';
  if (cp >= 0x0600 && cp <= 0x06ff) return 'Arabic';
  if (cp >= 0x0900 && cp <= 0x097f) return 'Devanagari';
  if (cp >= 0x2000 && cp <= 0x206f) return 'General Punctuation';
  if (cp >= 0x20a0 && cp <= 0x20cf) return 'Currency Symbols';
  if (cp >= 0x2190 && cp <= 0x21ff) return 'Arrows';
  if (cp >= 0x2200 && cp <= 0x22ff) return 'Mathematical Operators';
  if (cp >= 0x2500 && cp <= 0x257f) return 'Box Drawing';
  if (cp >= 0x2600 && cp <= 0x26ff) return 'Miscellaneous Symbols';
  if (cp >= 0x2700 && cp <= 0x27bf) return 'Dingbats';
  if (cp >= 0x3040 && cp <= 0x30ff) return 'Hiragana / Katakana';
  if (cp >= 0x4e00 && cp <= 0x9fff) return 'CJK Unified Ideographs';
  if (cp >= 0xac00 && cp <= 0xd7af) return 'Hangul Syllables';
  if (cp >= 0x1f300 && cp <= 0x1faff) return 'Emoji & Pictographs';
  return 'Other Unicode Block';
}

export function inspectUnicode(input: string): UnicodeCharInfo[] {
  const list: UnicodeCharInfo[] = [];
  let idx = 0;
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    const hexNum = cp.toString(16).toUpperCase().padStart(4, '0');
    const utf8 = Array.from(utf8ToBytes(ch))
      .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join(' ');
    const utf16: string[] = [];
    for (let i = 0; i < ch.length; i++) {
      utf16.push(ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0'));
    }
    const jsEscape = cp <= 0xffff ? `\\u${hexNum}` : `\\u{${cp.toString(16).toUpperCase()}}`;
    list.push({
      index: idx++,
      char: cp < 0x20 || cp === 0x7f ? '·' : ch,
      codePoint: cp,
      hex: `U+${hexNum}`,
      utf8Bytes: utf8,
      utf16Units: utf16.join(' '),
      jsEscape,
      htmlEntity: `&#${cp};`,
      block: detectUnicodeBlock(cp)
    });
  }
  return list;
}

export interface UnicodeRefEntry {
  char: string;
  code: string;
  name: string;
  group: string;
}

export const UNICODE_QUICK_REF: readonly UnicodeRefEntry[] = [
  { char: '→', code: 'U+2192', name: 'Rightwards Arrow', group: 'Arrows' },
  { char: '←', code: 'U+2190', name: 'Leftwards Arrow', group: 'Arrows' },
  { char: '↑', code: 'U+2191', name: 'Upwards Arrow', group: 'Arrows' },
  { char: '↓', code: 'U+2193', name: 'Downwards Arrow', group: 'Arrows' },
  { char: '↔', code: 'U+2194', name: 'Left Right Arrow', group: 'Arrows' },
  { char: '✓', code: 'U+2713', name: 'Check Mark', group: 'Symbols' },
  { char: '✗', code: 'U+2717', name: 'Ballot X', group: 'Symbols' },
  { char: '★', code: 'U+2605', name: 'Black Star', group: 'Symbols' },
  { char: '©', code: 'U+00A9', name: 'Copyright Sign', group: 'Latin-1' },
  { char: '®', code: 'U+00AE', name: 'Registered Sign', group: 'Latin-1' },
  { char: '™', code: 'U+2122', name: 'Trade Mark Sign', group: 'Symbols' },
  { char: '€', code: 'U+20AC', name: 'Euro Sign', group: 'Currency' },
  { char: '£', code: 'U+00A3', name: 'Pound Sign', group: 'Currency' },
  { char: '¥', code: 'U+00A5', name: 'Yen Sign', group: 'Currency' },
  { char: '₹', code: 'U+20B9', name: 'Indian Rupee Sign', group: 'Currency' },
  { char: '°', code: 'U+00B0', name: 'Degree Sign', group: 'Math' },
  { char: '±', code: 'U+00B1', name: 'Plus-Minus Sign', group: 'Math' },
  { char: '×', code: 'U+00D7', name: 'Multiplication Sign', group: 'Math' },
  { char: '÷', code: 'U+00F7', name: 'Division Sign', group: 'Math' },
  { char: '≈', code: 'U+2248', name: 'Almost Equal To', group: 'Math' },
  { char: '≠', code: 'U+2260', name: 'Not Equal To', group: 'Math' },
  { char: '≤', code: 'U+2264', name: 'Less-Than or Equal To', group: 'Math' },
  { char: '≥', code: 'U+2265', name: 'Greater-Than or Equal To', group: 'Math' },
  { char: '∞', code: 'U+221E', name: 'Infinity', group: 'Math' },
  { char: '—', code: 'U+2014', name: 'Em Dash', group: 'Punctuation' },
  { char: '–', code: 'U+2013', name: 'En Dash', group: 'Punctuation' },
  { char: '…', code: 'U+2026', name: 'Horizontal Ellipsis', group: 'Punctuation' },
  { char: '•', code: 'U+2022', name: 'Bullet', group: 'Punctuation' },
  { char: '🌍', code: 'U+1F30D', name: 'Earth Globe Europe-Africa', group: 'Emoji' },
  { char: '⚡', code: 'U+26A1', name: 'High Voltage', group: 'Emoji' }
];

// --- Unified M4.1 Tool Config & Dispatcher ---

export type M41Direction = 'encode' | 'decode';

export interface M41ToolConfig {
  direction: M41Direction;
  sampleEncode: string;
  sampleDecode: string;
  encodeLabel: string;
  decodeLabel: string;
}

export const M41_TOOL_CONFIGS: Record<string, M41ToolConfig> = {
  'ascii-converter': { direction: 'encode', sampleEncode: 'Hello, Jellykit! 123', sampleDecode: '72 101 108 108 111 33', encodeLabel: 'Text → ASCII', decodeLabel: 'ASCII → Text' },
  'base32-encoder': { direction: 'encode', sampleEncode: 'Hello 🌍 café', sampleDecode: 'JBSWY3DPEB4I75KNEMQGGYLDMPRQ====', encodeLabel: 'Encode Base32', decodeLabel: 'Decode Base32' },
  base64: { direction: 'encode', sampleEncode: 'Hello 🌍 café 日本語', sampleDecode: 'SGVsbG8g8J+MjSBjYWbDqSDml6XmnKzoqp4=', encodeLabel: 'Encode Base64', decodeLabel: 'Decode Base64' },
  'base64-decode': { direction: 'decode', sampleEncode: 'Hello 🌍 café 日本語', sampleDecode: 'SGVsbG8g8J+MjSBjYWbDqSDml6XmnKzoqp4=', encodeLabel: 'Encode Base64', decodeLabel: 'Decode Base64' },
  'binary-converter': { direction: 'encode', sampleEncode: 'Hi ⚡', sampleDecode: '01001000 01101001', encodeLabel: 'Text → Binary', decodeLabel: 'Binary → Text' },
  'code-point-converter': { direction: 'encode', sampleEncode: 'Hello 🌍 café', sampleDecode: 'U+0048 U+0069 U+0020 U+1F30D', encodeLabel: 'Text → Code Points', decodeLabel: 'Code Points → Text' },
  'hex-encoder': { direction: 'encode', sampleEncode: 'Hello 🌍', sampleDecode: '48 65 6c 6c 6f 20 f0 9f 8c 8d', encodeLabel: 'Encode Hex', decodeLabel: 'Decode Hex' },
  'hex-decoder': { direction: 'decode', sampleEncode: 'Hello 🌍', sampleDecode: '48 65 6c 6c 6f 20 f0 9f 8c 8d', encodeLabel: 'Encode Hex', decodeLabel: 'Decode Hex' },
  'html-entities': { direction: 'encode', sampleEncode: '<div class="tag">Fish & Chips © 2026 — €5</div>', sampleDecode: '&lt;div class=&quot;tag&quot;&gt;Fish &amp; Chips &copy; 2026&lt;/div&gt;', encodeLabel: 'Encode Entities', decodeLabel: 'Decode Entities' },
  'html-decode': { direction: 'decode', sampleEncode: '<a href="?a=1&b=2">5 < 10</a>', sampleDecode: '&lt;a href=&quot;?a=1&amp;b=2&quot;&gt;5 &lt; 10 &mdash; &euro;5&lt;/a&gt;', encodeLabel: 'Encode Entities', decodeLabel: 'Decode Entities' },
  'morse-code': { direction: 'encode', sampleEncode: 'SOS JELLYKIT', sampleDecode: '... --- ... / .--- . .-.. .-.. -.-- -.- .. -', encodeLabel: 'Text → Morse', decodeLabel: 'Morse → Text' },
  'octal-converter': { direction: 'encode', sampleEncode: 'Hello!', sampleDecode: '110 145 154 154 157 041', encodeLabel: 'Text → Octal', decodeLabel: 'Octal → Text' },
  rot13: { direction: 'encode', sampleEncode: 'Hello, Secret World 123!', sampleDecode: 'Uryyb, Frperg Jbeyq 123!', encodeLabel: 'Transform', decodeLabel: 'Transform' },
  'unicode-converter': { direction: 'encode', sampleEncode: 'Café 🌍 日本語', sampleDecode: 'Caf\\u00E9 \\u{1F30D} \\u65E5\\u672C\\u8A9E', encodeLabel: 'Text → Escapes', decodeLabel: 'Escapes → Text' },
  'url-encoder': { direction: 'encode', sampleEncode: 'https://example.com/search?q=hello world & café=🌍', sampleDecode: 'hello%20world%20%26%20caf%C3%A9%3D%F0%9F%8C%8D', encodeLabel: 'Encode URL', decodeLabel: 'Decode URL' },
  'url-decoder': { direction: 'decode', sampleEncode: 'hello world & café', sampleDecode: 'hello%20world%20%26%20caf%C3%A9%20%F0%9F%8C%8D', encodeLabel: 'Encode URL', decodeLabel: 'Decode URL' }
};

export interface M41RunOptions {
  direction: M41Direction;
  base64UrlSafe?: boolean;
  base64NoPad?: boolean;
  base32Pad?: boolean;
  base32Lower?: boolean;
  hexSep?: HexSeparator;
  hexUpper?: boolean;
  asciiFmt?: AsciiFormat;
  binarySpaced?: boolean;
  htmlMode?: HtmlEncodeMode;
  urlMode?: 'component' | 'full';
  urlPlusSpace?: boolean;
  rotVariant?: 'rot13' | 'rot47';
  unicodeStyle?: UnicodeEscapeStyle;
  codePointRadix?: 16 | 10;
}

export function runM41Conversion(slug: string, input: string, opts: M41RunOptions): string {
  if (!input) return '';
  const { direction } = opts;
  switch (slug) {
    case 'base64':
    case 'base64-decode':
      return direction === 'encode'
        ? encodeBase64(input, { urlSafe: opts.base64UrlSafe, omitPadding: opts.base64NoPad })
        : decodeBase64(input);
    case 'base32-encoder':
      return direction === 'encode'
        ? encodeBase32(input, { padding: opts.base32Pad ?? true, lowercase: opts.base32Lower })
        : decodeBase32(input);
    case 'hex-encoder':
    case 'hex-decoder':
      return direction === 'encode'
        ? encodeHex(input, { separator: opts.hexSep ?? 'space', uppercase: opts.hexUpper })
        : decodeHex(input);
    case 'binary-converter':
      return direction === 'encode' ? encodeBinary(input, opts.binarySpaced ?? true) : decodeBinary(input);
    case 'octal-converter':
      return direction === 'encode' ? encodeOctal(input, true) : decodeOctal(input);
    case 'ascii-converter':
      return direction === 'encode'
        ? textToAsciiCodes(input, opts.asciiFmt ?? 'dec')
        : asciiCodesToText(input, opts.asciiFmt ?? 'dec');
    case 'html-entities':
    case 'html-decode':
      return direction === 'encode'
        ? encodeHtmlEntities(input, opts.htmlMode ?? 'named-and-non-ascii')
        : decodeHtmlEntities(input);
    case 'url-encoder':
    case 'url-decoder':
      return direction === 'encode'
        ? encodeUrl(input, { mode: opts.urlMode ?? 'component', plusForSpace: opts.urlPlusSpace })
        : decodeUrl(input, { mode: opts.urlMode ?? 'component', plusForSpace: opts.urlPlusSpace || slug === 'url-decoder' });
    case 'morse-code':
      return direction === 'encode' ? encodeMorse(input) : decodeMorse(input);
    case 'rot13':
      return (opts.rotVariant ?? 'rot13') === 'rot13' ? transformRot13(input) : transformRot47(input);
    case 'unicode-converter':
      return direction === 'encode'
        ? encodeUnicodeEscapes(input, opts.unicodeStyle ?? 'js-es6')
        : decodeUnicodeEscapes(input);
    case 'code-point-converter':
      return direction === 'encode'
        ? textToCodePoints(input, opts.codePointRadix ?? 16)
        : codePointsToText(input);
    default:
      throw new Error(`Unsupported converter slug: ${slug}`);
  }
}

