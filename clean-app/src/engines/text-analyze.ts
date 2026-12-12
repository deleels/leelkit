export interface CharacterStats {
  total: number;
  withoutSpaces: number;
  utf16Length: number;
  bytes: number;
  letters: number;
  digits: number;
  punctuation: number;
  whitespace: number;
  nonAscii: number;
}

export interface WordStats {
  total: number;
  unique: number;
  avgLength: number;
  longestWord: string;
  longestLength: number;
  singleCharWords: number;
}

export interface SentenceStats {
  total: number;
  avgWords: number;
  avgChars: number;
  shortestWords: number;
  longestWords: number;
}

export interface ParagraphStats {
  total: number;
  avgWords: number;
  avgSentences: number;
  avgChars: number;
  longestParagraphWords: number;
}

export interface LineStats {
  total: number;
  nonEmpty: number;
  empty: number;
  whitespaceOnly: number;
  maxLength: number;
  avgLength: number;
  lineEnding: 'LF' | 'CRLF' | 'CR' | 'Mixed' | 'None';
}

export interface ReadingTimeOptions {
  readingWpm?: number;
  speakingWpm?: number;
}

export interface ReadingTimeStats {
  words: number;
  characters: number;
  readingWpm: number;
  speakingWpm: number;
  readingSeconds: number;
  speakingSeconds: number;
  readingFormatted: string;
  speakingFormatted: string;
  presets: {
    reading: Array<{ label: string; wpm: number; formatted: string }>;
    speaking: Array<{ label: string; wpm: number; formatted: string }>;
  };
}

export interface FrequencyEntry {
  label: string;
  count: number;
  percent: number;
}

export interface TextAnalysisResult {
  chars: CharacterStats;
  words: WordStats;
  sentences: SentenceStats;
  paragraphs: ParagraphStats;
  lines: LineStats;
  reading: ReadingTimeStats;
  lexicalDiversity: number;
  fleschReadingEase: number;
  fleschKincaidGrade: number;
  topWords: FrequencyEntry[];
  topChars: FrequencyEntry[];
}

export interface DuplicateWordOptions {
  caseSensitive?: boolean;
  minCount?: number;
  minLength?: number;
  ignoreStopWords?: boolean;
}

export interface DuplicateWordResult {
  totalWords: number;
  uniqueWords: number;
  duplicateTypes: number;
  duplicateOccurrences: number;
  items: FrequencyEntry[];
}

export interface RepeatedPhraseOptions {
  minN?: number;
  maxN?: number;
  minCount?: number;
  caseSensitive?: boolean;
  crossSentence?: boolean;
}

export interface RepeatedPhraseEntry {
  phrase: string;
  n: number;
  count: number;
  percent: number;
}

export interface RepeatedPhraseResult {
  totalCandidates: number;
  repeatedCount: number;
  items: RepeatedPhraseEntry[];
}

export interface WhitespaceOptions {
  showSpaces?: boolean;
  showTabs?: boolean;
  showLineBreaks?: boolean;
  showNbsp?: boolean;
  showZeroWidth?: boolean;
}

export type WhitespaceTokenKind = 'text' | 'space' | 'tab' | 'lf' | 'crlf' | 'cr' | 'nbsp' | 'zw';

export interface WhitespaceToken {
  kind: WhitespaceTokenKind;
  raw: string;
  display: string;
}

export interface WhitespaceStats {
  spaces: number;
  tabs: number;
  lf: number;
  crlf: number;
  cr: number;
  nbsp: number;
  zeroWidth: number;
  trailingWhitespaceLines: number;
  totalWhitespace: number;
}

export interface WhitespaceVisualization {
  rendered: string;
  tokens: WhitespaceToken[];
  stats: WhitespaceStats;
}

export interface ExtractOptions {
  deduplicate?: boolean;
  sort?: 'appearance' | 'asc' | 'desc';
  caseSensitive?: boolean;
}

export interface ExtractResult {
  totalFound: number;
  uniqueCount: number;
  items: string[];
  counts: Record<string, number>;
}

export interface NumberExtractOptions extends ExtractOptions {
  includeDecimals?: boolean;
  includeNegatives?: boolean;
}

export interface NumberExtractResult extends ExtractResult {
  numericValues: number[];
  sum: number;
  min: number | null;
  max: number | null;
  average: number | null;
}

export interface UrlExtractOptions extends ExtractOptions {
  includeWww?: boolean;
}

type SegmenterLike = {
  segment(input: string): Iterable<{ segment: string; isWordLike?: boolean }>;
};

const segmenterCache = new Map<string, SegmenterLike | null>();

function getSegmenter(granularity: 'grapheme' | 'word' | 'sentence', locale = 'en'): SegmenterLike | null {
  const key = `${granularity}:${locale}`;
  if (segmenterCache.has(key)) {
    return segmenterCache.get(key) ?? null;
  }
  let instance: SegmenterLike | null = null;
  try {
    const IntlAny = Intl as unknown as {
      Segmenter?: new (loc: string, opts: { granularity: string }) => SegmenterLike;
    };
    if (typeof IntlAny.Segmenter === 'function') {
      instance = new IntlAny.Segmenter(locale, { granularity });
    }
  } catch {
    instance = null;
  }
  segmenterCache.set(key, instance);
  return instance;
}

