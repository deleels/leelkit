import { useSyncExternalStore } from 'react';
import type { LocaleCode } from '../types/tool';
import { isValidLocale, parseRoutePath } from '../utils/router';

export const STORAGE_KEYS = {
  locale: 'tb_locale',
  favorites: 'tb_favorites',
  recents: 'tb_recents'
} as const;

// Older versions kept LaTeX projects and recent files here. "Clear all local data" deletes it.
const LOCAL_DB_NAME = 'leelkit-local-db';

export interface PreferencesSnapshot {
  locale: LocaleCode;
}

const listeners = new Set<() => void>();

function safeStorageGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function getSavedLocale(): LocaleCode {
  const saved = safeStorageGet(STORAGE_KEYS.locale);
  if (isValidLocale(saved)) {
    return saved;
  }
  if (typeof document !== 'undefined') {
    const htmlLang = document.documentElement.lang;
    if (isValidLocale(htmlLang)) return htmlLang;
  }
  return 'en';
}

function buildSnapshot(): PreferencesSnapshot {
  return { locale: getSavedLocale() };
}

let cachedSnapshot: PreferencesSnapshot = buildSnapshot();

function notifyListeners(): void {
  cachedSnapshot = buildSnapshot();
  for (const listener of listeners) {
    listener();
  }
}

// The design has a light theme only.
function applyThemeToDom(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = 'light';
  }
}

export function applyLocaleToDom(locale: LocaleCode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
    document.documentElement.dir = 'ltr';
  }
}

export function setSavedLocale(locale: LocaleCode): void {
  safeStorageSet(STORAGE_KEYS.locale, locale);
  applyLocaleToDom(locale);
  notifyListeners();
}

export function bootPreferences(): PreferencesSnapshot {
  applyThemeToDom();

  let initialLocale = getSavedLocale();
  if (typeof window !== 'undefined') {
    const raw =
      window.location.hash && window.location.hash.startsWith('#/')
        ? window.location.hash.slice(1)
        : window.location.pathname;
    const parsed = parseRoutePath(raw, initialLocale);
    if (parsed.locale !== initialLocale) {
      initialLocale = parsed.locale;
      safeStorageSet(STORAGE_KEYS.locale, initialLocale);
    }
  }
  applyLocaleToDom(initialLocale);

  cachedSnapshot = buildSnapshot();
  return cachedSnapshot;
}

export function subscribePreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPreferencesSnapshot(): PreferencesSnapshot {
  return cachedSnapshot;
}

export function usePreferences(): PreferencesSnapshot {
  return useSyncExternalStore(subscribePreferences, getPreferencesSnapshot, getPreferencesSnapshot);
}

export async function clearAllLocalData(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('tb_')) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage failures
  }

  if (typeof indexedDB !== 'undefined') {
    await new Promise<void>((resolve) => {
      try {
        const req = indexedDB.deleteDatabase(LOCAL_DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  applyThemeToDom();
  applyLocaleToDom('en');
  notifyListeners();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jk-local-data-cleared'));
  }
}
