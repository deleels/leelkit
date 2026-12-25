import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-combine-protect-ui');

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
    name: 'Photo Contact Sheet Maker',
    shortDesc: 'Arrange multiple images into a labeled grid contact sheet with configurable columns, gaps, and backgrounds.',
    category: 'images',
    accepts: MULTI_IMAGE,
    keywords: ['contact sheet', 'grid', 'thumbnails', 'collage', 'gallery', 'batch'],
    load: loadUi
  },
  {
    slug: 'image-combine',
    name: 'Combine Images',
    shortDesc: 'Merge multiple images horizontally, vertically, or in a grid with alignment, spacing, and scale matching.',
    category: 'images',
    accepts: MULTI_IMAGE,
    keywords: ['combine', 'merge', 'join', 'stitch', 'grid', 'collage'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-metadata',
    name: 'Image EXIF & Metadata Viewer',
    shortDesc: 'Inspect camera, exposure, GPS, IPTC, XMP, and dimension metadata locally with zero file uploads.',
    category: 'images',
    accepts: SINGLE_IMAGE,
    keywords: ['exif', 'metadata', 'gps', 'camera', 'iptc', 'xmp', 'dimensions'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-redact',
    name: 'Image Redact Tool',
    shortDesc: 'Draw solid black, blur, or pixelate redaction boxes directly onto images and bake them permanently into PNG.',
    category: 'images',
    accepts: SINGLE_IMAGE,
    keywords: ['redact', 'censor', 'blur', 'pixelate', 'blackout', 'privacy'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-watermark',
    name: 'Image Watermark Maker',
    shortDesc: 'Protect images with tiled diagonal or corner text watermarks using custom opacity, angle, and spacing.',
    category: 'images',
    accepts: SINGLE_IMAGE,
    keywords: ['watermark', 'copyright', 'tiled', 'opacity', 'brand', 'stamp'],
    load: loadUi
  },
  {
    slug: 'remove-metadata',
    name: 'Remove Image Metadata',
    shortDesc: 'Strip EXIF, GPS, XMP, and PNG text chunks cleanly at the binary level or via fresh canvas re-encoding.',
    category: 'images',
    accepts: SINGLE_IMAGE,
    keywords: ['remove exif', 'strip metadata', 'privacy', 'clean', 'jpeg', 'png'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'screenshot-stitch-horizontal',
    name: 'Stitch Screenshots Horizontally',
    shortDesc: 'Join multiple screenshots side-by-side horizontally with optional height matching, spacing, and alignment.',
    category: 'images',
    accepts: MULTI_IMAGE,
    keywords: ['stitch', 'horizontal', 'side by side', 'screenshots', 'combine'],
    load: loadUi
  },
  {
    slug: 'screenshot-stitch-vertical',
    name: 'Stitch Screenshots Vertically',
    shortDesc: 'Combine scrolling or multi-part screenshots vertically into one seamless image with clean alignment.',
    category: 'images',
    accepts: MULTI_IMAGE,
    keywords: ['stitch', 'vertical', 'long screenshot', 'scrolling', 'combine'],
    load: loadUi
  },
];

export default TOOLS;
