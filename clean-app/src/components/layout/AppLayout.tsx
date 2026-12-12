import { useState, type ReactNode } from 'react';
import type { LocaleCode, ParsedRoute } from '../../types/tool';
import { Footer } from './Footer';
import { MobileNav } from './MobileNav';
import { SkyBackdrop } from './SkyBackdrop';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

export interface AppLayoutProps {
  route: ParsedRoute;
  viewLabel: string;
  toolHeaderSlot?: ReactNode;
  toolActionsSlot?: ReactNode;
  hideFooter?: boolean;
  onNavigate: (canonicalPath: string) => void;
  onChangeLocale: (locale: LocaleCode) => void;
  onOpenCommandPalette: () => void;
  onOpenFilePicker: () => void;
  onTriggerPaste: () => void;
  children: ReactNode;
}

export function AppLayout({
  route,
  viewLabel,
  toolHeaderSlot,
  toolActionsSlot,
  hideFooter = false,
  onNavigate,
  onChangeLocale,
  onOpenCommandPalette,
  onOpenFilePicker,
  onTriggerPaste,
  children
}: AppLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="jk-app-shell">
      <SkyBackdrop />
      <Sidebar
        route={route}
        onNavigate={onNavigate}
        onOpenSearch={onOpenCommandPalette}
      />

      <div className="jk-main-column">
        <TopBar
          route={route}
          viewLabel={viewLabel}
          toolHeaderSlot={toolHeaderSlot}
          toolActionsSlot={toolActionsSlot}
          onNavigate={onNavigate}
          onChangeLocale={onChangeLocale}
          onOpenCommandPalette={onOpenCommandPalette}
          onOpenFilePicker={onOpenFilePicker}
          onTriggerPaste={onTriggerPaste}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 min-w-0">{children}</main>

        {!hideFooter && <Footer onNavigate={onNavigate} />}
      </div>

      <MobileNav
        open={mobileMenuOpen}
        route={route}
        onClose={() => setMobileMenuOpen(false)}
        onNavigate={onNavigate}
        onOpenSearch={onOpenCommandPalette}
      />
    </div>
  );
}
