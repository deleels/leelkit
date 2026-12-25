import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-convert-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-to-images',
    name: 'PDF to Images Converter',
    shortDesc: 'Render PDF pages into PNG, JPG, or WebP images at selectable DPI scale and export all pages as a ZIP.',
    category: 'pdf',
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
    name: 'PDF to PNG Converter',
    shortDesc: 'Rasterize PDF pages into lossless PNG images with optional transparency and batch ZIP download.',
    category: 'pdf',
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
    name: 'PDF to JPG Converter',
    shortDesc: 'Convert PDF pages into compressed JPEG images with adjustable quality and 1x/2x/3x scale plus ZIP export.',
    category: 'pdf',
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
    name: 'PDF to WebP Converter',
    shortDesc: 'Convert PDF pages into lightweight WebP images at 1x/2x/3x scale with quality control and ZIP archive export.',
    category: 'pdf',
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
    name: 'Extract Images from PDF',
    shortDesc: 'Extract embedded raster images from PDF pages via PDF.js operator inspection and download individually or as ZIP.',
    category: 'pdf',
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
    name: 'PDF to Text Extractor',
    shortDesc: 'Extract clean, reading-order plain text with paragraph reconstruction from any PDF locally.',
    category: 'pdf',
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
    name: 'Images to PDF Converter',
    shortDesc: 'Combine PNG, JPG, WebP, and other images into a multi-page PDF with custom page size, orientation, and margins.',
    category: 'pdf',
    secondaryCategories: ['images'],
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
