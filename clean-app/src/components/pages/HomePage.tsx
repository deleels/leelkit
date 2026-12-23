import { useRef } from 'react';
import { FileUp } from 'lucide-react';
import { useT } from '../../i18n';
import { CATEGORY_METAS, getToolsByCategory } from '../../tools/registry';
import { Scene, sceneImage } from '../layout/Scene';
import { ToolCard } from '../layout/ToolCard';

export interface HomePageProps {
  onNavigate: (canonicalPath: string) => void;
  onFilePicked: (file: File, source: 'drop' | 'pick' | 'paste') => void;
}

const QUICK = ['pdf-compress', 'pdf-merge', 'pdf-sign', 'image-compress'];

export function HomePage({ onNavigate, onFilePicked }: HomePageProps) {
  const { t, modeMeta } = useT();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      {/* App takes a file dropped or pasted anywhere, so the hero only needs the file button. */}
      <Scene name="dawn" hero title={t('home.headline')} lede={t('home.subcopy')}>
        <input
          ref={inputRef}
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
        <div className="jk-drop-sheet">
          <p className="jk-drop-title">{t('home.dropTitle')}</p>
          <button type="button" onClick={() => inputRef.current?.click()} className="jk-btn-ink">
            <FileUp className="w-5 h-5" aria-hidden="true" />
            {t('home.chooseFile')}
          </button>
          <div className="jk-quick">
            {QUICK.map((slug) => (
              <button key={slug} type="button" onClick={() => onNavigate(`/tools/${slug}/`)}>
                {modeMeta(slug).name}
              </button>
            ))}
          </div>
        </div>
      </Scene>

      <div className="jk-wrap jk-gallery">
        {CATEGORY_METAS.map((meta) => (
          <section key={meta.id} aria-labelledby={`tools-${meta.id}`} data-category={meta.id}>
            <img src={sceneImage(meta.id)} alt="" loading="lazy" />
            <h2 id={`tools-${meta.id}`} className="jk-display">{t(`categories.${meta.id}.name`)}</h2>
            <div className="jk-tool-list">
              {getToolsByCategory(meta.id).map((tool) => (
                <ToolCard key={tool.slug} tool={tool} onNavigate={onNavigate} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
