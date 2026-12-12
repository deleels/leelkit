import { beforeAll, describe, expect, it } from 'vitest';
import m33Tools from '../../src/tools/text/batch-m3-3';
import m33Locale from '../../src/i18n/tools/m3_3.json';
import {
  addLineNumbers,
  cleanText,
  computeMarkdownDiff,
  computeTextDiff,
  convertHtmlToMarkdown,
  convertSmartQuotes,
  extractMarkdownLinks,
  findAndReplace,
  formatMarkdown,
  generateLoremIpsum,
  generateMarkdownToc,
  removeDuplicateLines,
  removeEmptyLines,
  removeExtraSpaces,
  renderKatexMath,
  preloadKatex,
  renderMarkdownToSanitizedHtml,
  reverseLines,
  sanitizeHtml,
  shuffleLines,
  sortLines,
  stripHtmlTags,
  trimWhitespace,
  validateSafeRegex
} from '../../src/engines/markdown-latex';
import {
  exportLatexProjectZip,
  extractLatexOutline,
  getBusyTexConfig,
  parseTexDiagnostics
} from '../../src/engines/latex';

const EXPECTED_SLUGS = [
  'find-replace',
  'line-numbers',
  'lorem-ipsum',
  'remove-duplicate-lines',
  'remove-empty-lines',
  'remove-extra-spaces',
  'reverse-lines',
  'shuffle-lines',
  'smart-quotes',
  'sort-lines',
  'strip-html-tags',
  'text-cleaner',
  'text-diff',
  'trim-whitespace',
  'html-to-markdown',
  'latex-editor',
  'markdown-diff',
  'markdown-editor',
  'markdown-formatter',
  'markdown-link-extractor',
  'markdown-preview',
  'markdown-to-html',
  'markdown-toc'
];


beforeAll(async () => {
  await preloadKatex();
});

describe('M3.3 Tool Manifest & Locale Metadata', () => {
  it('registers all 23 M3.3 tools in text category with i18n entries', () => {
    expect(m33Tools).toHaveLength(23);
    expect(m33Tools.map((t) => t.slug)).toEqual(EXPECTED_SLUGS);
    for (const tool of m33Tools) {
      expect(tool.category).toBe('text');
      expect(tool.milestone).toBe('M3.3');
      const entry = (m33Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry?.name).toBeTruthy();
      expect(entry?.shortDesc).toBeTruthy();
    }
  });
});

describe('M3.3 Line & Text Operations', () => {
  it('performs find/replace with literal, regex backreferences, whole word, and ReDoS guard', () => {
    const plain = findAndReplace('cat catalog cat', 'cat', 'dog', { wholeWord: true });
    expect(plain.output).toBe('dog catalog dog');
    expect(plain.matchCount).toBe(2);

    const re = findAndReplace('user-12, user-34', 'user-(\\d+)', 'id:$1', { useRegex: true });
    expect(re.output).toBe('id:12, id:34');
    expect(re.matchCount).toBe(2);

    const bad = findAndReplace('abc', '[unclosed', 'x', { useRegex: true });
    expect(bad.error).toBeTruthy();

    expect(validateSafeRegex('(a+)+')).toContain('Unsafe regex');
    const redos = findAndReplace('aaaaaaaaaa', '(a+)+', 'b', { useRegex: true });
    expect(redos.error).toContain('Unsafe regex');
  });

  it('adds line numbers, generates lorem ipsum, and cleans/transforms lines', () => {
    expect(addLineNumbers('a\n\nb', { startAt: 10, padZero: true, skipEmpty: true, separator: ': ' }))
      .toBe('10: a\n\n11: b');

    const loremWords = generateLoremIpsum({ unit: 'words', count: 5, startWithClassic: true });
    expect(loremWords).toBe('Lorem ipsum dolor sit amet');
    expect(generateLoremIpsum({ unit: 'paragraphs', count: 2 }).split('\n\n')).toHaveLength(2);

    const dedup = removeDuplicateLines('A\na\nB\na', { caseSensitive: false });
    expect(dedup.output).toBe('A\nB');
    expect(dedup.removedCount).toBe(2);

    const noEmpty = removeEmptyLines('x\n   \n\ny');
    expect(noEmpty.output).toBe('x\ny');
    expect(noEmpty.removedCount).toBe(2);

    expect(removeExtraSpaces('  a   b\t\tc  \n\n\n\nd ', { collapseBlankLines: true }))
      .toBe('a b c\n\nd');

    expect(reverseLines('1\n2\n3')).toBe('3\n2\n1');

    const shuffled = shuffleLines('a\nb\nc\nd\ne', 42);
    expect(shuffled.split('\n').sort()).toEqual(['a', 'b', 'c', 'd', 'e']);

    expect(sortLines('item-10\nitem-2\nitem-1', { mode: 'natural' })).toBe('item-1\nitem-2\nitem-10');
    expect(sortLines('100\n20\n3', { mode: 'numeric', descending: true })).toBe('100\n20\n3');
    expect(sortLines('bbb\na\ncc', { mode: 'length' })).toBe('a\ncc\nbbb');

    expect(trimWhitespace('\n  hi  \n  there  \n\n', 'all-lines')).toBe('hi\nthere');

    const smart = convertSmartQuotes('"Hello," it\'s -- great!', 'smart', true);
    expect(smart).toBe('\u201CHello,\u201D it\u2019s \u2013 great!');
    expect(convertSmartQuotes(smart, 'straight', true)).toBe('"Hello," it\'s -- great!');

    expect(stripHtmlTags('<p>Hello <b>World</b></p><script>alert(1)</script>')).toBe('Hello World');
    expect(cleanText('a\u200B\u00A0b\r\n\r\n\r\nc')).toBe('a b\n\nc');
  });
});

