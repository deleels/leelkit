import type { CategoryId } from '../types/tool';

/**
 * The tool catalog as users see it.
 *
 * Every slug registered in a batch file (src/tools/<category>/batch-m*.ts) is a "mode".
 * A tool joins modes into one page with one name. Its modes are split into sections:
 *
 * - The tool page shows a tab for each section, and a picker for the modes inside the open section.
 * - Section names are under `toolSections.<tool slug>.<section>` in each locale file.
 * - The tool's `slug` must be one of its modes. Its name and description are under
 *   `toolGroups.<slug>` in each locale file, or else they come from that mode.
 *
 * PRESETS lists the modes that do nothing another mode cannot do. PNG to JPG is the image
 * converter with JPG selected, and some presets are older screens for the same job. The tool page
 * does not list presets. Their URLs still work, and search still finds them.
 *
 * Every registered slug must be in a section or in PRESETS. `npm run check:progress` checks this.
 */
export interface ToolGroupSpec {
  slug: string;
  category: CategoryId;
  sections: Readonly<Record<string, readonly string[]>>;
}

export const TOOL_GROUPS: readonly ToolGroupSpec[] = [
  // Images
  {
    slug: 'image-convert',
    category: 'images',
    sections: {
      convert: ['image-convert', 'image-to-ico', 'image-to-base64'],
      compress: ['image-compress'],
      batch: ['batch-convert', 'batch-compress', 'batch-resize', 'batch-crop', 'batch-rotate']
    }
  },
  {
    slug: 'image-transform',
    category: 'images',
    sections: {
      resize: ['image-transform', 'circle-crop', 'rounded-corners', 'image-border'],
      adjust: ['photo-editor'],
      effects: [
        'image-effects', 'image-filters', 'grayscale-image', 'sepia-filter', 'invert-image',
        'blur-image', 'sharpen-image', 'hue-shift', 'gamma-correction', 'colorize-image',
        'duotone-generator', 'posterize-image', 'solarize-image', 'threshold-image', 'edge-detection',
        'emboss-image', 'photo-to-sketch', 'halftone-generator', 'image-pixelate', 'film-grain',
        'vignette-effect', 'image-color-blindness'
      ],
      background: ['remove-background', 'remove-white-background', 'green-screen-remover', 'signature-extractor'],
      text: ['add-text-to-image', 'add-caption', 'meme-generator', 'image-watermark'],
      redact: ['image-redact']
    }
  },
  {
    slug: 'image-combine',
    category: 'images',
    sections: {
      combine: ['image-combine', 'sprite-sheet-generator'],
      split: ['image-split'],
      compare: ['image-compare']
    }
  },
  {
    slug: 'image-metadata',
    category: 'images',
    sections: {
      metadata: ['image-metadata', 'remove-metadata'],
      view: ['image-viewer', 'image-dimensions'],
      colors: ['image-palette']
    }
  },
  {
    slug: 'gif-maker',
    category: 'images',
    sections: {
      gif: ['gif-maker', 'video-to-gif', 'gif-to-png']
    }
  },
  {
    slug: 'screenshot-studio',
    category: 'images',
    sections: {
      frames: ['screenshot-studio'],
      code: ['code-to-image']
    }
  },
  {
    slug: 'favicon-generator',
    category: 'images',
    sections: {
      icons: ['favicon-generator', 'app-icon-generator', 'text-favicon'],
      placeholder: ['placeholder-image'],
      pixel: ['pixel-art-maker'],
      ascii: ['image-to-ascii']
    }
  },
  {
    slug: 'social-image-maker',
    category: 'images',
    sections: {
      images: ['social-image-maker', 'og-image-maker', 'profile-picture-maker', 'social-image-resizer'],
      captions: [
        'caption-formatter', 'social-character-counter', 'hashtag-formatter', 'line-break-formatter',
        'thread-splitter'
      ]
    }
  },
  // PDF
  {
    slug: 'pdf-compress',
    category: 'pdf',
    sections: {
      compress: ['pdf-compress']
    }
  },
  {
    slug: 'pdf-organizer',
    category: 'pdf',
    sections: {
      pages: [
        'pdf-organizer', 'pdf-rotate', 'pdf-delete-pages', 'pdf-delete-blank', 'pdf-extract',
        'pdf-extract-odd-even', 'pdf-duplicate', 'pdf-reverse'
      ],
      merge: ['pdf-merge', 'pdf-interleave'],
      split: ['pdf-split'],
      layout: ['pdf-resize', 'pdf-crop', 'pdf-margins', 'pdf-n-up', 'pdf-booklet']
    }
  },
  {
    slug: 'pdf-editor',
    category: 'pdf',
    sections: {
      edit: ['pdf-editor'],
      sign: ['pdf-sign'],
      redact: ['pdf-redact'],
      stamps: ['pdf-header-footer', 'pdf-page-numbers', 'pdf-bates', 'pdf-add-date', 'pdf-watermark'],
      flatten: ['pdf-flatten']
    }
  },
  {
    slug: 'docx-to-pdf',
    category: 'pdf',
    sections: {
      to: [
        'docx-to-pdf', 'pptx-to-pdf', 'xlsx-to-pdf', 'images-to-pdf', 'text-to-pdf', 'markdown-to-pdf',
        'html-to-pdf'
      ]
    }
  },
  {
    slug: 'pdf-to-images',
    category: 'pdf',
    sections: {
      images: ['pdf-to-images', 'pdf-screenshot', 'pdf-images'],
      text: ['pdf-to-text', 'pdf-to-html']
    }
  },
  {
    slug: 'pdf-protect',
    category: 'pdf',
    sections: {
      password: ['pdf-protect', 'pdf-unlock', 'pdf-change-password', 'pdf-restrict'],
      metadata: ['pdf-remove-metadata']
    }
  },
  {
    slug: 'pdf-viewer',
    category: 'pdf',
    sections: {
      view: ['pdf-viewer', 'pdf-presentation'],
      inspect: [
        'pdf-inspector', 'pdf-page-counter', 'pdf-page-dimensions', 'pdf-word-counter', 'pdf-fonts',
        'pdf-color-space', 'pdf-structure', 'pdf-version', 'pdf-size-analyzer', 'pdf-attachments'
      ],
      compare: ['pdf-compare']
    }
  },
  // Audio and video
  {
    slug: 'audio-trimmer',
    category: 'media',
    sections: {
      edit: [
        'audio-trimmer', 'audio-joiner', 'audio-fade', 'audio-volume', 'normalize-audio',
        'audio-speed', 'audio-tempo', 'audio-pitch', 'reverse-audio', 'remove-silence',
        'stereo-to-mono'
      ],
      convert: ['audio-converter', 'extract-audio'],
      inspect: ['audio-inspector', 'audio-waveform', 'audio-spectrogram']
    }
  },
  {
    slug: 'video-trim',
    category: 'media',
    sections: {
      edit: [
        'video-trim', 'video-crop', 'video-resize', 'video-rotate', 'video-speed', 'video-compress',
        'mute-video'
      ],
      convert: ['video-converter'],
      inspect: ['video-inspector', 'video-frames', 'video-thumbnails']
    }
  },
  {
    slug: 'screen-recorder',
    category: 'media',
    sections: {
      record: ['screen-recorder', 'webcam-recorder', 'webcam-photo', 'voice-recorder']
    }
  },
  {
    slug: 'tone-generator',
    category: 'media',
    sections: {
      sounds: ['tone-generator', 'noise-generator', 'frequency-sweep', 'binaural-beats', 'dtmf-generator'],
      metronome: ['metronome']
    }
  },
  // Text and data
  {
    slug: 'text-cleaner',
    category: 'text',
    sections: {
      clean: [
        'text-cleaner', 'find-replace', 'sort-lines', 'remove-duplicate-lines', 'reverse-lines',
        'shuffle-lines', 'line-numbers', 'smart-quotes', 'strip-html-tags'
      ],
      case: ['case-converter', 'slug-generator'],
      count: [
        'text-analyzer', 'reading-time', 'duplicate-word-finder', 'repeated-phrase-finder',
        'whitespace-visualizer'
      ],
      extract: [
        'extract-emails', 'extract-urls', 'extract-phone-numbers', 'extract-numbers',
        'extract-hashtags', 'extract-mentions', 'markdown-link-extractor'
      ],
      compare: ['diff-checker', 'markdown-diff'],
      redact: ['text-redactor'],
      generate: [
        'fancy-text-generator', 'bold-text-generator', 'italic-text-generator',
        'cursive-text-generator', 'bubble-text', 'small-caps-text', 'strikethrough-text',
        'upside-down-text', 'fancy-to-plain-text', 'lorem-ipsum'
      ]
    }
  },
  {
    slug: 'markdown-editor',
    category: 'text',
    sections: {
      markdown: ['markdown-editor', 'markdown-formatter', 'markdown-toc', 'markdown-to-html', 'html-to-markdown']
    }
  },
  {
    slug: 'latex-editor',
    category: 'text',
    sections: {
      latex: ['latex-editor']
    }
  },
  {
    slug: 'json-studio',
    category: 'text',
    sections: {
      json: [
        'json-studio', 'json-validator', 'json-flatten', 'json-unflatten', 'json-path', 'json-schema',
        'json-diff', 'json-to-csv', 'json-to-typescript', 'yaml-json'
      ]
    }
  },
  {
    slug: 'csv-studio',
    category: 'text',
    sections: {
      csv: [
        'csv-studio', 'csv-analyzer', 'csv-validator', 'csv-formatter', 'csv-cleaner',
        'csv-duplicates', 'csv-missing', 'csv-sort-filter', 'csv-merge-columns', 'csv-split-column',
        'csv-delimiter-converter', 'csv-to-json', 'csv-chart'
      ]
    }
  },
  // Developer
  {
    slug: 'base64',
    category: 'developer',
    sections: {
      encode: [
        'base64', 'base32-encoder', 'hex-encoder', 'url-encoder', 'html-entities', 'unicode-converter',
        'json-escape', 'json-unescape', 'rot13', 'morse-code'
      ],
      codes: [
        'ascii-converter', 'binary-converter', 'octal-converter', 'number-base-converter',
        'code-point-converter', 'unicode-inspector', 'ascii-table'
      ]
    }
  },
  {
    slug: 'html-formatter',
    category: 'developer',
    sections: {
      format: [
        'html-formatter', 'html-minifier', 'css-formatter', 'css-minifier', 'sql-formatter',
        'sql-minifier', 'xml-formatter', 'xml-validator', 'yaml-formatter'
      ],
      playground: ['html-playground', 'css-playground', 'javascript-playground'],
      sql: ['sql-insert-generator', 'csv-to-sql', 'json-to-sql', 'sql-in-clause'],
      mock: ['mock-data-generator', 'mock-csv']
    }
  },
  {
    slug: 'http-client',
    category: 'developer',
    sections: {
      request: [
        'http-client', 'curl-generator', 'curl-converter', 'fetch-generator', 'axios-generator',
        'httpie-generator'
      ],
      url: [
        'url-parser', 'query-string-parser', 'query-string-builder', 'utm-builder', 'url-cleaner',
        'github-url-parser'
      ],
      ip: ['subnet-calculator', 'ipv6-calculator', 'cidr-splitter', 'ip-range-to-cidr', 'ip-converter'],
      reference: ['http-status', 'http-headers-reference', 'mime-lookup'],
      browser: ['browser-info', 'user-agent']
    }
  },
  {
    slug: 'jwt-decoder',
    category: 'developer',
    sections: {
      jwt: ['jwt-decoder', 'jwt-generator', 'jwt-inspect'],
      hash: ['hash-generator', 'file-hash']
    }
  },
  {
    slug: 'regex-tester',
    category: 'developer',
    sections: {
      regex: ['regex-tester', 'regex-match-extractor', 'regex-splitter', 'regex-escape', 'regex-library']
    }
  },
  {
    slug: 'git-commands',
    category: 'developer',
    sections: {
      git: ['git-commands', 'conventional-commit', 'git-branch-name', 'gitignore-generator'],
      semver: ['semver-parser', 'semver-calculator'],
      cron: ['cron-helper'],
      chmod: ['chmod-calculator']
    }
  },
  // Design
  {
    slug: 'color-tools',
    category: 'design',
    sections: {
      colors: [
        'color-tools', 'palette-generator', 'contrast-checker', 'color-blindness-simulator',
        'random-color'
      ]
    }
  },
  {
    slug: 'css-shadow',
    category: 'design',
    sections: {
      effects: [
        'css-shadow', 'text-shadow-generator', 'border-radius', 'css-button-generator',
        'glassmorphism-generator', 'neumorphism-generator', 'neo-brutalism-generator'
      ],
      backgrounds: [
        'background-generator', 'gradient-generator', 'mesh-gradient-generator',
        'css-pattern-generator', 'pattern-generator', 'noise-texture-generator', 'css-noise-generator',
        'css-blob-generator'
      ],
      units: [
        'px-to-rem', 'viewport-calculator', 'clamp-generator', 'responsive-font-calculator',
        'type-scale', 'spacing-calculator', 'grid-calculator', 'golden-ratio'
      ],
      fonts: ['font-inspector', 'font-pairing']
    }
  },
  {
    slug: 'svg-tools',
    category: 'design',
    sections: {
      svg: ['svg-tools']
    }
  },
  // Calculators and everyday
  {
    slug: 'scientific-calculator-pro',
    category: 'utilities',
    sections: {
      scientific: ['scientific-calculator-pro'],
      percent: ['percentage-calculator', 'percentage-change', 'ratio-calculator', 'proportion-calculator'],
      math: [
        'fraction-calculator', 'exponent-calculator', 'logarithm-calculator', 'factorial-calculator',
        'modulo-calculator', 'gcd-lcm', 'prime-checker', 'quadratic-solver'
      ],
      statistics: ['statistics-calculator', 'weighted-average', 'standard-deviation', 'percentile-calculator']
    }
  },
  {
    slug: 'unit-converter',
    category: 'utilities',
    sections: {
      units: ['unit-converter'],
      words: ['number-to-words', 'amount-in-words', 'roman-numerals'],
      resolution: ['resolution-calculator', 'aspect-ratio', 'dpi-calculator']
    }
  },
  {
    slug: 'loan-calculator',
    category: 'utilities',
    sections: {
      loans: ['loan-calculator', 'mortgage-calculator', 'simple-interest'],
      savings: [
        'compound-interest', 'sip-calculator', 'cagr-calculator', 'savings-goal',
        'inflation-calculator', 'rule-of-72'
      ],
      spending: [
        'discount-calculator', 'vat-calculator', 'unit-price', 'tip-calculator', 'split-bill',
        'fuel-cost-calculator', 'electricity-cost-calculator'
      ],
      salary: ['salary-calculator', 'freelance-rate-calculator'],
      profit: [
        'profit-margin', 'markup-calculator', 'break-even-calculator', 'revenue-calculator',
        'roi-calculator', 'commission-calculator'
      ],
      ads: ['roas-calculator', 'cpc-calculator', 'cpm-calculator', 'ctr-calculator', 'conversion-rate']
    }
  },
  {
    slug: 'invoice-generator',
    category: 'utilities',
    sections: {
      documents: [
        'invoice-generator', 'invoice-hours', 'proforma-invoice', 'quote-generator',
        'receipt-generator', 'bill-generator', 'purchase-order', 'credit-note', 'packing-slip',
        'expense-report'
      ]
    }
  },
  {
    slug: 'date-difference',
    category: 'utilities',
    sections: {
      dates: [
        'date-difference', 'add-days', 'working-days', 'age-calculator', 'week-number',
        'duration-calculator', 'time-calculator'
      ],
      timers: ['timer', 'countdown-timer', 'stopwatch', 'pomodoro-timer'],
      zones: ['timezone-converter', 'world-clock'],
      timestamps: ['timestamp-converter', 'iso-8601-formatter', 'relative-time']
    }
  },
  {
    slug: 'qr-generator',
    category: 'utilities',
    sections: {
      qr: ['qr-generator', 'wifi-qr', 'vcard-qr', 'qr-scanner'],
      barcode: ['barcode-generator', 'ean-barcode', 'upc-barcode']
    }
  },
  {
    slug: 'random-number',
    category: 'utilities',
    sections: {
      random: ['random-number', 'random-picker', 'random-name', 'dice-roller'],
      health: ['bmi-calculator', 'calorie-calculator', 'pace-calculator'],
      keyboard: ['keyboard-tester']
    }
  },
  // Files and security
  {
    slug: 'file-inspector',
    category: 'files',
    sections: {
      zip: ['zip-tool'],
      inspect: ['file-inspector', 'file-type-detector', 'hex-viewer', 'file-size-analyzer', 'folder-inspector'],
      compare: ['file-compare'],
      duplicates: ['duplicate-files'],
      rename: ['batch-rename']
    }
  },
  {
    slug: 'encrypt-file',
    category: 'files',
    sections: {
      encrypt: ['encrypt-file', 'decrypt-file', 'encrypt-text', 'decrypt-text'],
      keys: ['key-pair-generator', 'rsa-key-generator', 'ssh-key-generator']
    }
  },
  {
    slug: 'password-generator',
    category: 'files',
    sections: {
      passwords: ['password-generator', 'passphrase-generator', 'pin-generator'],
      secrets: [
        'secret-generator', 'uuid-generator', 'nanoid-generator', 'random-string', 'random-hex',
        'random-base64'
      ],
      totp: ['totp-generator']
    }
  }
];