export function segmentGraphemes(text: string): string[] {
  if (!text) return [];
  const seg = getSegmenter('grapheme');
  if (seg) {
    const out: string[] = [];
    for (const part of seg.segment(text)) {
      out.push(part.segment);
    }
    return out;
  }
  return Array.from(text);
}

export function countGraphemes(text: string): number {
  if (!text) return 0;
  const seg = getSegmenter('grapheme');
  if (seg) {
    let count = 0;
    for (const _part of seg.segment(text)) {
      count++;
    }
    return count;
  }
  return Array.from(text).length;
}

export function extractWordTokens(text: string, locale = 'en'): string[] {
  if (!text) return [];
  const seg = getSegmenter('word', locale);
  if (seg) {
    const words: string[] = [];
    for (const part of seg.segment(text)) {
      if (part.isWordLike) {
        words.push(part.segment);
      }
    }
    return words;
  }
  return text.match(/[\p{L}\p{N}_]+/gu) ?? [];
}

export function extractSentences(text: string, locale = 'en'): string[] {
  if (!text.trim()) return [];
  const seg = getSegmenter('sentence', locale);
  if (seg) {
    const sentences: string[] = [];
    for (const part of seg.segment(text)) {
      const trimmed = part.segment.trim();
      if (trimmed.length > 0) {
        sentences.push(trimmed);
      }
    }
    return sentences;
  }
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const textEncoder = new TextEncoder();

export function countCharacters(text: string): CharacterStats {
  const graphemes = segmentGraphemes(text);
  let whitespace = 0;
  let letters = 0;
  let digits = 0;
  let punctuation = 0;
  let nonAscii = 0;

  for (const g of graphemes) {
    if (/^\s+$/u.test(g)) {
      whitespace++;
    } else if (/^\p{L}/u.test(g)) {
      letters++;
    } else if (/^\p{N}/u.test(g)) {
      digits++;
    } else if (/^\p{P}/u.test(g)) {
      punctuation++;
    }
    const cp = g.codePointAt(0) ?? 0;
    if (cp > 127) {
      nonAscii++;
    }
  }

  return {
    total: graphemes.length,
    withoutSpaces: graphemes.length - whitespace,
    utf16Length: text.length,
    bytes: textEncoder.encode(text).length,
    letters,
    digits,
    punctuation,
    whitespace,
    nonAscii
  };
}

export function countWords(text: string): WordStats {
  const tokens = extractWordTokens(text);
  if (tokens.length === 0) {
    return {
      total: 0,
      unique: 0,
      avgLength: 0,
      longestWord: '',
      longestLength: 0,
      singleCharWords: 0
    };
  }

  const uniqueSet = new Set<string>();
  let totalLen = 0;
  let longestWord = '';
  let longestLength = 0;
  let singleCharWords = 0;

  for (const token of tokens) {
    uniqueSet.add(token.toLowerCase());
    const len = countGraphemes(token);
    totalLen += len;
    if (len === 1) singleCharWords++;
    if (len > longestLength) {
      longestLength = len;
      longestWord = token;
    }
  }

  return {
    total: tokens.length,
    unique: uniqueSet.size,
    avgLength: Number((totalLen / tokens.length).toFixed(2)),
    longestWord,
    longestLength,
    singleCharWords
  };
}

export function countSentences(text: string): SentenceStats {
  const sentences = extractSentences(text);
  if (sentences.length === 0) {
    return {
      total: 0,
      avgWords: 0,
      avgChars: 0,
      shortestWords: 0,
      longestWords: 0
    };
  }

  let wordSum = 0;
  let charSum = 0;
  let shortestWords = Infinity;
  let longestWords = 0;

  for (const s of sentences) {
    const wc = extractWordTokens(s).length;
    const cc = countGraphemes(s);
    wordSum += wc;
    charSum += cc;
    if (wc < shortestWords) shortestWords = wc;
    if (wc > longestWords) longestWords = wc;
  }

  return {
    total: sentences.length,
    avgWords: Number((wordSum / sentences.length).toFixed(1)),
    avgChars: Number((charSum / sentences.length).toFixed(1)),
    shortestWords: shortestWords === Infinity ? 0 : shortestWords,
    longestWords
  };
}

export function splitParagraphs(text: string, singleNewline = false): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const sep = singleNewline ? /\r?\n+/ : /(?:\r?\n\s*){2,}/;
  return trimmed
    .split(sep)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function countParagraphs(text: string, singleNewline = false): ParagraphStats {
  const paragraphs = splitParagraphs(text, singleNewline);
  if (paragraphs.length === 0) {
    return {
      total: 0,
      avgWords: 0,
      avgSentences: 0,
      avgChars: 0,
      longestParagraphWords: 0
    };
  }

  let wordSum = 0;
  let sentenceSum = 0;
  let charSum = 0;
  let longestParagraphWords = 0;

  for (const p of paragraphs) {
    const wc = extractWordTokens(p).length;
    const sc = extractSentences(p).length;
    const cc = countGraphemes(p);
    wordSum += wc;
    sentenceSum += sc;
    charSum += cc;
    if (wc > longestParagraphWords) longestParagraphWords = wc;
  }

  return {
    total: paragraphs.length,
    avgWords: Number((wordSum / paragraphs.length).toFixed(1)),
    avgSentences: Number((sentenceSum / paragraphs.length).toFixed(1)),
    avgChars: Number((charSum / paragraphs.length).toFixed(1)),
    longestParagraphWords
  };
}

export function countLines(text: string): LineStats {
  if (text.length === 0) {
    return {
      total: 0,
      nonEmpty: 0,
      empty: 0,
      whitespaceOnly: 0,
      maxLength: 0,
      avgLength: 0,
      lineEnding: 'None'
    };
  }

  const hasCrlf = /\r\n/.test(text);
  const withoutCrlf = text.replace(/\r\n/g, '');
  const hasLf = /\n/.test(withoutCrlf);
  const hasCr = /\r/.test(withoutCrlf);

  const endingFlags = [hasCrlf, hasLf, hasCr].filter(Boolean).length;
  let lineEnding: LineStats['lineEnding'] = 'None';
  if (endingFlags > 1) lineEnding = 'Mixed';
  else if (hasCrlf) lineEnding = 'CRLF';
  else if (hasLf) lineEnding = 'LF';
  else if (hasCr) lineEnding = 'CR';

  const lines = text.split(/\r\n|\r|\n/);
  let nonEmpty = 0;
  let empty = 0;
  let whitespaceOnly = 0;
  let maxLength = 0;
  let sumLength = 0;

  for (const line of lines) {
    const len = countGraphemes(line);
    sumLength += len;
    if (len > maxLength) maxLength = len;
    if (line.length === 0) {
      empty++;
    } else if (line.trim().length === 0) {
      empty++;
      whitespaceOnly++;
    } else {
      nonEmpty++;
    }
  }

  return {
    total: lines.length,
    nonEmpty,
    empty,
    whitespaceOnly,
    maxLength,
    avgLength: Number((sumLength / lines.length).toFixed(1)),
    lineEnding
  };
}

export function formatDurationSeconds(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0 sec';
  const rounded = Math.ceil(totalSeconds);
  if (rounded < 60) return `${rounded} sec`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (secs === 0) return `${mins} min`;
  return `${mins} min ${secs} sec`;
}

export function estimateReadingTime(text: string, options: ReadingTimeOptions = {}): ReadingTimeStats {
  const readingWpm = Math.max(40, Math.min(1000, Math.round(options.readingWpm ?? 200)));
  const speakingWpm = Math.max(40, Math.min(600, Math.round(options.speakingWpm ?? 130)));

  const words = extractWordTokens(text).length;
  const characters = countGraphemes(text);

  const readingSeconds = words > 0 ? Math.max(1, Math.ceil((words / readingWpm) * 60)) : 0;
  const speakingSeconds = words > 0 ? Math.max(1, Math.ceil((words / speakingWpm) * 60)) : 0;

  return {
    words,
    characters,
    readingWpm,
    speakingWpm,
    readingSeconds,
    speakingSeconds,
    readingFormatted: formatDurationSeconds(readingSeconds),
    speakingFormatted: formatDurationSeconds(speakingSeconds),
    presets: {
      reading: [
        { label: 'Slow', wpm: 150, formatted: formatDurationSeconds(words > 0 ? (words / 150) * 60 : 0) },
        { label: 'Average', wpm: 200, formatted: formatDurationSeconds(words > 0 ? (words / 200) * 60 : 0) },
        { label: 'Fast', wpm: 260, formatted: formatDurationSeconds(words > 0 ? (words / 260) * 60 : 0) }
      ],
      speaking: [
        { label: 'Slow', wpm: 110, formatted: formatDurationSeconds(words > 0 ? (words / 110) * 60 : 0) },
        { label: 'Average', wpm: 130, formatted: formatDurationSeconds(words > 0 ? (words / 130) * 60 : 0) },
        { label: 'Fast', wpm: 160, formatted: formatDurationSeconds(words > 0 ? (words / 160) * 60 : 0) }
      ]
    }
  };
}

export function estimateSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 1;
  if (clean.length <= 3) return 1;
  const stripped = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = stripped.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function analyzeText(text: string, options: ReadingTimeOptions = {}): TextAnalysisResult {
  const chars = countCharacters(text);
  const words = countWords(text);
  const sentences = countSentences(text);
  const paragraphs = countParagraphs(text);
  const lines = countLines(text);
  const reading = estimateReadingTime(text, options);

  const tokens = extractWordTokens(text);
  const wordFreq = new Map<string, number>();
  let totalSyllables = 0;

  for (const tok of tokens) {
    const lower = tok.toLowerCase();
    wordFreq.set(lower, (wordFreq.get(lower) ?? 0) + 1);
    totalSyllables += estimateSyllables(tok);
  }

  const topWords: FrequencyEntry[] = Array.from(wordFreq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 20)
    .map(([label, count]) => ({
      label,
      count,
      percent: words.total > 0 ? Number(((count / words.total) * 100).toFixed(1)) : 0
    }));

  const charFreq = new Map<string, number>();
  let nonWsChars = 0;
  for (const g of segmentGraphemes(text)) {
    if (/^\s+$/u.test(g)) continue;
    nonWsChars++;
    charFreq.set(g, (charFreq.get(g) ?? 0) + 1);
  }

  const topChars: FrequencyEntry[] = Array.from(charFreq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 15)
    .map(([label, count]) => ({
      label,
      count,
      percent: nonWsChars > 0 ? Number(((count / nonWsChars) * 100).toFixed(1)) : 0
    }));

  const lexicalDiversity =
    words.total > 0 ? Number(((words.unique / words.total) * 100).toFixed(1)) : 0;

  let fleschReadingEase = 0;
  let fleschKincaidGrade = 0;
  if (words.total > 0 && sentences.total > 0) {
    const asl = words.total / sentences.total;
    const asw = totalSyllables / words.total;
    fleschReadingEase = Number((206.835 - 1.015 * asl - 84.6 * asw).toFixed(1));
    fleschKincaidGrade = Number(Math.max(0, 0.39 * asl + 11.8 * asw - 15.59).toFixed(1));
  }

  return {
    chars,
    words,
    sentences,
    paragraphs,
    lines,
    reading,
    lexicalDiversity,
    fleschReadingEase,
    fleschKincaidGrade,
    topWords,
    topChars
  };
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'but', 'by', 'can', 'could',
  'did', 'do', 'does', 'for', 'from', 'had', 'has', 'have', 'he', 'her', 'his',
  'i', 'in', 'into', 'is', 'it', 'its', 'me', 'my', 'not', 'of', 'on', 'or',
  'our', 'she', 'so', 'that', 'the', 'their', 'them', 'there', 'they', 'this',
  'to', 'us', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who',
  'will', 'with', 'would', 'you', 'your'
]);

