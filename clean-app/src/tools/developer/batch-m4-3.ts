import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m4-3-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'axios-generator',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['axios', 'http', 'request', 'code generator', 'javascript', 'typescript', 'api'],
    load: loadUi
  },
  {
    slug: 'cidr-splitter',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['cidr', 'subnet', 'split', 'network', 'ipv4', 'ipv6', 'vlsm', 'mask'],
    load: loadUi
  },
  {
    slug: 'curl-converter',
    category: 'developer',
    milestone: 'M4.3',
    accepts: { extensions: ['.sh', '.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['curl', 'fetch', 'axios', 'httpie', 'converter', 'parse', 'api'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'curl-generator',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['curl', 'generator', 'command', 'http', 'rest', 'headers', 'cli'],
    load: loadUi
  },
  {
    slug: 'fetch-generator',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['fetch', 'javascript', 'typescript', 'http', 'request', 'generator', 'api'],
    load: loadUi
  },
  {
    slug: 'github-url-parser',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['github', 'url', 'parser', 'raw', 'clone', 'ssh', 'repo', 'gh'],
    load: loadUi
  },
  {
    slug: 'http-client',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['http', 'client', 'rest', 'api', 'tester', 'fetch', 'request', 'cors'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'http-headers-reference',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['http', 'headers', 'cors', 'csp', 'cache-control', 'reference', 'security'],
    load: loadUi
  },
  {
    slug: 'http-status',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['http', 'status', 'code', '404', '500', '200', '429', 'reference', 'rfc'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'httpie-generator',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['httpie', 'http', 'cli', 'generator', 'rest', 'json', 'api'],
    load: loadUi
  },
  {
    slug: 'ip-converter',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['ip', 'ipv4', 'ipv6', 'integer', 'hex', 'binary', 'octal', 'converter'],
    load: loadUi
  },
  {
    slug: 'ip-range-to-cidr',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['ip', 'range', 'cidr', 'aggregate', 'summarize', 'ipv4', 'ipv6', 'firewall'],
    load: loadUi
  },
  {
    slug: 'ipv6-calculator',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['ipv6', 'subnet', 'cidr', 'compress', 'expand', 'bigint', 'prefix', 'network'],
    load: loadUi
  },
  {
    slug: 'mime-lookup',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['mime', 'content-type', 'extension', 'media type', 'lookup', 'reference'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'query-string-builder',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['query string', 'url', 'search params', 'builder', 'encode', 'parameters'],
    load: loadUi
  },
  {
    slug: 'query-string-parser',
    category: 'developer',
    milestone: 'M4.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['query string', 'url', 'search params', 'parser', 'decode', 'json'],
    load: loadUi
  },
  {
    slug: 'subnet-calculator',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['subnet', 'cidr', 'ipv4', 'netmask', 'wildcard', 'broadcast', 'hosts', 'network'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'url-cleaner',
    category: 'developer',
    milestone: 'M4.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['url', 'cleaner', 'tracking', 'fbclid', 'gclid', 'utm', 'strip', 'privacy'],
    load: loadUi
  },
  {
    slug: 'url-parser',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['url', 'parser', 'uri', 'scheme', 'host', 'pathname', 'query', 'fragment'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'utm-builder',
    category: 'developer',
    milestone: 'M4.3',
    keywords: ['utm', 'campaign', 'analytics', 'marketing', 'url', 'builder', 'tracking'],
    load: loadUi
  },
  {
    slug: 'utm-cleaner',
    category: 'developer',
    milestone: 'M4.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['utm', 'cleaner', 'strip', 'remove', 'url', 'campaign', 'links'],
    load: loadUi
  }
];

export default TOOLS;
