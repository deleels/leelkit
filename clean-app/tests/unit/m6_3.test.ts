import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import m63Tools from '../../src/tools/files/batch-m6-3';
import m63I18n from '../../src/i18n/tools/m6_3.json';

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));

import BatchM63Ui from '../../src/tools/files/batch-m6-3-ui';
import {
  analyzeFileSizes,
  applyBatchRenameRules,
  buildFolderInspection,
  compareBinaryFilesSlice,
  compareTextLines,
  computeBatchImageDimensions,
  createZipArchive,
  decodeEntryText,
  DEFAULT_BATCH_RENAME_RULE,
  detectFileMagicFromBlob,
  detectMagicBytes,
  exportFolderReportCsv,
  formatHexRows,
  groupDuplicateFiles,
  hashBlobSha256Chunked,
  inspectDataValues,
  inspectFileDetails,
  inspectZipArchive,
  readBlobSlice,
  searchPatternInFile,
  sha256HexBytes
} from '../../src/engines/zip-binary-engine';

const EXPECTED_SLUGS = [
  'batch-images',
  'batch-rename',
  'duplicate-files',
  'file-compare',
  'file-inspector',
  'file-size-analyzer',
  'file-type-detector',
  'folder-inspector',
  'hex-viewer',
  'zip-browser',
  'zip-create',
  'zip-tool'
] as const;

describe('M6.3 Batch Manifest & i18n Coverage', () => {
  it('registers all 12 M6.3 files tools with valid i18n metadata and lazy UI loader', () => {
    expect(m63Tools).toHaveLength(12);
    const slugs = m63Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of m63Tools) {
      expect(tool.category).toBe('files');
      expect(tool.milestone).toBe('M6.3');
      expect(typeof tool.load).toBe('function');
      const meta = (m63I18n as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.length).toBeGreaterThan(3);
      expect(meta.shortDesc.length).toBeGreaterThan(15);
    }
  });
});

describe('M6.3 Magic-Byte Detection & File.slice() Windowing', () => {
  it('detects all required binary and container magic-byte signatures', () => {
    const cases: Array<{ name: string; bytes: number[]; expectedExt: string; expectedFormat: string }> = [
      { name: 'doc.pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37], expectedExt: 'pdf', expectedFormat: 'PDF Document' },
      { name: 'img.png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], expectedExt: 'png', expectedFormat: 'PNG Image' },
      { name: 'img.jpg', bytes: [0xff, 0xd8, 0xff, 0xe0], expectedExt: 'jpg', expectedFormat: 'JPEG Image' },
      { name: 'anim.gif', bytes: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], expectedExt: 'gif', expectedFormat: 'GIF Image' },
      { name: 'pic.webp', bytes: [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], expectedExt: 'webp', expectedFormat: 'WebP Image' },
      { name: 'arc.zip', bytes: [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00], expectedExt: 'zip', expectedFormat: 'ZIP Archive' },
      { name: 'sheet.xlsx', bytes: [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00], expectedExt: 'xlsx', expectedFormat: 'Excel Workbook (XLSX)' },
      { name: 'app.apk', bytes: [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00], expectedExt: 'apk', expectedFormat: 'Android Package (APK)' },
      { name: 'clip.mp4', bytes: [0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d], expectedExt: 'mp4', expectedFormat: 'MP4 Media' },
      { name: 'clip.mov', bytes: [0, 0, 0, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20], expectedExt: 'mov', expectedFormat: 'QuickTime Movie (MOV)' },
      { name: 'track.mp3', bytes: [0x49, 0x44, 0x33, 0x03, 0x00], expectedExt: 'mp3', expectedFormat: 'MP3 Audio' },
      { name: 'sound.wav', bytes: [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45], expectedExt: 'wav', expectedFormat: 'WAV Audio' },
      { name: 'voice.ogg', bytes: [0x4f, 0x67, 0x67, 0x53, 0x00], expectedExt: 'ogg', expectedFormat: 'OGG Container' },
      { name: 'lossless.flac', bytes: [0x66, 0x4c, 0x61, 0x43, 0x00], expectedExt: 'flac', expectedFormat: 'FLAC Audio' },
      { name: 'mod.wasm', bytes: [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00], expectedExt: 'wasm', expectedFormat: 'WebAssembly Module (WASM)' },
      { name: 'bin.elf', bytes: [0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00], expectedExt: 'elf', expectedFormat: 'ELF Executable / Library' },
      { name: 'data.db', bytes: Array.from(new TextEncoder().encode('SQLite format 3\0')), expectedExt: 'sqlite', expectedFormat: 'SQLite 3 Database' },
      { name: 'log.gz', bytes: [0x1f, 0x8b, 0x08, 0x00], expectedExt: 'gz', expectedFormat: 'GZIP Archive' }
    ];

    for (const c of cases) {
      const res = detectMagicBytes(new Uint8Array(c.bytes), c.name);
      expect(res.extension).toBe(c.expectedExt);
      expect(res.formatName).toContain(c.expectedFormat);
    }

    const mismatch = detectMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'fake.jpg');
    expect(mismatch.extension).toBe('png');
    expect(mismatch.extensionMismatch).toBe(true);
  });

  it('reads exclusively via File.slice() windows without loading whole blob into RAM', async () => {
    const payload = new Uint8Array(8192);
    payload.set([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37], 0);
    payload.set([0x4a, 0x45, 0x4c, 0x4c, 0x59], 5000);
    const realFile = new File([payload], 'huge-sim.pdf', { type: 'application/pdf' });
    const sliceSpy = vi.spyOn(realFile, 'slice');

    const magicRes = await detectFileMagicFromBlob(realFile, 4096);
    expect(magicRes.detection.extension).toBe('pdf');
    expect(sliceSpy).toHaveBeenCalledWith(0, 4096);

    const win = await readBlobSlice(realFile, 4992, 5024);
    expect(win.length).toBe(32);
    expect(sliceSpy).toHaveBeenCalledWith(4992, 5024);

    const hitOffset = await searchPatternInFile(realFile, 'JELLY', false, 0);
    expect(hitOffset).toBe(5000);

    // Also verify a simulated 10 GB Blob whose full arrayBuffer() throws is handled purely via slice()
    const hugeHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const hugeStub = {
      size: 10 * 1024 * 1024 * 1024,
      type: 'image/png',
      arrayBuffer: () => {
        throw new Error('Full arrayBuffer() must NOT be called');
      },
      slice: (start = 0, end = 4096) => new Blob([hugeHeader.subarray(start, Math.min(hugeHeader.length, end))])
    } as unknown as Blob;
    const hugeMagic = await detectFileMagicFromBlob(hugeStub, 4096);
    expect(hugeMagic.detection.extension).toBe('png');
  });
});

