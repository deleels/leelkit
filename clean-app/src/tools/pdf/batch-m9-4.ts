import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m9-4-ui');

const PDF_ACCEPT: FileAcceptSpec = {
  extensions: ['.pdf'],
  kinds: ['pdf'],
  mimes: ['application/pdf']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-add-date',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'date', 'stamp', 'timestamp', 'signed', 'filed'],
    load: loadUi
  },
  {
    slug: 'pdf-annotate',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'annotate', 'highlight', 'draw', 'arrow', 'rectangle', 'markup'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-bates',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'bates', 'numbering', 'exhibit', 'legal', 'discovery', 'stamp'],
    load: loadUi
  },
  {
    slug: 'pdf-editor',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'editor', 'text', 'draw', 'shapes', 'sign', 'edit'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-header-footer',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'header', 'footer', 'page', 'title', 'date', 'margin'],
    load: loadUi
  },
  {
    slug: 'pdf-page-numbers',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'page numbers', 'pagination', 'roman', 'footer', 'stamp'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-redact',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'redact', 'censor', 'blackout', 'privacy', 'sanitize', 'secure'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-sign',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'sign', 'signature', 'esign', 'handwritten', 'draw', 'contract'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-studio',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'studio', 'workbench', 'annotate', 'sign', 'rotate', 'reorder', 'edit'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-watermark',
    category: 'pdf',
    milestone: 'M9.4',
    accepts: PDF_ACCEPT,
    keywords: ['pdf', 'watermark', 'confidential', 'draft', 'tiled', 'diagonal', 'stamp'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
