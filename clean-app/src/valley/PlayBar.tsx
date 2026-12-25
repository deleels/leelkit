import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useT } from '../i18n';

const onPhone = () => window.matchMedia('(pointer: coarse)').matches;

/** What lies over the valley while it fills the window: a way back. */
export function PlayBar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  const back = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const others = [...document.querySelectorAll<HTMLElement>('.jk-site > :not(main)')];
    const page = document.documentElement;
    const leaving = new AbortController();
    const { signal } = leaving;
    for (const other of others) other.inert = true;
    back.current?.focus({ preventScroll: true });
    // On a phone the valley fills the window only, because the browser covers a full screen with a message. The back
    // button closes the valley there, so it gets a step of its own in the history.
    const phone = onPhone();
    let entered = false;
    if (phone) {
      window.history.pushState({ valley: true }, '');
      window.addEventListener('popstate', () => close.current(), { signal });
    } else {
      page.requestFullscreen?.({ navigationUI: 'hide' }).then(() => {
        entered = true;
        if (signal.aborted) void document.exitFullscreen().catch(() => {});
      }, () => {});
      document.addEventListener('fullscreenchange', () => {
        if (entered && !document.fullscreenElement) close.current();
      }, { signal });
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close.current();
    }, { signal });
    return () => {
      leaving.abort();
      for (const other of others) other.inert = false;
      if (phone && window.history.state?.valley) window.history.back();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      window.setTimeout(() => opener?.focus({ preventScroll: true }));
    };
  }, [open]);

  return (
    <div className="jk-play-bar" data-open={open || undefined}>
      <button ref={back} type="button" onClick={onClose} aria-label={t('home.playClose')} aria-describedby="play-hint" title={t('home.playClose')}>
        <X className="w-5 h-5" aria-hidden="true" />
      </button>
      <p id="play-hint" className="sr-only">{t(onPhone() ? 'home.playHint' : 'home.playHintDesk')}</p>
    </div>
  );
}
