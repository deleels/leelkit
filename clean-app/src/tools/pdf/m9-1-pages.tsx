import { useCallback, useState, type ReactNode } from 'react';
import { ArrowUpDown, Copy, FileOutput, FileSearch, ListFilter, Sparkles, Trash2 } from 'lucide-react';
import {
  deletePdfPages, detectBlankPdfPages, duplicatePdfPages, extractOddEvenPdf,
  extractPdfPages, inspectPdfMetadata, parsePageRange, reversePdfPages,
  type PdfBlankPageReport, type PdfMetadataInfo
} from '../../engines/pdf-assembly';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  PdfOutputCard, PdfPageThumbPreview, PdfSourceToolbar, deriveOutputName,
  useSinglePdfLoader, type LoadedPdfSession, type PdfOutputState
} from './m9-1-shared';

interface ToolProps {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

const btnStyle = { borderRadius: 'var(--radius-sm)' };
const cardStyle = { border: 'var(--border)', borderRadius: 'var(--radius-sm)' };

function usePdfPageTool(
  props: ToolProps,
  opts?: { sampleVariant?: 'standard' | 'with-blanks'; sampleName?: string; onLoaded?: (s: LoadedPdfSession) => void }
) {
  const { setStatusText } = useToolShell();
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<PdfOutputState | null>(null);
  const loader = useSinglePdfLoader({
    initialFile: props.initialFile,
    onClearInitialFile: props.onClearInitialFile,
    sampleVariant: opts?.sampleVariant,
    sampleName: opts?.sampleName,
    onLoaded: (loaded) => {
      setOutput(null);
      setStatusText(`Loaded ${loaded.fileName} (${loaded.meta.pageCount} pages)`);
      opts?.onLoaded?.(loaded);
    }
  });

  const runJob = async (
    task: (session: LoadedPdfSession) => Promise<{ bytes: Uint8Array; suffix: string; summary: (m: PdfMetadataInfo) => string; status: (m: PdfMetadataInfo) => string }>,
    fallbackMsg: string
  ) => {
    if (!loader.session) return;
    setBusy(true);
    loader.setError(null);
    try {
      const res = await task(loader.session);
      const meta = await inspectPdfMetadata(res.bytes);
      setOutput({
        fileName: deriveOutputName(loader.session.fileName, res.suffix),
        bytes: res.bytes,
        pageCount: meta.pageCount,
        summary: res.summary(meta)
      });
      setStatusText(res.status(meta));
    } catch (err) {
      loader.setError(err instanceof Error ? err.message : fallbackMsg);
    } finally {
      setBusy(false);
    }
  };

  return { ...loader, busy, output, setOutput, runJob, setStatusText };
}

function PagesFrame({
  state, busyExtra = false, sampleLabel, action, children
}: {
  state: ReturnType<typeof usePdfPageTool>;
  busyExtra?: boolean;
  sampleLabel?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <PdfSourceToolbar
        session={state.session}
        loading={state.loading || state.busy || busyExtra}
        error={state.error}
        sampleLabel={sampleLabel}
        onPickFile={(f) => void state.loadFile(f)}
        onLoadSample={() => void state.loadSample()}
        extraActions={action}
      />
      {state.session && children}
      <PdfOutputCard output={state.output} />
    </div>
  );
}

function PdfPageSubsetTool({ mode, ...props }: ToolProps & { mode: 'delete' | 'extract' }) {
  const [selected, setSelected] = useState<number[]>([]);
  const [rangeText, setRangeText] = useState('');
  const state = usePdfPageTool(props, {
    onLoaded: (loaded) => {
      const defaults = mode === 'extract'
        ? (loaded.meta.pageCount > 1 ? [0, 1] : [0])
        : (loaded.meta.pageCount > 1 ? [loaded.meta.pageCount - 1] : []);
      setSelected(defaults);
      setRangeText(defaults.map((i) => i + 1).join(', '));
    }
  });

  const syncSelection = (indices: number[]) => {
    const sorted = [...indices].sort((a, b) => a - b);
    setSelected(sorted);
    setRangeText(sorted.map((i) => i + 1).join(', '));
    state.setOutput(null);
  };

  const isDelete = mode === 'delete';
  const session = state.session;
  const outCount = session ? (isDelete ? Math.max(0, session.meta.pageCount - selected.length) : selected.length) : 0;

  return (
    <PagesFrame
      state={state}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy || (isDelete ? outCount < 1 : selected.length < 1)}
            onClick={() => void state.runJob(async (s) => ({
              bytes: isDelete ? await deletePdfPages(s.bytes, selected) : await extractPdfPages(s.bytes, selected),
              suffix: isDelete ? 'trimmed' : 'extracted',
              summary: (m) => isDelete ? `Removed ${selected.length} page(s), kept ${m.pageCount}` : `Extracted ${m.pageCount} page(s)`,
              status: (m) => isDelete ? `Deleted ${selected.length} page(s)` : `Extracted ${m.pageCount} page(s)`
            }), 'Page operation failed.')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50 ${
              isDelete ? 'bg-[var(--accent-danger)]' : 'bg-[var(--accent-success)]'
            }`}
            style={btnStyle}
          >
            {isDelete ? <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> : <FileOutput className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{isDelete ? `Delete ${selected.length} Selected` : `Extract ${selected.length} Selected`}</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs font-bold flex-1 min-w-[220px]">
              <span>Pages:</span>
              <input
                type="text"
                value={rangeText}
                onChange={(e) => {
                  setRangeText(e.target.value);
                  state.setOutput(null);
                  setSelected(parsePageRange(e.target.value, session.meta.pageCount, { unique: true }).indices);
                }}
                placeholder="e.g. 1, 3-4"
                className="jk-input !py-1 font-mono-jk"
              />
            </label>
            <button type="button" onClick={() => syncSelection(session.meta.pages.map((p) => p.index))} className="px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={btnStyle}>
              Select All
            </button>
            <button type="button" onClick={() => syncSelection([])} className="px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={btnStyle}>
              Clear
            </button>
            <span className="jk-pill bg-[var(--accent-primary)] text-[#111111]">
              Output: {outCount} {outCount === 1 ? 'page' : 'pages'}
            </span>
          </div>
          <div data-testid={isDelete ? 'pdf-delete-grid' : 'pdf-extract-grid'} className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {session.meta.pages.map((p) => {
              const isPicked = selected.includes(p.index);
              return (
                <button
                  key={p.pageNumber}
                  type="button"
                  aria-pressed={isPicked}
                  onClick={() => syncSelection(isPicked ? selected.filter((i) => i !== p.index) : [...selected, p.index])}
                  className={`p-2.5 text-start space-y-2 cursor-pointer ${
                    isPicked ? (isDelete ? 'bg-[var(--accent-danger)]/25' : 'bg-[var(--accent-success)]/35') : 'bg-[var(--bg-subtle)]'
                  }`}
                  style={cardStyle}
                >
                  <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={isPicked ? (isDelete ? 'DELETE' : 'KEEP') : undefined} />
                  <div className="flex items-center justify-between font-mono-jk text-xs font-bold">
                    <span>Page {p.pageNumber}</span>
                    <span>{isPicked ? (isDelete ? 'Marked' : 'Picked') : 'Click'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </PagesFrame>
  );
}

export function PdfDeletePagesTool(props: ToolProps) {
  return <PdfPageSubsetTool mode="delete" {...props} />;
}

export function PdfExtractTool(props: ToolProps) {
  return <PdfPageSubsetTool mode="extract" {...props} />;
}

export function PdfExtractOddEvenTool(props: ToolProps) {
  const [mode, setMode] = useState<'odd' | 'even'>('odd');
  const state = usePdfPageTool(props);
  const session = state.session;
  const matchingCount = session
    ? session.meta.pages.filter((p) => (mode === 'odd' ? p.pageNumber % 2 === 1 : p.pageNumber % 2 === 0)).length
    : 0;

  return (
    <PagesFrame
      state={state}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy || matchingCount === 0}
            onClick={() => void state.runJob(async (s) => ({
              bytes: await extractOddEvenPdf(s.bytes, mode),
              suffix: mode,
              summary: (m) => `Extracted ${mode} pages (${m.pageCount} total)`,
              status: (m) => `Extracted ${m.pageCount} ${mode} page(s)`
            }), 'Odd/even extraction failed.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={btnStyle}
          >
            <ListFilter className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Extract {mode === 'odd' ? 'Odd' : 'Even'} ({matchingCount})</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['odd', 'even'] as const).map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => { setMode(val); state.setOutput(null); }}
                className={`px-3 py-1.5 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${
                  mode === val ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                }`}
                style={btnStyle}
              >
                {val} Pages ({val === 'odd' ? '1, 3, 5…' : '2, 4, 6…'})
              </button>
            ))}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">Matching: {matchingCount} of {session.meta.pageCount}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {session.meta.pages.map((p) => {
              const matched = mode === 'odd' ? p.pageNumber % 2 === 1 : p.pageNumber % 2 === 0;
              return (
                <div key={p.pageNumber} className={`p-2 space-y-1.5 ${matched ? 'bg-[var(--accent-success)]/30' : 'bg-[var(--bg-subtle)] opacity-45'}`} style={cardStyle}>
                  <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={matched ? mode.toUpperCase() : undefined} />
                  <div className="font-mono-jk text-xs font-bold text-center">Page {p.pageNumber}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </PagesFrame>
  );
}

export function PdfReverseTool(props: ToolProps) {
  const state = usePdfPageTool(props);
  const session = state.session;
  const reversedPages = session ? [...session.meta.pages].reverse() : [];

  return (
    <PagesFrame
      state={state}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy}
            onClick={() => void state.runJob(async (s) => ({
              bytes: await reversePdfPages(s.bytes),
              suffix: 'reversed',
              summary: (m) => `Reversed ${m.pageCount} pages (${m.pageCount} → 1)`,
              status: (m) => `Reversed ${m.pageCount} pages`
            }), 'Failed to reverse pages.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reverse Page Order</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-jk text-xs font-extrabold uppercase">Reversed Output Preview</span>
            <span className="jk-pill bg-[var(--accent-primary)] text-[#111111]">
              New Order: {reversedPages.map((p) => p.pageNumber).join(' → ')}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {reversedPages.map((p, newPos) => (
              <div key={p.pageNumber} className="p-2 bg-[var(--bg-subtle)] space-y-1.5" style={cardStyle}>
                <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={`#${newPos + 1}`} />
                <div className="font-mono-jk text-xs font-bold text-center">Orig p.{p.pageNumber}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </PagesFrame>
  );
}

export function PdfDuplicateTool(props: ToolProps) {
  const [mode, setMode] = useState<'repeat-doc' | 'per-page-counts'>('per-page-counts');
  const [repeatCount, setRepeatCount] = useState(2);
  const [pageCopies, setPageCopies] = useState<number[]>([]);
  const state = usePdfPageTool(props, {
    onLoaded: (loaded) => setPageCopies(loaded.meta.pages.map((_, idx) => (idx === 0 ? 2 : 1)))
  });

  const session = state.session;
  const totalOut = session
    ? mode === 'repeat-doc' ? session.meta.pageCount * repeatCount : pageCopies.reduce((s, n) => s + Math.max(0, n), 0)
    : 0;

  return (
    <PagesFrame
      state={state}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy || totalOut < 1}
            onClick={() => void state.runJob(async (s) => ({
              bytes: await duplicatePdfPages(s.bytes, { mode, repeatCount, pageCopies }),
              suffix: 'duplicated',
              summary: () => mode === 'repeat-doc' ? `Repeated document ${repeatCount}x` : 'Custom per-page copy counts',
              status: (m) => `Generated duplicated PDF (${m.pageCount} pages)`
            }), 'Duplication failed.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={btnStyle}
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Build PDF ({totalOut} pages)</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {([['per-page-counts', 'Per-Page Copies'], ['repeat-doc', 'Repeat Entire PDF']] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => { setMode(val); state.setOutput(null); }}
                className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
                  mode === val ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                }`}
                style={btnStyle}
              >
                {label}
              </button>
            ))}
            {mode === 'repeat-doc' && (
              <label className="flex items-center gap-2 text-xs font-bold ms-2">
                <span>Repeat Count:</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={repeatCount}
                  onChange={(e) => { setRepeatCount(Math.max(1, Math.min(20, Number(e.target.value) || 1))); state.setOutput(null); }}
                  className="jk-input !w-20 !py-1 font-mono-jk"
                />
              </label>
            )}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">Output: {totalOut} pages</span>
          </div>
          {mode === 'per-page-counts' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {session.meta.pages.map((p, idx) => {
                const count = pageCopies[idx] ?? 1;
                return (
                  <div key={p.pageNumber} className="p-2.5 bg-[var(--bg-subtle)] space-y-2" style={cardStyle}>
                    <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={`${count}x`} />
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-jk text-xs font-bold">P.{p.pageNumber}</span>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        aria-label={`Copies for page ${p.pageNumber}`}
                        value={count}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(20, Number(e.target.value) || 0));
                          setPageCopies((prev) => prev.map((c, i) => (i === idx ? v : c)));
                          state.setOutput(null);
                        }}
                        className="jk-input !w-16 !py-0.5 text-center font-mono-jk text-xs"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </PagesFrame>
  );
}

export function PdfDeleteBlankTool(props: ToolProps) {
  const { setStatusText } = useToolShell();
  const [reports, setReports] = useState<PdfBlankPageReport[]>([]);
  const [deleteIndices, setDeleteIndices] = useState<number[]>([]);
  const [varianceThreshold, setVarianceThreshold] = useState(4.0);
  const [nonWhiteThreshold, setNonWhiteThreshold] = useState(0.002);
  const [analyzing, setAnalyzing] = useState(false);

  const runDetection = useCallback(async (bytes: Uint8Array, vThresh: number, nwThresh: number) => {
    setAnalyzing(true);
    try {
      const res = await detectBlankPdfPages(bytes, { varianceThreshold: vThresh, nonWhiteRatioThreshold: nwThresh });
      setReports(res);
      const blanks = res.filter((r) => r.isBlank).map((r) => r.index);
      setDeleteIndices(blanks);
      setStatusText(`Detected ${blanks.length} blank page(s) out of ${res.length}`);
    } finally {
      setAnalyzing(false);
    }
  }, [setStatusText]);

  const state = usePdfPageTool(props, {
    sampleVariant: 'with-blanks',
    sampleName: 'sample-with-blanks.pdf',
    onLoaded: (loaded) => { void runDetection(loaded.bytes, varianceThreshold, nonWhiteThreshold); }
  });

  const session = state.session;

  return (
    <PagesFrame
      state={state}
      busyExtra={analyzing}
      sampleLabel="Load Sample w/ Blanks"
      action={
        session && (
          <button
            type="button"
            disabled={state.busy || analyzing || deleteIndices.length === 0 || deleteIndices.length >= session.meta.pageCount}
            onClick={() => void state.runJob(async (s) => ({
              bytes: await deletePdfPages(s.bytes, deleteIndices),
              suffix: 'no-blanks',
              summary: () => `Removed ${deleteIndices.length} blank page(s)`,
              status: (m) => `Removed ${deleteIndices.length} blank page(s) (${m.pageCount} left)`
            }), 'Failed to remove blank pages.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={btnStyle}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Remove {deleteIndices.length} Blank Page(s)</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-bold">
              <span>Variance ≤</span>
              <input type="number" step={0.5} min={0.5} max={50} value={varianceThreshold} onChange={(e) => setVarianceThreshold(Math.max(0.5, Number(e.target.value) || 4))} className="jk-input !w-20 !py-1 font-mono-jk" />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold">
              <span>Ink Ratio ≤</span>
              <input type="number" step={0.001} min={0.0005} max={0.1} value={nonWhiteThreshold} onChange={(e) => setNonWhiteThreshold(Math.max(0.0005, Number(e.target.value) || 0.002))} className="jk-input !w-24 !py-1 font-mono-jk" />
            </label>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => void runDetection(session.bytes, varianceThreshold, nonWhiteThreshold)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={btnStyle}
            >
              <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{analyzing ? 'Scanning…' : 'Re-scan Pages'}</span>
            </button>
          </div>
          <div data-testid="pdf-blank-grid" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {session.meta.pages.map((p) => {
              const rep = reports.find((r) => r.index === p.index);
              const marked = deleteIndices.includes(p.index);
              return (
                <button
                  key={p.pageNumber}
                  type="button"
                  onClick={() => {
                    setDeleteIndices((prev) => prev.includes(p.index) ? prev.filter((i) => i !== p.index) : [...prev, p.index]);
                    state.setOutput(null);
                  }}
                  className={`p-2.5 text-start space-y-2 cursor-pointer ${marked ? 'bg-[var(--accent-danger)]/25' : 'bg-[var(--bg-subtle)]'}`}
                  style={cardStyle}
                >
                  <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={marked ? 'BLANK' : 'KEEP'} />
                  <div className="space-y-0.5 font-mono-jk text-[11px]">
                    <div className="font-bold">Page {p.pageNumber}</div>
                    <div className="text-[var(--ink-muted)] truncate">{rep ? rep.reason : 'Pending scan'}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </PagesFrame>
  );
}
