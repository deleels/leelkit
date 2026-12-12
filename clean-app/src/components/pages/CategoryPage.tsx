import { useMemo, useState } from 'react';
import { ArrowRight, Search, Star } from 'lucide-react';
import type { CategoryId } from '../../types/tool';
import { useT } from '../../i18n';
import { toggleFavorite, useFavorites } from '../../state/favorites-recents';
import { getCategoryMeta, getToolsByCategory, prefetchTool } from '../../tools/registry';
import { CategoryCrystal } from '../layout/Icons';

export interface CategoryPageProps {
  category: CategoryId;
  onNavigate: (canonicalPath: string) => void;
}

export function CategoryPage({ category, onNavigate }: CategoryPageProps) {
  const { t, toolMeta } = useT();
  const favorites = useFavorites();
  const [filter, setFilter] = useState('');

  const catMeta = getCategoryMeta(category);
  const allInCategory = getToolsByCategory(category);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return allInCategory;
    return allInCategory.filter((tool) => {
      const meta = toolMeta(tool.slug);
      return (
        meta.name.toLowerCase().includes(q) ||
        tool.slug.toLowerCase().includes(q) ||
        tool.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [allInCategory, filter, toolMeta]);

  return (
    <div className="px-[var(--edge)] py-8 sm:py-12 space-y-7">
      <header className="relative overflow-hidden jk-surface-lg px-6 py-8 sm:px-10 sm:py-12 min-h-[13rem] flex items-center">
        <span
          className="absolute inset-0 opacity-70"
          style={{ background: `radial-gradient(55% 90% at 85% 100%, ${catMeta.accentVar}, transparent 70%)` }}
          aria-hidden="true"
        />
        <CategoryCrystal
          category={category}
          className="absolute -right-4 -bottom-6 w-40 h-40 sm:w-64 sm:h-64 sm:right-6 sm:-bottom-10 opacity-95 drop-shadow-[0_18px_24px_rgb(30_80_110/0.18)] max-[420px]:opacity-60"
        />
        <div className="relative max-w-xl sm:max-w-[60%]">
          <h1 data-enter className="text-[clamp(2rem,5vw,3.6rem)] font-extrabold tracking-[-0.04em] leading-[1.02]">
            {t(`categories.${category}.name`)}
          </h1>
          <p data-enter="2" className="mt-3 text-[0.95rem] sm:text-base leading-relaxed text-[var(--ink-muted)]">
            {t(`categories.${category}.description`)}
          </p>
          <p data-enter="3" className="mt-4 text-sm font-semibold">
            {t('pages.category.toolsCount', { count: allInCategory.length })}
          </p>
        </div>
      </header>

      <div className="relative max-w-md">
        <Search
          className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[var(--ink-muted)]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t('pages.category.filterPlaceholder', {
            category: t(`categories.${category}.name`)
          })}
          aria-label={t('pages.category.filterPlaceholder', {
            category: t(`categories.${category}.name`)
          })}
          className="jk-input ps-9"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center jk-surface space-y-2">
          <p className="text-sm font-semibold">
            {allInCategory.length === 0
              ? t('pages.category.emptyBatch')
              : t('pages.category.emptyFilter', { query: filter })}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {filtered.map((tool) => {
            const meta = toolMeta(tool.slug);
            const starred = favorites.includes(tool.slug);
            return (
              <div key={tool.slug} className="jk-surface jk-card-link relative p-4 sm:p-5 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onMouseEnter={() => prefetchTool(tool.slug)}
                    onFocus={() => prefetchTool(tool.slug)}
                    onClick={() => onNavigate(`/tools/${tool.slug}/`)}
                    className="text-start font-semibold text-base cursor-pointer after:absolute after:inset-0 after:content-['']"
                  >
                    {meta.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(tool.slug)}
                    aria-label={starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd')}
                    aria-pressed={starred}
                    className="relative z-10 -m-1 p-2 shrink-0 rounded-full hover:bg-white/70 transition-colors cursor-pointer"
                  >
                    <Star
                      className="w-4 h-4"
                      fill={starred ? 'var(--accent-star)' : 'none'}
                      stroke={starred ? '#9a6b00' : 'currentColor'}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                <p className="text-sm text-[var(--ink-muted)] leading-relaxed">{meta.shortDesc}</p>
                <span className="mt-auto pt-2 inline-flex items-center gap-1 text-sm font-medium text-[var(--ink-accent)]">
                  {(tool.modes?.length ?? 0) > 1 ? t('toolShell.modesHeading', { count: tool.modes!.length }) : null}
                  <ArrowRight className="w-3.5 h-3.5 ms-auto" aria-hidden="true" />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
