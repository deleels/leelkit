import { ArrowRight, Star, Trash2 } from 'lucide-react';
import { useT } from '../../i18n';
import { clearFavorites, toggleFavorite, useFavorites } from '../../state/favorites-recents';
import { getCategoryMeta, getToolBySlug, prefetchTool } from '../../tools/registry';
import { CategoryIcon, glassAsset } from '../layout/Icons';

export interface FavoritesPageProps {
  onNavigate: (canonicalPath: string) => void;
}

export function FavoritesPage({ onNavigate }: FavoritesPageProps) {
  const { t, toolMeta } = useT();
  const favorites = useFavorites();

  return (
    <div className="px-[var(--edge)] py-8 sm:py-12 space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[clamp(2rem,4.6vw,3.2rem)] font-extrabold tracking-[-0.04em] leading-[1.05]">
            {t('pages.favorites.title')}
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">{t('pages.favorites.subtitle')}</p>
        </div>

        {favorites.length > 0 && (
          <button
            type="button"
            onClick={() => clearFavorites()}
            className="jk-btn-glass text-sm"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('pages.favorites.clearBtn')}</span>
          </button>
        )}
      </header>

      {favorites.length === 0 ? (
        <div className="p-8 sm:p-12 text-center jk-surface-lg space-y-3">
          <img src={glassAsset('daisy-sphere.webp')} alt="" aria-hidden="true" className="w-28 h-28 mx-auto object-contain" />
          <h2 className="text-lg font-bold">{t('pages.favorites.emptyTitle')}</h2>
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
                className="p-4 sm:p-5 jk-surface jk-card-link flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CategoryIcon category={cat.id} className="w-9 h-9" />
                    <button
                      type="button"
                      onMouseEnter={() => prefetchTool(slug)}
                      onFocus={() => prefetchTool(slug)}
                      onClick={() => onNavigate(`/tools/${slug}/`)}
                      className="font-semibold text-[0.95rem] text-start truncate cursor-pointer"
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
                    <Star className="w-4 h-4" fill="var(--accent-star)" stroke="#9a6b00" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onMouseEnter={() => prefetchTool(slug)}
                  onFocus={() => prefetchTool(slug)}
                  onClick={() => onNavigate(`/tools/${slug}/`)}
                  className="inline-flex items-center gap-1 text-sm font-medium text-[var(--ink-accent)] cursor-pointer self-end"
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
