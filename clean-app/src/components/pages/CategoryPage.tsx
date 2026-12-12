import { useMemo, useState } from 'react';
import { ArrowRight, Search, Star } from 'lucide-react';
import type { CategoryId } from '../../types/tool';
import { useT } from '../../i18n';
import { toggleFavorite, useFavorites } from '../../state/favorites-recents';
import { getCategoryMeta, getToolsByCategory, prefetchTool } from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';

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
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-6xl mx-auto space-y-6">
      <header
        className="p-5 sm:p-6 jk-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{
          backgroundColor: catMeta.accentVar,
          color: '#111111',
          border: '1px solid var(--line-strong)'
        }}
      >
        <div className="flex items-start gap-3.5">
          <span
            className="w-12 h-12 shrink-0 inline-flex items-center justify-center bg-white"
            style={{
              border: '1px solid var(--line-strong)',
              borderRadius: 'var(--radius-sm)',
              boxShadow: 'var(--shadow-sm)'
            }}
          >
            <CategoryIcon category={category} className="w-6 h-6" />
          </span>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
              {t(`categories.${category}.name`)}
            </h1>
            <p className="text-sm font-semibold opacity-90 mt-1">
              {t(`categories.${category}.description`)}
            </p>
          </div>
        </div>
        <span
          className="font-mono-jk text-xs font-extrabold px-3 py-1.5 bg-white text-[#111111] self-start sm:self-center shrink-0"
          style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)' }}
        >
          {t('pages.category.toolsCount', { count: allInCategory.length })}
        </span>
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
          <p className="text-sm font-bold">
            {allInCategory.length === 0
              ? t('pages.category.emptyBatch')
              : t('pages.category.emptyFilter', { query: filter })}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tool) => {
            const meta = toolMeta(tool.slug);
            const starred = favorites.includes(tool.slug);
            return (
              <div
                key={tool.slug}
                className="p-4 bg-[var(--surface)] jk-tactile flex flex-col justify-between gap-3"
                style={{ borderRadius: 'var(--radius-md)' }}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onMouseEnter={() => prefetchTool(tool.slug)}
                      onFocus={() => prefetchTool(tool.slug)}
                      onClick={() => onNavigate(`/tools/${tool.slug}/`)}
                      className="text-start font-extrabold text-base hover:underline cursor-pointer"
                    >
                      {meta.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(tool.slug)}
                      aria-label={
                        starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd')
                      }
                      className="p-1 shrink-0 cursor-pointer"
                    >
                      <Star
                        className="w-4 h-4"
                        fill={starred ? 'var(--accent-primary)' : 'none'}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                    {meta.shortDesc}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
                    /tools/{tool.slug}/
                  </span>
                  <button
                    type="button"
                    onMouseEnter={() => prefetchTool(tool.slug)}
                    onFocus={() => prefetchTool(tool.slug)}
                    onClick={() => onNavigate(`/tools/${tool.slug}/`)}
                    className="inline-flex items-center gap-1 text-xs font-extrabold hover:underline cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