/** Mode to the presets it covers. */
export const PRESETS: Readonly<Record<string, readonly string[]>> = {
  'image-convert': [
    'png-to-jpg', 'jpg-to-png', 'png-to-webp', 'jpg-to-webp', 'webp-to-png', 'webp-to-jpg',
    'avif-to-png', 'avif-to-jpg', 'bmp-to-png'
  ],
  'image-compress': ['image-optimizer'],
  'image-transform': ['image-resize', 'image-crop', 'image-rotate', 'image-flip'],
  'batch-convert': ['batch-images'],
  'image-combine': ['screenshot-stitch-vertical', 'screenshot-stitch-horizontal', 'contact-sheet'],
  'image-metadata': ['exif-viewer'],
  'remove-metadata': ['exif-remover'],
  'image-palette': ['color-extractor'],
  'gif-maker': ['gif-maker-media'],
  'gif-to-png': ['gif-frames'],
  'screenshot-studio': ['browser-mockup', 'macos-window-frame', 'windows-window-frame', 'phone-mockup', 'laptop-mockup'],
  'social-image-maker': [
    'instagram-post-image', 'instagram-story-image', 'x-post-image', 'x-header-image',
    'linkedin-post-image', 'linkedin-banner-image', 'youtube-thumbnail-image', 'youtube-banner-image'
  ],
  'pdf-organizer': ['pdf-reorder'],
  'pdf-editor': ['pdf-studio', 'pdf-annotate'],
  'pdf-to-images': ['pdf-to-png', 'pdf-to-jpg', 'pdf-to-webp'],
  'text-cleaner': ['remove-empty-lines', 'remove-extra-spaces', 'trim-whitespace'],
  'case-converter': [
    'uppercase', 'lowercase', 'title-case', 'sentence-case', 'camel-case', 'pascal-case', 'snake-case',
    'constant-case', 'kebab-case', 'dot-case', 'path-case'
  ],
  'text-analyzer': ['word-counter', 'character-counter', 'sentence-counter', 'paragraph-counter', 'line-counter'],
  'diff-checker': ['text-diff'],
  'markdown-editor': ['markdown-preview'],
  'json-studio': ['json-formatter', 'json-viewer', 'json-minifier', 'json-sort-keys'],
  'csv-delimiter-converter': ['csv-to-tsv', 'tsv-to-csv'],
  'base64': ['base64-decode'],
  'hex-encoder': ['hex-decoder'],
  'url-encoder': ['url-decoder'],
  'html-entities': ['html-decode'],
  'url-cleaner': ['utm-cleaner'],
  'mock-data-generator': ['mock-json'],
  'svg-tools': ['svg-optimizer', 'svg-inspector', 'svg-to-png'],
  'scientific-calculator-pro': ['scientific-calculator'],
  'statistics-calculator': ['average-calculator'],
  'unit-converter': [
    'length-converter', 'weight-converter', 'temperature-converter', 'area-converter',
    'volume-converter', 'speed-converter', 'bytes-converter'
  ],
  'loan-calculator': ['emi-calculator'],
  'timestamp-converter': ['unix-timestamp'],
  'zip-tool': ['zip-browser', 'zip-create']
};

const GROUP_SLUG_BY_MODE = new Map<string, string>();
const MODE_BY_PRESET = new Map<string, string>();
for (const group of TOOL_GROUPS) {
  for (const mode of modesOf(group)) GROUP_SLUG_BY_MODE.set(mode, group.slug);
}
for (const [mode, presets] of Object.entries(PRESETS)) {
  for (const preset of presets) {
    MODE_BY_PRESET.set(preset, mode);
    GROUP_SLUG_BY_MODE.set(preset, GROUP_SLUG_BY_MODE.get(mode) ?? mode);
  }
}

/** The modes a tool lists, in order, without presets. */
export function modesOf(group: ToolGroupSpec): string[] {
  return Object.values(group.sections).flat();
}

/** The mode that `slug` is a preset of, or `slug` itself. */
export function modeOf(slug: string): string {
  return MODE_BY_PRESET.get(slug) ?? slug;
}

/** Returns the slug of the tool that contains `slug`, or `slug` itself when no tool holds it. */
export function groupSlugOf(slug: string): string {
  return GROUP_SLUG_BY_MODE.get(slug) ?? slug;
}