export function findDuplicateWords(
  text: string,
  options: DuplicateWordOptions = {}
): DuplicateWordResult {
  const caseSensitive = options.caseSensitive ?? false;
  const minCount = Math.max(2, options.minCount ?? 2);
  const minLength = Math.max(1, options.minLength ?? 1);
  const ignoreStopWords = options.ignoreStopWords ?? false;

  const tokens = extractWordTokens(text);
  const counts = new Map<string, number>();

  for (const raw of tokens) {
    const normalized = caseSensitive ? raw : raw.toLowerCase();
    if (countGraphemes(normalized) < minLength) continue;
    if (ignoreStopWords && STOP_WORDS.has(normalized.toLowerCase())) continue;
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }

  const items: FrequencyEntry[] = Array.from(counts.entries())
    .filter(([, c]) => c >= minCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, count]) => ({
      label,
      count,
      percent: tokens.length > 0 ? Number(((count / tokens.length) * 100).toFixed(1)) : 0
    }));

  const duplicateOccurrences = items.reduce((sum, item) => sum + item.count, 0);

  return {
    totalWords: tokens.length,
    uniqueWords: counts.size,
    duplicateTypes: items.length,
    duplicateOccurrences,
    items
  };
}

export function findRepeatedPhrases(
  text: string,
  options: RepeatedPhraseOptions = {}
): RepeatedPhraseResult {
  const minN = Math.max(2, Math.min(8, options.minN ?? 2));
  const maxN = Math.max(minN, Math.min(10, options.maxN ?? 4));
  const minCount = Math.max(2, options.minCount ?? 2);
  const caseSensitive = options.caseSensitive ?? false;
  const crossSentence = options.crossSentence ?? false;

  const clauses = crossSentence ? [text] : text.split(/[.!?;:\r\n]+/);
  const phraseCounts = new Map<string, { n: number; count: number }>();
  let totalCandidates = 0;

  for (const clause of clauses) {
    const rawWords = extractWordTokens(clause);
    if (rawWords.length < minN) continue;
    const words = caseSensitive ? rawWords : rawWords.map((w) => w.toLowerCase());

    for (let n = minN; n <= maxN; n++) {
      if (words.length < n) continue;
      for (let i = 0; i <= words.length - n; i++) {
        totalCandidates++;
        const phrase = words.slice(i, i + n).join(' ');
        const existing = phraseCounts.get(phrase);
        if (existing) {
          existing.count++;
        } else {
          phraseCounts.set(phrase, { n, count: 1 });
        }
      }
    }
  }

  const items: RepeatedPhraseEntry[] = Array.from(phraseCounts.entries())
    .filter(([, meta]) => meta.count >= minCount)
    .sort((a, b) => b[1].count - a[1].count || b[1].n - a[1].n || a[0].localeCompare(b[0]))
    .map(([phrase, meta]) => ({
      phrase,
      n: meta.n,
      count: meta.count,
      percent: totalCandidates > 0 ? Number(((meta.count / totalCandidates) * 100).toFixed(2)) : 0
    }));

  return {
    totalCandidates,
    repeatedCount: items.length,
    items
  };
}

