import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

export type ZipCompressionLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface MagicSignatureResult {
  formatName: string;
  extension: string;
  mime: string;
  category: 'document' | 'image' | 'audio' | 'video' | 'archive' | 'executable' | 'database' | 'font' | 'text' | 'binary';
  confidence: 'high' | 'medium' | 'heuristic' | 'unknown';
  matchedSignatureHex: string;
  matchedOffset: number;
  notes: string;
  declaredExtension: string;
  extensionMismatch: boolean;
  isText: boolean;
}

export interface HexRow {
  offset: number;
  offsetHex: string;
  bytes: number[];
  hexCells: string[];
  ascii: string;
}

export interface EndianDataInspection {
  offset: number;
  availableBytes: number;
  littleEndian: boolean;
  int8: number | null;
  uint8: number | null;
  int16: number | null;
  uint16: number | null;
  int32: number | null;
  uint32: number | null;
  float32: number | null;
  float64: number | null;
  binary8: string | null;
  utf8Char: string;
}

export interface ZipEntryInfo {
  path: string;
  name: string;
  folder: string;
  isDirectory: boolean;
  uncompressedSize: number;
  compressedSize: number;
  compressionMethod: string;
  crc32: string;
  data: Uint8Array;
  previewKind: 'text' | 'image' | 'binary';
  previewMime?: string;
}

export interface ZipTreeNode {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  children: ZipTreeNode[];
  entry?: ZipEntryInfo;
}

export interface ZipInspectResult {
  entries: ZipEntryInfo[];
  tree: ZipTreeNode[];
  totalFiles: number;
  totalFolders: number;
  totalUncompressed: number;
  totalCompressed: number;
  compressionRatioPct: number;
}

export interface BatchRenameRule {
  find: string;
  replace: string;
  useRegex: boolean;
  caseSensitive: boolean;
  prefix: string;
  suffix: string;
  numberingEnabled: boolean;
  startNumber: number;
  stepNumber: number;
  padDigits: number;
  numberPosition: 'prefix' | 'suffix';
  numberSeparator: string;
  nameCase: 'keep' | 'lower' | 'upper' | 'title' | 'kebab' | 'snake';
  extensionMode: 'keep' | 'lower' | 'upper' | 'replace';
  newExtension: string;
}

export interface BatchRenamePreviewItem {
  id: string;
  originalName: string;
  newName: string;
  changed: boolean;
  conflict: boolean;
  size: number;
}

export interface DuplicateFileInput {
  id: string;
  name: string;
  path: string;
  size: number;
  lastModified: number;
  hash: string;
}

export interface DuplicateGroup {
  hash: string;
  size: number;
  wastedBytes: number;
  files: DuplicateFileInput[];
}

export interface DuplicateAnalysisResult {
  totalFiles: number;
  uniqueCount: number;
  duplicateGroups: DuplicateGroup[];
  duplicateFileCount: number;
  reclaimableBytes: number;
}

export interface ByteDiffEntry {
  offset: number;
  byteA: number | null;
  byteB: number | null;
}

export interface BinarySliceCompareResult {
  offset: number;
  windowLength: number;
  sizeA: number;
  sizeB: number;
  comparedBytes: number;
  diffCount: number;
  similarityPct: number;
  firstDiffOffset: number | null;
  diffs: ByteDiffEntry[];
}

export interface TextDiffLine {
  type: 'equal' | 'add' | 'remove';
  lineA: number | null;
  lineB: number | null;
  text: string;
}

export interface TextDiffResult {
  lines: TextDiffLine[];
  added: number;
  removed: number;
  unchanged: number;
  identical: boolean;
}

export interface FileInspectorReport {
  name: string;
  size: number;
  sizeFormatted: string;
  lastModified: number;
  lastModifiedIso: string;
  declaredMime: string;
  magic: MagicSignatureResult;
  sampledBytes: number;
  entropyBitsPerByte: number;
  nullByteRatioPct: number;
  printableRatioPct: number;
  lineCountSample: number | null;
  sha256: string;
}

export interface SizeBucketStat {
  label: string;
  count: number;
  totalBytes: number;
}

export interface ExtensionSizeStat {
  extension: string;
  count: number;
  totalBytes: number;
  sharePct: number;
}

export interface AnalyzedFileItem {
  name: string;
  path: string;
  size: number;
  extension: string;
  lastModified: number;
}

export interface FileSizeAnalysisResult {
  totalFiles: number;
  totalBytes: number;
  averageBytes: number;
  medianBytes: number;
  largestFile: AnalyzedFileItem | null;
  smallestFile: AnalyzedFileItem | null;
  buckets: SizeBucketStat[];
  byExtension: ExtensionSizeStat[];
  sortedFiles: AnalyzedFileItem[];
}

export interface FolderTreeNode {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  fileCount: number;
  extension: string;
  children: FolderTreeNode[];
}

export interface FolderInspectionResult {
  rootName: string;
  totalFiles: number;
  totalFolders: number;
  totalBytes: number;
  maxDepth: number;
  tree: FolderTreeNode[];
  byExtension: ExtensionSizeStat[];
  flatFiles: AnalyzedFileItem[];
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return idx === 0 ? `${Math.round(val)} B` : `${val.toFixed(2)} ${units[idx]}`;
}

export async function readBlobSlice(blob: Blob, start: number, end: number): Promise<Uint8Array> {
  const safeStart = Math.max(0, Math.min(start, blob.size));
  const safeEnd = Math.max(safeStart, Math.min(end, blob.size));
  if (safeEnd <= safeStart) return new Uint8Array(0);
  const slice = blob.slice(safeStart, safeEnd);
  if (typeof slice.arrayBuffer === 'function') {
    return new Uint8Array(await slice.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result instanceof ArrayBuffer ? new Uint8Array(reader.result) : new Uint8Array(0));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read slice'));
    reader.readAsArrayBuffer(slice);
  });
}

function getExt(name: string): string {
  const clean = name.trim().toLowerCase();
  const base = clean.split(/[/\\]/).pop() ?? clean;
  const idx = base.lastIndexOf('.');
  if (idx <= 0 || idx === base.length - 1) return '';
  return base.slice(idx + 1);
}

