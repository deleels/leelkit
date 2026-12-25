import type { ReactNode } from 'react';
import type { ParsedRoute } from '../../types/tool';
import { getToolBySlug } from '../../tools/registry';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

export interface AppLayoutProps {
  route: ParsedRoute;
  onNavigate: (canonicalPath: string) => void;
  onOpenSearch: () => void;
  onOpenFile: () => void;
  children: ReactNode;
}

export function AppLayout({ route, onNavigate, onOpenSearch, onOpenFile, children }: AppLayoutProps) {
  const tone =
    route.kind === 'category' ? route.category : route.kind === 'tool' ? getToolBySlug(route.slug)?.category : undefined;

  return (
    <div className="jk-site jk-paper" data-tone={tone}>
      <SiteHeader
        route={route}
        onNavigate={onNavigate}
        onOpenSearch={onOpenSearch}
        onOpenFile={onOpenFile}
      />
      <main>{children}</main>
      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
}
