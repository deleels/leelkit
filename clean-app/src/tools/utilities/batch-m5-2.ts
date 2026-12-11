import type { ToolDefinition } from '../../types/tool';

const loadUiA = () => import('./batch-m5-2-ui-a');
const loadUiB = () => import('./batch-m5-2-ui-b');

const TEXT_ACCEPT = { extensions: ['.txt', '.csv'], mimes: ['text/plain', 'text/csv'] };

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'aspect-ratio',
    category: 'utilities',
    milestone: 'M5.2',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['aspect ratio', '16:9', '4:3', 'screen', 'video', 'scale', 'dimensions'],
    load: loadUiA
  },
  {
    slug: 'average-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    accepts: { ...TEXT_ACCEPT, kinds: ['text', 'csv'] },
    keywords: ['average', 'mean', 'median', 'mode', 'geometric', 'harmonic', 'std dev', 'statistics'],
    load: loadUiB
  },
  {
    slug: 'bmi-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['bmi', 'body mass index', 'weight', 'height', 'health', 'fitness', 'ponderal'],
    featured: true,
    load: loadUiA
  },
  {
    slug: 'calorie-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['calorie', 'bmr', 'tdee', 'mifflin', 'macros', 'nutrition', 'weight loss', 'fitness'],
    load: loadUiA
  },
  {
    slug: 'exponent-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['exponent', 'power', 'base', 'scientific notation', 'reciprocal', 'square', 'cube'],
    load: loadUiB
  },
  {
    slug: 'factorial-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['factorial', 'bigint', 'permutations', 'combinatorics', 'trailing zeros', 'double factorial'],
    load: loadUiB
  },
  {
    slug: 'fraction-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['fraction', 'mixed number', 'simplify', 'numerator', 'denominator', 'rational'],
    featured: true,
    load: loadUiB
  },
  {
    slug: 'gcd-lcm',
    category: 'utilities',
    milestone: 'M5.2',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['gcd', 'lcm', 'greatest common divisor', 'least common multiple', 'euclidean', 'coprime'],
    load: loadUiB
  },
  {
    slug: 'logarithm-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['logarithm', 'log', 'ln', 'log10', 'log2', 'antilog', 'natural log', 'base'],
    load: loadUiB
  },
  {
    slug: 'modulo-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['modulo', 'mod', 'remainder', 'euclidean', 'divisibility', 'modular inverse'],
    load: loadUiB
  },
  {
    slug: 'number-to-words',
    category: 'utilities',
    milestone: 'M5.2',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['number to words', 'spelling', 'cardinal', 'ordinal', 'english', 'large numbers'],
    load: loadUiB
  },
  {
    slug: 'pace-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['pace', 'running', 'marathon', '5k', '10k', 'min/km', 'min/mi', 'speed', 'splits'],
    load: loadUiA
  },
  {
    slug: 'percentage-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['percentage', 'percent', 'percent of', 'ratio', 'math'],
    featured: true,
    load: loadUiA
  },
  {
    slug: 'percentage-change',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['percentage change', 'increase', 'decrease', 'delta', 'growth', 'difference'],
    load: loadUiA
  },
  {
    slug: 'prime-checker',
    category: 'utilities',
    milestone: 'M5.2',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['prime', 'factorization', 'composite', 'divisors', 'next prime', 'number theory'],
    load: loadUiB
  },
  {
    slug: 'proportion-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['proportion', 'cross multiply', 'rule of three', 'ratio', 'solve'],
    load: loadUiA
  },
  {
    slug: 'quadratic-solver',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['quadratic', 'equation', 'roots', 'discriminant', 'complex', 'parabola', 'vertex'],
    featured: true,
    load: loadUiB
  },
  {
    slug: 'ratio-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['ratio', 'simplify', 'split', 'equivalent', 'scale'],
    load: loadUiA
  },
  {
    slug: 'roman-numerals',
    category: 'utilities',
    milestone: 'M5.2',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['roman numerals', 'arabic', 'converter', 'canonical', 'extended', 'ancient'],
    load: loadUiB
  },
  {
    slug: 'scientific-calculator',
    category: 'utilities',
    milestone: 'M5.2',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['scientific', 'calculator', 'trig', 'sin', 'cos', 'tan', 'deg', 'rad', 'expression'],
    featured: true,
    load: loadUiA
  },
  {
    slug: 'scientific-calculator-pro',
    category: 'utilities',
    milestone: 'M5.2',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['scientific', 'pro', 'history tape', 'memory', 'hyperbolic', 'ncr', 'npr', 'trig'],
    featured: true,
    load: loadUiA
  },
  {
    slug: 'weighted-average',
    category: 'utilities',
    milestone: 'M5.2',
    keywords: ['weighted average', 'gpa', 'grades', 'weighted mean', 'weights', 'statistics'],
    load: loadUiB
  }
];

export default TOOLS;