const ZERO_WIDTH_RE = /^[\u200B\u200C\u200D\u2060\uFEFF]$/;

export function visualizeWhitespace(
  text: string,
  options: WhitespaceOptions = {}
): WhitespaceVisualization {
  const showSpaces = options.showSpaces ?? true;
  const showTabs = options.showTabs ?? true;
  const showLineBreaks = options.showLineBreaks ?? true;
  const showNbsp = options.showNbsp ?? true;
  const showZeroWidth = options.showZeroWidth ?? true;

  const tokens: WhitespaceToken[] = [];
  const stats: WhitespaceStats = {
    spaces: 0,
    tabs: 0,
    lf: 0,
    crlf: 0,
    cr: 0,
    nbsp: 0,
    zeroWidth: 0,
    trailingWhitespaceLines: 0,
    totalWhitespace: 0
  };

  if (text.length > 0) {
    for (const line of text.split(/\r\n|\r|\n/)) {
      if (/[ \t\u00A0]+$/.test(line)) {
        stats.trailingWhitespaceLines++;
      }
    }
  }

  let textBuffer = '';
  const flushText = () => {
    if (textBuffer.length > 0) {
      tokens.push({ kind: 'text', raw: textBuffer, display: textBuffer });
      textBuffer = '';
    }
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\r' && text[i + 1] === '\n') {
      flushText();
      stats.crlf++;
      stats.totalWhitespace++;
      tokens.push({ kind: 'crlf', raw: '\r\n', display: showLineBreaks ? '↵\n' : '\r\n' });
      i++;
    } else if (ch === '\n') {
      flushText();
      stats.lf++;
      stats.totalWhitespace++;
      tokens.push({ kind: 'lf', raw: '\n', display: showLineBreaks ? '↵\n' : '\n' });
    } else if (ch === '\r') {
      flushText();
      stats.cr++;
      stats.totalWhitespace++;
      tokens.push({ kind: 'cr', raw: '\r', display: showLineBreaks ? '↵\n' : '\r' });
    } else if (ch === ' ') {
      flushText();
      stats.spaces++;
      stats.totalWhitespace++;
      tokens.push({ kind: 'space', raw: ' ', display: showSpaces ? '·' : ' ' });
    } else if (ch === '\t') {
      flushText();
      stats.tabs++;
      stats.totalWhitespace++;
      tokens.push({ kind: 'tab', raw: '\t', display: showTabs ? '→' : '\t' });
    } else if (ch === '\u00A0') {
      flushText();
      stats.nbsp++;
      stats.totalWhitespace++;
      tokens.push({ kind: 'nbsp', raw: '\u00A0', display: showNbsp ? '⍽' : '\u00A0' });
    } else if (ZERO_WIDTH_RE.test(ch)) {
      flushText();
      stats.zeroWidth++;
      stats.totalWhitespace++;
      tokens.push({ kind: 'zw', raw: ch, display: showZeroWidth ? '␣' : '' });
    } else {
      textBuffer += ch;
    }
  }
  flushText();

  const rendered = tokens.map((t) => t.display).join('');
  return { rendered, tokens, stats };
}

