export type CaseMode =
  | 'camel'
  | 'pascal'
  | 'snake'
  | 'constant'
  | 'kebab'
  | 'dot'
  | 'path'
  | 'sentence'
  | 'title'
  | 'upper'
  | 'lower'
  | 'alternating'
  | 'inverse';

export type FancyStyleId =
  | 'bold-serif'
  | 'bold-sans'
  | 'italic-serif'
  | 'italic-sans'
  | 'bold-italic'
  | 'bold-italic-sans'
  | 'cursive'
  | 'bold-cursive'
  | 'fraktur'
  | 'bold-fraktur'
  | 'double-struck'
  | 'sans'
  | 'monospace'
  | 'bubble'
  | 'bubble-filled'
  | 'squared'
  | 'small-caps'
  | 'fullwidth'
  | 'strikethrough'
  | 'upside-down';

export type TextToolSlug =
  | 'camel-case'
  | 'case-converter'
  | 'constant-case'
  | 'dot-case'
  | 'kebab-case'
  | 'lowercase'
  | 'pascal-case'
  | 'path-case'
  | 'sentence-case'
  | 'slug-generator'
  | 'snake-case'
  | 'title-case'
  | 'uppercase'
  | 'bold-text-generator'
  | 'bubble-text'
  | 'cursive-text-generator'
  | 'fancy-text-generator'
  | 'fancy-to-plain-text'
  | 'italic-text-generator'
  | 'small-caps-text'
  | 'strikethrough-text'
  | 'upside-down-text';

export interface TextTransformOptions {
  caseMode?: CaseMode;
  perLine?: boolean;
  separator?: string;
  slugLowercase?: boolean;
  slugMaxLength?: number;
  boldVariant?: 'serif' | 'sans' | 'bold-italic';
  italicVariant?: 'serif' | 'sans';
  cursiveVariant?: 'regular' | 'bold';
  bubbleVariant?: 'outlined' | 'filled';
  preserveUppercase?: boolean;
  strikeVariant?: 'line' | 'short' | 'slash' | 'tilde';
  strikeSpaces?: boolean;
  reverseUpsideDown?: boolean;
  fancyStyle?: FancyStyleId;
  stripCombining?: boolean;
  unflipUpsideDown?: boolean;
  foldAccents?: boolean;
}

const TITLE_MINOR_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'from',
  'if',
  'in',
  'into',
  'nor',
  'of',
  'off',
  'on',
  'onto',
  'or',
  'out',
  'over',
  'per',
  'so',
  'the',
  'to',
  'up',
  'via',
  'with',
  'yet'
]);

const SPECIAL_ASCII_FOLDS: Record<string, string> = {
  ß: 'ss',
  ẞ: 'SS',
  æ: 'ae',
  Æ: 'AE',
  œ: 'oe',
  Œ: 'OE',
  ø: 'o',
  Ø: 'O',
  ł: 'l',
  Ł: 'L',
  đ: 'd',
  Đ: 'D',
  ð: 'd',
  Ð: 'D',
  þ: 'th',
  Þ: 'TH',
  ı: 'i',
  İ: 'I'
};

