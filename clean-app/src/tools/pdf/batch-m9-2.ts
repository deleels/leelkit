import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m9-2-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-to-images',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'images', 'render', 'png', 'jpg', 'webp', 'dpi', 'zip', 'export'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-to-png',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'png', 'rasterize', 'lossless', 'transparent', 'dpi', 'zip'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-to-jpg',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'jpg', 'jpeg', 'render', 'quality', 'compress', 'zip'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-to-webp',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'webp', 'render', 'modern', 'quality', 'zip'],
    load: loadUi
  },
  {
    slug: 'pdf-screenshot',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'screenshot', 'snapshot', 'capture', 'high-res', 'png', 'clipboard'],
    load: loadUi
  },
  {
    slug: 'pdf-images',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'extract', 'embedded', 'images', 'xobject', 'photos', 'png', 'zip'],
    load: loadUi
  },
  {
    slug: 'pdf-to-text',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'text', 'txt', 'extract', 'copy', 'ocr-text', 'paragraphs'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-to-html',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'html', 'headings', 'paragraphs', 'dompurify', 'web', 'extract'],
    load: loadUi
  },
  {
    slug: 'images-to-pdf',
    category: 'pdf',
    secondaryCategories: ['images'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'],
      kinds: ['png', 'jpeg', 'webp', 'gif', 'bmp'],
      mimes: ['image/*'],
      multiple: true
    },
    keywords: ['images', 'png', 'jpg', 'webp', 'pdf', 'combine', 'a4', 'letter', 'merge'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'text-to-pdf',
    category: 'pdf',
    secondaryCategories: ['text'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.txt', '.log', '.text'],
      kinds: ['text'],
      mimes: ['text/plain']
    },
    keywords: ['text', 'txt', 'pdf', 'typeset', 'a4', 'letter', 'font', 'wrap'],
    load: loadUi
  },
  {
    slug: 'markdown-to-pdf',
    category: 'pdf',
    secondaryCategories: ['text'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.md', '.markdown'],
      kinds: ['markdown', 'text'],
      mimes: ['text/markdown', 'text/plain']
    },
    keywords: ['markdown', 'md', 'pdf', 'headings', 'code', 'lists', 'export'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'html-to-pdf',
    category: 'pdf',
    secondaryCategories: ['developer'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.html', '.htm'],
      kinds: ['html', 'text'],
      mimes: ['text/html']
    },
    keywords: ['html', 'pdf', 'dompurify', 'webpage', 'document', 'typeset'],
    load: loadUi
  },
  {
    slug: 'docx-to-pdf',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.docx'],
      kinds: ['zip'],
      mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
    },
    keywords: ['docx', 'word', 'pdf', 'mammoth', 'document', 'convert'],
    load: loadUi
  },
  {
    slug: 'pptx-to-pdf',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pptx'],
      kinds: ['zip'],
      mimes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation']
    },
    keywords: ['pptx', 'powerpoint', 'slides', 'deck', 'pdf', 'notes', 'presentation'],
    load: loadUi
  }
];

export default TOOLS;
