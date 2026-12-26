import type { CategoryId, CategoryMeta } from '../types/tool';

export interface ToolGroupSpec {
  slug: string;
  name: string;
  shortDesc: string;
  category: CategoryId;
  sections: Readonly<Record<string, readonly string[]>>;
}

export const CATEGORY_METAS: readonly CategoryMeta[] = [
  { id: 'pdf', name: 'PDF', description: 'Compress, edit, sign, organize and unlock PDF files.' },
  { id: 'images', name: 'Images', description: 'Convert and resize photos, and turn PDF pages into pictures.' }
];

export function categoryOf(id: CategoryId): CategoryMeta {
  return CATEGORY_METAS.find((category) => category.id === id)!;
}

export const TOOL_GROUPS: readonly ToolGroupSpec[] = [
  {
    slug: 'pdf-compress',
    name: 'Compress',
    shortDesc: 'Make PDFs and photos smaller, one or many at once.',
    category: 'pdf',
    sections: {
      PDF: ['pdf-compress'],
      Photos: ['image-compress', 'batch-compress']
    }
  },
  {
    slug: 'pdf-editor',
    name: 'Edit and sign',
    shortDesc: 'Type, draw and sign on a PDF, or black out private text.',
    category: 'pdf',
    sections: {
      Edit: ['pdf-editor'],
      Sign: ['pdf-sign'],
      Redact: ['pdf-redact']
    }
  },
  {
    slug: 'pdf-organizer',
    name: 'Organize',
    shortDesc: 'Move, rotate, copy and delete the pages of a PDF, merge files, or split one.',
    category: 'pdf',
    sections: {
      Pages: ['pdf-organizer'],
      'Save chosen pages': ['pdf-extract'],
      Merge: ['pdf-merge'],
      Split: ['pdf-split']
    }
  },
  {
    slug: 'image-convert',
    name: 'Convert',
    shortDesc: 'Turn photos into a PDF, PDF pages into pictures, or change the format and size of photos.',
    category: 'images',
    sections: {
      'Change format': ['image-convert', 'batch-convert'],
      Resize: ['image-transform', 'batch-resize'],
      'Photos to PDF': ['images-to-pdf'],
      'PDF to images': ['pdf-to-images'],
      'Hidden details': ['remove-metadata']
    }
  },
  {
    slug: 'pdf-unlock',
    name: 'Unlock',
    shortDesc: 'Remove a password you know from a PDF.',
    category: 'pdf',
    sections: {
      Password: ['pdf-unlock'],
      'Hidden details': ['pdf-remove-metadata']
    }
  }
];

export const PRESETS: Readonly<Record<string, readonly string[]>> = {
  'image-convert': [
    'png-to-jpg', 'jpg-to-png', 'png-to-webp', 'jpg-to-webp', 'webp-to-png', 'webp-to-jpg',
    'avif-to-png', 'avif-to-jpg', 'bmp-to-png'
  ],
  'image-compress': ['image-optimizer'],
  'image-transform': ['image-resize'],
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
