import { useSyncExternalStore } from 'react';
import type {
  DetectedFileKind,
  FileDetectionResult,
  FileHandoffPayload,
  ToolDefinition
} from '../types/tool';
import { groupSlugOf } from '../tools/groups';

const EXTENSION_MIME_MAP: Record<string, { kind: DetectedFileKind; mime: string; label: string; isText: boolean }> = {
  pdf: { kind: 'pdf', mime: 'application/pdf', label: 'PDF Document', isText: false },
  png: { kind: 'png', mime: 'image/png', label: 'PNG Image', isText: false },
  jpg: { kind: 'jpeg', mime: 'image/jpeg', label: 'JPEG Image', isText: false },
  jpeg: { kind: 'jpeg', mime: 'image/jpeg', label: 'JPEG Image', isText: false },
  gif: { kind: 'gif', mime: 'image/gif', label: 'GIF Image', isText: false },
  webp: { kind: 'webp', mime: 'image/webp', label: 'WebP Image', isText: false },
  svg: { kind: 'svg', mime: 'image/svg+xml', label: 'SVG Vector', isText: true },
  avif: { kind: 'avif', mime: 'image/avif', label: 'AVIF Image', isText: false },
  bmp: { kind: 'bmp', mime: 'image/bmp', label: 'BMP Image', isText: false },
  ico: { kind: 'ico', mime: 'image/x-icon', label: 'ICO Icon', isText: false },
  wav: { kind: 'wav', mime: 'audio/wav', label: 'WAV Audio', isText: false },
  mp3: { kind: 'mp3', mime: 'audio/mpeg', label: 'MP3 Audio', isText: false },
  ogg: { kind: 'ogg', mime: 'audio/ogg', label: 'OGG Audio', isText: false },
  flac: { kind: 'flac', mime: 'audio/flac', label: 'FLAC Audio', isText: false },
  mp4: { kind: 'mp4', mime: 'video/mp4', label: 'MP4 Video', isText: false },
  m4v: { kind: 'mp4', mime: 'video/mp4', label: 'MP4 Video', isText: false },
  webm: { kind: 'webm', mime: 'video/webm', label: 'WebM Video', isText: false },
  zip: { kind: 'zip', mime: 'application/zip', label: 'ZIP Archive', isText: false },
  docx: { kind: 'zip', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Word Document (DOCX)', isText: false },
  pptx: { kind: 'zip', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', label: 'PowerPoint (PPTX)', isText: false },
  json: { kind: 'json', mime: 'application/json', label: 'JSON Data', isText: true },
  csv: { kind: 'csv', mime: 'text/csv', label: 'CSV Spreadsheet', isText: true },
  tsv: { kind: 'tsv', mime: 'text/tab-separated-values', label: 'TSV Spreadsheet', isText: true },
  xml: { kind: 'xml', mime: 'application/xml', label: 'XML Document', isText: true },
  yaml: { kind: 'yaml', mime: 'application/yaml', label: 'YAML Document', isText: true },
  yml: { kind: 'yaml', mime: 'application/yaml', label: 'YAML Document', isText: true },
  tex: { kind: 'latex', mime: 'application/x-tex', label: 'LaTeX Source', isText: true },
  latex: { kind: 'latex', mime: 'application/x-tex', label: 'LaTeX Source', isText: true },
  bib: { kind: 'latex', mime: 'application/x-bibtex', label: 'BibTeX Bibliography', isText: true },
  md: { kind: 'markdown', mime: 'text/markdown', label: 'Markdown Document', isText: true },
  markdown: { kind: 'markdown', mime: 'text/markdown', label: 'Markdown Document', isText: true },
  html: { kind: 'html', mime: 'text/html', label: 'HTML Document', isText: true },
  htm: { kind: 'html', mime: 'text/html', label: 'HTML Document', isText: true },
  css: { kind: 'css', mime: 'text/css', label: 'CSS Stylesheet', isText: true },
  js: { kind: 'js', mime: 'application/javascript', label: 'JavaScript', isText: true },
  ts: { kind: 'js', mime: 'text/typescript', label: 'TypeScript', isText: true },
  sql: { kind: 'sql', mime: 'application/sql', label: 'SQL Query', isText: true },
  txt: { kind: 'text', mime: 'text/plain', label: 'Plain Text', isText: true }
};

function matchesBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, len: number): string {
  if (bytes.length < offset + len) return '';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function looksLikePrintableText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return true;
  let controlCount = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0) return false;
    if (b < 0x09 || (b > 0x0d && b < 0x20)) {
      controlCount++;
    }
  }
  return controlCount / bytes.length < 0.05;
}

