import { Lock, Settings } from 'lucide-react';
import { Scene } from '../layout/Scene';
import { translate, useT } from '../../i18n';

export interface PrivacyPageProps {
  onNavigate: (canonicalPath: string) => void;
}

export function PrivacyPage({ onNavigate }: PrivacyPageProps) {
  const { t, locale } = useT();
  const rawItems = translate(locale, 'pages.privacy.storageItems');
  const storageItems = Array.isArray(rawItems)
    ? (rawItems as string[])
    : [
        'tb_theme, tb_locale, and tb_sidebar_collapsed in localStorage for UI preferences.',
        'tb_favorites and tb_recents (up to 50 recent slugs) in localStorage for quick navigation.',
        'leelkit-local-db in IndexedDB, which older versions used for LaTeX projects. Clear all local data in Settings deletes it.'
      ];

  return (
    <>
      <Scene name="dawn" title={t('pages.privacy.title')} lede={t('pages.privacy.subtitle')} />
      <div className="jk-content" data-narrow>
        <section className="jk-section space-y-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <h2 className="jk-heading">{t('pages.privacy.promiseTitle')}</h2>
          </div>
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            {t('pages.privacy.promiseBody')}
          </p>
        </section>

        <section className="jk-section space-y-3">
          <h2 className="jk-heading">{t('pages.privacy.storageTitle')}</h2>
          <ul className="list-disc ps-5 space-y-2 text-sm text-[var(--ink-muted)]">
            {storageItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/settings/')}
              className="jk-btn-glass"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              <span>{t('pages.privacy.manageBtn')}</span>
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
