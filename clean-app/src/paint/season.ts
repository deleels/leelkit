import { useSyncExternalStore } from 'react';
import { SEASONS, type Season } from './scenes';

const KEY = 'tb_season';
const listeners = new Set<() => void>();
let season: Season | null = null;

function read(): Season {
  if (season) return season;
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
  }
  return (season = SEASONS.find((s) => s === saved) ?? 'dawn');
}

export function setSeason(next: Season): void {
  season = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
  }
  listeners.forEach((listener) => listener());
}

export function forgetSeason(): void {
  season = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
  }
  listeners.forEach((listener) => listener());
}

export function useSeason(): Season {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, read, () => 'dawn');
}