function matchSeq(bytes: Uint8Array, seq: number[], offset = 0): boolean {
  if (bytes.length < offset + seq.length) return false;
  for (let i = 0; i < seq.length; i++) {
    if (bytes[offset + i] !== seq[i]) return false;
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

function toSigHex(bytes: Uint8Array, offset: number, len: number): string {
  const slice = bytes.subarray(offset, Math.min(bytes.length, offset + len));
  return Array.from(slice)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}

function isLikelyTextBytes(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return true;
  let bad = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0) return false;
    if (b < 0x09 || (b > 0x0d && b < 0x20 && b !== 0x1b)) {
      bad++;
    }
  }
  return bad / bytes.length < 0.03;
}

export function detectMagicBytes(
  bytes: Uint8Array,
  fileName = '',
  declaredMime = ''
): MagicSignatureResult {
  const declaredExt = getExt(fileName);

  const build = (
    formatName: string,
    extension: string,
    mime: string,
    category: MagicSignatureResult['category'],
    confidence: MagicSignatureResult['confidence'],
    sigOffset: number,
    sigLen: number,
    notes: string,
    isText = false,
    acceptedExts?: string[]
  ): MagicSignatureResult => {
    const allowed = acceptedExts ?? [extension];
    const mismatch = Boolean(declaredExt && extension && !allowed.includes(declaredExt));
    return {
      formatName,
      extension,
      mime,
      category,
      confidence,
      matchedSignatureHex: sigLen > 0 ? toSigHex(bytes, sigOffset, sigLen) : '—',
      matchedOffset: sigOffset,
      notes,
      declaredExtension: declaredExt,
      extensionMismatch: mismatch,
      isText
    };
  };

  if (matchSeq(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    const ver = asciiAt(bytes, 5, 3);
    return build('PDF Document', 'pdf', 'application/pdf', 'document', 'high', 0, 8, `PDF header (%PDF-${ver || '1.x'})`);
  }
  if (matchSeq(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return build('PNG Image', 'png', 'image/png', 'image', 'high', 0, 8, 'Portable Network Graphics signature');
  }
  if (matchSeq(bytes, [0xff, 0xd8, 0xff])) {
    return build('JPEG Image', 'jpg', 'image/jpeg', 'image', 'high', 0, 4, 'JPEG SOI + marker', false, ['jpg', 'jpeg', 'jpe', 'jfif']);
  }
  if (asciiAt(bytes, 0, 6) === 'GIF87a' || asciiAt(bytes, 0, 6) === 'GIF89a') {
    return build('GIF Image', 'gif', 'image/gif', 'image', 'high', 0, 6, `Graphics Interchange Format (${asciiAt(bytes, 0, 6)})`);
  }
  if (asciiAt(bytes, 0, 4) === 'RIFF' && bytes.length >= 12) {
    const sub = asciiAt(bytes, 8, 4);
    if (sub === 'WEBP') return build('WebP Image', 'webp', 'image/webp', 'image', 'high', 0, 12, 'RIFF/WEBP container');
    if (sub === 'WAVE') return build('WAV Audio', 'wav', 'audio/wav', 'audio', 'high', 0, 12, 'RIFF/WAVE PCM audio container');
    if (sub === 'AVI ') return build('AVI Video', 'avi', 'video/x-msvideo', 'video', 'high', 0, 12, 'RIFF/AVI video container');
  }
  if (matchSeq(bytes, [0x50, 0x4b, 0x03, 0x04]) || matchSeq(bytes, [0x50, 0x4b, 0x05, 0x06])) {
    const asciiSample = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 2048)));
    if (declaredExt === 'docx' || asciiSample.includes('word/')) {
      return build('Word Document (DOCX)', 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'document', 'high', 0, 4, 'OOXML ZIP package (DOCX)', false, ['docx', 'zip']);
    }
    if (declaredExt === 'xlsx' || asciiSample.includes('xl/')) {
      return build('Excel Workbook (XLSX)', 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'document', 'high', 0, 4, 'OOXML ZIP package (XLSX)', false, ['xlsx', 'zip']);
    }
    if (declaredExt === 'pptx' || asciiSample.includes('ppt/')) {
      return build('PowerPoint (PPTX)', 'pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'document', 'high', 0, 4, 'OOXML ZIP package (PPTX)', false, ['pptx', 'zip']);
    }
    if (declaredExt === 'apk' || asciiSample.includes('AndroidManifest.xml')) {
      return build('Android Package (APK)', 'apk', 'application/vnd.android.package-archive', 'archive', 'high', 0, 4, 'APK ZIP container', false, ['apk', 'zip']);
    }
    if (declaredExt === 'jar' || asciiSample.includes('META-INF/MANIFEST.MF')) {
      return build('Java Archive (JAR)', 'jar', 'application/java-archive', 'archive', 'high', 0, 4, 'JAR ZIP container', false, ['jar', 'zip']);
    }
    if (declaredExt === 'epub' || asciiSample.includes('application/epub+zip')) {
      return build('EPUB eBook', 'epub', 'application/epub+zip', 'document', 'high', 0, 4, 'EPUB ZIP container', false, ['epub', 'zip']);
    }
    return build('ZIP Archive', 'zip', 'application/zip', 'archive', 'high', 0, 4, 'PKZIP local/EOCD signature', false, ['zip', 'docx', 'xlsx', 'pptx', 'apk', 'jar', 'epub', 'odt']);
  }
  if (asciiAt(bytes, 4, 4) === 'ftyp') {
    const major = asciiAt(bytes, 8, 4);
    if (major === 'qt  ') {
      return build('QuickTime Movie (MOV)', 'mov', 'video/quicktime', 'video', 'high', 4, 8, `ISO BMFF ftyp brand "${major}"`, false, ['mov', 'mp4']);
    }
    if (major === 'avif' || major === 'avis') {
      return build('AVIF Image', 'avif', 'image/avif', 'image', 'high', 4, 8, `ISO BMFF ftyp brand "${major}"`);
    }
    if (major === 'heic' || major === 'heix' || major === 'mif1') {
      return build('HEIC Image', 'heic', 'image/heic', 'image', 'high', 4, 8, `ISO BMFF ftyp brand "${major}"`, false, ['heic', 'heif']);
    }
    return build('MP4 Media (ISO BMFF)', 'mp4', 'video/mp4', 'video', 'high', 4, 8, `ISO BMFF ftyp brand "${major}"`, false, ['mp4', 'm4v', 'm4a', 'mov']);
  }
  if (asciiAt(bytes, 0, 3) === 'ID3' || matchSeq(bytes, [0xff, 0xfb]) || matchSeq(bytes, [0xff, 0xf3]) || matchSeq(bytes, [0xff, 0xf2])) {
    return build('MP3 Audio', 'mp3', 'audio/mpeg', 'audio', 'high', 0, 3, asciiAt(bytes, 0, 3) === 'ID3' ? 'ID3v2 tagged MP3 stream' : 'MPEG-1 Layer 3 frame sync');
  }
  if (asciiAt(bytes, 0, 4) === 'OggS') {
    return build('OGG Container', 'ogg', 'audio/ogg', 'audio', 'high', 0, 4, 'Ogg capture pattern (Vorbis/Opus)', false, ['ogg', 'oga', 'ogv', 'opus']);
  }
  if (asciiAt(bytes, 0, 4) === 'fLaC') {
    return build('FLAC Audio', 'flac', 'audio/flac', 'audio', 'high', 0, 4, 'Free Lossless Audio Codec stream');
  }
  if (matchSeq(bytes, [0x00, 0x61, 0x73, 0x6d])) {
    return build('WebAssembly Module (WASM)', 'wasm', 'application/wasm', 'executable', 'high', 0, 8, 'WASM binary magic (\\0asm)');
  }
  if (matchSeq(bytes, [0x7f, 0x45, 0x4c, 0x46])) {
    const elfClass = bytes[4] === 2 ? '64-bit' : bytes[4] === 1 ? '32-bit' : 'unknown-bit';
    return build('ELF Executable / Library', 'elf', 'application/x-elf', 'executable', 'high', 0, 8, `Linux/Unix ELF (${elfClass})`, false, ['elf', 'so', 'bin', 'o', '']);
  }
  if (asciiAt(bytes, 0, 16) === 'SQLite format 3\0') {
    return build('SQLite 3 Database', 'sqlite', 'application/vnd.sqlite3', 'database', 'high', 0, 16, 'SQLite format 3 header', false, ['sqlite', 'sqlite3', 'db']);
  }
  if (matchSeq(bytes, [0x1f, 0x8b, 0x08])) {
    return build('GZIP Archive', 'gz', 'application/gzip', 'archive', 'high', 0, 3, 'RFC 1952 GZIP DEFLATE stream', false, ['gz', 'gzip', 'tgz']);
  }
  if (matchSeq(bytes, [0x42, 0x5a, 0x68])) {
    return build('BZIP2 Archive', 'bz2', 'application/x-bzip2', 'archive', 'high', 0, 3, 'BZh block-sorting compression');
  }
  if (matchSeq(bytes, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) {
    return build('XZ Archive', 'xz', 'application/x-xz', 'archive', 'high', 0, 6, 'XZ LZMA2 stream');
  }
  if (matchSeq(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    return build('7-Zip Archive', '7z', 'application/x-7z-compressed', 'archive', 'high', 0, 6, '7z signature');
  }
  if (matchSeq(bytes, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) {
    return build('RAR Archive', 'rar', 'application/vnd.rar', 'archive', 'high', 0, 7, 'RAR archive signature');
  }
  if (matchSeq(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    const s = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 64)));
    if (s.includes('matroska')) return build('Matroska Video (MKV)', 'mkv', 'video/x-matroska', 'video', 'high', 0, 4, 'EBML Matroska container');
    return build('WebM Video', 'webm', 'video/webm', 'video', 'high', 0, 4, 'EBML WebM container', false, ['webm', 'mkv']);
  }
  if (matchSeq(bytes, [0x42, 0x4d])) {
    return build('BMP Image', 'bmp', 'image/bmp', 'image', 'medium', 0, 2, 'Windows Bitmap header');
  }
  if (matchSeq(bytes, [0x00, 0x00, 0x01, 0x00])) {
    return build('ICO Icon', 'ico', 'image/x-icon', 'image', 'medium', 0, 4, 'Windows Icon resource');
  }
  if (matchSeq(bytes, [0x4d, 0x5a])) {
    return build('Windows PE / DOS Executable', 'exe', 'application/vnd.microsoft.portable-executable', 'executable', 'medium', 0, 2, 'MZ executable header', false, ['exe', 'dll', 'sys']);
  }
  if (
    matchSeq(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    matchSeq(bytes, [0xce, 0xfa, 0xed, 0xfe]) ||
    matchSeq(bytes, [0xfe, 0xed, 0xfa, 0xcf]) ||
    matchSeq(bytes, [0xfe, 0xed, 0xfa, 0xce]) ||
    matchSeq(bytes, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return build('Mach-O Binary', 'macho', 'application/x-mach-binary', 'executable', 'high', 0, 4, 'macOS / Mach-O executable or fat binary', false, ['macho', 'dylib', 'bin', '']);
  }
  if (bytes.length >= 263 && asciiAt(bytes, 257, 5) === 'ustar') {
    return build('TAR Archive', 'tar', 'application/x-tar', 'archive', 'high', 257, 5, 'POSIX ustar tar header');
  }
  if (asciiAt(bytes, 0, 4) === 'wOF2') return build('WOFF2 Font', 'woff2', 'font/woff2', 'font', 'high', 0, 4, 'WOFF2 font container');
  if (asciiAt(bytes, 0, 4) === 'wOFF') return build('WOFF Font', 'woff', 'font/woff', 'font', 'high', 0, 4, 'WOFF font container');
  if (asciiAt(bytes, 0, 4) === 'OTTO') return build('OpenType Font (OTF)', 'otf', 'font/otf', 'font', 'high', 0, 4, 'OTF CFF outline font');
  if (matchSeq(bytes, [0x00, 0x01, 0x00, 0x00])) return build('TrueType Font (TTF)', 'ttf', 'font/ttf', 'font', 'medium', 0, 4, 'SFNT TrueType signature');

  if (matchSeq(bytes, [0xef, 0xbb, 0xbf])) {
    return build('UTF-8 BOM Text', declaredExt || 'txt', declaredMime || 'text/plain', 'text', 'medium', 0, 3, 'UTF-8 Byte Order Mark', true, ['txt', 'csv', 'json', 'xml', 'html', 'md']);
  }

  if (isLikelyTextBytes(bytes)) {
    const sample = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim();
    if (sample.startsWith('{') || sample.startsWith('[')) {
      return build('JSON Data', 'json', 'application/json', 'text', 'heuristic', 0, 0, 'Printable UTF-8 starting with JSON delimiter', true, ['json', 'geojson', 'txt']);
    }
    if (/<svg[\s>]/i.test(sample)) {
      return build('SVG Vector Graphic', 'svg', 'image/svg+xml', 'image', 'heuristic', 0, 0, 'XML markup with <svg> root', true);
    }
    if (/^<!doctype\s+html/i.test(sample) || /^<html[\s>]/i.test(sample)) {
      return build('HTML Document', 'html', 'text/html', 'text', 'heuristic', 0, 0, 'HTML document prolog', true, ['html', 'htm']);
    }
    if (/^<\?xml\b/i.test(sample)) {
      return build('XML Document', 'xml', 'application/xml', 'text', 'heuristic', 0, 0, 'XML declaration', true, ['xml', 'svg', 'xhtml']);
    }
    return build('Plain Text / UTF-8', declaredExt || 'txt', declaredMime || 'text/plain', 'text', 'heuristic', 0, 0, 'Printable UTF-8 text without binary null bytes', true, [declaredExt || 'txt', 'txt', 'md', 'csv', 'tsv', 'log', 'yaml', 'yml', 'ts', 'js', 'css']);
  }

  return build('Unknown Binary Data', declaredExt || 'bin', declaredMime || 'application/octet-stream', 'binary', 'unknown', 0, 4, 'No recognized magic-byte signature in header window', false, [declaredExt || 'bin', 'bin', 'dat']);
}

export async function detectFileMagicFromBlob(file: File | Blob, headerBytes = 4096): Promise<{
  detection: MagicSignatureResult;
  headerSlice: Uint8Array;
}> {
  const headerSlice = await readBlobSlice(file, 0, headerBytes);
  const name = file instanceof File ? file.name : '';
  return {
    detection: detectMagicBytes(headerSlice, name, file.type),
    headerSlice
  };
}

export function formatHexRows(bytes: Uint8Array, baseOffset = 0, bytesPerRow = 16): HexRow[] {
  const rows: HexRow[] = [];
  for (let i = 0; i < bytes.length; i += bytesPerRow) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + bytesPerRow));
    const byteArr = Array.from(slice);
    const hexCells = byteArr.map((b) => b.toString(16).padStart(2, '0').toUpperCase());
    let ascii = '';
    for (const b of byteArr) {
      ascii += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.';
    }
    rows.push({
      offset: baseOffset + i,
      offsetHex: (baseOffset + i).toString(16).padStart(8, '0').toUpperCase(),
      bytes: byteArr,
      hexCells,
      ascii
    });
  }
  return rows;
}

