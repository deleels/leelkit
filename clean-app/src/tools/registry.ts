import type { ComponentType } from 'react';
import type {
  CategoryId,
  CategoryMeta,
  DetectedFileKind,
  FileAcceptSpec,
  ToolComponentProps,
  ToolDefinition
} from '../types/tool';
import { getModeMeta, getToolMeta } from '../i18n';
import { TOOL_GROUPS, groupSlugOf } from './groups';

export const CATEGORY_METAS: readonly CategoryMeta[] = [
  { id: 'images', accent: '#5b7cfa', accentVar: 'var(--accent-blue)', order: 1 },
  { id: 'pdf', accent: '#ff6b5e', accentVar: 'var(--accent-coral)', order: 2 },
  { id: 'data', accent: '#b8f34a', accentVar: 'var(--accent-lime)', order: 3 },
  { id: 'developer', accent: '#c4b5fd', accentVar: 'var(--accent-lavender)', order: 4 },
  { id: 'text', accent: '#ffd84d', accentVar: 'var(--accent-yellow)', order: 5 },
  { id: 'design', accent: '#ff5c8a', accentVar: 'var(--accent-pink)', order: 6 },
  { id: 'files', accent: '#6ee7b7', accentVar: 'var(--accent-mint)', order: 7 },
  { id: 'utilities', accent: '#ffa94d', accentVar: 'var(--accent-orange)', order: 8 },
  { id: 'media', accent: '#7fd8ff', accentVar: 'var(--accent-sky)', order: 9 },
  { id: 'business', accent: '#ffd84d', accentVar: 'var(--accent-yellow)', order: 10 },
  { id: 'security', accent: '#6ee7b7', accentVar: 'var(--accent-mint)', order: 11 },
  { id: 'social', accent: '#7fd8ff', accentVar: 'var(--accent-sky)', order: 12 }
] as const;

const CATEGORY_MAP = new Map<CategoryId, CategoryMeta>(
  CATEGORY_METAS.map((meta) => [meta.id, meta])
);

// Every registered slug, grouped or not. A grouped slug is a "mode" of the tool that holds it.
const modeMap = new Map<string, ToolDefinition>();

interface Catalog {
  /** Tools as users see them: groups and slugs that are in no group. */
  tools: ToolDefinition[];
  /** Any registered slug to the tool that holds it. */
  toolBySlug: Map<string, ToolDefinition>;
}

let catalogCache: Catalog | null = null;

export function getCategoryMeta(id: CategoryId): CategoryMeta {
  return CATEGORY_MAP.get(id) ?? CATEGORY_METAS[0];
}

export function registerToolBatch(tools: readonly ToolDefinition[]): void {
  for (const tool of tools) {
    modeMap.set(tool.slug, tool);
  }
  catalogCache = null;
}

function unionAccepts(defs: readonly ToolDefinition[]): FileAcceptSpec | undefined {
  const withAccepts = defs.filter((d) => d.accepts);
  if (withAccepts.length === 0) return undefined;
  const mimes = new Set<string>();
  const extensions = new Set<string>();
  const kinds = new Set<DetectedFileKind>();
  let multiple = false;
  for (const def of withAccepts) {
    def.accepts?.mimes?.forEach((m) => mimes.add(m));
    def.accepts?.extensions?.forEach((e) => extensions.add(e));
    def.accepts?.kinds?.forEach((k) => kinds.add(k));
    multiple = multiple || Boolean(def.accepts?.multiple);
  }
  return {
    ...(mimes.size ? { mimes: [...mimes] } : {}),
    ...(extensions.size ? { extensions: [...extensions] } : {}),
    ...(kinds.size ? { kinds: [...kinds] } : {}),
    ...(multiple ? { multiple } : {})
  };
}

function buildCatalog(): Catalog {
  const groupTools = new Map<string, ToolDefinition>();
  for (const group of TOOL_GROUPS) {
    const parent = modeMap.get(group.slug);
    if (!parent) continue;
    const members = group.modes
      .map((slug) => modeMap.get(slug))
      .filter((def): def is ToolDefinition => Boolean(def));
    groupTools.set(group.slug, {
      ...parent,
      category: group.category ?? parent.category,
      keywords: Array.from(new Set(members.flatMap((def) => def.keywords))),
      accepts: unionAccepts(members),
      featured: members.some((def) => def.featured),
      modes: members.map((def) => def.slug)
    });
  }

  const tools: ToolDefinition[] = [];
  const toolBySlug = new Map<string, ToolDefinition>();
  for (const def of modeMap.values()) {
    const ownerSlug = groupSlugOf(def.slug);
    const owner = groupTools.get(ownerSlug) ?? (ownerSlug === def.slug ? def : undefined);
    if (!owner) {
      // The group's parent mode is not registered: show the mode on its own.
      tools.push(def);
      toolBySlug.set(def.slug, def);
      continue;
    }
    toolBySlug.set(def.slug, owner);
    if (!tools.includes(owner)) tools.push(owner);
  }
  return { tools, toolBySlug };
}

