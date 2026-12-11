import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m4-4-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'chmod-calculator',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['chmod', 'permissions', 'octal', 'rwxr-xr-x', 'unix', 'linux', 'setuid'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'conventional-commit',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['git', 'commit', 'conventional', 'feat', 'fix', 'breaking change', 'changelog'],
    load: loadUi
  },
  {
    slug: 'cron-helper',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['cron', 'crontab', 'schedule', 'expression', 'next run', 'timer'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'diff-checker',
    category: 'developer',
    milestone: 'M4.4',
    accepts: { extensions: ['.txt', '.md', '.json', '.ts', '.js', '.css', '.html'], kinds: ['text', 'json', 'js', 'css', 'html', 'markdown'] },
    keywords: ['diff', 'compare', 'patch', 'text diff', 'side by side', 'changes'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'git-branch-name',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['git', 'branch', 'naming', 'slug', 'checkout', 'feature'],
    load: loadUi
  },
  {
    slug: 'git-commands',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['git', 'commands', 'cheatsheet', 'reference', 'rebase', 'stash', 'reset'],
    load: loadUi
  },
  {
    slug: 'gitignore-generator',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['git', 'gitignore', 'template', 'node', 'python', 'rust', 'macos'],
    load: loadUi
  },
  {
    slug: 'hash-generator',
    category: 'developer',
    milestone: 'M4.4',
    accepts: { extensions: ['.txt', '.json', '.bin'], kinds: ['text', 'json', 'binary'] },
    keywords: ['hash', 'md5', 'sha1', 'sha256', 'sha384', 'sha512', 'hmac', 'digest'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'jwt-decoder',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['jwt', 'json web token', 'decode', 'verify', 'claims', 'hs256', 'auth'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'jwt-generator',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['jwt', 'json web token', 'sign', 'generate', 'hs256', 'hs384', 'hs512', 'hmac'],
    load: loadUi
  },
  {
    slug: 'nanoid-generator',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['nanoid', 'id', 'random', 'unique', 'alphabet', 'token'],
    load: loadUi
  },
  {
    slug: 'regex-escape',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['regex', 'regexp', 'escape', 'unescape', 'metacharacters', 'sanitize'],
    load: loadUi
  },
  {
    slug: 'regex-library',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['regex', 'patterns', 'library', 'email', 'url', 'ipv4', 'semver', 'presets'],
    load: loadUi
  },
  {
    slug: 'regex-match-extractor',
    category: 'developer',
    milestone: 'M4.4',
    accepts: { extensions: ['.txt', '.log', '.csv'], kinds: ['text', 'csv'] },
    keywords: ['regex', 'extract', 'matches', 'capture group', 'scrape', 'filter'],
    load: loadUi
  },
  {
    slug: 'regex-splitter',
    category: 'developer',
    milestone: 'M4.4',
    accepts: { extensions: ['.txt', '.csv'], kinds: ['text', 'csv'] },
    keywords: ['regex', 'split', 'tokenize', 'delimiter', 'array'],
    load: loadUi
  },
  {
    slug: 'regex-tester',
    category: 'developer',
    milestone: 'M4.4',
    accepts: { extensions: ['.txt', '.log'], kinds: ['text'] },
    keywords: ['regex', 'regexp', 'test', 'match', 'highlight', 'replace', 'flags'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'semver-calculator',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['semver', 'range', 'caret', 'tilde', 'bump', 'version', 'npm'],
    load: loadUi
  },
  {
    slug: 'semver-parser',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['semver', 'version', 'parse', 'compare', 'prerelease', 'build'],
    load: loadUi
  },
  {
    slug: 'timestamp-converter',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['timestamp', 'unix', 'epoch', 'iso8601', 'utc', 'timezone', 'date'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'uuid-generator',
    category: 'developer',
    milestone: 'M4.4',
    keywords: ['uuid', 'guid', 'v4', 'v7', 'rfc9562', 'unique id', 'inspector'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
