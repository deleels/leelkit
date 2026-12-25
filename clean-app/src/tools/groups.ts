import type { CategoryId, CategoryMeta } from '../types/tool';

export interface ToolGroupSpec {
  slug: string;
  name: string;
  shortDesc: string;
  category: CategoryId;
  sections: Readonly<Record<string, readonly string[]>>;
}

export const CATEGORY_METAS: readonly CategoryMeta[] = [
  { id: 'pdf', name: 'PDF', description: 'Compress, organize, edit, sign, convert and protect PDF files.' },
  { id: 'images', name: 'Images', description: 'Convert, compress, resize, combine and redact images.' }
];

export function categoryOf(id: CategoryId): CategoryMeta {
  return CATEGORY_METAS.find((category) => category.id === id)!;
}

export const TOOL_GROUPS: readonly ToolGroupSpec[] = [
  {
    slug: 'pdf-compress',
    name: 'Compress PDF',
    shortDesc: 'Make a PDF smaller without uploading it. Text stays sharp and selectable.',
    category: 'pdf',
    sections: {
      Compress: ['pdf-compress']
    }
  },
  {
    slug: 'pdf-organizer',
    name: 'Organize PDF',
    shortDesc: 'Reorder, rotate, delete and extract pages, merge files, split a file, or change the page size.',
    category: 'pdf',
    sections: {
      Pages: [
        'pdf-organizer', 'pdf-rotate', 'pdf-delete-pages', 'pdf-delete-blank', 'pdf-extract',
        'pdf-extract-odd-even', 'pdf-duplicate', 'pdf-reverse'
      ],
      Merge: ['pdf-merge', 'pdf-interleave'],
      Split: ['pdf-split'],
      'Page size': ['pdf-resize', 'pdf-crop', 'pdf-margins', 'pdf-n-up', 'pdf-booklet']
    }
  },
  {
    slug: 'pdf-editor',
    name: 'Edit and Sign PDF',
    shortDesc: 'Add text, shapes and signatures, hide private text, and stamp page numbers or watermarks.',
    category: 'pdf',
    sections: {
      Edit: ['pdf-editor'],
      Sign: ['pdf-sign'],
      Redact: ['pdf-redact'],
      'Numbers and watermarks': ['pdf-header-footer', 'pdf-page-numbers', 'pdf-bates', 'pdf-add-date', 'pdf-watermark'],
      Flatten: ['pdf-flatten']
    }
  },
  {
    slug: 'images-to-pdf',
    name: 'Images to PDF',
    shortDesc: 'Turn one or more images into a PDF.',
    category: 'pdf',
    sections: {
      Convert: ['images-to-pdf']
    }
  },
  {
    slug: 'pdf-to-images',
    name: 'Convert from PDF',
    shortDesc: 'Turn PDF pages into images, or take the text out of a PDF.',
    category: 'pdf',
    sections: {
      Images: ['pdf-to-images', 'pdf-images'],
      Text: ['pdf-to-text']
    }
  },
  {
    slug: 'pdf-protect',
    name: 'Protect PDF',
    shortDesc: 'Add, change or remove a password, set permissions, and remove hidden metadata.',
    category: 'pdf',
    sections: {
      Password: ['pdf-protect', 'pdf-unlock', 'pdf-change-password', 'pdf-restrict'],
      Metadata: ['pdf-remove-metadata']
    }
  },
  {
    slug: 'image-convert',
    name: 'Convert and Compress Images',
    shortDesc: 'Change the format of an image, make it smaller, or process many images at once.',
    category: 'images',
    sections: {
      Convert: ['image-convert'],
      Compress: ['image-compress'],
      'Many images': ['batch-convert', 'batch-compress', 'batch-resize', 'batch-crop', 'batch-rotate']
    }
  },
  {
    slug: 'image-transform',
    name: 'Edit Image',
    shortDesc: 'Resize, crop, rotate, add a watermark, or hide private details.',
    category: 'images',
    sections: {
      'Resize and crop': ['image-transform'],
      Watermark: ['image-watermark'],
      Redact: ['image-redact']
    }
  },
  {
    slug: 'image-combine',
    name: 'Combine Images',
    shortDesc: 'Join images side by side, top to bottom, or in a grid.',
    category: 'images',
    sections: {
      Combine: ['image-combine']
    }
  },
  {
    slug: 'image-metadata',
    name: 'Image Metadata',
    shortDesc: 'See the hidden details in a photo, such as its location, and remove them.',
    category: 'images',
    sections: {
      Metadata: ['image-metadata', 'remove-metadata']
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