function catalog(): Catalog {
  catalogCache ??= buildCatalog();
  return catalogCache;
}

// Auto-discover batch manifest modules (./*/batch-m*.ts) at startup without edit conflicts
const discoveredBatchModules = import.meta.glob<{
  default?: readonly ToolDefinition[];
  TOOLS?: readonly ToolDefinition[];
}>('./*/batch-m*.ts', { eager: true });

for (const mod of Object.values(discoveredBatchModules)) {
  const batch = mod.default ?? mod.TOOLS;
  if (Array.isArray(batch)) {
    registerToolBatch(batch);
  }
}

/** Tools as users see them. A grouped tool lists its member slugs in `modes`. */
export function getAllTools(): ToolDefinition[] {
  return catalog().tools;
}

/** The tool that holds `slug`, whether `slug` names the tool itself or one of its modes. */
export function getToolBySlug(slug: string): ToolDefinition | undefined {
  return catalog().toolBySlug.get(slug);
}

/** The original definition registered for `slug`. The tool page renders this for the active mode. */
export function getModeDefinition(slug: string): ToolDefinition | undefined {
  return modeMap.get(slug);
}

/** Every registered slug, including modes inside groups. */
export function getAllModeDefinitions(): ToolDefinition[] {
  return Array.from(modeMap.values());
}

type ToolComponent = ComponentType<ToolComponentProps>;

// Many modes share one loader function, so caching by loader loads each code chunk once.
const loadedComponents = new Map<ToolDefinition['load'], ToolComponent>();
const pendingLoads = new Map<ToolDefinition['load'], Promise<ToolComponent>>();

/** Loads a tool's component once and caches it. */
export function loadToolComponent(def: ToolDefinition): Promise<ToolComponent> {
  const ready = loadedComponents.get(def.load);
  if (ready) return Promise.resolve(ready);
  let pending = pendingLoads.get(def.load);
  if (!pending) {
    pending = def
      .load()
      .then((mod) => {
        loadedComponents.set(def.load, mod.default);
        return mod.default;
      })
      .finally(() => pendingLoads.delete(def.load));
    pendingLoads.set(def.load, pending);
  }
  return pending;
}

/** The component of a tool whose code is already loaded, or null. */
export function peekToolComponent(def: ToolDefinition): ToolComponent | null {
  return loadedComponents.get(def.load) ?? null;
}

/** Starts loading a tool's code in the background, for example when the pointer rests on a link. */
export function prefetchTool(slug: string): void {
  const def = modeMap.get(slug) ?? getToolBySlug(slug);
  if (!def) return;
  loadToolComponent(def).catch(() => undefined);
}

/** Whether a file has a MIME type or extension that the tool lists in `accepts`. */
export function fileMatchesTool(file: File, def: ToolDefinition): boolean {
  const accepts = def.accepts;
  if (!accepts) return false;
  const name = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();
  const extOk = accepts.extensions?.some((ext) => name.endsWith(ext.toLowerCase()));
  const mimeOk =
    Boolean(mime) &&
    accepts.mimes?.some((m) => {
      const lower = m.toLowerCase();
      return lower.endsWith('/*') ? mime.startsWith(lower.slice(0, -1)) : lower === mime;
    });
  return Boolean(extOk || mimeOk);
}

export function getToolsByCategory(category: CategoryId): ToolDefinition[] {
  return getAllTools().filter(
    (tool) => tool.category === category || tool.secondaryCategories?.includes(category)
  );
}

export function getRelatedTools(tool: ToolDefinition, limit = 6): ToolDefinition[] {
  const sameCategory = getToolsByCategory(tool.category).filter((t) => t.slug !== tool.slug);
  const featuredFirst = [
    ...sameCategory.filter((t) => t.featured),
    ...sameCategory.filter((t) => !t.featured)
  ];
  if (featuredFirst.length >= limit) {
    return featuredFirst.slice(0, limit);
  }
  const seen = new Set([tool.slug, ...featuredFirst.map((t) => t.slug)]);
  const extra = getAllTools().filter((t) => !seen.has(t.slug));
  return [...featuredFirst, ...extra].slice(0, limit);
}