function finalizeExtracted(rawMatches: string[], options: ExtractOptions = {}): ExtractResult {
  const deduplicate = options.deduplicate ?? true;
  const sort = options.sort ?? 'appearance';
  const caseSensitive = options.caseSensitive ?? false;

  const counts: Record<string, number> = {};
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const item of rawMatches) {
    const key = caseSensitive ? item : item.toLowerCase();
    counts[item] = (counts[item] ?? 0) + 1;
    if (deduplicate) {
      if (!seen.has(key)) {
        seen.add(key);
        ordered.push(item);
      }
    } else {
      ordered.push(item);
    }
  }

  let items = ordered;
  if (sort === 'asc') {
    items = [...ordered].sort((a, b) => a.localeCompare(b));
  } else if (sort === 'desc') {
    items = [...ordered].sort((a, b) => b.localeCompare(a));
  }

  return {
    totalFound: rawMatches.length,
    uniqueCount: seen.size > 0 ? seen.size : new Set(rawMatches.map((m) => (caseSensitive ? m : m.toLowerCase()))).size,
    items,
    counts
  };
}

export function extractEmails(text: string, options: ExtractOptions = {}): ExtractResult {
  const matches: string[] = [];
  const regex = /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+/g;
  for (const m of text.matchAll(regex)) {
    const email = m[0].replace(/\.+$/, '');
    const parts = email.split('@');
    if (parts.length !== 2) continue;
    const [local, domain] = parts;
    if (!local || local.startsWith('.') || local.endsWith('.') || local.includes('..')) continue;
    const tld = domain.split('.').pop() ?? '';
    if (tld.length < 2 || !/[a-zA-Z]{2,}/.test(tld)) continue;
    matches.push(email);
  }
  return finalizeExtracted(matches, options);
}

