import type { ReactNode } from 'react';
import type { CategoryId } from '../../types/tool';
import { Painting, type PaintingProps } from '../../paint/Painting';
import { useSeason } from '../../paint/season';
import { Valley } from '../../valley/Valley';

/**
 * The painting at the top of a page, with the title on its sun. The page's sheet of paper lies
 * over its lower part. 'home' is the landscape in the season the visitor picked. Dawn is crocheted,
 * the other seasons are painted.
 */
export function Scene({ name, title, lede, hero = false, still = false, repaint, children }: {
  name: CategoryId | 'home';
  title: string;
  lede?: string;
  hero?: boolean;
  /** Paints itself once and then stops, so nothing moves while someone works on a file. */
  still?: boolean;
  repaint?: PaintingProps['repaint'];
  children?: ReactNode;
}) {
  const season = useSeason();
  const scene = name === 'home' ? season : name;
  return (
    <header className="jk-scene" data-hero={hero || undefined} data-scene={scene}>
      {scene === 'dawn' ? (
        <Valley remakes={repaint?.count} />
      ) : (
        <Painting name={scene} focusY={hero ? 0.3 : 0.35} living={!still} planes={hero} duration={hero ? 4200 : 1500} repaint={repaint} />
      )}
      <div className="jk-wrap">
        <h1 className="jk-title">{title}</h1>
        {lede && <p className="jk-lede">{lede}</p>}
        {children}
      </div>
    </header>
  );
}
