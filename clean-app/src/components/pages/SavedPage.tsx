import { History, Star, Trash2 } from 'lucide-react';
import type { ToolDefinition } from '../../types/tool';
import { Scene } from '../layout/Scene';
import { useT } from '../../i18n';
import { clearFavorites, clearRecents, useFavorites, useRecents } from '../../state/favorites-recents';
import { getToolBySlug } from '../../tools/registry';
import { ToolCard } from '../layout/ToolCard';

export interface SavedPageProps {
  onNavigate: (canonicalPath: string) => void;
}

/** Favorites and recent tools. /favorites/ and /recent/ both open it. */
export function SavedPage({ onNavigate }: SavedPageProps) {
  const { t } = useT();
  const favorites = useFavorites();
  const recents = useRecents();
  const toTools = (slugs: string[]) =>
    slugs.map(getToolBySlug).filter((tool): tool is ToolDefinition => Boolean(tool));

  const lists = [
    {
      id: 'favorites',
      title: t('pages.saved.favorites'),
      Icon: Star,
      empty: t('pages.saved.emptyFavorites'),
      clearLabel: t('pages.saved.clearFavorites'),
      clear: clearFavorites,
      tools: toTools(favorites)
    },
    {
      id: 'recent',
      title: t('pages.saved.recent'),
      Icon: History,
      empty: t('pages.saved.emptyRecent'),
      clearLabel: t('pages.saved.clearRecent'),
      clear: clearRecents,
      tools: toTools(recents.map((entry) => entry.slug))
    }
  ];

  return (
    <>
      <Scene name="home" title={t('pages.saved.title')} />
      <div className="jk-content space-y-8">
        {lists.map((list) => (
          <section key={list.id} aria-labelledby={`saved-${list.id}`} className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <h2 id={`saved-${list.id}`} className="jk-heading">
                {list.title}
              </h2>
              {list.tools.length > 0 && (
                <button
                  type="button"
                  onClick={() => list.clear()}
                  aria-label={list.clearLabel}
                  title={list.clearLabel}
                  className="jk-icon-btn text-[var(--ink-muted)]"
                >
                  <Trash2 aria-hidden="true" />
                </button>
              )}
            </div>
            {list.tools.length === 0 ? (
              <p title={list.empty} className="py-4 text-[var(--ink-muted)]">
                <list.Icon className="w-9 h-9 opacity-50" strokeWidth={1.5} aria-hidden="true" />
                <span className="sr-only">{list.empty}</span>
              </p>
            ) : (
              <div className="jk-tool-list">
                {list.tools.map((tool) => (
                  <ToolCard key={tool.slug} tool={tool} onNavigate={onNavigate} />
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
