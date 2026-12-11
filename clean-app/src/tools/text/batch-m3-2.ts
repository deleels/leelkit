import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const TEXT_ACCEPT: FileAcceptSpec = {
  extensions: ['.txt', '.md', '.csv', '.tsv', '.log', '.json', '.html', '.xml'],
  kinds: ['text', 'markdown', 'csv', 'tsv', 'json', 'html', 'xml']
};

const loadUi = () => import('./batch-m3-2-ui');

const BATCH_M3_2: readonly ToolDefinition[] = [
  {
    slug: 'character-counter',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['character', 'grapheme', 'bytes', 'utf8', 'length', 'counter', 'unicode'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'word-counter',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['word', 'counter', 'count', 'unique', 'length', 'writing'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'sentence-counter',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['sentence', 'counter', 'length', 'average', 'prose'],
    load: loadUi
  },
  {
    slug: 'paragraph-counter',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['paragraph', 'counter', 'blocks', 'essay', 'structure'],
    load: loadUi
  },
  {
    slug: 'line-counter',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['line', 'counter', 'crlf', 'lf', 'blank', 'empty'],
    load: loadUi
  },
  {
    slug: 'reading-time',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['reading', 'speaking', 'time', 'wpm', 'duration', 'speech'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'text-analyzer',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['analyzer', 'readability', 'flesch', 'frequency', 'statistics', 'lexical'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'duplicate-word-finder',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['duplicate', 'repeated', 'words', 'frequency', 'stopwords'],
    load: loadUi
  },
  {
    slug: 'repeated-phrase-finder',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['phrase', 'ngram', 'repeated', 'collocation', 'frequency'],
    load: loadUi
  },
  {
    slug: 'whitespace-visualizer',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['whitespace', 'spaces', 'tabs', 'newline', 'invisible', 'zero-width', 'nbsp'],
    load: loadUi
  },
  {
    slug: 'extract-emails',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['extract', 'email', 'address', 'finder', 'csv', 'scraper'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'extract-hashtags',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['extract', 'hashtag', 'social', 'tags', 'finder'],
    load: loadUi
  },
  {
    slug: 'extract-mentions',
    category: 'text',
    secondaryCategories: ['social'],
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['extract', 'mention', 'handle', 'username', 'social'],
    load: loadUi
  },
  {
    slug: 'extract-numbers',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['extract', 'numbers', 'digits', 'sum', 'decimals', 'statistics'],
    load: loadUi
  },
  {
    slug: 'extract-phone-numbers',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['extract', 'phone', 'telephone', 'mobile', 'contact'],
    load: loadUi
  },
  {
    slug: 'extract-urls',
    category: 'text',
    milestone: 'M3.2',
    accepts: TEXT_ACCEPT,
    keywords: ['extract', 'url', 'link', 'http', 'https', 'domain'],
    featured: true,
    load: loadUi
  }
];

export default BATCH_M3_2;