export function foldDiacritics(input: string): string {
  let mapped = '';
  for (const ch of input) {
    mapped += SPECIAL_ASCII_FOLDS[ch] ?? ch;
  }
  return mapped.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Pure word-boundary tokenizer splitting camelCase, PascalCase, acronyms (XMLParser -> XML Parser),
 * digit-to-uppercase transitions (mp3Player -> mp3 Player), underscores, hyphens, dots, slashes, and punctuation.
 */
export function tokenizeWords(input: string): string[] {
  if (!input) return [];

  // Remove apostrophes inside words so "don't stop" -> ["dont", "stop"]
  const cleaned = input.replace(/['’]/g, '');

  // Insert spaces at camelCase / acronym / digit-to-upper boundaries
  const separated = cleaned
    .replace(/([\p{Ll}])(\p{Lu})/gu, '$1 $2')
    .replace(/([\p{Lu}]+)([\p{Lu}][\p{Ll}])/gu, '$1 $2')
    .replace(/([\p{Nd}])(\p{Lu})/gu, '$1 $2');

  // Extract contiguous Unicode letter/digit tokens
  const matches = separated.match(/[\p{L}\p{N}]+/gu);
  return matches ?? [];
}

function mapLines(input: string, perLine: boolean, fn: (segment: string) => string): string {
  if (!perLine || !input.includes('\n')) {
    return fn(input);
  }
  return input
    .split(/\r?\n/)
    .map((line) => (line.trim().length === 0 ? '' : fn(line)))
    .join('\n');
}

function capitalizeWord(word: string): string {
  if (!word) return '';
  const chars = [...word];
  return chars[0].toUpperCase() + chars.slice(1).join('').toLowerCase();
}

export function toCamelCase(input: string, perLine = true): string {
  return mapLines(input, perLine, (seg) => {
    const words = tokenizeWords(seg);
    if (words.length === 0) return '';
    return words
      .map((w, i) => (i === 0 ? w.toLowerCase() : capitalizeWord(w)))
      .join('');
  });
}

export function toPascalCase(input: string, perLine = true): string {
  return mapLines(input, perLine, (seg) => {
    const words = tokenizeWords(seg);
    return words.map(capitalizeWord).join('');
  });
}

export function toSnakeCase(input: string, perLine = true): string {
  return mapLines(input, perLine, (seg) =>
    tokenizeWords(seg)
      .map((w) => w.toLowerCase())
      .join('_')
  );
}

export function toConstantCase(input: string, perLine = true): string {
  return mapLines(input, perLine, (seg) =>
    tokenizeWords(seg)
      .map((w) => w.toUpperCase())
      .join('_')
  );
}

export function toKebabCase(input: string, perLine = true): string {
  return mapLines(input, perLine, (seg) =>
    tokenizeWords(seg)
      .map((w) => w.toLowerCase())
      .join('-')
  );
}

export function toDotCase(input: string, perLine = true): string {
  return mapLines(input, perLine, (seg) =>
    tokenizeWords(seg)
      .map((w) => w.toLowerCase())
      .join('.')
  );
}

export function toPathCase(input: string, perLine = true): string {
  return mapLines(input, perLine, (seg) =>
    tokenizeWords(seg)
      .map((w) => w.toLowerCase())
      .join('/')
  );
}

export function toSentenceCase(input: string): string {
  if (!input) return '';
  const lower = input.toLowerCase();
  let capNext = true;
  let result = '';

  for (const ch of lower) {
    if (capNext && /\p{L}/u.test(ch)) {
      result += ch.toUpperCase();
      capNext = false;
    } else {
      result += ch;
      if (ch === '.' || ch === '!' || ch === '?' || ch === '\n') {
        capNext = true;
      } else if (!/[\s"'”’)\]]/.test(ch)) {
        capNext = false;
      }
    }
  }
  return result;
}

export function toTitleCase(input: string): string {
  if (!input) return '';
  return input
    .split(/(\r?\n)/)
    .map((segment) => {
      if (segment === '\n' || segment === '\r\n') return segment;
      const wordMatches = [...segment.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)];
      if (wordMatches.length === 0) return segment;

      let out = '';
      let cursor = 0;

      for (let idx = 0; idx < wordMatches.length; idx++) {
        const m = wordMatches[idx];
        const start = m.index ?? 0;
        const rawWord = m[0];
        const prefix = segment.slice(cursor, start);
        out += prefix;

        const isFirst = idx === 0;
        const isLast = idx === wordMatches.length - 1;
        const afterMajorPunct = /[:.!?—–]\s*$/.test(prefix);
        const lowerWord = rawWord.toLowerCase();

        if (isFirst || isLast || afterMajorPunct || !TITLE_MINOR_WORDS.has(lowerWord)) {
          const chars = [...lowerWord];
          out += chars[0].toUpperCase() + chars.slice(1).join('');
        } else {
          out += lowerWord;
        }
        cursor = start + rawWord.length;
      }
      out += segment.slice(cursor);
      return out;
    })
    .join('');
}

export function toAlternatingCase(input: string): string {
  let upper = false;
  let result = '';
  for (const ch of input) {
    if (/\p{L}/u.test(ch)) {
      result += upper ? ch.toUpperCase() : ch.toLowerCase();
      upper = !upper;
    } else {
      result += ch;
    }
  }
  return result;
}

export function toInverseCase(input: string): string {
  let result = '';
  for (const ch of input) {
    const up = ch.toUpperCase();
    const low = ch.toLowerCase();
    if (ch === up && ch !== low) {
      result += low;
    } else if (ch === low && ch !== up) {
      result += up;
    } else {
      result += ch;
    }
  }
  return result;
}

export function toSlug(
  input: string,
  options: { separator?: string; lowercase?: boolean; maxLength?: number; perLine?: boolean } = {}
): string {
  const separator = options.separator && options.separator.length > 0 ? options.separator : '-';
  const lowercase = options.lowercase ?? true;
  const maxLength = options.maxLength ?? 0;
  const perLine = options.perLine ?? true;

  return mapLines(input, perLine, (seg) => {
    const folded = foldDiacritics(seg);
    const words = tokenizeWords(folded);
    let slug = words
      .map((w) => (lowercase ? w.toLowerCase() : w))
      .join(separator);

    if (maxLength > 0 && slug.length > maxLength) {
      slug = slug.slice(0, maxLength);
      while (slug.endsWith(separator)) {
        slug = slug.slice(0, -separator.length);
      }
    }
    return slug;
  });
}

export function convertCase(input: string, mode: CaseMode, perLine = true): string {
  switch (mode) {
    case 'camel':
      return toCamelCase(input, perLine);
    case 'pascal':
      return toPascalCase(input, perLine);
    case 'snake':
      return toSnakeCase(input, perLine);
    case 'constant':
      return toConstantCase(input, perLine);
    case 'kebab':
      return toKebabCase(input, perLine);
    case 'dot':
      return toDotCase(input, perLine);
    case 'path':
      return toPathCase(input, perLine);
    case 'sentence':
      return toSentenceCase(input);
    case 'title':
      return toTitleCase(input);
    case 'upper':
      return input.toUpperCase();
    case 'lower':
      return input.toLowerCase();
    case 'alternating':
      return toAlternatingCase(input);
    case 'inverse':
      return toInverseCase(input);
  }
}

// ============================================================================
// Unicode Mathematical Alphanumeric & Stylistic Mappers
// ============================================================================

interface MathAlphabetSpec {
  upperStart: number;
  lowerStart: number;
  digitStart?: number;
  exceptions?: Record<string, string>;
}

const MATH_SPECS: Record<string, MathAlphabetSpec> = {
  boldSerif: { upperStart: 0x1d400, lowerStart: 0x1d41a, digitStart: 0x1d7ce },
  boldSans: { upperStart: 0x1d5d4, lowerStart: 0x1d5ee, digitStart: 0x1d7ec },
  italicSerif: {
    upperStart: 0x1d434,
    lowerStart: 0x1d44e,
    exceptions: { h: '\u210e' }
  },
  italicSans: { upperStart: 0x1d608, lowerStart: 0x1d622 },
  boldItalicSerif: { upperStart: 0x1d468, lowerStart: 0x1d482 },
  boldItalicSans: { upperStart: 0x1d63c, lowerStart: 0x1d656 },
  script: {
    upperStart: 0x1d49c,
    lowerStart: 0x1d4b6,
    exceptions: {
      B: '\u212c',
      E: '\u2130',
      F: '\u2131',
      H: '\u210b',
      I: '\u2110',
      L: '\u2112',
      M: '\u2133',
      R: '\u211b',
      e: '\u212f',
      g: '\u210a',
      o: '\u2134'
    }
  },
  boldScript: { upperStart: 0x1d4d0, lowerStart: 0x1d4ea },
  fraktur: {
    upperStart: 0x1d504,
    lowerStart: 0x1d51e,
    exceptions: {
      C: '\u212d',
      H: '\u210c',
      I: '\u2111',
      R: '\u211c',
      Z: '\u2128'
    }
  },
  boldFraktur: { upperStart: 0x1d56c, lowerStart: 0x1d586 },
  doubleStruck: {
    upperStart: 0x1d538,
    lowerStart: 0x1d552,
    digitStart: 0x1d7d8,
    exceptions: {
      C: '\u2102',
      H: '\u210d',
      N: '\u2115',
      P: '\u2119',
      Q: '\u211a',
      R: '\u211d',
      Z: '\u2124'
    }
  },
  sans: { upperStart: 0x1d5a0, lowerStart: 0x1d5ba, digitStart: 0x1d7e2 },
  monospace: { upperStart: 0x1d670, lowerStart: 0x1d68a, digitStart: 0x1d7f6 }
};

function buildAlphabetMap(spec: MathAlphabetSpec): Record<string, string> {
  const map: Record<string, string> = {};
  for (let i = 0; i < 26; i++) {
    const up = String.fromCharCode(65 + i);
    const low = String.fromCharCode(97 + i);
    map[up] = spec.exceptions?.[up] ?? String.fromCodePoint(spec.upperStart + i);
    map[low] = spec.exceptions?.[low] ?? String.fromCodePoint(spec.lowerStart + i);
  }
  if (spec.digitStart !== undefined) {
    for (let i = 0; i < 10; i++) {
      const d = String.fromCharCode(48 + i);
      map[d] = spec.exceptions?.[d] ?? String.fromCodePoint(spec.digitStart + i);
    }
  }
  return map;
}

const MATH_MAPS = {
  boldSerif: buildAlphabetMap(MATH_SPECS.boldSerif),
  boldSans: buildAlphabetMap(MATH_SPECS.boldSans),
  italicSerif: buildAlphabetMap(MATH_SPECS.italicSerif),
  italicSans: buildAlphabetMap(MATH_SPECS.italicSans),
  boldItalicSerif: buildAlphabetMap(MATH_SPECS.boldItalicSerif),
  boldItalicSans: buildAlphabetMap(MATH_SPECS.boldItalicSans),
  script: buildAlphabetMap(MATH_SPECS.script),
  boldScript: buildAlphabetMap(MATH_SPECS.boldScript),
  fraktur: buildAlphabetMap(MATH_SPECS.fraktur),
  boldFraktur: buildAlphabetMap(MATH_SPECS.boldFraktur),
  doubleStruck: buildAlphabetMap(MATH_SPECS.doubleStruck),
  sans: buildAlphabetMap(MATH_SPECS.sans),
  monospace: buildAlphabetMap(MATH_SPECS.monospace)
};

const BUBBLE_OUTLINED_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = { '0': '\u24ea' };
  for (let i = 0; i < 26; i++) {
    map[String.fromCharCode(65 + i)] = String.fromCodePoint(0x24b6 + i);
    map[String.fromCharCode(97 + i)] = String.fromCodePoint(0x24d0 + i);
  }
  for (let i = 1; i <= 9; i++) {
    map[String(i)] = String.fromCodePoint(0x2460 + (i - 1));
  }
  return map;
})();

const BUBBLE_FILLED_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = { '0': '\u24ff' };
  for (let i = 0; i < 26; i++) {
    const ch = String.fromCodePoint(0x1f150 + i);
    map[String.fromCharCode(65 + i)] = ch;
    map[String.fromCharCode(97 + i)] = ch;
  }
  for (let i = 1; i <= 9; i++) {
    map[String(i)] = String.fromCodePoint(0x2776 + (i - 1));
  }
  return map;
})();

