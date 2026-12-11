import { describe, expect, it } from 'vitest';
import M31_TOOLS from '../../src/tools/text/batch-m3-1';
import m31Locale from '../../src/i18n/tools/m3_1.json';
import {
  convertCase,
  fancyToPlainText,
  foldDiacritics,
  generateAllFancyStyles,
  getTextStats,
  toBoldText,
  toBubbleText,
  toCamelCase,
  toConstantCase,
  toCursiveText,
  toDotCase,
  toFancyStyle,
  toItalicText,
  toKebabCase,
  toPascalCase,
  toPathCase,
  toSentenceCase,
  toSlug,
  toSmallCapsText,
  toSnakeCase,
  toStrikethroughText,
  toTitleCase,
  toUpsideDownText,
  tokenizeWords,
  transformText,
  type TextToolSlug
} from '../../src/engines/text-transform';

const EXPECTED_SLUGS: readonly TextToolSlug[] = [
  'camel-case',
  'case-converter',
  'constant-case',
  'dot-case',
  'kebab-case',
  'lowercase',
  'pascal-case',
  'path-case',
  'sentence-case',
  'slug-generator',
  'snake-case',
  'title-case',
  'uppercase',
  'bold-text-generator',
  'bubble-text',
  'cursive-text-generator',
  'fancy-text-generator',
  'fancy-to-plain-text',
  'italic-text-generator',
  'small-caps-text',
  'strikethrough-text',
  'upside-down-text'
] as const;

describe('M3.1 Manifest & i18n Coverage', () => {
  it('registers all 22 expected M3.1 tools with valid category, milestone, loader, and i18n metadata', async () => {
    expect(M31_TOOLS).toHaveLength(22);
    const actualSlugs = M31_TOOLS.map((t) => t.slug).sort();
    expect(actualSlugs).toEqual([...EXPECTED_SLUGS].sort());

    const dict = m31Locale as Record<string, { name: string; shortDesc: string }>;
    for (const tool of M31_TOOLS) {
      expect(tool.category).toBe('text');
      expect(tool.milestone).toBe('M3.1');
      expect(tool.keywords.length).toBeGreaterThan(0);
      expect(typeof tool.load).toBe('function');

      const meta = dict[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.trim().length).toBeGreaterThan(2);
      expect(meta.shortDesc.trim().length).toBeGreaterThan(10);
    }

    const loaded = await M31_TOOLS[0].load();
    expect(typeof loaded.default).toBe('function');
  });
});

describe('M3.1 Word Tokenizer & 13 Case / Slug Tools', () => {
  it('tokenizes camelCase, PascalCase, acronyms, digits, punctuation, and apostrophes accurately', () => {
    expect(tokenizeWords('helloWorld')).toEqual(['hello', 'World']);
    expect(tokenizeWords('XMLParserTest')).toEqual(['XML', 'Parser', 'Test']);
    expect(tokenizeWords('parseHTML5String')).toEqual(['parse', 'HTML5', 'String']);
    expect(tokenizeWords('mp3Player_v2-API.path/name')).toEqual([
      'mp3',
      'Player',
      'v2',
      'API',
      'path',
      'name'
    ]);
    expect(tokenizeWords("don't stop! (now)")).toEqual(['dont', 'stop', 'now']);
  });

  it('transforms all identifier cases across single-line and multi-line inputs', () => {
    expect(toCamelCase('user_profile settings')).toBe('userProfileSettings');
    expect(toPascalCase('user_profile settings')).toBe('UserProfileSettings');
    expect(toSnakeCase('XMLHttpRequest')).toBe('xml_http_request');
    expect(toConstantCase('apiRateLimit')).toBe('API_RATE_LIMIT');
    expect(toKebabCase('helloWorldTest')).toBe('hello-world-test');
    expect(toDotCase('app/config/MainPort')).toBe('app.config.main.port');
    expect(toPathCase('users.profile.EditForm')).toBe('users/profile/edit/form');

    expect(toSnakeCase('firstItem\nsecondItem')).toBe('first_item\nsecond_item');
    expect(toCamelCase('first_item\nsecond_item', false)).toBe('firstItemSecondItem');
  });

  it('handles lowercase, uppercase, sentence-case, title-case, alternating, and inverse cases', () => {
    expect(transformText('lowercase', 'Hello WORLD!')).toBe('hello world!');
    expect(transformText('uppercase', 'Hello world!')).toBe('HELLO WORLD!');
    expect(toSentenceCase('HELLO WORLD. HOW ARE YOU? GREAT!')).toBe(
      'Hello world. How are you? Great!'
    );
    expect(toTitleCase('a tale of two cities: the return of the king')).toBe(
      'A Tale of Two Cities: The Return of the King'
    );
    expect(convertCase('Hello World', 'alternating')).toBe('hElLo WoRlD');
    expect(convertCase('Hello World', 'inverse')).toBe('hELLO wORLD');
    expect(transformText('case-converter', 'hello world', { caseMode: 'constant' })).toBe(
      'HELLO_WORLD'
    );
  });

  it('generates clean URL slugs with diacritic folding, custom separator, and maxLength', () => {
    expect(foldDiacritics('Café Crème Brûlée Straße Æther')).toBe(
      'Cafe Creme Brulee Strasse AEther'
    );
    expect(toSlug('Crème Brûlée & Café Guide (2026)!')).toBe('creme-brulee-cafe-guide-2026');
    expect(
      transformText('slug-generator', 'Hello World Example', {
        separator: '_',
        slugLowercase: false,
        slugMaxLength: 12
      })
    ).toBe('Hello_World');
  });
});

