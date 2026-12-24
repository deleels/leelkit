import { useEffect, useRef, useState } from 'react';
import { Hand, MoveHorizontal, X } from 'lucide-react';
import { useT } from '../i18n';

const HINT = 6000; // ms

/** What lies over the valley while it fills the window: a way back, and a hint that goes away by itself. */
export function PlayBar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  const back = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [hint, setHint] = useState(false);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const others = [...document.querySelectorAll<HTMLElement>('.jk-site > :not(main)')];
    const page = document.documentElement;
    const leaving = new AbortController();
    const { signal } = leaving;
    for (const other of others) other.inert = true;
    setHint(true);
    const timer = window.setTimeout(() => setHint(false), HINT);
    back.current?.focus({ preventScroll: true });
    // An iPhone cannot do this. There the valley fills the window only.
    let entered = false;
    page.requestFullscreen?.({ navigationUI: 'hide' }).then(() => {
      entered = true;
      if (signal.aborted) void document.exitFullscreen().catch(() => {});
    }, () => {});
    document.addEventListener('fullscreenchange', () => {
      if (entered && !document.fullscreenElement) close.current();
    }, { signal });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close.current();
    }, { signal });
    return () => {
      window.clearTimeout(timer);
      leaving.abort();
      setHint(false);
      for (const other of others) other.inert = false;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      window.setTimeout(() => opener?.focus({ preventScroll: true }));
    };
  }, [open]);

  return (
    <div className="jk-play-bar" data-open={open || undefined}>
      <button ref={back} type="button" onClick={onClose} aria-label={t('home.playClose')} title={t('home.playClose')}>
        <X className="w-5 h-5" aria-hidden="true" />
      </button>
      <p data-shown={hint || undefined}>
        <Hand className="w-6 h-6" aria-hidden="true" />
        <MoveHorizontal className="w-6 h-6" aria-hidden="true" />
        <span className="sr-only">{t(window.matchMedia('(pointer: coarse)').matches ? 'home.playHint' : 'home.playHintDesk')}</span>
      </p>
    </div>
  );
}
