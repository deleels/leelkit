import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m4-5-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'browser-info',
    category: 'developer',
    milestone: 'M4.5',
    keywords: ['browser', 'info', 'inspector', 'navigator', 'viewport', 'screen', 'hardware', 'capabilities'],
    load: loadUi
  },
  {
    slug: 'code-to-image',
    category: 'developer',
    milestone: 'M4.5',
    accepts: {
      extensions: ['.ts', '.tsx', '.js', '.jsx', '.css', '.html', '.json', '.sql', '.py', '.txt'],
      kinds: ['js', 'css', 'html', 'json', 'sql', 'text'],
      mimes: ['text/plain', 'application/json', 'text/css', 'text/html', 'application/javascript']
    },
    keywords: ['code', 'image', 'screenshot', 'snippet', 'canvas', 'png', 'carbon', 'export'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'css-playground',
    category: 'developer',
    milestone: 'M4.5',
    accepts: { extensions: ['.css'], kinds: ['css'], mimes: ['text/css'] },
    keywords: ['css', 'playground', 'sandbox', 'live preview', 'stylesheet', 'grid', 'flexbox'],
    load: loadUi
  },
  {
    slug: 'html-playground',
    category: 'developer',
    milestone: 'M4.5',
    accepts: { extensions: ['.html', '.htm'], kinds: ['html'], mimes: ['text/html'] },
    keywords: ['html', 'playground', 'sandbox', 'live preview', 'dom', 'iframe'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'javascript-playground',
    category: 'developer',
    milestone: 'M4.5',
    accepts: { extensions: ['.js', '.mjs', '.cjs'], kinds: ['js'], mimes: ['application/javascript', 'text/javascript'] },
    keywords: ['javascript', 'js', 'playground', 'sandbox', 'console', 'runner', 'repl'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'keyboard-tester',
    category: 'developer',
    milestone: 'M4.5',
    keywords: ['keyboard', 'tester', 'keycode', 'event.code', 'key', 'hardware', 'input'],
    load: loadUi
  },
  {
    slug: 'mock-csv',
    category: 'developer',
    milestone: 'M4.5',
    keywords: ['mock', 'csv', 'generator', 'dummy data', 'spreadsheet', 'fake data', 'dataset'],
    load: loadUi
  },
  {
    slug: 'mock-data-generator',
    category: 'developer',
    milestone: 'M4.5',
    keywords: ['mock', 'data', 'generator', 'seed', 'json', 'csv', 'sql', 'schema', 'fixtures'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'mock-json',
    category: 'developer',
    milestone: 'M4.5',
    keywords: ['mock', 'json', 'generator', 'api', 'payload', 'fixtures', 'fake data'],
    load: loadUi
  },
  {
    slug: 'user-agent',
    category: 'developer',
    milestone: 'M4.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['user agent', 'ua', 'parser', 'browser', 'engine', 'os', 'device'],
    load: loadUi
  }
];

export default TOOLS;
