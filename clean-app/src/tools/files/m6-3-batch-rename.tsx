import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileUp, Play, Trash2 } from 'lucide-react';
import {
  applyBatchRenameRules,
  createZipArchive,
  DEFAULT_BATCH_RENAME_RULE,
  type BatchRenameRule
} from '../../engines/zip-binary-engine';
import { useToolShell } from '../../components/shell/ToolShell';

function triggerDownload(bytes: Uint8Array, fileName: string, mime: string) {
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

export function BatchRenameTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Array<{ id: string; file: File }>>([]);
  const [rule, setRule] = useState<BatchRenameRule>(DEFAULT_BATCH_RENAME_RULE);

  const appendFiles = useCallback((list: FileList | File[]) => {
    const added = Array.from(list).map((file, idx) => ({
      id: `${file.name}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      file
    }));
    setFiles((prev) => [...prev, ...added]);
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    appendFiles([initialFile]);
    onClearInitialFile?.();
  }, [initialFile, appendFiles, onClearInitialFile]);

  const preview = useMemo(
    () =>
      applyBatchRenameRules(
        files.map((x) => ({ id: x.id, name: x.file.name, size: x.file.size })),
        rule
      ),
    [files, rule]
  );

  useEffect(() => {
    const changedCount = preview.items.filter((i) => i.changed).length;
    setStatusText(
      files.length === 0
        ? 'Upload files or load samples to preview batch rename rules'
        : `${files.length} files · ${changedCount} renamed`
    );
  }, [files.length, preview.items, setStatusText]);

  const loadSample = () => {
    setFiles([
      { id: 's1', file: new File(['one'], 'IMG Photo 01.JPG', { type: 'image/jpeg' }) },
      { id: 's2', file: new File(['two'], 'IMG Photo 02.JPG', { type: 'image/jpeg' }) },
      { id: 's3', file: new File(['three'], 'IMG Draft 03.JPG', { type: 'image/jpeg' }) }
    ]);
    setRule((prev) => ({ ...prev, find: 'IMG ', replace: 'trip-', nameCase: 'lower', extensionMode: 'lower' }));
  };

  const downloadRenamedZip = async () => {
    if (files.length === 0) return;
    const byId = new Map(files.map((x) => [x.id, x.file]));
    const zipEntries: Array<{ path: string; data: Uint8Array }> = [];
    for (const item of preview.items) {
      const f = byId.get(item.id);
      if (!f) continue;
      zipEntries.push({ path: item.newName, data: new Uint8Array(await f.arrayBuffer()) });
    }
    triggerDownload(createZipArchive(zipEntries, 6), 'renamed-files.zip', 'application/zip');
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        multiple
        aria-label="Upload files for batch rename"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) appendFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Files</span>
        </button>

        <button
          type="button"
          onClick={loadSample}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample Files</span>
        </button>

        <button
          type="button"
          disabled={files.length === 0}
          onClick={() => setFiles([])}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </button>

        <button
          type="button"
          disabled={files.length === 0 || Boolean(preview.regexError)}
          onClick={() => void downloadRenamedZip()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer ms-auto disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Download Renamed ZIP</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 jk-surface p-4 space-y-3">
          <h2 className="font-mono-jk text-xs font-extrabold uppercase pb-2" style={{ borderBlockEnd: 'var(--border)' }}>Rename Rules</h2>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-bold space-y-1">
              <span>Find</span>
              <input
                type="text"
                aria-label="Find text"
                value={rule.find}
                onChange={(e) => setRule((r) => ({ ...r, find: e.target.value }))}
                className="jk-input py-1 px-2 text-xs font-mono-jk"
              />
            </label>
            <label className="text-xs font-bold space-y-1">
              <span>Replace</span>
              <input
                type="text"
                aria-label="Replace text"
                value={rule.replace}
                onChange={(e) => setRule((r) => ({ ...r, replace: e.target.value }))}
                className="jk-input py-1 px-2 text-xs font-mono-jk"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-3 text-xs font-bold">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={rule.useRegex} onChange={(e) => setRule((r) => ({ ...r, useRegex: e.target.checked }))} />
              <span>Regex</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={rule.caseSensitive} onChange={(e) => setRule((r) => ({ ...r, caseSensitive: e.target.checked }))} />
              <span>Case sensitive</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={rule.numberingEnabled} onChange={(e) => setRule((r) => ({ ...r, numberingEnabled: e.target.checked }))} />
              <span>Sequence numbers</span>
            </label>
          </div>

          {preview.regexError && <div className="p-2 bg-[var(--accent-danger)] text-[#111111] text-xs font-bold rounded">{preview.regexError}</div>}

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-bold space-y-1">
              <span>Prefix</span>
              <input
                type="text"
                aria-label="Prefix"
                value={rule.prefix}
                onChange={(e) => setRule((r) => ({ ...r, prefix: e.target.value }))}
                className="jk-input py-1 px-2 text-xs font-mono-jk"
              />
            </label>
            <label className="text-xs font-bold space-y-1">
              <span>Suffix</span>
              <input
                type="text"
                aria-label="Suffix"
                value={rule.suffix}
                onChange={(e) => setRule((r) => ({ ...r, suffix: e.target.value }))}
                className="jk-input py-1 px-2 text-xs font-mono-jk"
              />
            </label>
          </div>

          {rule.numberingEnabled && (
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs font-bold space-y-1">
                <span>Start</span>
                <input type="number" value={rule.startNumber} onChange={(e) => setRule((r) => ({ ...r, startNumber: Number(e.target.value) || 0 }))} className="jk-input py-1 px-2 text-xs font-mono-jk" />
              </label>
              <label className="text-xs font-bold space-y-1">
                <span>Pad</span>
                <input type="number" min={1} max={8} value={rule.padDigits} onChange={(e) => setRule((r) => ({ ...r, padDigits: Number(e.target.value) || 1 }))} className="jk-input py-1 px-2 text-xs font-mono-jk" />
              </label>
              <label className="text-xs font-bold space-y-1">
                <span>Position</span>
                <select value={rule.numberPosition} onChange={(e) => setRule((r) => ({ ...r, numberPosition: e.target.value as 'prefix' | 'suffix' }))} className="jk-select py-1 text-xs w-full">
                  <option value="suffix">Suffix</option>
                  <option value="prefix">Prefix</option>
                </select>
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-bold space-y-1">
              <span>Case</span>
              <select aria-label="Filename case" value={rule.nameCase} onChange={(e) => setRule((r) => ({ ...r, nameCase: e.target.value as BatchRenameRule['nameCase'] }))} className="jk-select py-1 text-xs w-full">
                <option value="keep">Keep original</option>
                <option value="lower">lowercase</option>
                <option value="upper">UPPERCASE</option>
                <option value="title">Title Case</option>
                <option value="kebab">kebab-case</option>
                <option value="snake">snake_case</option>
              </select>
            </label>
            <label className="text-xs font-bold space-y-1">
              <span>Extension</span>
              <select aria-label="Extension rule" value={rule.extensionMode} onChange={(e) => setRule((r) => ({ ...r, extensionMode: e.target.value as BatchRenameRule['extensionMode'] }))} className="jk-select py-1 text-xs w-full">
                <option value="keep">Keep</option>
                <option value="lower">lowercase</option>
                <option value="upper">UPPERCASE</option>
                <option value="replace">Replace</option>
              </select>
            </label>
          </div>

          {rule.extensionMode === 'replace' && (
            <label className="block text-xs font-bold space-y-1">
              <span>New Extension</span>
              <input type="text" value={rule.newExtension} onChange={(e) => setRule((r) => ({ ...r, newExtension: e.target.value }))} placeholder="webp" className="jk-input py-1 px-2 text-xs font-mono-jk" />
            </label>
          )}
        </div>

        <div className="lg:col-span-7 jk-surface p-4 space-y-2">
          <h2 className="font-mono-jk text-xs font-extrabold uppercase pb-2" style={{ borderBlockEnd: 'var(--border)' }}>Live Rename Preview</h2>
          {preview.items.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--ink-muted)]">Add files or click Load Sample Files to preview new filenames.</div>
          ) : (
            <div data-testid="rename-preview" className="overflow-auto max-h-96">
              <table className="w-full text-xs font-mono-jk text-start">
                <thead>
                  <tr className="bg-[var(--bg-subtle)]">
                    <th className="p-2 text-start">Original</th>
                    <th className="p-2 text-start">New Name</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.items.map((item) => (
                    <tr key={item.id} className="border-t border-[var(--bg-subtle)]">
                      <td className="p-2 text-[var(--ink-muted)]">{item.originalName}</td>
                      <td className={`p-2 font-bold ${item.conflict ? 'text-[#be123c]' : item.changed ? 'text-[#047857] dark:text-[#6ee7b7]' : ''}`}>
                        {item.newName} {item.conflict ? '(conflict)' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
