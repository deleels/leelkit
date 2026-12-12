import { useT } from '../../i18n';

export interface FooterProps {
  onNavigate: (canonicalPath: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { t } = useT();

  return (
    <footer
      className="mt-auto px-[var(--edge)] py-5 text-xs text-[var(--ink-muted)] pb-24 lg:pb-5 border-t border-white/70"
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <span className="hidden md:inline">{t('footer.tagline')}</span>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-medium">
          <button
            type="button"
            onClick={() => onNavigate('/privacy/')}
            className="jk-link cursor-pointer"
          >
            {t('nav.privacy')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/settings/')}
            className="jk-link cursor-pointer"
          >
            {t('nav.settings')}
          </button>
        </div>
      </div>
    </footer>
  );
}
