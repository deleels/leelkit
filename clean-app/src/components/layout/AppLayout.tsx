import type { ReactNode } from 'react';
import type { LocaleCode, ParsedRoute } from '../../types/tool';
import { getToolBySlug } from '../../tools/registry';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

export interface AppLayoutProps {
  route: ParsedRoute;
  onNavigate: (canonicalPath: string) => void;
  onChangeLocale: (locale: LocaleCode) => void;
  onOpenSearch: () => void;
  onOpenFile: () => void;
  children: ReactNode;
}

/** Each category has its own paper colour, so a page shows which kind of file it is for. */
export function AppLayout({ route, onNavigate, onChangeLocale, onOpenSearch, onOpenFile, children }: AppLayoutProps) {
  const tone =
    route.kind === 'category' ? route.category : route.kind === 'tool' ? getToolBySlug(route.slug)?.category : undefined;

  return (
    <div className="jk-site jk-paper" data-tone={tone}>
      <SiteHeader
        route={route}
        onNavigate={onNavigate}
        onChangeLocale={onChangeLocale}
        onOpenSearch={onOpenSearch}
        onOpenFile={onOpenFile}
      />
      <main>{children}</main>
      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
}
