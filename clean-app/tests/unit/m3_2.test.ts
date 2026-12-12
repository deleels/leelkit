import { describe, expect, it } from 'vitest';
import batchM32 from '../../src/tools/text/batch-m3-2';
import m32Locale from '../../src/i18n/tools/m3_2.json';
import { getModeMeta } from '../../src/i18n';
import { getModeDefinition } from '../../src/tools/registry';
import {
  analyzeText,
  buildCounterReport,
  countCharacters,
  countLines,
  countParagraphs,
  countSentences,
  countWords,
  estimateReadingTime,
  extractEmails,
  extractHashtags,
  extractMentions,
  extractNumbers,
  extractPhoneNumbers,
  extractUrls,
  findDuplicateWords,
  findRepeatedPhrases,
  formatFrequencyAsCsv,
  formatListAsCsv,
  formatListAsTxt,
  M32_SAMPLE_TEXTS,
  visualizeWhitespace
} from '../../src/engines/text-analyze';

const EXPECTED_SLUGS = [
  'character-counter',
  'duplicate-word-finder',
  'extract-emails',
  'extract-hashtags',
  'extract-mentions',
  'extract-numbers',
  'extract-phone-numbers',
  'extract-urls',
  'line-counter',
  'paragraph-counter',
  'reading-time',
  'repeated-phrase-finder',
  'sentence-counter',
  'text-analyzer',
  'whitespace-visualizer',
  'word-counter'
] as const;

describe('M3.2 Registry & Locale Metadata', () => {
  it('registers all 16 M3.2 tools with unique slugs and i18n entries', () => {
    expect(batchM32).toHaveLength(16);
    const slugs = batchM32.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of batchM32) {
      expect(tool.category).toBe('text');
      expect(tool.milestone).toBe('M3.2');
      expect(getModeDefinition(tool.slug)?.slug).toBe(tool.slug);
      const localeEntry = (m32Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(localeEntry?.name.length).toBeGreaterThan(2);
      expect(localeEntry?.shortDesc.length).toBeGreaterThan(10);
      expect(getModeMeta(tool.slug, 'en').name).toBe(localeEntry.name);
      expect(M32_SAMPLE_TEXTS[tool.slug]).toBeTruthy();
    }
  });
});

describe('M3.2 Counters, Reading Time & Analyzer', () => {
  it('character-counter handles grapheme clusters (emoji ZWJ, combining marks) & UTF-8 bytes', () => {
    const family = '👨‍👩‍👧‍👦'; // 1 grapheme, 11 UTF-16 code units, 25 UTF-8 bytes
    const combining = 'cafe\u0301'; // 4 graphemes
    const stats = countCharacters(`${family} ${combining}!`);
    expect(stats.total).toBe(7); // family(1) + space(1) + café(4) + !(1)
    expect(stats.withoutSpaces).toBe(6);
    expect(stats.whitespace).toBe(1);
    expect(stats.punctuation).toBe(1);
    expect(stats.bytes).toBeGreaterThan(stats.utf16Length);

    expect(countCharacters('').total).toBe(0);
    expect(buildCounterReport('character-counter', 'hi!')?.cards[0].value).toBe(3);
  });

  it('word-counter counts words, unique words, avg length, and longest word', () => {
    const stats = countWords('Hello hello, world! Clean-room engineering.');
    expect(stats.total).toBe(6);
    expect(stats.unique).toBe(5);
    expect(stats.longestWord).toBe('engineering');
    expect(stats.longestLength).toBe(11);
    expect(countWords('   ').total).toBe(0);
  });

  it('sentence-counter segments sentences accurately', () => {
    const stats = countSentences('First sentence. Second sentence! Is this third?');
    expect(stats.total).toBe(3);
    expect(stats.shortestWords).toBe(2);
    expect(stats.longestWords).toBe(3);
    expect(countSentences('').total).toBe(0);
  });

  it('paragraph-counter handles blank-line and single-newline modes', () => {
    const sample = 'Para one line 1.\nPara one line 2.\n\nPara two.';
    expect(countParagraphs(sample, false).total).toBe(2);
    expect(countParagraphs(sample, true).total).toBe(3);
    expect(countParagraphs('').total).toBe(0);
  });

  it('line-counter counts total, non-empty, empty, whitespace-only & line endings', () => {
    const crlf = countLines('one\r\ntwo\r\n\r\n   \r\nthree');
    expect(crlf.total).toBe(5);
    expect(crlf.nonEmpty).toBe(3);
    expect(crlf.empty).toBe(2);
    expect(crlf.whitespaceOnly).toBe(1);
    expect(crlf.maxLength).toBe(5);
    expect(crlf.lineEnding).toBe('CRLF');

    expect(countLines('a\nb\r\nc').lineEnding).toBe('Mixed');
    expect(countLines('').total).toBe(0);
  });

  it('reading-time computes reading & speaking durations with custom WPM', () => {
    const twoHundredWords = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ');
    const rt = estimateReadingTime(twoHundredWords, { readingWpm: 200, speakingWpm: 100 });
    expect(rt.words).toBe(200);
    expect(rt.readingSeconds).toBe(60);
    expect(rt.readingFormatted).toBe('1 min');
    expect(rt.speakingSeconds).toBe(120);
    expect(rt.speakingFormatted).toBe('2 min');
    expect(estimateReadingTime('').readingFormatted).toBe('0 sec');
  });

  it('text-analyzer produces readability, lexical diversity & frequency tables', () => {
    const res = analyzeText('The cat sat on the mat. The cat slept soundly.');
    expect(res.words.total).toBe(10);
    expect(res.sentences.total).toBe(2);
    expect(res.lexicalDiversity).toBe(70);
    expect(res.topWords[0].label).toBe('the');
    expect(res.topWords[0].count).toBe(3);
    expect(res.topChars.length).toBeGreaterThan(0);
  });
});

