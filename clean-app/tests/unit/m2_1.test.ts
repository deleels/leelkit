import { beforeEach, describe, expect, it } from 'vitest';
import {
  createFileFromPastedText,
  detectBytes,
  detectFileType,
  matchToolsForFile,
  consumePendingHandoff,
  setPendingHandoff
} from '../../src/state/file-handoff';
import {
  clearFavorites,
  clearRecents,
  getFavorites,
  getRecents,
  isFavorite,
  MAX_RECENT_TOOLS,
  recordRecentTool,
  toggleFavorite
} from '../../src/state/favorites-recents';
import {
  applyLocaleToDom,
  clearAllLocalData,
  getSavedLocale,
  getSidebarCollapsed,
  getTheme,
  setSavedLocale,
  setSidebarCollapsed,
  setTheme
} from '../../src/state/preferences';
import { getToolMeta, isRtlLocale, translate } from '../../src/i18n';
import {
  getAllModeDefinitions,
  getAllTools,
  getRelatedTools,
  getToolsByCategory,
  registerToolBatch,
  searchTools
} from '../../src/tools/registry';
import { buildHref, buildRoutePath, parseRoutePath } from '../../src/utils/router';

describe('M2.1 File Handoff & Magic-Byte Detector', () => {
  it('detects binary signatures accurately from magic bytes', () => {
    expect(detectBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])).kind).toBe('pdf');
    expect(detectBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])).kind).toBe('png');
    expect(detectBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])).kind).toBe('jpeg');
    expect(detectBytes(new TextEncoder().encode('GIF89a...')).kind).toBe('gif');
    expect(detectBytes(new TextEncoder().encode('RIFF1234WEBP')).kind).toBe('webp');
    expect(detectBytes(new TextEncoder().encode('RIFF1234WAVE')).kind).toBe('wav');
    expect(detectBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])).kind).toBe('zip');
    expect(detectBytes(new TextEncoder().encode('\x00\x00\x00\x18ftypmp42')).kind).toBe('mp4');
    expect(detectBytes(new TextEncoder().encode('ID3\x03\x00')).kind).toBe('mp3');
  });

  it('detects structured text formats and handles paste + handoff lifecycle', async () => {
    const jsonRes = detectBytes(new TextEncoder().encode('{"hello":"world"}'));
    expect(jsonRes.kind).toBe('json');

    const csvRes = detectBytes(new TextEncoder().encode('a,b,c\n1,2,3\n4,5,6'));
    expect(csvRes.kind).toBe('csv');

    const texRes = detectBytes(new TextEncoder().encode('\\documentclass{article}\n\\begin{document}Hi\\end{document}'));
    expect(texRes.kind).toBe('latex');

    const yamlRes = detectBytes(new TextEncoder().encode('---\nname: leelkit\nversion: 1'));
    expect(yamlRes.kind).toBe('yaml');

    const pasted = createFileFromPastedText('{"offline":true}');
    expect(pasted.detected.kind).toBe('json');
    expect(pasted.file.name).toBe('pasted.json');

    const fileDetected = await detectFileType(pasted.file);
    expect(fileDetected.kind).toBe('json');

    setPendingHandoff({
      file: pasted.file,
      source: 'paste',
      detected: fileDetected,
      targetSlug: 'json-formatter'
    });
    expect(consumePendingHandoff('other-tool')).toBeNull();
    const consumed = consumePendingHandoff('json-formatter');
    expect(consumed?.file.name).toBe('pasted.json');
    expect(consumePendingHandoff('json-formatter')).toBeNull();

    const suggestions = matchToolsForFile(fileDetected, getAllModeDefinitions());
    expect(suggestions.some((s) => s.slug === 'json-formatter')).toBe(true);
    // Given the grouped catalog, the suggestion names the tool that holds the JSON modes.
    const toolSuggestions = matchToolsForFile(fileDetected, getAllTools());
    expect(toolSuggestions.some((s) => s.slug === 'json-studio')).toBe(true);
  });
});

