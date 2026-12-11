import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m5-1-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'area-converter',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['area', 'square meter', 'square foot', 'acre', 'hectare', 'converter'],
    load: loadUi
  },
  {
    slug: 'bytes-converter',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['bytes', 'bits', 'kb', 'mb', 'gb', 'tb', 'kib', 'mib', 'gib', 'tib', 'iec', 'si', 'storage'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'dpi-calculator',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['dpi', 'ppi', 'pixel density', 'screen', 'dot pitch', 'print size', 'display'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'length-converter',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['length', 'distance', 'meter', 'kilometer', 'inch', 'foot', 'yard', 'mile', 'nautical'],
    load: loadUi
  },
  {
    slug: 'number-base-converter',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['base', 'radix', 'binary', 'octal', 'decimal', 'hex', 'hexadecimal', 'base36', 'bigint'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'resolution-calculator',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['resolution', 'megapixels', 'aspect ratio', '4k', '1080p', 'print size', 'dpi', 'pixels'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'speed-converter',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['speed', 'velocity', 'km/h', 'mph', 'm/s', 'knot', 'mach', 'light speed'],
    load: loadUi
  },
  {
    slug: 'temperature-converter',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['temperature', 'celsius', 'fahrenheit', 'kelvin', 'rankine', 'reaumur', 'degrees'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'unit-converter',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['unit', 'converter', 'metric', 'imperial', 'length', 'weight', 'volume', 'area', 'speed', 'bytes'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'volume-converter',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['volume', 'liter', 'milliliter', 'gallon', 'quart', 'pint', 'cup', 'fluid ounce', 'cubic'],
    load: loadUi
  },
  {
    slug: 'weight-converter',
    category: 'utilities',
    milestone: 'M5.1',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['weight', 'mass', 'kilogram', 'gram', 'pound', 'ounce', 'stone', 'tonne', 'carat'],
    load: loadUi
  }
];

export default TOOLS;
