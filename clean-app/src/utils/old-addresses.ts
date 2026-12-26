import { normalizePathname } from './router';

export const OLD_ADDRESSES: Record<string, string> = {
  '/favorites/': '/',
  '/recent/': '/',
  '/settings/': '/',
  '/tools/pdf-bates/': '/tools/pdf-page-numbers/',
  '/tools/pdf-booklet/': '/tools/pdf-n-up/',
  '/tools/pdf-change-password/': '/tools/pdf-unlock/',
  '/tools/pdf-delete-pages/': '/tools/pdf-organizer/',
  '/tools/pdf-duplicate/': '/tools/pdf-organizer/',
  '/tools/pdf-extract-odd-even/': '/tools/pdf-extract/',
  '/tools/pdf-interleave/': '/tools/pdf-merge/',
  '/tools/pdf-protect/': '/tools/pdf-unlock/',
  '/tools/pdf-restrict/': '/tools/pdf-unlock/',
  '/tools/pdf-rotate/': '/tools/pdf-organizer/'
};

export function currentAddress(pathname: string): string {
  const english = /^\/+id(\/|$)/.test(pathname) ? normalizePathname(pathname.replace(/^\/+id/, '')) : pathname;
  return OLD_ADDRESSES[normalizePathname(english)] ?? english;
}
