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
    slug: 'add-caption',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['caption', 'subtitle', 'bar', 'image', 'photo', 'label', 'png'],
    load: loadUi
  },
  {
    slug: 'add-text-to-image',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['text', 'overlay', 'annotate', 'typography', 'badge', 'image'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'app-icon-generator',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['app icon', 'pwa', 'ios', 'android', 'manifest', 'zip', 'ico'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'browser-mockup',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['browser', 'mockup', 'screenshot', 'chrome', 'url', 'frame'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'contact-sheet',
    category: 'images',
    milestone: 'M8.3',
    accepts: MULTI_IMAGE,
    keywords: ['contact sheet', 'grid', 'thumbnails', 'collage', 'gallery', 'batch'],
    load: loadUi
  },
  {
    slug: 'favicon-generator',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['favicon', 'ico', 'png', 'apple-touch-icon', 'manifest', 'zip'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-border',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['border', 'frame', 'polaroid', 'matte', 'padding', 'rounded'],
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
    slug: 'image-compare',
    category: 'images',
    milestone: 'M8.3',
    accepts: MULTI_IMAGE,
    keywords: ['compare', 'diff', 'before', 'after', 'slider', 'split'],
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
    slug: 'image-to-ascii',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['ascii', 'art', 'text', 'monospace', 'characters', 'convert'],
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
    slug: 'laptop-mockup',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['laptop', 'macbook', 'device', 'mockup', 'frame', 'screenshot'],
    load: loadUi
  },
  {
    slug: 'macos-window-frame',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['macos', 'window', 'traffic lights', 'titlebar', 'screenshot', 'frame'],
    load: loadUi
  },
  {
    slug: 'meme-generator',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['meme', 'caption', 'impact', 'top text', 'bottom text', 'funny'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'phone-mockup',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['phone', 'iphone', 'mobile', 'device', 'mockup', 'screenshot'],
    load: loadUi
  },
  {
    slug: 'photo-editor',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['photo editor', 'brightness', 'contrast', 'crop', 'rotate', 'brush', 'undo'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'placeholder-image',
    category: 'images',
    milestone: 'M8.3',
    keywords: ['placeholder', 'dummy', 'wireframe', 'svg', 'png', 'dimensions'],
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
  {
    slug: 'screenshot-studio',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['screenshot studio', 'gradient', 'shadow', 'rounded', 'beautify'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'text-favicon',
    category: 'images',
    milestone: 'M8.3',
    keywords: ['text favicon', 'emoji', 'monogram', 'svg', 'ico', 'png'],
    load: loadUi
  },
  {
    slug: 'windows-window-frame',
    category: 'images',
    milestone: 'M8.3',
    accepts: SINGLE_IMAGE,
    keywords: ['windows', 'window', 'frame', 'desktop', 'screenshot', 'chrome'],
    load: loadUi
  }
];

export default TOOLS;
