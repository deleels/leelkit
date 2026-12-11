import { Code2, Mail } from 'lucide-react';
import { useT } from '../../i18n';
import { XLogoIcon } from '../layout/Icons';

export function ContactPage() {
  const { t } = useT();

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-4xl mx-auto space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
          {t('pages.contact.title')}
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-muted)]">
          {t('pages.contact.subtitle')}
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <a
          href="mailto:wickedcroc@gmail.com"
          className="p-5 bg-[var(--surface)] jk-tactile space-y-3"
          style={{ borderRadius: 'var(--radius-md)' }}
        >
          <span
            className="w-10 h-10 inline-flex items-center justify-center"
            style={{
              backgroundColor: 'var(--accent-yellow)',
              color: '#111111',
              border: '2px solid #111111',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            <Mail className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 className="text-base font-extrabold">{t('pages.contact.emailTitle')}</h2>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
            {t('pages.contact.emailDesc')}
          </p>
          <div className="font-mono-jk text-xs font-bold underline">wickedcroc@gmail.com</div>
        </a>

        <a
          href="https://x.com/arorabuilds"
          target="_blank"
          rel="noopener noreferrer"
          className="p-5 bg-[var(--surface)] jk-tactile space-y-3"
          style={{ borderRadius: 'var(--radius-md)' }}
        >
          <span
            className="w-10 h-10 inline-flex items-center justify-center"
            style={{
              backgroundColor: 'var(--accent-sky)',
              color: '#111111',
              border: '2px solid #111111',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            <XLogoIcon className="w-5 h-5" />
          </span>
          <h2 className="text-base font-extrabold">{t('pages.contact.xTitle')}</h2>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
            {t('pages.contact.xDesc')}
          </p>
          <div className="font-mono-jk text-xs font-bold underline">@arorabuilds</div>
        </a>

        <a
          href="https://github.com/jellykitsite/jellykitsite.github.io"
          target="_blank"
          rel="noopener noreferrer"
          className="p-5 bg-[var(--surface)] jk-tactile space-y-3"
          style={{ borderRadius: 'var(--radius-md)' }}
        >
          <span
            className="w-10 h-10 inline-flex items-center justify-center"
            style={{
              backgroundColor: 'var(--accent-mint)',
              color: '#111111',
              border: '2px solid #111111',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            <Code2 className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 className="text-base font-extrabold">{t('pages.contact.githubTitle')}</h2>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
            {t('pages.contact.githubDesc')}
          </p>
          <div className="font-mono-jk text-xs font-bold underline truncate">
            jellykitsite/jellykitsite.github.io
          </div>
        </a>
      </div>
    </div>
  );
}
