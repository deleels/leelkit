import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m8-2-ui');

const IMAGE_ACCEPTS: FileAcceptSpec = {
  extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif'],
  kinds: ['png', 'jpeg', 'webp', 'gif', 'bmp', 'avif'],
  mimes: ['image/*']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'blur-image',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['blur', 'gaussian', 'box blur', 'soften', 'smooth', 'privacy'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'color-extractor',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['color', 'extract', 'dominant', 'kmeans', 'hex', 'rgb', 'palette'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'colorize-image',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['colorize', 'tint', 'hue', 'monochrome', 'toning'],
    load: loadUi
  },
  {
    slug: 'duotone-generator',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['duotone', 'gradient map', 'two tone', 'shadow', 'highlight', 'spotify'],
    load: loadUi
  },
  {
    slug: 'edge-detection',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['edge', 'sobel', 'outline', 'contour', 'gradient', 'convolution'],
    load: loadUi
  },
  {
    slug: 'emboss-image',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['emboss', 'relief', '3d', 'bevel', 'kernel', 'convolution'],
    load: loadUi
  },
  {
    slug: 'film-grain',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['film', 'grain', 'noise', 'analog', 'retro', 'texture'],
    load: loadUi
  },
  {
    slug: 'gamma-correction',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['gamma', 'exposure', 'midtones', 'lut', 'brightness'],
    load: loadUi
  },
  {
    slug: 'grayscale-image',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['grayscale', 'black and white', 'monochrome', 'desaturate', 'luminance'],
    load: loadUi
  },
  {
    slug: 'green-screen-remover',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['green screen', 'chroma key', 'transparent', 'png', 'spill', 'background'],
    load: loadUi
  },
  {
    slug: 'halftone-generator',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['halftone', 'dots', 'screen', 'print', 'comic', 'cmyk', 'pop art'],
    load: loadUi
  },
  {
    slug: 'hue-shift',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['hue', 'saturation', 'lightness', 'hsl', 'color shift', 'rotate'],
    load: loadUi
  },
  {
    slug: 'image-color-blindness',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['color blindness', 'accessibility', 'protanopia', 'deuteranopia', 'tritanopia', 'a11y'],
    load: loadUi
  },
  {
    slug: 'image-effects',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['effects', 'adjust', 'brightness', 'contrast', 'saturation', 'vignette', 'sharpen'],
    load: loadUi
  },
  {
    slug: 'image-filters',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['filters', 'presets', 'noir', 'vintage', 'vivid', 'cyberpunk', 'photo'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'image-palette',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['palette', 'swatches', 'median cut', 'css', 'json', 'colors'],
    load: loadUi
  },
  {
    slug: 'image-pixelate',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['pixelate', 'mosaic', 'censor', 'blocks', 'retro'],
    load: loadUi
  },
  {
    slug: 'invert-image',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['invert', 'negative', 'reverse colors', 'photo negative'],
    load: loadUi
  },
  {
    slug: 'photo-to-sketch',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['sketch', 'pencil', 'drawing', 'line art', 'color dodge'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pixel-art-maker',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['pixel art', '8-bit', 'retro', 'quantize', 'dither', 'palette', 'sprite'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'posterize-image',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['posterize', 'levels', 'quantize', 'bands', 'pop art'],
    load: loadUi
  },
  {
    slug: 'remove-background',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['remove background', 'transparent', 'cutout', 'flood fill', 'alpha', 'png'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'remove-white-background',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['white background', 'transparent', 'logo', 'product', 'png', 'cutout'],
    load: loadUi
  },
  {
    slug: 'sepia-filter',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['sepia', 'vintage', 'warm', 'retro', 'antique'],
    load: loadUi
  },
  {
    slug: 'sharpen-image',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['sharpen', 'crisp', 'kernel', 'convolution', 'clarity'],
    load: loadUi
  },
  {
    slug: 'signature-extractor',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['signature', 'handwriting', 'scan', 'transparent', 'png', 'ink'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'solarize-image',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['solarize', 'sabattier', 'darkroom', 'threshold', 'invert'],
    load: loadUi
  },
  {
    slug: 'threshold-image',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['threshold', 'otsu', 'binary', 'adaptive', 'black and white', 'stencil'],
    load: loadUi
  },
  {
    slug: 'vignette-effect',
    category: 'images',
    milestone: 'M8.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['vignette', 'edge darken', 'radial', 'focus', 'frame'],
    load: loadUi
  }
];

export default TOOLS;