export function extractHashtags(text: string, options: ExtractOptions = {}): ExtractResult {
  const regex = /(?<![\p{L}\p{N}_&])#([\p{L}\p{N}_]{1,100})/gu;
  const matches: string[] = [];
  for (const m of text.matchAll(regex)) {
    matches.push(`#${m[1]}`);
  }
  return finalizeExtracted(matches, options);
}

export function extractMentions(text: string, options: ExtractOptions = {}): ExtractResult {
  const regex = /(?<![\p{L}\p{N}_.])@([a-zA-Z0-9_](?:[a-zA-Z0-9_.]*[a-zA-Z0-9_])?)/gu;
  const matches: string[] = [];
  for (const m of text.matchAll(regex)) {
    matches.push(`@${m[1]}`);
  }
  return finalizeExtracted(matches, options);
}

export function extractNumbers(
  text: string,
  options: NumberExtractOptions = {}
): NumberExtractResult {
  const includeDecimals = options.includeDecimals ?? true;
  const includeNegatives = options.includeNegatives ?? true;

  const pattern = includeDecimals
    ? /(?<![\d.])(?:(?<![\p{L}\p{N}.])[-+])?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?![\d.])/gu
    : /(?<![\d.])(?:(?<![\p{L}\p{N}.])[-+])?(?:\d{1,3}(?:,\d{3})+|\d+)(?![\d.])/gu;

  const rawMatches: string[] = [];
  for (const m of text.matchAll(pattern)) {
    let valStr = m[0];
    if (!includeNegatives && valStr.startsWith('-')) {
      valStr = valStr.slice(1);
    }
    if (valStr.startsWith('+')) {
      valStr = valStr.slice(1);
    }
    rawMatches.push(valStr);
  }

  const base = finalizeExtracted(rawMatches, { ...options, caseSensitive: true });
  const numericValues = base.items
    .map((s) => Number(s.replace(/,/g, '')))
    .filter((n) => Number.isFinite(n));

  if (numericValues.length === 0) {
    return { ...base, numericValues: [], sum: 0, min: null, max: null, average: null };
  }

  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const n of numericValues) {
    sum += n;
    if (n < min) min = n;
    if (n > max) max = n;
  }

  return {
    ...base,
    numericValues,
    sum: Number(sum.toFixed(6)),
    min,
    max,
    average: Number((sum / numericValues.length).toFixed(4))
  };
}

export function extractPhoneNumbers(text: string, options: ExtractOptions = {}): ExtractResult {
  const regex =
    /(?<![\dA-Za-z])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?:[\s.-]?\d{1,4})?(?![\dA-Za-z])/g;

  const matches: string[] = [];
  for (const m of text.matchAll(regex)) {
    const candidate = m[0].trim();
    const digitsOnly = candidate.replace(/\D/g, '');
    if (digitsOnly.length < 7 || digitsOnly.length > 15) continue;
    // Skip dotted IPv4-like sequences (e.g. 192.168.100.1)
    if ((candidate.match(/\./g) ?? []).length >= 3) continue;
    matches.push(candidate);
  }
  return finalizeExtracted(matches, { ...options, caseSensitive: true });
}

