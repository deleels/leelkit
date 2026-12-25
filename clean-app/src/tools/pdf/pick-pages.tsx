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
} from './pages-shared';
import { tx } from '../../i18n/ui';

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
      setStatusText(tx('Loaded {fileName} ({pageCount} pages)', { fileName: loaded.fileName, pageCount: loaded.meta.pageCount }));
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
    <div className="space-y-4">
      <PdfSourceToolbar
        session={state.session}
        loading={state.loading || state.busy || busyExtra}
        error={state.error}
        sampleLabel={tx(sampleLabel)}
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
              summary: (m) => isDelete ? tx('Removed {length} page(s), kept {pageCount}', { length: selected.length, pageCount: m.pageCount }) : tx('Extracted {pageCount} page(s)', { pageCount: m.pageCount }),
              status: (m) => isDelete ? tx('Deleted {length} page(s)', { length: selected.length }) : tx('Extracted {pageCount} page(s)', { pageCount: m.pageCount })
            }), tx('Page operation failed.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={btnStyle}
          >
            {isDelete ? <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> : <FileOutput className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{isDelete ? tx('Delete {length} Selected', { length: selected.length }) : tx('Extract {length} Selected', { length: selected.length })}</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs font-medium flex-1 min-w-[220px]">
              <span>{tx('Pages:')}</span>
              <input
                type="text"
                value={rangeText}
                onChange={(e) => {
                  setRangeText(e.target.value);
                  state.setOutput(null);
                  setSelected(parsePageRange(e.target.value, session.meta.pageCount, { unique: true }).indices);
                }}
                placeholder="e.g. 1, 3-4"
                className="jk-input !py-1"
              />
            </label>
            <button type="button" onClick={() => syncSelection(session.meta.pages.map((p) => p.index))} className="px-2.5 py-1 text-[0.8125rem] font-medium bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={btnStyle}>
              {tx('Select All')}
            </button>
            <button type="button" onClick={() => syncSelection([])} className="px-2.5 py-1 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer" style={btnStyle}>
              {tx('Clear')}
            </button>
            <span className="jk-pill bg-[var(--accent-primary)] text-[var(--ink)]">
              {tx('Output:')} {outCount} {outCount === 1 ? tx('page') : tx('pages')}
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
                  className={`p-2.5 text-start space-y-2 cursor-pointer ${ isPicked ? (isDelete ? 'bg-[var(--accent-danger)]/25' : 'bg-[var(--accent-success)]/35') : 'bg-[var(--bg-subtle)]' }`}
                  style={cardStyle}
                >
                  <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={isPicked ? (isDelete ? tx('DELETE') : tx('KEEP')) : undefined} />
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>{tx('Page')} {p.pageNumber}</span>
                    <span>{isPicked ? (isDelete ? tx('Marked') : tx('Picked')) : tx('Click')}</span>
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
              summary: (m) => tx('Extracted {mode} pages ({pageCount} total)', { mode, pageCount: m.pageCount }),
              status: (m) => tx('Extracted {pageCount} {mode} page(s)', { pageCount: m.pageCount, mode })
            }), tx('Odd/even extraction failed.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={btnStyle}
          >
            <ListFilter className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Extract')} {mode === 'odd' ? tx('Odd') : tx('Even')} ({matchingCount})</span>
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
                className={` px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${ mode === val ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
                style={btnStyle}
              >
                {val} {tx('Pages (')}{val === 'odd' ? '1, 3, 5…' : '2, 4, 6…'})
              </button>
            ))}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">{tx('Matching:')} {matchingCount} {tx('of')} {session.meta.pageCount}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {session.meta.pages.map((p) => {
              const matched = mode === 'odd' ? p.pageNumber % 2 === 1 : p.pageNumber % 2 === 0;
              return (
                <div key={p.pageNumber} className={`p-2 space-y-1.5 ${matched ? 'bg-[var(--accent-success)]/30' : 'bg-[var(--bg-subtle)] opacity-45'}`} style={cardStyle}>
                  <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={matched ? mode.toUpperCase() : undefined} />
                  <div className="text-xs font-medium text-center">{tx('Page')} {p.pageNumber}</div>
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
              summary: (m) => tx('Reversed {pageCount} pages ({pageCount2} → 1)', { pageCount: m.pageCount, pageCount2: m.pageCount }),
              status: (m) => tx('Reversed {pageCount} pages', { pageCount: m.pageCount })
            }), tx('Failed to reverse pages.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Reverse Page Order')}</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold">{tx('Reversed Output Preview')}</span>
            <span className="jk-pill bg-[var(--accent-primary)] text-[var(--ink)]">
              {tx('New Order:')} {reversedPages.map((p) => p.pageNumber).join(' → ')}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {reversedPages.map((p, newPos) => (
              <div key={p.pageNumber} className="p-2 bg-[var(--bg-subtle)] space-y-1.5" style={cardStyle}>
                <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={`#${newPos + 1}`} />
                <div className="text-xs font-medium text-center">{tx('Orig p.')}{p.pageNumber}</div>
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
              summary: () => mode === 'repeat-doc' ? tx('Repeated document {repeatCount}x', { repeatCount }) : tx('Custom per-page copy counts'),
              status: (m) => tx('Generated duplicated PDF ({pageCount} pages)', { pageCount: m.pageCount })
            }), tx('Duplication failed.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={btnStyle}
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Build PDF (')}{totalOut} {tx('pages)')}</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {([['per-page-counts', tx('Per-Page Copies')], ['repeat-doc', tx('Repeat Entire PDF')]] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => { setMode(val); state.setOutput(null); }}
                className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${ mode === val ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
                style={btnStyle}
              >
                {tx(label)}
              </button>
            ))}
            {mode === 'repeat-doc' && (
              <label className="flex items-center gap-2 text-xs font-medium ms-2">
                <span>{tx('Repeat Count:')}</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={repeatCount}
                  onChange={(e) => { setRepeatCount(Math.max(1, Math.min(20, Number(e.target.value) || 1))); state.setOutput(null); }}
                  className="jk-input !w-20 !py-1"
                />
              </label>
            )}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">{tx('Output:')} {totalOut} {tx('pages')}</span>
          </div>
          {mode === 'per-page-counts' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {session.meta.pages.map((p, idx) => {
                const count = pageCopies[idx] ?? 1;
                return (
                  <div key={p.pageNumber} className="p-2.5 bg-[var(--bg-subtle)] space-y-2" style={cardStyle}>
                    <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={`${count}x`} />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">P.{p.pageNumber}</span>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        aria-label={tx('Copies for page {pageNumber}', { pageNumber: p.pageNumber })}
                        value={count}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(20, Number(e.target.value) || 0));
                          setPageCopies((prev) => prev.map((c, i) => (i === idx ? v : c)));
                          state.setOutput(null);
                        }}
                        className="jk-input !w-16 !py-0.5 text-center text-xs"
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
      setStatusText(tx('Detected {length} blank page(s) out of {length2}', { length: blanks.length, length2: res.length }));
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
      sampleLabel={tx('Load Sample w/ Blanks')}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy || analyzing || deleteIndices.length === 0 || deleteIndices.length >= session.meta.pageCount}
            onClick={() => void state.runJob(async (s) => ({
              bytes: await deletePdfPages(s.bytes, deleteIndices),
              suffix: 'no-blanks',
              summary: () => tx('Removed {length} blank page(s)', { length: deleteIndices.length }),
              status: (m) => tx('Removed {length} blank page(s) ({pageCount} left)', { length: deleteIndices.length, pageCount: m.pageCount })
            }), tx('Failed to remove blank pages.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={btnStyle}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Remove')} {deleteIndices.length} {tx('Blank Page(s)')}</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-medium">
              <span>{tx('Variance ≤')}</span>
              <input type="number" step={0.5} min={0.5} max={50} value={varianceThreshold} onChange={(e) => setVarianceThreshold(Math.max(0.5, Number(e.target.value) || 4))} className="jk-input !w-20 !py-1" />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium">
              <span>{tx('Ink Ratio ≤')}</span>
              <input type="number" step={0.001} min={0.0005} max={0.1} value={nonWhiteThreshold} onChange={(e) => setNonWhiteThreshold(Math.max(0.0005, Number(e.target.value) || 0.002))} className="jk-input !w-24 !py-1" />
            </label>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => void runDetection(session.bytes, varianceThreshold, nonWhiteThreshold)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
              style={btnStyle}
            >
              <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{analyzing ? tx('Scanning…') : tx('Re-scan Pages')}</span>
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
                  <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={marked ? tx('BLANK') : tx('KEEP')} />
                  <div className="space-y-0.5 text-[11px]">
                    <div className="font-medium">{tx('Page')} {p.pageNumber}</div>
                    <div className="text-[var(--ink-muted)] truncate">{rep ? rep.reason : tx('Pending scan')}</div>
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
