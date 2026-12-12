import { ArrowRight, Star, Trash2 } from 'lucide-react';
import { useT } from '../../i18n';
import { clearFavorites, toggleFavorite, useFavorites } from '../../state/favorites-recents';
import { getCategoryMeta, getToolBySlug, prefetchTool } from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';

export interface FavoritesPageProps {
  onNavigate: (canonicalPath: string) => void;
}

export function FavoritesPage({ onNavigate }: FavoritesPageProps) {
  const { t, toolMeta } = useT();
  const favorites = useFavorites();

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-5xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
            {t('pages.favorites.title')}
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">{t('pages.favorites.subtitle')}</p>
        </div>

        {favorites.length > 0 && (
          <button
            type="button"
            onClick={() => clearFavorites()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('pages.favorites.clearBtn')}</span>
          </button>
        )}
      </header>

      {favorites.length === 0 ? (
        <div className="p-8 text-center jk-surface space-y-2">
          <Star className="w-8 h-8 mx-auto text-[var(--ink-muted)]" aria-hidden="true" />
          <h2 className="text-base font-extrabold">{t('pages.favorites.emptyTitle')}</h2>
          <p className="text-sm text-[var(--ink-muted)]">{t('pages.favorites.emptyDesc')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {favorites.map((slug) => {
            const tool = getToolBySlug(slug);
            const meta = toolMeta(slug);
            const cat = getCategoryMeta(tool?.category ?? 'utilities');
            return (
              <div
                key={slug}
                className="p-4 bg-[var(--surface)] jk-tactile flex flex-col justify-between gap-3"
                style={{ borderRadius: 'var(--radius-md)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-7 h-7 shrink-0 inline-flex items-center justify-center"
                      style={{
                        backgroundColor: cat.accentVar,
                        color: '#111111',
                        border: '1px solid var(--line-strong)',
                        borderRadius: '5px'
                      }}
                    >
                      <CategoryIcon category={cat.id} className="w-3.5 h-3.5" />
                    </span>
                    <button
                      type="button"
                      onMouseEnter={() => prefetchTool(slug)}
                      onFocus={() => prefetchTool(slug)}
                      onClick={() => onNavigate(`/tools/${slug}/`)}
                      className="font-extrabold text-sm text-start truncate hover:underline cursor-pointer"
                    >
                      {meta.name}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleFavorite(slug)}
                    aria-label={t('toolShell.favoriteRemove')}
                    className="p-1 shrink-0 cursor-pointer"
                  >
                    <Star className="w-4 h-4" fill="var(--accent-primary)" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onMouseEnter={() => prefetchTool(slug)}
                  onFocus={() => prefetchTool(slug)}
                  onClick={() => onNavigate(`/tools/${slug}/`)}
                  className="inline-flex items-center gap-1 text-xs font-extrabold hover:underline cursor-pointer self-end"
                >
                  <span>Open</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