function cleanTrailingUrlPunctuation(raw: string): string {
  let url = raw;
  while (url.length > 0) {
    const last = url[url.length - 1];
    if (/[.,;:!?]/.test(last)) {
      url = url.slice(0, -1);
      continue;
    }
    if (last === ')') {
      const openCount = (url.match(/\(/g) ?? []).length;
      const closeCount = (url.match(/\)/g) ?? []).length;
      if (closeCount > openCount) {
        url = url.slice(0, -1);
        continue;
      }
    }
    if (last === ']') {
      const openCount = (url.match(/\[/g) ?? []).length;
      const closeCount = (url.match(/\]/g) ?? []).length;
      if (closeCount > openCount) {
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return url;
}

export function extractUrls(text: string, options: UrlExtractOptions = {}): ExtractResult {
  const includeWww = options.includeWww ?? true;
  const regex = includeWww
    ? /(?:https?:\/\/|(?<![\w.])www\.)[^\s<>"'`]+/gi
    : /https?:\/\/[^\s<>"'`]+/gi;

  const matches: string[] = [];
  for (const m of text.matchAll(regex)) {
    const cleaned = cleanTrailingUrlPunctuation(m[0]);
    if (cleaned.length > 7) {
      matches.push(cleaned);
    }
  }
  return finalizeExtracted(matches, options);
}

function csvEscape(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatListAsTxt(items: string[]): string {
  return items.join('\n');
}

export function formatListAsCsv(
  items: string[],
  counts: Record<string, number>,
  header = 'value'
): string {
  const lines = [`${csvEscape(header)},count`];
  for (const item of items) {
    lines.push(`${csvEscape(item)},${csvEscape(counts[item] ?? 1)}`);
  }
  return lines.join('\n');
}

export function formatFrequencyAsCsv(
  rows: Array<{ label: string; count: number; percent: number; n?: number }>,
  labelHeader = 'item',
  includeN = false
): string {
  const header = includeN ? `${csvEscape(labelHeader)},words,count,percent` : `${csvEscape(labelHeader)},count,percent`;
  const lines = [header];
  for (const row of rows) {
    if (includeN) {
      lines.push(`${csvEscape(row.label)},${csvEscape(row.n ?? 0)},${csvEscape(row.count)},${csvEscape(`${row.percent}%`)}`);
    } else {
      lines.push(`${csvEscape(row.label)},${csvEscape(row.count)},${csvEscape(`${row.percent}%`)}`);
    }
  }
  return lines.join('\n');
}

export const M32_EXTRACTOR_SLUGS = new Set([
  'extract-emails',
  'extract-hashtags',
  'extract-mentions',
  'extract-numbers',
  'extract-phone-numbers',
  'extract-urls'
]);

export interface CounterCardSpec {
  label: string;
  value: string | number;
  sub?: string;
  accent?: string;
}

export interface CounterReport {
  cards: CounterCardSpec[];
  cols?: 2 | 3;
  previewList: string[];
  previewPrefix: string;
  summary: string;
  status: string;
}

export function buildCounterReport(
  slug: string,
  text: string,
  opts: { singleNewlinePara?: boolean; readingWpm?: number } = {}
): CounterReport | null {
  if (slug === 'character-counter') {
    const c = countCharacters(text);
    return {
      cols: 3,
      previewList: [],
      previewPrefix: '',
      cards: [
        { label: 'Characters (Graphemes)', value: c.total, accent: 'var(--accent-primary)' },
        { label: 'Without Whitespace', value: c.withoutSpaces, accent: 'var(--accent-success)' },
        { label: 'UTF-8 Bytes', value: c.bytes },
        { label: 'UTF-16 Units', value: c.utf16Length },
        { label: 'Letters', value: c.letters },
        { label: 'Digits', value: c.digits },
        { label: 'Punctuation', value: c.punctuation },
        { label: 'Whitespace', value: c.whitespace },
        { label: 'Non-ASCII', value: c.nonAscii }
      ],
      summary: `Characters: ${c.total}\nWithout whitespace: ${c.withoutSpaces}\nUTF-8 bytes: ${c.bytes}\nLetters: ${c.letters}\nDigits: ${c.digits}\nPunctuation: ${c.punctuation}`,
      status: `${c.total} chars · ${c.withoutSpaces} no spaces · ${c.bytes} bytes`
    };
  }
  if (slug === 'word-counter') {
    const c = countCharacters(text);
    const w = countWords(text);
    const r = estimateReadingTime(text, { readingWpm: opts.readingWpm });
    return {
      cols: 2,
      previewList: [],
      previewPrefix: '',
      cards: [
        { label: 'Total Words', value: w.total, accent: 'var(--accent-primary)' },
        { label: 'Unique Words', value: w.unique, accent: 'var(--accent-success)' },
        { label: 'Characters', value: c.total, sub: `${c.withoutSpaces} no spaces` },
        { label: 'Avg Word Length', value: w.avgLength, sub: 'graphemes/word' },
        { label: 'Longest Word', value: w.longestWord || '—', sub: `${w.longestLength} chars` },
        { label: 'Reading Time', value: r.readingFormatted, sub: `${r.readingWpm} WPM` }
      ],
      summary: `Words: ${w.total}\nUnique words: ${w.unique}\nCharacters: ${c.total}\nAvg word length: ${w.avgLength}\nLongest word: ${w.longestWord || '-'}`,
      status: `${w.total} words · ${w.unique} unique · ${c.total} chars`
    };
  }
  if (slug === 'sentence-counter') {
    const s = countSentences(text);
    return {
      cols: 2,
      previewList: extractSentences(text).slice(0, 50),
      previewPrefix: '#',
      cards: [
        { label: 'Sentences', value: s.total, accent: 'var(--accent-primary)' },
        { label: 'Avg Words / Sentence', value: s.avgWords, accent: 'var(--accent-success)' },
        { label: 'Avg Chars / Sentence', value: s.avgChars },
        { label: 'Min / Max Words', value: `${s.shortestWords} / ${s.longestWords}` }
      ],
      summary: `Sentences: ${s.total}\nAvg words/sentence: ${s.avgWords}\nAvg chars/sentence: ${s.avgChars}\nMin/Max words: ${s.shortestWords}/${s.longestWords}`,
      status: `${s.total} sentences · avg ${s.avgWords} words/sentence`
    };
  }
  if (slug === 'paragraph-counter') {
    const single = Boolean(opts.singleNewlinePara);
    const p = countParagraphs(text, single);
    return {
      cols: 2,
      previewList: splitParagraphs(text, single).slice(0, 40),
      previewPrefix: '¶',
      cards: [
        { label: 'Paragraphs', value: p.total, accent: 'var(--accent-primary)' },
        { label: 'Avg Words / Para', value: p.avgWords, accent: 'var(--accent-success)' },
        { label: 'Avg Sentences / Para', value: p.avgSentences },
        { label: 'Longest Para (Words)', value: p.longestParagraphWords }
      ],
      summary: `Paragraphs: ${p.total}\nAvg words/paragraph: ${p.avgWords}\nAvg sentences/paragraph: ${p.avgSentences}\nLongest paragraph: ${p.longestParagraphWords} words`,
      status: `${p.total} paragraphs · avg ${p.avgWords} words/paragraph`
    };
  }
  if (slug === 'line-counter') {
    const l = countLines(text);
    const w = countWords(text);
    return {
      cols: 2,
      previewList: [],
      previewPrefix: '',
      cards: [
        { label: 'Total Lines', value: l.total, accent: 'var(--accent-primary)' },
        { label: 'Non-Empty Lines', value: l.nonEmpty, accent: 'var(--accent-success)' },
        { label: 'Empty Lines', value: l.empty, sub: `${l.whitespaceOnly} whitespace-only` },
        { label: 'Max Line Length', value: l.maxLength, sub: `avg ${l.avgLength}` },
        { label: 'Line Endings', value: l.lineEnding },
        { label: 'Words', value: w.total }
      ],
      summary: `Total lines: ${l.total}\nNon-empty: ${l.nonEmpty}\nEmpty: ${l.empty}\nMax length: ${l.maxLength}\nLine ending: ${l.lineEnding}`,
      status: `${l.total} lines · ${l.nonEmpty} non-empty · ${l.lineEnding}`
    };
  }
  return null;
}

export function runExtractorBySlug(
  slug: string,
  text: string,
  opts: NumberExtractOptions & UrlExtractOptions
): ExtractResult | NumberExtractResult | null {
  switch (slug) {
    case 'extract-emails':
      return extractEmails(text, opts);
    case 'extract-hashtags':
      return extractHashtags(text, opts);
    case 'extract-mentions':
      return extractMentions(text, opts);
    case 'extract-numbers':
      return extractNumbers(text, opts);
    case 'extract-phone-numbers':
      return extractPhoneNumbers(text, opts);
    case 'extract-urls':
      return extractUrls(text, opts);
    default:
      return null;
  }
}

export const M32_SAMPLE_TEXTS: Record<string, string> = {
  'word-counter':
    'LeelKit processes every document locally inside your browser tab. No server uploads, no analytics, and instant word counting across multilingual Unicode text like café and 🚀.',
  'character-counter':
    'Count characters with grapheme precision: café, naïve, emojis like 👨‍👩‍👧‍👦, and line breaks!\nCheck UTF-8 bytes and non-whitespace length in real time.',
  'sentence-counter':
    'Short sentences improve clarity. Longer sentences let you explain nuanced details, compare alternatives, and connect ideas smoothly! How readable is your draft?',
  'paragraph-counter':
    'First paragraph introduces the core idea with clear, concise wording.\n\nSecond paragraph expands on details and provides concrete examples. It includes two sentences.\n\nThird paragraph wraps up with an actionable takeaway.',
  'line-counter':
    'alpha\nbeta\n\ngamma delta epsilon\n   \nzeta',
  'reading-time':
    'Estimating reading and speaking duration helps writers pace blog posts, newsletters, and keynote scripts. Most adults read around 200 words per minute silently, while comfortable presentation speech averages roughly 130 words per minute. Adjust the WPM sliders to match your audience and delivery style.',
  'text-analyzer':
    'Clean-room local software puts privacy first. Local software avoids network latency, protects sensitive documents, and works offline anywhere. Write clearly, measure lexical diversity, and inspect word and character frequencies right inside your browser.',
  'duplicate-word-finder':
    'The quick brown fox jumps over the lazy dog, while the quick fox watches the dog from the quiet hill. Quiet mornings make quiet paths.',
  'repeated-phrase-finder':
    'Client-side processing keeps user data private. Because client-side processing runs locally in the browser, client-side processing avoids server latency. In the browser, offline tools remain fast and reliable in the browser.',
  'whitespace-visualizer':
    'const greet = (name) => {\n\treturn "Hello,\u00A0" + name + "!";  \n};\n',
  'extract-emails':
    'Contact support@leelkit.example or sales.team+eu@acme.co.uk for billing. Duplicate: support@leelkit.example and dev-ops@sub.domain.org.',
  'extract-hashtags':
    'Building #LocalFirst tools with #WebAssembly and #TypeScript! Follow #localfirst updates or explore #CleanRoom2026.',
  'extract-mentions':
    'Shoutout to @example and @design_team for shipping v2! Note: alice@example.com is an email, not a mention, unlike @dev.ops.',
  'extract-numbers':
    'Q1 revenue reached $12,450.75 across 38 orders, with a -4.2% dip in returns and an average basket of 327.65.',
  'extract-phone-numbers':
    'US Office: +1 (415) 555-0199\nUK Desk: +44 20 7946 0958\nSupport: 800-555-0144 (repeat: +1 (415) 555-0199)\nDate 2026-12-06 ignored.',
  'extract-urls':
    'Docs: https://leelkit.example/docs/getting-started?tab=offline#top, API: http://localhost:4179/health, and www.mozilla.org/en-US/ (also https://leelkit.example/docs/getting-started?tab=offline#top).'
};
