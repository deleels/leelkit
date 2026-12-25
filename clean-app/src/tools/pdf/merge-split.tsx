import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Archive,
  Combine,
  Download,
  FilePlus2,
  Play,
  Scissors,
  Trash2,
  ArrowLeftRight
} from 'lucide-react';
import {
  generateSamplePdf,
  inspectPdfMetadata,
  interleavePdfs,
  mergePdfs,
  splitPdf,
  zipSplitOutputs,
  type PdfSplitOutput
} from '../../engines/pdf-assembly';
import { useToolShell } from '../../components/shell/ToolShell';
import { usePageFiles } from '../../state/page-files';
import {
  PdfOutputCard,
  PdfSourceToolbar,
  deriveOutputName,
  formatPdfBytes,
  readFileBytes,
  useSinglePdfLoader,
  type PdfOutputState
} from './pages-shared';
import { FileDrop } from '../../components/shell/FileDrop';
import { tx } from '../../i18n/ui';
import { saveFile } from '../../state/save-file';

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  const appendFiles = useCallback(
    async (files: File[]) => {
      setBusy(true);
      setError(null);
      try {
        const added: QueuedMergeItem[] = [];
        for (const f of files) {
          const bytes = await readFileBytes(f);
          const meta = await inspectPdfMetadata(bytes);
          added.push({
            id: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: f.name || 'document.pdf',
            bytes,
            pageCount: meta.pageCount,
            pageRange: 'all'
          });
        }
        setItems((prev) => [...prev, ...added]);
        setOutput(null);
        setStatusText(tx('Queued {length} PDF file(s) for merging', { length: added.length }));
      } catch (err) {
        setError(err instanceof Error ? err.message : tx('Unable to load PDF file.'));
      } finally {
        setBusy(false);
      }
    },
    [setStatusText]
  );

  useEffect(() => {
    if (!initialFile) return;
    void appendFiles([initialFile]).then(() => onClearInitialFile?.());
  }, [initialFile, appendFiles, onClearInitialFile]);

  usePageFiles((files) => void appendFiles(files));

  const loadSamplePair = async () => {
    setBusy(true);
    setError(null);
    try {
      const [aBytes, bBytes] = await Promise.all([
        generateSamplePdf('pair-a'),
        generateSamplePdf('pair-b')
      ]);
      const [metaA, metaB] = await Promise.all([
        inspectPdfMetadata(aBytes),
        inspectPdfMetadata(bBytes)
      ]);
      setItems([
        { id: 'sample-a', name: 'sample-part-1.pdf', bytes: aBytes, pageCount: metaA.pageCount, pageRange: 'all' },
        { id: 'sample-b', name: 'sample-part-2.pdf', bytes: bBytes, pageCount: metaB.pageCount, pageRange: 'all' }
      ]);
      setOutput(null);
      setStatusText(tx('Loaded 2 sample PDFs (6 pages total)'));
    } finally {
      setBusy(false);
    }
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    setItems((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
    setOutput(null);
  };

  const runMerge = async () => {
    if (items.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const mergedBytes = await mergePdfs(
        items.map((it) => ({ bytes: it.bytes, pageRange: it.pageRange }))
      );
      const meta = await inspectPdfMetadata(mergedBytes);
      setOutput({
        fileName: 'merged-document.pdf',
        bytes: mergedBytes,
        pageCount: meta.pageCount,
        summary: tx('Merged {length} PDF files', { length: items.length })
      });
      setStatusText(tx('Merged {length} PDFs into {pageCount} pages', { length: items.length, pageCount: meta.pageCount }));
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('Failed to merge PDFs.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf"
        aria-label={tx('Add PDF files to merge')}
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          if (picked.length > 0) void appendFiles(picked);
          e.target.value = '';
        }}
      />

      {items.length === 0 && (
        <FileDrop
          title={tx('Drop two or more PDFs here')}
          chooseLabel={tx('Add PDFs')}
          inputLabel={tx('Add PDF files to merge')}
          accept=".pdf,application/pdf"
          multiple
          disabled={busy}
          onFiles={(files) => void appendFiles(files)}
          samples={[{ label: tx('Load Sample PDFs'), onClick: () => void loadSamplePair() }]}
        />
      )}

      {items.length > 0 && (
      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          aria-label={tx('Add PDFs')}
          title={tx('Add PDFs')}
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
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
            <span>{tx('Merge')} {items.length} {tx('PDFs')}</span>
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
                  {item.pageCount} {tx('pages ·')} {formatPdfBytes(item.bytes.byteLength)}
                </div>
              </div>
              <label className="flex items-center gap-1.5 text-xs">
                <span>{tx('Pages:')}</span>
                <input
                  type="text"
                  value={item.pageRange}
                  aria-label={tx('Page range for {name}', { name: item.name })}
                  onChange={(e) => {
                    const val = e.target.value;
                    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, pageRange: val } : it)));
                  }}
                  placeholder={tx('all or 1-2')}
                  className="jk-input !w-28 !py-1 !text-xs"
                />
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={tx('Move {name} up', { name: item.name })}
                  onClick={() => moveItem(idx, -1)}
                  disabled={idx === 0}
                  className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={tx('Move {name} down', { name: item.name })}
                  onClick={() => moveItem(idx, 1)}
                  disabled={idx === items.length - 1}
                  className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={tx('Remove {name}', { name: item.name })}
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

      <PdfOutputCard output={output} />
    </div>
  );
}