const SQUARED_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (let i = 0; i < 26; i++) {
    const ch = String.fromCodePoint(0x1f130 + i);
    map[String.fromCharCode(65 + i)] = ch;
    map[String.fromCharCode(97 + i)] = ch;
  }
  return map;
})();

const SMALL_CAPS_MAP: Record<string, string> = {
  a: 'ᴀ',
  b: 'ʙ',
  c: 'ᴄ',
  d: 'ᴅ',
  e: 'ᴇ',
  f: 'ꜰ',
  g: 'ɢ',
  h: 'ʜ',
  i: 'ɪ',
  j: 'ᴊ',
  k: 'ᴋ',
  l: 'ʟ',
  m: 'ᴍ',
  n: 'ɴ',
  o: 'ᴏ',
  p: 'ᴘ',
  q: 'ꞯ',
  r: 'ʀ',
  s: 'ꜱ',
  t: 'ᴛ',
  u: 'ᴜ',
  v: 'ᴠ',
  w: 'ᴡ',
  x: 'x',
  y: 'ʏ',
  z: 'ᴢ'
};

const UPSIDE_DOWN_MAP: Record<string, string> = {
  a: 'ɐ',
  b: 'q',
  c: 'ɔ',
  d: 'p',
  e: 'ǝ',
  f: 'ɟ',
  g: 'ƃ',
  h: 'ɥ',
  i: 'ᴉ',
  j: 'ɾ',
  k: 'ʞ',
  l: 'l',
  m: 'ɯ',
  n: 'u',
  o: 'o',
  p: 'd',
  q: 'b',
  r: 'ɹ',
  s: 's',
  t: 'ʇ',
  u: 'n',
  v: 'ʌ',
  w: 'ʍ',
  x: 'x',
  y: 'ʎ',
  z: 'z',
  A: '∀',
  B: 'ᗺ',
  C: 'Ɔ',
  D: 'ᗡ',
  E: 'Ǝ',
  F: 'Ⅎ',
  G: '⅁',
  H: 'H',
  I: 'I',
  J: 'ſ',
  K: '⋊',
  L: '˥',
  M: 'W',
  N: 'N',
  O: 'O',
  P: 'Ԁ',
  Q: 'Ό',
  R: 'ᴚ',
  S: 'S',
  T: '┴',
  U: '∩',
  V: 'Λ',
  W: 'M',
  X: 'X',
  Y: '⅄',
  Z: 'Z',
  '0': '0',
  '1': 'Ɩ',
  '2': 'ᄅ',
  '3': 'Ɛ',
  '4': 'ㄣ',
  '5': 'ϛ',
  '6': '9',
  '7': 'ㄥ',
  '8': '8',
  '9': '6',
  '.': '˙',
  ',': "'",
  "'": ',',
  '"': ',,',
  '?': '¿',
  '!': '¡',
  '(': ')',
  ')': '(',
  '[': ']',
  ']': '[',
  '{': '}',
  '}': '{',
  '<': '>',
  '>': '<',
  _: '‾',
  '&': '⅋',
  ';': '؛',
  '^': 'v'
};

