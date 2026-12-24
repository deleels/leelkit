import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m8-1-ui');

const IMG_ALL_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.bmp', '.gif', '.svg', '.ico'];
const IMG_ALL_KINDS = ['png', 'jpeg', 'webp', 'avif', 'bmp', 'gif', 'svg', 'ico'] as const;

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'avif-to-jpg',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: ['.avif'], kinds: ['avif'], mimes: ['image/avif'] },
    keywords: ['avif', 'jpg', 'jpeg', 'convert', 'image', 'export'],
    load: loadUi
  },
  {
    slug: 'avif-to-png',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: ['.avif'], kinds: ['avif'], mimes: ['image/avif'] },
    keywords: ['avif', 'png', 'convert', 'lossless', 'transparency'],
    load: loadUi
  },
  {
    slug: 'batch-compress',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'compress', 'optimize', 'quantize', 'upng', 'zip', 'images'],
    load: loadUi
  },
  {
    slug: 'batch-convert',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'convert', 'png', 'jpg', 'webp', 'avif', 'zip', 'images'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'batch-crop',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'crop', 'aspect', 'trim', 'zip', 'images'],
    load: loadUi
  },
  {
    slug: 'batch-resize',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'resize', 'scale', 'dimensions', 'zip', 'images'],
    load: loadUi
  },
  {
    slug: 'batch-rotate',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'], multiple: true },
    keywords: ['batch', 'rotate', 'flip', 'orientation', 'zip', 'images'],
    load: loadUi
  },
  {
    slug: 'bmp-to-png',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: ['.bmp'], kinds: ['bmp'], mimes: ['image/bmp'] },
    keywords: ['bmp', 'bitmap', 'png', 'convert', 'lossless'],
    load: loadUi
  },
  {
    slug: 'image-compress',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['compress', 'shrink', 'optimize', 'size', 'quality', 'png', 'jpg', 'webp'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-convert',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['convert', 'format', 'png', 'jpg', 'webp', 'avif'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-crop',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['crop', 'trim', 'cut', 'aspect ratio', 'selection'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-flip',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['flip', 'mirror', 'horizontal', 'vertical', 'reflect'],
    load: loadUi
  },
  {
    slug: 'image-optimizer',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['optimizer', 'quantize', 'compress', 'web', 'upng', 'webp'],
    load: loadUi
  },
  {
    slug: 'image-resize',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['resize', 'scale', 'width', 'height', 'percent', 'fit'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-rotate',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['rotate', 'angle', '90', '180', '270', 'degrees'],
    load: loadUi
  },
  {
    slug: 'image-transform',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: IMG_ALL_EXTS, kinds: [...IMG_ALL_KINDS], mimes: ['image/*'] },
    keywords: ['transform', 'resize', 'crop', 'rotate', 'flip', 'studio'],
    load: loadUi
  },
  {
    slug: 'jpg-to-png',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: ['.jpg', '.jpeg'], kinds: ['jpeg'], mimes: ['image/jpeg'] },
    keywords: ['jpg', 'jpeg', 'png', 'convert', 'lossless'],
    load: loadUi
  },
  {
    slug: 'jpg-to-webp',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: ['.jpg', '.jpeg'], kinds: ['jpeg'], mimes: ['image/jpeg'] },
    keywords: ['jpg', 'jpeg', 'webp', 'convert', 'smaller'],
    load: loadUi
  },
  {
    slug: 'png-to-jpg',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: ['.png'], kinds: ['png'], mimes: ['image/png'] },
    keywords: ['png', 'jpg', 'jpeg', 'convert', 'background'],
    load: loadUi
  },
  {
    slug: 'png-to-webp',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: ['.png'], kinds: ['png'], mimes: ['image/png'] },
    keywords: ['png', 'webp', 'convert', 'transparency', 'optimize'],
    load: loadUi
  },
  {
    slug: 'webp-to-jpg',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: ['.webp'], kinds: ['webp'], mimes: ['image/webp'] },
    keywords: ['webp', 'jpg', 'jpeg', 'convert'],
    load: loadUi
  },
  {
    slug: 'webp-to-png',
    category: 'images',
    milestone: 'M8.1',
    accepts: { extensions: ['.webp'], kinds: ['webp'], mimes: ['image/webp'] },
    keywords: ['webp', 'png', 'convert', 'transparency'],
    load: loadUi
  }
];

export default TOOLS;