export function inspectDataValues(bytes: Uint8Array, localOffset: number, littleEndian: boolean): EndianDataInspection {
  const safeOffset = Math.max(0, Math.min(localOffset, Math.max(0, bytes.length - 1)));
  const avail = Math.max(0, bytes.length - safeOffset);
  const view = new DataView(bytes.buffer, bytes.byteOffset + safeOffset, avail);
  const b0 = avail >= 1 ? view.getUint8(0) : null;
  let utf8Char = '—';
  if (avail >= 1) {
    try {
      const dec = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(safeOffset, Math.min(bytes.length, safeOffset + 4)));
      utf8Char = dec ? Array.from(dec)[0] ?? '—' : '—';
    } catch {
      utf8Char = '—';
    }
  }
  return {
    offset: safeOffset,
    availableBytes: avail,
    littleEndian,
    int8: avail >= 1 ? view.getInt8(0) : null,
    uint8: b0,
    int16: avail >= 2 ? view.getInt16(0, littleEndian) : null,
    uint16: avail >= 2 ? view.getUint16(0, littleEndian) : null,
    int32: avail >= 4 ? view.getInt32(0, littleEndian) : null,
    uint32: avail >= 4 ? view.getUint32(0, littleEndian) : null,
    float32: avail >= 4 ? Number(view.getFloat32(0, littleEndian).toPrecision(6)) : null,
    float64: avail >= 8 ? Number(view.getFloat64(0, littleEndian).toPrecision(10)) : null,
    binary8: b0 !== null ? b0.toString(2).padStart(8, '0') : null,
    utf8Char
  };
}

