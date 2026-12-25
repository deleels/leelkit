import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-convert-edit-ui');

const IMG_ALL_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.bmp', '.gif', '.svg', '.ico'];
const IMG_ALL_KINDS = ['png', 'jpeg', 'webp', 'avif', 'bmp', 'gif', 'svg', 'ico'] as const;

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'avif-to-jpg',
    name: 'AVIF to JPG Converter',
    shortDesc: 'Convert AVIF images to widely compatible JPG files with customizable quality and background fill.',
    category: 'images',
    accepts: { extensions: ['.avif'], kinds: ['avif'], mimes: ['image/avif'] },
    keywords: ['avif', 'jpg', 'jpeg', 'convert', 'image', 'export'],
    load: loadUi
  },
  {
    slug: 'avif-to-png',
    name: 'AVIF to PNG Converter',
    shortDesc: 'Convert AVIF images to lossless PNG files while preserving alpha transparency in your browser.',
    category: 'images',
    accepts: { extensions: ['.avif'], kinds: ['avif'], mimes: ['image/avif'] },
    keywords: ['avif', 'png', 'convert', 'lossless', 'transparency'],
    load: loadUi
  },
  {
    slug: 'batch-compress',
    name: 'Batch Image Compressor',
    shortDesc: 'Compress multiple PNG, JPG, and WebP images locally at once and download them in a single ZIP.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'compress', 'optimize', 'quantize', 'upng', 'zip', 'images'],
    load: loadUi
  },
  {
    slug: 'batch-convert',
    name: 'Batch Image Converter',
    shortDesc: 'Convert multiple images across PNG, JPG, WebP, and AVIF formats locally and export as a ZIP.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'convert', 'png', 'jpg', 'webp', 'avif', 'zip', 'images'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'batch-crop',
    name: 'Batch Image Cropper',
    shortDesc: 'Crop multiple images to consistent aspect ratios or pixel margins in one pass and export as a ZIP.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'crop', 'aspect', 'trim', 'zip', 'images'],
    load: loadUi
  },
  {
    slug: 'batch-resize',
    name: 'Batch Image Resizer',
    shortDesc: 'Resize multiple images together by width, height, percentage, or fit box and download as a ZIP.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'resize', 'scale', 'dimensions', 'zip', 'images'],
    load: loadUi
  },
  {
    slug: 'batch-rotate',
    name: 'Batch Image Rotator',
    shortDesc: 'Rotate and flip multiple images at once locally and package every output into a ZIP archive.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'rotate', 'flip', 'orientation', 'zip', 'images'],
    load: loadUi
  },
  {
    slug: 'bmp-to-png',
    name: 'BMP to PNG Converter',
    shortDesc: 'Convert uncompressed BMP bitmap images into compact lossless PNG files directly in your browser.',
    category: 'images',
    accepts: { extensions: ['.bmp'], kinds: ['bmp'], mimes: ['image/bmp'] },
    keywords: ['bmp', 'bitmap', 'png', 'convert', 'lossless'],
    load: loadUi
  },
  {
    slug: 'image-compress',
    name: 'Image Compressor',
    shortDesc: 'Reduce image file sizes locally with quality control and lossless or quantized PNG compression.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['compress', 'shrink', 'optimize', 'size', 'quality', 'png', 'jpg', 'webp'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-convert',
    name: 'Image Format Converter',
    shortDesc: 'Convert images between PNG, JPG, WebP, and AVIF formats instantly in your browser with zero uploads.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['convert', 'format', 'png', 'jpg', 'webp', 'avif'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-crop',
    name: 'Image Cropper',
    shortDesc: 'Crop images to exact pixel coordinates or preset aspect ratios like 1:1, 4:3, and 16:9 locally.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['crop', 'trim', 'cut', 'aspect ratio', 'selection'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-flip',
    name: 'Image Flipper',
    shortDesc: 'Mirror images horizontally or vertically with instant live preview and lossless local export.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['flip', 'mirror', 'horizontal', 'vertical', 'reflect'],
    load: loadUi
  },
  {
    slug: 'image-optimizer',
    name: 'Image Optimizer',
    shortDesc: 'Optimize images for the web using PNG palette quantization, dimension caps, and modern format export.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['optimizer', 'quantize', 'compress', 'web', 'upng', 'webp'],
    load: loadUi
  },
  {
    slug: 'image-resize',
    name: 'Image Resizer',
    shortDesc: 'Resize images by exact pixels, target width or height, percentage scale, or fit bounds locally.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['resize', 'scale', 'width', 'height', 'percent', 'fit'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-rotate',
    name: 'Image Rotator',
    shortDesc: 'Rotate images by 90°, 180°, 270°, or any custom angle with clean transparent or solid fill.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['rotate', 'angle', '90', '180', '270', 'degrees'],
    load: loadUi
  },
  {
    slug: 'image-transform',
    name: 'Image Transform Studio',
    shortDesc: 'Crop, resize, rotate, flip, and convert an image in one unified non-destructive local studio.',
    category: 'images',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['transform', 'resize', 'crop', 'rotate', 'flip', 'studio'],
    load: loadUi
  },
  {
    slug: 'jpg-to-png',
    name: 'JPG to PNG Converter',
    shortDesc: 'Convert JPEG photos into lossless PNG images locally in your browser with instant download.',
    category: 'images',
    accepts: { extensions: ['.jpg', '.jpeg'], kinds: ['jpeg'], mimes: ['image/jpeg'] },
    keywords: ['jpg', 'jpeg', 'png', 'convert', 'lossless'],
    load: loadUi
  },
  {
    slug: 'jpg-to-webp',
    name: 'JPG to WebP Converter',
    shortDesc: 'Convert JPEG images into smaller, high-efficiency WebP files with adjustable compression quality.',
    category: 'images',
    accepts: { extensions: ['.jpg', '.jpeg'], kinds: ['jpeg'], mimes: ['image/jpeg'] },
    keywords: ['jpg', 'jpeg', 'webp', 'convert', 'smaller'],
    load: loadUi
  },
  {
    slug: 'png-to-jpg',
    name: 'PNG to JPG Converter',
    shortDesc: 'Convert PNG images to JPG with custom quality and selectable background fill for transparent areas.',
    category: 'images',
    accepts: { extensions: ['.png'], kinds: ['png'], mimes: ['image/png'] },
    keywords: ['png', 'jpg', 'jpeg', 'convert', 'background'],
    load: loadUi
  },
  {
    slug: 'png-to-webp',
    name: 'PNG to WebP Converter',
    shortDesc: 'Convert PNG images to WebP while preserving alpha transparency and reducing file size locally.',
    category: 'images',
    accepts: { extensions: ['.png'], kinds: ['png'], mimes: ['image/png'] },
    keywords: ['png', 'webp', 'convert', 'transparency', 'optimize'],
    load: loadUi
  },
  {
    slug: 'webp-to-jpg',
    name: 'WebP to JPG Converter',
    shortDesc: 'Convert WebP images into universal JPG files with configurable quality and background color.',
    category: 'images',
    accepts: { extensions: ['.webp'], kinds: ['webp'], mimes: ['image/webp'] },
    keywords: ['webp', 'jpg', 'jpeg', 'convert'],
    load: loadUi
  },
  {
    slug: 'webp-to-png',
    name: 'WebP to PNG Converter',
    shortDesc: 'Convert WebP images into lossless PNG files while preserving transparency directly in your browser.',
    category: 'images',
    accepts: { extensions: ['.webp'], kinds: ['webp'], mimes: ['image/webp'] },
    keywords: ['webp', 'png', 'convert', 'transparency'],
    load: loadUi
  }
];

export default TOOLS;