describe('M6.3 Hex Rows & Endian Data Inspector', () => {
  it('formats hex + ASCII rows and decodes little/big endian integers and float32', () => {
    const buf = new Uint8Array(16);
    const dv = new DataView(buf.buffer);
    dv.setInt16(0, -1234, true);
    dv.setUint32(2, 0x12345678, false);
    dv.setFloat32(8, 3.5, true);

    const rows = formatHexRows(buf, 0x100, 16);
    expect(rows).toHaveLength(1);
    expect(rows[0].offsetHex).toBe('00000100');
    expect(rows[0].hexCells).toHaveLength(16);

    const le = inspectDataValues(buf, 0, true);
    expect(le.int16).toBe(-1234);
    const be = inspectDataValues(buf, 2, false);
    expect(be.uint32).toBe(0x12345678);
    const fl = inspectDataValues(buf, 8, true);
    expect(fl.float32).toBeCloseTo(3.5, 4);
  });
});

describe('M6.3 ZIP Archive Engine (fflate)', () => {
  it('creates, inspects tree, extracts entries, and respects compression levels', () => {
    const repeatable = 'Jellykit offline ZIP compression test line.\n'.repeat(50);
    const storeZip = createZipArchive([{ path: 'docs/notes.txt', data: repeatable }], 0);
    const bestZip = createZipArchive([{ path: 'docs/notes.txt', data: repeatable }, { path: 'bin/a.bin', data: new Uint8Array([1, 2, 3, 4]) }], 9);

    expect(bestZip.length).toBeLessThan(storeZip.length);

    const inspected = inspectZipArchive(bestZip);
    expect(inspected.totalFiles).toBe(2);
    expect(inspected.tree.length).toBe(2);
    const notesEntry = inspected.entries.find((e) => e.path === 'docs/notes.txt');
    expect(notesEntry).toBeDefined();
    expect(decodeEntryText(notesEntry!.data).text).toBe(repeatable);
  });
});

