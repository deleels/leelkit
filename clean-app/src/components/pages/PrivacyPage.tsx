import { useState } from 'react';
import { Lock, Trash2 } from 'lucide-react';
import { forgetSeason } from '../../paint/season';
import { Scene } from '../layout/Scene';
import { OfflineDownload } from './OfflineDownload';

const STORED = [
  'The scene you choose on the home page, such as Night or Winter. It stays until you delete it.',
  'Which pictures have already been painted, so they do not paint again. This is gone when you close the tab.',
  'The app itself and the parts of it you used, so they work without a connection. Your files are not in it.'
];

export function PrivacyPage() {
  const [forgotten, setForgotten] = useState(false);

  return (
    <>
      <Scene name="home" title="Privacy Policy" lede="Your files stay on this device. No uploads, no analytics, no tracking." />
      <div className="jk-content" data-narrow>
        <section className="jk-section space-y-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <h2 className="jk-heading">Your files never leave this device</h2>
          </div>
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            LeelKit processes images and PDFs inside your browser tab with Web APIs and WebAssembly.
          </p>
        </section>

        <section className="jk-section space-y-3">
          <h2 className="jk-heading">What is stored locally on your device</h2>
          <ul className="list-disc ps-5 space-y-2 text-sm text-[var(--ink-muted)]">
            {STORED.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                forgetSeason();
                setForgotten(true);
              }}
              className="jk-btn-glass"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Delete the chosen scene</span>
            </button>
            <span role="status" aria-live="polite">
              {forgotten && <span className="jk-pill jk-pill-mint">The chosen scene is deleted.</span>}
            </span>
          </div>
        </section>

        <OfflineDownload />
      </div>
    </>
  );
}
