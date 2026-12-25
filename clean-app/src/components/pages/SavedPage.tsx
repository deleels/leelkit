import { History, Star, Trash2 } from 'lucide-react';
import type { ToolDefinition } from '../../types/tool';
import { Scene } from '../layout/Scene';
import { clearFavorites, clearRecents, useFavorites, useRecents } from '../../state/favorites-recents';
import { getToolBySlug } from '../../tools/registry';
import { ToolCard } from '../layout/ToolCard';

export interface SavedPageProps {
  onNavigate: (canonicalPath: string) => void;
}

export function SavedPage({ onNavigate }: SavedPageProps) {
  const favorites = useFavorites();
  const recents = useRecents();
  const toTools = (slugs: string[]) =>
    slugs.map(getToolBySlug).filter((tool): tool is ToolDefinition => Boolean(tool));

  const lists = [
    {
      id: 'favorites',
      title: 'Favorites',
      Icon: Star,
      empty: 'Click the star on a tool to keep it here.',
      clearLabel: 'Clear favorites',
      clear: clearFavorites,
      tools: toTools(favorites)
    },
    {
      id: 'recent',
      title: 'Recent',
      Icon: History,
      empty: 'Tools you open show up here. The list stays in this browser.',
      clearLabel: 'Clear recent',
      clear: clearRecents,
      tools: toTools(recents.map((entry) => entry.slug))
    }
  ];

  return (
    <>
      <Scene name="home" title="Your tools" />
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