export async function searchPatternInFile(
  file: Blob,
  query: string,
  hexMode: boolean,
  startOffset = 0,
  maxScanBytes = 32 * 1024 * 1024
): Promise<number | null> {
  let needle: Uint8Array;
  if (hexMode) {
    const clean = query.replace(/[^0-9a-fA-F]/g, '');
    if (clean.length < 2 || clean.length % 2 !== 0) return null;
    needle = new Uint8Array(clean.length / 2);
    for (let i = 0; i < needle.length; i++) {
      needle[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
  } else {
    if (!query) return null;
    needle = new TextEncoder().encode(query);
  }
  if (needle.length === 0) return null;

  const chunkSize = 256 * 1024;
  const overlap = Math.max(0, needle.length - 1);
  const limit = Math.min(file.size, startOffset + maxScanBytes);
  let pos = Math.max(0, startOffset);

  while (pos < limit) {
    const end = Math.min(limit, pos + chunkSize + overlap);
    const chunk = await readBlobSlice(file, pos, end);
    for (let i = 0; i <= chunk.length - needle.length; i++) {
      let ok = true;
      for (let j = 0; j < needle.length; j++) {
        if (chunk[i + j] !== needle[j]) {
          ok = false;
          break;
        }
      }
      if (ok) return pos + i;
    }
    if (end >= limit) break;
    pos += chunkSize;
  }
  return null;
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  ico: 'image/x-icon'
};

function parseZipCentralDirectoryMeta(bytes: Uint8Array): Map<string, { compressedSize: number; method: number; crc32: number }> {
  const map = new Map<string, { compressedSize: number; method: number; crc32: number }>();
  if (bytes.length < 22) return map;
  const minPos = Math.max(0, bytes.length - 65557);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return map;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const cdOffset = view.getUint32(eocd + 16, true);
  const cdSize = view.getUint32(eocd + 12, true);
  let ptr = cdOffset;
  const end = Math.min(bytes.length, cdOffset + cdSize);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  while (ptr + 46 <= end) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const crc32 = view.getUint32(ptr + 16, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    if (ptr + 46 + nameLen > end) break;
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    map.set(name, { compressedSize, method, crc32 });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return map;
}

export function inspectZipArchive(zipBytes: Uint8Array): ZipInspectResult {
  const raw = unzipSync(zipBytes);
  const cdMeta = parseZipCentralDirectoryMeta(zipBytes);
  const entries: ZipEntryInfo[] = [];

  for (const [path, data] of Object.entries(raw)) {
    const isDirectory = path.endsWith('/');
    const cleanPath = isDirectory ? path.slice(0, -1) : path;
    const parts = cleanPath.split('/').filter(Boolean);
    const name = parts[parts.length - 1] ?? cleanPath;
    const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
    const meta = cdMeta.get(path);
    const ext = getExt(name);
    const imageMime = IMAGE_MIME_BY_EXT[ext];
    let previewKind: ZipEntryInfo['previewKind'] = 'binary';
    if (!isDirectory) {
      if (imageMime) previewKind = 'image';
      else if (isLikelyTextBytes(data.subarray(0, Math.min(data.length, 4096)))) previewKind = 'text';
    }
    const methodLabel = meta ? (meta.method === 0 ? 'Store' : meta.method === 8 ? 'Deflate' : `Method ${meta.method}`) : 'Deflate';
    entries.push({
      path,
      name,
      folder,
      isDirectory,
      uncompressedSize: data.length,
      compressedSize: meta ? meta.compressedSize : data.length,
      compressionMethod: methodLabel,
      crc32: meta ? meta.crc32.toString(16).padStart(8, '0').toUpperCase() : '—',
      data,
      previewKind,
      previewMime: imageMime
    });
  }

  entries.sort((a, b) => a.path.localeCompare(b.path));
  const tree = buildZipTree(entries);
  const files = entries.filter((e) => !e.isDirectory);
  const totalUncompressed = files.reduce((acc, e) => acc + e.uncompressedSize, 0);
  const totalCompressed = files.reduce((acc, e) => acc + e.compressedSize, 0);
  const ratio = totalUncompressed > 0 ? Math.max(0, Math.round((1 - totalCompressed / totalUncompressed) * 1000) / 10) : 0;

  return {
    entries,
    tree,
    totalFiles: files.length,
    totalFolders: entries.filter((e) => e.isDirectory).length,
    totalUncompressed,
    totalCompressed,
    compressionRatioPct: ratio
  };
}

function buildZipTree(entries: ZipEntryInfo[]): ZipTreeNode[] {
  const roots: ZipTreeNode[] = [];
  const dirMap = new Map<string, ZipTreeNode>();

  const ensureDir = (dirPath: string): ZipTreeNode[] => {
    if (!dirPath) return roots;
    const existing = dirMap.get(dirPath);
    if (existing) return existing.children;
    const parts = dirPath.split('/');
    const name = parts[parts.length - 1];
    const parentPath = parts.slice(0, -1).join('/');
    const parentList = ensureDir(parentPath);
    const node: ZipTreeNode = { name, path: dirPath, isDirectory: true, size: 0, children: [] };
    dirMap.set(dirPath, node);
    parentList.push(node);
    return node.children;
  };

  for (const entry of entries) {
    if (entry.isDirectory) {
      ensureDir(entry.path.replace(/\/+$/, ''));
      continue;
    }
    const parentList = ensureDir(entry.folder);
    parentList.push({
      name: entry.name,
      path: entry.path,
      isDirectory: false,
      size: entry.uncompressedSize,
      children: [],
      entry
    });
  }

  const rollup = (nodes: ZipTreeNode[]): number => {
    let sum = 0;
    nodes.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name));
    for (const n of nodes) {
      if (n.isDirectory) {
        n.size = rollup(n.children);
      }
      sum += n.size;
    }
    return sum;
  };
  rollup(roots);
  return roots;
}

export function createZipArchive(
  items: Array<{ path: string; data: Uint8Array | string }>,
  level: ZipCompressionLevel = 6
): Uint8Array {
  const zipInput: Zippable = {};
  const usedPaths = new Set<string>();
  for (const item of items) {
    let clean = item.path.replace(/^\/+/, '').replace(/\\/g, '/').trim();
    if (!clean) clean = 'file.bin';
    if (usedPaths.has(clean)) {
      const dot = clean.lastIndexOf('.');
      let idx = 2;
      let candidate = clean;
      while (usedPaths.has(candidate)) {
        candidate = dot > 0 ? `${clean.slice(0, dot)} (${idx})${clean.slice(dot)}` : `${clean} (${idx})`;
        idx++;
      }
      clean = candidate;
    }
    usedPaths.add(clean);
    const bytes = typeof item.data === 'string' ? strToU8(item.data) : item.data;
    zipInput[clean] = [bytes, { level }];
  }
  return zipSync(zipInput);
}

export function decodeEntryText(data: Uint8Array, maxBytes = 256 * 1024): { text: string; truncated: boolean } {
  const truncated = data.length > maxBytes;
  const slice = truncated ? data.subarray(0, maxBytes) : data;
  return { text: strFromU8(slice, true), truncated };
}

export const DEFAULT_BATCH_RENAME_RULE: BatchRenameRule = {
  find: '',
  replace: '',
  useRegex: false,
  caseSensitive: false,
  prefix: '',
  suffix: '',
  numberingEnabled: false,
  startNumber: 1,
  stepNumber: 1,
  padDigits: 3,
  numberPosition: 'suffix',
  numberSeparator: '_',
  nameCase: 'keep',
  extensionMode: 'keep',
  newExtension: ''
};

function applyCaseTransform(stem: string, mode: BatchRenameRule['nameCase']): string {
  switch (mode) {
    case 'lower':
      return stem.toLowerCase();
    case 'upper':
      return stem.toUpperCase();
    case 'title':
      return stem.replace(/\b([a-zA-Z])([a-zA-Z]*)/g, (_, a: string, b: string) => a.toUpperCase() + b.toLowerCase());
    case 'kebab':
      return stem
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .toLowerCase();
    case 'snake':
      return stem
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/[\s-]+/g, '_')
        .replace(/_+/g, '_')
        .toLowerCase();
    default:
      return stem;
  }
}

