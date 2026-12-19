import { Star } from 'lucide-react';
import type { ToolDefinition } from '../../types/tool';
import { getSectionName, useT } from '../../i18n';
import { toggleFavorite, useFavorites } from '../../state/favorites-recents';
import { prefetchTool } from '../../tools/registry';
import { CategoryIcon } from './Icons';

export interface ToolCardProps {
  tool: ToolDefinition;
  onNavigate: (canonicalPath: string) => void;
  /** Shows the category icon, for lists that mix categories. */
  showIcon?: boolean;
}

export function ToolCard({ tool, onNavigate, showIcon = false }: ToolCardProps) {
  const { t, toolMeta, locale } = useT();
  const starred = useFavorites().includes(tool.slug);
  const meta = toolMeta(tool.slug);
  const sections = Object.keys(tool.sections ?? {});
  const starLabel = starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd');

  return (
    <div className="jk-surface jk-card-link relative p-4 sm:p-5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2.5 min-w-0">
          {showIcon && <CategoryIcon category={tool.category} className="w-8 h-8" />}
          <button
            type="button"
            onMouseEnter={() => prefetchTool(tool.slug)}
            onFocus={() => prefetchTool(tool.slug)}
            onClick={() => onNavigate(`/tools/${tool.slug}/`)}
            className="text-start font-semibold text-base cursor-pointer after:absolute after:inset-0 after:content-['']"
          >
            {meta.name}
          </button>
        </span>
        <button
          type="button"
          onClick={() => toggleFavorite(tool.slug)}
          aria-label={starLabel}
          title={starLabel}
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
      {sections.length > 1 && (
        <p className="mt-auto pt-2 text-xs font-medium text-[var(--ink-accent)]">
          {sections.map((id) => getSectionName(tool.slug, id, locale)).join(' · ')}
        </p>
      )}
    </div>
  );
}
