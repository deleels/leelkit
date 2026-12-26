import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-combine-protect-ui');

const SINGLE_IMAGE: FileAcceptSpec = {
  extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.avif'],
  kinds: ['png', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'avif'],
  mimes: ['image/*']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'remove-metadata',
    name: 'Remove Image Metadata',
    shortDesc: 'Strip EXIF, GPS, XMP, and PNG text chunks cleanly at the binary level or via fresh canvas re-encoding.',
    category: 'images',
    accepts: SINGLE_IMAGE,
    keywords: ['remove exif', 'strip metadata', 'privacy', 'clean', 'jpeg', 'png'],
    featured: true,
    load: loadUi
  },
];

export default TOOLS;
