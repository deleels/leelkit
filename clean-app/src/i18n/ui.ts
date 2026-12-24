import type { LocaleCode } from '../types/tool';
import { getLocale } from './locale';

// Text inside the tool screens. The English text is the key, and ui/<locale>.json holds the
// translations. tests/unit/ui_text.test.ts fails when a text has no translation.

const loaded = new Map<LocaleCode, Record<string, string>>();
const importers = import.meta.glob<{ default: Record<string, string> }>('./ui/*.json');

export async function loadUiText(locale: LocaleCode): Promise<void> {
  const load = importers[`./ui/${locale}.json`];
  if (!load || loaded.has(locale)) return;
  loaded.set(locale, (await load()).default);
}

export function tx(text: string, vars?: Record<string, unknown>): string;
export function tx<T>(text: T, vars?: Record<string, unknown>): T;
export function tx(text: unknown, vars?: Record<string, unknown>): unknown {
  if (typeof text !== 'string') return text;
  const out = loaded.get(getLocale())?.[text] ?? text;
  return vars ? out.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name] ?? '') : all)) : out;
}