describe('M3.2 Duplicate Words, Repeated Phrases & Whitespace Visualizer', () => {
  it('duplicate-word-finder supports case sensitivity and stop-word filtering', () => {
    const text = 'The fox and the dog saw the Fox.';
    const defaultRes = findDuplicateWords(text);
    expect(defaultRes.items.find((i) => i.label === 'the')?.count).toBe(3);
    expect(defaultRes.items.find((i) => i.label === 'fox')?.count).toBe(2);

    const noStop = findDuplicateWords(text, { ignoreStopWords: true, caseSensitive: false });
    expect(noStop.items.map((i) => i.label)).toEqual(['fox']);

    const caseSens = findDuplicateWords(text, { ignoreStopWords: true, caseSensitive: true });
    expect(caseSens.items).toHaveLength(0);
  });

  it('repeated-phrase-finder detects recurring n-grams', () => {
    const text =
      'Local tools run fast. Local tools stay private. Always remember that local tools stay private!';
    const res = findRepeatedPhrases(text, { minN: 2, maxN: 4, minCount: 2 });
    const phrases = res.items.map((i) => i.phrase);
    expect(phrases).toContain('local tools');
    expect(phrases).toContain('local tools stay private');
  });

  it('whitespace-visualizer overlays ·/→/↵/⍽/␣ and counts trailing lines', () => {
    const input = 'a b\tc\r\nd \n\u00A0\u200B';
    const vis = visualizeWhitespace(input);
    expect(vis.rendered).toBe('a·b→c↵\nd·↵\n⍽␣');
    expect(vis.stats.spaces).toBe(2);
    expect(vis.stats.tabs).toBe(1);
    expect(vis.stats.crlf).toBe(1);
    expect(vis.stats.lf).toBe(1);
    expect(vis.stats.nbsp).toBe(1);
    expect(vis.stats.zeroWidth).toBe(1);
    expect(vis.stats.trailingWhitespaceLines).toBe(1);
  });
});

describe('M3.2 Pattern Extractors & CSV/TXT Export', () => {
  it('extract-emails extracts and deduplicates emails', () => {
    const text = 'Mail Alice@example.com, bob+work@sub.acme.org, and alice@example.com.';
    const deduped = extractEmails(text, { deduplicate: true, sort: 'asc' });
    expect(deduped.totalFound).toBe(3);
    expect(deduped.items).toEqual(['Alice@example.com', 'bob+work@sub.acme.org']);

    const all = extractEmails(text, { deduplicate: false });
    expect(all.items).toHaveLength(3);
  });

  it('extract-hashtags extracts Unicode hashtags and skips HTML entities', () => {
    const res = extractHashtags('Hello #LocalFirst #café &#123; #localfirst #2026', {
      deduplicate: true
    });
    expect(res.items).toEqual(['#LocalFirst', '#café', '#2026']);
  });

  it('extract-mentions extracts @handles while ignoring emails', () => {
    const res = extractMentions('Ping @example or @dev.team, not alice@example.com!');
    expect(res.items).toEqual(['@example', '@dev.team']);
  });

  it('extract-numbers parses integers, decimals, negatives & summary math', () => {
    const res = extractNumbers('Totals: $1,250.50, -50.5, 200 on 2026-12-06', { deduplicate: false });
    expect(res.items).toEqual(['1,250.50', '-50.5', '200', '2026', '12', '06']);
    expect(res.min).toBe(-50.5);
    expect(res.max).toBe(2026);
    expect(res.sum).toBeCloseTo(3444, 2);

    const noNegDec = extractNumbers('Values: -10, 25, and 3.5', {
      includeNegatives: false,
      includeDecimals: false
    });
    expect(noNegDec.items).toEqual(['10', '25']);
  });

  it('extract-phone-numbers matches international & US formats without dates/IPs', () => {
    const text = 'Call +1 (415) 555-0199 or +44 20 7946 0958. Date 2026-12-06, IP 192.168.100.1.';
    const res = extractPhoneNumbers(text);
    expect(res.items).toEqual(['+1 (415) 555-0199', '+44 20 7946 0958']);
  });

  it('extract-urls strips unbalanced trailing punctuation cleanly', () => {
    const text = 'Visit (https://example.com/a_(b)), http://localhost:4179/test! and www.example.org.';
    const res = extractUrls(text);
    expect(res.items).toEqual([
      'https://example.com/a_(b)',
      'http://localhost:4179/test',
      'www.example.org'
    ]);
  });

  it('formats TXT and RFC 4180 CSV exports properly', () => {
    expect(formatListAsTxt(['a@b.com', 'c@d.com'])).toBe('a@b.com\nc@d.com');
    expect(formatListAsCsv(['"quoted",val'], { '"quoted",val': 2 }, 'email')).toBe(
      'email,count\n"""quoted"",val",2'
    );
    expect(formatFrequencyAsCsv([{ label: 'hello', count: 3, percent: 50 }], 'word')).toBe(
      'word,count,percent\nhello,3,50%'
    );
  });
});