export function applyBatchRenameRules(
  files: Array<{ id: string; name: string; size: number }>,
  rule: BatchRenameRule
): { items: BatchRenamePreviewItem[]; regexError: string | null } {
  let regex: RegExp | null = null;
  if (rule.find && rule.useRegex) {
    try {
      regex = new RegExp(rule.find, rule.caseSensitive ? 'g' : 'gi');
    } catch (err) {
      return {
        items: files.map((f) => ({
          id: f.id,
          originalName: f.name,
          newName: f.name,
          changed: false,
          conflict: false,
          size: f.size
        })),
        regexError: err instanceof Error ? err.message : 'Invalid regex'
      };
    }
  }

  const rawResults = files.map((file, index) => {
    const dot = file.name.lastIndexOf('.');
    const hasExt = dot > 0 && dot < file.name.length - 1;
    let stem = hasExt ? file.name.slice(0, dot) : file.name;
    let ext = hasExt ? file.name.slice(dot + 1) : '';

    if (rule.find) {
      if (regex) {
        stem = stem.replace(regex, rule.replace);
      } else if (rule.caseSensitive) {
        stem = stem.split(rule.find).join(rule.replace);
      } else {
        const escaped = rule.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        stem = stem.replace(new RegExp(escaped, 'gi'), rule.replace);
      }
    }

    stem = applyCaseTransform(stem, rule.nameCase);
    stem = `${rule.prefix}${stem}${rule.suffix}`;

    if (rule.numberingEnabled) {
      const numVal = rule.startNumber + index * rule.stepNumber;
      const padded = String(numVal).padStart(Math.max(1, rule.padDigits), '0');
      stem =
        rule.numberPosition === 'prefix'
          ? `${padded}${rule.numberSeparator}${stem}`
          : `${stem}${rule.numberSeparator}${padded}`;
    }

    if (rule.extensionMode === 'lower') ext = ext.toLowerCase();
    else if (rule.extensionMode === 'upper') ext = ext.toUpperCase();
    else if (rule.extensionMode === 'replace') ext = rule.newExtension.replace(/^\.+/, '');

    const safeStem = stem || `file_${index + 1}`;
    const newName = ext ? `${safeStem}.${ext}` : safeStem;
    return {
      id: file.id,
      originalName: file.name,
      newName,
      changed: newName !== file.name,
      size: file.size
    };
  });

  const counts = new Map<string, number>();
  for (const r of rawResults) {
    counts.set(r.newName, (counts.get(r.newName) ?? 0) + 1);
  }

  return {
    items: rawResults.map((r) => ({
      ...r,
      conflict: (counts.get(r.newName) ?? 0) > 1
    })),
    regexError: null
  };
}

