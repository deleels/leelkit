import { normalizePathname } from './router';

export const OLD_ADDRESSES: Record<string, string> = {
  '/favorites/': '/',
  '/recent/': '/',
  '/settings/': '/',
  '/tools/batch-crop/': '/tools/batch-resize/',
  '/tools/batch-rotate/': '/tools/batch-resize/',
  '/tools/contact-sheet/': '/tools/images-to-pdf/',
  '/tools/image-combine/': '/tools/images-to-pdf/',
  '/tools/image-crop/': '/tools/image-transform/',
  '/tools/image-flip/': '/tools/image-transform/',
  '/tools/image-metadata/': '/tools/remove-metadata/',
  '/tools/image-redact/': '/tools/image-convert/',
  '/tools/image-rotate/': '/tools/image-transform/',
  '/tools/image-watermark/': '/tools/image-convert/',
  '/tools/pdf-add-date/': '/tools/pdf-editor/',
  '/tools/pdf-bates/': '/tools/pdf-editor/',
  '/tools/pdf-booklet/': '/tools/pdf-organizer/',
  '/tools/pdf-change-password/': '/tools/pdf-unlock/',
  '/tools/pdf-crop/': '/tools/pdf-organizer/',
  '/tools/pdf-delete-blank/': '/tools/pdf-organizer/',
  '/tools/pdf-delete-pages/': '/tools/pdf-organizer/',
  '/tools/pdf-duplicate/': '/tools/pdf-organizer/',
  '/tools/pdf-extract-odd-even/': '/tools/pdf-extract/',
  '/tools/pdf-flatten/': '/tools/pdf-editor/',
  '/tools/pdf-header-footer/': '/tools/pdf-editor/',
  '/tools/pdf-images/': '/tools/pdf-to-images/',
  '/tools/pdf-interleave/': '/tools/pdf-merge/',
  '/tools/pdf-margins/': '/tools/pdf-organizer/',
  '/tools/pdf-n-up/': '/tools/pdf-organizer/',
  '/tools/pdf-page-numbers/': '/tools/pdf-editor/',
  '/tools/pdf-protect/': '/tools/pdf-unlock/',
  '/tools/pdf-resize/': '/tools/pdf-organizer/',
  '/tools/pdf-restrict/': '/tools/pdf-unlock/',
  '/tools/pdf-reverse/': '/tools/pdf-organizer/',
  '/tools/pdf-rotate/': '/tools/pdf-organizer/',
  '/tools/pdf-to-text/': '/tools/pdf-to-images/',
  '/tools/pdf-watermark/': '/tools/pdf-editor/',
  '/tools/screenshot-stitch-horizontal/': '/tools/images-to-pdf/',
  '/tools/screenshot-stitch-vertical/': '/tools/images-to-pdf/'
};

export function currentAddress(pathname: string): string {
  const english = /^\/+id(\/|$)/.test(pathname) ? normalizePathname(pathname.replace(/^\/+id/, '')) : pathname;
  return OLD_ADDRESSES[normalizePathname(english)] ?? english;
}