function applyCharMap(input: string, map: Record<string, string>): string {
  let out = '';
  for (const ch of input) {
    out += map[ch] ?? ch;
  }
  return out;
}

export function toBoldText(
  input: string,
  variant: 'serif' | 'sans' | 'bold-italic' = 'serif'
): string {
  if (variant === 'sans') return applyCharMap(input, MATH_MAPS.boldSans);
  if (variant === 'bold-italic') return applyCharMap(input, MATH_MAPS.boldItalicSerif);
  return applyCharMap(input, MATH_MAPS.boldSerif);
}

export function toItalicText(input: string, variant: 'serif' | 'sans' = 'serif'): string {
  return applyCharMap(input, variant === 'sans' ? MATH_MAPS.italicSans : MATH_MAPS.italicSerif);
}

export function toCursiveText(input: string, variant: 'regular' | 'bold' = 'regular'): string {
  return applyCharMap(input, variant === 'bold' ? MATH_MAPS.boldScript : MATH_MAPS.script);
}

export function toBubbleText(input: string, variant: 'outlined' | 'filled' = 'outlined'): string {
  return applyCharMap(input, variant === 'filled' ? BUBBLE_FILLED_MAP : BUBBLE_OUTLINED_MAP);
}

export function toSmallCapsText(input: string, preserveUppercase = false): string {
  let out = '';
  for (const ch of input) {
    if (preserveUppercase && ch >= 'A' && ch <= 'Z') {
      out += ch;
    } else {
      const lower = ch.toLowerCase();
      out += SMALL_CAPS_MAP[lower] ?? ch;
    }
  }
  return out;
}

