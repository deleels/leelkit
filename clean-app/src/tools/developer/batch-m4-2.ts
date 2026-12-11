import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m4-2-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'css-formatter',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.css'], kinds: ['css'], mimes: ['text/css'] },
    keywords: ['css', 'formatter', 'beautifier', 'pretty', 'stylesheet', 'indent'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'css-minifier',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.css'], kinds: ['css'], mimes: ['text/css'] },
    keywords: ['css', 'minifier', 'compress', 'minify', 'stylesheet'],
    load: loadUi
  },
  {
    slug: 'csv-to-sql',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.csv', '.tsv'], kinds: ['csv', 'tsv'], mimes: ['text/csv', 'text/tab-separated-values'] },
    keywords: ['csv', 'tsv', 'sql', 'insert', 'create table', 'database', 'converter'],
    load: loadUi
  },
  {
    slug: 'html-formatter',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.html', '.htm'], kinds: ['html'], mimes: ['text/html'] },
    keywords: ['html', 'formatter', 'beautifier', 'indent', 'markup'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'html-minifier',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.html', '.htm'], kinds: ['html'], mimes: ['text/html'] },
    keywords: ['html', 'minifier', 'compress', 'minify', 'markup'],
    load: loadUi
  },
  {
    slug: 'json-escape',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.txt', '.json'], kinds: ['text', 'json'], mimes: ['text/plain', 'application/json'] },
    keywords: ['json', 'escape', 'string', 'quotes', 'newline'],
    load: loadUi
  },
  {
    slug: 'json-flatten',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.json'], kinds: ['json'], mimes: ['application/json'] },
    keywords: ['json', 'flatten', 'dot notation', 'nested', 'keys'],
    load: loadUi
  },
  {
    slug: 'json-minifier',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.json'], kinds: ['json'], mimes: ['application/json'] },
    keywords: ['json', 'minify', 'minifier', 'compact', 'compress'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'json-path',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.json'], kinds: ['json'], mimes: ['application/json'] },
    keywords: ['json', 'jsonpath', 'query', 'filter', 'selector', 'path'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'json-sort-keys',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.json'], kinds: ['json'], mimes: ['application/json'] },
    keywords: ['json', 'sort', 'keys', 'alphabetical', 'order'],
    load: loadUi
  },
  {
    slug: 'json-to-sql',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.json'], kinds: ['json'], mimes: ['application/json'] },
    keywords: ['json', 'sql', 'insert', 'create table', 'database', 'converter'],
    load: loadUi
  },
  {
    slug: 'json-to-typescript',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.json'], kinds: ['json'], mimes: ['application/json'] },
    keywords: ['json', 'typescript', 'interface', 'type', 'ts', 'generator'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'json-unescape',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.txt', '.json'], kinds: ['text', 'json'], mimes: ['text/plain', 'application/json'] },
    keywords: ['json', 'unescape', 'decode', 'string', 'quotes'],
    load: loadUi
  },
  {
    slug: 'json-unflatten',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.json'], kinds: ['json'], mimes: ['application/json'] },
    keywords: ['json', 'unflatten', 'expand', 'nested', 'dot notation'],
    load: loadUi
  },
  {
    slug: 'sql-formatter',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.sql'], kinds: ['sql'], mimes: ['application/sql'] },
    keywords: ['sql', 'formatter', 'beautifier', 'postgres', 'mysql', 'sqlite'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'sql-in-clause',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.txt', '.csv'], kinds: ['text', 'csv'], mimes: ['text/plain', 'text/csv'] },
    keywords: ['sql', 'in clause', 'where', 'list', 'ids', 'filter'],
    load: loadUi
  },
  {
    slug: 'sql-insert-generator',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.csv', '.tsv', '.json'], kinds: ['csv', 'tsv', 'json'], mimes: ['text/csv', 'application/json'] },
    keywords: ['sql', 'insert', 'generator', 'values', 'bulk', 'table'],
    load: loadUi
  },
  {
    slug: 'sql-minifier',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.sql'], kinds: ['sql'], mimes: ['application/sql'] },
    keywords: ['sql', 'minifier', 'minify', 'compact', 'compress'],
    load: loadUi
  },
  {
    slug: 'xml-formatter',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.xml'], kinds: ['xml'], mimes: ['application/xml', 'text/xml'] },
    keywords: ['xml', 'formatter', 'beautifier', 'pretty', 'indent'],
    load: loadUi
  },
  {
    slug: 'xml-validator',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.xml'], kinds: ['xml'], mimes: ['application/xml', 'text/xml'] },
    keywords: ['xml', 'validator', 'lint', 'check', 'syntax'],
    load: loadUi
  },
  {
    slug: 'yaml-formatter',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.yaml', '.yml'], kinds: ['yaml'], mimes: ['application/yaml', 'text/yaml'] },
    keywords: ['yaml', 'yml', 'formatter', 'beautifier', 'indent'],
    load: loadUi
  },
  {
    slug: 'yaml-json',
    category: 'developer',
    milestone: 'M4.2',
    accepts: { extensions: ['.yaml', '.yml', '.json'], kinds: ['yaml', 'json'], mimes: ['application/yaml', 'application/json'] },
    keywords: ['yaml', 'json', 'converter', 'yml', 'transform'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
