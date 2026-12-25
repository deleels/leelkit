import type { ToolDefinition } from '../../types/tool';
import { prefetchTool } from '../../tools/registry';
import { ToolIcon } from './Icons';

export interface ToolCardProps {
  tool: ToolDefinition;
  onNavigate: (canonicalPath: string) => void;
  brief?: boolean;
}

export function ToolCard({ tool, onNavigate, brief = false }: ToolCardProps) {
  return (
    <div className="jk-card-link" data-brief={brief || undefined}>
      <span className="jk-dab" data-category={tool.category}>
        <ToolIcon slug={tool.slug} category={tool.category} className="w-6 h-6" />
      </span>
      <button
        type="button"
        onMouseEnter={() => prefetchTool(tool.slug)}
        onFocus={() => prefetchTool(tool.slug)}
        onClick={() => onNavigate(`/tools/${tool.slug}/`)}
        title={brief ? tool.shortDesc : undefined}
        className="jk-card-name"
      >
        <span>{tool.name}</span>
      </button>
      {!brief && <p>{tool.shortDesc}</p>}
    </div>
  );
}
