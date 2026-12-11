import { describe, expect, it } from 'vitest';
import M4_1_TOOLS from '../../src/tools/developer/batch-m4-1';
import m41Meta from '../../src/i18n/tools/m4_1.json';
import {
  ASCII_TABLE,
  UNICODE_QUICK_REF,
  asciiCodesToText,
  codePointsToText,
  decodeBase32,
  decodeBase64,
  decodeBinary,
  decodeHex,
  decodeHtmlEntities,
  decodeMorse,
  decodeOctal,
  decodeUnicodeEscapes,
  decodeUrl,
  encodeBase32,
  encodeBase64,
  encodeBase64Bytes,
  encodeBinary,
  encodeHex,
  encodeHtmlEntities,
  encodeMorse,
  encodeOctal,
  encodeUnicodeEscapes,
  encodeUrl,
  inspectUnicode,
  runM41Conversion,
  textToAsciiCodes,
  textToCodePoints,
  transformRot13,
  transformRot47
} from '../../src/engines/encoding-base';

const EXPECTED_SLUGS = [
  'ascii-converter',
  'ascii-table',
  'base32-encoder',
  'base64',
  'base64-decode',
  'binary-converter',
  'code-point-converter',
  'hex-decoder',
  'hex-encoder',
  'html-decode',
  'html-entities',
  'morse-code',
  'octal-converter',
  'rot13',
  'unicode-converter',
  'unicode-inspector',
  'url-decoder',
  'url-encoder'
];

const UTF8_SAMPLE = 'Hello 🌍 café 日本語';

describe('M4.1 Registry & i18n Metadata', () => {
  it('registers all 18 M4.1 developer tools with lazy UI loader and original metadata', async () => {
    const slugs = M4_1_TOOLS.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());
    for (const tool of M4_1_TOOLS) {
      expect(tool.category).toBe('developer');
      expect(tool.milestone).toBe('M4.1');
      expect(typeof tool.load).toBe('function');
      const meta = (m41Meta as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta?.name.length).toBeGreaterThan(2);
      expect(meta?.shortDesc.length).toBeGreaterThan(10);
    }
    const uiMod = await M4_1_TOOLS[0].load();
    expect(typeof uiMod.default).toBe('function');
  });
});

describe('M4.1 Base64 & Base32 Engines', () => {
  it('handles UTF-8 Base64 standard, URL-safe, unpadded, and binary bytes', () => {
    const std = encodeBase64(UTF8_SAMPLE);
    expect(decodeBase64(std)).toBe(UTF8_SAMPLE);

    const urlSafe = encodeBase64('subjects?_d=1+2/3', { urlSafe: true, omitPadding: true });
    expect(urlSafe).not.toMatch(/[+/=]/);
    expect(decodeBase64(urlSafe)).toBe('subjects?_d=1+2/3');

    const rawBytes = new Uint8Array([0, 255, 128, 65]);
    expect(encodeBase64Bytes(rawBytes)).toBe('AP+AQQ==');
    expect(() => decodeBase64('not!valid@base64')).toThrow(/Invalid Base64/);
  });

  it('matches RFC 4648 Base32 vectors and UTF-8 roundtrips', () => {
    expect(encodeBase32('foobar')).toBe('MZXW6YTBOI======');
    expect(decodeBase32('MZXW6YTBOI======')).toBe('foobar');

    const unpadded = encodeBase32(UTF8_SAMPLE, { padding: false, lowercase: true });
    expect(unpadded).not.toContain('=');
    expect(decodeBase32(unpadded)).toBe(UTF8_SAMPLE);
    expect(() => decodeBase32('189!')).toThrow(/Invalid Base32/);
  });
});

describe('M4.1 Hex, Binary, Octal & ASCII Engines', () => {
  it('roundtrips UTF-8 in hex with multiple separators', () => {
    const spaceHex = encodeHex(UTF8_SAMPLE, { separator: 'space', uppercase: true });
    expect(decodeHex(spaceHex)).toBe(UTF8_SAMPLE);

    const colonHex = encodeHex('Hi!', { separator: 'colon' });
    expect(colonHex).toBe('48:69:21');
    expect(decodeHex(colonHex)).toBe('Hi!');

    const prefixHex = encodeHex('Hi', { separator: 'prefix' });
    expect(prefixHex).toBe('0x48 0x69');
    expect(decodeHex(prefixHex)).toBe('Hi');

    expect(() => decodeHex('abc')).toThrow(/Invalid hexadecimal/);
  });

  it('roundtrips UTF-8 in binary and octal', () => {
    const binSpaced = encodeBinary(UTF8_SAMPLE, true);
    expect(decodeBinary(binSpaced)).toBe(UTF8_SAMPLE);

    const binCompact = encodeBinary('AB', false);
    expect(binCompact).toBe('0100000101000010');
    expect(decodeBinary(binCompact)).toBe('AB');
    expect(() => decodeBinary('0101')).toThrow(/multiple of 8/);

    const oct = encodeOctal(UTF8_SAMPLE);
    expect(decodeOctal(oct)).toBe(UTF8_SAMPLE);
    expect(decodeOctal('\\110\\151')).toBe('Hi');
    expect(() => decodeOctal('777')).toThrow(/exceeds/);
  });

  it('converts ASCII codes across dec/hex/oct/bin and provides full 0-127 ASCII table', () => {
    expect(textToAsciiCodes('AZ!', 'dec')).toBe('65 90 33');
    expect(asciiCodesToText('65 90 33', 'dec')).toBe('AZ!');
    expect(textToAsciiCodes('AZ', 'hex')).toBe('41 5A');
    expect(asciiCodesToText('41 5A', 'hex')).toBe('AZ');
    expect(textToAsciiCodes('AZ', 'oct')).toBe('101 132');
    expect(asciiCodesToText('101 132', 'oct')).toBe('AZ');
    expect(textToAsciiCodes('A', 'bin')).toBe('01000001');
    expect(asciiCodesToText('01000001', 'bin')).toBe('A');
    expect(() => textToAsciiCodes('é', 'dec')).toThrow(/outside 7-bit ASCII/);

    expect(ASCII_TABLE).toHaveLength(128);
    expect(ASCII_TABLE[0].symbol).toBe('NUL');
    expect(ASCII_TABLE[32].symbol).toBe('SP');
    expect(ASCII_TABLE[65].symbol).toBe('A');
    expect(ASCII_TABLE[127].symbol).toBe('DEL');
  });
});

