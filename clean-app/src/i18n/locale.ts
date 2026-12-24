import type { LocaleCode } from '../types/tool';
import { isValidLocale } from '../utils/router';

/** The language the page shows now. */
export function getLocale(): LocaleCode {
  if (typeof document !== 'undefined' && isValidLocale(document.documentElement.lang)) {
    return document.documentElement.lang;
  }
  return 'en';
}
