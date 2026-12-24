import { useEffect, useState, type MouseEvent } from 'react';
import { FolderOpen, Globe, Menu, Search, X } from 'lucide-react';
import type { LocaleCode, ParsedRoute } from '../../types/tool';
import { SUPPORTED_LOCALES, useT } from '../../i18n';
import { CATEGORY_METAS, getToolBySlug, getToolsByCategory } from '../../tools/registry';
import logo from '../../assets/art/logo.png';
import { buildRoutePath, withBasePath } from '../../utils/router';

export interface SiteHeaderProps {
  route: ParsedRoute;
  onNavigate: (canonicalPath: string) => void;
  onChangeLocale: (locale: LocaleCode) => void;
  onOpenSearch: () => void;
  onOpenFile: () => void;
}

export function SiteHeader({ route, onNavigate, onChangeLocale, onOpenSearch, onOpenFile }: SiteHeaderProps) {
  const { t, toolMeta, locale } = useT();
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
    href: withBasePath(buildRoutePath(path, locale)),
    onClick: (event: MouseEvent) => {
      // Let modified clicks open a new tab.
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
          <span>{t('nav.brand')}</span>
        </a>

        <nav aria-label={t('nav.mainLabel')} className="jk-nav">
          {CATEGORY_METAS.map((meta) => (
            <a key={meta.id} {...link(`/${meta.id}/`)} aria-current={category === meta.id ? 'page' : undefined}>
              {t(`categories.${meta.id}.name`)}
            </a>
          ))}
          <a {...link('/favorites/')} aria-current={route.kind === 'saved' ? 'page' : undefined}>{t('nav.saved')}</a>
        </nav>

        <div className="jk-header-end">
          <span className="jk-icon-btn jk-lang">
            <Globe aria-hidden="true" />
            <select
              aria-label={t('topBar.languageLabel')}
              title={t('topBar.languageLabel')}
              value={locale}
              onChange={(e) => onChangeLocale(e.target.value as LocaleCode)}
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <option key={loc.code} value={loc.code}>{loc.nativeName}</option>
              ))}
            </select>
          </span>
          <button type="button" onClick={onOpenSearch} aria-label={t('nav.searchPlaceholder')} title={`${t('nav.searchPlaceholder')} (Ctrl K)`} className="jk-icon-btn">
            <Search aria-hidden="true" />
          </button>
          <button type="button" onClick={onOpenFile} aria-label={t('topBar.openFile')} title={`${t('topBar.openFile')} (Ctrl O)`} className="jk-icon-btn jk-open">
            <FolderOpen aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label={t('topBar.openMenu')}
            title={t('topBar.openMenu')}
            className="jk-icon-btn jk-menu-btn"
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav aria-label={t('nav.toolsLabel')} className="jk-menu">
          {CATEGORY_METAS.map((meta) => (
            <div key={meta.id}>
              <a {...link(`/${meta.id}/`)} className="jk-menu-title">{t(`categories.${meta.id}.name`)}</a>
              {getToolsByCategory(meta.id).map((tool) => (
                <a key={tool.slug} {...link(`/tools/${tool.slug}/`)}>{toolMeta(tool.slug).name}</a>
              ))}
            </div>
          ))}
          <div>
            <a {...link('/favorites/')}>{t('nav.saved')}</a>
            <a {...link('/settings/')}>{t('nav.settings')}</a>
          </div>
        </nav>
      )}
    </header>
  );
}