describe('M3.3 Diff & Markdown Suite (with DOMPurify XSS protection)', () => {
  it('computes line and word diffs and patches', () => {
    const d = computeTextDiff('a\nb\nc\n', 'a\nb2\nc\nd\n', 'lines');
    expect(d.addedCount).toBe(2);
    expect(d.removedCount).toBe(1);
    expect(d.patch).toContain('+b2');

    const md = computeMarkdownDiff('# Old', '# New\n<script>xss()</script>', 'words');
    expect(md.afterHtml).not.toContain('<script');
    expect(md.afterHtml).toContain('<h1>New</h1>');
  });

  it('sanitizes dangerous XSS payloads via DOMPurify in Markdown and raw HTML', () => {
    const dirtyMd = [
      '# Safe Title',
      '<script>window.__pwned = true;</script>',
      '<img src="x" onerror="alert(1)">',
      '<svg onload="alert(2)"></svg>',
      '[bad](javascript:alert(3))',
      '<iframe src="https://evil.example"></iframe>'
    ].join('\n\n');

    const clean = renderMarkdownToSanitizedHtml(dirtyMd);
    expect(clean).toContain('<h1>Safe Title</h1>');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('onload');
    expect(clean).not.toContain('javascript:');
    expect(clean).not.toContain('<iframe');

    const rawSanitized = sanitizeHtml('<a href="javascript:evil()" onclick="steal()">link</a>');
    expect(rawSanitized).not.toContain('javascript:');
    expect(rawSanitized).not.toContain('onclick');
  });

  it('converts HTML to Markdown, formats Markdown, extracts links, and builds TOC', () => {
    const md = convertHtmlToMarkdown('<h2>Title</h2><p>Hello <strong>world</strong></p><ul><li>One</li></ul>');
    expect(md).toContain('## Title');
    expect(md).toContain('**world**');
    expect(md).toContain('-   One');

    const formatted = formatMarkdown('#   Title\n* Item 1\n+ Item 2\n```js\nconst a=1;\n```');
    expect(formatted).toContain('# Title');
    expect(formatted).toContain('- Item 1');
    expect(formatted).toContain('- Item 2');

    const links = extractMarkdownLinks('[Docs](https://a.test) ![Pic](https://b.test/i.png) <https://c.test>\n[r]: https://d.test');
    expect(links.map((l) => l.type)).toEqual(['link', 'image', 'autolink', 'reference']);
    expect(links.map((l) => l.url)).toEqual(['https://a.test', 'https://b.test/i.png', 'https://c.test', 'https://d.test']);

    const toc = generateMarkdownToc('# Intro\n## Setup\n## Setup\n```md\n# Ignored\n```');
    expect(toc.headings).toHaveLength(3);
    expect(toc.toc).toBe('- [Intro](#intro)\n  - [Setup](#setup)\n  - [Setup](#setup-1)');
  });
});

