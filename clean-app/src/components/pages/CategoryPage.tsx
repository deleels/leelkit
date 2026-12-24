import type { CategoryId } from '../../types/tool';
import { useT } from '../../i18n';
import { getToolsByCategory } from '../../tools/registry';
import { Scene } from '../layout/Scene';
import { ToolCard } from '../layout/ToolCard';

export interface CategoryPageProps {
  category: CategoryId;
  onNavigate: (canonicalPath: string) => void;
}

export function CategoryPage({ category, onNavigate }: CategoryPageProps) {
  const { t } = useT();

  return (
    <>
      <Scene name={category} title={t(`categories.${category}.name`)} lede={t(`categories.${category}.description`)} />
      <div className="jk-content">
        <div className="jk-tool-list">
          {getToolsByCategory(category).map((tool) => (
            <ToolCard key={tool.slug} tool={tool} onNavigate={onNavigate} />
          ))}
        </div>
      </div>
    </>
  );
}
