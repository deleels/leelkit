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
            className="fixed inset-0 bg-[rgb(13_43_62/0.25)] backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <div
            className="relative z-10 w-[280px] max-w-[85vw] h-full bg-[var(--sky-haze)] flex flex-col shadow-[var(--shadow-lg)]"
            style={{ borderInlineEnd: 'var(--border)', boxShadow: 'var(--shadow-lg)' }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="absolute top-3 end-3 z-20 p-2 rounded-full bg-white/70 hover:bg-white transition-colors cursor-pointer"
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
        className="lg:hidden fixed bottom-3 inset-x-3 z-30 jk-film !rounded-full flex items-center justify-around py-1.5 px-2"
      >
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium cursor-pointer rounded-full"
        >
          <Home className="w-4 h-4" aria-hidden="true" />
          <span>{t('nav.home')}</span>
        </button>
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium cursor-pointer rounded-full"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>{t('topBar.searchHint')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/recent/')}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium cursor-pointer rounded-full"
        >
          <Clock className="w-4 h-4" aria-hidden="true" />
          <span>{t('nav.recent')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/favorites/')}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium cursor-pointer rounded-full"
        >
          <Star className="w-4 h-4" aria-hidden="true" />
          <span>{t('nav.favorites')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/settings/')}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium cursor-pointer rounded-full"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
          <span>{t('nav.settings')}</span>
        </button>
      </nav>
    </>
  );
}
