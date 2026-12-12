import { Home, Search } from 'lucide-react';
import { useT } from '../../i18n';
import { glassAsset } from '../layout/Icons';

export interface NotFoundPageProps {
  missingPath?: string;
  onNavigate: (canonicalPath: string) => void;
  onOpenSearch: () => void;
}

export function NotFoundPage({
  missingPath,
  onNavigate,
  onOpenSearch
}: NotFoundPageProps) {
  const { t } = useT();

  return (
    <div className="px-[var(--edge)] py-12 sm:py-20 max-w-3xl mx-auto">
      <div className="p-6 sm:p-10 jk-surface-lg space-y-4">
        <img src={glassAsset('spheres-bowl.webp')} alt="" aria-hidden="true" className="w-36 h-36 object-contain" />
        <span className="jk-pill">404</span>
        <h1 className="text-[clamp(2rem,4.6vw,3.2rem)] font-extrabold tracking-[-0.04em] leading-[1.05]">
          {t('pages.notFound.title')}
        </h1>
        <p className="text-sm text-[var(--ink-muted)]">{t('pages.notFound.desc')}</p>
        {missingPath && (
          <div className="font-mono-jk text-xs px-3 py-2 bg-white/60 rounded-xl shadow-[inset_0_0_0_1px_var(--line)]">
            {missingPath}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="jk-btn-ink text-sm"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>{t('pages.notFound.backHome')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            className="jk-btn-glass text-sm"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>{t('pages.notFound.openSearch')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
