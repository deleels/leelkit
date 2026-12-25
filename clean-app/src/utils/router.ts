import type { CategoryId, ParsedRoute } from '../types/tool';

export const CATEGORY_IDS: readonly CategoryId[] = ['pdf', 'images'] as const;

const CATEGORY_SET = new Set<string>(CATEGORY_IDS);

export function normalizePathname(raw: string): string {
  const withoutHash = raw.split('#')[0] || '/';
  const withoutQuery = withoutHash.split('?')[0] || '/';
  const ensuredLeading = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  const collapsed = ensuredLeading.replace(/\/{2,}/g, '/');
  if (collapsed === '/') return '/';
  return collapsed.endsWith('/') ? collapsed : `${collapsed}/`;
}

export function parseRoutePath(rawPath: string): ParsedRoute {
  const normalized = normalizePathname(rawPath);
  const rest = normalized.split('/').filter(Boolean);

  if (rest.length === 0) {
    return { kind: 'home' };
  }

  if (rest.length === 1) {
    const seg = rest[0];
    if (CATEGORY_SET.has(seg)) {
      return { kind: 'category', category: seg as CategoryId };
    }
    if (seg === 'recent' || seg === 'favorites') return { kind: 'saved' };
    if (seg === 'privacy') return { kind: 'privacy' };
    if (seg === 'settings') return { kind: 'settings' };
  }

  if (rest.length === 2 && rest[0] === 'tools' && rest[1]) {
    return { kind: 'tool', slug: rest[1] };
  }

  return { kind: 'not-found', path: normalized };
}

export function englishPath(pathname: string): string {
  return /^\/+id(\/|$)/.test(pathname) ? normalizePathname(pathname.replace(/^\/+id/, '')) : pathname;
}

function appBase(): string {
  const base = (import.meta.env?.BASE_URL as string | undefined) || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export function stripBasePath(pathname: string): string {
  const base = appBase();
  if (base === '/' || base === './') return pathname || '/';
  const bare = base.slice(0, -1);
  if (pathname === bare || pathname === base) return '/';
  return pathname.startsWith(base) ? `/${pathname.slice(base.length)}` : pathname;
}

export function withBasePath(routePath: string): string {
  const base = appBase();
  if (base === '/' || base === './') return routePath;
  return `${base}${routePath.replace(/^\/+/, '')}`;
}
