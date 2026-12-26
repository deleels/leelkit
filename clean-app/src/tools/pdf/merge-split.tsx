import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Archive,
  Combine,
  Download,
  FilePlus2,
  Scissors,
  Trash2
} from 'lucide-react';
import {
  generateSamplePdf,
  inspectPdfMetadata,
  mergePdfs,
  splitPdf,
  type PdfSplitOutput
} from '../../engines/pdf-assembly';
import { createZip } from '../../engines/stored-zip';
import { LockedPdfError } from '../../engines/open-pdf';
import { useJob } from '../../state/job';
import { addFilesToList, addToList, useCarriedFile, usePicking } from '../../state/picked-file';
import { useToolShell } from '../../components/shell/ToolShell';
import { usePageFiles } from '../../state/page-files';
import {
  PdfOutputCard,
  PdfSourceToolbar,
  deriveOutputName,
  readFileBytes,
  useSinglePdfLoader,
  type PdfOutputState
} from './pages-shared';
import { FileDrop } from '../../components/shell/FileDrop';
import { saveFile } from '../../state/save-file';
import { formatBytes } from '../../utils/format-bytes';

interface QueuedMergeItem {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  pageRange: string;
}

export function PdfMergeTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<QueuedMergeItem[]>([]);
  const { reading, refusal } = usePicking();
  const job = useJob<PdfOutputState>(items, []);
  const busy = reading > 0 || job.busy;
  const error = refusal ?? job.error;

  const appendFiles = (files: File[]) =>
    addFilesToList(files, 'PDF', async (file) => {
      const bytes = await readFileBytes(file);
      const meta = await inspectPdfMetadata(bytes).catch((problem: unknown) => {
        throw problem instanceof LockedPdfError ? new LockedPdfError(file.name) : problem;
      });
      return { id: crypto.randomUUID(), name: file.name, bytes, pageCount: meta.pageCount, pageRange: 'all' };
    }, (added) => {
      setItems((prev) => [...prev, ...added]);
      setStatusText(`Queued ${added.length} PDF file(s) for merging`);
    });
  useCarriedFile(initialFile, onClearInitialFile, (file) => void appendFiles([file]));

  usePageFiles((files) => void appendFiles(files));

  const loadSamplePair = () => addToList(async () => {
    const samples = await Promise.all([generateSamplePdf('pair-a'), generateSamplePdf('pair-b')]);
    return Promise.all(samples.map(async (bytes, n) => ({
      id: crypto.randomUUID(),
      name: `sample-part-${n + 1}.pdf`,
      bytes,
      pageCount: (await inspectPdfMetadata(bytes)).pageCount,
      pageRange: 'all'
    })));
  }, (samples) => {
    setItems((prev) => [...prev, ...samples]);
    setStatusText('Loaded 2 sample PDFs (6 pages total)');
  });

  const moveItem = (index: number, dir: -1 | 1) => {
    setItems((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const runMerge = () => job.run(async () => {
    const bytes = await mergePdfs(items.map((it) => ({ bytes: it.bytes, pageRange: it.pageRange })));
    const { pageCount } = await inspectPdfMetadata(bytes);
    return { fileName: 'merged-document.pdf', bytes, pageCount, summary: `Merged ${items.length} PDF files` };
  }, ({ pageCount }) => setStatusText(`Merged ${items.length} PDFs into ${pageCount} pages`));

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf"
        aria-label="Add PDF files to merge"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          if (picked.length > 0) void appendFiles(picked);
          e.target.value = '';
        }}
      />

      {items.length === 0 && (
        <FileDrop
          title="Drop two or more PDFs here"
          chooseLabel="Add PDFs"
          inputLabel="Add PDF files to merge"
          accept=".pdf,application/pdf"
          multiple
          onFiles={(files) => void appendFiles(files)}
          samples={[{ label: 'Load Sample PDFs', onClick: () => void loadSamplePair() }]}
        />
      )}

      {items.length > 0 && (
      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          aria-label="Add PDFs"
          title="Add PDFs"
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FilePlus2 className="w-4 h-4" aria-hidden="true" />
        </button>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => void runMerge()}
            disabled={busy}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Combine className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Merge {items.length} PDFs</span>
          </button>
        )}
      </div>
      )}

      {error && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] text-xs font-medium border border-[var(--line-strong)] rounded">
          {error}
        </div>
      )}

      {items.length > 0 ? (
        <div data-testid="pdf-merge-queue" className="jk-surface divide-y divide-[var(--line)]">
          {items.map((item, idx) => (
            <div key={item.id} className="p-3 flex flex-wrap items-center gap-3">
              <span className="jk-pill bg-[var(--accent-primary)] text-[var(--ink)]">#{idx + 1}</span>
              <div className="min-w-0 flex-1 basis-48">
                <div className="text-sm font-semibold truncate">{item.name}</div>
                <div className="text-xs text-[var(--ink-muted)]">
                  {item.pageCount} pages · {formatBytes(item.bytes.byteLength)}
                </div>
              </div>
              <label className="flex items-center gap-1.5 text-xs">
                <span>Pages:</span>
                <input
                  type="text"
                  value={item.pageRange}
                  aria-label={`Page range for ${item.name}`}
                  onChange={(e) => {
                    const val = e.target.value;
                    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, pageRange: val } : it)));
                  }}
                  placeholder="all or 1-2"
                  className="jk-input !w-28 !py-1 !text-xs"
                />
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={`Move ${item.name} up`}
                  onClick={() => moveItem(idx, -1)}
                  disabled={idx === 0}
                  className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${item.name} down`}
                  onClick={() => moveItem(idx, 1)}
                  disabled={idx === items.length - 1}
                  className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => setItems((prev) => prev.filter((it) => it.id !== item.id))}
                  className="p-1.5 bg-[var(--surface)] text-[var(--danger-text)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <PdfOutputCard output={job.result} />
    </div>
  );
}

const FIRST_RANGES = '1-2, 3-4';

export function PdfSplitTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [mode, setMode] = useState<'ranges' | 'every-n' | 'single'>('every-n');
  const [rangesText, setRangesText] = useState(FIRST_RANGES);
  const [everyN, setEveryN] = useState(2);

  const { session, loading, refusal, loadFile, loadSample } = useSinglePdfLoader({
    initialFile,
    onClearInitialFile,
    onLoaded: (loaded) => {
      setRangesText(FIRST_RANGES);
      setStatusText(`Loaded ${loaded.fileName} (${loaded.meta.pageCount} pages)`);
    }
  });

  const { busy, result, error, run } = useJob<PdfSplitOutput[]>(session, [mode, rangesText, everyN]);
  const outputs = result ?? [];

  const runSplit = () => {
    if (!session) return;
    void run(
      () => splitPdf(session.bytes, { mode, rangesText, everyN, baseName: session.fileName }),
      (res) => setStatusText(`Split into ${res.length} PDF file(s)`)
    );
  };

  const downloadZip = () => {
    if (outputs.length === 0) return;
    const zipBytes = createZip(outputs);
    saveFile(zipBytes, deriveOutputName(session?.fileName || 'split', 'parts', 'zip'), 'application/zip');
  };

  return (
    <div className="space-y-4">
      <PdfSourceToolbar
        session={session}
        loading={loading || busy}
        error={refusal ?? error}
        onPickFile={(f) => void loadFile(f)}
        onLoadSample={() => void loadSample()}
      />

      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['every-n', 'Every N Pages'],
                ['ranges', 'Custom Ranges'],
                ['single', 'Single Pages']
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setMode(val)}
                className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${ mode === val ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {label}
              </button>
            ))}

            {mode === 'every-n' && (
              <label className="flex items-center gap-2 text-xs font-medium ms-2">
                <span>Pages per chunk:</span>
                <input
                  type="number"
                  min={1}
                  max={session.meta.pageCount}
                  value={everyN}
                  onChange={(e) => setEveryN(Math.max(1, Number(e.target.value) || 1))}
                  className="jk-input !w-20 !py-1"
                />
              </label>
            )}

            {mode === 'ranges' && (
              <label className="flex items-center gap-2 text-xs font-medium flex-1 min-w-[220px]">
                <span>Ranges:</span>
                <input
                  type="text"
                  value={rangesText}
                  onChange={(e) => setRangesText(e.target.value)}
                  placeholder="1-2, 3-4"
                  className="jk-input !py-1"
                />
              </label>
            )}

            <button
              type="button"
              onClick={() => runSplit()}
              disabled={busy}
              className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Split PDF</span>
            </button>
          </div>

          {outputs.length > 0 && (
            <div data-testid="pdf-split-results" className="space-y-2.5 pt-2" style={{ borderBlockStart: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  Generated {outputs.length} PDF files
                </span>
                <button
                  aria-label="Download All as ZIP"
                  title="Download All as ZIP"
                  type="button"
                  onClick={downloadZip}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Archive className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {outputs.map((out) => (
                  <div
                    key={out.name}
                    className="p-3 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
                    style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{out.name}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {out.pageCount} page(s) · {formatBytes(out.bytes.byteLength)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveFile(out.bytes, out.name)}
                      className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer shrink-0"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                      aria-label={`Download ${out.name}`}
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
