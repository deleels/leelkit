import { diffChars, diffLines, diffWords, createTwoFilesPatch } from 'diff';
import DOMPurify from 'dompurify';
import katex from 'katex';
import { marked } from 'marked';
// @ts-expect-error turndown ships without bundled TypeScript declarations
import TurndownServiceRaw from 'turndown';
import { SiglumCompiler, type CompileResult } from '@siglum/engine/compiler';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import * as pdfjsLib from 'pdfjs-dist';
import { openLocalDb } from '../state/preferences';
import { resolveAssetUrl } from '../utils/assets';

interface TurndownInstance {
  turndown(html: string): string;
}

type TurndownConstructor = new (options?: {
  headingStyle?: 'setext' | 'atx';
  hr?: string;
  bulletListMarker?: '-' | '+' | '*';
  codeBlockStyle?: 'indented' | 'fenced';
  fence?: '```' | '~~~';
  emDelimiter?: '_' | '*';
  strongDelimiter?: '**' | '__';
  linkStyle?: 'inlined' | 'referenced';
}) => TurndownInstance;

const TurndownService = TurndownServiceRaw as unknown as TurndownConstructor;

// ---------------------------------------------------------------------------
// 1. Line & Text Operations
// ---------------------------------------------------------------------------

export interface FindReplaceOptions {
  useRegex?: boolean;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  multiline?: boolean;
}

export interface FindReplaceResult {
  output: string;
  matchCount: number;
  error?: string;
}

const NESTED_QUANTIFIER_RE = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/;

export function validateSafeRegex(pattern: string): string | null {
  if (pattern.length > 500) {
    return 'Regex pattern exceeds 500 character safety limit.';
  }
  if (NESTED_QUANTIFIER_RE.test(pattern)) {
    return 'Unsafe regex pattern detected (nested quantifiers may cause catastrophic backtracking).';
  }
  return null;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findAndReplace(
  text: string,
  query: string,
  replacement: string,
  opts: FindReplaceOptions = {}
): FindReplaceResult {
  if (!query) {
    return { output: text, matchCount: 0 };
  }

  let patternSource = opts.useRegex ? query : escapeRegExp(query);
  if (opts.useRegex) {
    const safetyErr = validateSafeRegex(query);
    if (safetyErr) {
      return { output: text, matchCount: 0, error: safetyErr };
    }
  }

  if (opts.wholeWord) {
    patternSource = `\\b(?:${patternSource})\\b`;
  }

  let flags = 'g';
  if (!opts.caseSensitive) flags += 'i';
  if (opts.multiline) flags += 'm';

  let regex: RegExp;
  try {
    regex = new RegExp(patternSource, flags);
  } catch (err) {
    return {
      output: text,
      matchCount: 0,
      error: err instanceof Error ? err.message : 'Invalid regular expression'
    };
  }

  let matchCount = 0;
  const MAX_MATCHES = 50_000;
  const out = text.replace(regex, (matched, ...args) => {
    if (matchCount >= MAX_MATCHES) return matched;
    matchCount++;
    if (!opts.useRegex) {
      return replacement;
    }
    // Support $1, $2 capture backreferences safely in regex mode
    const captures = args.slice(0, -2) as Array<string | undefined>;
    return replacement.replace(/\$([1-9]\d?|\$|&)/g, (tok, group: string) => {
      if (group === '$') return '$';
      if (group === '&') return matched;
      const idx = Number(group) - 1;
      return idx >= 0 && idx < captures.length ? (captures[idx] ?? '') : tok;
    });
  });

  return { output: out, matchCount };
}

export interface LineNumbersOptions {
  startAt?: number;
  separator?: string;
  padZero?: boolean;
  skipEmpty?: boolean;
}

export function addLineNumbers(text: string, opts: LineNumbersOptions = {}): string {
  const startAt = Number.isFinite(opts.startAt) ? Math.floor(opts.startAt as number) : 1;
  const separator = opts.separator ?? '. ';
  const lines = text.split(/\r?\n/);
  const maxNum = startAt + lines.length - 1;
  const width = opts.padZero ? Math.max(2, String(maxNum).length) : 0;

  let current = startAt;
  return lines
    .map((line) => {
      if (opts.skipEmpty && line.trim() === '') {
        return line;
      }
      const numStr = width > 0 ? String(current).padStart(width, '0') : String(current);
      current++;
      return `${numStr}${separator}${line}`;
    })
    .join('\n');
}

export type LoremUnit = 'paragraphs' | 'sentences' | 'words';

export interface LoremOptions {
  unit?: LoremUnit;
  count?: number;
  startWithClassic?: boolean;
}

const LOREM_WORDS = [
  'lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit',
  'sed', 'do', 'eiusmod', 'tempor', 'incididunt', 'ut', 'labore', 'et', 'dolore',
  'magna', 'aliqua', 'enim', 'ad', 'minim', 'veniam', 'quis', 'nostrud',
  'exercitation', 'ullamco', 'laboris', 'nisi', 'aliquip', 'ex', 'ea', 'commodo',
  'consequat', 'duis', 'aute', 'irure', 'in', 'reprehenderit', 'voluptate',
  'velit', 'esse', 'cillum', 'fugiat', 'nulla', 'pariatur', 'excepteur', 'sint',
  'occaecat', 'cupidatat', 'non', 'proident', 'sunt', 'culpa', 'qui', 'officia',
  'deserunt', 'mollit', 'anim', 'id', 'est', 'laborum', 'vivamus', 'luctus',
  'urna', 'sed', 'urna', 'ultricies', 'ac', 'tempor', 'dui', 'sagittis',
  'integer', 'vitae', 'justo', 'eget', 'magna', 'fermentum', 'iaculis', 'nunc',
  'pulvinar', 'sapien', 'ligula', 'ullamcorper', 'malesuada', 'proin', 'libero',
  'nunc', 'consequat', 'interdum', 'varius', 'phasellus', 'vestibulum', 'lectus'
];

const CLASSIC_SENTENCE = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';

export function generateLoremIpsum(opts: LoremOptions = {}): string {
  const unit: LoremUnit = opts.unit ?? 'paragraphs';
  const count = Math.max(1, Math.min(200, Math.floor(opts.count ?? 3)));
  const startClassic = opts.startWithClassic !== false;

  let cursor = 0;
  const nextWord = () => {
    const w = LOREM_WORDS[cursor % LOREM_WORDS.length];
    cursor += 3;
    return w;
  };

  const makeSentence = (wordCount: number, isFirst: boolean): string => {
    if (isFirst && startClassic) {
      return CLASSIC_SENTENCE;
    }
    const words: string[] = [];
    for (let i = 0; i < wordCount; i++) {
      words.push(nextWord());
    }
    words[0] = words[0].charAt(0).toUpperCase() + words[0].slice(1);
    return `${words.join(' ')}.`;
  };

  if (unit === 'words') {
    const out: string[] = [];
    const classicSeed = ['Lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit'];
    for (let i = 0; i < count; i++) {
      if (startClassic && i < classicSeed.length) {
        out.push(classicSeed[i]);
      } else {
        out.push(nextWord());
      }
    }
    return out.join(' ');
  }

  if (unit === 'sentences') {
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      out.push(makeSentence(9 + (i % 6), i === 0));
    }
    return out.join(' ');
  }

  const paragraphs: string[] = [];
  for (let p = 0; p < count; p++) {
    const sentences: string[] = [];
    const sentenceCount = 4 + (p % 2);
    for (let s = 0; s < sentenceCount; s++) {
      sentences.push(makeSentence(9 + ((p + s) % 6), p === 0 && s === 0));
    }
    paragraphs.push(sentences.join(' '));
  }
  return paragraphs.join('\n\n');
}

