import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Download, FileUp, Folder, FolderUp, Play } from 'lucide-react';
import {
  analyzeFileSizes,
  buildFolderInspection,
  exportFolderReportCsv,
  formatBytes,
  type FolderTreeNode
} from '../../engines/zip-binary-engine';
import { useToolShell } from '../../components/shell/ToolShell';

function triggerDownload(bytes: string, fileName: string, mime: string) {
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function FileSizeAnalyzerTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Array<{ name: string; path: string; size: number; lastModified: number }>>([]);

  const addFiles = useCallback((list: FileList | File[]) => {
    const mapped = Array.from(list).map((f) => ({
      name: f.name,
      path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
      size: f.size,
      lastModified: f.lastModified
    }));
    setItems((prev) => [...prev, ...mapped]);
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    addFiles([initialFile]);
    onClearInitialFile?.();
  }, [initialFile, addFiles, onClearInitialFile]);

  const report = useMemo(() => analyzeFileSizes(items), [items]);

  useEffect(() => {
    setStatusText(
      report.totalFiles === 0
        ? 'Select files or a folder to analyze file size distribution'
        : `${report.totalFiles} files · ${formatBytes(report.totalBytes)} total · Avg ${formatBytes(report.averageBytes)}`
    );
  }, [report, setStatusText]);

  const loadSample = () => {
    setItems([
      { name: 'video.mp4', path: 'media/video.mp4', size: 14_500_000, lastModified: Date.now() },
      { name: 'bundle.js', path: 'dist/bundle.js', size: 640_000, lastModified: Date.now() },
      { name: 'hero.png', path: 'assets/hero.png', size: 220_000, lastModified: Date.now() },
      { name: 'styles.css', path: 'dist/styles.css', size: 42_000, lastModified: Date.now() },
      { name: 'README.md', path: 'README.md', size: 3_200, lastModified: Date.now() }
    ]);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input ref={filesRef} type="file" multiple aria-label="Choose files to analyze size" className="sr-only" onChange={(e) => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = ''; }} />
      <input
        ref={folderRef}
        type="file"
        multiple
        webkitdirectory=""
        aria-label="Choose folder to analyze size"
        className="sr-only"
        onChange={(e) => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = ''; }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button type="button" onClick={() => filesRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" /><span>Add Files</span>
        </button>
        <button type="button" onClick={() => folderRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
          <FolderUp className="w-3.5 h-3.5" aria-hidden="true" /><span>Scan Folder</span>
        </button>
        <button type="button" onClick={loadSample} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
          <Play className="w-3.5 h-3.5" aria-hidden="true" /><span>Load Sample Dataset</span>
        </button>
        {items.length > 0 && (
          <button type="button" onClick={() => triggerDownload(JSON.stringify(report, null, 2), 'size-analysis.json', 'application/json')} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer ms-auto" style={{ borderRadius: 'var(--radius-sm)' }}>
            <Download className="w-3.5 h-3.5" aria-hidden="true" /><span>Export JSON</span>
          </button>
        )}
      </div>

      <div data-testid="size-analyzer-summary" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 jk-surface"><div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">Files</div><div className="text-xl font-extrabold">{report.totalFiles}</div></div>
        <div className="p-3 jk-surface"><div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">Total Size</div><div className="text-xl font-extrabold">{formatBytes(report.totalBytes)}</div></div>
        <div className="p-3 jk-surface"><div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">Average</div><div className="text-xl font-extrabold">{formatBytes(report.averageBytes)}</div></div>
        <div className="p-3 jk-surface"><div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">Median</div><div className="text-xl font-extrabold">{formatBytes(report.medianBytes)}</div></div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 jk-surface space-y-2.5">
          <h2 className="font-mono-jk text-xs font-extrabold uppercase pb-2" style={{ borderBlockEnd: 'var(--border)' }}>By Size Bucket</h2>
          {report.buckets.map((b) => (
            <div key={b.label} className="space-y-1 text-xs font-mono-jk">
              <div className="flex justify-between"><span>{b.label}</span><span>{b.count} files · {formatBytes(b.totalBytes)}</span></div>
              <div className="h-2.5 bg-[var(--bg-subtle)] rounded overflow-hidden border border-[var(--line)]">
                <div className="h-full bg-[var(--accent-success)]" style={{ width: `${report.totalBytes > 0 ? Math.max(2, (b.totalBytes / report.totalBytes) * 100) : 0}%` }} />
              </div>
            </div>
          ))}
        </div>

        <div className="p-4 jk-surface space-y-2.5">
          <h2 className="font-mono-jk text-xs font-extrabold uppercase pb-2" style={{ borderBlockEnd: 'var(--border)' }}>By Extension</h2>
          <div className="max-h-60 overflow-auto space-y-1.5 text-xs font-mono-jk">
            {report.byExtension.map((ex) => (
              <div key={ex.extension} className="flex items-center justify-between p-2 bg-[var(--bg-subtle)] rounded">
                <span className="font-bold">.{ex.extension} ({ex.count})</span>
                <span>{formatBytes(ex.totalBytes)} ({ex.sharePct}%)</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function FolderTreeBranch({ nodes, depth }: { nodes: FolderTreeNode[]; depth: number }) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  return (
    <ul className="space-y-0.5">
      {nodes.map((node) => {
        const isClosed = Boolean(closed[node.path]);
        return (
          <li key={node.path}>
            {node.isDirectory ? (
              <>
                <button
                  type="button"
                  onClick={() => setClosed((p) => ({ ...p, [node.path]: !p[node.path] }))}
                  className="w-full flex items-center gap-1.5 py-1 px-2 text-xs font-bold hover:bg-[var(--bg-subtle)] rounded cursor-pointer"
                  style={{ paddingInlineStart: `${depth * 14 + 8}px` }}
                >
                  {isClosed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <Folder className="w-3.5 h-3.5 text-[#b45309]" aria-hidden="true" />
                  <span className="truncate">{node.name}</span>
                  <span className="ms-auto font-mono-jk text-[11px] text-[var(--ink-muted)]">{node.fileCount} files · {formatBytes(node.size)}</span>
                </button>
                {!isClosed && <FolderTreeBranch nodes={node.children} depth={depth + 1} />}
              </>
            ) : (
              <div
                className="flex items-center justify-between py-1 px-2 text-xs font-mono-jk hover:bg-[var(--bg-subtle)]/50 rounded"
                style={{ paddingInlineStart: `${depth * 14 + 24}px` }}
              >
                <span className="truncate">{node.name}</span>
                <span className="text-[11px] text-[var(--ink-muted)] shrink-0">{formatBytes(node.size)}</span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function FolderInspectorTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const folderRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Array<{ name: string; relativePath: string; size: number; lastModified: number }>>([]);

  const addList = useCallback((list: FileList | File[]) => {
    const mapped = Array.from(list).map((f) => ({
      name: f.name,
      relativePath: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
      size: f.size,
      lastModified: f.lastModified
    }));
    setItems((prev) => [...prev, ...mapped]);
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    addList([initialFile]);
    onClearInitialFile?.();
  }, [initialFile, addList, onClearInitialFile]);

  const inspection = useMemo(() => buildFolderInspection(items), [items]);

  useEffect(() => {
    setStatusText(
      inspection.totalFiles === 0
        ? 'Select a folder (webkitdirectory) or multiple files to inspect structure'
        : `${inspection.totalFiles} files in ${inspection.totalFolders} folders · ${formatBytes(inspection.totalBytes)}`
    );
  }, [inspection, setStatusText]);

  const loadSampleTree = () => {
    setItems([
      { name: 'package.json', relativePath: 'project/package.json', size: 1240, lastModified: Date.now() },
      { name: 'index.ts', relativePath: 'project/src/index.ts', size: 4820, lastModified: Date.now() },
      { name: 'engine.ts', relativePath: 'project/src/engines/engine.ts', size: 18400, lastModified: Date.now() },
      { name: 'logo.png', relativePath: 'project/assets/logo.png', size: 54200, lastModified: Date.now() }
    ]);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={folderRef}
        type="file"
        multiple
        webkitdirectory=""
        aria-label="Select folder to inspect"
        className="sr-only"
        onChange={(e) => { if (e.target.files?.length) addList(e.target.files); e.target.value = ''; }}
      />
      <input
        ref={filesRef}
        type="file"
        multiple
        aria-label="Select multiple files to inspect"
        className="sr-only"
        onChange={(e) => { if (e.target.files?.length) addList(e.target.files); e.target.value = ''; }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button type="button" onClick={() => folderRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
          <FolderUp className="w-3.5 h-3.5" aria-hidden="true" /><span>Choose Folder</span>
        </button>
        <button type="button" onClick={() => filesRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" /><span>Add Files</span>
        </button>
        <button type="button" onClick={loadSampleTree} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
          <Play className="w-3.5 h-3.5" aria-hidden="true" /><span>Load Sample Tree</span>
        </button>

        {inspection.totalFiles > 0 && (
          <div className="ms-auto flex items-center gap-2">
            <button type="button" onClick={() => triggerDownload(exportFolderReportCsv(inspection), 'folder-report.csv', 'text/csv')} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
              <Download className="w-3.5 h-3.5" aria-hidden="true" /><span>Export CSV</span>
            </button>
            <button type="button" onClick={() => triggerDownload(JSON.stringify(inspection, null, 2), 'folder-report.json', 'application/json')} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
              <Download className="w-3.5 h-3.5" aria-hidden="true" /><span>Export JSON</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 jk-surface p-4 space-y-2">
          <div className="flex items-center justify-between pb-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <h2 className="font-mono-jk text-xs font-extrabold uppercase">Directory Tree ({inspection.rootName})</h2>
            <span className="font-mono-jk text-xs text-[var(--ink-muted)]">{inspection.totalFolders} folders · depth {inspection.maxDepth}</span>
          </div>
          <div data-testid="folder-tree" className="max-h-96 overflow-auto">
            {inspection.tree.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--ink-muted)]">Select a folder or click Load Sample Tree.</div>
            ) : (
              <FolderTreeBranch nodes={inspection.tree} depth={0} />
            )}
          </div>
        </div>

        <div className="lg:col-span-5 jk-surface p-4 space-y-2">
          <h2 className="font-mono-jk text-xs font-extrabold uppercase pb-2" style={{ borderBlockEnd: 'var(--border)' }}>Extension Breakdown</h2>
          <div className="space-y-1.5 text-xs font-mono-jk">
            {inspection.byExtension.map((ex) => (
              <div key={ex.extension} className="flex justify-between p-2 bg-[var(--bg-subtle)] rounded">
                <span className="font-bold">.{ex.extension} ({ex.count})</span>
                <span>{formatBytes(ex.totalBytes)} ({ex.sharePct}%)</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
