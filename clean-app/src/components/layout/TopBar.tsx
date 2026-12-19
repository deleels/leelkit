import type { ReactNode } from 'react';
import { Globe, Menu } from 'lucide-react';
import type { LocaleCode } from '../../types/tool';
import { SUPPORTED_LOCALES, useT } from '../../i18n';

export interface TopBarProps {
  viewLabel: string;
  toolHeaderSlot?: ReactNode;
  toolActionsSlot?: ReactNode;
  onChangeLocale: (locale: LocaleCode) => void;
  onOpenMobileMenu: () => void;
}

export function TopBar({
  viewLabel,
  toolHeaderSlot,
  toolActionsSlot,
  onChangeLocale,
  onOpenMobileMenu
}: TopBarProps) {
  const { t, locale } = useT();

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
        {toolHeaderSlot ? (
          <div className="min-w-0 flex-1">{toolHeaderSlot}</div>
        ) : (
          <span className="text-sm font-semibold truncate">{viewLabel}</span>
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
                {loc.nativeName}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  );
}
