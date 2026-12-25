import { normalizePathname } from './router';

export const OLD_ADDRESSES: Record<string, string> = {
  '/tools/pdf-delete-pages/': '/tools/pdf-organizer/',
  '/tools/pdf-duplicate/': '/tools/pdf-organizer/',
  '/tools/pdf-rotate/': '/tools/pdf-organizer/'
};

export function currentAddress(pathname: string): string {
  const english = /^\/+id(\/|$)/.test(pathname) ? normalizePathname(pathname.replace(/^\/+id/, '')) : pathname;
  return OLD_ADDRESSES[normalizePathname(english)] ?? english;
}
