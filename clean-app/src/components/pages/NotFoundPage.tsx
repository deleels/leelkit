import { Home, Search } from 'lucide-react';
import { useT } from '../../i18n';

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
    <div className="px-4 sm:px-8 py-12 max-w-2xl mx-auto">
      <div className="p-6 sm:p-8 bg-[var(--surface)] jk-surface-lg space-y-4">
        <span className="jk-pill jk-pill-yellow">404</span>
        <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
          {t('pages.notFound.title')}
        </h1>
        <p className="text-sm text-[var(--ink-muted)]">{t('pages.notFound.desc')}</p>
        {missingPath && (
          <div className="font-mono-jk text-xs px-3 py-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
            {missingPath}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)' }}
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>{t('pages.notFound.backHome')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>{t('pages.notFound.openSearch')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
