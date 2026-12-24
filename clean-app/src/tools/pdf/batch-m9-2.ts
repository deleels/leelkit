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
];

export default TOOLS;
