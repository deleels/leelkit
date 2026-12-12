import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  File,
  FileUp,
  Folder,
  Play
} from 'lucide-react';
import {
  createZipArchive,
  decodeEntryText,
  formatBytes,
  formatHexRows,
  inspectZipArchive,
  type ZipEntryInfo,
  type ZipInspectResult,
  type ZipTreeNode
} from '../../engines/zip-binary-engine';
import { useToolShell } from '../../components/shell/ToolShell';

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
      { path: 'src/hello.txt', data: 'Hello from inside the ZIP archive!\nLine two.\n' },
      { path: 'assets/sample.bin', data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xde, 0xad, 0xbe, 0xef]) }
    ],
    6
  );
}

function ZipTreeBranch({
  nodes,
  depth,
  selectedPath,
  onSelect
}: {
  nodes: ZipTreeNode[];
  depth: number;
  selectedPath: string;
  onSelect: (entry: ZipEntryInfo) => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  return (
    <ul className="space-y-0.5">
      {nodes.map((node) => {
        const isClosed = Boolean(collapsed[node.path]);
        if (node.isDirectory) {
          return (
            <li key={node.path}>
              <button
                type="button"
                onClick={() => setCollapsed((p) => ({ ...p, [node.path]: !p[node.path] }))}
                className="w-full flex items-center gap-1.5 py-1 px-2 text-start text-xs font-bold hover:bg-[var(--bg-subtle)] rounded cursor-pointer"
                style={{ paddingInlineStart: `${depth * 14 + 8}px` }}
              >
                {isClosed ? <ChevronRight className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
                <Folder className="w-3.5 h-3.5 shrink-0 text-[#b45309]" aria-hidden="true" />
                <span className="truncate">{node.name}</span>
                <span className="ms-auto font-mono-jk text-[11px] text-[var(--ink-muted)]">{formatBytes(node.size)}</span>
              </button>
              {!isClosed && <ZipTreeBranch nodes={node.children} depth={depth + 1} selectedPath={selectedPath} onSelect={onSelect} />}
            </li>
          );
        }
        const active = node.entry?.path === selectedPath;
        return (
          <li key={node.path}>
            <button
              type="button"
              onClick={() => node.entry && onSelect(node.entry)}
              className={`w-full flex items-center gap-1.5 py-1 px-2 text-start text-xs font-mono-jk rounded cursor-pointer ${
                active ? 'bg-[var(--accent-primary)] text-[#111111] font-extrabold' : 'hover:bg-[var(--bg-subtle)]'
              }`}
              style={{ paddingInlineStart: `${depth * 14 + 22}px` }}
            >
              <File className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{node.name}</span>
              <span className="ms-auto text-[11px] opacity-75">{formatBytes(node.size)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function EntryPreviewPane({ entry }: { entry: ZipEntryInfo | null }) {
  const [imgUrl, setImgUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!entry || entry.previewKind !== 'image' || !entry.previewMime) {
      setImgUrl(null);
      return;
    }
    const copy = new Uint8Array(entry.data.byteLength);
    copy.set(entry.data);
    const url = URL.createObjectURL(new Blob([copy.buffer], { type: entry.previewMime }));
    setImgUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [entry]);

  if (!entry) {
    return (
      <div className="p-8 text-center text-xs text-[var(--ink-muted)]">
        Select any file from the archive tree to preview its contents or extract it.
      </div>
    );
  }

  const textPreview = entry.previewKind === 'text' ? decodeEntryText(entry.data) : null;
  const hexPreview = entry.previewKind === 'binary' ? formatHexRows(entry.data.subarray(0, 256), 0, 16) : [];

  return (
    <div data-testid="zip-entry-preview" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2" style={{ borderBlockEnd: 'var(--border)' }}>
        <div className="min-w-0">
          <div className="font-mono-jk text-xs font-extrabold truncate">{entry.path}</div>
          <div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
            {formatBytes(entry.uncompressedSize)} raw · {formatBytes(entry.compressedSize)} compressed ({entry.compressionMethod}) · CRC32 {entry.crc32}
          </div>
        </div>
        <button
          type="button"
          onClick={() => downloadUint8(entry.data, entry.name, entry.previewMime || 'application/octet-stream')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Extract File</span>
        </button>
      </div>

      {entry.previewKind === 'image' && imgUrl ? (
        <div className="p-3 bg-[var(--bg-subtle)] rounded flex justify-center">
          <img src={imgUrl} alt={entry.name} className="max-h-72 object-contain" />
        </div>
      ) : textPreview ? (
        <pre className="p-3 bg-[var(--bg-subtle)] rounded font-mono-jk text-xs overflow-auto max-h-80 whitespace-pre-wrap break-words">
          {textPreview.text}
          {textPreview.truncated ? '\n... (preview truncated to 256 KB)' : ''}
        </pre>
      ) : (
        <div className="p-3 bg-[var(--bg-subtle)] rounded font-mono-jk text-xs overflow-x-auto space-y-1">
          {hexPreview.map((r) => (
            <div key={r.offset} className="flex gap-3 whitespace-nowrap">
              <span className="text-[var(--ink-muted)]">{r.offsetHex}</span>
              <span>{r.hexCells.join(' ')}</span>
              <span className="text-[var(--ink-muted)]">{r.ascii}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ZipBrowserTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [archiveName, setArchiveName] = useState('');
  const [parsed, setParsed] = useState<ZipInspectResult | null>(null);
  const [selected, setSelected] = useState<ZipEntryInfo | null>(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadZipBytes = useCallback((bytes: Uint8Array, name: string) => {
    try {
      const info = inspectZipArchive(bytes);
      setParsed(info);
      setArchiveName(name);
      setError(null);
      const firstFile = info.entries.find((e) => !e.isDirectory) ?? null;
      setSelected(firstFile);
      setStatusText(`${name}: ${info.totalFiles} files (${formatBytes(info.totalUncompressed)} uncompressed)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse ZIP archive');
      setParsed(null);
    }
  }, [setStatusText]);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void initialFile.arrayBuffer().then((buf) => {
      if (!active) return;
      loadZipBytes(new Uint8Array(buf), initialFile.name);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, loadZipBytes, onClearInitialFile]);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      void f.arrayBuffer().then((buf) => loadZipBytes(new Uint8Array(buf), f.name));
    }
    e.target.value = '';
  };

  const filteredEntries = useMemo(() => {
    if (!parsed) return [];
    const q = filter.trim().toLowerCase();
    return parsed.entries.filter((e) => !e.isDirectory && (!q || e.path.toLowerCase().includes(q)));
  }, [parsed, filter]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        aria-label="Upload ZIP archive"
        accept=".zip,.docx,.xlsx,.pptx,.apk,.jar,.epub"
        className="sr-only"
        onChange={handleUpload}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Open ZIP Archive</span>
        </button>

        <button
          type="button"
          onClick={() => loadZipBytes(buildSampleZipBytes(), 'sample-archive.zip')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample ZIP</span>
        </button>

        {parsed && (
          <div className="ms-auto flex flex-wrap items-center gap-2 font-mono-jk text-xs">
            <span className="jk-pill jk-pill-mint">{parsed.totalFiles} files</span>
            <span className="jk-pill">{formatBytes(parsed.totalUncompressed)}</span>
            <span className="jk-pill jk-pill-yellow">{parsed.compressionRatioPct}% saved</span>
          </div>
        )}
      </div>

      {error && <div className="p-3 jk-surface bg-[var(--accent-danger)] text-[#111111] text-xs font-bold">{error}</div>}

      {parsed ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 jk-surface p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 pb-2" style={{ borderBlockEnd: 'var(--border)' }}>
              <span className="font-mono-jk text-xs font-extrabold uppercase truncate">{archiveName}</span>
            </div>
            <input
              type="text"
              aria-label="Filter archive entries"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter entries by path..."
              className="jk-input py-1 px-2 text-xs font-mono-jk"
            />
            <div data-testid="zip-tree" className="max-h-[420px] overflow-auto">
              {filter.trim() ? (
                <ul className="space-y-1">
                  {filteredEntries.map((entry) => (
                    <li key={entry.path}>
                      <button
                        type="button"
                        onClick={() => setSelected(entry)}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1 text-xs font-mono-jk rounded cursor-pointer ${
                          selected?.path === entry.path ? 'bg-[var(--accent-primary)] text-[#111111] font-bold' : 'hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <span className="truncate">{entry.path}</span>
                        <span className="shrink-0 text-[11px] opacity-75">{formatBytes(entry.uncompressedSize)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <ZipTreeBranch nodes={parsed.tree} depth={0} selectedPath={selected?.path ?? ''} onSelect={setSelected} />
              )}
            </div>
          </div>

          <div className="lg:col-span-7 jk-surface p-4">
            <EntryPreviewPane entry={selected} />
          </div>
        </div>
      ) : (
        <div className="p-8 jk-surface text-center text-sm text-[var(--ink-muted)]">
          Open any `.zip` (or `.docx`, `.xlsx`, `.apk`) file or load the sample ZIP to browse its folder tree and extract entries.
        </div>
      )}
    </div>
  );
}
