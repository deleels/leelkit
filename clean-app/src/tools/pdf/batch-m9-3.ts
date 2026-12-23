import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m9-3-ui');

const SINGLE_PDF: FileAcceptSpec = {
  extensions: ['.pdf'],
  kinds: ['pdf'],
  mimes: ['application/pdf']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-change-password',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'change password', 're-encrypt', 'security', 'unlock'],
    load: loadUi
  },
  {
    slug: 'pdf-compress',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'compress', 'reduce size', 'optimize', 'dpi', 'lossless'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-protect',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'protect', 'encrypt', 'password', 'lock', 'security'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-remove-metadata',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'remove metadata', 'strip', 'xmp', 'info', 'privacy', 'clean'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-restrict',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'restrict', 'permissions', 'disable printing', 'disable copying', 'owner password'],
    load: loadUi
  },
  {
    slug: 'pdf-unlock',
    category: 'pdf',
    milestone: 'M9.3',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'unlock', 'decrypt', 'remove password', 'unprotect'],
    featured: true,
    load: loadUi
  },
];

export default TOOLS;
