import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useT } from '../../i18n';
import { CATEGORY_METAS, getCategoryMeta, searchToolHits } from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';

export interface CommandPaletteDialogProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (canonicalPath: string) => void;
}

interface PaletteItem {
  id: string;
  kind: 'page' | 'tool';
  title: string;
  subtitle: string;
  path: string;
  accent: string;
}

export function CommandPaletteDialog({
  open,
  onClose,
  onNavigate
}: CommandPaletteDialogProps) {
  const { t, toolMeta, modeMeta } = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setQuery('');
      setActiveIndex(0);
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const matchedTools = searchToolHits(query, 18).map(({ tool, mode }) => {
      const catMeta = getCategoryMeta(tool.category);
      const toolName = toolMeta(tool.slug).name;
      // When a mode matched, show it first so "png to jpg" reads as a hit, and open that tab.
      const title = mode === tool.slug ? toolName : `${modeMeta(mode).name} · ${toolName}`;
      return {
        id: `tool:${tool.slug}`,
        kind: 'tool' as const,
        title,
        subtitle: `${t(`categories.${tool.category}.name`)} · /tools/${mode}/`,
        path: `/tools/${mode}/`,
        accent: catMeta.accentVar
      };
    });

    const staticPages: PaletteItem[] = [
      { id: 'page:home', kind: 'page', title: t('nav.home'), subtitle: '/', path: '/', accent: 'var(--accent-primary)' },
      { id: 'page:recent', kind: 'page', title: t('nav.recent'), subtitle: '/recent/', path: '/recent/', accent: 'var(--accent-success)' },
      { id: 'page:favorites', kind: 'page', title: t('nav.favorites'), subtitle: '/favorites/', path: '/favorites/', accent: 'var(--accent-primary)' },
      { id: 'page:privacy', kind: 'page', title: t('nav.privacy'), subtitle: '/privacy/', path: '/privacy/', accent: 'var(--accent-success)' },
      { id: 'page:settings', kind: 'page', title: t('nav.settings'), subtitle: '/settings/', path: '/settings/', accent: 'var(--accent-orange)' },
      ...CATEGORY_METAS.map((cat) => ({
        id: `cat:${cat.id}`,
        kind: 'page' as const,
        title: t(`categories.${cat.id}.name`),
        subtitle: `/${cat.id}/`,
        path: `/${cat.id}/`,
        accent: cat.accentVar
      }))
    ];

    const filteredPages = q
      ? staticPages.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.path.toLowerCase().includes(q)
        )
      : staticPages.slice(0, 8);

    // A page whose name starts with the query ranks above tools that only match on keywords.
    const leadingPages = q ? filteredPages.filter((p) => p.title.toLowerCase().startsWith(q)) : [];
    const otherPages = filteredPages.filter((p) => !leadingPages.includes(p));
    return [...leadingPages, ...matchedTools, ...otherPages].slice(0, 24);
  }, [query, t, toolMeta, modeMeta]);

  useEffect(() => {
    setActiveIndex((idx) => (items.length === 0 ? 0 : Math.min(idx, items.length - 1)));
  }, [items.length]);

  const handleSelect = (item: PaletteItem) => {
    onClose();
    onNavigate(item.path);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label={t('dialogs.commandPalette.title')}
      className="jk-dialog"
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className="flex flex-col max-h-[80vh]">
        <div
          className="flex items-center gap-2.5 px-4 py-3 bg-[var(--bg-subtle)]"
          style={{ borderBlockEnd: 'var(--border)' }}
        >
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) =>
                  items.length ? (i - 1 + items.length) % items.length : 0
                );
              } else if (e.key === 'Enter' && items[activeIndex]) {
                e.preventDefault();
                handleSelect(items[activeIndex]);
              }
            }}
            placeholder={t('dialogs.commandPalette.placeholder')}
            aria-label={t('dialogs.commandPalette.title')}
            className="flex-1 bg-transparent text-sm font-semibold focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded hover:bg-[var(--surface)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto jk-scroll-area p-2 space-y-1">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--ink-muted)]">
              {t('dialogs.commandPalette.empty')}
            </div>
          ) : (
            items.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-start cursor-pointer transition-colors"
                  style={{
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: selected ? 'var(--accent-primary)' : 'transparent',
                    color: selected ? '#111111' : 'var(--ink)',
                    border: selected ? '1px solid var(--line-strong)' : '2px solid transparent'
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 shrink-0 inline-flex items-center justify-center"
                      style={{
                        backgroundColor: item.accent,
                        color: '#111111',
                        border: '1px solid var(--line-strong)',
                        borderRadius: '5px'
                      }}
                    >
                      {item.id.startsWith('cat:') ? (
                        <CategoryIcon category={item.id.slice(4) as never} className="w-3.5 h-3.5" />
                      ) : (
                        <span className="font-mono-jk text-[10px] font-extrabold">
                          {item.kind === 'tool' ? 'T' : 'P'}
                        </span>
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{item.title}</div>
                      <div
                        className="font-mono-jk text-[11px] truncate"
                        style={{ color: selected ? '#2d2a24' : 'var(--ink-muted)' }}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              );
            })
          )}
        </div>

        <div
          className="px-4 py-2 bg-[var(--bg-subtle)] font-mono-jk text-[11px] text-[var(--ink-muted)] flex items-center justify-between"
          style={{ borderBlockStart: 'var(--border)' }}
        >
          <span>{t('dialogs.commandPalette.navHint')}</span>
          <span>{items.length}</span>
        </div>
      </div>
    </dialog>
  );
}
