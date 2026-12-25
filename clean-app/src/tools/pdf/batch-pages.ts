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
    slug: 'pdf-booklet',
    name: 'PDF Booklet Imposition',
    shortDesc: 'Arrange PDF pages into saddle-stitch 2-up booklet signatures padded to multiples of four.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'booklet', 'saddle stitch', 'imposition', 'print', 'signature', '2-up'],
    load: loadUi
  },
  {
    slug: 'pdf-crop',
    name: 'Crop PDF Pages',
    shortDesc: 'Trim unwanted top, right, bottom, and left page margins cleanly in points, millimeters, or inches.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'crop', 'trim', 'margins', 'cropbox', 'mediabox', 'whitespace'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-delete-blank',
    name: 'Remove Blank PDF Pages',
    shortDesc: 'Detect and delete empty or blank scanned pages using local text and pixel variance analysis.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'blank', 'empty', 'delete', 'remove', 'scan', 'cleanup'],
    load: loadUi
  },
  {
    slug: 'pdf-delete-pages',
    name: 'Delete PDF Pages',
    shortDesc: 'Select specific pages or page ranges from a PDF thumbnail grid and export the remaining document.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'delete', 'remove', 'pages', 'drop', 'trim'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-duplicate',
    name: 'Duplicate PDF Pages',
    shortDesc: 'Clone selected PDF pages or repeat an entire document multiple times in one local pass.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'duplicate', 'clone', 'copy', 'repeat', 'pages'],
    load: loadUi
  },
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
    slug: 'pdf-extract-odd-even',
    name: 'Extract Odd or Even PDF Pages',
    shortDesc: 'Separate odd-numbered and even-numbered PDF pages into individual files or a combined ZIP.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'odd', 'even', 'extract', 'duplex', 'pages'],
    load: loadUi
  },
  {
    slug: 'pdf-flatten',
    name: 'Flatten PDF Forms & Layers',
    shortDesc: 'Flatten interactive AcroForm fields or bake pages into static rasterized PDF sheets offline.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'flatten', 'forms', 'acroform', 'annotations', 'rasterize', 'bake'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-interleave',
    name: 'Interleave Two PDFs',
    shortDesc: 'Alternate pages from two PDF files with optional reverse-order B stream for duplex scanner feeds.',
    category: 'pdf',
    accepts: PDF_MULTI_ACCEPT,
    keywords: ['pdf', 'interleave', 'alternate', 'duplex', 'scan', 'merge', 'odd', 'even'],
    load: loadUi
  },
  {
    slug: 'pdf-margins',
    name: 'Add PDF Margins',
    shortDesc: 'Expand PDF page canvases with custom top, right, bottom, and left padding and background fill.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'margins', 'padding', 'border', 'expand', 'canvas', 'bleed'],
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
    slug: 'pdf-n-up',
    name: 'PDF N-Up Grid Layout',
    shortDesc: 'Impose 2, 4, 6, or 9 PDF pages per sheet on A4 or Letter paper with configurable gutters.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'n-up', '2-up', '4-up', '6-up', '9-up', 'grid', 'handout', 'sheet'],
    load: loadUi
  },
  {
    slug: 'pdf-organizer',
    name: 'Visual PDF Page Organizer',
    shortDesc: 'Reorder, rotate, duplicate, insert blank pages, and remove pages using live local thumbnails.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'organizer', 'thumbnails', 'reorder', 'rotate', 'delete', 'arrange'],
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
    slug: 'pdf-resize',
    name: 'Resize PDF Page Dimensions',
    shortDesc: 'Scale and center PDF pages to A4, Letter, Legal, A3, A5, Tabloid, or custom dimensions.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'resize', 'a4', 'letter', 'legal', 'scale', 'page size'],
    load: loadUi
  },
  {
    slug: 'pdf-reverse',
    name: 'Reverse PDF Page Order',
    shortDesc: 'Flip all pages of a PDF document from last to first in a single instant local operation.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'reverse', 'flip', 'order', 'backwards', 'pages'],
    load: loadUi
  },
  {
    slug: 'pdf-rotate',
    name: 'Rotate PDF Pages',
    shortDesc: 'Rotate all pages or individual pages by 90, 180, or 270 degrees with live angle previews.',
    category: 'pdf',
    accepts: PDF_SINGLE_ACCEPT,
    keywords: ['pdf', 'rotate', 'orientation', '90', '180', '270', 'landscape', 'portrait'],
    featured: true,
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
