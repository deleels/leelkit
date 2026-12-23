import type { CategoryId } from '../../types/tool';
import { resolveAssetUrl } from '../../utils/assets';

/** Full-colour glass icon for a category, from public/assets/glass/icons. */
export function CategoryIcon({
  category,
  className = 'w-4 h-4'
}: {
  category: CategoryId;
  className?: string;
}) {
  return (
    <img
      src={resolveAssetUrl(`assets/glass/icons/${category}.webp`)}
      alt=""
      aria-hidden="true"
      draggable={false}
      loading="lazy"
      decoding="async"
      className={`jk-glass-icon ${className}`}
    />
  );
}

export function glassAsset(path: string): string {
  return resolveAssetUrl(`assets/glass/${path}`);
}