export interface DedupeLinesOptions {
  caseSensitive?: boolean;
  trimBeforeCompare?: boolean;
}

export function removeDuplicateLines(
  text: string,
  opts: DedupeLinesOptions = {}
): { output: string; removedCount: number } {
  const lines = text.split(/\r?\n/);
  const seen = new Set<string>();
  const kept: string[] = [];
  let removedCount = 0;

  for (const line of lines) {
    let key = opts.trimBeforeCompare ? line.trim() : line;
    if (!opts.caseSensitive) {
      key = key.toLowerCase();
    }
    if (seen.has(key)) {
      removedCount++;
    } else {
      seen.add(key);
      kept.push(line);
    }
  }

  return { output: kept.join('\n'), removedCount };
}

export function removeEmptyLines(
  text: string,
  opts: { treatWhitespaceAsEmpty?: boolean } = {}
): { output: string; removedCount: number } {
  const lines = text.split(/\r?\n/);
  const treatWs = opts.treatWhitespaceAsEmpty !== false;
  const kept = lines.filter((line) => (treatWs ? line.trim().length > 0 : line.length > 0));
  return {
    output: kept.join('\n'),
    removedCount: lines.length - kept.length
  };
}

export function removeExtraSpaces(
  text: string,
  opts: { collapseBlankLines?: boolean; trimLines?: boolean } = {}
): string {
  const trimLines = opts.trimLines !== false;
  const lines = text.split(/\r?\n/).map((line) => {
    const collapsed = line.replace(/[ \t]+/g, ' ');
    return trimLines ? collapsed.trim() : collapsed;
  });
  let joined = lines.join('\n');
  if (opts.collapseBlankLines) {
    joined = joined.replace(/\n{3,}/g, '\n\n');
  }
  return joined;
}

