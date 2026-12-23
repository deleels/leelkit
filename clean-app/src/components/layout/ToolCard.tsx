import { Star } from 'lucide-react';
import type { ToolDefinition } from '../../types/tool';
import { useT } from '../../i18n';
import { toggleFavorite, useFavorites } from '../../state/favorites-recents';
import { prefetchTool } from '../../tools/registry';
import { ToolIcon } from './Icons';

export interface ToolCardProps {
  tool: ToolDefinition;
  onNavigate: (canonicalPath: string) => void;
}

/** One line in a list of tools. The whole line opens the tool. */
export function ToolCard({ tool, onNavigate }: ToolCardProps) {
  const { t, toolMeta } = useT();
  const starred = useFavorites().includes(tool.slug);
  const meta = toolMeta(tool.slug);
  const starLabel = starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd');

  return (
    <div className="jk-card-link">
      <ToolIcon slug={tool.slug} category={tool.category} className="w-6 h-6" />
      <button
        type="button"
        onMouseEnter={() => prefetchTool(tool.slug)}
        onFocus={() => prefetchTool(tool.slug)}
        onClick={() => onNavigate(`/tools/${tool.slug}/`)}
        className="jk-card-name"
      >
        {meta.name}
      </button>
      <p>{meta.shortDesc}</p>
      <button
        type="button"
        onClick={() => toggleFavorite(tool.slug)}
        aria-label={starLabel}
        title={starLabel}
        aria-pressed={starred}
        className="jk-icon-btn jk-card-star"
      >
        <Star fill={starred ? 'var(--sun)' : 'none'} aria-hidden="true" />
      </button>
    </div>
  );
}
