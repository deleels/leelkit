import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m9-1-ui');

const PDF_SINGLE_ACCEPT = {
  extensions: ['.pdf'],
  kinds: ['pdf'] as ('pdf')[],
  mimes: ['application/pdf']
};

const PDF_MULTI_ACCEPT = {
  extensions: ['.pdf'],
  kinds: ['pdf'] as ('pdf')[],
  mimes: ['application/pdf'],
  multiple: true
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-booklet',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'booklet', 'saddle stitch', 'imposition', 'print', 'signature', '2-up'],
    load: loadUi
  },
  {
    slug: 'pdf-crop',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'crop', 'trim', 'margins', 'cropbox', 'mediabox', 'whitespace'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-delete-blank',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'blank', 'empty', 'delete', 'remove', 'scan', 'cleanup'],
    load: loadUi
  },
  {
    slug: 'pdf-delete-pages',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'delete', 'remove', 'pages', 'drop', 'trim'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-duplicate',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'duplicate', 'clone', 'copy', 'repeat', 'pages'],
    load: loadUi
  },
  {
    slug: 'pdf-extract',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'extract', 'pages', 'range', 'subset', 'export'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-extract-odd-even',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'odd', 'even', 'extract', 'duplex', 'pages'],
    load: loadUi
  },
  {
    slug: 'pdf-flatten',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'flatten', 'forms', 'acroform', 'annotations', 'rasterize', 'bake'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-interleave',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_MULTI_ACCEPT,
    keywords: ['pdf', 'interleave', 'alternate', 'duplex', 'scan', 'merge', 'odd', 'even'],
    load: loadUi
  },
  {
    slug: 'pdf-margins',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'margins', 'padding', 'border', 'expand', 'canvas', 'bleed'],
    load: loadUi
  },
  {
    slug: 'pdf-merge',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_MULTI_ACCEPT,
    keywords: ['pdf', 'merge', 'combine', 'join', 'concatenate', 'assemble'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-n-up',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'n-up', '2-up', '4-up', '6-up', '9-up', 'grid', 'handout', 'sheet'],
    load: loadUi
  },
  {
    slug: 'pdf-organizer',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'organizer', 'thumbnails', 'reorder', 'rotate', 'delete', 'arrange'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-reorder',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'reorder', 'rearrange', 'sort', 'drag', 'move', 'pages'],
    load: loadUi
  },
  {
    slug: 'pdf-resize',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'resize', 'a4', 'letter', 'legal', 'scale', 'page size'],
    load: loadUi
  },
  {
    slug: 'pdf-reverse',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'reverse', 'flip', 'order', 'backwards', 'pages'],
    load: loadUi
  },
  {
    slug: 'pdf-rotate',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'rotate', 'orientation', '90', '180', '270', 'landscape', 'portrait'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-split',
    category: 'pdf',
    milestone: 'M9.1',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'split', 'separate', 'burst', 'zip', 'ranges', 'extract'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
