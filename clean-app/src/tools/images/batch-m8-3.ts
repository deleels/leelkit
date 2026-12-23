import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m8-3-ui');

const SINGLE_IMAGE: FileAcceptSpec = {
  extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.avif'],
  kinds: ['png', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'avif'],
  mimes: ['image/*']
};

const MULTI_IMAGE: FileAcceptSpec = {
  ...SINGLE_IMAGE,
  multiple: true
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'contact-sheet',
    category: 'images',
    milestone: 'M8.3',
    accepts: MULTI_IMAGE,
    keywords: ['contact sheet', 'grid', 'thumbnails', 'collage', 'gallery', 'batch'],
    load: loadUi
  },
  {
    slug: 'image-combine',
    category: 'images',
    milestone: 'M8.3',
    accepts: MULTI_IMAGE,
    keywords: ['combine', 'merge', 'join', 'stitch', 'grid', 'collage'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-metadata',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['exif', 'metadata', 'gps', 'camera', 'iptc', 'xmp', 'dimensions'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-redact',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['redact', 'censor', 'blur', 'pixelate', 'blackout', 'privacy'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-watermark',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['watermark', 'copyright', 'tiled', 'opacity', 'brand', 'stamp'],
    load: loadUi
  },
  {
    slug: 'remove-metadata',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['remove exif', 'strip metadata', 'privacy', 'clean', 'jpeg', 'png'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'screenshot-stitch-horizontal',
    category: 'images',
    milestone: 'M8.3',
    accepts: MULTI_IMAGE,
    keywords: ['stitch', 'horizontal', 'side by side', 'screenshots', 'combine'],
    load: loadUi
  },
  {
    slug: 'screenshot-stitch-vertical',
    category: 'images',
    milestone: 'M8.3',
    accepts: MULTI_IMAGE,
    keywords: ['stitch', 'vertical', 'long screenshot', 'scrolling', 'combine'],
    load: loadUi
  },
];

export default TOOLS;
