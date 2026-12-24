import { Star } from 'lucide-react';
import type { ToolDefinition } from '../../types/tool';
import { useT } from '../../i18n';
import { toggleFavorite, useFavorites } from '../../state/favorites-recents';
import { prefetchTool } from '../../tools/registry';
import { ToolIcon } from './Icons';

export interface ToolCardProps {
  tool: ToolDefinition;
  onNavigate: (canonicalPath: string) => void;
  /** Leaves out the description. It stays as a tooltip. */
  brief?: boolean;
}

/** One line in a list of tools. The whole line opens the tool. */
export function ToolCard({ tool, onNavigate, brief = false }: ToolCardProps) {
  const { t, toolMeta } = useT();
  const starred = useFavorites().includes(tool.slug);
  const meta = toolMeta(tool.slug);
  const starLabel = starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd');

  return (
    <div className="jk-card-link" data-brief={brief || undefined}>
      <span className="jk-dab" data-category={tool.category}>
        <ToolIcon slug={tool.slug} category={tool.category} className="w-6 h-6" />
      </span>
      <button
        type="button"
        onMouseEnter={() => prefetchTool(tool.slug)}
        onFocus={() => prefetchTool(tool.slug)}
        onClick={() => onNavigate(`/tools/${tool.slug}/`)}
        title={brief ? meta.shortDesc : undefined}
        className="jk-card-name"
      >
        <span>{meta.name}</span>
      </button>
      {!brief && <p>{meta.shortDesc}</p>}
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
