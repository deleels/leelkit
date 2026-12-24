import { Home, Search } from 'lucide-react';
import { Scene } from '../layout/Scene';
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
    <>
      <Scene name="home" title={t('pages.notFound.title')} lede={t('pages.notFound.desc')} />
      <div className="jk-content" data-narrow>
        <div className="space-y-4">
          {missingPath && (
            <div className="font-mono-jk text-xs px-3 py-2 bg-[var(--bg-subtle)] rounded-lg">
              {missingPath}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="jk-btn-ink"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>{t('pages.notFound.backHome')}</span>
            </button>
            <button
              type="button"
              onClick={onOpenSearch}
              className="jk-btn-glass"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>{t('pages.notFound.openSearch')}</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
