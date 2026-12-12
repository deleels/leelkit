import { useRef, useState } from 'react';
import { ArrowRight, ClipboardPaste, Search, Star } from 'lucide-react';
import { useT } from '../../i18n';
import { toggleFavorite, useFavorites } from '../../state/favorites-recents';
import { CATEGORY_METAS, getAllTools, getFeaturedTools, getToolsByCategory, prefetchTool } from '../../tools/registry';
import { CategoryCrystal, CategoryIcon, glassAsset } from '../layout/Icons';
import { FlowDiagram } from '../layout/FlowDiagram';

export interface HomePageProps {
  onNavigate: (canonicalPath: string) => void;
  onFilePicked: (file: File, source: 'drop' | 'pick' | 'paste') => void;
  onTriggerPaste: () => void;
  onOpenSearch?: () => void;
}

export function HomePage({ onNavigate, onFilePicked, onTriggerPaste, onOpenSearch }: HomePageProps) {
  const { t, toolMeta } = useT();
  const favorites = useFavorites();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const featuredTools = getFeaturedTools(8);

  return (
    <div>
      {/* Hero: one screen, a meadow photograph with the headline over open sky. */}
      <section className="relative overflow-hidden min-h-[calc(100svh-60px)] flex flex-col">
        <picture className="absolute inset-0" aria-hidden="true">
          <source media="(max-width: 640px)" srcSet={glassAsset('meadow-tall-900.webp')} />
          <source media="(max-width: 1100px)" srcSet={glassAsset('hero-spheres-960.webp')} />
          <img
            src={glassAsset('hero-spheres-1920.webp')}
            alt=""
            fetchPriority="high"
            className="w-full h-full object-cover object-[70%_center]"
          />
        </picture>
        <div
          className="absolute inset-0 bg-[linear-gradient(100deg,rgb(238_247_252/0.78)_0%,rgb(238_247_252/0.35)_45%,rgb(238_247_252/0)_70%)] max-sm:bg-[linear-gradient(to_bottom,rgb(238_247_252/0.55),rgb(238_247_252/0.8)_45%,rgb(238_247_252/0.15)_75%,rgb(238_247_252/0))]"
          aria-hidden="true"
        />

        <div className="relative flex-1 flex flex-col justify-center px-[var(--edge)] py-12 sm:py-16">
          <h1 data-enter className="max-w-[13ch] text-[clamp(2.4rem,6.4vw,5.6rem)] font-extrabold leading-[0.98] tracking-[-0.035em] text-balance">
            {t('home.headlinePart1')} {t('home.headlinePart2')}{' '}
            <span className="text-[var(--ink-accent)]">{t('home.headlineHighlight')}</span>
          </h1>
          <p data-enter="2" className="mt-5 sm:mt-6 max-w-md text-base sm:text-lg leading-relaxed text-[var(--ink-muted)]">
            {t('home.subcopyPrefix')} {t('home.subcopyBold')} {t('home.subcopySuffix')}
          </p>
          <div data-enter="3" className="mt-7 sm:mt-9 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth' })}
              className="jk-btn-ink"
            >
              <span>{t('home.browseBtn')}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            {onOpenSearch && (
              <button type="button" onClick={onOpenSearch} className="jk-btn-glass min-w-[min(100%,15rem)] justify-between">
                <span className="flex items-center gap-2">
                  <Search className="w-4 h-4" aria-hidden="true" />
                  {t('home.searchBtn')}
                </span>
                <span className="flex gap-1">
                  <kbd className="jk-keycap">⌘</kbd>
                  <kbd className="jk-keycap">K</kbd>
                </span>
              </button>
            )}
          </div>
        </div>

        <dl
          data-enter="4"
          className="relative grid grid-cols-3 gap-4 px-[var(--edge)] pb-28 lg:pb-8 max-w-xl text-white [text-shadow:0_1px_3px_rgb(0_40_20/0.55)]"
        >
          {(
            [
              ['statToolsLabel', 'statToolsValue'],
              ['statCategoriesLabel', 'statCategoriesValue'],
              ['statUploadsLabel', 'statUploadsValue']
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm font-semibold">{t(`home.${label}`)}</dt>
              <dd className="m-0 text-2xl sm:text-3xl font-extrabold tracking-[-0.03em]">{value === 'statToolsValue' ? getAllTools().length : t(`home.${value}`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Categories: a crystal sculpture for each. */}
      <section id="categories" aria-labelledby="categories-heading" className="px-[var(--edge)] py-14 sm:py-20 scroll-mt-16">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-8">
          <h2 id="categories-heading" className="text-[clamp(1.7rem,3.4vw,2.6rem)] font-extrabold tracking-[-0.035em] leading-tight">
            {t('home.categoriesHeading')}
          </h2>
          <p className="text-sm text-[var(--ink-muted)] max-w-xs">{t('home.categoriesSub')}</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {CATEGORY_METAS.map((cat) => {
            const count = getToolsByCategory(cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigate(`/${cat.id}/`)}
                className="jk-surface jk-card-link group relative overflow-hidden text-start cursor-pointer p-4 sm:p-5 flex flex-col min-h-[11rem] sm:min-h-[13.5rem]"
              >
                <span
                  className="absolute inset-x-0 bottom-0 h-2/3 opacity-60"
                  style={{ background: `radial-gradient(70% 80% at 70% 100%, ${cat.accentVar}, transparent 70%)` }}
                  aria-hidden="true"
                />
                <CategoryCrystal
                  category={cat.id}
                  className="jk-zoom absolute -right-3 -bottom-3 w-28 h-28 sm:w-36 sm:h-36 drop-shadow-[0_14px_18px_rgb(30_80_110/0.16)]"
                />
                <span className="relative text-lg sm:text-xl font-bold tracking-[-0.02em]">
                  {t(`categories.${cat.id}.name`)}
                </span>
                <span className="relative mt-0.5 text-xs sm:text-sm text-[var(--ink-muted)]">
                  {t('nav.allCount', { count })}
                </span>
                <span className="relative mt-3 max-w-[62%] text-xs leading-relaxed text-[var(--ink-muted)] max-sm:hidden line-clamp-3">
                  {t(`categories.${cat.id}.description`)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Drop a file: a clear pool beside a photograph of glass on the grass. */}
      <section aria-labelledby="drop-heading" className="px-[var(--edge)] pb-14 sm:pb-20">
        <div className="grid lg:grid-cols-[1.1fr_1fr] gap-4 sm:gap-5 items-stretch">
          <div
            data-drag-over={dragOver ? 'true' : 'false'}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) onFilePicked(dropped, 'drop');
            }}
            className="jk-dropzone-striped p-6 sm:p-10 flex flex-col justify-center gap-5 min-h-[20rem]"
          >
            <input
              ref={fileInputRef}
              type="file"
              aria-label={t('home.chooseFile')}
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) onFilePicked(picked, 'pick');
                e.target.value = '';
              }}
            />
            <img src={glassAsset('bubble-daisy.webp')} alt="" aria-hidden="true" className="w-24 h-24 sm:w-28 sm:h-28 object-contain" />
            <div>
              <h2 id="drop-heading" className="text-[clamp(1.6rem,3vw,2.3rem)] font-extrabold tracking-[-0.035em] leading-tight">
                {t('home.dropTitle')}
              </h2>
              <p className="mt-2 text-[var(--ink-muted)]">{t('home.dropSubtitle')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => fileInputRef.current?.click()} className="jk-btn-ink">
                {t('home.chooseFile')}
              </button>
              <button type="button" onClick={onTriggerPaste} className="jk-btn-glass">
                <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
                <span>{t('home.pasteBtn')}</span>
                <kbd className="jk-keycap">⌘</kbd>
                <kbd className="jk-keycap">V</kbd>
              </button>
            </div>
            <p className="flex items-center gap-2 text-sm font-medium text-[var(--ok-text)]">
              <span className="w-2 h-2 rounded-full bg-[#2f9e44]" aria-hidden="true" />
              {t('home.nothingLeaves')}
            </p>
          </div>
          <div className="relative lg:overflow-hidden lg:rounded-[var(--radius-lg)] lg:min-h-[16rem] flex items-end">
            <img
              src={glassAsset('objects-overhead-960.webp')}
              srcSet={`${glassAsset('objects-overhead-960.webp')} 960w, ${glassAsset('objects-overhead-1920.webp')} 1920w`}
              sizes="(min-width: 1024px) 45vw, 100vw"
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover max-lg:hidden"
            />
            <div className="relative w-full max-w-[28rem] max-lg:mx-auto lg:m-5 lg:max-w-[26rem] jk-surface-lg p-4 sm:p-5" style={{ background: '#ffffff', backdropFilter: 'none' }}>
              <FlowDiagram
                input={t('home.flowInput')}
                processor={t('home.flowProcessor')}
                lanes={[t('home.flowConvert'), t('home.flowCompress'), t('home.flowRead')]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Popular tools */}
      {featuredTools.length > 0 && (
        <section aria-labelledby="featured-tools-heading" className="px-[var(--edge)] pb-16 sm:pb-24">
          <h2 id="featured-tools-heading" className="mb-6 text-[clamp(1.6rem,3vw,2.3rem)] font-extrabold tracking-[-0.035em]">
            {t('home.popularHeading')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {featuredTools.map((tool) => {
              const meta = toolMeta(tool.slug);
              const starred = favorites.includes(tool.slug);
              return (
                <div key={tool.slug} className="jk-surface jk-card-link relative p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <CategoryIcon category={tool.category} className="w-10 h-10" />
                    <button
                      type="button"
                      onClick={() => toggleFavorite(tool.slug)}
                      aria-label={starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd')}
                      aria-pressed={starred}
                      className="relative z-10 p-2 rounded-full hover:bg-white/70 transition-colors cursor-pointer"
                    >
                      <Star
                        className="w-4 h-4"
                        fill={starred ? 'var(--accent-star)' : 'none'}
                        stroke={starred ? '#9a6b00' : 'currentColor'}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <button
                    type="button"
                    onMouseEnter={() => prefetchTool(tool.slug)}
                    onFocus={() => prefetchTool(tool.slug)}
                    onClick={() => onNavigate(`/tools/${tool.slug}/`)}
                    className="text-start font-semibold cursor-pointer after:absolute after:inset-0 after:content-['']"
                  >
                    {meta.name}
                  </button>
                  <p className="text-sm text-[var(--ink-muted)] line-clamp-2">{meta.shortDesc}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
