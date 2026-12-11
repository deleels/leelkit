import { useEffect } from 'react';
import { Clock, Home, Search, Settings, Star, X } from 'lucide-react';
import type { ParsedRoute } from '../../types/tool';
import { useT } from '../../i18n';
import { Sidebar } from './Sidebar';

export interface MobileNavProps {
  open: boolean;
  route: ParsedRoute;
  onClose: () => void;
  onNavigate: (canonicalPath: string) => void;
  onOpenSearch: () => void;
}

export function MobileNav({
  open,
  route,
  onClose,
  onNavigate,
  onOpenSearch
}: MobileNavProps) {
  const { t } = useT();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onClose}
            aria-hidden="true"
          />
          <div
            className="relative z-10 w-[280px] max-w-[85vw] h-full bg-[var(--bg-subtle)] flex flex-col"
            style={{ borderInlineEnd: 'var(--border)', boxShadow: 'var(--shadow-lg)' }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="absolute top-2.5 end-2.5 z-20 p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
            <Sidebar
              route={route}
              onNavigate={onNavigate}
              onOpenSearch={onOpenSearch}
              compactDrawer
              onCloseDrawer={onClose}
            />
          </div>
        </div>
      )}

      {/* Mobile Bottom Quick Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface)] flex items-center justify-around py-1.5 px-2"
        style={{ borderBlockStart: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-bold cursor-pointer"
        >
          <Home className="w-4 h-4" aria-hidden="true" />
          <span>{t('nav.home')}</span>
        </button>
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-bold cursor-pointer"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>{t('topBar.searchHint')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/recent/')}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-bold cursor-pointer"
        >
          <Clock className="w-4 h-4" aria-hidden="true" />
          <span>{t('nav.recent')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/favorites/')}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-bold cursor-pointer"
        >
          <Star className="w-4 h-4" aria-hidden="true" />
          <span>{t('nav.favorites')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/settings/')}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-bold cursor-pointer"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
          <span>{t('nav.settings')}</span>
        </button>
      </nav>
    </>
  );
}
