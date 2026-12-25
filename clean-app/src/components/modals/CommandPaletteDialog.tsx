import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Search, X } from 'lucide-react';
import type { CategoryId } from '../../types/tool';
import { CATEGORY_METAS, categoryOf } from '../../tools/groups';
import { modeName, searchToolHits } from '../../tools/registry';
import { PAGE_TITLES } from '../../utils/page-texts';
import { ToolIcon } from '../layout/Icons';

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
      const title = mode === tool.slug ? tool.name : `${modeName(mode)} · ${tool.name}`;
      return {
        id: `tool:${tool.slug}`,
        kind: 'tool' as const,
        title,
        subtitle: categoryOf(tool.category).name,
        path: `/tools/${mode}/`,
        category: tool.category
      };
    });

    const page = (id: string, title: string, path: string) => ({
      id: `page:${id}`,
      kind: 'page' as const,
      title,
      subtitle: '',
      path
    });
    const staticPages: PaletteItem[] = [
      page('home', 'Home', '/'),
      page('saved', PAGE_TITLES.saved, '/favorites/'),
      page('privacy', PAGE_TITLES.privacy, '/privacy/'),
      page('settings', PAGE_TITLES.settings, '/settings/'),
      ...CATEGORY_METAS.map((cat) => ({
        id: `cat:${cat.id}`,
        kind: 'page' as const,
        title: cat.name,
        subtitle: cat.description,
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

    const leadingPages = q ? filteredPages.filter((p) => p.title.toLowerCase().startsWith(q)) : [];
    const otherPages = filteredPages.filter((p) => !leadingPages.includes(p));
    return [...leadingPages, ...matchedTools, ...otherPages].slice(0, 24);
  }, [query]);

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
      aria-label="Search tools & pages"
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
          className="flex items-center gap-2.5 px-4 py-3 "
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
            placeholder="Search by tool name or file type"
            aria-label="Search tools & pages"
            className="flex-1 bg-transparent text-base focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="jk-icon-btn"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto jk-scroll-area p-2 ">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--ink-muted)]">
              No matching tools or pages found.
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
                  className="jk-dialog-row"
                  data-selected={selected}
                >
                  {item.category ? (
                    <ToolIcon slug={item.kind === 'tool' ? item.id.slice(5) : undefined} category={item.category} />
                  ) : (
                    <FileText className="w-5 h-5 shrink-0 text-[var(--ink-muted)]" strokeWidth={1.5} aria-hidden="true" />
                  )}
                  <span className="min-w-0 truncate text-sm font-medium">{item.title}</span>
                  {item.kind === 'tool' && (
                    <span className="ms-auto shrink-0 text-xs text-[var(--ink-muted)]">{item.subtitle}</span>
                  )}
                </button>
              );
            })
          )}
        </div>

      </div>
    </dialog>
  );
}
