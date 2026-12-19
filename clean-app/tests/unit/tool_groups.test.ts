import { describe, expect, it } from 'vitest';
import {
  CATEGORY_METAS,
  getAllModeDefinitions,
  getAllTools,
  getModeDefinition,
  getToolBySlug,
  getToolsByCategory,
  searchToolHits
} from '../../src/tools/registry';
import { PRESETS, TOOL_GROUPS, groupSlugOf, modeOf, modesOf } from '../../src/tools/groups';
import { getModeMeta, getSectionName, getToolMeta } from '../../src/i18n';
import { parseRoutePath } from '../../src/utils/router';

describe('tool groups', () => {
  it('shows each grouped slug once, inside the tool that holds it', () => {
    const tools = getAllTools();
    const shown = new Set(tools.map((t) => t.slug));
    expect(shown.size).toBe(tools.length);
    for (const group of TOOL_GROUPS) {
      expect(shown.has(group.slug)).toBe(true);
      for (const mode of modesOf(group)) {
        if (mode !== group.slug) expect(shown.has(mode)).toBe(false);
      }
    }
    // No registered slug is left outside a tool.
    expect(tools.length).toBe(TOOL_GROUPS.length);
    expect(tools.flatMap((t) => t.modes ?? []).sort()).toEqual(getAllModeDefinitions().map((d) => d.slug).sort());
  });

  it('lists a tool in one category, and every category has tools', () => {
    const listed = CATEGORY_METAS.flatMap((cat) => {
      const tools = getToolsByCategory(cat.id);
      expect(tools.length, cat.id).toBeGreaterThan(0);
      return tools.map((t) => t.slug);
    });
    expect(listed.sort()).toEqual(getAllTools().map((t) => t.slug).sort());
  });

  it('opens a preset inside the tool that covers it, without listing it', () => {
    const tool = getToolBySlug('png-to-jpg');
    expect(Object.values(tool?.sections ?? {}).flat()).not.toContain('png-to-jpg');
    expect(modeOf('png-to-jpg')).toBe('image-convert');
    expect(modeOf('image-to-ico')).toBe('image-to-ico');
    for (const [mode, presets] of Object.entries(PRESETS)) {
      for (const preset of presets) expect(groupSlugOf(preset), preset).toBe(groupSlugOf(mode));
    }
  });

  it('names every section of a tool that shows tabs', () => {
    for (const group of TOOL_GROUPS) {
      const sections = Object.keys(group.sections);
      if (sections.length < 2) continue;
      for (const id of sections) expect(getSectionName(group.slug, id, 'en')).not.toContain('toolSections');
    }
  });

  it('opens merged category and list pages from their old URLs', () => {
    expect(parseRoutePath('/data/')).toEqual({ kind: 'category', category: 'text', locale: 'en' });
    expect(parseRoutePath('/social/')).toEqual({ kind: 'category', category: 'images', locale: 'en' });
    expect(parseRoutePath('/recent/')).toEqual(parseRoutePath('/favorites/'));
  });

  it('opens a mode slug in its group and keeps the mode definition', () => {
    const tool = getToolBySlug('png-to-jpg');
    expect(tool?.slug).toBe('image-convert');
    expect(tool?.modes).toContain('png-to-jpg');
    expect(getModeDefinition('png-to-jpg')?.slug).toBe('png-to-jpg');
    expect(groupSlugOf('png-to-jpg')).toBe('image-convert');
    expect(groupSlugOf('not-registered')).toBe('not-registered');
  });

  it('puts cross-category duplicates in one place', () => {
    expect(getToolBySlug('jwt-inspect')?.slug).toBe('jwt-decoder');
    expect(getToolBySlug('exif-remover')?.slug).toBe('image-metadata');
    expect(getToolBySlug('json-minifier')?.slug).toBe('json-studio');
    expect(getToolBySlug('unix-timestamp')?.slug).toBe('date-difference');
    expect(getToolsByCategory('security').some((t) => t.slug === 'exif-remover')).toBe(false);
  });

  it('finds a mode by search and points at it', () => {
    const hit = searchToolHits('png to jpg').find((h) => h.tool.slug === 'image-convert');
    expect(hit?.mode).toBe('png-to-jpg');
  });

  it('names the group and keeps mode names for tabs', () => {
    expect(getToolMeta('image-transform', 'en').name).toBe('Edit Image');
    expect(getModeMeta('image-transform', 'en').name).not.toBe('Edit Image');
  });
});
