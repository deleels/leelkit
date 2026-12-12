import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Archive, Download, FilePlus2, FileUp, Play, Trash2 } from 'lucide-react';
import {
  createZipArchive,
  formatBytes,
  inspectZipArchive,
  type ZipCompressionLevel
} from '../../engines/zip-binary-engine';
import { useToolShell } from '../../components/shell/ToolShell';

interface ArchiveDraftItem {
  id: string;
  path: string;
  data: Uint8Array;
}

function downloadUint8(bytes: Uint8Array, fileName: string, mime = 'application/octet-stream') {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function buildSampleZipBytes(): Uint8Array {
  return createZipArchive(
    [
      { path: 'README.md', data: '# LeelKit Sample Archive\n\nGenerated 100% locally in your browser with fflate.\n' },
      { path: 'src/config.json', data: JSON.stringify({ app: 'leelkit', local: true, level: 6 }, null, 2) },
      { path: 'src/hello.txt', data: 'Hello from inside the ZIP archive!\nLine two.\n' }
    ],
    6
  );
}

export function ZipCreateTool({
  initialFile,
  onClearInitialFile,
  allowOpenExisting = false
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
  allowOpenExisting?: boolean;
}) {
  const { setStatusText } = useToolShell();
  const filesRef = useRef<HTMLInputElement>(null);
  const existingZipRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<ArchiveDraftItem[]>([]);
  const [archiveName, setArchiveName] = useState('archive.zip');
  const [level, setLevel] = useState<ZipCompressionLevel>(6);
  const [newTextPath, setNewTextPath] = useState('notes.txt');
  const [newTextBody, setNewTextBody] = useState('');
  const [lastBuiltSize, setLastBuiltSize] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const appendFiles = useCallback(async (list: FileList | File[]) => {
    const arr = Array.from(list);
    const loaded: ArchiveDraftItem[] = [];
    for (const f of arr) {
      const buf = await f.arrayBuffer();
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      loaded.push({ id: `${f.name}-${Math.random().toString(36).slice(2, 8)}`, path: rel, data: new Uint8Array(buf) });
    }
    setItems((prev) => [...prev, ...loaded]);
    setLastBuiltSize(null);
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    if (allowOpenExisting && initialFile.name.toLowerCase().endsWith('.zip')) {
      void initialFile.arrayBuffer().then((buf) => {
        try {
          const parsed = inspectZipArchive(new Uint8Array(buf));
          setItems(
            parsed.entries
              .filter((e) => !e.isDirectory)
              .map((e) => ({ id: `${e.path}-${Math.random().toString(36).slice(2, 8)}`, path: e.path, data: e.data }))
          );
          setArchiveName(initialFile.name);
        } catch {
          void appendFiles([initialFile]);
        }
        onClearInitialFile?.();
      });
      return;
    }
    void appendFiles([initialFile]).then(() => onClearInitialFile?.());
  }, [initialFile, allowOpenExisting, appendFiles, onClearInitialFile]);

  const totalRawBytes = useMemo(() => items.reduce((acc, i) => acc + i.data.length, 0), [items]);

  useEffect(() => {
    setStatusText(
      items.length === 0
        ? 'Add files or virtual entries to build a ZIP archive'
        : `${items.length} entries queued (${formatBytes(totalRawBytes)} raw) · Level ${level}`
    );
  }, [items.length, totalRawBytes, level, setStatusText]);

  const handleOpenExistingZip = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = inspectZipArchive(new Uint8Array(await f.arrayBuffer()));
      setItems(
        parsed.entries
          .filter((entry) => !entry.isDirectory)
          .map((entry) => ({
            id: `${entry.path}-${Math.random().toString(36).slice(2, 8)}`,
            path: entry.path,
            data: entry.data
          }))
      );
      setArchiveName(f.name);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid ZIP file');
    }
    e.target.value = '';
  };

  const handleAddTextEntry = () => {
    const path = newTextPath.trim() || 'note.txt';
    const data = new TextEncoder().encode(newTextBody);
    setItems((prev) => [...prev, { id: `${path}-${Math.random().toString(36).slice(2, 8)}`, path, data }]);
    setNewTextBody('');
    setLastBuiltSize(null);
  };

  const handleBuildZip = () => {
    if (items.length === 0) return;
    const bytes = createZipArchive(items, level);
    setLastBuiltSize(bytes.length);
    const outName = archiveName.trim().endsWith('.zip') ? archiveName.trim() : `${archiveName.trim() || 'archive'}.zip`;
    downloadUint8(bytes, outName, 'application/zip');
    setStatusText(`Built ${outName} (${formatBytes(bytes.length)}) with fflate`);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={filesRef}
        type="file"
        multiple
        aria-label="Add files to ZIP"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) void appendFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {allowOpenExisting && (
        <input
          ref={existingZipRef}
          type="file"
          accept=".zip"
          aria-label="Open existing ZIP to edit"
          className="sr-only"
          onChange={(e) => void handleOpenExistingZip(e)}
        />
      )}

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

        {allowOpenExisting && (
          <button
            type="button"
            onClick={() => existingZipRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load Existing ZIP</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            const sample = inspectZipArchive(buildSampleZipBytes());
            setItems(
              sample.entries
                .filter((e) => !e.isDirectory)
                .map((e) => ({ id: `${e.path}-${Math.random().toString(36).slice(2, 8)}`, path: e.path, data: e.data }))
            );
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample Entries</span>
        </button>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Level:</span>
          <select
            aria-label="ZIP compression level"
            value={level}
            onChange={(e) => setLevel(Number(e.target.value) as ZipCompressionLevel)}
            className="jk-select py-1 text-xs"
          >
            <option value={0}>0 (Store)</option>
            <option value={1}>1 (Fastest)</option>
            <option value={6}>6 (Balanced)</option>
            <option value={9}>9 (Maximum)</option>
          </select>
        </label>

        <input
          type="text"
          aria-label="Output ZIP filename"
          value={archiveName}
          onChange={(e) => setArchiveName(e.target.value)}
          className="jk-input py-1 px-2 text-xs font-mono-jk w-40"
        />

        <button
          type="button"
          onClick={handleBuildZip}
          disabled={items.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer ms-auto disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Build & Download ZIP</span>
        </button>
      </div>

      {error && <div className="p-3 jk-surface bg-[var(--accent-danger)] text-[#111111] text-xs font-bold">{error}</div>}
      {lastBuiltSize !== null && (
        <div role="status" className="p-3 jk-surface bg-[var(--accent-success)] text-[#111111] text-xs font-extrabold">
          Archive generated: {formatBytes(lastBuiltSize)} (from {formatBytes(totalRawBytes)} raw).
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 jk-surface p-4 space-y-2.5">
          <h2 className="font-mono-jk text-xs font-extrabold uppercase">Add Virtual Text Entry</h2>
          <input
            type="text"
            aria-label="Entry path inside ZIP"
            value={newTextPath}
            onChange={(e) => setNewTextPath(e.target.value)}
            placeholder="docs/readme.txt"
            className="jk-input py-1.5 px-2 text-xs font-mono-jk"
          />
          <textarea
            aria-label="Entry text content"
            value={newTextBody}
            onChange={(e) => setNewTextBody(e.target.value)}
            rows={5}
            placeholder="Paste text content to include inside the ZIP..."
            className="jk-input p-2 text-xs font-mono-jk"
          />
          <button
            type="button"
            onClick={handleAddTextEntry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Entry to Archive</span>
          </button>
        </div>

        <div className="lg:col-span-7 jk-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between pb-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <h2 className="font-mono-jk text-xs font-extrabold uppercase">Archive Contents ({items.length})</h2>
            <span className="font-mono-jk text-xs text-[var(--ink-muted)]">{formatBytes(totalRawBytes)} raw</span>
          </div>

          {items.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
              No entries yet. Upload files, add a virtual text file, or click Load Sample Entries.
            </div>
          ) : (
            <ul data-testid="zip-draft-list" className="space-y-1.5 max-h-80 overflow-auto">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-2 p-2 bg-[var(--bg-subtle)] rounded">
                  <input
                    type="text"
                    aria-label={`Path for ${item.path}`}
                    value={item.path}
                    onChange={(e) =>
                      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, path: e.target.value } : x)))
                    }
                    className="jk-input py-1 px-2 text-xs font-mono-jk flex-1"
                  />
                  <span className="font-mono-jk text-[11px] text-[var(--ink-muted)] shrink-0">{formatBytes(item.data.length)}</span>
                  <button
                    type="button"
                    aria-label={`Download ${item.path}`}
                    onClick={() => downloadUint8(item.data, item.path.split('/').pop() || 'file.bin')}
                    className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${item.path}`}
                    onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                    className="p-1.5 bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
