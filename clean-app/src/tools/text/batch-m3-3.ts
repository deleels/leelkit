import type { ToolDefinition } from '../../types/tool';

const loadBatchUI = () => import('./batch-m3-3-ui');
const loadLatexUI = () => import('./LatexEditorTool');

const TEXT_ACCEPTS = {
  extensions: ['.txt', '.md', '.log', '.csv'],
  kinds: ['text', 'markdown'] as ToolDefinition['accepts'] extends { kinds?: infer K } ? K : never
};

const M3_3_TOOLS: ToolDefinition[] = [
  {
    slug: 'find-replace',
    category: 'text',
    milestone: 'M3.3',
    featured: true,
    keywords: ['find', 'replace', 'regex', 'substitute', 'search'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'line-numbers',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['line', 'numbers', 'prefix', 'enumerate'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'lorem-ipsum',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['lorem', 'ipsum', 'placeholder', 'dummy', 'text'],
    load: loadBatchUI
  },
  {
    slug: 'remove-duplicate-lines',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['dedupe', 'duplicate', 'unique', 'lines'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'remove-empty-lines',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['empty', 'blank', 'lines', 'strip'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'remove-extra-spaces',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['spaces', 'whitespace', 'collapse', 'normalize'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'reverse-lines',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['reverse', 'flip', 'order', 'lines'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'shuffle-lines',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['shuffle', 'randomize', 'lines', 'permute'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'smart-quotes',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['smart', 'quotes', 'curly', 'straight', 'typography'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'sort-lines',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['sort', 'alphabetical', 'natural', 'numeric', 'lines'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'strip-html-tags',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['strip', 'html', 'tags', 'plain', 'extract'],
    accepts: { extensions: ['.html', '.htm', '.txt'], kinds: ['html', 'text'] },
    load: loadBatchUI
  },
  {
    slug: 'text-cleaner',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['clean', 'normalize', 'zero-width', 'whitespace', 'sanitize'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'text-diff',
    category: 'text',
    milestone: 'M3.3',
    featured: true,
    keywords: ['diff', 'compare', 'patch', 'lines', 'words'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'trim-whitespace',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['trim', 'leading', 'trailing', 'whitespace'],
    accepts: TEXT_ACCEPTS,
    load: loadBatchUI
  },
  {
    slug: 'html-to-markdown',
    category: 'text',
    secondaryCategories: ['developer'],
    milestone: 'M3.3',
    keywords: ['html', 'markdown', 'turndown', 'convert'],
    accepts: { extensions: ['.html', '.htm'], kinds: ['html'] },
    load: loadBatchUI
  },
  {
    slug: 'latex-editor',
    category: 'text',
    secondaryCategories: ['developer'],
    milestone: 'M3.3',
    featured: true,
    keywords: ['latex', 'tex', 'pdflatex', 'xelatex', 'bibtex', 'pdf', 'katex'],
    accepts: { extensions: ['.tex', '.bib', '.latex'], kinds: ['latex'] },
    load: loadLatexUI
  },
  {
    slug: 'markdown-diff',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['markdown', 'diff', 'compare', 'preview'],
    accepts: { extensions: ['.md', '.markdown'], kinds: ['markdown'] },
    load: loadBatchUI
  },
  {
    slug: 'markdown-editor',
    category: 'text',
    secondaryCategories: ['developer'],
    milestone: 'M3.3',
    featured: true,
    keywords: ['markdown', 'editor', 'preview', 'katex', 'gfm'],
    accepts: { extensions: ['.md', '.markdown'], kinds: ['markdown'] },
    load: loadBatchUI
  },
  {
    slug: 'markdown-formatter',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['markdown', 'format', 'lint', 'prettify'],
    accepts: { extensions: ['.md', '.markdown'], kinds: ['markdown'] },
    load: loadBatchUI
  },
  {
    slug: 'markdown-link-extractor',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['markdown', 'links', 'urls', 'extract'],
    accepts: { extensions: ['.md', '.markdown'], kinds: ['markdown'] },
    load: loadBatchUI
  },
  {
    slug: 'markdown-preview',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['markdown', 'preview', 'render', 'katex', 'html'],
    accepts: { extensions: ['.md', '.markdown'], kinds: ['markdown'] },
    load: loadBatchUI
  },
  {
    slug: 'markdown-to-html',
    category: 'text',
    secondaryCategories: ['developer'],
    milestone: 'M3.3',
    keywords: ['markdown', 'html', 'convert', 'sanitized'],
    accepts: { extensions: ['.md', '.markdown'], kinds: ['markdown'] },
    load: loadBatchUI
  },
  {
    slug: 'markdown-toc',
    category: 'text',
    milestone: 'M3.3',
    keywords: ['markdown', 'toc', 'table of contents', 'headings', 'anchors'],
    accepts: { extensions: ['.md', '.markdown'], kinds: ['markdown'] },
    load: loadBatchUI
  }
];

export default M3_3_TOOLS;