const STRIKE_COMBINING: Record<'line' | 'short' | 'slash' | 'tilde', string> = {
  line: '\u0336',
  short: '\u0335',
  slash: '\u0338',
  tilde: '\u0334'
};

export function toStrikethroughText(
  input: string,
  variant: 'line' | 'short' | 'slash' | 'tilde' = 'line',
  strikeSpaces = false
): string {
  const mark = STRIKE_COMBINING[variant];
  let out = '';
  for (const ch of input) {
    if (ch === '\n' || ch === '\r') {
      out += ch;
    } else if (!strikeSpaces && /\s/.test(ch)) {
      out += ch;
    } else {
      out += ch + mark;
    }
  }
  return out;
}

export function toUpsideDownText(input: string, reverseOrder = true): string {
  const flipLine = (line: string) => {
    const chars = [...line].map((ch) => UPSIDE_DOWN_MAP[ch] ?? ch);
    return reverseOrder ? chars.reverse().join('') : chars.join('');
  };

  if (!reverseOrder) {
    return flipLine(input);
  }
  const lines = input.split(/\r?\n/).map(flipLine);
  return lines.reverse().join('\n');
}

export function toFullwidthText(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0x21 && code <= 0x7e) {
      out += String.fromCodePoint(code - 0x21 + 0xff01);
    } else if (ch === ' ') {
      out += '\u3000';
    } else {
      out += ch;
    }
  }
  return out;
}

