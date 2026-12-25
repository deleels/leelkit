import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const onPhone = () => window.matchMedia('(pointer: coarse)').matches;

/** What lies over the valley while it fills the window: a way back. */
export function PlayBar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const back = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const others = [...document.querySelectorAll<HTMLElement>('.jk-site > :not(main)')];
    const leaving = new AbortController();
    const { signal } = leaving;
    for (const other of others) other.inert = true;
    back.current?.focus({ preventScroll: true });
    // The valley fills the window only, because the browser covers a real full screen with a message. The back button closes
    // the valley, so it gets a step of its own in the history.
    window.history.pushState({ valley: true }, '');
    window.addEventListener('popstate', () => close.current(), { signal });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close.current();
    }, { signal });
    return () => {
      leaving.abort();
      for (const other of others) other.inert = false;
      if (window.history.state?.valley) window.history.back();
      window.setTimeout(() => opener?.focus({ preventScroll: true }));
    };
  }, [open]);

  return (
    <div className="jk-play-bar" data-open={open || undefined}>
      <button ref={back} type="button" onClick={onClose} aria-label="Back to the tools" aria-describedby="play-hint" title="Back to the tools">
        <X className="w-5 h-5" aria-hidden="true" />
      </button>
      <p id="play-hint" className="sr-only">{onPhone() ? 'Pull anything. Drag the sky or tilt your phone to look around.' : 'Pull anything. Drag the sky to look around.'}</p>
    </div>
  );
}
