import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-edit-ui');

const PDF_ACCEPT: FileAcceptSpec = {
  extensions: ['.pdf'],
  kinds: ['pdf'],
  mimes: ['application/pdf']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-add-date',
    name: 'Add Date to PDF',
    shortDesc: 'Stamp formatted dates and custom labels onto selected PDF pages with configurable position, font size, and border box.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'date', 'stamp', 'timestamp', 'signed', 'filed'],
    load: loadUi
  },
  {
    slug: 'pdf-annotate',
    name: 'PDF Annotator',
    shortDesc: 'Highlight passages, sketch freehand ink, and draw rectangles, circles, arrows, and text notes directly onto PDF pages.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'annotate', 'highlight', 'draw', 'arrow', 'rectangle', 'markup'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-bates',
    name: 'PDF Bates Numbering',
    shortDesc: 'Apply sequential legal Bates numbers with custom prefix, zero-padded digits, suffix, and corner placement across PDF pages.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'bates', 'numbering', 'exhibit', 'legal', 'discovery', 'stamp'],
    load: loadUi
  },
  {
    slug: 'pdf-editor',
    name: 'PDF Editor',
    shortDesc: 'Add text boxes, freehand drawings, shapes, highlights, and signatures onto any PDF page with full undo/redo and clean export.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'editor', 'text', 'draw', 'shapes', 'sign', 'edit'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-header-footer',
    name: 'PDF Header & Footer',
    shortDesc: 'Insert customizable left, center, and right headers and footers with dynamic page, total, date, and title tokens.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'header', 'footer', 'page', 'title', 'date', 'margin'],
    load: loadUi
  },
  {
    slug: 'pdf-page-numbers',
    name: 'PDF Page Numbers',
    shortDesc: 'Add Arabic or Roman page numbers in 6 corner or center positions with start offset and first-page skip options.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'page numbers', 'pagination', 'roman', 'footer', 'stamp'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-redact',
    name: 'PDF Redact',
    shortDesc: 'Search text or draw redaction boxes and permanently rasterize redacted pages at 200+ DPI so zero hidden text remains.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'redact', 'censor', 'blackout', 'privacy', 'sanitize', 'secure'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-sign',
    name: 'Sign PDF',
    shortDesc: 'Draw, type, or upload a PNG signature and place it accurately on any PDF page before exporting locally.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'sign', 'signature', 'esign', 'handwritten', 'draw', 'contract'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-studio',
    name: 'PDF Studio',
    shortDesc: 'All-in-one PDF workspace to annotate, sign, add text, rotate, reorder, and delete pages offline in your browser.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'studio', 'workbench', 'annotate', 'sign', 'rotate', 'reorder', 'edit'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-watermark',
    name: 'PDF Watermark',
    shortDesc: 'Stamp diagonal, centered, or tiled text watermarks onto PDF pages with custom opacity, color, rotation, and page range.',
    category: 'pdf',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'watermark', 'confidential', 'draft', 'tiled', 'diagonal', 'stamp'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
