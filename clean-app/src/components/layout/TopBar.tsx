import type { ReactNode } from 'react';
import { Globe, Menu, Moon, Settings, Sun } from 'lucide-react';
import type { LocaleCode, ParsedRoute } from '../../types/tool';
import { SUPPORTED_LOCALES, useT } from '../../i18n';
import { toggleLightDarkTheme, usePreferences } from '../../state/preferences';

export interface TopBarProps {
  route: ParsedRoute;
  viewLabel: string;
  toolHeaderSlot?: ReactNode;
  toolActionsSlot?: ReactNode;
  onNavigate: (canonicalPath: string) => void;
  onChangeLocale: (locale: LocaleCode) => void;
  onOpenCommandPalette: () => void;
  onOpenFilePicker: () => void;
  onTriggerPaste: () => void;
  onOpenMobileMenu: () => void;
}

export function TopBar({
  route,
  viewLabel,
  toolHeaderSlot,
  toolActionsSlot,
  onNavigate,
  onChangeLocale,
  onOpenCommandPalette,
  onOpenFilePicker,
  onTriggerPaste,
  onOpenMobileMenu
}: TopBarProps) {
  const { t, locale } = useT();
  const { resolvedTheme } = usePreferences();
  const isToolRoute = route.kind === 'tool' && Boolean(toolHeaderSlot);

  return (
    <header className="jk-topbar">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t('topBar.openMenu')}
          className="lg:hidden p-1.5 jk-tactile-sm bg-[var(--surface)] cursor-pointer shrink-0"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
        </button>

        {isToolRoute ? (
          <div className="min-w-0 flex-1">{toolHeaderSlot}</div>
        ) : (
          <div className="flex items-center gap-3 min-w-0 flex-wrap">
            <span className="font-mono-jk text-xs font-extrabold tracking-wider uppercase">
              {viewLabel}
            </span>
            <span
              className="hidden sm:inline-block h-4 w-[2px] bg-[var(--ink-muted)] opacity-35"
              aria-hidden="true"
            />
            <div className="hidden md:flex items-center gap-3 text-xs font-medium text-[var(--ink-muted)]">
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--ink)]"
              >
                <kbd className="jk-keycap">⌘</kbd>
                <kbd className="jk-keycap">K</kbd>
                <span>{t('topBar.searchHint')}</span>
              </button>
              <button
                type="button"
                onClick={onOpenFilePicker}
                className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--ink)]"
              >
                <kbd className="jk-keycap">⌘</kbd>
                <kbd className="jk-keycap">O</kbd>
                <span>{t('topBar.openFileHint')}</span>
              </button>
              <button
                type="button"
                onClick={onTriggerPaste}
                className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--ink)]"
              >
                <kbd className="jk-keycap">⌘</kbd>
                <kbd className="jk-keycap">V</kbd>
                <span>{t('topBar.pasteHint')}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {toolActionsSlot}

        <label className="hidden sm:inline-flex items-center gap-1.5 bg-[var(--surface)] px-2 py-1 jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
          <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only">{t('topBar.languageLabel')}</span>
          <select
            aria-label={t('topBar.languageLabel')}
            value={locale}
            onChange={(e) => onChangeLocale(e.target.value as LocaleCode)}
            className="bg-transparent font-mono-jk text-xs font-bold uppercase focus:outline-none cursor-pointer"
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.code}>
                {loc.code.toUpperCase()} · {loc.nativeName}
              </option>
            ))}
          </select>
        </label>

        <span className="jk-pill jk-pill-mint" title="100% local execution">
          <span
            className="w-2 h-2 rounded-full bg-[#111111] inline-block"
            aria-hidden="true"
          />
          <span>{t('topBar.localPill')}</span>
        </span>

        <button
          type="button"
          onClick={() => toggleLightDarkTheme()}
          aria-label={t('topBar.toggleTheme')}
          title={t('topBar.toggleTheme')}
          data-testid="theme-toggle"
          className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('/settings/')}
          aria-label={t('topBar.settingsLabel')}
          title={t('topBar.settingsLabel')}
          className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
