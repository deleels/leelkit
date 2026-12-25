import { useEffect, useState, type ReactNode } from 'react';
import type { CategoryId } from '../../types/tool';
import { Painting, type PaintingProps } from '../../paint/Painting';
import { useSeason } from '../../paint/season';
import { dismiss } from '../../valley/loader';
import { Valley } from '../../valley/Valley';

export function Scene({ name, title, lede, hero = false, still = false, repaint, explore, children }: {
  name: CategoryId | 'home';
  title: string;
  lede?: string;
  hero?: boolean;
  still?: boolean;
  repaint?: PaintingProps['repaint'];
  explore?: boolean;
  children?: ReactNode;
}) {
  const season = useSeason();
  const scene = name === 'home' ? season : name;
  const [valley, setValley] = useState(scene === 'dawn');
  if (scene === 'dawn' && !valley) setValley(true);
  useEffect(() => {
    if (scene !== 'dawn') void dismiss();
  }, [scene]);
  return (
    <header className="jk-scene" data-hero={hero || undefined} data-scene={scene}>
      {valley && <Valley hidden={scene !== 'dawn'} remakes={repaint?.count} explore={explore} />}
      {scene !== 'dawn' && (
        <Painting name={scene} focusY={hero ? 0.3 : 0.35} living={!still} planes={hero} duration={hero ? 4200 : 1500} repaint={repaint} />
      )}
      <div className="jk-wrap" inert={explore}>
        <h1 className="jk-title">{title}</h1>
        {lede && <p className="jk-lede">{lede}</p>}
        {children}
      </div>
    </header>
  );
}