export interface FancyStyleDefinition {
  id: FancyStyleId;
  label: string;
  previewSample: string;
}

export const FANCY_STYLES: readonly FancyStyleDefinition[] = [
  { id: 'bold-serif', label: 'Bold Serif', previewSample: '𝐁𝐨𝐥𝐝' },
  { id: 'bold-sans', label: 'Bold Sans', previewSample: '𝗕𝗼𝗹𝗱' },
  { id: 'italic-serif', label: 'Italic Serif', previewSample: '𝐼𝑡𝑎𝑙𝑖𝑐' },
  { id: 'italic-sans', label: 'Italic Sans', previewSample: '𝘐𝘵𝘢𝘭𝘪𝘤' },
  { id: 'bold-italic', label: 'Bold Italic', previewSample: '𝑩𝒐𝒍𝒅' },
  { id: 'bold-italic-sans', label: 'Bold Italic Sans', previewSample: '𝘽𝙤𝙡𝙙' },
  { id: 'cursive', label: 'Cursive Script', previewSample: '𝒞𝓊𝓇𝓈𝒾𝓋ℯ' },
  { id: 'bold-cursive', label: 'Bold Cursive', previewSample: '𝓒𝓾𝓻𝓼𝓲𝓿𝓮' },
  { id: 'fraktur', label: 'Gothic Fraktur', previewSample: '𝔉𝔯𝔞𝔨𝔱𝔲𝔯' },
  { id: 'bold-fraktur', label: 'Bold Fraktur', previewSample: '𝕱𝖗𝖆𝖐𝖙𝖚𝖗' },
  { id: 'double-struck', label: 'Double Struck', previewSample: '𝔻𝕠𝕦𝕓𝕝𝕖' },
  { id: 'sans', label: 'Sans Serif', previewSample: '𝖲𝖺𝗇𝗌' },
  { id: 'monospace', label: 'Monospace', previewSample: '𝙼𝚘𝚗𝚘' },
  { id: 'bubble', label: 'Bubble Circled', previewSample: 'Ⓑⓤⓑⓑⓛⓔ' },
  { id: 'bubble-filled', label: 'Bubble Filled', previewSample: '🅑🅤🅑🅑🅛🅔' },
  { id: 'squared', label: 'Squared', previewSample: '🅂🅀🅄🄰🅁🄴' },
  { id: 'small-caps', label: 'Small Caps', previewSample: 'ꜱᴍᴀʟʟ ᴄᴀᴘꜱ' },
  { id: 'fullwidth', label: 'Fullwidth Vaporwave', previewSample: 'Ｆｕｌｌ' },
  { id: 'strikethrough', label: 'Strikethrough', previewSample: 'S̶t̶r̶i̶k̶e̶' },
  { id: 'upside-down', label: 'Upside Down', previewSample: 'uʍop ǝpᴉsd∩' }
] as const;