describe('M4.1 HTML Entities, URL, Morse, ROT13 & Unicode Engines', () => {
  it('encodes and decodes HTML named and numeric entities', () => {
    const raw = '<div class="a">Tom & Jerry © 🌍</div>';
    const encoded = encodeHtmlEntities(raw, 'named-and-non-ascii');
    expect(encoded).toContain('&lt;div');
    expect(encoded).toContain('&copy;');
    expect(encoded).toContain('&#127757;');
    expect(decodeHtmlEntities(encoded)).toBe(raw);

    const hexEnc = encodeHtmlEntities('A&🌍', 'numeric-hex');
    expect(hexEnc).toBe('A&#x26;&#x1F30D;');
    expect(decodeHtmlEntities(hexEnc)).toBe('A&🌍');
  });

  it('encodes and decodes URL components and full URIs', () => {
    const comp = encodeUrl('hello world & café 🌍', { mode: 'component' });
    expect(comp).toBe('hello%20world%20%26%20caf%C3%A9%20%F0%9F%8C%8D');
    expect(decodeUrl(comp)).toBe('hello world & café 🌍');

    const plus = encodeUrl('a b', { mode: 'component', plusForSpace: true });
    expect(plus).toBe('a+b');
    expect(decodeUrl(plus, { plusForSpace: true })).toBe('a b');

    const full = encodeUrl('https://example.com/a b?x=1', { mode: 'full' });
    expect(full).toBe('https://example.com/a%20b?x=1');
    expect(decodeUrl(full, { mode: 'full' })).toBe('https://example.com/a b?x=1');
    expect(() => decodeUrl('%E0%A4%A')).toThrow(/Malformed/);
  });

  it('translates ITU Morse code and ROT13/ROT47 ciphers', () => {
    const morse = encodeMorse('SOS JELLYKIT 2026');
    expect(morse).toBe('... --- ... / .--- . .-.. .-.. -.-- -.- .. - / ..--- ----- ..--- -....');
    expect(decodeMorse(morse)).toBe('SOS JELLYKIT 2026');

    expect(transformRot13('Hello World!')).toBe('Uryyb Jbeyq!');
    expect(transformRot13('Uryyb Jbeyq!')).toBe('Hello World!');
    expect(transformRot47(transformRot47('Jellykit! 123 ~'))).toBe('Jellykit! 123 ~');
  });

  it('converts Unicode escapes, code points, and inspects characters accurately', () => {
    const es6 = encodeUnicodeEscapes(UTF8_SAMPLE, 'js-es6');
    expect(es6).toContain('\\u{1F30D}');
    expect(decodeUnicodeEscapes(es6)).toBe(UTF8_SAMPLE);

    const utf16 = encodeUnicodeEscapes('🌍', 'js-utf16');
    expect(utf16).toBe('\\uD83C\\uDF0D');
    expect(decodeUnicodeEscapes(utf16)).toBe('🌍');

    const cps = textToCodePoints(UTF8_SAMPLE, 16);
    expect(cps).toContain('U+1F30D');
    expect(codePointsToText(cps)).toBe(UTF8_SAMPLE);

    const decCps = textToCodePoints('Hi🌍', 10);
    expect(decCps).toBe('72 105 127757');
    expect(codePointsToText(decCps)).toBe('Hi🌍');

    const inspected = inspectUnicode('A🌍');
    expect(inspected).toHaveLength(2);
    expect(inspected[0].hex).toBe('U+0041');
    expect(inspected[1].hex).toBe('U+1F30D');
    expect(inspected[1].utf8Bytes).toBe('F0 9F 8C 8D');
    expect(inspected[1].utf16Units).toBe('D83C DF0D');
    expect(inspected[1].block).toBe('Emoji & Pictographs');
    expect(UNICODE_QUICK_REF.length).toBeGreaterThan(20);
  });

  it('dispatches all 16 converter slugs via runM41Conversion', () => {
    const converterSlugs = EXPECTED_SLUGS.filter((s) => s !== 'ascii-table' && s !== 'unicode-inspector');
    for (const slug of converterSlugs) {
      const sample = slug === 'ascii-converter' ? 'ABC' : UTF8_SAMPLE;
      const encoded = runM41Conversion(slug, sample, { direction: 'encode' });
      expect(encoded.length).toBeGreaterThan(0);
      if (slug !== 'morse-code') {
        const decoded = runM41Conversion(slug, encoded, { direction: 'decode' });
        expect(decoded).toBe(sample);
      }
    }
  });
});