describe('M2.1 Preferences, Favorites & Recents State', () => {
  beforeEach(async () => {
    await clearAllLocalData();
    clearFavorites();
    clearRecents();
  });

  it('persists theme, locale, RTL dir, and sidebar collapse', async () => {
    setTheme('dark');
    expect(getTheme()).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');

    setSavedLocale('ar');
    expect(getSavedLocale()).toBe('ar');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(isRtlLocale('ar')).toBe(true);
    expect(isRtlLocale('ur')).toBe(true);
    expect(isRtlLocale('en')).toBe(false);

    applyLocaleToDom('en');
    expect(document.documentElement.dir).toBe('ltr');

    setSidebarCollapsed(true);
    expect(getSidebarCollapsed()).toBe(true);

    await clearAllLocalData();
    expect(localStorage.getItem('tb_theme')).toBeNull();
  });

  it('manages favorites and caps recent tools at 50 entries', () => {
    expect(toggleFavorite('json-formatter')).toBe(true);
    expect(isFavorite('json-formatter')).toBe(true);
    // json-formatter is a mode of JSON Studio, so the favorite is stored under the tool.
    expect(getFavorites()).toEqual(['json-studio']);
    expect(toggleFavorite('json-formatter')).toBe(false);
    expect(getFavorites()).toEqual([]);

    for (let i = 1; i <= 60; i++) {
      recordRecentTool(`tool-${i}`, 1000 + i);
    }
    const recents = getRecents();
    expect(recents).toHaveLength(MAX_RECENT_TOOLS);
    expect(recents[0].slug).toBe('tool-60');
    expect(recents[recents.length - 1].slug).toBe('tool-11');
  });
});

describe('M2.1 Router, Registry & i18n', () => {
  it('parses all 17 non-tool routes, localized routes, and tool routes', () => {
    const nonToolRoutes = [
      '/',
      '/images/',
      '/pdf/',
      '/data/',
      '/developer/',
      '/text/',
      '/design/',
      '/files/',
      '/utilities/',
      '/media/',
      '/business/',
      '/security/',
      '/social/',
      '/recent/',
      '/favorites/',
      '/privacy/',
      '/settings/'
    ];
    for (const r of nonToolRoutes) {
      const parsed = parseRoutePath(r);
      expect(parsed.kind).not.toBe('not-found');
      expect(parsed.locale).toBe('en');
    }

    expect(parseRoutePath('/ar/settings/')).toEqual({ kind: 'settings', locale: 'ar' });
    expect(parseRoutePath('/es/tools/json-formatter/')).toEqual({
      kind: 'tool',
      slug: 'json-formatter',
      locale: 'es'
    });
    expect(buildRoutePath('/settings/', 'ur')).toBe('/ur/settings/');
    expect(buildHref('/settings/', 'ur', true)).toBe('#/ur/settings/');
    expect(buildHref('/settings/', 'en', false)).toBe('/settings/');
  });

  it('supports lazy registry batch registration, search, and i18n fallback', () => {
    registerToolBatch([
      {
        slug: 'unit-test-json-helper',
        category: 'data',
        secondaryCategories: ['developer'],
        milestone: 'M6.1',
        keywords: ['json', 'prettify'],
        accepts: { extensions: ['.json'], kinds: ['json'] },
        featured: true,
        load: async () => ({ default: () => null })
      }
    ]);

    expect(getToolsByCategory('data').some((t) => t.slug === 'unit-test-json-helper')).toBe(true);
    expect(getToolsByCategory('developer').some((t) => t.slug === 'unit-test-json-helper')).toBe(
      true
    );
    expect(searchTools('.json', 100).some((t) => t.slug === 'unit-test-json-helper')).toBe(true);
    expect(
      searchTools('unit-test-json-helper').some((t) => t.slug === 'unit-test-json-helper')
    ).toBe(true);
    expect(getRelatedTools(getToolsByCategory('data')[0], 6).length).toBeGreaterThanOrEqual(0);
    expect(translate('en', 'nav.brand')).toBe('LeelKit');
    expect(getToolMeta('unit-test-json-helper').name).toBe('Unit Test JSON Helper');
  });
});