export function toFancyStyle(input: string, style: FancyStyleId = 'bold-cursive'): string {
  switch (style) {
    case 'bold-serif':
      return toBoldText(input, 'serif');
    case 'bold-sans':
      return toBoldText(input, 'sans');
    case 'italic-serif':
      return toItalicText(input, 'serif');
    case 'italic-sans':
      return toItalicText(input, 'sans');
    case 'bold-italic':
      return applyCharMap(input, MATH_MAPS.boldItalicSerif);
    case 'bold-italic-sans':
      return applyCharMap(input, MATH_MAPS.boldItalicSans);
    case 'cursive':
      return toCursiveText(input, 'regular');
    case 'bold-cursive':
      return toCursiveText(input, 'bold');
    case 'fraktur':
      return applyCharMap(input, MATH_MAPS.fraktur);
    case 'bold-fraktur':
      return applyCharMap(input, MATH_MAPS.boldFraktur);
    case 'double-struck':
      return applyCharMap(input, MATH_MAPS.doubleStruck);
    case 'sans':
      return applyCharMap(input, MATH_MAPS.sans);
    case 'monospace':
      return applyCharMap(input, MATH_MAPS.monospace);
    case 'bubble':
      return toBubbleText(input, 'outlined');
    case 'bubble-filled':
      return toBubbleText(input, 'filled');
    case 'squared':
      return applyCharMap(input, SQUARED_MAP);
    case 'small-caps':
      return toSmallCapsText(input);
    case 'fullwidth':
      return toFullwidthText(input);
    case 'strikethrough':
      return toStrikethroughText(input, 'line');
    case 'upside-down':
      return toUpsideDownText(input, true);
  }
}

export function generateAllFancyStyles(
  input: string
): Array<{ id: FancyStyleId; label: string; output: string }> {
  return FANCY_STYLES.map((s) => ({
    id: s.id,
    label: s.label,
    output: toFancyStyle(input, s.id)
  }));
}

// ============================================================================
// Reverse Fancy-to-Plain Normalizer
// ============================================================================

const REVERSE_FANCY_MAP: Record<string, string> = (() => {
  const rev: Record<string, string> = {};

  const registerMap = (forward: Record<string, string>, preferLower = false) => {
    for (const [plain, styled] of Object.entries(forward)) {
      if (styled === plain) continue;
      if (!(styled in rev) || (preferLower && plain === plain.toLowerCase())) {
        rev[styled] = plain;
      }
    }
  };

  for (const map of Object.values(MATH_MAPS)) {
    registerMap(map);
  }
  registerMap(BUBBLE_OUTLINED_MAP);
  registerMap(BUBBLE_FILLED_MAP);
  registerMap(SQUARED_MAP);
  registerMap(SMALL_CAPS_MAP);

  // Additional compatibility / enclosed / small-cap variants
  rev['ǫ'] = 'q';
  rev['\u3000'] = ' ';
  for (let i = 0; i < 26; i++) {
    // Parenthesized Latin Small Letters (U+249C..U+24B5)
    rev[String.fromCodePoint(0x249c + i)] = String.fromCharCode(97 + i);
    // Negative Squared Latin Capital Letters (U+1F170..U+1F189)
    rev[String.fromCodePoint(0x1f170 + i)] = String.fromCharCode(65 + i);
    // Regional Indicator Symbols (U+1F1E6..U+1F1FF)
    rev[String.fromCodePoint(0x1f1e6 + i)] = String.fromCharCode(65 + i);
  }
  for (let i = 0x21; i <= 0x7e; i++) {
    rev[String.fromCodePoint(i - 0x21 + 0xff01)] = String.fromCharCode(i);
  }

  return rev;
})();

const REVERSE_UPSIDE_DOWN_MAP: Record<string, string> = (() => {
  const rev: Record<string, string> = {};
  for (const [plain, flipped] of Object.entries(UPSIDE_DOWN_MAP)) {
    if (flipped !== plain && !(flipped in rev)) {
      rev[flipped] = plain;
    }
  }
  rev['b'] = 'q';
  rev['q'] = 'b';
  rev['d'] = 'p';
  rev['p'] = 'd';
  rev['n'] = 'u';
  rev['u'] = 'n';
  rev['M'] = 'W';
  rev['W'] = 'M';
  rev['6'] = '9';
  rev['9'] = '6';
  rev['('] = ')';
  rev[')'] = '(';
  rev['['] = ']';
  rev[']'] = '[';
  rev['{'] = '}';
  rev['}'] = '{';
  rev['<'] = '>';
  rev['>'] = '<';
  return rev;
})();