function extractExtension(name: string): string {
  const clean = name.trim().toLowerCase();
  const idx = clean.lastIndexOf('.');
  if (idx <= 0 || idx === clean.length - 1) return '';
  return clean.slice(idx + 1);
}

export function detectBytes(
  bytes: Uint8Array,
  options: { name?: string; mime?: string } = {}
): FileDetectionResult {
  const ext = extractExtension(options.name || '');
  const mimeHint = (options.mime || '').toLowerCase();

  // 1. Binary magic-byte signatures (first 32 bytes)
  if (matchesBytes(bytes, [0x25, 0x50, 0x44, 0x46])) {
    return { kind: 'pdf', mime: 'application/pdf', extension: ext || 'pdf', confidence: 'magic', label: 'PDF Document', isText: false };
  }
  if (matchesBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { kind: 'png', mime: 'image/png', extension: ext || 'png', confidence: 'magic', label: 'PNG Image', isText: false };
  }
  if (matchesBytes(bytes, [0xff, 0xd8, 0xff])) {
    return { kind: 'jpeg', mime: 'image/jpeg', extension: ext || 'jpg', confidence: 'magic', label: 'JPEG Image', isText: false };
  }
  if (asciiAt(bytes, 0, 6) === 'GIF87a' || asciiAt(bytes, 0, 6) === 'GIF89a') {
    return { kind: 'gif', mime: 'image/gif', extension: ext || 'gif', confidence: 'magic', label: 'GIF Image', isText: false };
  }
  if (asciiAt(bytes, 0, 4) === 'RIFF') {
    const brand = asciiAt(bytes, 8, 4);
    if (brand === 'WEBP') {
      return { kind: 'webp', mime: 'image/webp', extension: ext || 'webp', confidence: 'magic', label: 'WebP Image', isText: false };
    }
    if (brand === 'WAVE') {
      return { kind: 'wav', mime: 'audio/wav', extension: ext || 'wav', confidence: 'magic', label: 'WAV Audio', isText: false };
    }
  }
  if (matchesBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) || matchesBytes(bytes, [0x50, 0x4b, 0x05, 0x06])) {
    const extMeta = EXTENSION_MIME_MAP[ext];
    if (ext === 'docx' || ext === 'pptx') {
      return { kind: 'zip', mime: extMeta.mime, extension: ext, confidence: 'magic', label: extMeta.label, isText: false };
    }
    return { kind: 'zip', mime: 'application/zip', extension: ext || 'zip', confidence: 'magic', label: 'ZIP Archive', isText: false };
  }
  if (asciiAt(bytes, 4, 4) === 'ftyp') {
    const major = asciiAt(bytes, 8, 4);
    if (major === 'avif' || major === 'avis') {
      return { kind: 'avif', mime: 'image/avif', extension: ext || 'avif', confidence: 'magic', label: 'AVIF Image', isText: false };
    }
    return { kind: 'mp4', mime: 'video/mp4', extension: ext || 'mp4', confidence: 'magic', label: 'MP4 Video', isText: false };
  }
  if (
    asciiAt(bytes, 0, 3) === 'ID3' ||
    matchesBytes(bytes, [0xff, 0xfb]) ||
    matchesBytes(bytes, [0xff, 0xf3]) ||
    matchesBytes(bytes, [0xff, 0xf2])
  ) {
    return { kind: 'mp3', mime: 'audio/mpeg', extension: ext || 'mp3', confidence: 'magic', label: 'MP3 Audio', isText: false };
  }
  if (asciiAt(bytes, 0, 4) === 'OggS') {
    return { kind: 'ogg', mime: 'audio/ogg', extension: ext || 'ogg', confidence: 'magic', label: 'OGG Audio', isText: false };
  }
  if (asciiAt(bytes, 0, 4) === 'fLaC') {
    return { kind: 'flac', mime: 'audio/flac', extension: ext || 'flac', confidence: 'magic', label: 'FLAC Audio', isText: false };
  }
  if (matchesBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    return { kind: 'webm', mime: 'video/webm', extension: ext || 'webm', confidence: 'magic', label: 'WebM Video', isText: false };
  }
  if (asciiAt(bytes, 0, 2) === 'BM') {
    return { kind: 'bmp', mime: 'image/bmp', extension: ext || 'bmp', confidence: 'magic', label: 'BMP Image', isText: false };
  }
  if (matchesBytes(bytes, [0x00, 0x00, 0x01, 0x00])) {
    return { kind: 'ico', mime: 'image/x-icon', extension: ext || 'ico', confidence: 'magic', label: 'ICO Icon', isText: false };
  }

  // 2. Text & markup heuristics
  if (looksLikePrintableText(bytes)) {
    const sample = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim();

    if (sample.startsWith('{') || sample.startsWith('[')) {
      try {
        JSON.parse(sample);
        return { kind: 'json', mime: 'application/json', extension: ext || 'json', confidence: 'heuristic', label: 'JSON Data', isText: true };
      } catch {
        if (ext === 'json') {
          return { kind: 'json', mime: 'application/json', extension: 'json', confidence: 'mime', label: 'JSON Data', isText: true };
        }
      }
    }

    if (/<svg[\s>]/i.test(sample)) {
      return { kind: 'svg', mime: 'image/svg+xml', extension: ext || 'svg', confidence: 'heuristic', label: 'SVG Vector', isText: true };
    }
    if (/^<!doctype\s+html/i.test(sample) || /^<html[\s>]/i.test(sample)) {
      return { kind: 'html', mime: 'text/html', extension: ext || 'html', confidence: 'heuristic', label: 'HTML Document', isText: true };
    }
    if (/^<\?xml\b/i.test(sample) || (ext === 'xml' && sample.startsWith('<'))) {
      return { kind: 'xml', mime: 'application/xml', extension: ext || 'xml', confidence: 'heuristic', label: 'XML Document', isText: true };
    }
    if (/\\documentclass\b|\\begin\{document\}|\\section\*?\{/.test(sample) || ext === 'tex' || ext === 'latex') {
      return { kind: 'latex', mime: 'application/x-tex', extension: ext || 'tex', confidence: 'heuristic', label: 'LaTeX Source', isText: true };
    }
    if (ext && EXTENSION_MIME_MAP[ext]?.isText) {
      const m = EXTENSION_MIME_MAP[ext];
      return { kind: m.kind, mime: m.mime, extension: ext, confidence: 'mime', label: m.label, isText: true };
    }
    if (/^(SELECT|INSERT|UPDATE|DELETE|CREATE\s+TABLE|ALTER\s+TABLE|WITH)\b/i.test(sample)) {
      return { kind: 'sql', mime: 'application/sql', extension: ext || 'sql', confidence: 'heuristic', label: 'SQL Query', isText: true };
    }
    if (/^---\s*\n/.test(sample) || (/^[a-zA-Z0-9_-]+:\s+.+$/m.test(sample) && !sample.startsWith('<'))) {
      return { kind: 'yaml', mime: 'application/yaml', extension: ext || 'yaml', confidence: 'heuristic', label: 'YAML Document', isText: true };
    }

    const lines = sample.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length >= 2) {
      const firstTabs = (lines[0].match(/\t/g) || []).length;
      const secondTabs = (lines[1].match(/\t/g) || []).length;
      if (firstTabs >= 1 && firstTabs === secondTabs) {
        return { kind: 'tsv', mime: 'text/tab-separated-values', extension: ext || 'tsv', confidence: 'heuristic', label: 'TSV Spreadsheet', isText: true };
      }
      const firstCommas = (lines[0].match(/,/g) || []).length;
      const secondCommas = (lines[1].match(/,/g) || []).length;
      if (firstCommas >= 1 && firstCommas === secondCommas) {
        return { kind: 'csv', mime: 'text/csv', extension: ext || 'csv', confidence: 'heuristic', label: 'CSV Spreadsheet', isText: true };
      }
    }

    if (/^#{1,6}\s+\S+/m.test(sample) || /```[\s\S]*```/.test(sample) || /\[[^\]]+\]\([^)]+\)/.test(sample)) {
      return { kind: 'markdown', mime: 'text/markdown', extension: ext || 'md', confidence: 'heuristic', label: 'Markdown Document', isText: true };
    }

    return { kind: 'text', mime: mimeHint || 'text/plain', extension: ext || 'txt', confidence: 'fallback', label: 'Plain Text', isText: true };
  }

  if (ext && EXTENSION_MIME_MAP[ext]) {
    const m = EXTENSION_MIME_MAP[ext];
    return { kind: m.kind, mime: m.mime, extension: ext, confidence: 'mime', label: m.label, isText: m.isText };
  }

  if (mimeHint.startsWith('image/')) {
    return { kind: 'png', mime: mimeHint, extension: ext, confidence: 'mime', label: 'Image File', isText: false };
  }
  if (mimeHint.startsWith('audio/')) {
    return { kind: 'mp3', mime: mimeHint, extension: ext, confidence: 'mime', label: 'Audio File', isText: false };
  }
  if (mimeHint.startsWith('video/')) {
    return { kind: 'mp4', mime: mimeHint, extension: ext, confidence: 'mime', label: 'Video File', isText: false };
  }

  return {
    kind: 'binary',
    mime: mimeHint || 'application/octet-stream',
    extension: ext,
    confidence: 'fallback',
    label: 'Binary File',
    isText: false
  };
}

