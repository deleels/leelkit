import { ArrowRight, Clock, Trash2 } from 'lucide-react';
import { useT } from '../../i18n';
import { clearRecents, useRecents } from '../../state/favorites-recents';
import { getCategoryMeta, getToolBySlug, prefetchTool } from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';

export interface RecentPageProps {
  onNavigate: (canonicalPath: string) => void;
}

export function RecentPage({ onNavigate }: RecentPageProps) {
  const { t, toolMeta } = useT();
  const recents = useRecents();

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-5xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
            {t('pages.recent.title')}
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">{t('pages.recent.subtitle')}</p>
        </div>

        {recents.length > 0 && (
          <button
            type="button"
            onClick={() => clearRecents()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('pages.recent.clearBtn')}</span>
          </button>
        )}
      </header>

      {recents.length === 0 ? (
        <div className="p-8 text-center jk-surface space-y-2">
          <Clock className="w-8 h-8 mx-auto text-[var(--ink-muted)]" aria-hidden="true" />
          <h2 className="text-base font-extrabold">{t('pages.recent.emptyTitle')}</h2>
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
                className="p-4 text-start bg-[var(--surface)] jk-tactile cursor-pointer space-y-2"
                style={{ borderRadius: 'var(--radius-md)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="w-7 h-7 inline-flex items-center justify-center"
                    style={{
                      backgroundColor: cat.accentVar,
                      color: '#111111',
                      border: '1px solid var(--line-strong)',
                      borderRadius: '5px'
                    }}
                  >
                    <CategoryIcon category={cat.id} className="w-3.5 h-3.5" />
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="font-extrabold text-sm">{meta.name}</div>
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
