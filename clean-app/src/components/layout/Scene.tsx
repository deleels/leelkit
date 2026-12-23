import type { ReactNode } from 'react';
import type { CategoryId } from '../../types/tool';
import dawn from '../../assets/art/dawn.webp';
import pdf from '../../assets/art/pdf.webp';
import images from '../../assets/art/images.webp';

const SCENES: Partial<Record<CategoryId | 'dawn', string>> = { dawn, pdf, images };

export const sceneImage = (name: CategoryId | 'dawn') => SCENES[name] ?? dawn;

/** The painting at the top of a page, with the title on its sun. The page's sheet of paper lies over its lower part. */
export function Scene({ name, title, lede, hero = false, children }: {
  name: CategoryId | 'dawn';
  title: string;
  lede?: string;
  hero?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className="jk-scene" data-hero={hero || undefined} data-scene={name}>
      <img src={sceneImage(name)} alt="" aria-hidden="true" fetchPriority="high" />
      <div className="jk-wrap">
        <h1 className="jk-title">{title}</h1>
        {lede && <p className="jk-lede">{lede}</p>}
        {children}
      </div>
    </header>
  );
}