export function getFeaturedTools(limit = 12): ToolDefinition[] {
  const all = getAllTools();
  const featured = all.filter((t) => t.featured);
  return (featured.length > 0 ? featured : all).slice(0, limit);
}

export interface ToolSearchHit {
  tool: ToolDefinition;
  /** The slug that matched best: the tool's own slug or one of its modes. */
  mode: string;
}

// Words that carry no meaning in a search such as "pdf to word" or "pdf ke word".
const SEARCH_STOPWORDS = new Set(['to', 'and', 'the', 'a', 'of', 'for', 'ke', 'dan', 'untuk', 'dari']);

function scoreDefinition(def: ToolDefinition, names: string[], q: string, extQuery: string): number {
  const namesLower = names.map((n) => n.toLowerCase());
  const slugLower = def.slug.toLowerCase();
  const keywordsLower = def.keywords.map((k) => k.toLowerCase());
  const extsLower = (def.accepts?.extensions ?? []).map((e) => e.replace(/^\./, '').toLowerCase());

  let score = 0;
  if (slugLower === q || namesLower.includes(q)) score += 100;
  else if (slugLower.startsWith(q) || namesLower.some((n) => n.startsWith(q))) score += 60;
  else if (slugLower.includes(q) || namesLower.some((n) => n.includes(q))) score += 35;

  if (def.category.includes(q)) score += 20;
  if (keywordsLower.some((k) => k === q)) score += 45;
  else if (keywordsLower.some((k) => k.includes(q))) score += 20;

  if (extsLower.some((e) => e === extQuery || e.includes(extQuery))) score += 50;

  // A query of several words, such as "compress pdf" or "gabung pdf", matches when every word
  // appears in a name, the slug, a keyword, the category or a file type, in any order.
  const words = q.split(/\s+/).filter((w) => w && !SEARCH_STOPWORDS.has(w));
  if (words.length > 1) {
    const splitWords = (f: string) => f.split(/[\s-]+/);
    const nameFields = [...namesLower, slugLower.replace(/-/g, ' ')];
    const otherFields = [...keywordsLower, def.category];
    let wordScore = 0;
    for (const word of words) {
      if (nameFields.some((f) => splitWords(f).includes(word))) wordScore += 15;
      else if (nameFields.some((f) => f.includes(word))) wordScore += 10;
      else if (otherFields.some((f) => splitWords(f).includes(word))) wordScore += 8;
      else if (otherFields.some((f) => f.includes(word)) || extsLower.includes(word)) wordScore += 4;
      else return score;
    }
    score += wordScore;
  }
  return score;
}

/** Searches tools and their modes. Returns one hit per tool, pointing at the mode that matched best. */
export function searchToolHits(query: string, limit = 40): ToolSearchHit[] {
  const q = query.trim().toLowerCase();
  const all = getAllTools();
  if (!q) {
    const featured = all.filter((t) => t.featured);
    return (featured.length > 0 ? featured : all)
      .slice(0, limit)
      .map((tool) => ({ tool, mode: tool.slug }));
  }

  const extQuery = q.startsWith('.') ? q.slice(1) : q;
  const scored: Array<ToolSearchHit & { score: number }> = [];

  for (const tool of all) {
    const toolNames = [getToolMeta(tool.slug).name, getToolMeta(tool.slug, 'en').name];
    let best = scoreDefinition(tool, toolNames, q, extQuery);
    let bestMode = tool.slug;
    for (const modeSlug of tool.modes ?? []) {
      if (modeSlug === tool.slug) continue;
      const def = modeMap.get(modeSlug);
      if (!def) continue;
      const score = scoreDefinition(def, [getModeMeta(modeSlug).name, getModeMeta(modeSlug, 'en').name], q, extQuery);
      if (score > best) {
        best = score;
        bestMode = modeSlug;
      }
    }
    if (best > 0) {
      scored.push({ tool, mode: bestMode, score: best });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.tool.slug.localeCompare(b.tool.slug));
  return scored.slice(0, limit).map(({ tool, mode }) => ({ tool, mode }));
}

export function searchTools(query: string, limit = 40): ToolDefinition[] {
  return searchToolHits(query, limit).map((hit) => hit.tool);
}

// Tool batch loaders (M3.1–M10.2 register into this registry via registerToolBatch)
export type BatchLoader = () => Promise<void>;
const batchLoaders: BatchLoader[] = [];

export function registerLazyBatchLoader(loader: BatchLoader): void {
  batchLoaders.push(loader);
}

let batchesLoaded = false;
export async function ensureAllBatchesRegistered(): Promise<void> {
  if (batchesLoaded) return;
  batchesLoaded = true;
  await Promise.all(batchLoaders.map((load) => load().catch(() => undefined)));
}
