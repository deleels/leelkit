import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m7-1-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'background-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['background', 'css', 'gradient', 'pattern', 'noise', 'layers', 'png'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'border-radius',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['border-radius', 'corners', 'fancy', '8-point', 'blob', 'css'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'clamp-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['clamp', 'fluid', 'typography', 'responsive', 'vw', 'rem', 'css'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'color-blindness-simulator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['color blindness', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia', 'cvd', 'accessibility'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'color-tools',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['color', 'hex', 'rgb', 'hsl', 'hsv', 'oklch', 'cmyk', 'converter', 'mixer'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'contrast-checker',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['contrast', 'wcag', 'aa', 'aaa', 'luminance', 'accessibility', 'a11y'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'css-blob-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['blob', 'organic', 'svg', 'clip-path', 'css', 'shape'],
    load: loadUi
  },
  {
    slug: 'css-button-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['button', 'css', 'ui', 'hover', 'gradient', 'shadow'],
    load: loadUi
  },
  {
    slug: 'css-noise-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['noise', 'grain', 'feturbulence', 'svg', 'css', 'overlay'],
    load: loadUi
  },
  {
    slug: 'css-pattern-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['pattern', 'css', 'dots', 'grid', 'stripes', 'checkerboard', 'background'],
    load: loadUi
  },
  {
    slug: 'css-shadow',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['box-shadow', 'shadow', 'layers', 'elevation', 'css'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'font-inspector',
    category: 'design',
    milestone: 'M7.1',
    accepts: { extensions: ['.ttf', '.otf', '.woff', '.ttc'], kinds: ['binary'], mimes: ['font/ttf', 'font/otf', 'font/woff', 'application/font-woff'] },
    keywords: ['font', 'ttf', 'otf', 'woff', 'sfnt', 'opentype', 'tables', 'inspector'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'font-pairing',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['font', 'pairing', 'typography', 'heading', 'body', 'stack'],
    load: loadUi
  },
  {
    slug: 'glassmorphism-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['glassmorphism', 'backdrop-filter', 'blur', 'frosted glass', 'css'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'golden-ratio',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['golden ratio', 'phi', '1.618', 'proportion', 'layout', 'design'],
    load: loadUi
  },
  {
    slug: 'gradient-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['gradient', 'linear', 'radial', 'conic', 'css', 'stops', 'png'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'grid-calculator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['grid', 'columns', 'gutter', 'margin', 'layout', 'css grid'],
    load: loadUi
  },
  {
    slug: 'mesh-gradient-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['mesh gradient', 'radial', 'blur', 'css', 'svg', 'png'],
    load: loadUi
  },
  {
    slug: 'neo-brutalism-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['neo-brutalism', 'neubrutalism', 'hard shadow', 'border', 'css'],
    load: loadUi
  },
  {
    slug: 'neumorphism-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['neumorphism', 'soft ui', 'emboss', 'inset', 'css'],
    load: loadUi
  },
  {
    slug: 'noise-texture-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['noise', 'texture', 'grain', 'canvas', 'png', 'background'],
    load: loadUi
  },
  {
    slug: 'palette-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['palette', 'harmony', 'analogous', 'complementary', 'triadic', 'shades', 'color'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pattern-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['pattern', 'svg', 'tile', 'seamless', 'waves', 'hexagons', 'png'],
    load: loadUi
  },
  {
    slug: 'px-to-rem',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['px', 'rem', 'em', 'pt', 'converter', 'typography', 'css'],
    load: loadUi
  },
  {
    slug: 'responsive-font-calculator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['responsive', 'font', 'typography', 'breakpoints', 'clamp', 'scale'],
    load: loadUi
  },
  {
    slug: 'spacing-calculator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['spacing', 'scale', 'tokens', '4px', '8px', 'design system', 'css'],
    load: loadUi
  },
  {
    slug: 'svg-inspector',
    category: 'design',
    milestone: 'M7.1',
    accepts: { extensions: ['.svg'], kinds: ['svg'], mimes: ['image/svg+xml'] },
    keywords: ['svg', 'inspector', 'dompurify', 'viewbox', 'paths', 'audit'],
    load: loadUi
  },
  {
    slug: 'svg-optimizer',
    category: 'design',
    milestone: 'M7.1',
    accepts: { extensions: ['.svg'], kinds: ['svg'], mimes: ['image/svg+xml'] },
    keywords: ['svg', 'optimizer', 'minify', 'compress', 'clean', 'precision'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'svg-to-png',
    category: 'design',
    milestone: 'M7.1',
    accepts: { extensions: ['.svg'], kinds: ['svg'], mimes: ['image/svg+xml'] },
    keywords: ['svg', 'png', 'rasterize', 'export', 'canvas', 'converter'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'svg-tools',
    category: 'design',
    milestone: 'M7.1',
    accepts: { extensions: ['.svg'], kinds: ['svg'], mimes: ['image/svg+xml'] },
    keywords: ['svg', 'tools', 'data uri', 'jsx', 'optimize', 'sanitize', 'png'],
    load: loadUi
  },
  {
    slug: 'text-shadow-generator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['text-shadow', 'shadow', 'typography', 'neon', 'css'],
    load: loadUi
  },
  {
    slug: 'type-scale',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['type scale', 'modular scale', 'typography', 'ratio', 'css'],
    load: loadUi
  },
  {
    slug: 'viewport-calculator',
    category: 'design',
    milestone: 'M7.1',
    keywords: ['viewport', 'vw', 'vh', 'vmin', 'vmax', 'px', 'responsive'],
    load: loadUi
  }
];

export default TOOLS;
