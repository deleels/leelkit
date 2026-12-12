import { ArrowRight, Trash2 } from 'lucide-react';
import { useT } from '../../i18n';
import { clearRecents, useRecents } from '../../state/favorites-recents';
import { getCategoryMeta, getToolBySlug, prefetchTool } from '../../tools/registry';
import { CategoryIcon, glassAsset } from '../layout/Icons';

export interface RecentPageProps {
  onNavigate: (canonicalPath: string) => void;
}

export function RecentPage({ onNavigate }: RecentPageProps) {
  const { t, toolMeta } = useT();
  const recents = useRecents();

  return (
    <div className="px-[var(--edge)] py-8 sm:py-12 space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[clamp(2rem,4.6vw,3.2rem)] font-extrabold tracking-[-0.04em] leading-[1.05]">
            {t('pages.recent.title')}
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">{t('pages.recent.subtitle')}</p>
        </div>

        {recents.length > 0 && (
          <button
            type="button"
            onClick={() => clearRecents()}
            className="jk-btn-glass text-sm"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('pages.recent.clearBtn')}</span>
          </button>
        )}
      </header>

      {recents.length === 0 ? (
        <div className="p-8 sm:p-12 text-center jk-surface-lg space-y-3">
          <img src={glassAsset('droplet-1.webp')} alt="" aria-hidden="true" className="w-28 h-28 mx-auto object-contain" />
          <h2 className="text-lg font-bold">{t('pages.recent.emptyTitle')}</h2>
          <p className="text-sm text-[var(--ink-muted)]">{t('pages.recent.emptyDesc')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {recents.map((entry) => {
            const tool = getToolBySlug(entry.slug);
            const meta = toolMeta(entry.slug);
            const cat = getCategoryMeta(tool?.category ?? 'utilities');
            return (
              <button
                key={entry.slug}
                type="button"
                onMouseEnter={() => prefetchTool(entry.slug)}
                onFocus={() => prefetchTool(entry.slug)}
                onClick={() => onNavigate(`/tools/${entry.slug}/`)}
                className="p-4 sm:p-5 text-start jk-surface jk-card-link cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <CategoryIcon category={cat.id} className="w-9 h-9" />
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="font-semibold text-[0.95rem]">{meta.name}</div>
                <div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
                  {new Date(entry.ts).toLocaleString()}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
