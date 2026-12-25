import { Lock, Settings } from 'lucide-react';
import { Scene } from '../layout/Scene';

const STORED = [
  'tb_theme, tb_locale, and tb_sidebar_collapsed in localStorage, which older versions used for UI preferences.',
  'tb_favorites and tb_recents (up to 50 recent slugs) in localStorage for quick navigation.',
  'leelkit-local-db in IndexedDB, which older versions used for LaTeX projects. Clear all local data in Settings deletes it.'
];

export interface PrivacyPageProps {
  onNavigate: (canonicalPath: string) => void;
}

export function PrivacyPage({ onNavigate }: PrivacyPageProps) {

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
              onClick={() => onNavigate('/settings/')}
              className="jk-btn-glass"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              <span>Manage or clear local data in Settings</span>
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
