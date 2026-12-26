import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-pages-ui');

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
    slug: 'pdf-extract',
    name: 'Extract PDF Pages',
    shortDesc: 'Pick individual pages or custom page ranges to build a clean standalone PDF document.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'extract', 'pages', 'range', 'subset', 'export'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-merge',
    name: 'Merge PDF Files',
    shortDesc: 'Combine multiple PDF documents in custom order with optional per-file page range selection.',
    category: 'pdf',
    accepts: PDF_MULTI_ACCEPT,
    keywords: ['pdf', 'merge', 'combine', 'join', 'concatenate', 'assemble'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-organizer',
    name: 'Visual PDF Page Organizer',
    shortDesc: 'Rotate, delete, duplicate and move pages, or insert blank ones. Tap the pages, or type their numbers.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: [
      'pdf', 'organizer', 'thumbnails', 'reorder', 'arrange',
      'rotate', 'rotate pages', 'rotate pdf pages', 'turn', 'orientation', '90', '180', '270', 'landscape', 'portrait',
      'delete', 'delete pages', 'delete pdf pages', 'remove', 'remove pages', 'remove pdf pages', 'drop', 'trim', 'pages',
      'duplicate', 'duplicate pages', 'duplicate pdf pages', 'clone', 'copy', 'repeat'
    ],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-reorder',
    name: 'Reorder PDF Pages',
    shortDesc: 'Drag and drop or step-move PDF page thumbnails into any custom sequence and save locally.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'reorder', 'rearrange', 'sort', 'drag', 'move', 'pages'],
    load: loadUi
  },
  {
    slug: 'pdf-split',
    name: 'Split PDF Document',
    shortDesc: 'Split a PDF by custom page ranges, every N pages, or into single pages with one-click ZIP export.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'split', 'separate', 'burst', 'zip', 'ranges', 'extract'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
