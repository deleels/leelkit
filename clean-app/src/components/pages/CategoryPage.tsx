import type { CategoryId } from '../../types/tool';
import { categoryOf } from '../../tools/groups';
import { getToolsByCategory } from '../../tools/registry';
import { Scene } from '../layout/Scene';
import { ToolCard } from '../layout/ToolCard';

export interface CategoryPageProps {
  category: CategoryId;
  onNavigate: (canonicalPath: string) => void;
}

export function CategoryPage({ category, onNavigate }: CategoryPageProps) {
  const { name, description } = categoryOf(category);

  return (
    <>
      <Scene name={category} title={name} lede={description} />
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
