import { useRef, useState, type ReactNode } from 'react';
import { ArrowUpDown, FileOutput, FileSearch, Sparkles } from 'lucide-react';
import {
  deletePdfPages, detectBlankPdfPages,
  extractPdfPages, parsePageRange, reversePdfPages,
  type PdfBlankPageReport
} from '../../engines/pdf-assembly';
import { useOnChange } from '../../state/picked-file';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  PdfOutputCard, PdfPageThumbPreview, PdfSourceToolbar, usePageTool, type LoadedPdfSession
} from './pages-shared';

interface ToolProps {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

const btnStyle = { borderRadius: 'var(--radius-sm)' };
const cardStyle = { border: 'var(--border)', borderRadius: 'var(--radius-sm)' };

function PagesFrame({
  state, busyExtra = false, sampleLabel, action, children
}: {
  state: ReturnType<typeof usePageTool>;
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

export function PdfExtractTool(props: ToolProps) {
  const [selected, setSelected] = useState<number[]>([]);
  const [rangeText, setRangeText] = useState('');
  const state = usePageTool(props, [selected], {
    onLoaded: (loaded) => {
      const defaults = loaded.meta.pageCount > 1 ? [0, 1] : [0];
      setSelected(defaults);
      setRangeText(defaults.map((i) => i + 1).join(', '));
    }
  });

  const syncSelection = (indices: number[]) => {
    const sorted = [...indices].sort((a, b) => a - b);
    setSelected(sorted);
    setRangeText(sorted.map((i) => i + 1).join(', '));
  };

  const session = state.session;

  return (
    <PagesFrame
      state={state}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy || selected.length < 1}
            onClick={() => void state.runJob(async (s) => ({
              bytes: await extractPdfPages(s.bytes, selected),
              suffix: 'extracted',
              summary: (m) => `Extracted ${m.pageCount} page(s)`,
              status: (m) => `Extracted ${m.pageCount} page(s)`
            }))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={btnStyle}
          >
            <FileOutput className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Extract {selected.length} Selected</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs font-medium flex-1 min-w-[220px]">
              <span>Pages:</span>
              <input
                type="text"
                value={rangeText}
                onChange={(e) => {
                  setRangeText(e.target.value);
                  setSelected(parsePageRange(e.target.value, session.meta.pageCount, { unique: true }).indices);
                }}
                placeholder="e.g. 1, 3-4"
                className="jk-input !py-1"
              />
            </label>
            <button type="button" onClick={() => syncSelection(session.meta.pages.map((p) => p.index))} className="px-2.5 py-1 text-[0.8125rem] font-medium bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={btnStyle}>
              Select All
            </button>
            <button type="button" onClick={() => syncSelection([])} className="px-2.5 py-1 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer" style={btnStyle}>
              Clear
            </button>
            <span className="jk-pill bg-[var(--accent-primary)] text-[var(--ink)]">
              Output: {selected.length} {selected.length === 1 ? 'page' : 'pages'}
            </span>
          </div>
          <div data-testid="pdf-extract-grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {session.meta.pages.map((p) => {
              const isPicked = selected.includes(p.index);
              return (
                <button
                  key={p.pageNumber}
                  type="button"
                  aria-pressed={isPicked}
                  onClick={() => syncSelection(isPicked ? selected.filter((i) => i !== p.index) : [...selected, p.index])}
                  className={`p-2.5 text-start space-y-2 cursor-pointer ${ isPicked ? 'bg-[var(--accent-success)]/35' : 'bg-[var(--bg-subtle)]' }`}
                  style={cardStyle}
                >
                  <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={isPicked ? 'KEEP' : undefined} />
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>Page {p.pageNumber}</span>
                    <span>{isPicked ? 'Picked' : 'Click'}</span>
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

export function PdfReverseTool(props: ToolProps) {
  const state = usePageTool(props, []);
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
            }))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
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
            <span className="text-xs font-semibold">Reversed Output Preview</span>
            <span className="jk-pill bg-[var(--accent-primary)] text-[var(--ink)]">
              New Order: {reversedPages.map((p) => p.pageNumber).join(' → ')}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {reversedPages.map((p, newPos) => (
              <div key={p.pageNumber} className="p-2 bg-[var(--bg-subtle)] space-y-1.5" style={cardStyle}>
                <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={`#${newPos + 1}`} />
                <div className="text-xs font-medium text-center">Orig p.{p.pageNumber}</div>
              </div>
            ))}
          </div>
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

  const state = usePageTool(props, [deleteIndices], {
    sampleVariant: 'with-blanks',
    sampleName: 'sample-with-blanks.pdf',
    onLoaded: () => {
      setReports([]);
      setDeleteIndices([]);
    }
  });

  const session = state.session;
  const shown = useRef(session);
  shown.current = session;

  const scan = async (scanned: LoadedPdfSession) => {
    setAnalyzing(true);
    try {
      const res = await detectBlankPdfPages(scanned.bytes, { varianceThreshold, nonWhiteRatioThreshold: nonWhiteThreshold });
      if (shown.current !== scanned) return;
      setReports(res);
      const blanks = res.filter((r) => r.isBlank).map((r) => r.index);
      setDeleteIndices(blanks);
      setStatusText(`Detected ${blanks.length} blank page(s) out of ${res.length}`);
    } finally {
      if (shown.current === scanned) setAnalyzing(false);
    }
  };
  useOnChange(session, (opened) => void scan(opened));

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
            }))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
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
            <label className="flex items-center gap-2 text-xs font-medium">
              <span>Variance ≤</span>
              <input type="number" disabled={analyzing} step={0.5} min={0.5} max={50} value={varianceThreshold} onChange={(e) => setVarianceThreshold(Math.max(0.5, Number(e.target.value) || 4))} className="jk-input !w-20 !py-1" />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium">
              <span>Ink Ratio ≤</span>
              <input type="number" disabled={analyzing} step={0.001} min={0.0005} max={0.1} value={nonWhiteThreshold} onChange={(e) => setNonWhiteThreshold(Math.max(0.0005, Number(e.target.value) || 0.002))} className="jk-input !w-24 !py-1" />
            </label>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => void scan(session)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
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
                  disabled={analyzing}
                  onClick={() => {
                    setDeleteIndices((prev) => prev.includes(p.index) ? prev.filter((i) => i !== p.index) : [...prev, p.index]);
                  }}
                  className={`p-2.5 text-start space-y-2 cursor-pointer ${marked ? 'bg-[var(--accent-danger)]/25' : 'bg-[var(--bg-subtle)]'}`}
                  style={cardStyle}
                >
                  <PdfPageThumbPreview thumb={session.thumbnails[p.index]} pageNumber={p.pageNumber} badge={marked ? 'BLANK' : 'KEEP'} />
                  <div className="space-y-0.5 text-[11px]">
                    <div className="font-medium">Page {p.pageNumber}</div>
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