async function readBlobAsUint8Array(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    const buffer = await blob.arrayBuffer();
    return new Uint8Array(buffer);
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (result instanceof ArrayBuffer) {
        resolve(new Uint8Array(result));
      } else {
        resolve(new Uint8Array(0));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function detectFileType(file: File | Blob, explicitName?: string): Promise<FileDetectionResult> {
  const name = explicitName ?? (file instanceof File ? file.name : '');
  const slice = file.slice(0, 4096);
  const bytes = await readBlobAsUint8Array(slice);
  return detectBytes(bytes, { name, mime: file.type });
}

export function createFileFromPastedText(text: string): { file: File; detected: FileDetectionResult } {
  const bytes = new TextEncoder().encode(text.slice(0, 4096));
  const detected = detectBytes(bytes, { mime: 'text/plain' });
  const ext = detected.extension || 'txt';
  const file = new File([text], `pasted.${ext}`, { type: detected.mime || 'text/plain' });
  return { file, detected };
}

export interface SuggestedRouteMatch {
  slug: string;
  category: string;
  reason: string;
  registered: boolean;
}

const FALLBACK_RECOMMENDATIONS: Record<DetectedFileKind, Array<{ slug: string; category: string; reason: string }>> = {
  pdf: [
    { slug: 'pdf-viewer', category: 'pdf', reason: 'Inspect & read PDF' },
    { slug: 'pdf-merge', category: 'pdf', reason: 'Merge PDFs' },
    { slug: 'pdf-split', category: 'pdf', reason: 'Split PDF pages' },
    { slug: 'pdf-compress', category: 'pdf', reason: 'Compress PDF' },
    { slug: 'pdf-to-text', category: 'pdf', reason: 'Extract text from PDF' }
  ],
  png: [
    { slug: 'image-compress', category: 'images', reason: 'Compress PNG' },
    { slug: 'image-resize', category: 'images', reason: 'Resize image' },
    { slug: 'png-to-jpg', category: 'images', reason: 'Convert PNG to JPG' },
    { slug: 'png-to-webp', category: 'images', reason: 'Convert PNG to WebP' },
    { slug: 'image-metadata', category: 'images', reason: 'Inspect image metadata' }
  ],
  jpeg: [
    { slug: 'image-compress', category: 'images', reason: 'Compress JPEG' },
    { slug: 'jpg-to-png', category: 'images', reason: 'Convert JPG to PNG' },
    { slug: 'jpg-to-webp', category: 'images', reason: 'Convert JPG to WebP' },
    { slug: 'exif-viewer', category: 'security', reason: 'View EXIF metadata' },
    { slug: 'exif-remover', category: 'security', reason: 'Strip EXIF metadata' }
  ],
  gif: [
    { slug: 'gif-frames', category: 'media', reason: 'Extract GIF frames' },
    { slug: 'gif-to-png', category: 'images', reason: 'Convert GIF to PNG' },
    { slug: 'image-resize', category: 'images', reason: 'Resize GIF' }
  ],
  webp: [
    { slug: 'webp-to-png', category: 'images', reason: 'Convert WebP to PNG' },
    { slug: 'webp-to-jpg', category: 'images', reason: 'Convert WebP to JPG' },
    { slug: 'image-compress', category: 'images', reason: 'Compress WebP' }
  ],
  svg: [
    { slug: 'svg-optimizer', category: 'design', reason: 'Optimize SVG' },
    { slug: 'svg-to-png', category: 'design', reason: 'Render SVG to PNG' },
    { slug: 'svg-inspector', category: 'design', reason: 'Inspect SVG markup' }
  ],
  avif: [
    { slug: 'avif-to-png', category: 'images', reason: 'Convert AVIF to PNG' },
    { slug: 'avif-to-jpg', category: 'images', reason: 'Convert AVIF to JPG' }
  ],
  bmp: [
    { slug: 'bmp-to-png', category: 'images', reason: 'Convert BMP to PNG' },
    { slug: 'image-convert', category: 'images', reason: 'Convert image format' }
  ],
  ico: [
    { slug: 'image-viewer', category: 'images', reason: 'View ICO icon' },
    { slug: 'image-to-ico', category: 'images', reason: 'Create ICO icons' }
  ],
  wav: [
    { slug: 'audio-inspector', category: 'media', reason: 'Inspect audio metadata' },
    { slug: 'audio-trimmer', category: 'media', reason: 'Trim audio' },
    { slug: 'audio-waveform', category: 'media', reason: 'Render waveform' }
  ],
  mp3: [
    { slug: 'audio-inspector', category: 'media', reason: 'Inspect MP3 audio' },
    { slug: 'audio-trimmer', category: 'media', reason: 'Trim audio' },
    { slug: 'audio-converter', category: 'media', reason: 'Convert audio' }
  ],
  ogg: [
    { slug: 'audio-inspector', category: 'media', reason: 'Inspect OGG audio' },
    { slug: 'audio-converter', category: 'media', reason: 'Convert audio' }
  ],
  flac: [
    { slug: 'audio-inspector', category: 'media', reason: 'Inspect FLAC audio' },
    { slug: 'audio-converter', category: 'media', reason: 'Convert audio' }
  ],
  mp4: [
    { slug: 'video-inspector', category: 'media', reason: 'Inspect MP4 video' },
    { slug: 'video-to-gif', category: 'media', reason: 'Convert video to GIF' },
    { slug: 'extract-audio', category: 'media', reason: 'Extract audio track' }
  ],
  webm: [
    { slug: 'video-inspector', category: 'media', reason: 'Inspect WebM video' },
    { slug: 'video-trim', category: 'media', reason: 'Trim video' }
  ],
  zip: [
    { slug: 'zip-browser', category: 'files', reason: 'Browse ZIP contents' },
    { slug: 'file-inspector', category: 'files', reason: 'Inspect archive' },
    { slug: 'file-hash', category: 'security', reason: 'Compute SHA-256 hash' }
  ],
  json: [
    { slug: 'json-formatter', category: 'data', reason: 'Format & inspect JSON' },
    { slug: 'json-validator', category: 'data', reason: 'Validate JSON' },
    { slug: 'json-to-csv', category: 'data', reason: 'Convert JSON to CSV' },
    { slug: 'json-to-typescript', category: 'developer', reason: 'Generate TypeScript types' }
  ],
  csv: [
    { slug: 'csv-studio', category: 'data', reason: 'Open in CSV Studio' },
    { slug: 'csv-to-json', category: 'data', reason: 'Convert CSV to JSON' },
    { slug: 'csv-analyzer', category: 'data', reason: 'Analyze CSV columns' }
  ],
  tsv: [
    { slug: 'tsv-to-csv', category: 'data', reason: 'Convert TSV to CSV' },
    { slug: 'csv-studio', category: 'data', reason: 'Open in CSV Studio' }
  ],
  xml: [
    { slug: 'xml-formatter', category: 'developer', reason: 'Format XML' },
    { slug: 'xml-validator', category: 'developer', reason: 'Validate XML' }
  ],
  yaml: [
    { slug: 'yaml-formatter', category: 'developer', reason: 'Format YAML' },
    { slug: 'yaml-json', category: 'developer', reason: 'Convert YAML / JSON' }
  ],
  latex: [
    { slug: 'latex-editor', category: 'text', reason: 'Compile in LaTeX Editor' },
    { slug: 'word-counter', category: 'text', reason: 'Count words' }
  ],
  markdown: [
    { slug: 'markdown-editor', category: 'text', reason: 'Edit & preview Markdown' },
    { slug: 'markdown-to-html', category: 'text', reason: 'Convert Markdown to HTML' },
    { slug: 'markdown-to-pdf', category: 'pdf', reason: 'Export Markdown to PDF' }
  ],
  html: [
    { slug: 'html-formatter', category: 'developer', reason: 'Format HTML' },
    { slug: 'html-to-markdown', category: 'text', reason: 'Convert HTML to Markdown' },
    { slug: 'html-playground', category: 'developer', reason: 'Run in HTML Playground' }
  ],
  css: [
    { slug: 'css-formatter', category: 'developer', reason: 'Format CSS' },
    { slug: 'css-minifier', category: 'developer', reason: 'Minify CSS' }
  ],
  js: [
    { slug: 'javascript-playground', category: 'developer', reason: 'Run in JS Playground' },
    { slug: 'file-hash', category: 'security', reason: 'Hash file' }
  ],
  sql: [
    { slug: 'sql-formatter', category: 'developer', reason: 'Format SQL query' },
    { slug: 'sql-minifier', category: 'developer', reason: 'Minify SQL query' }
  ],
  text: [
    { slug: 'text-analyzer', category: 'text', reason: 'Analyze text statistics' },
    { slug: 'word-counter', category: 'text', reason: 'Count words & characters' },
    { slug: 'base64', category: 'developer', reason: 'Encode Base64' },
    { slug: 'hash-generator', category: 'developer', reason: 'Generate text hashes' }
  ],
  binary: [
    { slug: 'hex-viewer', category: 'files', reason: 'Inspect bytes in Hex Viewer' },
    { slug: 'file-type-detector', category: 'files', reason: 'Detect file signature' },
    { slug: 'file-hash', category: 'security', reason: 'Compute file hashes' },
    { slug: 'encrypt-file', category: 'security', reason: 'Encrypt file locally' }
  ]
};

export function matchToolsForFile(
  detected: FileDetectionResult,
  tools: ToolDefinition[]
): SuggestedRouteMatch[] {
  const registeredBySlug = new Map(tools.map((t) => [t.slug, t]));
  const results: SuggestedRouteMatch[] = [];
  const seen = new Set<string>();
  const kindRecs = FALLBACK_RECOMMENDATIONS[detected.kind] || FALLBACK_RECOMMENDATIONS.binary;

  // 1. Registered tools from FALLBACK_RECOMMENDATIONS[detected.kind]
  for (const rec of kindRecs) {
    if (registeredBySlug.has(rec.slug) && !seen.has(rec.slug)) {
      seen.add(rec.slug);
      results.push({
        ...rec,
        registered: true
      });
    }
  }

  // Collect tools matching by kind, extension, or MIME
  const matchingTools: ToolDefinition[] = [];
  for (const tool of tools) {
    const accepts = tool.accepts;
    if (!accepts) continue;
    const matchKind = accepts.kinds?.includes(detected.kind);
    const matchExt =
      detected.extension &&
      accepts.extensions?.some((e) => e.replace(/^\./, '').toLowerCase() === detected.extension);
    const matchMime = accepts.mimes?.some((m) => {
      if (m.endsWith('/*')) {
        return detected.mime.startsWith(m.slice(0, -1));
      }
      return m.toLowerCase() === detected.mime.toLowerCase();
    });

    if (matchKind || matchExt || matchMime) {
      matchingTools.push(tool);
    }
  }

  // Generic "Supports <kind>" entries show one mode per grouped tool.
  const seenGroups = new Set(results.map((r) => groupSlugOf(r.slug)));

  // 2. Featured matching tools
  for (const tool of matchingTools) {
    if (!tool.featured || seen.has(tool.slug) || seenGroups.has(groupSlugOf(tool.slug))) continue;
    seen.add(tool.slug);
    seenGroups.add(groupSlugOf(tool.slug));
    results.push({
      slug: tool.slug,
      category: tool.category,
      reason: `Supports ${detected.label}`,
      registered: true
    });
  }

  // 3. Remaining matching tools
  for (const tool of matchingTools) {
    if (seen.has(tool.slug) || seenGroups.has(groupSlugOf(tool.slug))) continue;
    seen.add(tool.slug);
    seenGroups.add(groupSlugOf(tool.slug));
    results.push({
      slug: tool.slug,
      category: tool.category,
      reason: `Supports ${detected.label}`,
      registered: true
    });
  }

  // 4. Remaining FALLBACK_RECOMMENDATIONS + hex-viewer + file-hash
  for (const rec of kindRecs) {
    if (!seen.has(rec.slug)) {
      seen.add(rec.slug);
      results.push({
        ...rec,
        registered: registeredBySlug.has(rec.slug)
      });
    }
  }

  if (!seen.has('hex-viewer')) {
    seen.add('hex-viewer');
    results.push({
      slug: 'hex-viewer',
      category: 'files',
      reason: 'Inspect raw bytes',
      registered: registeredBySlug.has('hex-viewer')
    });
  }

  if (!seen.has('file-hash')) {
    seen.add('file-hash');
    results.push({
      slug: 'file-hash',
      category: 'security',
      reason: 'Compute local checksum',
      registered: registeredBySlug.has('file-hash')
    });
  }

  return results.slice(0, 10);
}

// Pending handoff store
let pendingHandoff: FileHandoffPayload | null = null;
const handoffListeners = new Set<() => void>();

function notifyHandoff(): void {
  for (const l of handoffListeners) l();
}

export function setPendingHandoff(payload: FileHandoffPayload): void {
  pendingHandoff = payload;
  notifyHandoff();
}

export function getPendingHandoff(): FileHandoffPayload | null {
  return pendingHandoff;
}

export function consumePendingHandoff(slug?: string): FileHandoffPayload | null {
  if (!pendingHandoff) return null;
  if (slug && pendingHandoff.targetSlug && pendingHandoff.targetSlug !== slug) {
    return null;
  }
  const taken = pendingHandoff;
  pendingHandoff = null;
  notifyHandoff();
  return taken;
}

export function clearPendingHandoff(): void {
  pendingHandoff = null;
  notifyHandoff();
}

function subscribeHandoff(listener: () => void): () => void {
  handoffListeners.add(listener);
  return () => handoffListeners.delete(listener);
}

export function usePendingHandoff(): FileHandoffPayload | null {
  return useSyncExternalStore(subscribeHandoff, getPendingHandoff, getPendingHandoff);
}
