import { describe, expect, it } from 'vitest';
import {
  getAllModeDefinitions,
  getAllTools,
  getModeDefinition,
  getToolBySlug,
  getToolsByCategory,
  searchToolHits
} from '../../src/tools/registry';
import { CATEGORY_METAS, PRESETS, TOOL_GROUPS, groupSlugOf, modeOf, modesOf } from '../../src/tools/groups';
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
    expect(modeOf('image-redact')).toBe('image-redact');
    for (const [mode, presets] of Object.entries(PRESETS)) {
      for (const preset of presets) expect(groupSlugOf(preset), preset).toBe(groupSlugOf(mode));
    }
  });

  it('names and describes every tool, mode and category, and names every section', () => {
    for (const { slug, name, shortDesc } of [...TOOL_GROUPS, ...getAllModeDefinitions()]) {
      expect(name.trim().length, slug).toBeGreaterThan(2);
      expect(shortDesc.trim().length, slug).toBeGreaterThan(10);
    }
    for (const { id, name, description } of CATEGORY_METAS) {
      expect(name.trim().length, id).toBeGreaterThan(2);
      expect(description.trim().length, id).toBeGreaterThan(10);
    }
    for (const group of TOOL_GROUPS) {
      for (const name of Object.keys(group.sections)) expect(name.trim().length, group.slug).toBeGreaterThan(2);
    }
  });

  it('shows not found for removed categories, and opens merged list pages', () => {
    expect(parseRoutePath('/data/').kind).toBe('not-found');
    expect(parseRoutePath('/media/').kind).toBe('not-found');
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

  it('finds a mode by search and points at it', () => {
    const hit = searchToolHits('png to jpg').find((h) => h.tool.slug === 'image-convert');
    expect(hit?.mode).toBe('png-to-jpg');
  });

  it('names the group and keeps mode names for tabs', () => {
    expect(getToolBySlug('image-transform')?.name).toBe('Edit Image');
    expect(getModeDefinition('image-transform')?.name).not.toBe('Edit Image');
  });
});
