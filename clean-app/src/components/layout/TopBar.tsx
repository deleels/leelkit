import type { ReactNode } from 'react';
import { Globe, Menu, Settings } from 'lucide-react';
import type { LocaleCode, ParsedRoute } from '../../types/tool';
import { SUPPORTED_LOCALES, useT } from '../../i18n';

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
  const isToolRoute = route.kind === 'tool' && Boolean(toolHeaderSlot);

  return (
    <header className="jk-topbar">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t('topBar.openMenu')}
          className="lg:hidden p-2 rounded-full bg-white/60 hover:bg-white/85 transition-colors cursor-pointer shrink-0"
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
        </button>

        {isToolRoute ? (
          <div className="min-w-0 flex-1">{toolHeaderSlot}</div>
        ) : (
          <div className="flex items-center gap-3 min-w-0 flex-wrap">
            <span className="text-sm font-semibold">
              {viewLabel}
            </span>
            <span
              className="hidden xl:inline-block h-4 w-px bg-[var(--line-strong)]"
              aria-hidden="true"
            />
            <div className="hidden xl:flex items-center gap-3 text-xs font-medium text-[var(--ink-muted)]">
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

        <label className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 shadow-[inset_0_0_0_1px_var(--line)] cursor-pointer">
          <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only">{t('topBar.languageLabel')}</span>
          <select
            aria-label={t('topBar.languageLabel')}
            value={locale}
            onChange={(e) => onChangeLocale(e.target.value as LocaleCode)}
            className="bg-transparent text-xs font-medium focus:outline-none cursor-pointer"
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.code}>
                {loc.code.toUpperCase()} · {loc.nativeName}
              </option>
            ))}
          </select>
        </label>

        <span className="jk-pill jk-pill-mint max-md:hidden" title="100% local execution">
          <span
            className="w-2 h-2 rounded-full bg-[#2f9e44] inline-block"
            aria-hidden="true"
          />
          <span>{t('topBar.localPill')}</span>
        </span>

        <button
          type="button"
          onClick={() => onNavigate('/settings/')}
          aria-label={t('topBar.settingsLabel')}
          title={t('topBar.settingsLabel')}
          className="p-2 rounded-full bg-white/60 hover:bg-white/85 transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
