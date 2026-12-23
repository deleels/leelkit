import { useEffect, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import type { LocaleCode } from '../../types/tool';
import { Scene } from '../layout/Scene';
import { SUPPORTED_LOCALES, useT } from '../../i18n';
import {
  clearAllLocalData,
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
  const { locale } = usePreferences();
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
      <Scene name="dawn" title={t('pages.settings.title')} lede={t('pages.settings.subtitle')} />
      <div className="jk-content" data-narrow>
        {/* Language */}
        <section className="jk-section space-y-3">
          <h2 className="jk-heading">
            {t('pages.settings.languageTitle')}
          </h2>
          <p className="text-[0.8125rem] text-[var(--ink-muted)]">{t('pages.settings.languageHint')}</p>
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

        {/* Offline access (web build with an active service worker only) */}
        {offline.state !== 'unavailable' && (
          <section className="jk-section space-y-3">
            <h2 className="jk-heading">
              {t('pages.settings.offlineTitle')}
            </h2>
            <p className="text-[0.8125rem] text-[var(--ink-muted)]">{t('pages.settings.offlineDesc')}</p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCacheAll()}
                disabled={offline.state === 'working'}
                className="jk-btn-ink"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>{t('pages.settings.offlineBtn')}</span>
              </button>
              <span role="status" aria-live="polite" className="text-[0.8125rem]">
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
        <section className="jk-section space-y-3">
          <h2 className="jk-heading">
            {t('pages.settings.dataTitle')}
          </h2>
          <p className="text-[0.8125rem] text-[var(--ink-muted)]">{t('pages.settings.dataDesc')}</p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleClear}
              className="jk-btn-glass !text-[var(--danger-text)]"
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
    </>
  );
}