describe('M6.3 Batch Rename, Duplicate SHA-256, File Compare & Folder/Size Analyzers', () => {
  it('applies batch rename rules and flags filename conflicts', () => {
    const files = [
      { id: '1', name: 'IMG_001.JPG', size: 10 },
      { id: '2', name: 'IMG_002.JPG', size: 10 }
    ];
    const res = applyBatchRenameRules(files, {
      ...DEFAULT_BATCH_RENAME_RULE,
      find: '^IMG_\\d+',
      replace: 'Vacation',
      useRegex: true,
      numberingEnabled: true,
      startNumber: 10,
      padDigits: 2,
      nameCase: 'kebab',
      extensionMode: 'lower'
    });
    expect(res.regexError).toBeNull();
    expect(res.items[0].newName).toBe('vacation_10.jpg');
    expect(res.items[1].newName).toBe('vacation_11.jpg');
    expect(res.items.every((i) => !i.conflict)).toBe(true);

    const conflictRes = applyBatchRenameRules(files, {
      ...DEFAULT_BATCH_RENAME_RULE,
      find: 'IMG_00\\d',
      replace: 'same',
      useRegex: true
    });
    expect(conflictRes.items.every((i) => i.conflict)).toBe(true);
  });

  it('computes exact FIPS 180-4 SHA-256 vectors via chunked File.slice() and groups duplicates', async () => {
    expect(sha256HexBytes(new Uint8Array(0))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256HexBytes(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

    const f1 = new File(['duplicate-content'], 'a.txt');
    const f2 = new File(['duplicate-content'], 'copy-a.txt');
    const f3 = new File(['different'], 'b.txt');
    const [h1, h2, h3] = await Promise.all([
      hashBlobSha256Chunked(f1, 4),
      hashBlobSha256Chunked(f2, 4),
      hashBlobSha256Chunked(f3, 4)
    ]);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);

    const grouped = groupDuplicateFiles([
      { id: '1', name: 'a.txt', path: 'a.txt', size: f1.size, lastModified: 0, hash: h1 },
      { id: '2', name: 'copy-a.txt', path: 'copy-a.txt', size: f2.size, lastModified: 0, hash: h2 },
      { id: '3', name: 'b.txt', path: 'b.txt', size: f3.size, lastModified: 0, hash: h3 }
    ]);
    expect(grouped.duplicateGroups).toHaveLength(1);
    expect(grouped.duplicateFileCount).toBe(1);
    expect(grouped.reclaimableBytes).toBe(f1.size);
  });

  it('compares binary slices and text lines accurately', async () => {
    const a = new File([new Uint8Array([1, 2, 3, 4])], 'a.bin');
    const b = new File([new Uint8Array([1, 9, 3, 4])], 'b.bin');
    const binDiff = await compareBinaryFilesSlice(a, b, 0, 16);
    expect(binDiff.diffCount).toBe(1);
    expect(binDiff.firstDiffOffset).toBe(1);

    const textDiff = compareTextLines('alpha\nbeta\ngamma', 'alpha\nbeta2\ngamma\ndelta');
    expect(textDiff.added).toBe(2);
    expect(textDiff.removed).toBe(1);
    expect(textDiff.unchanged).toBe(2);
  });

  it('analyzes file sizes, folder trees, file details, and batch image dimensions', async () => {
    const sampleFile = new File(['%PDF-1.7\nhello world\n'], 'report.pdf', { type: 'application/pdf' });
    const details = await inspectFileDetails(sampleFile);
    expect(details.magic.extension).toBe('pdf');
    expect(details.sha256).toHaveLength(64);

    const sizes = analyzeFileSizes([
      { name: 'a.png', size: 1024 },
      { name: 'b.png', size: 2048 },
      { name: 'c.mp4', size: 2_000_000 }
    ]);
    expect(sizes.totalFiles).toBe(3);
    expect(sizes.largestFile?.name).toBe('c.mp4');
    expect(sizes.byExtension[0].extension).toBe('mp4');

    const folder = buildFolderInspection([
      { name: 'index.ts', relativePath: 'proj/src/index.ts', size: 500 },
      { name: 'app.ts', relativePath: 'proj/src/app.ts', size: 700 }
    ]);
    expect(folder.totalFiles).toBe(2);
    expect(folder.totalFolders).toBe(2);
    expect(exportFolderReportCsv(folder)).toContain('"proj/src/index.ts"');

    expect(computeBatchImageDimensions(1600, 800, 'max-width', 800, 600, 50, true)).toEqual({ width: 800, height: 400 });
    expect(computeBatchImageDimensions(1000, 500, 'percent', 0, 0, 50, true)).toEqual({ width: 500, height: 250 });
  });
});

describe('M6.3 UI Components & initialFile Handoff', () => {
  it('mounts BatchM63Ui for hex-viewer and consumes initialFile via File.slice()', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const hexTool = m63Tools.find((t) => t.slug === 'hex-viewer')!;
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'test.png', {
      type: 'image/png'
    });
    let cleared = false;

    await act(async () => {
      root.render(
        createElement(BatchM63Ui, {
          tool: hexTool,
          initialFile: file,
          onClearInitialFile: () => {
            cleared = true;
          }
        })
      );
    });

    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(cleared).toBe(true);
      expect(container.querySelector('[data-testid="hex-grid"]')?.textContent).toContain('89');
    });

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
