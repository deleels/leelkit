import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m6-1-ui');

const CSV_ACCEPT = {
  extensions: ['.csv', '.tsv', '.txt'],
  kinds: ['csv', 'tsv', 'text'] as ToolDefinition['accepts'] extends { kinds?: infer K } ? K : never,
  mimes: ['text/csv', 'text/tab-separated-values', 'text/plain']
};

const JSON_ACCEPT = {
  extensions: ['.json'],
  kinds: ['json'] as ToolDefinition['accepts'] extends { kinds?: infer K } ? K : never,
  mimes: ['application/json']
};

const STATS_ACCEPT = {
  extensions: ['.txt', '.csv'],
  kinds: ['text', 'csv'] as ToolDefinition['accepts'] extends { kinds?: infer K } ? K : never,
  mimes: ['text/plain', 'text/csv']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'csv-analyzer',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'analyzer', 'profile', 'columns', 'types', 'nulls', 'unique', 'stats'],
    load: loadUi
  },
  {
    slug: 'csv-chart',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'chart', 'bar', 'line', 'pie', 'scatter', 'graph', 'svg', 'png', 'plot'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'csv-cleaner',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'clean', 'trim', 'whitespace', 'empty rows', 'bom', 'normalize'],
    load: loadUi
  },
  {
    slug: 'csv-delimiter-converter',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'delimiter', 'separator', 'semicolon', 'pipe', 'tab', 'converter'],
    load: loadUi
  },
  {
    slug: 'csv-duplicates',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'duplicates', 'deduplicate', 'unique', 'rows', 'remove'],
    load: loadUi
  },
  {
    slug: 'csv-formatter',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'formatter', 'align', 'pretty', 'rfc4180', 'quotes', 'table'],
    load: loadUi
  },
  {
    slug: 'csv-merge-columns',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'merge', 'columns', 'combine', 'concatenate', 'join'],
    load: loadUi
  },
  {
    slug: 'csv-missing',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'missing', 'null', 'impute', 'fill', 'mean', 'median', 'drop'],
    load: loadUi
  },
  {
    slug: 'csv-sort-filter',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'sort', 'filter', 'query', 'order', 'search', 'rows'],
    load: loadUi
  },
  {
    slug: 'csv-split-column',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'split', 'column', 'delimiter', 'regex', 'extract'],
    load: loadUi
  },
  {
    slug: 'csv-studio',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'studio', 'workbench', 'table', 'editor', 'json', 'schema', 'chart'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'csv-to-json',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'json', 'convert', 'ndjson', 'array', 'objects'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'csv-to-tsv',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'tsv', 'tab', 'separated', 'convert'],
    load: loadUi
  },
  {
    slug: 'csv-validator',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['csv', 'validator', 'lint', 'rfc4180', 'jagged', 'headers', 'check'],
    load: loadUi
  },
  {
    slug: 'json-diff',
    category: 'data',
    milestone: 'M6.1',
    accepts: JSON_ACCEPT,
    keywords: ['json', 'diff', 'compare', 'structural', 'patch', 'changes'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'json-formatter',
    category: 'data',
    milestone: 'M6.1',
    accepts: JSON_ACCEPT,
    keywords: ['json', 'formatter', 'beautifier', 'pretty', 'indent', 'minify', 'sort'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'json-schema',
    category: 'data',
    milestone: 'M6.1',
    accepts: JSON_ACCEPT,
    keywords: ['json', 'schema', 'validator', 'draft-07', '2020-12', 'infer', 'generate'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'json-studio',
    category: 'data',
    milestone: 'M6.1',
    accepts: JSON_ACCEPT,
    keywords: ['json', 'studio', 'workbench', 'tree', 'table', 'yaml', 'csv', 'schema'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'json-to-csv',
    category: 'data',
    milestone: 'M6.1',
    accepts: JSON_ACCEPT,
    keywords: ['json', 'csv', 'convert', 'flatten', 'spreadsheet', 'export'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'json-validator',
    category: 'data',
    milestone: 'M6.1',
    accepts: JSON_ACCEPT,
    keywords: ['json', 'validator', 'lint', 'syntax', 'line', 'column', 'check'],
    load: loadUi
  },
  {
    slug: 'json-viewer',
    category: 'data',
    milestone: 'M6.1',
    accepts: JSON_ACCEPT,
    keywords: ['json', 'viewer', 'tree', 'inspector', 'explore', 'table', 'yaml'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'percentile-calculator',
    category: 'data',
    milestone: 'M6.1',
    accepts: STATS_ACCEPT,
    keywords: ['percentile', 'quartile', 'iqr', 'rank', 'interpolation', 'statistics'],
    load: loadUi
  },
  {
    slug: 'standard-deviation',
    category: 'data',
    milestone: 'M6.1',
    accepts: STATS_ACCEPT,
    keywords: ['standard deviation', 'variance', 'z-score', 'sample', 'population', 'sigma'],
    load: loadUi
  },
  {
    slug: 'statistics-calculator',
    category: 'data',
    milestone: 'M6.1',
    accepts: STATS_ACCEPT,
    keywords: ['statistics', 'descriptive', 'mean', 'median', 'mode', 'histogram', 'iqr', 'outliers'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'tsv-to-csv',
    category: 'data',
    milestone: 'M6.1',
    accepts: CSV_ACCEPT,
    keywords: ['tsv', 'csv', 'tab', 'comma', 'convert'],
    load: loadUi
  }
];

export default TOOLS;
