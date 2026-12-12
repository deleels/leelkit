import { describe, expect, it } from 'vitest';
import {
  getAllModeDefinitions,
  getAllTools,
  getModeDefinition,
  getToolBySlug,
  getToolsByCategory,
  searchToolHits
} from '../../src/tools/registry';
import { TOOL_GROUPS, groupSlugOf } from '../../src/tools/groups';
import { getModeMeta, getToolMeta } from '../../src/i18n';

describe('tool groups', () => {
  it('shows each grouped slug once, inside the tool that holds it', () => {
    const tools = getAllTools();
    const shown = new Set(tools.map((t) => t.slug));
    expect(shown.size).toBe(tools.length);
    for (const group of TOOL_GROUPS) {
      expect(shown.has(group.slug)).toBe(true);
      for (const mode of group.modes) {
        if (mode !== group.slug) expect(shown.has(mode)).toBe(false);
      }
    }
    expect(tools.length).toBeLessThan(getAllModeDefinitions().length);
  });

  it('opens a mode slug in its group and keeps the mode definition', () => {
    const tool = getToolBySlug('png-to-jpg');
    expect(tool?.slug).toBe('image-convert');
    expect(tool?.modes).toContain('png-to-jpg');
    expect(getModeDefinition('png-to-jpg')?.slug).toBe('png-to-jpg');
    expect(groupSlugOf('png-to-jpg')).toBe('image-convert');
    expect(groupSlugOf('lorem-ipsum')).toBe('lorem-ipsum');
  });

  it('puts cross-category duplicates in one place', () => {
    expect(getToolBySlug('jwt-inspect')?.slug).toBe('jwt-decoder');
    expect(getToolBySlug('exif-remover')?.slug).toBe('image-metadata');
    expect(getToolBySlug('json-minifier')?.slug).toBe('json-studio');
    expect(getToolBySlug('unix-timestamp')?.slug).toBe('timestamp-converter');
    expect(getToolsByCategory('security').some((t) => t.slug === 'exif-remover')).toBe(false);
  });

  it('finds a mode by search and points at it', () => {
    const hit = searchToolHits('png to jpg').find((h) => h.tool.slug === 'image-convert');
    expect(hit?.mode).toBe('png-to-jpg');
  });

  it('names the group and keeps mode names for tabs', () => {
    expect(getToolMeta('text-analyzer', 'en').name).toBe('Word Counter & Text Analyzer');
    expect(getModeMeta('text-analyzer', 'en').name).toBe('Text Analyzer');
  });
});
