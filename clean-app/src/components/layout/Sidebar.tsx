import type { ReactNode } from 'react';
import { Home, PanelLeftClose, PanelLeftOpen, Search, Settings, ShieldCheck, Star } from 'lucide-react';
import type { ParsedRoute } from '../../types/tool';
import { useT } from '../../i18n';
import { setSidebarCollapsed, usePreferences } from '../../state/preferences';
import { CATEGORY_METAS, getToolBySlug } from '../../tools/registry';
import { resolveAssetUrl } from '../../utils/assets';
import { CategoryIcon } from './Icons';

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
  const { t } = useT();
  const { sidebarCollapsed } = usePreferences();
  const collapsed = !compactDrawer && sidebarCollapsed;
  const currentCategory =
    route.kind === 'category'
      ? route.category
      : route.kind === 'tool'
        ? getToolBySlug(route.slug)?.category
        : undefined;

  const navigateAndClose = (path: string) => {
    onNavigate(path);
    onCloseDrawer?.();
  };

  const row = (path: string, label: string, icon: ReactNode, active: boolean) => (
    <button
      key={path}
      type="button"
      onClick={() => navigateAndClose(path)}
      className="jk-nav-row w-full flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium text-start cursor-pointer"
      data-active={String(active)}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
    >
      <span className="w-7 flex justify-center shrink-0" aria-hidden="true">
        {icon}
      </span>
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  );

  const collapseLabel = collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar');

  return (
    <aside
      className={compactDrawer ? 'flex flex-col h-full bg-[var(--sky-haze)]' : 'jk-sidebar'}
      data-collapsed={collapsed ? 'true' : 'false'}
      aria-label="Primary navigation"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-3 shrink-0">
        <button
          type="button"
          onClick={() => navigateAndClose('/')}
          aria-label={collapsed ? t('nav.brand') : undefined}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-start"
        >
          <img
            src={resolveAssetUrl('assets/glass/icons/app-192.png')}
            alt=""
            width={36}
            height={36}
            className="jk-glass-icon w-9 h-9"
          />
          {!collapsed && (
            <span className="text-xl font-extrabold tracking-[-0.02em] leading-none truncate">
              {t('nav.brand')}
            </span>
          )}
        </button>
        {!compactDrawer && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!collapsed)}
            aria-label={collapseLabel}
            title={collapseLabel}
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

      <div className="p-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenSearch();
            onCloseDrawer?.();
          }}
          aria-label={t('nav.searchPlaceholder')}
          title="Ctrl K"
          className="w-full flex items-center gap-2 px-3.5 py-2.5 text-sm text-[var(--ink-muted)] rounded-full bg-white/65 shadow-[inset_0_0_0_1px_var(--line)] hover:bg-white/85 transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">{t('nav.searchPlaceholder')}</span>}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto jk-scroll-area px-2.5 pb-3 space-y-5">
        <div className="space-y-1">
          {row('/', t('nav.home'), <Home className="w-4 h-4" />, route.kind === 'home')}
          {row('/favorites/', t('nav.saved'), <Star className="w-4 h-4" />, route.kind === 'saved')}
        </div>
        <div className="space-y-1">
          {CATEGORY_METAS.map((meta) =>
            row(
              `/${meta.id}/`,
              t(`categories.${meta.id}.name`),
              <CategoryIcon category={meta.id} className="w-7 h-7" />,
              currentCategory === meta.id
            )
          )}
        </div>
      </nav>

      <div className="p-2.5 space-y-1 shrink-0" style={{ borderBlockStart: 'var(--border)' }}>
        {row('/privacy/', t('nav.privacy'), <ShieldCheck className="w-4 h-4" />, route.kind === 'privacy')}
        {row('/settings/', t('nav.settings'), <Settings className="w-4 h-4" />, route.kind === 'settings')}
      </div>
    </aside>
  );
}