export function unflipUpsideDownText(input: string): string {
  const unflipLine = (line: string) =>
    [...line]
      .reverse()
      .map((ch) => REVERSE_UPSIDE_DOWN_MAP[ch] ?? ch)
      .join('');
  return input.split(/\r?\n/).reverse().map(unflipLine).join('\n');
}

export function fancyToPlainText(
  input: string,
  options: { stripCombining?: boolean; unflipUpsideDown?: boolean; foldAccents?: boolean } = {}
): string {
  if (!input) return '';
  const stripCombining = options.stripCombining ?? true;
  const unflip = options.unflipUpsideDown ?? false;
  const foldAccents = options.foldAccents ?? false;

  let text = input;
  if (stripCombining) {
    text = text.replace(/[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g, '');
  }

  let mapped = '';
  for (const ch of text) {
    mapped += REVERSE_FANCY_MAP[ch] ?? ch;
  }

  if (unflip) {
    mapped = unflipUpsideDownText(mapped);
  }

  mapped = mapped.normalize('NFKC');

  if (foldAccents) {
    mapped = foldDiacritics(mapped);
  }

  return mapped;
}

export function transformText(
  slug: TextToolSlug,
  input: string,
  options: TextTransformOptions = {}
): string {
  const perLine = options.perLine ?? true;

  switch (slug) {
    case 'camel-case':
      return toCamelCase(input, perLine);
    case 'pascal-case':
      return toPascalCase(input, perLine);
    case 'snake-case':
      return toSnakeCase(input, perLine);
    case 'constant-case':
      return toConstantCase(input, perLine);
    case 'kebab-case':
      return toKebabCase(input, perLine);
    case 'dot-case':
      return toDotCase(input, perLine);
    case 'path-case':
      return toPathCase(input, perLine);
    case 'lowercase':
      return input.toLowerCase();
    case 'uppercase':
      return input.toUpperCase();
    case 'sentence-case':
      return toSentenceCase(input);
    case 'title-case':
      return toTitleCase(input);
    case 'slug-generator':
      return toSlug(input, {
        separator: options.separator,
        lowercase: options.slugLowercase,
        maxLength: options.slugMaxLength,
        perLine
      });
    case 'case-converter':
      return convertCase(input, options.caseMode ?? 'title', perLine);
    case 'bold-text-generator':
      return toBoldText(input, options.boldVariant ?? 'serif');
    case 'italic-text-generator':
      return toItalicText(input, options.italicVariant ?? 'serif');
    case 'cursive-text-generator':
      return toCursiveText(input, options.cursiveVariant ?? 'regular');
    case 'bubble-text':
      return toBubbleText(input, options.bubbleVariant ?? 'outlined');
    case 'small-caps-text':
      return toSmallCapsText(input, options.preserveUppercase ?? false);
    case 'strikethrough-text':
      return toStrikethroughText(
        input,
        options.strikeVariant ?? 'line',
        options.strikeSpaces ?? false
      );
    case 'upside-down-text':
      return toUpsideDownText(input, options.reverseUpsideDown ?? true);
    case 'fancy-text-generator':
      return toFancyStyle(input, options.fancyStyle ?? 'bold-cursive');
    case 'fancy-to-plain-text':
      return fancyToPlainText(input, {
        stripCombining: options.stripCombining,
        unflipUpsideDown: options.unflipUpsideDown,
        foldAccents: options.foldAccents
      });
  }
}

export function getTextStats(input: string): {
  chars: number;
  words: number;
  lines: number;
} {
  if (!input) return { chars: 0, words: 0, lines: 0 };
  const chars = [...input].length;
  const words = (input.trim().match(/\S+/g) ?? []).length;
  const lines = input.split(/\r?\n/).length;
  return { chars, words, lines };
}
