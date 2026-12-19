import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Search, X } from 'lucide-react';
import type { CategoryId } from '../../types/tool';
import { useT } from '../../i18n';
import { CATEGORY_METAS, searchToolHits } from '../../tools/registry';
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
  category?: CategoryId;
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
      const toolName = toolMeta(tool.slug).name;
      // When a mode matched, show it first so "png to jpg" reads as a hit, and open that tab.
      const title = mode === tool.slug ? toolName : `${modeMeta(mode).name} · ${toolName}`;
      return {
        id: `tool:${tool.slug}`,
        kind: 'tool' as const,
        title,
        subtitle: t(`categories.${tool.category}.name`),
        path: `/tools/${mode}/`,
        category: tool.category
      };
    });

    const page = (id: string, path: string) => ({
      id: `page:${id}`,
      kind: 'page' as const,
      title: t(`nav.${id}`),
      subtitle: '',
      path
    });
    const staticPages: PaletteItem[] = [
      page('home', '/'),
      page('saved', '/favorites/'),
      page('privacy', '/privacy/'),
      page('settings', '/settings/'),
      ...CATEGORY_METAS.map((cat) => ({
        id: `cat:${cat.id}`,
        kind: 'page' as const,
        title: t(`categories.${cat.id}.name`),
        subtitle: t(`categories.${cat.id}.description`),
        path: `/${cat.id}/`,
        category: cat.id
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
                    color: 'var(--ink)'
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 shrink-0 inline-flex items-center justify-center">
                      {item.category ? (
                        <CategoryIcon category={item.category} className="w-7 h-7" />
                      ) : (
                        <FileText className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{item.title}</div>
                      {item.subtitle && (
                        <div className="text-xs truncate text-[var(--ink-muted)]">{item.subtitle}</div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

      </div>
    </dialog>
  );
}
