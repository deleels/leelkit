import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import localesList from '../../specs/locales.json';
import {
  SUPPORTED_LOCALES,
  getToolMeta,
  loadLocaleBundle,
  translate
} from '../../src/i18n';
import {
  buildRoutePath,
  isRtlLocaleCode,
  parseRoutePath
} from '../../src/utils/router';
import type { LocaleCode } from '../../src/types/tool';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const localesDir = path.join(rootDir, 'src', 'i18n', 'locales');
const toolsI18nDir = path.join(rootDir, 'src', 'i18n', 'tools');

function loadCanonicalEnglish(): Record<string, unknown> {
  const enBase = JSON.parse(fs.readFileSync(path.join(localesDir, 'en.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  const mergedTools: Record<string, unknown> = {
    ...((enBase.tools as Record<string, unknown>) || {})
  };
  for (const file of fs.readdirSync(toolsI18nDir).sort()) {
    if (!file.endsWith('.json')) continue;
    const chunk = JSON.parse(fs.readFileSync(path.join(toolsI18nDir, file), 'utf8')) as Record<
      string,
      unknown
    >;
    Object.assign(mergedTools, chunk);
  }
  return { ...enBase, tools: mergedTools };
}

function collectLeafEntries(
  node: unknown,
  prefix = ''
): Array<{ key: string; value: string }> {
  if (typeof node === 'string') {
    return [{ key: prefix, value: node }];
  }
  if (Array.isArray(node)) {
    return node.flatMap((item, idx) => collectLeafEntries(item, `${prefix}[${idx}]`));
  }
  if (node && typeof node === 'object') {
    return Object.keys(node as Record<string, unknown>)
      .sort()
      .flatMap((k) =>
        collectLeafEntries(
          (node as Record<string, unknown>)[k],
          prefix ? `${prefix}.${k}` : k
        )
      );
  }
  return [];
}

function extractPlaceholders(str: string): string[] {
  return [...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
}

describe('M11.1 i18n runtime, RTL support, and locale completeness', () => {
  it('registers all 22 SUPPORTED_LOCALES with accurate RTL flags', () => {
    expect(SUPPORTED_LOCALES).toHaveLength(22);
    const codes = SUPPORTED_LOCALES.map((l) => l.code);
    expect(codes).toEqual(['en', ...localesList]);

    for (const loc of SUPPORTED_LOCALES) {
      expect(loc.nativeName.trim().length).toBeGreaterThan(0);
      expect(loc.englishName.trim().length).toBeGreaterThan(0);
      if (loc.code === 'ar' || loc.code === 'ur') {
        expect(loc.dir).toBe('rtl');
        expect(isRtlLocaleCode(loc.code)).toBe(true);
      } else {
        expect(loc.dir).toBe('ltr');
        expect(isRtlLocaleCode(loc.code)).toBe(false);
      }
    }
  });

  it('parses and builds localized routes cleanly for LTR and RTL locales', () => {
    expect(parseRoutePath('/es/tools/json-formatter/')).toEqual({
      kind: 'tool',
      slug: 'json-formatter',
      locale: 'es'
    });
    expect(parseRoutePath('/ja/')).toEqual({ kind: 'home', locale: 'ja' });
    expect(parseRoutePath('/hi/pdf/')).toEqual({
      kind: 'category',
      category: 'pdf',
      locale: 'hi'
    });
    expect(parseRoutePath('/ar/')).toEqual({ kind: 'home', locale: 'ar' });
    expect(parseRoutePath('/ur/')).toEqual({ kind: 'home', locale: 'ur' });
    expect(parseRoutePath('/ar/tools/word-counter/')).toEqual({
      kind: 'tool',
      slug: 'word-counter',
      locale: 'ar'
    });

    expect(buildRoutePath('/es/tools/json-formatter/', 'ar')).toBe('/ar/tools/json-formatter/');
    expect(buildRoutePath('/ar/tools/word-counter/', 'en')).toBe('/tools/word-counter/');
  });

  it('loads locale bundles and resolves translate() and getToolMeta() across es, ja, hi, ar, ur', async () => {
    const targetLocales: readonly LocaleCode[] = ['es', 'ja', 'hi', 'ar', 'ur'];
    const enHome = translate('en', 'nav.home');
    const enJsonTool = getToolMeta('json-formatter', 'en');

    for (const loc of targetLocales) {
      await loadLocaleBundle(loc);
      const translatedHome = translate(loc, 'nav.home');
      const countText = translate(loc, 'pages.category.toolsCount', { count: 42 });
      const jsonMeta = getToolMeta('json-formatter', loc);
      const wordMeta = getToolMeta('word-counter', loc);

      expect(translatedHome.trim().length).toBeGreaterThan(0);
      expect(countText).toContain('42');
      expect(jsonMeta.name.trim().length).toBeGreaterThan(0);
      expect(jsonMeta.shortDesc.trim().length).toBeGreaterThan(10);
      expect(wordMeta.name.trim().length).toBeGreaterThan(0);

      // When the locale bundle file exists on disk, verify actual localized output differs from English
      if (fs.existsSync(path.join(localesDir, `${loc}.json`))) {
        expect(translatedHome).not.toBe(enHome);
        expect(jsonMeta.name).not.toBe(enJsonTool.name);
      }
    }
  });

  it('ensures all existing locale JSONs in src/i18n/locales/*.json match en.json + src/i18n/tools/*.json keys', () => {
    const canonicalEn = loadCanonicalEnglish();
    const expectedEntries = collectLeafEntries(canonicalEn);
    const expectedKeys = expectedEntries.map((e) => e.key);
    const expectedPlaceholders = new Map(
      expectedEntries.map((e) => [e.key, extractPlaceholders(e.value)])
    );

    const localeFiles = fs
      .readdirSync(localesDir)
      .filter((f) => f.endsWith('.json') && f !== 'en.json')
      .sort();

    expect(localeFiles.length).toBeGreaterThan(0);

    for (const file of localeFiles) {
      const data = JSON.parse(fs.readFileSync(path.join(localesDir, file), 'utf8')) as unknown;
      const actualEntries = collectLeafEntries(data);
      const actualKeys = actualEntries.map((e) => e.key);

      expect(actualKeys, `${file} key set mismatch`).toEqual(expectedKeys);

      for (const entry of actualEntries) {
        expect(entry.value.trim().length, `${file}:${entry.key} empty`).toBeGreaterThan(0);
        const expVars = expectedPlaceholders.get(entry.key) ?? [];
        const actVars = extractPlaceholders(entry.value);
        expect(actVars, `${file}:${entry.key} placeholder mismatch`).toEqual(expVars);
      }
    }
  });
});
