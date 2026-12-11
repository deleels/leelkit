import type { CategoryId, LocaleCode, ParsedRoute } from '../types/tool';

export const NON_EN_LOCALES: readonly LocaleCode[] = [
  'zh',
  'ja',
  'es',
  'fr',
  'de',
  'hi',
  'pt',
  'ru',
  'te',
  'ta',
  'pl',
  'nl',
  'kn',
  'vi',
  'id',
  'ur',
  'bho',
  'mai',
  'ko',
  'bn',
  'ar'
] as const;

export const ALL_LOCALE_CODES: readonly LocaleCode[] = ['en', ...NON_EN_LOCALES] as const;

export const RTL_LOCALES = new Set<LocaleCode>(['ar', 'ur']);

export const CATEGORY_IDS: readonly CategoryId[] = [
  'images',
  'pdf',
  'data',
  'developer',
  'text',
  'design',
  'files',
  'utilities',
  'media',
  'business',
  'security',
  'social'
] as const;

const CATEGORY_SET = new Set<string>(CATEGORY_IDS);
const NON_EN_SET = new Set<string>(NON_EN_LOCALES);

export function isValidLocale(code: string | null | undefined): code is LocaleCode {
  return Boolean(code && (code === 'en' || NON_EN_SET.has(code)));
}

export function isRtlLocaleCode(locale: LocaleCode): boolean {
  return RTL_LOCALES.has(locale);
}

export function normalizePathname(raw: string): string {
  const withoutHash = raw.split('#')[0] || '/';
  const withoutQuery = withoutHash.split('?')[0] || '/';
  const ensuredLeading = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  const collapsed = ensuredLeading.replace(/\/{2,}/g, '/');
  if (collapsed === '/') return '/';
  return collapsed.endsWith('/') ? collapsed : `${collapsed}/`;
}

export function parseRoutePath(rawPath: string, fallbackLocale: LocaleCode = 'en'): ParsedRoute {
  const normalized = normalizePathname(rawPath);
  const segments = normalized.split('/').filter(Boolean);

  let locale: LocaleCode = fallbackLocale;
  let rest = segments;

  if (segments.length > 0 && NON_EN_SET.has(segments[0])) {
    locale = segments[0] as LocaleCode;
    rest = segments.slice(1);
  }

  if (rest.length === 0) {
    return { kind: 'home', locale };
  }

  if (rest.length === 1) {
    const seg = rest[0];
    if (CATEGORY_SET.has(seg)) {
      return { kind: 'category', category: seg as CategoryId, locale };
    }
    if (seg === 'recent') return { kind: 'recent', locale };
    if (seg === 'favorites') return { kind: 'favorites', locale };
    if (seg === 'privacy') return { kind: 'privacy', locale };
    if (seg === 'settings') return { kind: 'settings', locale };
  }

  if (rest.length === 2 && rest[0] === 'tools' && rest[1]) {
    return { kind: 'tool', slug: rest[1], locale };
  }

  return { kind: 'not-found', path: normalized, locale };
}

export function stripLocalePrefix(rawPath: string): string {
  const normalized = normalizePathname(rawPath);
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length > 0 && NON_EN_SET.has(segments[0])) {
    const rest = segments.slice(1);
    return rest.length === 0 ? '/' : `/${rest.join('/')}/`;
  }
  return normalized;
}

export function buildRoutePath(canonicalRoute: string, locale: LocaleCode): string {
  const clean = normalizePathname(stripLocalePrefix(canonicalRoute));
  if (locale === 'en') {
    return clean;
  }
  return clean === '/' ? `/${locale}/` : `/${locale}${clean}`;
}

// Base path of the web build (import.meta.env.BASE_URL), always with a trailing slash.
function appBase(): string {
  const base = (import.meta.env?.BASE_URL as string | undefined) || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

// Turns a browser pathname into an app route path by removing the base path.
export function stripBasePath(pathname: string): string {
  const base = appBase();
  if (base === '/' || base === './') return pathname || '/';
  const bare = base.slice(0, -1);
  if (pathname === bare || pathname === base) return '/';
  return pathname.startsWith(base) ? `/${pathname.slice(base.length)}` : pathname;
}

// Turns an app route path into a browser pathname by adding the base path.
export function withBasePath(routePath: string): string {
  const base = appBase();
  if (base === '/' || base === './') return routePath;
  return `${base}${routePath.replace(/^\/+/, '')}`;
}

export function buildHref(canonicalRoute: string, locale: LocaleCode, useHashRouter = false): string {
  const path = buildRoutePath(canonicalRoute, locale);
  return useHashRouter ? `#${path}` : path;
}
