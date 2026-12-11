import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useT } from '../../i18n';
import { dismissSupportDialog } from '../../state/preferences';
import { XLogoIcon } from '../layout/Icons';

export interface SupportDialogProps {
  open: boolean;
  onClose: () => void;
}

export function SupportDialog({ open, onClose }: SupportDialogProps) {
  const { t } = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-label={t('dialogs.support.title')}
      className="jk-dialog"
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <span className="jk-pill jk-pill-yellow">{t('dialogs.support.badge')}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close support dialog"
            className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <h2 className="text-xl font-extrabold tracking-tight">
          {t('dialogs.support.title')}
        </h2>

        <p className="text-base font-semibold leading-relaxed">
          {t('dialogs.support.message')}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <a
            href="https://x.com/arorabuilds"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              dismissSupportDialog();
              onClose();
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold jk-tactile-sm"
            style={{
              backgroundColor: 'var(--accent-yellow)',
              color: '#111111',
              border: '2px solid #111111',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            <XLogoIcon className="w-4 h-4" />
            <span>{t('dialogs.support.cta')}</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {t('dialogs.support.later')}
          </button>

          <button
            type="button"
            onClick={() => {
              dismissSupportDialog();
              onClose();
            }}
            className="px-3 py-2 text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] underline cursor-pointer"
          >
            {t('dialogs.support.dismiss')}
          </button>
        </div>
      </div>
    </dialog>
  );
}
