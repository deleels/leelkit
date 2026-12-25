import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-compress-protect-ui');

const SINGLE_PDF: FileAcceptSpec = {
  extensions: ['.pdf'],
  kinds: ['pdf'],
  mimes: ['application/pdf']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-change-password',
    name: 'Change PDF Password',
    shortDesc: 'Unlock an encrypted PDF with its current password and re-encrypt it with updated credentials and permissions.',
    category: 'pdf',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'change password', 're-encrypt', 'security', 'unlock'],
    load: loadUi
  },
  {
    slug: 'pdf-compress',
    name: 'Compress PDF',
    shortDesc: 'Make a PDF smaller without uploading it. Text stays sharp and selectable.',
    category: 'pdf',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'compress', 'reduce size', 'optimize', 'dpi', 'lossless', 'batch', 'many', 'several', 'zip'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-protect',
    name: 'Protect PDF with Password',
    shortDesc: 'Encrypt any PDF locally with an open user password, optional owner password, and permission flags.',
    category: 'pdf',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'protect', 'encrypt', 'password', 'lock', 'security'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-remove-metadata',
    name: 'Remove PDF Metadata',
    shortDesc: 'Strip Info dictionary attributes and XMP metadata streams from PDFs for clean private sharing.',
    category: 'pdf',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'remove metadata', 'strip', 'xmp', 'info', 'privacy', 'clean'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-restrict',
    name: 'Restrict PDF Permissions',
    shortDesc: 'Lock printing, copying, editing, and form-filling permissions with an owner password and zero open prompt.',
    category: 'pdf',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'restrict', 'permissions', 'disable printing', 'disable copying', 'owner password'],
    load: loadUi
  },
  {
    slug: 'pdf-unlock',
    name: 'Unlock PDF',
    shortDesc: 'Authenticate a password-protected PDF locally and export a clean unlocked copy with no password prompt.',
    category: 'pdf',
    accepts: SINGLE_PDF,
    keywords: ['pdf', 'unlock', 'decrypt', 'remove password', 'unprotect'],
    featured: true,
    load: loadUi
  },
];

export default TOOLS;