describe('M3.3 KaTeX & MV3-Safe BusyTeX Configuration', () => {
  it('renders KaTeX math expressions and extracts LaTeX outline & diagnostics', () => {
    const katexHtml = renderKatexMath('E = mc^2', false);
    expect(katexHtml).toContain('class="katex"');

    const outline = extractLatexOutline('\\section{Intro}\n% \\section{Commented}\n\\subsection*{Methods}');
    expect(outline).toEqual([
      { level: 2, command: 'section', title: 'Intro', line: 1 },
      { level: 3, command: 'subsection', title: 'Methods', line: 3 }
    ]);

    const diags = parseTexDiagnostics('! Undefined control sequence.\nl.14 \\foo\nLaTeX Warning: Reference `x\' on page 1 undefined.');
    expect(diags.filter((d) => d.severity === 'error')).toHaveLength(1);
    expect(diags.filter((d) => d.severity === 'warning')).toHaveLength(1);

    const zipBytes = exportLatexProjectZip({ 'main.tex': '\\documentclass{article}' });
    expect(zipBytes[0]).toBe(0x50); // 'P'
    expect(zipBytes[1]).toBe(0x4b); // 'K'
  });

  it('enforces local MV3 CSP-safe BusyTeX paths with zero CDN or blob URLs', () => {
    const cfg = getBusyTexConfig();
    expect(cfg.workerUrl).toMatch(/\/tex\/tex-worker\.js$/);
    expect(cfg.wasmUrl).toMatch(/\/tex\/wasm\/busytex\.wasm$/);
    expect(cfg.jsUrl).toMatch(/\/tex\/wasm\/busytex\.js$/);
    expect(cfg.bundlesUrl).toMatch(/\/tex\/bundles$/);
    expect(cfg.enableCtan).toBe(false);
    expect(cfg.enableLazyFS).toBe(false);
    expect(cfg.ctanProxyUrl).toBeNull();

    const serialized = JSON.stringify(cfg);
    expect(serialized).not.toContain('blob:');
    expect(serialized).not.toContain('packages.siglum.org');
  });
});

describe('LaTeX syntax highlighting', () => {
  it('treats escaped symbols as commands so \\% does not start a comment', async () => {
    const { tokenizeLatexLine } = await import('../../src/engines/latex');
    const tokens = tokenizeLatexLine('100\\% done % real comment');
    expect(tokens.find((t) => t.text === '\\%')?.kind).toBe('command');
    expect(tokens.find((t) => t.kind === 'comment')?.text).toBe('% real comment');
    expect(tokenizeLatexLine('a \\\\ b').find((t) => t.text === '\\\\')?.kind).toBe('command');
  });
});

describe('LaTeX online packages', () => {
  it('stays offline by default and uses packages.siglum.org only when allowed', async () => {
    const { getBusyTexConfig, SIGLUM_RELEASE_URL } = await import('../../src/engines/latex');
    const offline = getBusyTexConfig();
    expect(offline.enableCtan).toBe(false);
    expect(offline.ctanProxyUrl).toBeNull();
    const online = getBusyTexConfig(true);
    expect(online.enableCtan).toBe(true);
    expect(online.ctanProxyUrl).toBe(SIGLUM_RELEASE_URL);
    expect(online.xzwasmUrl).toMatch(/\/tex\/xzwasm\.js$/);
  });

  it('lists the files a failed compile could not find', async () => {
    const { findMissingTexFiles } = await import('../../src/engines/latex');
    const log = "! LaTeX Error: File `tikz.sty' not found.\n! LaTeX Error: File `siunitx.sty' not found.\n! LaTeX Error: File `tikz.sty' not found.";
    expect(findMissingTexFiles(log)).toEqual(['tikz.sty', 'siunitx.sty']);
    expect(findMissingTexFiles('Output written on main.pdf')).toEqual([]);
  });
});
