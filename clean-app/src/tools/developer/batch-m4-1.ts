import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m4-1-ui');

const TEXT_ACCEPTS = {
  extensions: ['.txt', '.json', '.csv', '.md', '.html', '.xml'],
  kinds: ['text' as const],
  mimes: ['text/*']
};

const M4_1_TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'ascii-converter',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['ascii', 'decimal', 'hex', 'octal', 'binary', 'character code'],
    load: loadUi
  },
  {
    slug: 'ascii-table',
    category: 'developer',
    milestone: 'M4.1',
    keywords: ['ascii', 'table', 'chart', 'reference', '0-127', 'control characters'],
    load: loadUi
  },
  {
    slug: 'base32-encoder',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['base32', 'rfc4648', 'encode', 'decode', 'totp', 'otp'],
    load: loadUi
  },
  {
    slug: 'base64',
    category: 'developer',
    milestone: 'M4.1',
    featured: true,
    accepts: { extensions: ['.txt', '.json', '.svg', '.html', '.xml'], kinds: ['text'], mimes: ['text/*', 'image/*'] },
    keywords: ['base64', 'encode', 'urlsafe', 'utf8', 'btoa'],
    load: loadUi
  },
  {
    slug: 'base64-decode',
    category: 'developer',
    milestone: 'M4.1',
    featured: true,
    accepts: TEXT_ACCEPTS,
    keywords: ['base64', 'decode', 'urlsafe', 'utf8', 'atob'],
    load: loadUi
  },
  {
    slug: 'binary-converter',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['binary', 'bits', 'bytes', '01', 'encode', 'decode'],
    load: loadUi
  },
  {
    slug: 'code-point-converter',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['codepoint', 'unicode', 'u+', 'decimal', 'utf8', 'emoji'],
    load: loadUi
  },
  {
    slug: 'hex-decoder',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['hex', 'hexadecimal', 'decode', 'bytes', '0x'],
    load: loadUi
  },
  {
    slug: 'hex-encoder',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['hex', 'hexadecimal', 'encode', 'bytes', 'utf8'],
    load: loadUi
  },
  {
    slug: 'html-decode',
    category: 'developer',
    milestone: 'M4.1',
    accepts: { extensions: ['.html', '.htm', '.xml', '.txt'], kinds: ['html', 'xml', 'text'], mimes: ['text/html', 'text/plain'] },
    keywords: ['html', 'entities', 'decode', 'unescape', 'amp', 'lt'],
    load: loadUi
  },
  {
    slug: 'html-entities',
    category: 'developer',
    milestone: 'M4.1',
    accepts: { extensions: ['.html', '.htm', '.txt'], kinds: ['html', 'text'], mimes: ['text/html', 'text/plain'] },
    keywords: ['html', 'entities', 'encode', 'escape', 'xss', 'numeric'],
    load: loadUi
  },
  {
    slug: 'morse-code',
    category: 'developer',
    secondaryCategories: ['utilities'],
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['morse', 'itu', 'dots', 'dashes', 'audio', 'beep', 'sos'],
    load: loadUi
  },
  {
    slug: 'octal-converter',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['octal', 'base8', 'encode', 'decode', 'bytes'],
    load: loadUi
  },
  {
    slug: 'rot13',
    category: 'developer',
    secondaryCategories: ['security'],
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['rot13', 'rot47', 'caesar', 'cipher', 'rotate'],
    load: loadUi
  },
  {
    slug: 'unicode-converter',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['unicode', 'escape', 'uXXXX', 'css', 'javascript', 'decode'],
    load: loadUi
  },
  {
    slug: 'unicode-inspector',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['unicode', 'inspector', 'utf8', 'utf16', 'codepoint', 'table', 'emoji'],
    load: loadUi
  },
  {
    slug: 'url-decoder',
    category: 'developer',
    milestone: 'M4.1',
    accepts: TEXT_ACCEPTS,
    keywords: ['url', 'uri', 'percent', 'decode', 'decodeURIComponent', 'query'],
    load: loadUi
  },
  {
    slug: 'url-encoder',
    category: 'developer',
    milestone: 'M4.1',
    featured: true,
    accepts: TEXT_ACCEPTS,
    keywords: ['url', 'uri', 'percent', 'encode', 'encodeURIComponent', 'query'],
    load: loadUi
  }
];

export default M4_1_TOOLS;
