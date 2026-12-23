import { useRef } from 'react';
import { Search, Upload } from 'lucide-react';
import { useT } from '../../i18n';
import { getAllTools } from '../../tools/registry';
import { ToolCard } from '../layout/ToolCard';
import { glassAsset } from '../layout/Icons';

export interface HomePageProps {
  onNavigate: (canonicalPath: string) => void;
  onFilePicked: (file: File, source: 'drop' | 'pick' | 'paste') => void;
  onOpenSearch: () => void;
}

export function HomePage({ onNavigate, onFilePicked, onOpenSearch }: HomePageProps) {
  const { t } = useT();
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="pb-28 lg:pb-12">
      {/* App takes a file dropped or pasted anywhere, so the hero only needs the file button. */}
      <section className="relative overflow-hidden flex flex-col justify-center min-h-[min(27rem,58svh)] px-[var(--edge)] py-10">
        <picture className="absolute inset-0" aria-hidden="true">
          <source media="(max-width: 640px)" srcSet={glassAsset('meadow-tall-900.webp')} />
          <source media="(max-width: 1100px)" srcSet={glassAsset('hero-spheres-960.webp')} />
          <img
            src={glassAsset('hero-spheres-1920.webp')}
            alt=""
            fetchPriority="high"
            className="w-full h-full object-cover object-[70%_60%]"
          />
        </picture>
        <div
          className="absolute inset-0 bg-[linear-gradient(100deg,rgb(238_247_252/0.9)_0%,rgb(238_247_252/0.6)_45%,rgb(238_247_252/0)_75%)] max-sm:bg-none max-sm:bg-[rgb(238_247_252/0.72)]"
          aria-hidden="true"
        />
        <div className="relative">
          <h1
            data-enter
            className="max-w-[16ch] text-[clamp(2.1rem,4.6vw,3.8rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-balance"
          >
            {t('home.headlinePart1')} {t('home.headlinePart2')}{' '}
            <span className="text-[var(--ink-accent)]">{t('home.headlineHighlight')}</span>
          </h1>
          <p data-enter="2" className="mt-4 max-w-md text-base leading-relaxed text-[var(--ink-muted)]">
            {t('home.subcopy')}
          </p>
          <div data-enter="3" className="mt-6 flex flex-wrap gap-3">
            <input
              ref={fileInputRef}
              type="file"
              aria-label={t('home.chooseFile')}
              tabIndex={-1}
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) onFilePicked(picked, 'pick');
                e.target.value = '';
              }}
            />
            <button type="button" onClick={() => fileInputRef.current?.click()} className="jk-btn-ink">
              <Upload className="w-4 h-4" aria-hidden="true" />
              {t('home.chooseFile')}
            </button>
            <button type="button" onClick={onOpenSearch} className="jk-btn-glass">
              <Search className="w-4 h-4" aria-hidden="true" />
              {t('home.searchBtn')}
            </button>
          </div>
        </div>
      </section>

      <section aria-labelledby="categories-heading" className="px-[var(--edge)] pt-8 sm:pt-10">
        <h2
          id="categories-heading"
          className="mb-5 text-[clamp(1.4rem,2.6vw,1.9rem)] font-extrabold tracking-[-0.03em]"
        >
          {t('home.categoriesHeading')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {getAllTools().map((tool) => (
            <ToolCard key={tool.slug} tool={tool} onNavigate={onNavigate} showIcon />
          ))}
        </div>
      </section>
    </div>
  );
}
