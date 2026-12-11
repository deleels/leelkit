import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  GraduationCap,
  Home,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Star
} from 'lucide-react';
import type { CategoryId, ParsedRoute } from '../../types/tool';
import { useT } from '../../i18n';
import { setSidebarCollapsed, usePreferences } from '../../state/preferences';
import { CATEGORY_METAS, getToolsByCategory } from '../../tools/registry';
import { resolveAssetUrl } from '../../utils/assets';
import { CategoryIcon, XLogoIcon } from './Icons';

export interface SidebarProps {
  route: ParsedRoute;
  onNavigate: (canonicalPath: string) => void;
  onOpenSearch: () => void;
  compactDrawer?: boolean;
  onCloseDrawer?: () => void;
}

export function Sidebar({
  route,
  onNavigate,
  onOpenSearch,
  compactDrawer = false,
  onCloseDrawer
}: SidebarProps) {
  const { t, toolMeta } = useT();
  const { sidebarCollapsed } = usePreferences();
  const collapsed = !compactDrawer && sidebarCollapsed;

  const initialExpanded: CategoryId | null =
    route.kind === 'category' ? route.category : null;
  const [expandedCat, setExpandedCat] = useState<CategoryId | null>(initialExpanded);

  const navigateAndClose = (path: string) => {
    onNavigate(path);
    onCloseDrawer?.();
  };

  const renderCategoryRow = (catId: CategoryId, accent: string) => {
    const tools = getToolsByCategory(catId);
    const isCurrentCategory =
      (route.kind === 'category' && route.category === catId) || expandedCat === catId;
    const isExpanded = !collapsed && expandedCat === catId;
    const featuredSlice = tools.slice(0, 4);

    return (
      <div key={catId} className="space-y-1">
        <button
          type="button"
          onClick={() => {
            if (collapsed) {
              navigateAndClose(`/${catId}/`);
              return;
            }
            setExpandedCat((prev) => (prev === catId ? null : catId));
          }}
          aria-expanded={isExpanded}
          title={collapsed ? t(`categories.${catId}.name`) : undefined}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-sm font-semibold transition-colors cursor-pointer"
          style={{
            borderRadius: 'var(--radius-sm)',
            backgroundColor: isCurrentCategory ? accent : 'transparent',
            color: isCurrentCategory ? '#111111' : 'var(--ink)',
            border: isCurrentCategory ? '2px solid #111111' : '2px solid transparent'
          }}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-6 h-6 shrink-0 inline-flex items-center justify-center"
              style={{
                backgroundColor: accent,
                color: '#111111',
                border: '1.5px solid #111111',
                borderRadius: '5px'
              }}
            >
              <CategoryIcon category={catId} className="w-3.5 h-3.5" />
            </span>
            {!collapsed && (
              <span className="truncate">{t(`categories.${catId}.name`)}</span>
            )}
          </span>
          {!collapsed && (
            <span className="flex items-center gap-1.5 shrink-0 font-mono-jk text-xs opacity-80">
              <span>{tools.length}</span>
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </span>
          )}
        </button>

        {isExpanded && (
          <div
            className="ms-4 ps-3 py-1 space-y-1"
            style={{ borderInlineStart: '2px solid var(--ink)' }}
          >
            {featuredSlice.map((tool) => {
              const activeTool = route.kind === 'tool' && route.slug === tool.slug;
              return (
                <button
                  key={tool.slug}
                  type="button"
                  onClick={() => navigateAndClose(`/tools/${tool.slug}/`)}
                  className="block w-full text-start text-xs py-1 px-2 rounded cursor-pointer truncate hover:underline"
                  style={{
                    fontWeight: activeTool ? 800 : 500,
                    backgroundColor: activeTool ? 'var(--surface)' : 'transparent'
                  }}
                >
                  {toolMeta(tool.slug).name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => navigateAndClose(`/${catId}/`)}
              className="block w-full text-start font-mono-jk text-[11px] font-bold py-1 px-2 cursor-pointer hover:underline"
            >
              {tools.length > 0
                ? t('nav.allCount', { count: tools.length })
                : t('nav.openCategory', { name: t(`categories.${catId}.name`) })}
            </button>
          </div>
        )}
      </div>
    );
  };

  const firstSix = CATEGORY_METAS.slice(0, 6);
  const remainingSix = CATEGORY_METAS.slice(6);

  const primaryBtnStyle = (active: boolean) => ({
    borderRadius: 'var(--radius-sm)',
    backgroundColor: active ? 'var(--ink)' : 'transparent',
    color: active ? 'var(--bg)' : 'var(--ink)'
  });

  return (
    <aside
      className={compactDrawer ? 'flex flex-col h-full bg-[var(--bg-subtle)]' : 'jk-sidebar'}
      data-collapsed={collapsed ? 'true' : 'false'}
      aria-label="Primary navigation"
    >
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 px-3 py-3 shrink-0"
        style={{ borderBlockEnd: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => navigateAndClose('/')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-start"
        >
          <img
            src={resolveAssetUrl('icon.svg')}
            alt="ToolBox"
            width={28}
            height={28}
            className="w-7 h-7 shrink-0"
            style={{
              backgroundColor: 'var(--accent-yellow)',
              border: '2px solid #111111',
              borderRadius: '6px'
            }}
          />
          {!collapsed && (
            <span className="font-extrabold tracking-tight text-sm uppercase truncate">
              {t('nav.brand')}
            </span>
          )}
        </button>

        {!compactDrawer && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!collapsed)}
            aria-label={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
            title={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
            className="p-1.5 cursor-pointer hover:bg-[var(--surface)] rounded"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Search Trigger */}
      <div className="p-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenSearch();
            onCloseDrawer?.();
          }}
          aria-label={t('nav.searchPlaceholder')}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-semibold bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">{t('nav.searchPlaceholder')}</span>}
          </span>
          {!collapsed && (
            <span className="flex items-center gap-1 shrink-0">
              <kbd className="jk-keycap">⌘</kbd>
              <kbd className="jk-keycap">K</kbd>
            </span>
          )}
        </button>
      </div>

      {/* Scrollable Nav & Categories */}
      <nav className="flex-1 overflow-y-auto jk-scroll-area px-2.5 pb-3 space-y-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => navigateAndClose('/')}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 text-sm font-bold cursor-pointer"
            style={primaryBtnStyle(route.kind === 'home')}
            title={collapsed ? t('nav.home') : undefined}
          >
            <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>{t('nav.home')}</span>}
          </button>
          <button
            type="button"
            onClick={() => navigateAndClose('/recent/')}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 text-sm font-bold cursor-pointer"
            style={primaryBtnStyle(route.kind === 'recent')}
            title={collapsed ? t('nav.recent') : undefined}
          >
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>{t('nav.recent')}</span>}
          </button>
          <button
            type="button"
            onClick={() => navigateAndClose('/favorites/')}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 text-sm font-bold cursor-pointer"
            style={primaryBtnStyle(route.kind === 'favorites')}
            title={collapsed ? t('nav.favorites') : undefined}
          >
            <Star className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>{t('nav.favorites')}</span>}
          </button>
        </div>

        <div className="pt-1 space-y-1">
          {!collapsed && (
            <div className="px-2.5 pb-1 font-mono-jk text-[10px] font-bold tracking-wider uppercase text-[var(--ink-muted)]">
              {t('nav.toolsHeading')}
            </div>
          )}
          {firstSix.map((meta) => renderCategoryRow(meta.id, meta.accentVar))}

          {/* Career / Sponsors entry matching screenshot-1 */}
          <button
            type="button"
            onClick={() => navigateAndClose('/career/')}
            title={collapsed ? t('nav.career') : undefined}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-sm font-semibold cursor-pointer"
            style={{
              borderRadius: 'var(--radius-sm)',
              backgroundColor: route.kind === 'career' ? 'var(--accent-sky)' : 'transparent',
              color: route.kind === 'career' ? '#111111' : 'var(--ink)',
              border: route.kind === 'career' ? '2px solid #111111' : '2px solid transparent'
            }}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-6 h-6 shrink-0 inline-flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--accent-sky)',
                  color: '#111111',
                  border: '1.5px solid #111111',
                  borderRadius: '5px'
                }}
              >
                <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              {!collapsed && <span className="truncate">{t('nav.career')}</span>}
            </span>
            {!collapsed && (
              <span className="flex items-center gap-1.5 shrink-0 font-mono-jk text-xs opacity-80">
                <span>1</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            )}
          </button>

          {remainingSix.map((meta) => renderCategoryRow(meta.id, meta.accentVar))}
        </div>
      </nav>

      {/* Sticky Footer */}
      <div
        className="p-2.5 space-y-1 shrink-0 bg-[var(--bg-subtle)]"
        style={{ borderBlockStart: 'var(--border)' }}
      >
        <a
          href="https://x.com/arorabuilds"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-center gap-2 px-2.5 py-2 text-xs font-extrabold jk-tactile-sm"
          style={{
            backgroundColor: 'var(--accent-yellow)',
            color: '#111111',
            border: '2px solid #111111',
            borderRadius: 'var(--radius-sm)'
          }}
          title={t('nav.followOnX')}
        >
          <XLogoIcon className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span className="truncate">{t('nav.followOnX')}</span>}
        </a>

        <button
          type="button"
          onClick={() => navigateAndClose('/contact/')}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
          style={primaryBtnStyle(route.kind === 'contact')}
          title={collapsed ? t('nav.contact') : undefined}
        >
          <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {!collapsed && <span>{t('nav.contact')}</span>}
        </button>

        <button
          type="button"
          onClick={() => navigateAndClose('/privacy/')}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
          style={primaryBtnStyle(route.kind === 'privacy')}
          title={collapsed ? t('nav.privacy') : undefined}
        >
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {!collapsed && <span>{t('nav.privacy')}</span>}
        </button>

        <button
          type="button"
          onClick={() => navigateAndClose('/settings/')}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
          style={primaryBtnStyle(route.kind === 'settings')}
          title={collapsed ? t('nav.settings') : undefined}
        >
          <Settings className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {!collapsed && <span>{t('nav.settings')}</span>}
        </button>
      </div>
    </aside>
  );
}
