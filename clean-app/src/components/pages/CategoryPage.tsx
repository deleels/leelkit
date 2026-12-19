import type { CategoryId } from '../../types/tool';
import { useT } from '../../i18n';
import { getToolsByCategory } from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';
import { ToolCard } from '../layout/ToolCard';

export interface CategoryPageProps {
  category: CategoryId;
  onNavigate: (canonicalPath: string) => void;
}

export function CategoryPage({ category, onNavigate }: CategoryPageProps) {
  const { t } = useT();

  return (
    <div className="px-[var(--edge)] pt-8 sm:pt-12 pb-28 lg:pb-12 space-y-7">
      <header className="flex items-center gap-4">
        <CategoryIcon category={category} className="w-14 h-14 sm:w-16 sm:h-16 shrink-0" />
        <div className="min-w-0">
          <h1
            data-enter
            className="text-[clamp(1.8rem,4.4vw,3rem)] font-extrabold tracking-[-0.035em] leading-[1.05]"
          >
            {t(`categories.${category}.name`)}
          </h1>
          <p data-enter="2" className="mt-1.5 text-[0.95rem] leading-relaxed text-[var(--ink-muted)]">
            {t(`categories.${category}.description`)}
          </p>
        </div>
      </header>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
        {getToolsByCategory(category).map((tool) => (
          <ToolCard key={tool.slug} tool={tool} onNavigate={onNavigate} />
        ))}
      </div>
    </div>
  );
}
