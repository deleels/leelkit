import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CopyCheck,
  Download,
  FileDiff,
  FileUp,
  FolderUp,
  Play,
  Trash2
} from 'lucide-react';
import {
  compareBinaryFilesSlice,
  compareTextLines,
  createZipArchive,
  formatBytes,
  groupDuplicateFiles,
  hashBlobSha256Chunked,
  type BinarySliceCompareResult,
  type DuplicateFileInput
} from '../../engines/zip-binary-engine';
import { useToolShell } from '../../components/shell/ToolShell';

function downloadBytes(bytes: Uint8Array, name: string, mime: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function FileCompareTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const refA = useRef<HTMLInputElement>(null);
  const refB = useRef<HTMLInputElement>(null);
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [mode, setMode] = useState<'text' | 'binary'>('text');
  const [textA, setTextA] = useState('');
  const [textB, setTextB] = useState('');
  const [offset, setOffset] = useState(0);
  const [binResult, setBinResult] = useState<BinarySliceCompareResult | null>(null);
  const windowLen = 256;

  const loadIntoSlot = useCallback(async (slot: 'a' | 'b', f: File) => {
    if (slot === 'a') setFileA(f);
    else setFileB(f);
    const txt = f.size <= 2 * 1024 * 1024 ? await f.text() : '';
    if (slot === 'a') setTextA(txt);
    else setTextB(txt);
    setOffset(0);
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    void loadIntoSlot('a', initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, loadIntoSlot, onClearInitialFile]);

  const textDiff = useMemo(() => compareTextLines(textA, textB), [textA, textB]);

  useEffect(() => {
    if (mode !== 'binary' || !fileA || !fileB) {
      setBinResult(null);
      return;
    }
    let active = true;
    void compareBinaryFilesSlice(fileA, fileB, offset, windowLen).then((res) => {
      if (active) setBinResult(res);
    });
    return () => {
      active = false;
    };
  }, [mode, fileA, fileB, offset]);

  useEffect(() => {
    if (mode === 'text') {
      setStatusText(
        textDiff.identical
          ? 'Text contents are identical'
          : `+${textDiff.added} added · -${textDiff.removed} removed · ${textDiff.unchanged} unchanged`
      );
    } else if (binResult) {
      setStatusText(
        `Window ${binResult.offset}..${binResult.offset + binResult.comparedBytes}: ${binResult.diffCount} differing bytes (${binResult.similarityPct}% match)`
      );
    } else {
      setStatusText('Choose two files or load a sample pair to compare');
    }
  }, [mode, textDiff, binResult, setStatusText]);

  const loadSamples = () => {
    const a = new File(['{\n  "name": "leelkit",\n  "version": 1,\n  "offline": true\n}\n'], 'config-v1.json', { type: 'application/json' });
    const b = new File(['{\n  "name": "leelkit",\n  "version": 2,\n  "offline": true,\n  "target": "ext"\n}\n'], 'config-v2.json', { type: 'application/json' });
    void loadIntoSlot('a', a);
    void loadIntoSlot('b', b);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={refA}
        type="file"
        aria-label="Choose File A"
        className="sr-only"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const f = e.target.files?.[0];
          if (f) void loadIntoSlot('a', f);
          e.target.value = '';
        }}
      />
      <input
        ref={refB}
        type="file"
        aria-label="Choose File B"
        className="sr-only"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const f = e.target.files?.[0];
          if (f) void loadIntoSlot('b', f);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => refA.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>File A: {fileA ? fileA.name : 'Choose'}</span>
        </button>

        <button
          type="button"
          onClick={() => refB.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>File B: {fileB ? fileB.name : 'Choose'}</span>
        </button>

        <button
          type="button"
          onClick={loadSamples}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample Pair</span>
        </button>

        <div className="inline-flex rounded overflow-hidden border border-[var(--line)] ms-auto">
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`px-3 py-1 text-xs font-bold cursor-pointer ${mode === 'text' ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`}
          >
            Text Diff
          </button>
          <button
            type="button"
            onClick={() => setMode('binary')}
            className={`px-3 py-1 text-xs font-bold cursor-pointer ${mode === 'binary' ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`}
          >
            Binary Byte Diff
          </button>
        </div>
      </div>

      {mode === 'text' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="jk-surface p-3 space-y-1.5">
              <label htmlFor="compare-text-a" className="font-mono-jk text-xs font-extrabold uppercase">File A Text</label>
              <textarea
                id="compare-text-a"
                value={textA}
                onChange={(e) => setTextA(e.target.value)}
                rows={7}
                placeholder="Upload File A or paste text..."
                className="jk-input p-2 font-mono-jk text-xs"
              />
            </div>
            <div className="jk-surface p-3 space-y-1.5">
              <label htmlFor="compare-text-b" className="font-mono-jk text-xs font-extrabold uppercase">File B Text</label>
              <textarea
                id="compare-text-b"
                value={textB}
                onChange={(e) => setTextB(e.target.value)}
                rows={7}
                placeholder="Upload File B or paste text..."
                className="jk-input p-2 font-mono-jk text-xs"
              />
            </div>
          </div>

          <div className="jk-surface overflow-hidden">
            <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
              <span className="font-mono-jk text-xs font-extrabold uppercase flex items-center gap-1.5">
                <FileDiff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Line-by-Line Diff</span>
              </span>
              <div className="flex items-center gap-2 font-mono-jk text-xs">
                <span className="jk-pill jk-pill-mint">+{textDiff.added}</span>
                <span className="jk-pill bg-[var(--accent-danger)] text-[#111111]">-{textDiff.removed}</span>
              </div>
            </div>
            <div data-testid="file-compare-diff" className="max-h-96 overflow-auto font-mono-jk text-xs divide-y divide-[var(--bg-subtle)]">
              {textDiff.lines.map((line, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2 px-3 py-1 ${
                    line.type === 'add'
                      ? 'bg-[#6ee7b7]/25'
                      : line.type === 'remove'
                        ? 'bg-[#ff6b5e]/25'
                        : ''
                  }`}
                >
                  <span className="w-8 text-end text-[var(--ink-muted)] select-none">{line.lineA ?? ''}</span>
                  <span className="w-8 text-end text-[var(--ink-muted)] select-none">{line.lineB ?? ''}</span>
                  <span className="w-4 font-bold select-none">{line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}</span>
                  <span className="whitespace-pre-wrap break-all flex-1">{line.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="jk-surface p-4 space-y-3">
          {!fileA || !fileB ? (
            <div className="p-6 text-center text-sm text-[var(--ink-muted)]">
              Select both File A and File B (or click Load Sample Pair) to compare binary slices via <code>File.slice()</code>.
            </div>
          ) : binResult ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="jk-pill">A: {formatBytes(binResult.sizeA)}</span>
                <span className="jk-pill">B: {formatBytes(binResult.sizeB)}</span>
                <span className="jk-pill jk-pill-yellow">{binResult.diffCount} diffs in window</span>
                <span className="jk-pill jk-pill-mint">{binResult.similarityPct}% match</span>
                <div className="ms-auto inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={offset <= 0}
                    onClick={() => setOffset((p) => Math.max(0, p - windowLen))}
                    className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <span className="font-mono-jk text-xs px-2">Offset 0x{offset.toString(16).toUpperCase()}</span>
                  <button
                    type="button"
                    disabled={offset + windowLen >= Math.max(fileA.size, fileB.size)}
                    onClick={() => setOffset((p) => p + windowLen)}
                    className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              {binResult.diffs.length === 0 ? (
                <div className="p-4 bg-[var(--bg-subtle)] rounded text-xs font-bold">
                  All {binResult.comparedBytes} bytes in this slice window are identical.
                </div>
              ) : (
                <div className="max-h-80 overflow-auto">
                  <table className="w-full text-xs font-mono-jk text-start">
                    <thead>
                      <tr className="bg-[var(--bg-subtle)]">
                        <th className="p-2 text-start">Offset</th>
                        <th className="p-2 text-start">File A</th>
                        <th className="p-2 text-start">File B</th>
                      </tr>
                    </thead>
                    <tbody>
                      {binResult.diffs.map((d) => (
                        <tr key={d.offset} className="border-t border-[var(--bg-subtle)]">
                          <td className="p-2">0x{d.offset.toString(16).padStart(8, '0').toUpperCase()}</td>
                          <td className="p-2">{d.byteA === null ? 'EOF' : `0x${d.byteA.toString(16).padStart(2, '0').toUpperCase()}`}</td>
                          <td className="p-2">{d.byteB === null ? 'EOF' : `0x${d.byteB.toString(16).padStart(2, '0').toUpperCase()}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

interface StoredDupFile {
  meta: DuplicateFileInput;
  file: File;
}

export function DuplicateFilesTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<StoredDupFile[]>([]);
  const [hashing, setHashing] = useState(false);

  const addAndHashFiles = useCallback(async (list: FileList | File[]) => {
    const arr = Array.from(list);
    if (arr.length === 0) return;
    setHashing(true);
    const added: StoredDupFile[] = [];
    for (const f of arr) {
      const hash = await hashBlobSha256Chunked(f);
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      added.push({
        file: f,
        meta: {
          id: `${rel}-${Math.random().toString(36).slice(2, 8)}`,
          name: f.name,
          path: rel,
          size: f.size,
          lastModified: f.lastModified,
          hash
        }
      });
    }
    setEntries((prev) => [...prev, ...added]);
    setHashing(false);
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    void addAndHashFiles([initialFile]).then(() => onClearInitialFile?.());
  }, [initialFile, addAndHashFiles, onClearInitialFile]);

  const analysis = useMemo(() => groupDuplicateFiles(entries.map((e) => e.meta)), [entries]);

  useEffect(() => {
    setStatusText(
      hashing
        ? 'Computing streaming SHA-256 hashes...'
        : `${analysis.totalFiles} files scanned · ${analysis.duplicateGroups.length} duplicate groups · ${formatBytes(analysis.reclaimableBytes)} reclaimable`
    );
  }, [analysis, hashing, setStatusText]);

  const loadSampleDuplicates = () => {
    const payloadA = 'identical-content-payload-alpha-12345';
    const payloadB = 'unique-payload-beta-999';
    const files = [
      new File([payloadA], 'report-final.txt', { type: 'text/plain' }),
      new File([payloadA], 'report-copy.txt', { type: 'text/plain' }),
      new File([payloadA], 'backup/report-v1.txt', { type: 'text/plain' }),
      new File([payloadB], 'notes.txt', { type: 'text/plain' })
    ];
    setEntries([]);
    void addAndHashFiles(files);
  };

  const downloadUniqueZip = async () => {
    const seen = new Set<string>();
    const items: Array<{ path: string; data: Uint8Array }> = [];
    for (const e of entries) {
      if (seen.has(e.meta.hash)) continue;
      seen.add(e.meta.hash);
      items.push({ path: e.meta.path, data: new Uint8Array(await e.file.arrayBuffer()) });
    }
    downloadBytes(createZipArchive(items, 6), 'deduplicated-files.zip', 'application/zip');
  };

  const downloadReportJson = () => {
    const bytes = new TextEncoder().encode(JSON.stringify(analysis, null, 2));
    downloadBytes(bytes, 'duplicate-report.json', 'application/json');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={filesRef}
        type="file"
        multiple
        aria-label="Upload multiple files to check duplicates"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) void addAndHashFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderRef}
        type="file"
        multiple
        webkitdirectory=""
        aria-label="Upload folder to check duplicates"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) void addAndHashFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => filesRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Files</span>
        </button>

        <button
          type="button"
          onClick={() => folderRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FolderUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Scan Folder</span>
        </button>

        <button
          type="button"
          onClick={loadSampleDuplicates}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample Set</span>
        </button>

        <button
          type="button"
          disabled={entries.length === 0}
          onClick={() => setEntries([])}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </button>

        {entries.length > 0 && (
          <div className="ms-auto flex items-center gap-2">
            <button
              type="button"
              onClick={downloadReportJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Report JSON</span>
            </button>
            <button
              type="button"
              onClick={() => void downloadUniqueZip()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <CopyCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Unique ZIP</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 jk-surface">
          <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">Scanned Files</div>
          <div className="text-xl font-extrabold">{analysis.totalFiles}</div>
        </div>
        <div className="p-3 jk-surface">
          <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">Unique Files</div>
          <div className="text-xl font-extrabold">{analysis.uniqueCount}</div>
        </div>
        <div className="p-3 jk-surface">
          <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">Duplicate Sets</div>
          <div className="text-xl font-extrabold">{analysis.duplicateGroups.length}</div>
        </div>
        <div className="p-3 jk-surface">
          <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">Reclaimable</div>
          <div className="text-xl font-extrabold">{formatBytes(analysis.reclaimableBytes)}</div>
        </div>
      </div>

      <div data-testid="duplicate-groups" className="space-y-3">
        {analysis.duplicateGroups.map((group) => (
          <div key={group.hash} className="p-4 jk-surface space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2" style={{ borderBlockEnd: 'var(--border)' }}>
              <span className="font-mono-jk text-xs font-extrabold">SHA-256: {group.hash.slice(0, 20)}...</span>
              <span className="jk-pill jk-pill-yellow">
                {group.files.length} copies · {formatBytes(group.wastedBytes)} wasted
              </span>
            </div>
            <ul className="space-y-1 font-mono-jk text-xs">
              {group.files.map((f, idx) => (
                <li key={f.id} className="flex items-center justify-between gap-2 px-2 py-1 bg-[var(--bg-subtle)] rounded">
                  <span className="truncate">{f.path}</span>
                  <span className="shrink-0 text-[11px] text-[var(--ink-muted)]">
                    {idx === 0 ? 'Original' : 'Duplicate'} · {formatBytes(f.size)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
