import { Mail, Sparkles, Users } from 'lucide-react';
import { useT } from '../../i18n';
import { resolveAssetUrl } from '../../utils/assets';
import { XLogoIcon } from '../layout/Icons';

export function CareerSponsorsPage() {
  const { t } = useT();

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-4xl mx-auto space-y-6">
      <header className="space-y-2">
        <span className="jk-pill jk-pill-yellow">
          <Users className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('pages.career.reachBadge')}</span>
        </span>
        <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
          {t('pages.career.title')}
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-muted)]">{t('pages.career.subtitle')}</p>
      </header>

      <section
        className="p-6 jk-surface-lg space-y-4"
        style={{
          backgroundColor: 'var(--accent-yellow)',
          color: '#111111',
          border: '2px solid #111111'
        }}
      >
        <div className="flex items-start gap-4">
          <img
            src={resolveAssetUrl('icon.svg')}
            alt="ToolBox"
            width={48}
            height={48}
            className="w-12 h-12 shrink-0"
            style={{
              backgroundColor: '#111111',
              border: '2px solid #111111',
              borderRadius: 'var(--radius-sm)'
            }}
          />
          <div className="space-y-1">
            <h2 className="text-xl font-black uppercase tracking-tight">
              {t('pages.career.sponsorCardTitle')}
            </h2>
            <p className="text-sm font-semibold leading-relaxed">
              {t('pages.career.sponsorCardBody')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <a
            href="mailto:wickedcroc@gmail.com?subject=Sponsoring%20Jellykit%20Site"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold bg-[#111111] text-white jk-tactile-sm"
            style={{ border: '2px solid #111111', borderRadius: 'var(--radius-sm)' }}
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span>{t('pages.career.sponsorCta')}</span>
          </a>

          <a
            href="https://x.com/arorabuilds"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold bg-white text-[#111111] jk-tactile-sm"
            style={{ border: '2px solid #111111', borderRadius: 'var(--radius-sm)' }}
          >
            <XLogoIcon className="w-4 h-4" />
            <span>@arorabuilds</span>
          </a>
        </div>
      </section>

      <section className="p-6 bg-[var(--surface)] jk-surface space-y-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <h2 className="text-lg font-extrabold">{t('pages.career.collabTitle')}</h2>
        </div>
        <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
          {t('pages.career.collabBody')}
        </p>
        <p className="font-mono-jk text-xs font-bold pt-1">
          wickedcroc@gmail.com · https://x.com/arorabuilds
        </p>
      </section>
    </div>
  );
}
