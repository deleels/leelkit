import type { ToolDefinition } from '../../types/tool';

const loadLatexUI = () => import('./LatexEditorTool');

const M3_3_TOOLS: ToolDefinition[] = [
  {
    slug: 'latex-editor',
    category: 'text',
    milestone: 'M3.3',
    featured: true,
    keywords: ['latex', 'tex', 'pdflatex', 'xelatex', 'bibtex', 'pdf', 'katex'],
    accepts: { extensions: ['.tex', '.bib', '.latex'], kinds: ['latex'] },
    load: loadLatexUI
  },
];

export default M3_3_TOOLS;
