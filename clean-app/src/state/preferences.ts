export const STORAGE_KEYS = {
  favorites: 'tb_favorites',
  recents: 'tb_recents'
} as const;

// Older versions kept LaTeX projects and recent files here. "Clear all local data" deletes it.
const LOCAL_DB_NAME = 'leelkit-local-db';

// The design has a light theme only.
export function applyThemeToDom(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = 'light';
  }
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
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jk-local-data-cleared'));
  }
}
