import { useEffect, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import type { LocaleCode } from '../../types/tool';
import { SUPPORTED_LOCALES, useT } from '../../i18n';
import {
  clearAllLocalData,
  setSidebarCollapsed,
  usePreferences
} from '../../state/preferences';
import { cacheAllForOffline, getOfflineStatus } from '../../state/offline';

export interface SettingsPageProps {
  onChangeLocale: (locale: LocaleCode) => void;
}

export function SettingsPage({
  onChangeLocale
}: SettingsPageProps) {
  const { t } = useT();
  const { locale, sidebarCollapsed } = usePreferences();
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
    <div className="px-[var(--edge)] py-8 sm:py-12 max-w-4xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-[clamp(2rem,4.6vw,3.2rem)] font-extrabold tracking-[-0.04em] leading-[1.05]">
          {t('pages.settings.title')}
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-muted)]">
          {t('pages.settings.subtitle')}
        </p>
      </header>

      {/* Language */}
      <section className="p-5 sm:p-7 jk-surface-lg space-y-3">
        <h2 className="text-lg font-bold tracking-[-0.015em]">
          {t('pages.settings.languageTitle')}
        </h2>
        <p className="text-xs text-[var(--ink-muted)]">{t('pages.settings.languageHint')}</p>
        <select
          aria-label={t('pages.settings.languageTitle')}
          value={locale}
          onChange={(e) => onChangeLocale(e.target.value as LocaleCode)}
          className="jk-select max-w-sm w-full"
        >
          {SUPPORTED_LOCALES.map((loc) => (
            <option key={loc.code} value={loc.code}>
              {loc.code.toUpperCase()} · {loc.nativeName} ({loc.englishName})
            </option>
          ))}
        </select>
      </section>

      {/* Workspace */}
      <section className="p-5 sm:p-7 jk-surface-lg space-y-4">
        <h2 className="text-lg font-bold tracking-[-0.015em]">
          {t('pages.settings.workspaceTitle')}
        </h2>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <span className="text-sm font-semibold">{t('pages.settings.sidebarLabel')}</span>
          <input
            type="checkbox"
            checked={sidebarCollapsed}
            onChange={(e) => setSidebarCollapsed(e.target.checked)}
            className="w-5 h-5 accent-[#0d2b3e] cursor-pointer"
          />
        </label>
      </section>

      {/* Offline access (web build with an active service worker only) */}
      {offline.state !== 'unavailable' && (
        <section className="p-5 sm:p-7 jk-surface-lg space-y-3">
          <h2 className="text-lg font-bold tracking-[-0.015em]">
            {t('pages.settings.offlineTitle')}
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">{t('pages.settings.offlineDesc')}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleCacheAll()}
              disabled={offline.state === 'working'}
              className="jk-btn-ink text-sm disabled:opacity-60 disabled:cursor-wait"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{t('pages.settings.offlineBtn')}</span>
            </button>
            <span role="status" aria-live="polite" className="text-xs font-bold">
              {offline.state === 'working' && offline.total > 0 &&
                t('pages.settings.offlineProgress', { done: offline.done, total: offline.total })}
              {offline.state === 'done' && (
                <span className="jk-pill jk-pill-mint">{t('pages.settings.offlineDone')}</span>
              )}
              {offline.state === 'error' && t('pages.settings.offlineError')}
            </span>
          </div>
        </section>
      )}

      {/* Data Wipe */}
      <section className="p-5 sm:p-7 jk-surface-lg space-y-3">
        <h2 className="text-lg font-bold tracking-[-0.015em]">
          {t('pages.settings.dataTitle')}
        </h2>
        <p className="text-xs text-[var(--ink-muted)]">{t('pages.settings.dataDesc')}</p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleClear}
            className="jk-btn-glass text-sm !text-[var(--danger-text)]"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>{t('pages.settings.clearDataBtn')}</span>
          </button>

          {cleared && (
            <span className="jk-pill jk-pill-mint">{t('pages.settings.clearedNotice')}</span>
          )}
        </div>
      </section>
    </div>
  );
}
