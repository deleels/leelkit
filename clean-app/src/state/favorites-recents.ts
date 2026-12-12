import { useSyncExternalStore } from 'react';
import type { RecentToolEntry } from '../types/tool';
import { STORAGE_KEYS } from './preferences';
import { groupSlugOf } from '../tools/groups';

export const MAX_RECENT_TOOLS = 50;

const listeners = new Set<() => void>();

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage errors
  }
}

function loadFavorites(): string[] {
  const parsed = safeReadJson<unknown>(STORAGE_KEYS.favorites, []);
  if (!Array.isArray(parsed)) return [];
  // Slugs saved before tools were grouped are stored under the tool that now holds them.
  return Array.from(
    new Set(
      parsed
        .filter((item): item is string => typeof item === 'string' && item.length > 0)
        .map(groupSlugOf)
    )
  );
}

function loadRecents(): RecentToolEntry[] {
  const parsed = safeReadJson<unknown>(STORAGE_KEYS.recents, []);
  if (!Array.isArray(parsed)) return [];
  const valid: RecentToolEntry[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as RecentToolEntry).slug === 'string' &&
      typeof (item as RecentToolEntry).ts === 'number'
    ) {
      const slug = groupSlugOf((item as RecentToolEntry).slug);
      if (seen.has(slug)) continue;
      seen.add(slug);
      valid.push({ slug, ts: (item as RecentToolEntry).ts });
    }
    if (valid.length >= MAX_RECENT_TOOLS) break;
  }
  return valid;
}

let favoritesCache: string[] = loadFavorites();
let recentsCache: RecentToolEntry[] = loadRecents();

function refreshAndNotify(): void {
  favoritesCache = loadFavorites();
  recentsCache = loadRecents();
  for (const l of listeners) l();
}

if (typeof window !== 'undefined') {
  window.addEventListener('jk-local-data-cleared', refreshAndNotify);
}

export function getFavorites(): string[] {
  return favoritesCache;
}

export function isFavorite(slug: string): boolean {
  return favoritesCache.includes(groupSlugOf(slug));
}

export function toggleFavorite(slug: string): boolean {
  const current = loadFavorites();
  const key = groupSlugOf(slug);
  const exists = current.includes(key);
  const next = exists ? current.filter((s) => s !== key) : [key, ...current];
  safeWriteJson(STORAGE_KEYS.favorites, next);
  favoritesCache = next;
  for (const l of listeners) l();
  return !exists;
}

export function clearFavorites(): void {
  safeWriteJson(STORAGE_KEYS.favorites, []);
  favoritesCache = [];
  for (const l of listeners) l();
}

export function getRecents(): RecentToolEntry[] {
  return recentsCache;
}

export function recordRecentTool(slug: string, now = Date.now()): RecentToolEntry[] {
  if (!slug) return recentsCache;
  const key = groupSlugOf(slug);
  const current = loadRecents().filter((entry) => entry.slug !== key);
  const next = [{ slug: key, ts: now }, ...current].slice(0, MAX_RECENT_TOOLS);
  safeWriteJson(STORAGE_KEYS.recents, next);
  recentsCache = next;
  for (const l of listeners) l();
  return next;
}

export function clearRecents(): void {
  safeWriteJson(STORAGE_KEYS.recents, []);
  recentsCache = [];
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFavorites(): string[] {
  return useSyncExternalStore(subscribe, getFavorites, getFavorites);
}

export function useRecents(): RecentToolEntry[] {
  return useSyncExternalStore(subscribe, getRecents, getRecents);
}
