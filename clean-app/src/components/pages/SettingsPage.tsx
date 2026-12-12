import { useEffect, useState } from 'react';
import { Download, Monitor, Moon, Sun, Trash2 } from 'lucide-react';
import type { LocaleCode, ThemeMode } from '../../types/tool';
import { SUPPORTED_LOCALES, useT } from '../../i18n';
import {
  clearAllLocalData,
  setSidebarCollapsed,
  setTheme,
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
  const { theme, locale, sidebarCollapsed } = usePreferences();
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

  const themes: Array<{ mode: ThemeMode; label: string; icon: typeof Sun }> = [
    { mode: 'light', label: t('pages.settings.themeLight'), icon: Sun },
    { mode: 'dark', label: t('pages.settings.themeDark'), icon: Moon },
    { mode: 'system', label: t('pages.settings.themeSystem'), icon: Monitor }
  ];

  const handleClear = async () => {
    await clearAllLocalData();
    setCleared(true);
  };

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-4xl mx-auto space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
          {t('pages.settings.title')}
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-muted)]">
          {t('pages.settings.subtitle')}
        </p>
      </header>

      {/* Theme */}
      <section className="p-5 sm:p-6 bg-[var(--surface)] jk-surface space-y-3">
        <h2 className="text-base font-extrabold uppercase tracking-tight">
          {t('pages.settings.appearanceTitle')}
        </h2>
        <div className="grid grid-cols-3 gap-3 max-w-md">
          {themes.map(({ mode, label, icon: Icon }) => {
            const active = theme === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                aria-pressed={active}
                className="flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-extrabold jk-tactile-sm cursor-pointer"
                style={{
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                  color: active ? '#111111' : 'var(--ink)',
                  border: active ? '1px solid var(--line-strong)' : 'var(--border)'
                }}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Language */}
      <section className="p-5 sm:p-6 bg-[var(--surface)] jk-surface space-y-3">
        <h2 className="text-base font-extrabold uppercase tracking-tight">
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
              {loc.code.toUpperCase()} — {loc.nativeName} ({loc.englishName})
            </option>
          ))}
        </select>
      </section>

      {/* Workspace */}
      <section className="p-5 sm:p-6 bg-[var(--surface)] jk-surface space-y-4">
        <h2 className="text-base font-extrabold uppercase tracking-tight">
          {t('pages.settings.workspaceTitle')}
        </h2>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <span className="text-sm font-semibold">{t('pages.settings.sidebarLabel')}</span>
          <input
            type="checkbox"
            checked={sidebarCollapsed}
            onChange={(e) => setSidebarCollapsed(e.target.checked)}
            className="w-5 h-5 accent-[#111111] cursor-pointer"
          />
        </label>
      </section>

      {/* Offline access (web build with an active service worker only) */}
      {offline.state !== 'unavailable' && (
        <section className="p-5 sm:p-6 bg-[var(--surface)] jk-surface space-y-3">
          <h2 className="text-base font-extrabold uppercase tracking-tight">
            {t('pages.settings.offlineTitle')}
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">{t('pages.settings.offlineDesc')}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleCacheAll()}
              disabled={offline.state === 'working'}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold jk-tactile-sm cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              style={{
                backgroundColor: 'var(--accent-success)',
                color: '#111111',
                border: '1px solid var(--line-strong)',
                borderRadius: 'var(--radius-sm)'
              }}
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
      <section className="p-5 sm:p-6 bg-[var(--surface)] jk-surface space-y-3">
        <h2 className="text-base font-extrabold uppercase tracking-tight">
          {t('pages.settings.dataTitle')}
        </h2>
        <p className="text-xs text-[var(--ink-muted)]">{t('pages.settings.dataDesc')}</p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold jk-tactile-sm cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-danger)',
              color: '#111111',
              border: '1px solid var(--line-strong)',
              borderRadius: 'var(--radius-sm)'
            }}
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