describe('M3.1 Unicode Style Generators & Reverse Normalizer', () => {
  it('generates bold serif, bold sans, and bold italic text including digits', () => {
    expect(toBoldText('Hello 123', 'serif')).toBe('𝐇𝐞𝐥𝐥𝐨 𝟏𝟐𝟑');
    expect(toBoldText('Hello 123', 'sans')).toBe('𝗛𝗲𝗹𝗹𝗼 𝟭𝟮𝟯');
    expect(transformText('bold-text-generator', 'Hi', { boldVariant: 'bold-italic' })).toBe('𝑯𝒊');
  });

  it('generates italic serif (preserving Planck constant U+210E for h) and italic sans', () => {
    const italic = toItalicText('hello', 'serif');
    expect(italic).toBe('ℎ𝑒𝑙𝑙𝑜');
    expect(italic.codePointAt(0)).toBe(0x210e);
    expect(transformText('italic-text-generator', 'hello', { italicVariant: 'sans' })).toBe(
      '𝘩𝘦𝘭𝘭𝘰'
    );
  });

  it('generates cursive script (handling all 11 BMP exceptions) and bold script', () => {
    const scriptUpper = toCursiveText('BEFHILMR', 'regular');
    expect(scriptUpper).toBe('ℬℰℱℋℐℒℳℛ');
    const scriptLower = toCursiveText('ego', 'regular');
    expect(scriptLower).toBe('ℯℊℴ');
    expect(transformText('cursive-text-generator', 'Abc', { cursiveVariant: 'bold' })).toBe(
      '𝓐𝓫𝓬'
    );
  });

  it('generates outlined and filled bubble text for letters and digits', () => {
    expect(toBubbleText('Abc 019', 'outlined')).toBe('Ⓐⓑⓒ ⓪①⑨');
    expect(transformText('bubble-text', 'Ab01', { bubbleVariant: 'filled' })).toBe('🅐🅑⓿❶');
  });

  it('generates small-caps text with optional uppercase preservation', () => {
    expect(toSmallCapsText('Hello World')).toBe('ʜᴇʟʟᴏ ᴡᴏʀʟᴅ');
    expect(transformText('small-caps-text', 'Hello', { preserveUppercase: true })).toBe('Hᴇʟʟᴏ');
  });

  it('generates strikethrough text with line/short/slash/tilde combining overlays', () => {
    expect(toStrikethroughText('hi there', 'line', false)).toBe('h\u0336i\u0336 t\u0336h\u0336e\u0336r\u0336e\u0336');
    expect(transformText('strikethrough-text', 'a b', { strikeVariant: 'slash', strikeSpaces: true })).toBe(
      'a\u0338 \u0338b\u0338'
    );
  });

  it('generates upside-down text with reversed and non-reversed modes', () => {
    expect(toUpsideDownText('hello!', true)).toBe('¡ollǝɥ');
    expect(toUpsideDownText('abc!', true)).toBe('¡ɔqɐ');
    expect(transformText('upside-down-text', 'abc', { reverseUpsideDown: false })).toBe('ɐqɔ');
  });

  it('generates all 20 fancy styles and dispatches fancy-text-generator cleanly', () => {
    const all = generateAllFancyStyles('Jellykit 2026');
    expect(all.length).toBe(20);
    for (const entry of all) {
      expect(entry.output.length).toBeGreaterThan(0);
    }
    expect(transformText('fancy-text-generator', 'ABC', { fancyStyle: 'fraktur' })).toBe('𝔄𝔅ℭ');
    expect(toFancyStyle('ABC', 'double-struck')).toBe('𝔸𝔹ℂ');
    expect(toFancyStyle('ABC', 'monospace')).toBe('𝙰𝙱𝙲');
  });

  it('normalizes all Unicode fancy styles, combining marks, fullwidth, and upside-down text back to plain text', () => {
    const stylesToRoundTrip = [
      'bold-serif',
      'bold-sans',
      'italic-serif',
      'italic-sans',
      'bold-italic',
      'bold-italic-sans',
      'cursive',
      'bold-cursive',
      'fraktur',
      'bold-fraktur',
      'double-struck',
      'sans',
      'monospace',
      'fullwidth',
      'strikethrough'
    ] as const;

    const sample = 'Hello World 2026';
    for (const style of stylesToRoundTrip) {
      const styled = toFancyStyle(sample, style);
      expect(fancyToPlainText(styled)).toBe(sample);
    }

    // Small caps and bubble text normalize to readable plain letters (lowercase for small-caps, uppercase for filled bubble)
    expect(fancyToPlainText(toSmallCapsText('Hello'))).toBe('hello');
    expect(fancyToPlainText(toBubbleText('Hello 12', 'outlined'))).toBe('Hello 12');
    expect(fancyToPlainText(toBubbleText('ab', 'filled'))).toBe('AB');

    // Upside-down unflip option
    const flipped = toUpsideDownText('Hello!', true);
    expect(
      transformText('fancy-to-plain-text', flipped, { unflipUpsideDown: true })
    ).toBe('Hello!');

    // Stats helper
    expect(getTextStats('Hello world\nline two')).toEqual({
      chars: 20,
      words: 4,
      lines: 2
    });
  });

  it('runs transformText for every single one of the 22 slugs without throwing', () => {
    for (const slug of EXPECTED_SLUGS) {
      const result = transformText(slug, 'Hello World 123!');
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    }
  });
});
