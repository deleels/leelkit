import type { CategoryId } from '../types/tool';

export interface ToolGroupSpec {
  slug: string;
  category: CategoryId;
  sections: Readonly<Record<string, readonly string[]>>;
}

export const TOOL_GROUPS: readonly ToolGroupSpec[] = [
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
    slug: 'images-to-pdf',
    category: 'pdf',
    sections: {
      to: ['images-to-pdf']
    }
  },
  {
    slug: 'pdf-to-images',
    category: 'pdf',
    sections: {
      images: ['pdf-to-images', 'pdf-images'],
      text: ['pdf-to-text']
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
    slug: 'image-convert',
    category: 'images',
    sections: {
      convert: ['image-convert'],
      compress: ['image-compress'],
      batch: ['batch-convert', 'batch-compress', 'batch-resize', 'batch-crop', 'batch-rotate']
    }
  },
  {
    slug: 'image-transform',
    category: 'images',
    sections: {
      resize: ['image-transform'],
      watermark: ['image-watermark'],
      redact: ['image-redact']
    }
  },
  {
    slug: 'image-combine',
    category: 'images',
    sections: {
      combine: ['image-combine']
    }
  },
  {
    slug: 'image-metadata',
    category: 'images',
    sections: {
      metadata: ['image-metadata', 'remove-metadata']
    }
  }
];

export const PRESETS: Readonly<Record<string, readonly string[]>> = {
  'image-convert': [
    'png-to-jpg', 'jpg-to-png', 'png-to-webp', 'jpg-to-webp', 'webp-to-png', 'webp-to-jpg',
    'avif-to-png', 'avif-to-jpg', 'bmp-to-png'
  ],
  'image-compress': ['image-optimizer'],
  'image-transform': ['image-resize', 'image-crop', 'image-rotate', 'image-flip'],
  'image-combine': ['screenshot-stitch-vertical', 'screenshot-stitch-horizontal', 'contact-sheet'],
  'pdf-organizer': ['pdf-reorder'],
  'pdf-editor': ['pdf-studio', 'pdf-annotate'],
  'pdf-to-images': ['pdf-to-png', 'pdf-to-jpg', 'pdf-to-webp']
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

export function modesOf(group: ToolGroupSpec): string[] {
  return Object.values(group.sections).flat();
}

export function modeOf(slug: string): string {
  return MODE_BY_PRESET.get(slug) ?? slug;
}

export function groupSlugOf(slug: string): string {
  return GROUP_SLUG_BY_MODE.get(slug) ?? slug;
}
