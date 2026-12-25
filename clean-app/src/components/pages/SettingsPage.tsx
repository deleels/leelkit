import { useEffect, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { Scene } from '../layout/Scene';
import { clearAllLocalData } from '../../state/preferences';
import { cacheAllForOffline, getOfflineStatus } from '../../state/offline';

export function SettingsPage() {
  const [cleared, setCleared] = useState(false);
  const [offline, setOffline] = useState<
    | { state: 'unavailable' }
    | { state: 'idle'; cached: number; total: number }
    | { state: 'working'; done: number; total: number }
    | { state: 'done' }
    | { state: 'error' }
  >({ state: 'unavailable' });

  useEffect(() => {
    let cancelled = false;
    void getOfflineStatus().then((status) => {
      if (cancelled || !status) return;
      setOffline(
        status.cached >= status.total ? { state: 'done' } : { state: 'idle', ...status }
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCacheAll = async () => {
    setOffline({ state: 'working', done: 0, total: 0 });
    try {
      const result = await cacheAllForOffline((p) => setOffline({ state: 'working', ...p }));
      setOffline(result.failed > 0 ? { state: 'error' } : { state: 'done' });
    } catch {
      setOffline({ state: 'error' });
    }
  };

  const handleClear = async () => {
    await clearAllLocalData();
    setCleared(true);
  };

  return (
    <>
      <Scene name="home" title="Settings" />
      <div className="jk-content" data-narrow>

        {offline.state !== 'unavailable' && (
          <section className="jk-section space-y-3">
            <h2 className="jk-heading">
              Offline access
            </h2>
            <p className="text-[0.8125rem] text-[var(--ink-muted)]">The app shell works offline after your first visit. Other tools are saved the first time you open them. Download them all now to use every tool without a connection.</p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCacheAll()}
                disabled={offline.state === 'working'}
                aria-label="Download all tools"
                title="Download all tools"
                className="jk-btn-ink"
              >
                <Download className="w-5 h-5" aria-hidden="true" />
              </button>
              <span role="status" aria-live="polite" className="text-[0.8125rem]">
                {offline.state === 'working' && offline.total > 0 &&
                  `Saving ${offline.done} of ${offline.total} files…`}
                {offline.state === 'done' && (
                  <span className="jk-pill jk-pill-mint">All tools are saved for offline use.</span>
                )}
                {offline.state === 'error' && 'Some files failed to download. Check your connection and try again.'}
              </span>
            </div>
          </section>
        )}

        <section className="jk-section space-y-3">
          <h2 className="jk-heading">
            Local browser data
          </h2>
          <p className="text-[0.8125rem] text-[var(--ink-muted)]">Wipes all tb_* localStorage keys and deletes the leelkit-local-db IndexedDB database.</p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleClear}
              className="jk-btn-glass !text-[var(--danger-text)]"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Clear all local data</span>
            </button>

            {cleared && (
              <span className="jk-pill jk-pill-mint">All local preferences, favorites, recents, and IndexedDB data have been cleared.</span>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
