import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Search, ShieldAlert, ShieldCheck, Trash2, Undo2 } from 'lucide-react';
import {
  clamp,
  downloadPdfBytes,
  exportSecureRedactedPdf,
  findTextRedactionMatches,
  loadPdfJsDocument,
  type RedactionRect
} from '../../engines/pdf-editor-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyPdfDropPrompt,
  PdfPageCanvas,
  PdfUploadBar,
  usePdfInput
} from './m9-4-shared';
import { tx } from '../../i18n/ui';

export function PdfRedactTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile, 'redact');

  const [rects, setRects] = useState<RedactionRect[]>([]);
  const [fillColor, setFillColor] = useState<'black' | 'white'>('black');
  const [dpi, setDpi] = useState<number>(220);
  const [rasterizeAllPages, setRasterizeAllPages] = useState(false);
  const [searchQuery, setSearchQuery] = useState('123-45-6789');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState<string | null>(null);
  const [lastExportedBytes, setLastExportedBytes] = useState<Uint8Array | null>(null);
  const [pageDims, setPageDims] = useState<{ width: number; height: number }>({
    width: 612,
    height: 792
  });

  const [draftBox, setDraftBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setRects([]);
    setVerificationMsg(null);
    setLastExportedBytes(null);
  }, [pdf.bytes]);

  useEffect(() => {
    if (!pdf.bytes) {
      setStatusText(tx('PDF Redact ready — load a PDF to mark and permanently rasterize sensitive areas'));
      return;
    }
    const pageCount = rects.filter((r) => r.pageIndex === pdf.pageIndex).length;
    setStatusText(
      tx('PDF Redact: {numPages} pages · {length} redaction box(es) ({pageCount} on page {v4}) · {dpi} DPI', { numPages: pdf.numPages, length: rects.length, pageCount, v4: pdf.pageIndex + 1, dpi })
    );
  }, [pdf.bytes, pdf.numPages, pdf.pageIndex, rects, dpi, setStatusText]);

  const getNormPoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1)
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pdf.bytes) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    dragStartRef.current = pt;
    setDraftBox({ x: pt.x, y: pt.y, width: 0, height: 0 });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const pt = getNormPoint(e);
    const x = Math.min(dragStartRef.current.x, pt.x);
    const y = Math.min(dragStartRef.current.y, pt.y);
    const width = Math.abs(pt.x - dragStartRef.current.x);
    const height = Math.abs(pt.y - dragStartRef.current.y);
    setDraftBox({ x, y, width, height });
  };

  const onPointerUp = () => {
    if (!dragStartRef.current || !draftBox) {
      dragStartRef.current = null;
      setDraftBox(null);
      return;
    }
    if (draftBox.width >= 0.015 && draftBox.height >= 0.012) {
      setRects((prev) => [
        ...prev,
        {
          id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageIndex: pdf.pageIndex,
          x: draftBox.x,
          y: draftBox.y,
          width: draftBox.width,
          height: draftBox.height,
          color: fillColor
        }
      ]);
      setVerificationMsg(null);
    }
    dragStartRef.current = null;
    setDraftBox(null);
  };

  const handleFindAndMark = async () => {
    if (!pdf.bytes || !searchQuery.trim()) return;
    setBusy(true);
    setVerificationMsg(null);
    try {
      const matches = await findTextRedactionMatches(pdf.bytes, searchQuery, {
        caseSensitive,
        color: fillColor
      });
      if (matches.length === 0) {
        setVerificationMsg(tx('No text matches found for "{v1}".', { v1: searchQuery.trim() }));
      } else {
        setRects((prev) => [...prev, ...matches]);
        setPageDims((d) => ({ ...d }));
        setPageIndexSafe(matches[0].pageIndex);
        setVerificationMsg(tx('Marked {length} text match(es) for "{v2}".', { length: matches.length, v2: searchQuery.trim() }));
      }
    } catch (err) {
      setVerificationMsg(err instanceof Error ? err.message : tx('Text search failed.'));
    } finally {
      setBusy(false);
    }
  };

  const setPageIndexSafe = useCallback(
    (idx: number) => {
      pdf.setPageIndex(clamp(idx, 0, Math.max(0, pdf.numPages - 1)));
    },
    [pdf]
  );

  const handleAddSampleBox = () => {
    setRects((prev) => [
      ...prev,
      {
        id: `sample-${Date.now()}`,
        pageIndex: pdf.pageIndex,
        x: 0.08,
        y: 0.25,
        width: 0.52,
        height: 0.06,
        color: fillColor,
        label: tx('Manual region')
      }
    ]);
    setVerificationMsg(null);
  };

  const handleExportRedacted = async () => {
    if (!pdf.bytes || rects.length === 0) return;
    setBusy(true);
    setVerificationMsg(null);
    try {
      const outBytes = await exportSecureRedactedPdf(pdf.bytes, rects, {
        dpi: Math.max(200, dpi),
        format: 'png',
        rasterizeAllPages,
        stripMetadata: true
      });
      setLastExportedBytes(outBytes);

      // Verify zero extractable text remains on redacted pages
      const redactedPageIndexes = Array.from(new Set(rects.map((r) => r.pageIndex)));
      const verifyDoc = await loadPdfJsDocument(outBytes);
      let extractedChars = 0;
      try {
        for (const pIdx of redactedPageIndexes) {
          if (pIdx + 1 <= verifyDoc.numPages) {
            const vp = await verifyDoc.getPage(pIdx + 1);
            const tc = await vp.getTextContent();
            for (const item of tc.items) {
              const str = (item as { str?: string }).str ?? '';
              extractedChars += str.trim().length;
            }
          }
        }
      } finally {
        await verifyDoc.destroy();
      }

      const base = pdf.fileName.replace(/\.pdf$/i, '') || 'document';
      downloadPdfBytes(outBytes, `${base}-redacted.pdf`);
      setVerificationMsg(
        tx('Exported {v1} DPI bitmap PDF ({v2} B). ', { v1: Math.max(200, dpi), v2: outBytes.byteLength.toLocaleString() }) +
          tx('Redacted page extractable text: {extractedChars} chars.', { extractedChars })
      );
    } catch (err) {
      setVerificationMsg(err instanceof Error ? err.message : tx('Redaction export failed.'));
    } finally {
      setBusy(false);
    }
  };

  const activePageRects = rects.filter((r) => r.pageIndex === pdf.pageIndex);

  return (
    <div className="space-y-4">
      <PdfUploadBar
        onPickFile={pdf.loadFromFile}
        hasPdf={Boolean(pdf.bytes)}
        fileName={pdf.fileName}
        pageIndex={pdf.pageIndex}
        numPages={pdf.numPages}
        onPageChange={pdf.setPageIndex}
        onDownload={() => void handleExportRedacted()}
        downloadLabel={busy ? tx('Redacting…') : tx('Export Redacted PDF')}
        downloadDisabled={busy || rects.length === 0}
      />

      {pdf.error && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] jk-surface text-xs font-medium">
          {pdf.error}
        </div>
      )}

      {!pdf.bytes ? (
        <EmptyPdfDropPrompt
          onPickFile={pdf.loadFromFile}
          onLoadSample={() => void pdf.loadSample('redact')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
          {/* Interactive Page Viewer + Redaction Overlay */}
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface overflow-auto flex justify-center">
            <div
              className="relative inline-block border border-[var(--line-strong)] [box-shadow:var(--shadow-md)] cursor-crosshair touch-none"
              style={{ width: pageDims.width, maxWidth: '100%' }}
              data-testid="pdf-redact-stage"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            >
              <PdfPageCanvas
                pdfBytes={pdf.bytes}
                pageNumber={pdf.pageIndex + 1}
                scale={1.15}
                onDimensions={setPageDims}
                testId="pdf-redact-canvas"
              />

              {activePageRects.map((r, idx) => (
                <div
                  key={r.id}
                  style={{
                    position: 'absolute',
                    left: `${r.x * 100}%`,
                    top: `${r.y * 100}%`,
                    width: `${r.width * 100}%`,
                    height: `${r.height * 100}%`,
                    backgroundColor: r.color === 'white' ? '#ffffff' : '#000000',
                    border: '2px solid #ff5c8a',
                    opacity: 0.92,
                    pointerEvents: 'none'
                  }}
                  title={tx(r.label) || tx('Redaction #{v1}', { v1: idx + 1 })}
                />
              ))}

              {draftBox && (
                <div
                  style={{
                    position: 'absolute',
                    left: `${draftBox.x * 100}%`,
                    top: `${draftBox.y * 100}%`,
                    width: `${draftBox.width * 100}%`,
                    height: `${draftBox.height * 100}%`,
                    backgroundColor: fillColor === 'white' ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.75)',
                    border: '2px dashed #ffd84d',
                    pointerEvents: 'none'
                  }}
                />
              )}
            </div>
          </div>

          {/* Right Inspector & Controls */}
          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <ShieldAlert className="w-4 h-4 text-[var(--danger-text)]" />
              <span>{tx('True Bitmap Redaction')}</span>
            </div>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              {tx('Redacted pages are rasterized at')} {Math.max(200, dpi)} {tx('DPI with solid boxes baked into pixels—no underlying PDF text stream survives.')}
            </p>

            {/* Search & Auto-Mark */}
            <div className="space-y-2 pt-2 border-t border-[var(--line)]/20">
              <label htmlFor="redact-search-input" className="block text-xs font-medium">
                {tx('Find & Mark Text')}
              </label>
              <div className="flex gap-1.5">
                <input
                  id="redact-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tx('e.g. SSN, secret, email...')}
                  className="jk-input text-xs py-1.5"
                />
                <button
                  type="button"
                  disabled={busy || !searchQuery.trim()}
                  onClick={() => void handleFindAndMark()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer shrink-0 disabled:opacity-50"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{tx('Mark')}</span>
                </button>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={caseSensitive}
                  onChange={(e) => setCaseSensitive(e.target.checked)}
                />
                <span>{tx('Case-sensitive search')}</span>
              </label>
            </div>

            {/* Box Style & DPI */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--line)]/20">
              <div>
                <label htmlFor="redact-fill-select" className="block text-[11px] font-medium mb-1">
                  {tx('Box Fill')}
                </label>
                <select
                  id="redact-fill-select"
                  value={fillColor}
                  onChange={(e) => setFillColor(e.target.value as 'black' | 'white')}
                  className="jk-select w-full text-xs"
                >
                  <option value="black">{tx('Solid Black')}</option>
                  <option value="white">{tx('Solid White')}</option>
                </select>
              </div>
              <div>
                <label htmlFor="redact-dpi-select" className="block text-[11px] font-medium mb-1">
                  {tx('Raster DPI')}
                </label>
                <select
                  id="redact-dpi-select"
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="jk-select w-full text-xs"
                >
                  <option value={200}>{tx('200 DPI')}</option>
                  <option value={220}>{tx('220 DPI (Default)')}</option>
                  <option value={300}>{tx('300 DPI (High)')}</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={rasterizeAllPages}
                onChange={(e) => setRasterizeAllPages(e.target.checked)}
              />
              <span>{tx('Rasterize all pages (even unmarked)')}</span>
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleAddSampleBox}
                className="px-2.5 py-1.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {tx('Add Sample Redaction Box')}
              </button>
              <button
                type="button"
                aria-label={tx('Undo')}
                title={tx('Undo')}
                disabled={rects.length === 0}
                onClick={() => setRects((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={tx('Clear All')}
                title={tx('Clear All')}
                disabled={rects.length === 0}
                onClick={() => setRects([])}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Eraser className="w-4 h-4" />
              </button>
            </div>

            {/* Marked Regions List */}
            <div className="space-y-1.5 pt-2 border-t border-[var(--line)]/20">
              <div className="text-xs font-semibold">
                {tx('Marked Regions (')}{rects.length})
              </div>
              <div
                data-testid="pdf-redact-list"
                className="max-h-44 overflow-y-auto space-y-1 text-xs"
              >
                {rects.length === 0 ? (
                  <p className="text-[var(--ink-muted)]">
                    {tx('Drag on the PDF page or use Find & Mark Text above.')}
                  </p>
                ) : (
                  rects.map((r, i) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 px-2 py-1 bg-[var(--bg-subtle)] rounded"
                    >
                      <button
                        type="button"
                        onClick={() => setPageIndexSafe(r.pageIndex)}
                        className="text-start truncate cursor-pointer text-[11px]"
                      >
                        #{i + 1} P{r.pageIndex + 1} · {r.color}
                        {r.label ? ` (${r.label})` : ''}
                      </button>
                      <button
                        type="button"
                        aria-label={tx('Remove redaction {v1}', { v1: i + 1 })}
                        onClick={() => setRects((prev) => prev.filter((item) => item.id !== r.id))}
                        className="p-0.5 hover:text-[var(--danger-text)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={busy || rects.length === 0}
              onClick={() => void handleExportRedacted()}
              className="w-full py-2.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {busy ? tx('Rasterizing & Baking…') : tx('Export Secure Redacted PDF')}
            </button>

            {verificationMsg && (
              <div
                data-testid="pdf-redact-status"
                className="p-2.5 bg-[var(--accent-primary)] text-[var(--ink)] border border-[var(--line-strong)] rounded text-xs font-medium flex items-start gap-2"
              >
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{verificationMsg}</span>
              </div>
            )}

            {lastExportedBytes && (
              <button
                type="button"
                onClick={() => {
                  const base = pdf.fileName.replace(/\.pdf$/i, '') || 'document';
                  downloadPdfBytes(lastExportedBytes, `${base}-redacted.pdf`);
                }}
                className="w-full py-1.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {tx('Download Again (')}{lastExportedBytes.byteLength.toLocaleString()} B)
              </button>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
