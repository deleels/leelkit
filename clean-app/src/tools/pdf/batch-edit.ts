import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-edit-ui');

const PDF_ACCEPT: FileAcceptSpec = {
  extensions: ['.pdf'],
  kinds: ['pdf'],
  mimes: ['application/pdf']
};

const TOOLS: readonly ToolDefinition[] = [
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
];

export default TOOLS;
