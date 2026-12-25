import { useRef, useState, type MouseEvent } from 'react';
import { FileUp, Leaf, Maximize2, MoonStar, Snowflake, Sunrise } from 'lucide-react';
import { CATEGORY_METAS } from '../../tools/groups';
import { getToolsByCategory, modeName } from '../../tools/registry';
import { Painting } from '../../paint/Painting';
import { SEASONS, type Season } from '../../paint/scenes';
import { setSeason, useSeason } from '../../paint/season';
import { Scene } from '../layout/Scene';
import { ToolCard } from '../layout/ToolCard';
import { PlayBar } from '../../valley/PlayBar';

export interface HomePageProps {
  onNavigate: (canonicalPath: string) => void;
  onFilePicked: (file: File, source: 'drop' | 'pick' | 'paste') => void;
}

const SEASON_LOOKS = {
  dawn: { name: 'Dawn', Icon: Sunrise },
  night: { name: 'Night', Icon: MoonStar },
  autumn: { name: 'Autumn', Icon: Leaf },
  winter: { name: 'Winter', Icon: Snowflake }
};
const QUICK = ['pdf-compress', 'pdf-merge', 'pdf-sign', 'image-compress'];

export function HomePage({ onNavigate, onFilePicked }: HomePageProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const season = useSeason();
  const [playing, setPlaying] = useState(false);
  const [repaint, setRepaint] = useState<{ count: number; from?: [number, number] }>({ count: 0 });

  const paint = (next: Season, event: MouseEvent<HTMLButtonElement>) => {
    const dab = event.currentTarget.getBoundingClientRect();
    const picture = event.currentTarget.closest('.jk-scene')!.querySelector('.jk-painting')!.getBoundingClientRect();
    const from: [number, number] = [
      (dab.left + dab.width / 2 - picture.left) / picture.width,
      (dab.top + dab.height / 2 - picture.top) / picture.height
    ];
    setRepaint((r) => ({ count: r.count + 1, from: next === season ? undefined : from }));
    setSeason(next);
  };

  return (
    <>
      <Scene name="home" hero repaint={repaint} explore={playing} title="Your files stay put." lede="PDF and image tools in your browser. Nothing is uploaded.">
        <input
          ref={inputRef}
          type="file"
          aria-label="Choose file"
          tabIndex={-1}
          className="sr-only"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) onFilePicked(picked, 'pick');
            e.target.value = '';
          }}
        />
        <div className="jk-drop-sheet">
          {season === 'dawn' && (
            <button type="button" className="jk-play" aria-label="Play with the valley" title="Play with the valley" onClick={() => setPlaying(true)}>
              <Maximize2 className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
          <div className="jk-drop-main">
            <p className="jk-drop-title">Drop a file anywhere</p>
            <button type="button" onClick={() => inputRef.current?.click()} className="jk-btn-ink">
              <FileUp className="w-5 h-5" aria-hidden="true" />
              Choose file
            </button>
          </div>
          <div className="jk-quick">
            {QUICK.map((slug) => (
              <button key={slug} type="button" onClick={() => onNavigate(`/tools/${slug}/`)}>
                {modeName(slug)}
              </button>
            ))}
          </div>
        </div>
        <div className="jk-palette" role="group" aria-label="Repaint the scene">
          {SEASONS.map((s) => {
            const { name, Icon } = SEASON_LOOKS[s];
            return (
              <button key={s} type="button" data-season={s} aria-pressed={s === season} aria-label={name} title={name} onClick={(e) => paint(s, e)}>
                <Icon aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </Scene>
      <PlayBar open={playing} onClose={() => setPlaying(false)} />

      <div className="jk-wrap jk-gallery" inert={playing}>
        {CATEGORY_METAS.map((meta) => (
          <section key={meta.id} aria-labelledby={`tools-${meta.id}`} data-category={meta.id}>
            <Painting name={meta.id} focusY={0.5} living duration={2400} />
            <h2 id={`tools-${meta.id}`} className="jk-display">{meta.name}</h2>
            <div className="jk-tool-list">
              {getToolsByCategory(meta.id).map((tool) => (
                <ToolCard key={tool.slug} tool={tool} onNavigate={onNavigate} brief />
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
