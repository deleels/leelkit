import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m6-3-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'batch-images',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg'],
      kinds: ['png', 'jpeg', 'webp', 'gif', 'bmp', 'svg'],
      mimes: ['image/*'],
      multiple: true
    },
    keywords: ['batch', 'images', 'resize', 'convert', 'png', 'jpg', 'webp', 'zip'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'batch-rename',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['*'],
      kinds: ['binary', 'text', 'png', 'jpeg', 'pdf', 'zip'],
      mimes: ['*/*'],
      multiple: true
    },
    keywords: ['batch', 'rename', 'regex', 'prefix', 'suffix', 'numbering', 'zip', 'files'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'duplicate-files',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['*'],
      kinds: ['binary', 'text', 'png', 'jpeg', 'pdf', 'zip'],
      mimes: ['*/*'],
      multiple: true
    },
    keywords: ['duplicate', 'dedupe', 'sha256', 'hash', 'files', 'cleanup'],
    load: loadUi
  },
  {
    slug: 'file-compare',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['*'],
      kinds: ['binary', 'text', 'json', 'csv', 'xml', 'yaml'],
      mimes: ['*/*'],
      multiple: true
    },
    keywords: ['compare', 'diff', 'binary', 'byte', 'text', 'files'],
    load: loadUi
  },
  {
    slug: 'file-inspector',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['*'],
      kinds: ['binary', 'text', 'pdf', 'png', 'jpeg', 'zip'],
      mimes: ['*/*']
    },
    keywords: ['file', 'inspector', 'metadata', 'entropy', 'sha256', 'magic', 'mime'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'file-size-analyzer',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['*'],
      kinds: ['binary', 'text', 'png', 'jpeg', 'pdf', 'zip'],
      mimes: ['*/*'],
      multiple: true
    },
    keywords: ['file', 'size', 'analyzer', 'storage', 'breakdown', 'extension', 'largest'],
    load: loadUi
  },
  {
    slug: 'file-type-detector',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['*'],
      kinds: ['binary', 'pdf', 'png', 'jpeg', 'zip', 'mp4', 'mp3', 'wav', 'ogg', 'flac'],
      mimes: ['*/*']
    },
    keywords: ['magic', 'bytes', 'signature', 'mime', 'detect', 'file type', 'header'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'folder-inspector',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['*'],
      kinds: ['binary', 'text', 'zip'],
      mimes: ['*/*'],
      multiple: true
    },
    keywords: ['folder', 'directory', 'tree', 'inspector', 'csv', 'json', 'extension'],
    load: loadUi
  },
  {
    slug: 'hex-viewer',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['*'],
      kinds: ['binary', 'pdf', 'png', 'jpeg', 'zip', 'mp4', 'mp3', 'wav'],
      mimes: ['*/*']
    },
    keywords: ['hex', 'hexadecimal', 'binary', 'ascii', 'endian', 'float32', 'offset', 'viewer'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'zip-browser',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['.zip', '.docx', '.xlsx', '.pptx', '.apk', '.jar', '.epub'],
      kinds: ['zip'],
      mimes: ['application/zip', 'application/x-zip-compressed']
    },
    keywords: ['zip', 'archive', 'browse', 'extract', 'unzip', 'tree', 'preview'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'zip-create',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['*'],
      kinds: ['binary', 'text', 'png', 'jpeg', 'pdf'],
      mimes: ['*/*'],
      multiple: true
    },
    keywords: ['zip', 'create', 'compress', 'archive', 'bundle', 'deflate', 'fflate'],
    load: loadUi
  },
  {
    slug: 'zip-tool',
    category: 'files',
    milestone: 'M6.3',
    accepts: {
      extensions: ['.zip'],
      kinds: ['zip'],
      mimes: ['application/zip', 'application/x-zip-compressed'],
      multiple: true
    },
    keywords: ['zip', 'tool', 'unzip', 'repack', 'compress', 'extract', 'archive'],
    load: loadUi
  }
];

export default TOOLS;
