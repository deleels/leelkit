import { useEffect, useState, type MouseEvent } from 'react';
import { FolderOpen, Menu, Search, X } from 'lucide-react';
import type { ParsedRoute } from '../../types/tool';
import { CATEGORY_METAS } from '../../tools/groups';
import { getToolBySlug, getToolsByCategory } from '../../tools/registry';
import logo from '../../assets/art/logo.png';
import { withBasePath } from '../../utils/router';

export interface SiteHeaderProps {
  route: ParsedRoute;
  onNavigate: (canonicalPath: string) => void;
  onOpenSearch: () => void;
  onOpenFile: () => void;
}

export function SiteHeader({ route, onNavigate, onOpenSearch, onOpenFile }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const category =
    route.kind === 'category' ? route.category : route.kind === 'tool' ? getToolBySlug(route.slug)?.category : undefined;

  useEffect(() => setMenuOpen(false), [route]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const link = (path: string) => ({
    href: withBasePath(path),
    onClick: (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      setMenuOpen(false);
      onNavigate(path);
    }
  });

  return (
    <header className="jk-header">
      <div className="jk-wrap jk-header-row">
        <a {...link('/')} className="jk-brand">
          <img src={logo} alt="" width={34} height={34} />
          <span>LeelKit</span>
        </a>

        <nav aria-label="Main navigation" className="jk-nav">
          {CATEGORY_METAS.map((meta) => (
            <a key={meta.id} {...link(`/${meta.id}/`)} aria-current={category === meta.id ? 'page' : undefined}>
              {meta.name}
            </a>
          ))}
          <a {...link('/favorites/')} aria-current={route.kind === 'saved' ? 'page' : undefined}>Your tools</a>
        </nav>

        <div className="jk-header-end">
          <button type="button" onClick={onOpenSearch} aria-label="Search everything" title="Search everything (Ctrl K)" className="jk-icon-btn">
            <Search aria-hidden="true" />
          </button>
          <button type="button" onClick={onOpenFile} aria-label="Open file" title="Open file (Ctrl O)" className="jk-icon-btn jk-open">
            <FolderOpen aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label="Open navigation menu"
            title="Open navigation menu"
            className="jk-icon-btn jk-menu-btn"
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav aria-label="Tools" className="jk-menu">
          {CATEGORY_METAS.map((meta) => (
            <div key={meta.id}>
              <a {...link(`/${meta.id}/`)} className="jk-menu-title">{meta.name}</a>
              {getToolsByCategory(meta.id).map((tool) => (
                <a key={tool.slug} {...link(`/tools/${tool.slug}/`)}>{tool.name}</a>
              ))}
            </div>
          ))}
          <div>
            <a {...link('/favorites/')}>Your tools</a>
            <a {...link('/settings/')}>Settings</a>
          </div>
        </nav>
      )}
    </header>
  );
}
