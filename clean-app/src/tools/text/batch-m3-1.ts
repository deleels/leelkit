import type { ToolDefinition } from '../../types/tool';

const loadBatchM31 = () =>
  import('./batch-m3-1-ui').then((m) => ({ default: m.BatchM31Tool }));

const TEXT_FILE_ACCEPTS = {
  mimes: ['text/plain', 'text/markdown'],
  extensions: ['.txt', '.md', '.log', '.csv'],
  kinds: ['text', 'markdown'] as ('text' | 'markdown')[]
};

const M31_TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'camel-case',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['camel', 'camelCase', 'case', 'identifier', 'variable', 'naming'],
    load: loadBatchM31
  },
  {
    slug: 'case-converter',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['case', 'converter', 'upper', 'lower', 'title', 'sentence', 'camel', 'snake'],
    featured: true,
    load: loadBatchM31
  },
  {
    slug: 'constant-case',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['constant', 'CONSTANT_CASE', 'screaming', 'snake', 'env', 'macro'],
    load: loadBatchM31
  },
  {
    slug: 'dot-case',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['dot', 'dot.case', 'property', 'key', 'namespace'],
    load: loadBatchM31
  },
  {
    slug: 'kebab-case',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['kebab', 'kebab-case', 'hyphen', 'dash', 'css', 'url'],
    load: loadBatchM31
  },
  {
    slug: 'lowercase',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['lowercase', 'lower', 'small', 'letters', 'downcase'],
    load: loadBatchM31
  },
  {
    slug: 'pascal-case',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['pascal', 'PascalCase', 'UpperCamelCase', 'class', 'component'],
    load: loadBatchM31
  },
  {
    slug: 'path-case',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['path', 'path/case', 'slash', 'route', 'folder'],
    load: loadBatchM31
  },
  {
    slug: 'sentence-case',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['sentence', 'capitalize', 'prose', 'grammar', 'paragraph'],
    load: loadBatchM31
  },
  {
    slug: 'slug-generator',
    category: 'text',
    secondaryCategories: ['developer'],
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['slug', 'url', 'permalink', 'seo', 'kebab', 'diacritics'],
    featured: true,
    load: loadBatchM31
  },
  {
    slug: 'snake-case',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['snake', 'snake_case', 'underscore', 'python', 'sql'],
    load: loadBatchM31
  },
  {
    slug: 'title-case',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['title', 'headline', 'capitalize', 'editorial', 'heading'],
    load: loadBatchM31
  },
  {
    slug: 'uppercase',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['uppercase', 'upper', 'caps', 'all caps', 'capitalize'],
    load: loadBatchM31
  },
  {
    slug: 'bold-text-generator',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['bold', 'unicode', 'serif', 'sans', 'social', 'bio'],
    featured: true,
    load: loadBatchM31
  },
  {
    slug: 'bubble-text',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['bubble', 'circled', 'enclosed', 'unicode', 'rounded'],
    load: loadBatchM31
  },
  {
    slug: 'cursive-text-generator',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['cursive', 'script', 'calligraphy', 'handwriting', 'unicode'],
    load: loadBatchM31
  },
  {
    slug: 'fancy-text-generator',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['fancy', 'unicode', 'font', 'styles', 'bio', 'fraktur', 'monospace'],
    featured: true,
    load: loadBatchM31
  },
  {
    slug: 'fancy-to-plain-text',
    category: 'text',
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['plain', 'normalize', 'clean', 'strip', 'unicode', 'unfancy', 'nfkc'],
    load: loadBatchM31
  },
  {
    slug: 'italic-text-generator',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['italic', 'slant', 'unicode', 'emphasis', 'serif', 'sans'],
    load: loadBatchM31
  },
  {
    slug: 'small-caps-text',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['small caps', 'smallcaps', 'typography', 'unicode', 'capitals'],
    load: loadBatchM31
  },
  {
    slug: 'strikethrough-text',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['strikethrough', 'strike', 'cross out', 'combining', 'unicode'],
    load: loadBatchM31
  },
  {
    slug: 'upside-down-text',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.1',
    accepts: TEXT_FILE_ACCEPTS,
    keywords: ['upside down', 'flip', 'inverted', 'mirror', 'unicode'],
    load: loadBatchM31
  }
];

export default M31_TOOLS;
