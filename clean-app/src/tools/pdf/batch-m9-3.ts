import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m9-3-ui');

const SINGLE_PDF: FileAcceptSpec = {
  extensions: ['.pdf'],
  kinds: ['pdf'],
  mimes: ['application/pdf']
};

const MULTI_PDF: FileAcceptSpec = {
  ...SINGLE_PDF,
  multiple: true
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-attachments',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'attachments', 'embedded files', 'extract', 'attach'],
    load: loadUi
  },
  {
    slug: 'pdf-change-password',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'change password', 're-encrypt', 'security', 'unlock'],
    load: loadUi
  },
  {
    slug: 'pdf-color-space',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'color space', 'rgb', 'cmyk', 'gray', 'icc', 'prepress'],
    load: loadUi
  },
  {
    slug: 'pdf-compare',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: MULTI_PDF,
    keywords: ['pdf', 'compare', 'diff', 'visual diff', 'text diff', 'side by side'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-compress',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'compress', 'reduce size', 'optimize', 'dpi', 'lossless'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-fonts',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'fonts', 'embedded', 'subset', 'truetype', 'type1'],
    load: loadUi
  },
  {
    slug: 'pdf-inspector',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'inspector', 'metadata', 'audit', 'properties', 'details'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-page-counter',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'page count', 'pages', 'counter', 'summary'],
    load: loadUi
  },
  {
    slug: 'pdf-page-dimensions',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'dimensions', 'page size', 'a4', 'letter', 'orientation', 'mm', 'inches'],
    load: loadUi
  },
  {
    slug: 'pdf-presentation',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'presentation', 'slideshow', 'fullscreen', 'presenter', 'timer'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-protect',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'protect', 'encrypt', 'password', 'lock', 'security'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-remove-metadata',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'remove metadata', 'strip', 'xmp', 'info', 'privacy', 'clean'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-restrict',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'restrict', 'permissions', 'disable printing', 'disable copying', 'owner password'],
    load: loadUi
  },
  {
    slug: 'pdf-size-analyzer',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'size analyzer', 'streams', 'images', 'fonts', 'audit', 'bytes'],
    load: loadUi
  },
  {
    slug: 'pdf-structure',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'structure', 'catalog', 'objects', 'outlines', 'acroform', 'tree'],
    load: loadUi
  },
  {
    slug: 'pdf-unlock',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'unlock', 'decrypt', 'remove password', 'unprotect'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-version',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'version', 'header', 'catalog', 'linearized', 'xref'],
    load: loadUi
  },
  {
    slug: 'pdf-viewer',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'viewer', 'reader', 'zoom', 'search', 'pages'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-word-counter',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'word count', 'characters', 'reading time', 'text statistics'],
    load: loadUi
  }
];

export default TOOLS;