export function reverseLines(text: string): string {
  return text.split(/\r?\n/).reverse().join('\n');
}

export function shuffleLines(text: string, seed?: number): string {
  const lines = text.split(/\r?\n/);
  let s = seed !== undefined ? (seed >>> 0) || 1 : undefined;
  const rand = (): number => {
    if (s === undefined) return Math.random();
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
  for (let i = lines.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [lines[i], lines[j]] = [lines[j], lines[i]];
  }
  return lines.join('\n');
}

export type SortLinesMode = 'alpha' | 'natural' | 'length' | 'numeric';

export interface SortLinesOptions {
  mode?: SortLinesMode;
  descending?: boolean;
  caseSensitive?: boolean;
  uniqueOnly?: boolean;
}

export function sortLines(text: string, opts: SortLinesOptions = {}): string {
  let lines = text.split(/\r?\n/);
  if (opts.uniqueOnly) {
    lines = removeDuplicateLines(lines.join('\n'), { caseSensitive: opts.caseSensitive }).output.split('\n');
  }

  const mode = opts.mode ?? 'alpha';
  const dir = opts.descending ? -1 : 1;
  const collator = new Intl.Collator('en', {
    numeric: mode === 'natural',
    sensitivity: opts.caseSensitive ? 'variant' : 'base'
  });

  lines.sort((a, b) => {
    if (mode === 'length') {
      const diffLen = a.length - b.length;
      if (diffLen !== 0) return diffLen * dir;
    } else if (mode === 'numeric') {
      const na = Number.parseFloat(a.trim());
      const nb = Number.parseFloat(b.trim());
      const aValid = Number.isFinite(na);
      const bValid = Number.isFinite(nb);
      if (aValid && bValid && na !== nb) return (na - nb) * dir;
      if (aValid !== bValid) return (aValid ? -1 : 1) * dir;
    }
    return collator.compare(a, b) * dir;
  });

  return lines.join('\n');
}

export type TrimMode = 'both' | 'start' | 'end' | 'all-lines';

export function trimWhitespace(
  text: string,
  mode: TrimMode = 'all-lines',
  trimOuterBlankLines = true
): string {
  const lines = text.split(/\r?\n/).map((line) => {
    if (mode === 'start') return line.replace(/^\s+/, '');
    if (mode === 'end') return line.replace(/\s+$/, '');
    return line.trim();
  });
  let result = lines.join('\n');
  if (trimOuterBlankLines) {
    result = result.replace(/^(?:\s*\n)+/, '').replace(/(?:\n\s*)+$/, '');
  }
  return result;
}

export function convertSmartQuotes(
  text: string,
  direction: 'smart' | 'straight' = 'smart',
  convertDashes = false
): string {
  if (direction === 'straight') {
    let out = text
      .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
      .replace(/[\u2018\u2019\u201A\u201B]/g, "'");
    if (convertDashes) {
      out = out.replace(/\u2014/g, '---').replace(/\u2013/g, '--');
    }
    return out;
  }

  let out = text
    // Opening double quote at start or after whitespace / opening punctuation
    .replace(/(^|[\s(\[{<\u2014\u2013])"(?=\S)/g, '$1\u201C')
    // Remaining double quotes become closing
    .replace(/"/g, '\u201D')
    // Opening single quote at start or after whitespace / opening punctuation
    .replace(/(^|[\s(\[{<\u201C\u2014\u2013])'(?=\S)/g, '$1\u2018')
    // Remaining single quotes & apostrophes become closing/right single quote
    .replace(/'/g, '\u2019');

  if (convertDashes) {
    out = out.replace(/---/g, '\u2014').replace(/--/g, '\u2013');
  }
  return out;
}

export function stripHtmlTags(
  html: string,
  opts: { preserveLineBreaks?: boolean; decodeEntities?: boolean } = {}
): string {
  let working = html;
  // Remove dangerous or non-visible blocks completely before extracting text
  working = working.replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, '');

  if (opts.preserveLineBreaks !== false) {
    working = working
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr|h[1-6]|blockquote|pre|section|article|header|footer)>/gi, '\n');
  }

  let text: string;
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(working, 'text/html');
    text = doc.body.textContent ?? '';
  } else {
    text = working.replace(/<[^>]+>/g, '');
  }

  if (opts.decodeEntities === false) {
    return working.replace(/<[^>]+>/g, '');
  }

  return text.replace(/\n{3,}/g, '\n\n').trim();
}

export interface TextCleanerOptions {
  normalizeLineEndings?: boolean;
  stripZeroWidth?: boolean;
  normalizeUnicodeSpaces?: boolean;
  collapseSpaces?: boolean;
  collapseBlankLines?: boolean;
  stripHtml?: boolean;
  straightenQuotes?: boolean;
  trimLines?: boolean;
}

export function cleanText(text: string, opts: TextCleanerOptions = {}): string {
  let out = text;
  if (opts.stripHtml) {
    out = stripHtmlTags(out, { preserveLineBreaks: true, decodeEntities: true });
  }
  if (opts.normalizeLineEndings !== false) {
    out = out.replace(/\r\n?/g, '\n');
  }
  if (opts.stripZeroWidth !== false) {
    out = out.replace(/[\u200B-\u200D\uFEFF\u2060]/g, '');
  }
  if (opts.normalizeUnicodeSpaces !== false) {
    out = out.replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ');
  }
  if (opts.straightenQuotes) {
    out = convertSmartQuotes(out, 'straight', false);
  }
  if (opts.collapseSpaces !== false || opts.trimLines !== false || opts.collapseBlankLines !== false) {
    out = removeExtraSpaces(out, {
      trimLines: opts.trimLines !== false,
      collapseBlankLines: opts.collapseBlankLines !== false
    });
  }
  return out.trim();
}

// ---------------------------------------------------------------------------
// 2. Diff Engine (text-diff & markdown-diff)
// ---------------------------------------------------------------------------

export type DiffMode = 'lines' | 'words' | 'chars';

export interface DiffChangePart {
  value: string;
  added: boolean;
  removed: boolean;
}

export interface TextDiffResult {
  parts: DiffChangePart[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
  patch: string;
}

export function computeTextDiff(
  before: string,
  after: string,
  mode: DiffMode = 'lines'
): TextDiffResult {
  const rawParts =
    mode === 'words'
      ? diffWords(before, after)
      : mode === 'chars'
        ? diffChars(before, after)
        : diffLines(before, after);

  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  const parts: DiffChangePart[] = rawParts.map((part) => {
    const weight =
      part.count ??
      (mode === 'lines'
        ? part.value.replace(/\n$/, '').split('\n').filter((l) => l.length > 0 || part.value === '\n').length
        : part.value.length);
    if (part.added) addedCount += weight;
    else if (part.removed) removedCount += weight;
    else unchangedCount += weight;
    return {
      value: part.value,
      added: Boolean(part.added),
      removed: Boolean(part.removed)
    };
  });

  const patch = createTwoFilesPatch('before.txt', 'after.txt', before, after, '', '');

  return {
    parts,
    addedCount,
    removedCount,
    unchangedCount,
    patch
  };
}

export interface MarkdownDiffResult extends TextDiffResult {
  beforeHtml: string;
  afterHtml: string;
}

export function computeMarkdownDiff(
  beforeMd: string,
  afterMd: string,
  mode: DiffMode = 'lines'
): MarkdownDiffResult {
  const base = computeTextDiff(beforeMd, afterMd, mode);
  return {
    ...base,
    beforeHtml: renderMarkdownToSanitizedHtml(beforeMd),
    afterHtml: renderMarkdownToSanitizedHtml(afterMd)
  };
}

// ---------------------------------------------------------------------------
// 3. Markdown & HTML Suite (marked + DOMPurify + turndown + KaTeX)
// ---------------------------------------------------------------------------

export function sanitizeHtml(dirtyHtml: string): string {
  return DOMPurify.sanitize(dirtyHtml, {
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button', 'meta', 'link', 'base'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'onsubmit'],
    ALLOW_UNKNOWN_PROTOCOLS: false
  });
}

export function renderKatexMath(tex: string, displayMode = false): string {
  try {
    const raw = katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'htmlAndMathml'
    });
    return sanitizeHtml(raw);
  } catch {
    return sanitizeHtml(`<code>${tex}</code>`);
  }
}

function renderInlineAndBlockMathPlaceholders(markdown: string): {
  processed: string;
  placeholders: Map<string, string>;
} {
  const placeholders = new Map<string, string>();
  let idx = 0;

  // Protect fenced code blocks first so $ inside code is untouched
  const codeBlocks: string[] = [];
  let text = markdown.replace(/```[\s\S]*?```|`[^`\n]+`/g, (match) => {
    const token = `@@JKCODE_${codeBlocks.length}@@`;
    codeBlocks.push(match);
    return token;
  });

  // Display math $$...$$
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr: string) => {
    const token = `@@JKMATH_${idx++}@@`;
    placeholders.set(token, `<div class="jk-katex-block">${renderKatexMath(expr.trim(), true)}</div>`);
    return token;
  });

  // Inline math $...$
  text = text.replace(/(?<!\\)\$([^\s$][^$\n]*?[^\s$]|[^\s$])\$/g, (_m, expr: string) => {
    const token = `@@JKMATH_${idx++}@@`;
    placeholders.set(token, renderKatexMath(expr.trim(), false));
    return token;
  });

  // Restore code blocks
  text = text.replace(/@@JKCODE_(\d+)@@/g, (_m, n: string) => codeBlocks[Number(n)] ?? '');

  return { processed: text, placeholders };
}

export function renderMarkdownToSanitizedHtml(
  markdown: string,
  opts: { gfm?: boolean; breaks?: boolean; math?: boolean } = {}
): string {
  const enableMath = opts.math !== false;
  let source = markdown;
  let placeholders = new Map<string, string>();

  if (enableMath) {
    const res = renderInlineAndBlockMathPlaceholders(markdown);
    source = res.processed;
    placeholders = res.placeholders;
  }

  let html = marked.parse(source, {
    async: false,
    gfm: opts.gfm !== false,
    breaks: Boolean(opts.breaks)
  }) as string;

  if (placeholders.size > 0) {
    for (const [token, rendered] of placeholders.entries()) {
      html = html.split(token).join(rendered);
    }
  }

  return sanitizeHtml(html);
}

export interface HtmlToMarkdownOptions {
  headingStyle?: 'atx' | 'setext';
  bulletListMarker?: '-' | '*';
  codeBlockStyle?: 'fenced' | 'indented';
}

export function convertHtmlToMarkdown(
  html: string,
  opts: HtmlToMarkdownOptions = {}
): string {
  const cleanHtml = sanitizeHtml(html);
  const service = new TurndownService({
    headingStyle: opts.headingStyle ?? 'atx',
    bulletListMarker: opts.bulletListMarker ?? '-',
    codeBlockStyle: opts.codeBlockStyle ?? 'fenced'
  });
  return service.turndown(cleanHtml).trim();
}

export function formatMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/[ \t]+$/g, '');

    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      if (inFence && out.length > 0 && out[out.length - 1] !== '') {
        out.push('');
      }
      out.push(line.trimStart());
      if (!inFence && i + 1 < lines.length && lines[i + 1].trim() !== '') {
        out.push('');
      }
      continue;
    }

    if (inFence) {
      out.push(line);
      continue;
    }

    // Normalize ATX headings (# Heading)
    const headingMatch = line.match(/^\s*(#{1,6})\s*(.*?)\s*#*$/);
    if (headingMatch && headingMatch[2].length > 0) {
      if (out.length > 0 && out[out.length - 1] !== '') {
        out.push('');
      }
      out.push(`${headingMatch[1]} ${headingMatch[2]}`);
      if (i + 1 < lines.length && lines[i + 1].trim() !== '') {
        out.push('');
      }
      continue;
    }

    // Normalize unordered bullet markers * or + to -
    line = line.replace(/^(\s*)[*+]\s+/, '$1- ');
    // Normalize ordered list spacing
    line = line.replace(/^(\s*\d+\.)\s+/, '$1 ');

    if (line === '' && out[out.length - 1] === '') {
      continue;
    }
    out.push(line);
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export interface ExtractedMarkdownLink {
  text: string;
  url: string;
  type: 'link' | 'image' | 'autolink' | 'reference';
  line: number;
}

export function extractMarkdownLinks(markdown: string): ExtractedMarkdownLink[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const results: ExtractedMarkdownLink[] = [];
  let inFence = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const lineNo = idx + 1;
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    // Reference definitions: [id]: https://...
    const refDef = line.match(/^\s*\[([^\]]+)\]:\s*(\S+)/);
    if (refDef) {
      results.push({
        text: refDef[1].trim(),
        url: refDef[2].replace(/^<|>$/g, ''),
        type: 'reference',
        line: lineNo
      });
      continue;
    }

    // Images and inline links
    const inlineRe = /(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let m: RegExpExecArray | null;
    while ((m = inlineRe.exec(line)) !== null) {
      results.push({
        text: m[2] || (m[1] === '!' ? 'Image' : m[3]),
        url: m[3],
        type: m[1] === '!' ? 'image' : 'link',
        line: lineNo
      });
    }

    // Autolinks <https://...>
    const autoRe = /<(https?:\/\/[^>\s]+)>/g;
    while ((m = autoRe.exec(line)) !== null) {
      results.push({
        text: m[1],
        url: m[1],
        type: 'autolink',
        line: lineNo
      });
    }
  }

  return results;
}

export interface TocHeading {
  depth: number;
  title: string;
  slug: string;
  line: number;
}

export interface MarkdownTocOptions {
  minDepth?: number;
  maxDepth?: number;
  ordered?: boolean;
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function generateMarkdownToc(
  markdown: string,
  opts: MarkdownTocOptions = {}
): { toc: string; headings: TocHeading[] } {
  const minDepth = Math.max(1, opts.minDepth ?? 1);
  const maxDepth = Math.min(6, opts.maxDepth ?? 4);
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const slugCounts = new Map<string, number>();
  const headings: TocHeading[] = [];
  let inFence = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (!match) continue;
    const depth = match[1].length;
    if (depth < minDepth || depth > maxDepth) continue;

    const title = match[2].trim();
    const baseSlug = slugifyHeading(title) || 'section';
    const count = slugCounts.get(baseSlug) ?? 0;
    slugCounts.set(baseSlug, count + 1);
    const slug = count === 0 ? baseSlug : `${baseSlug}-${count}`;

    headings.push({ depth, title, slug, line: idx + 1 });
  }

  const baseLevel = headings.length > 0 ? Math.min(...headings.map((h) => h.depth)) : minDepth;
  const bullet = opts.ordered ? '1.' : '-';
  const toc = headings
    .map((h) => `${'  '.repeat(Math.max(0, h.depth - baseLevel))}${bullet} [${h.title}](#${h.slug})`)
    .join('\n');

  return { toc, headings };
}

// ---------------------------------------------------------------------------
// 4. BusyTeX / Siglum LaTeX Compiler Bridge (MV3 CSP & Offline Safe)
// ---------------------------------------------------------------------------

export interface BusyTexConfig {
  workerUrl: string;
  wasmUrl: string;
  jsUrl: string;
  bundlesUrl: string;
  enableCtan: false;
  enableLazyFS: false;
  ctanProxyUrl: null;
}

export function getBusyTexConfig(): BusyTexConfig {
  return {
    workerUrl: resolveAssetUrl('/tex/tex-worker.js'),
    wasmUrl: resolveAssetUrl('/tex/wasm/busytex.wasm'),
    jsUrl: resolveAssetUrl('/tex/wasm/busytex.js'),
    bundlesUrl: resolveAssetUrl('/tex/bundles').replace(/\/+$/, ''),
    enableCtan: false,
    enableLazyFS: false,
    ctanProxyUrl: null
  };
}

export interface LatexDiagnostic {
  severity: 'error' | 'warning';
  line?: number;
  message: string;
}

export interface LatexOutlineItem {
  level: number;
  command: string;
  title: string;
  line: number;
}

export function extractLatexOutline(tex: string): LatexOutlineItem[] {
  const lines = tex.replace(/\r\n?/g, '\n').split('\n');
  const levels: Record<string, number> = {
    part: 0,
    chapter: 1,
    section: 2,
    subsection: 3,
    subsubsection: 4
  };
  const outline: LatexOutlineItem[] = [];
  const re = /\\(part|chapter|section|subsection|subsubsection)\*?(?:\[[^\]]*\])?\{([^}]+)\}/;

  for (let i = 0; i < lines.length; i++) {
    const cleanLine = lines[i].replace(/(^|[^\\])%.*$/, '$1');
    const m = cleanLine.match(re);
    if (m) {
      outline.push({
        level: levels[m[1]] ?? 2,
        command: m[1],
        title: m[2].trim(),
        line: i + 1
      });
    }
  }
  return outline;
}

export function parseTexDiagnostics(log: string): LatexDiagnostic[] {
  if (!log) return [];
  const diagnostics: LatexDiagnostic[] = [];
  const lines = log.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fileErr = line.match(/^(.+?):(\d+):\s*(.+)$/);
    if (fileErr) {
      diagnostics.push({
        severity: 'error',
        line: Number(fileErr[2]),
        message: fileErr[3].trim()
      });
      continue;
    }
    if (line.startsWith('! ')) {
      const nextLine = lines[i + 1] ?? '';
      const lineMatch = nextLine.match(/^l\.(\d+)/);
      diagnostics.push({
        severity: 'error',
        line: lineMatch ? Number(lineMatch[1]) : undefined,
        message: line.slice(2).trim()
      });
      continue;
    }
    if (/LaTeX Warning:|Package .* Warning:|Overfull \\hbox|Underfull \\hbox/i.test(line)) {
      const lineMatch = line.match(/line(?:s)?\s+(\d+)/i);
      diagnostics.push({
        severity: 'warning',
        line: lineMatch ? Number(lineMatch[1]) : undefined,
        message: line.trim()
      });
    }
  }
  return diagnostics;
}

export type LatexEngineChoice = 'pdflatex' | 'xelatex' | 'bibtex';

export interface LatexCompileCallbacks {
  onLog?: (msg: string) => void;
  onProgress?: (stage: string, detail: string) => void;
}

export function createLatexCompiler(callbacks: LatexCompileCallbacks = {}): SiglumCompiler {
  const cfg = getBusyTexConfig();
  return new SiglumCompiler({
    workerUrl: cfg.workerUrl,
    wasmUrl: cfg.wasmUrl,
    jsUrl: cfg.jsUrl,
    bundlesUrl: cfg.bundlesUrl,
    enableCtan: cfg.enableCtan,
    enableLazyFS: cfg.enableLazyFS,
    ctanProxyUrl: cfg.ctanProxyUrl as unknown as string,
    onLog: callbacks.onLog,
    onProgress: callbacks.onProgress
  });
}

export type { CompileResult };

export const DEFAULT_LATEX_MAIN = `\\documentclass[11pt,a4paper]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath,amssymb}
\\usepackage{hyperref}

\\title{Offline \\LaTeX\\ Research Note}
\\author{Jellykit Local Workspace}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
This document is compiled 100\\% locally inside your browser using BusyTeX WebAssembly. Zero files leave your device.
\\end{abstract}

\\section{Introduction}
Browser-native typesetting enables reproducible papers and technical notes even completely offline. For foundational context, see~\\cite{knuth1984texbook}.

\\section{Mathematical Notation}
Gaussian normalization and Euler's identity render crisply via pdf\\LaTeX:
\\begin{equation}
  \\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}, \\qquad e^{i\\pi} + 1 = 0.
\\end{equation}

\\subsection{Summary Metrics}
\\begin{tabular}{@{}lcc@{}}
\\hline
Engine & Local Cache & Uploads \\\\
\\hline
pdf\\LaTeX & IndexedDB / SW & 0 bytes \\\\
Xe\\LaTeX  & IndexedDB / SW & 0 bytes \\\\
\\hline
\\end{tabular}

\\bibliographystyle{plain}
\\bibliography{references}
\\end{document}
`;

export const DEFAULT_LATEX_BIB = `@book{knuth1984texbook,
  author    = {Donald E. Knuth},
  title     = {The {\\TeX}book},
  year      = {1984},
  publisher = {Addison-Wesley}
}
`;

export interface LatexProject {
  id: string;
  name: string;
  mainFile: string;
  files: Record<string, string>;
  updatedAt: number;
}

export function createDefaultLatexProject(id = 'default-note'): LatexProject {
  return {
    id,
    name: 'Research Note',
    mainFile: 'main.tex',
    files: {
      'main.tex': DEFAULT_LATEX_MAIN,
      'references.bib': DEFAULT_LATEX_BIB
    },
    updatedAt: Date.now()
  };
}

export async function idbGetAllLatexProjects(): Promise<LatexProject[]> {
  try {
    const db = await openLocalDb();
    if (!db) return [];
    return await new Promise((resolve) => {
      const tx = db.transaction('latexProjects', 'readonly');
      const req = tx.objectStore('latexProjects').getAll();
      req.onsuccess = () => resolve((req.result as LatexProject[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function idbSaveLatexProject(project: LatexProject): Promise<void> {
  try {
    const db = await openLocalDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction('latexProjects', 'readwrite');
      tx.objectStore('latexProjects').put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB write errors
  }
}

export async function idbDeleteLatexProject(id: string): Promise<void> {
  try {
    const db = await openLocalDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction('latexProjects', 'readwrite');
      tx.objectStore('latexProjects').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB delete errors
  }
}

export interface LatexHighlightToken {
  text: string;
  kind: 'plain' | 'comment' | 'command' | 'math' | 'brace';
}

export function tokenizeLatexLine(line: string): LatexHighlightToken[] {
  const tokenRe = /(%.*$)|(\\[a-zA-Z@]+\*?)|(\$[^$\n]*\$)|([{}[\]])/g;
  const tokens: LatexHighlightToken[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(line)) !== null) {
    if (m.index > last) {
      tokens.push({ text: line.slice(last, m.index), kind: 'plain' });
    }
    const kind: LatexHighlightToken['kind'] = m[1]
      ? 'comment'
      : m[2]
        ? 'command'
        : m[3]
          ? 'math'
          : 'brace';
    tokens.push({ text: m[0], kind });
    last = m.index + m[0].length;
  }
  if (last < line.length) {
    tokens.push({ text: line.slice(last), kind: 'plain' });
  }
  return tokens.length > 0 ? tokens : [{ text: ' ', kind: 'plain' }];
}

export function exportLatexProjectZip(
  files: Record<string, string>,
  pdfBytes?: Uint8Array | null
): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, content] of Object.entries(files)) {
    entries[name] = strToU8(content);
  }
  if (pdfBytes) {
    entries['output.pdf'] = pdfBytes;
  }
  return zipSync(entries);
}

export async function parseImportedLatexFiles(
  fileList: FileList
): Promise<{ imported: Record<string, string>; firstTex: string }> {
  const imported: Record<string, string> = {};
  let firstTex = '';
  for (const f of Array.from(fileList)) {
    if (f.name.toLowerCase().endsWith('.zip')) {
      const unzipped = unzipSync(new Uint8Array(await f.arrayBuffer()));
      for (const [innerPath, bytes] of Object.entries(unzipped)) {
        if (/\.(tex|bib|sty|cls|txt|md)$/i.test(innerPath) && bytes.byteLength > 0) {
          const base = innerPath.split('/').pop() || innerPath;
          imported[base] = strFromU8(bytes);
          if (!firstTex && base.endsWith('.tex')) firstTex = base;
        }
      }
    } else {
      imported[f.name] = await f.text();
      if (!firstTex && f.name.endsWith('.tex')) firstTex = f.name;
    }
  }
  return { imported, firstTex };
}

export async function renderPdfBytesToContainer(
  container: HTMLElement,
  pdfBytes: Uint8Array,
  zoom: number,
  isCancelled: () => boolean
): Promise<number> {
  pdfjsLib.GlobalWorkerOptions.workerSrc = resolveAssetUrl('/pdfjs/pdf.worker.min.mjs');
  const pdfDoc = await pdfjsLib.getDocument({
    data: pdfBytes.slice(0),
    cMapUrl: resolveAssetUrl('/pdfjs/cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: resolveAssetUrl('/pdfjs/standard_fonts/')
  }).promise;

  if (isCancelled()) {
    await pdfDoc.destroy();
    return 0;
  }

  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    if (isCancelled()) break;
    const viewport = page.getViewport({ scale: 1.35 * zoom });
    const canvas = document.createElement('canvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;
    canvas.className = 'mx-auto bg-white border-2 border-[#111111] shadow-[4px_4px_0_#111111] block';
    canvas.setAttribute('data-testid', `latex-pdf-page-${pageNum}`);
    container.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await page.render({ canvasContext: ctx, viewport }).promise;
    }
  }
  return pdfDoc.numPages;
}

export function downloadTextOrBytes(
  filename: string,
  data: string | Uint8Array,
  mime = 'text/plain;charset=utf-8'
): void {
  const blobPart: BlobPart = typeof data === 'string' ? data : new Uint8Array(data);
  const blob = new Blob([blobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const M33_TOOL_SAMPLES: Record<string, string> = {
  'find-replace': 'alpha beta gamma\nalpha delta alpha\nomega beta alpha',
  'line-numbers': 'First line\nSecond line\n\nFourth line',
  'remove-duplicate-lines': 'apple\nbanana\napple\nCherry\ncherry\nbanana',
  'remove-empty-lines': 'Row one\n\n   \nRow two\n\nRow three',
  'remove-extra-spaces': 'Too   many    spaces\t\there\n\n\n\nAnd   blank lines',
  'reverse-lines': 'Step 1: Parse\nStep 2: Transform\nStep 3: Export',
  'shuffle-lines': 'Item A\nItem B\nItem C\nItem D\nItem E',
  'sort-lines': 'item-10\nitem-2\nitem-1\nBanana\napple',
  'trim-whitespace': '   leading space\ntrailing space   \n  both sides  ',
  'smart-quotes': '"Hello," she said, "it\'s a \'local\' browser tool -- really!"',
  'strip-html-tags': '<article><h1>Local Note</h1><p>Safe &amp; <strong>clean</strong> text.</p><script>alert(1)</script></article>',
  'text-cleaner': 'Hello\u200B\u00A0World!\r\n\r\n\r\nLine\t\twith   extra\u200B spaces.',
  'html-to-markdown': '<h1>Jellykit Guide</h1><p>Edit <strong>Markdown</strong> and <code>code</code> locally.</p><ul><li>Zero uploads</li><li>Offline ready</li></ul>',
  'markdown-formatter': '#   Messy Heading\n*  First item\n+   Second item\n```ts\nconst x=1;\n```',
  'markdown-link-extractor': '# Resources\nRead [Docs](https://example.com/docs) and ![Logo](https://example.com/logo.png).\nAlso see <https://example.org/spec>.\n[ref]: https://example.net/ref',
  'markdown-toc': '# Overview\n## Installation\n### Browser Extension\n## Architecture\n### Local Engines\n## FAQ',
  'markdown-editor': '# Local Markdown Workspace\n\nWrite **Markdown** with live sanitized HTML and KaTeX math: $E = mc^2$.\n\n$$\n\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}\n$$\n\n- Zero server uploads\n- Instant DOMPurify sanitization',
  'markdown-preview': '# Document Preview\n\nInspect formatted prose, tables, and math $a^2 + b^2 = c^2$ safely offline.\n\n| Feature | Status |\n| --- | --- |\n| Local | Yes |\n| Sanitized | Yes |',
  'markdown-to-html': '# Hello Jellykit\n\nConvert **Markdown** into clean, `DOMPurify`-sanitized HTML.\n\n- Fast\n- Private'
};


