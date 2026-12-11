import { useT } from '../../i18n';

export interface FooterProps {
  onNavigate: (canonicalPath: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { t } = useT();

  return (
    <footer
      className="mt-auto px-4 sm:px-6 py-4 bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)] pb-20 lg:pb-4"
      style={{ borderBlockStart: 'var(--border)' }}
    >
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-bold text-[var(--ink)]">{t('footer.attribution')}</span>
          <a
            href="https://x.com/arorabuilds"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono-jk font-bold underline hover:text-[var(--ink)]"
          >
            {t('footer.handle')}
          </a>
          <span>·</span>
          <a
            href="mailto:wickedcroc@gmail.com"
            className="font-mono-jk font-bold underline hover:text-[var(--ink)]"
          >
            {t('footer.email')}
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold">
          <span className="font-mono-jk hidden md:inline">{t('footer.tagline')}</span>
          <button
            type="button"
            onClick={() => onNavigate('/career/')}
            className="hover:underline cursor-pointer"
          >
            {t('nav.career')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/privacy/')}
            className="hover:underline cursor-pointer"
          >
            {t('nav.privacy')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/contact/')}
            className="hover:underline cursor-pointer"
          >
            {t('nav.contact')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/settings/')}
            className="hover:underline cursor-pointer"
          >
            {t('nav.settings')}
          </button>
        </div>
      </div>
    </footer>
  );
}