export function PdfSplitTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [mode, setMode] = useState<'ranges' | 'every-n' | 'single'>('every-n');
  const [rangesText, setRangesText] = useState('1-2, 3-4');
  const [everyN, setEveryN] = useState(2);
  const [outputs, setOutputs] = useState<PdfSplitOutput[]>([]);
  const [busy, setBusy] = useState(false);

  const { session, loading, error, setError, loadFile, loadSample } = useSinglePdfLoader({
    initialFile,
    onClearInitialFile,
    onLoaded: (loaded) => {
      setOutputs([]);
      setStatusText(tx('Loaded {fileName} ({pageCount} pages)', { fileName: loaded.fileName, pageCount: loaded.meta.pageCount }));
    }
  });

  const runSplit = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const res = await splitPdf(session.bytes, {
        mode,
        rangesText,
        everyN,
        baseName: session.fileName
      });
      setOutputs(res);
      setStatusText(tx('Split into {length} PDF file(s)', { length: res.length }));
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('Split failed.'));
    } finally {
      setBusy(false);
    }
  };

  const downloadZip = () => {
    if (outputs.length === 0) return;
    const zipBytes = zipSplitOutputs(outputs);
    saveFile(zipBytes, deriveOutputName(session?.fileName || 'split', 'parts', 'zip'), 'application/zip');
  };

  return (
    <div className="space-y-4">
      <PdfSourceToolbar
        session={session}
        loading={loading || busy}
        error={error}
        onPickFile={(f) => void loadFile(f)}
        onLoadSample={() => void loadSample()}
      />

      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['every-n', tx('Every N Pages')],
                ['ranges', tx('Custom Ranges')],
                ['single', tx('Single Pages')]
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setMode(val)}
                className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${ mode === val ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {tx(label)}
              </button>
            ))}

            {mode === 'every-n' && (
              <label className="flex items-center gap-2 text-xs font-medium ms-2">
                <span>{tx('Pages per chunk:')}</span>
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
                <span>{tx('Ranges:')}</span>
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
              onClick={() => void runSplit()}
              disabled={busy}
              className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tx('Split PDF')}</span>
            </button>
          </div>

          {outputs.length > 0 && (
            <div data-testid="pdf-split-results" className="space-y-2.5 pt-2" style={{ borderBlockStart: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  {tx('Generated')} {outputs.length} {tx('PDF files')}
                </span>
                <button
                  aria-label={tx('Download All as ZIP')}
                  title={tx('Download All as ZIP')}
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
                        {out.pageCount} {tx('page(s) ·')} {formatPdfBytes(out.bytes.byteLength)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveFile(out.bytes, out.name)}
                      className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer shrink-0"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                      aria-label={tx('Download {name}', { name: out.name })}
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

export function PdfInterleaveTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const refA = useRef<HTMLInputElement>(null);
  const refB = useRef<HTMLInputElement>(null);
  const [fileA, setFileA] = useState<{ name: string; bytes: Uint8Array; pages: number } | null>(null);
  const [fileB, setFileB] = useState<{ name: string; bytes: Uint8Array; pages: number } | null>(null);
  const [reverseB, setReverseB] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  const loadSlot = useCallback(async (slot: 'A' | 'B', file: File) => {
    setError(null);
    try {
      const bytes = await readFileBytes(file);
      const meta = await inspectPdfMetadata(bytes);
      const data = { name: file.name || `doc-${slot}.pdf`, bytes, pages: meta.pageCount };
      if (slot === 'A') setFileA(data);
      else setFileB(data);
      setOutput(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('Unable to load PDF.'));
    }
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    void loadSlot('A', initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, loadSlot, onClearInitialFile]);

  usePageFiles((files) => {
    const free = (['A', 'B'] as const).filter((slot) => !(slot === 'A' ? fileA : fileB));
    const slots = files.length > 1 || free.length === 0 ? (['A', 'B'] as const) : free;
    void Promise.all(slots.slice(0, files.length).map((slot, index) => loadSlot(slot, files[index]))).then(() => {
      if (files.length > 2) setError(tx('This tool takes two PDFs. The first two were added.'));
    });
  });

  const loadSamples = async () => {
    setBusy(true);
    setError(null);
    try {
      const [aBytes, bBytes] = await Promise.all([
        generateSamplePdf('pair-a'),
        generateSamplePdf('pair-b')
      ]);
      const [mA, mB] = await Promise.all([
        inspectPdfMetadata(aBytes),
        inspectPdfMetadata(bBytes)
      ]);
      setFileA({ name: 'odd-scans.pdf', bytes: aBytes, pages: mA.pageCount });
      setFileB({ name: 'even-scans-reversed.pdf', bytes: bBytes, pages: mB.pageCount });
      setOutput(null);
      setStatusText(tx('Loaded sample A & B streams (3 + 3 pages)'));
    } finally {
      setBusy(false);
    }
  };

  const runInterleave = async () => {
    if (!fileA || !fileB) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await interleavePdfs(fileA.bytes, fileB.bytes, { reverseB });
      const meta = await inspectPdfMetadata(bytes);
      setOutput({
        fileName: 'interleaved-document.pdf',
        bytes,
        pageCount: meta.pageCount,
        summary: tx('Interleaved {pages} + {pages2} pages{v3}', { pages: fileA.pages, pages2: fileB.pages, v3: reverseB ? ' (B reversed)' : '' })
      });
      setStatusText(tx('Interleaved {pageCount} pages', { pageCount: meta.pageCount }));
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('Interleave failed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={refA}
        type="file"
        accept=".pdf,application/pdf"
        aria-label={tx('Choose PDF A')}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadSlot('A', f);
          e.target.value = '';
        }}
      />
      <input
        ref={refB}
        type="file"
        accept=".pdf,application/pdf"
        aria-label={tx('Choose PDF B')}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadSlot('B', f);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void loadSamples()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{tx('Load Sample PDFs')}</span>
        </button>

        <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer ms-2">
          <input
            type="checkbox"
            checked={reverseB}
            onChange={(e) => setReverseB(e.target.checked)}
            className="w-4 h-4 accent-[var(--accent)]"
          />
          <span>{tx('Reverse PDF B (duplex scan order)')}</span>
        </label>

        {fileA && fileB && (
          <button
            type="button"
            onClick={() => void runInterleave()}
            disabled={busy}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Interleave Pages')}</span>
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] text-xs font-medium border border-[var(--line-strong)] rounded">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { label: tx('Stream A (Odd / Front Pages)'), slot: 'A' as const, data: fileA, inputRef: refA },
          { label: tx('Stream B (Even / Back Pages)'), slot: 'B' as const, data: fileB, inputRef: refB }
        ].map((card) => (
          <div key={card.slot} className="p-4 jk-surface space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">{tx(card.label)}</span>
              <button
                type="button"
                onClick={() => card.inputRef.current?.click()}
                className="px-2.5 py-1 text-[0.8125rem] font-semibold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {tx('Choose PDF')} {card.slot}
              </button>
            </div>
            {card.data ? (
              <div className="p-3 bg-[var(--bg-subtle)] rounded border border-[var(--line)] text-xs">
                <div className="font-medium truncate">{card.data.name}</div>
                <div className="text-[var(--ink-muted)]">
                  {card.data.pages} {tx('pages ·')} {formatPdfBytes(card.data.bytes.byteLength)}
                </div>
              </div>
            ) : (
              <div className="p-4 bg-[var(--bg-subtle)] rounded text-xs text-[var(--ink-muted)] text-center">
                {tx('No file selected yet')}
              </div>
            )}
          </div>
        ))}
      </div>

      <PdfOutputCard output={output} />
    </div>
  );
}
