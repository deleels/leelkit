import type { CategoryId } from '../types/tool';

/**
 * The tool catalog as users see it.
 *
 * Every slug registered in a batch file (src/tools/<category>/batch-m*.ts) is a "mode".
 * A group joins modes that work on the same input into one tool with one page.
 * The tool page shows a tab for each mode, and each mode keeps its own URL
 * (/tools/<mode-slug>/), so old links open the right tab.
 *
 * - `slug` is the group's own slug. It must be one of its modes, and it names the tool.
 * - `modes` lists the member slugs in tab order.
 * - `category` overrides the category of the parent mode.
 * - A group whose parent mode's name is too narrow gets its own name and description under
 *   `toolGroups.<slug>` in each locale file (src/i18n/locales/*.json).
 *
 * A slug that is in no group is a tool on its own.
 */
export interface ToolGroupSpec {
  slug: string;
  modes: readonly string[];
  category?: CategoryId;
}

export const TOOL_GROUPS: readonly ToolGroupSpec[] = [
  // ---------------------------------------------------------------- Text
  {
    slug: 'case-converter',
    modes: [
      'case-converter',
      'uppercase',
      'lowercase',
      'title-case',
      'sentence-case',
      'camel-case',
      'pascal-case',
      'snake-case',
      'constant-case',
      'kebab-case',
      'dot-case',
      'path-case',
      'slug-generator'
    ]
  },
  {
    slug: 'fancy-text-generator',
    modes: [
      'fancy-text-generator',
      'bold-text-generator',
      'italic-text-generator',
      'cursive-text-generator',
      'bubble-text',
      'small-caps-text',
      'strikethrough-text',
      'upside-down-text',
      'fancy-to-plain-text'
    ]
  },
  {
    slug: 'text-analyzer',
    modes: [
      'text-analyzer',
      'word-counter',
      'character-counter',
      'sentence-counter',
      'paragraph-counter',
      'line-counter',
      'reading-time',
      'duplicate-word-finder',
      'repeated-phrase-finder',
      'whitespace-visualizer'
    ]
  },
  {
    slug: 'extract-emails',
    modes: [
      'extract-emails',
      'extract-urls',
      'extract-phone-numbers',
      'extract-numbers',
      'extract-hashtags',
      'extract-mentions',
      'markdown-link-extractor'
    ]
  },
  {
    slug: 'text-cleaner',
    modes: [
      'text-cleaner',
      'find-replace',
      'sort-lines',
      'remove-duplicate-lines',
      'remove-empty-lines',
      'remove-extra-spaces',
      'trim-whitespace',
      'reverse-lines',
      'shuffle-lines',
      'line-numbers',
      'smart-quotes',
      'strip-html-tags'
    ]
  },
  {
    slug: 'diff-checker',
    category: 'text',
    modes: ['diff-checker', 'text-diff', 'markdown-diff']
  },
  {
    slug: 'markdown-editor',
    modes: [
      'markdown-editor',
      'markdown-preview',
      'markdown-formatter',
      'markdown-toc',
      'markdown-to-html',
      'html-to-markdown'
    ]
  },

  // ----------------------------------------------------------- Developer
  {
    slug: 'base64',
    modes: [
      'base64',
      'base64-decode',
      'base32-encoder',
      'hex-encoder',
      'hex-decoder',
      'url-encoder',
      'url-decoder',
      'html-entities',
      'html-decode',
      'unicode-converter',
      'json-escape',
      'json-unescape',
      'rot13',
      'morse-code'
    ]
  },
  {
    slug: 'ascii-converter',
    modes: [
      'ascii-converter',
      'binary-converter',
      'octal-converter',
      'number-base-converter',
      'code-point-converter',
      'unicode-inspector',
      'ascii-table'
    ]
  },
  {
    slug: 'html-formatter',
    modes: [
      'html-formatter',
      'html-minifier',
      'css-formatter',
      'css-minifier',
      'sql-formatter',
      'sql-minifier',
      'xml-formatter',
      'xml-validator',
      'yaml-formatter'
    ]
  },
  {
    slug: 'sql-insert-generator',
    modes: ['sql-insert-generator', 'csv-to-sql', 'json-to-sql', 'sql-in-clause']
  },
  {
    slug: 'http-client',
    modes: [
      'http-client',
      'curl-generator',
      'curl-converter',
      'fetch-generator',
      'axios-generator',
      'httpie-generator'
    ]
  },
  {
    slug: 'http-status',
    modes: ['http-status', 'http-headers-reference', 'mime-lookup']
  },
  {
    slug: 'subnet-calculator',
    modes: [
      'subnet-calculator',
      'ipv6-calculator',
      'cidr-splitter',
      'ip-range-to-cidr',
      'ip-converter'
    ]
  },
  {
    slug: 'url-parser',
    modes: [
      'url-parser',
      'query-string-parser',
      'query-string-builder',
      'utm-builder',
      'utm-cleaner',
      'url-cleaner',
      'github-url-parser'
    ]
  },
  {
    slug: 'regex-tester',
    modes: [
      'regex-tester',
      'regex-match-extractor',
      'regex-splitter',
      'regex-escape',
      'regex-library'
    ]
  },
  {
    slug: 'git-commands',
    modes: ['git-commands', 'conventional-commit', 'git-branch-name', 'gitignore-generator']
  },
  {
    slug: 'semver-parser',
    modes: ['semver-parser', 'semver-calculator']
  },
  {
    slug: 'jwt-decoder',
    modes: ['jwt-decoder', 'jwt-generator', 'jwt-inspect']
  },
  {
    slug: 'hash-generator',
    modes: ['hash-generator', 'file-hash']
  },
  {
    slug: 'timestamp-converter',
    modes: ['timestamp-converter', 'unix-timestamp', 'iso-8601-formatter', 'relative-time']
  },
  {
    slug: 'html-playground',
    modes: ['html-playground', 'css-playground', 'javascript-playground']
  },
  {
    slug: 'mock-data-generator',
    modes: ['mock-data-generator', 'mock-json', 'mock-csv']
  },
  {
    slug: 'browser-info',
    modes: ['browser-info', 'user-agent']
  },

  // ---------------------------------------------------------------- Data
  {
    slug: 'json-studio',
    category: 'data',
    modes: [
      'json-studio',
      'json-formatter',
      'json-viewer',
      'json-validator',
      'json-minifier',
      'json-sort-keys',
      'json-flatten',
      'json-unflatten',
      'json-path',
      'json-schema',
      'json-diff',
      'json-to-csv',
      'json-to-typescript',
      'yaml-json'
    ]
  },
  {
    slug: 'csv-studio',
    modes: [
      'csv-studio',
      'csv-analyzer',
      'csv-validator',
      'csv-formatter',
      'csv-cleaner',
      'csv-duplicates',
      'csv-missing',
      'csv-sort-filter',
      'csv-merge-columns',
      'csv-split-column',
      'csv-delimiter-converter',
      'csv-to-json',
      'csv-to-tsv',
      'tsv-to-csv',
      'csv-chart'
    ]
  },
  {
    slug: 'statistics-calculator',
    category: 'data',
    modes: [
      'statistics-calculator',
      'average-calculator',
      'weighted-average',
      'standard-deviation',
      'percentile-calculator'
    ]
  },

  // -------------------------------------------------------------- Design
  {
    slug: 'color-tools',
    category: 'design',
    modes: [
      'color-tools',
      'palette-generator',
      'contrast-checker',
      'color-blindness-simulator',
      'random-color'
    ]
  },
  {
    slug: 'background-generator',
    modes: [
      'background-generator',
      'gradient-generator',
      'mesh-gradient-generator',
      'css-pattern-generator',
      'pattern-generator',
      'noise-texture-generator',
      'css-noise-generator',
      'css-blob-generator'
    ]
  },
  {
    slug: 'css-shadow',
    modes: [
      'css-shadow',
      'text-shadow-generator',
      'border-radius',
      'css-button-generator',
      'glassmorphism-generator',
      'neumorphism-generator',
      'neo-brutalism-generator'
    ]
  },
  {
    slug: 'px-to-rem',
    modes: [
      'px-to-rem',
      'viewport-calculator',
      'clamp-generator',
      'responsive-font-calculator',
      'type-scale',
      'spacing-calculator',
      'grid-calculator',
      'golden-ratio'
    ]
  },
  {
    slug: 'font-inspector',
    modes: ['font-inspector', 'font-pairing']
  },
  {
    slug: 'svg-tools',
    modes: ['svg-tools', 'svg-optimizer', 'svg-inspector', 'svg-to-png']
  },

  // --------------------------------------------------------------- Files
  {
    slug: 'zip-tool',
    modes: ['zip-tool', 'zip-browser', 'zip-create']
  },
  {
    slug: 'file-inspector',
    modes: [
      'file-inspector',
      'file-type-detector',
      'hex-viewer',
      'file-size-analyzer',
      'folder-inspector'
    ]
  },

  // -------------------------------------------------------------- Images
  {
    slug: 'image-convert',
    modes: [
      'image-convert',
      'png-to-jpg',
      'jpg-to-png',
      'png-to-webp',
      'jpg-to-webp',
      'webp-to-png',
      'webp-to-jpg',
      'avif-to-png',
      'avif-to-jpg',
      'bmp-to-png',
      'image-to-ico',
      'image-to-base64'
    ]
  },
  {
    slug: 'image-compress',
    modes: ['image-compress', 'image-optimizer']
  },
  {
    slug: 'image-transform',
    modes: [
      'image-transform',
      'image-resize',
      'image-crop',
      'circle-crop',
      'rounded-corners',
      'image-rotate',
      'image-flip'
    ]
  },
  {
    slug: 'batch-convert',
    modes: [
      'batch-convert',
      'batch-compress',
      'batch-resize',
      'batch-crop',
      'batch-rotate',
      'batch-images'
    ]
  },
  {
    slug: 'image-viewer',
    modes: ['image-viewer', 'image-dimensions']
  },
  {
    slug: 'image-metadata',
    category: 'images',
    modes: ['image-metadata', 'exif-viewer', 'remove-metadata', 'exif-remover']
  },
  {
    slug: 'image-combine',
    modes: [
      'image-combine',
      'screenshot-stitch-vertical',
      'screenshot-stitch-horizontal',
      'sprite-sheet-generator',
      'contact-sheet',
      'image-split'
    ]
  },
  {
    slug: 'gif-maker',
    category: 'images',
    modes: ['gif-maker', 'gif-maker-media', 'video-to-gif', 'gif-to-png', 'gif-frames']
  },
  {
    slug: 'image-effects',
    modes: [
      'image-effects',
      'image-filters',
      'grayscale-image',
      'sepia-filter',
      'invert-image',
      'blur-image',
      'sharpen-image',
      'hue-shift',
      'gamma-correction',
      'colorize-image',
      'duotone-generator',
      'posterize-image',
      'solarize-image',
      'threshold-image',
      'edge-detection',
      'emboss-image',
      'photo-to-sketch',
      'halftone-generator',
      'image-pixelate',
      'film-grain',
      'vignette-effect',
      'image-color-blindness'
    ]
  },
  {
    slug: 'remove-background',
    modes: [
      'remove-background',
      'remove-white-background',
      'green-screen-remover',
      'signature-extractor'
    ]
  },
  {
    slug: 'image-palette',
    modes: ['image-palette', 'color-extractor']
  },
  {
    slug: 'add-text-to-image',
    modes: ['add-text-to-image', 'add-caption', 'meme-generator', 'image-watermark']
  },
  {
    slug: 'favicon-generator',
    modes: ['favicon-generator', 'text-favicon', 'app-icon-generator']
  },
  {
    slug: 'screenshot-studio',
    modes: [
      'screenshot-studio',
      'browser-mockup',
      'macos-window-frame',
      'windows-window-frame',
      'phone-mockup',
      'laptop-mockup'
    ]
  },

  // --------------------------------------------------------------- Media
  {
    slug: 'audio-trimmer',
    modes: [
      'audio-trimmer',
      'audio-joiner',
      'audio-fade',
      'audio-volume',
      'normalize-audio',
      'audio-speed',
      'audio-tempo',
      'audio-pitch',
      'reverse-audio',
      'remove-silence',
      'stereo-to-mono'
    ]
  },
  {
    slug: 'audio-converter',
    modes: ['audio-converter', 'extract-audio']
  },
  {
    slug: 'audio-inspector',
    modes: ['audio-inspector', 'audio-waveform', 'audio-spectrogram']
  },
  {
    slug: 'tone-generator',
    modes: [
      'tone-generator',
      'noise-generator',
      'frequency-sweep',
      'binaural-beats',
      'dtmf-generator'
    ]
  },
  {
    slug: 'video-trim',
    modes: [
      'video-trim',
      'video-crop',
      'video-resize',
      'video-rotate',
      'video-speed',
      'video-compress',
      'mute-video'
    ]
  },
  {
    slug: 'video-inspector',
    modes: ['video-inspector', 'video-frames', 'video-thumbnails']
  },
  {
    slug: 'screen-recorder',
    modes: ['screen-recorder', 'webcam-recorder', 'webcam-photo', 'voice-recorder']
  },

  // ----------------------------------------------------------------- PDF
  {
    slug: 'pdf-organizer',
    modes: [
      'pdf-organizer',
      'pdf-reorder',
      'pdf-rotate',
      'pdf-delete-pages',
      'pdf-delete-blank',
      'pdf-extract',
      'pdf-extract-odd-even',
      'pdf-duplicate',
      'pdf-reverse'
    ]
  },
  {
    slug: 'pdf-merge',
    modes: ['pdf-merge', 'pdf-interleave']
  },
  {
    slug: 'pdf-resize',
    modes: ['pdf-resize', 'pdf-crop', 'pdf-margins', 'pdf-n-up', 'pdf-booklet']
  },
  {
    slug: 'pdf-to-images',
    modes: ['pdf-to-images', 'pdf-to-png', 'pdf-to-jpg', 'pdf-to-webp', 'pdf-screenshot', 'pdf-images']
  },
  {
    slug: 'pdf-to-text',
    modes: ['pdf-to-text', 'pdf-to-html']
  },
  {
    slug: 'docx-to-pdf',
    modes: [
      'docx-to-pdf',
      'pptx-to-pdf',
      'xlsx-to-pdf',
      'images-to-pdf',
      'text-to-pdf',
      'markdown-to-pdf',
      'html-to-pdf'
    ]
  },
  {
    slug: 'pdf-protect',
    modes: ['pdf-protect', 'pdf-unlock', 'pdf-change-password', 'pdf-restrict']
  },
  {
    slug: 'pdf-inspector',
    modes: [
      'pdf-inspector',
      'pdf-page-counter',
      'pdf-page-dimensions',
      'pdf-word-counter',
      'pdf-fonts',
      'pdf-color-space',
      'pdf-structure',
      'pdf-version',
      'pdf-size-analyzer',
      'pdf-attachments'
    ]
  },
  {
    slug: 'pdf-viewer',
    modes: ['pdf-viewer', 'pdf-presentation']
  },
  {
    slug: 'pdf-header-footer',
    modes: ['pdf-header-footer', 'pdf-page-numbers', 'pdf-bates', 'pdf-add-date', 'pdf-watermark']
  },
  {
    slug: 'pdf-editor',
    modes: ['pdf-editor', 'pdf-studio', 'pdf-annotate', 'pdf-sign', 'pdf-redact']
  },

  // ------------------------------------------------------------ Security
  {
    slug: 'encrypt-file',
    modes: ['encrypt-file', 'decrypt-file', 'encrypt-text', 'decrypt-text']
  },
  {
    slug: 'key-pair-generator',
    modes: ['key-pair-generator', 'rsa-key-generator', 'ssh-key-generator']
  },
  {
    slug: 'password-generator',
    modes: ['password-generator', 'passphrase-generator', 'pin-generator']
  },
  {
    slug: 'secret-generator',
    category: 'security',
    modes: [
      'secret-generator',
      'uuid-generator',
      'nanoid-generator',
      'random-string',
      'random-hex',
      'random-base64'
    ]
  },

  // -------------------------------------------------------------- Social
  {
    slug: 'social-image-maker',
    modes: [
      'social-image-maker',
      'social-image-resizer',
      'instagram-post-image',
      'instagram-story-image',
      'x-post-image',
      'x-header-image',
      'linkedin-post-image',
      'linkedin-banner-image',
      'youtube-thumbnail-image',
      'youtube-banner-image',
      'og-image-maker',
      'profile-picture-maker'
    ]
  },
  {
    slug: 'caption-formatter',
    modes: [
      'caption-formatter',
      'social-character-counter',
      'hashtag-formatter',
      'line-break-formatter',
      'thread-splitter'
    ]
  },

  // ----------------------------------------------------------- Utilities
  {
    slug: 'unit-converter',
    modes: [
      'unit-converter',
      'length-converter',
      'weight-converter',
      'temperature-converter',
      'area-converter',
      'volume-converter',
      'speed-converter',
      'bytes-converter'
    ]
  },
  {
    slug: 'resolution-calculator',
    modes: ['resolution-calculator', 'aspect-ratio', 'dpi-calculator']
  },
  {
    slug: 'number-to-words',
    modes: ['number-to-words', 'amount-in-words', 'roman-numerals']
  },
  {
    slug: 'percentage-calculator',
    modes: ['percentage-calculator', 'percentage-change', 'ratio-calculator', 'proportion-calculator']
  },
  {
    slug: 'scientific-calculator',
    modes: ['scientific-calculator', 'scientific-calculator-pro']
  },
  {
    slug: 'fraction-calculator',
    modes: [
      'fraction-calculator',
      'exponent-calculator',
      'logarithm-calculator',
      'factorial-calculator',
      'modulo-calculator',
      'gcd-lcm',
      'prime-checker',
      'quadratic-solver'
    ]
  },
  {
    slug: 'bmi-calculator',
    modes: ['bmi-calculator', 'calorie-calculator', 'pace-calculator']
  },
  {
    slug: 'loan-calculator',
    modes: ['loan-calculator', 'emi-calculator', 'mortgage-calculator', 'simple-interest']
  },
  {
    slug: 'compound-interest',
    modes: [
      'compound-interest',
      'sip-calculator',
      'cagr-calculator',
      'savings-goal',
      'inflation-calculator',
      'rule-of-72'
    ]
  },
  {
    slug: 'discount-calculator',
    modes: [
      'discount-calculator',
      'vat-calculator',
      'unit-price',
      'tip-calculator',
      'split-bill',
      'fuel-cost-calculator',
      'electricity-cost-calculator'
    ]
  },
  {
    slug: 'date-difference',
    modes: [
      'date-difference',
      'add-days',
      'working-days',
      'age-calculator',
      'week-number',
      'duration-calculator',
      'time-calculator'
    ]
  },
  {
    slug: 'timer',
    modes: ['timer', 'countdown-timer', 'stopwatch', 'pomodoro-timer']
  },
  {
    slug: 'timezone-converter',
    modes: ['timezone-converter', 'world-clock']
  },
  {
    slug: 'qr-generator',
    modes: ['qr-generator', 'wifi-qr', 'vcard-qr', 'qr-scanner']
  },
  {
    slug: 'barcode-generator',
    modes: ['barcode-generator', 'ean-barcode', 'upc-barcode']
  },
  {
    slug: 'random-number',
    modes: ['random-number', 'random-picker', 'random-name', 'dice-roller']
  },

  // ------------------------------------------------------------ Business
  {
    slug: 'invoice-generator',
    modes: [
      'invoice-generator',
      'invoice-hours',
      'proforma-invoice',
      'quote-generator',
      'receipt-generator',
      'bill-generator',
      'purchase-order',
      'credit-note',
      'packing-slip',
      'expense-report'
    ]
  },
  {
    slug: 'profit-margin',
    modes: [
      'profit-margin',
      'markup-calculator',
      'break-even-calculator',
      'revenue-calculator',
      'roi-calculator',
      'commission-calculator'
    ]
  },
  {
    slug: 'roas-calculator',
    modes: ['roas-calculator', 'cpc-calculator', 'cpm-calculator', 'ctr-calculator', 'conversion-rate']
  },
  {
    slug: 'salary-calculator',
    modes: ['salary-calculator', 'freelance-rate-calculator']
  }
];

const GROUP_BY_SLUG = new Map<string, ToolGroupSpec>(TOOL_GROUPS.map((group) => [group.slug, group]));

const GROUP_SLUG_BY_MODE = new Map<string, string>();
for (const group of TOOL_GROUPS) {
  for (const mode of group.modes) {
    GROUP_SLUG_BY_MODE.set(mode, group.slug);
  }
}

/** Returns the group spec whose own slug is `slug`, if any. */
export function getGroupSpec(slug: string): ToolGroupSpec | undefined {
  return GROUP_BY_SLUG.get(slug);
}

/** Returns the slug of the tool that contains `slug` as a mode, or `slug` itself when it is in no group. */
export function groupSlugOf(slug: string): string {
  return GROUP_SLUG_BY_MODE.get(slug) ?? slug;
}