// Pure-TS streaming SHA-256 (FIPS 180-4) so multi-MB/GB files hash via File.slice() chunks with constant RAM
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

class IncrementalSha256 {
  private h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);
  private block = new Uint8Array(64);
  private blockLen = 0;
  private totalBytes = 0;
  private w = new Uint32Array(64);

  update(data: Uint8Array): void {
    this.totalBytes += data.length;
    let offset = 0;
    if (this.blockLen > 0) {
      const take = Math.min(64 - this.blockLen, data.length);
      this.block.set(data.subarray(0, take), this.blockLen);
      this.blockLen += take;
      offset += take;
      if (this.blockLen === 64) {
        this.compress(this.block, 0);
        this.blockLen = 0;
      }
    }
    while (offset + 64 <= data.length) {
      this.compress(data, offset);
      offset += 64;
    }
    if (offset < data.length) {
      this.block.set(data.subarray(offset), 0);
      this.blockLen = data.length - offset;
    }
  }

  private compress(buf: Uint8Array, offset: number): void {
    const w = this.w;
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] = ((buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = (rotR(w[i - 15], 7) ^ rotR(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
      const s1 = (rotR(w[i - 2], 17) ^ rotR(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = this.h;
    for (let i = 0; i < 64; i++) {
      const S1 = (rotR(e, 6) ^ rotR(e, 11) ^ rotR(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = (rotR(a, 2) ^ rotR(a, 13) ^ rotR(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    this.h[0] = (this.h[0] + a) >>> 0;
    this.h[1] = (this.h[1] + b) >>> 0;
    this.h[2] = (this.h[2] + c) >>> 0;
    this.h[3] = (this.h[3] + d) >>> 0;
    this.h[4] = (this.h[4] + e) >>> 0;
    this.h[5] = (this.h[5] + f) >>> 0;
    this.h[6] = (this.h[6] + g) >>> 0;
    this.h[7] = (this.h[7] + h) >>> 0;
  }

  digestHex(): string {
    const bitLen = this.totalBytes * 8;
    const pad = new Uint8Array(this.blockLen < 56 ? 64 - this.blockLen : 128 - this.blockLen);
    pad[0] = 0x80;
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    const end = pad.length;
    pad[end - 8] = (hi >>> 24) & 0xff;
    pad[end - 7] = (hi >>> 16) & 0xff;
    pad[end - 6] = (hi >>> 8) & 0xff;
    pad[end - 5] = hi & 0xff;
    pad[end - 4] = (lo >>> 24) & 0xff;
    pad[end - 3] = (lo >>> 16) & 0xff;
    pad[end - 2] = (lo >>> 8) & 0xff;
    pad[end - 1] = lo & 0xff;

    let pos = 0;
    const combined = new Uint8Array(this.blockLen + pad.length);
    combined.set(this.block.subarray(0, this.blockLen), 0);
    combined.set(pad, this.blockLen);
    while (pos < combined.length) {
      this.compress(combined, pos);
      pos += 64;
    }

    return Array.from(this.h)
      .map((v) => v.toString(16).padStart(8, '0'))
      .join('');
  }
}

function rotR(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

export function sha256HexBytes(bytes: Uint8Array): string {
  const hasher = new IncrementalSha256();
  hasher.update(bytes);
  return hasher.digestHex();
}

export async function hashBlobSha256Chunked(blob: Blob, chunkBytes = 512 * 1024): Promise<string> {
  const hasher = new IncrementalSha256();
  let offset = 0;
  while (offset < blob.size) {
    const chunk = await readBlobSlice(blob, offset, offset + chunkBytes);
    hasher.update(chunk);
    offset += chunkBytes;
  }
  return hasher.digestHex();
}

export function groupDuplicateFiles(files: DuplicateFileInput[]): DuplicateAnalysisResult {
  const map = new Map<string, DuplicateFileInput[]>();
  for (const f of files) {
    const arr = map.get(f.hash);
    if (arr) arr.push(f);
    else map.set(f.hash, [f]);
  }
  const duplicateGroups: DuplicateGroup[] = [];
  let duplicateFileCount = 0;
  let reclaimableBytes = 0;

  for (const [hash, group] of map.entries()) {
    if (group.length > 1) {
      const wasted = group.slice(1).reduce((acc, g) => acc + g.size, 0);
      duplicateGroups.push({
        hash,
        size: group[0].size,
        wastedBytes: wasted,
        files: group
      });
      duplicateFileCount += group.length - 1;
      reclaimableBytes += wasted;
    }
  }
  duplicateGroups.sort((a, b) => b.wastedBytes - a.wastedBytes);
  return {
    totalFiles: files.length,
    uniqueCount: map.size,
    duplicateGroups,
    duplicateFileCount,
    reclaimableBytes
  };
}

export async function compareBinaryFilesSlice(
  fileA: Blob,
  fileB: Blob,
  offset = 0,
  windowLength = 512
): Promise<BinarySliceCompareResult> {
  const [sliceA, sliceB] = await Promise.all([
    readBlobSlice(fileA, offset, offset + windowLength),
    readBlobSlice(fileB, offset, offset + windowLength)
  ]);
  const maxLen = Math.max(sliceA.length, sliceB.length);
  const diffs: ByteDiffEntry[] = [];
  let firstDiffOffset: number | null = null;
  for (let i = 0; i < maxLen; i++) {
    const a = i < sliceA.length ? sliceA[i] : null;
    const b = i < sliceB.length ? sliceB[i] : null;
    if (a !== b) {
      if (firstDiffOffset === null) firstDiffOffset = offset + i;
      diffs.push({ offset: offset + i, byteA: a, byteB: b });
    }
  }
  const similarityPct = maxLen === 0 ? 100 : Math.round(((maxLen - diffs.length) / maxLen) * 1000) / 10;
  return {
    offset,
    windowLength,
    sizeA: fileA.size,
    sizeB: fileB.size,
    comparedBytes: maxLen,
    diffCount: diffs.length,
    similarityPct,
    firstDiffOffset,
    diffs
  };
}

export function compareTextLines(textA: string, textB: string): TextDiffResult {
  const linesA = textA.split(/\r?\n/);
  const linesB = textB.split(/\r?\n/);
  const n = linesA.length;
  const m = linesB.length;

  // Bounded DP LCS for typical text files; fallback to linear greedy diff if very large
  if (n * m > 250_000) {
    const out: TextDiffLine[] = [];
    const max = Math.max(n, m);
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (let i = 0; i < max; i++) {
      const a = i < n ? linesA[i] : undefined;
      const b = i < m ? linesB[i] : undefined;
      if (a === b && a !== undefined) {
        out.push({ type: 'equal', lineA: i + 1, lineB: i + 1, text: a });
        unchanged++;
      } else {
        if (a !== undefined) {
          out.push({ type: 'remove', lineA: i + 1, lineB: null, text: a });
          removed++;
        }
        if (b !== undefined) {
          out.push({ type: 'add', lineA: null, lineB: i + 1, text: b });
          added++;
        }
      }
    }
    return { lines: out, added, removed, unchanged, identical: added === 0 && removed === 0 };
  }

  const dp: Int32Array[] = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = linesA[i] === linesB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: TextDiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  while (i < n && j < m) {
    if (linesA[i] === linesB[j]) {
      result.push({ type: 'equal', lineA: i + 1, lineB: j + 1, text: linesA[i] });
      unchanged++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'remove', lineA: i + 1, lineB: null, text: linesA[i] });
      removed++;
      i++;
    } else {
      result.push({ type: 'add', lineA: null, lineB: j + 1, text: linesB[j] });
      added++;
      j++;
    }
  }
  while (i < n) {
    result.push({ type: 'remove', lineA: i + 1, lineB: null, text: linesA[i] });
    removed++;
    i++;
  }
  while (j < m) {
    result.push({ type: 'add', lineA: null, lineB: j + 1, text: linesB[j] });
    added++;
    j++;
  }

  return { lines: result, added, removed, unchanged, identical: added === 0 && removed === 0 };
}

export async function inspectFileDetails(file: File): Promise<FileInspectorReport> {
  const sampleLimit = 64 * 1024;
  const sample = await readBlobSlice(file, 0, sampleLimit);
  const magic = detectMagicBytes(sample.subarray(0, 4096), file.name, file.type);

  const counts = new Uint32Array(256);
  let nullBytes = 0;
  let printableBytes = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    counts[b]++;
    if (b === 0) nullBytes++;
    if ((b >= 0x20 && b <= 0x7e) || b === 0x09 || b === 0x0a || b === 0x0d) printableBytes++;
  }

  let entropy = 0;
  if (sample.length > 0) {
    for (let i = 0; i < 256; i++) {
      if (counts[i] === 0) continue;
      const p = counts[i] / sample.length;
      entropy -= p * Math.log2(p);
    }
  }

  const lineCountSample = magic.isText
    ? new TextDecoder('utf-8', { fatal: false }).decode(sample).split(/\r?\n/).length
    : null;

  const sha256 = file.size <= 32 * 1024 * 1024
    ? await hashBlobSha256Chunked(file)
    : `${sha256HexBytes(sample)} (first 64 KB)`;

  return {
    name: file.name,
    size: file.size,
    sizeFormatted: formatBytes(file.size),
    lastModified: file.lastModified,
    lastModifiedIso: file.lastModified ? new Date(file.lastModified).toISOString() : '—',
    declaredMime: file.type || 'application/octet-stream',
    magic,
    sampledBytes: sample.length,
    entropyBitsPerByte: Math.round(entropy * 100) / 100,
    nullByteRatioPct: sample.length ? Math.round((nullBytes / sample.length) * 1000) / 10 : 0,
    printableRatioPct: sample.length ? Math.round((printableBytes / sample.length) * 1000) / 10 : 0,
    lineCountSample,
    sha256
  };
}

export function analyzeFileSizes(items: Array<{ name: string; path?: string; size: number; lastModified?: number }>): FileSizeAnalysisResult {
  const normalized: AnalyzedFileItem[] = items.map((f) => ({
    name: f.name,
    path: f.path || f.name,
    size: f.size,
    extension: getExt(f.name) || '(none)',
    lastModified: f.lastModified ?? 0
  }));

  const sortedFiles = [...normalized].sort((a, b) => b.size - a.size);
  const totalFiles = sortedFiles.length;
  const totalBytes = sortedFiles.reduce((acc, f) => acc + f.size, 0);
  const averageBytes = totalFiles ? totalBytes / totalFiles : 0;

  let medianBytes = 0;
  if (totalFiles > 0) {
    const mid = Math.floor(totalFiles / 2);
    medianBytes = totalFiles % 2 === 1 ? sortedFiles[mid].size : (sortedFiles[mid - 1].size + sortedFiles[mid].size) / 2;
  }

  const buckets: SizeBucketStat[] = [
    { label: '< 10 KB', count: 0, totalBytes: 0 },
    { label: '10 KB – 100 KB', count: 0, totalBytes: 0 },
    { label: '100 KB – 1 MB', count: 0, totalBytes: 0 },
    { label: '1 MB – 10 MB', count: 0, totalBytes: 0 },
    { label: '> 10 MB', count: 0, totalBytes: 0 }
  ];

  const extMap = new Map<string, { count: number; totalBytes: number }>();
  for (const f of sortedFiles) {
    const idx =
      f.size < 10 * 1024 ? 0 :
      f.size < 100 * 1024 ? 1 :
      f.size < 1024 * 1024 ? 2 :
      f.size < 10 * 1024 * 1024 ? 3 : 4;
    buckets[idx].count++;
    buckets[idx].totalBytes += f.size;

    const ex = extMap.get(f.extension) ?? { count: 0, totalBytes: 0 };
    ex.count++;
    ex.totalBytes += f.size;
    extMap.set(f.extension, ex);
  }

  const byExtension: ExtensionSizeStat[] = Array.from(extMap.entries())
    .map(([extension, stat]) => ({
      extension,
      count: stat.count,
      totalBytes: stat.totalBytes,
      sharePct: totalBytes > 0 ? Math.round((stat.totalBytes / totalBytes) * 1000) / 10 : 0
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes);

  return {
    totalFiles,
    totalBytes,
    averageBytes,
    medianBytes,
    largestFile: sortedFiles[0] ?? null,
    smallestFile: sortedFiles[sortedFiles.length - 1] ?? null,
    buckets,
    byExtension,
    sortedFiles
  };
}

export function buildFolderInspection(items: Array<{ name: string; relativePath?: string; size: number; lastModified?: number }>): FolderInspectionResult {
  const flatFiles: AnalyzedFileItem[] = items.map((f) => {
    const p = (f.relativePath || f.name).replace(/\\/g, '/').replace(/^\/+/, '');
    return {
      name: f.name,
      path: p,
      size: f.size,
      extension: getExt(f.name) || '(none)',
      lastModified: f.lastModified ?? 0
    };
  });

  const roots: FolderTreeNode[] = [];
  const dirMap = new Map<string, FolderTreeNode>();
  let maxDepth = 0;

  const ensureDir = (dirPath: string): FolderTreeNode[] => {
    if (!dirPath) return roots;
    const hit = dirMap.get(dirPath);
    if (hit) return hit.children;
    const parts = dirPath.split('/');
    const name = parts[parts.length - 1];
    const parent = parts.slice(0, -1).join('/');
    const parentChildren = ensureDir(parent);
    const node: FolderTreeNode = {
      name,
      path: dirPath,
      isDirectory: true,
      size: 0,
      fileCount: 0,
      extension: '',
      children: []
    };
    dirMap.set(dirPath, node);
    parentChildren.push(node);
    return node.children;
  };

  for (const file of flatFiles) {
    const parts = file.path.split('/').filter(Boolean);
    maxDepth = Math.max(maxDepth, parts.length);
    const dirPath = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
    const parentList = ensureDir(dirPath);
    parentList.push({
      name: parts[parts.length - 1] ?? file.name,
      path: file.path,
      isDirectory: false,
      size: file.size,
      fileCount: 1,
      extension: file.extension,
      children: []
    });
  }

  const rollup = (nodes: FolderTreeNode[]): { size: number; files: number } => {
    let size = 0;
    let files = 0;
    nodes.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || b.size - a.size || a.name.localeCompare(b.name));
    for (const n of nodes) {
      if (n.isDirectory) {
        const sub = rollup(n.children);
        n.size = sub.size;
        n.fileCount = sub.files;
      }
      size += n.size;
      files += n.fileCount;
    }
    nodes.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || b.size - a.size || a.name.localeCompare(b.name));
    return { size, files };
  };
  rollup(roots);

  const analysis = analyzeFileSizes(flatFiles.map((f) => ({ name: f.name, path: f.path, size: f.size, lastModified: f.lastModified })));
  const rootName = roots.length === 1 && roots[0].isDirectory ? roots[0].name : 'Selected Files';

  return {
    rootName,
    totalFiles: flatFiles.length,
    totalFolders: dirMap.size,
    totalBytes: analysis.totalBytes,
    maxDepth,
    tree: roots,
    byExtension: analysis.byExtension,
    flatFiles
  };
}

export function exportFolderReportCsv(report: FolderInspectionResult): string {
  const esc = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const lines = ['path,name,extension,size_bytes,size_readable'];
  for (const f of report.flatFiles) {
    lines.push([esc(f.path), esc(f.name), esc(f.extension), String(f.size), esc(formatBytes(f.size))].join(','));
  }
  return lines.join('\n');
}

export function computeBatchImageDimensions(
  srcWidth: number,
  srcHeight: number,
  mode: 'keep' | 'max-width' | 'exact' | 'percent',
  targetWidth: number,
  targetHeight: number,
  scalePercent: number,
  keepAspect: boolean
): { width: number; height: number } {
  const w = Math.max(1, srcWidth);
  const h = Math.max(1, srcHeight);
  if (mode === 'keep') return { width: w, height: h };
  if (mode === 'percent') {
    const s = Math.max(1, Math.min(400, scalePercent)) / 100;
    return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
  }
  if (mode === 'max-width') {
    const maxW = Math.max(1, targetWidth);
    if (w <= maxW) return { width: w, height: h };
    return { width: maxW, height: Math.max(1, Math.round((h * maxW) / w)) };
  }
  const outW = Math.max(1, targetWidth || w);
  if (keepAspect) {
    return { width: outW, height: Math.max(1, Math.round((h * outW) / w)) };
  }
  return { width: outW, height: Math.max(1, targetHeight || h) };
}
