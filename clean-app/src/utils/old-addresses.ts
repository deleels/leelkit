import { normalizePathname } from './router';

export const OLD_ADDRESSES: Record<string, string> = {
  '/favorites/': '/',
  '/recent/': '/',
  '/settings/': '/'
};

export function currentAddress(pathname: string): string {
  const english = /^\/+id(\/|$)/.test(pathname) ? normalizePathname(pathname.replace(/^\/+id/, '')) : pathname;
  return OLD_ADDRESSES[normalizePathname(english)] ?? english;
}
