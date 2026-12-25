import { Home, Search } from 'lucide-react';
import { Scene } from '../layout/Scene';

export interface NotFoundPageProps {
  missingPath?: string;
  onNavigate: (canonicalPath: string) => void;
  onOpenSearch: () => void;
}

export function NotFoundPage({
  missingPath,
  onNavigate,
  onOpenSearch
}: NotFoundPageProps) {

  return (
    <>
      <Scene name="home" title="Page not found" />
      <div className="jk-content" data-narrow>
        <div className="space-y-4">
          {missingPath && (
            <div className="font-mono-jk text-xs px-3 py-2 bg-[var(--bg-subtle)] rounded-lg">
              {missingPath}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              aria-label="Back to home"
              title="Back to home"
              className="jk-btn-ink"
            >
              <Home className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search tools (⌘K)"
              title="Search tools (⌘K)"
              className="jk-btn-glass"
            >
              <Search className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
