import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Search, ShieldAlert, ShieldCheck, Trash2, Undo2 } from 'lucide-react';
import {
  clamp,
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
  RefusedPdfAlert,
  type ExportedPdf,
  useOnePointer,
  usePageOnScreen,
  usePdfInput
} from './edit-shared';
import { useJob } from '../../state/job';
import { useOfferResult } from '../../state/tool-result';
import { saveFile } from '../../state/save-file';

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
  const [searching, setSearching] = useState<Uint8Array | null>(null);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const job = useJob<ExportedPdf>(pdf.bytes, [rects, dpi, rasterizeAllPages]);
  const exported = job.result;
  useOfferResult(exported?.bytes, exported?.name ?? '', 'application/pdf');
  const isSearching = searching !== null && searching === pdf.bytes;
  const busy = job.busy || isSearching;
  const verificationMsg = exported?.summary ?? job.error ?? searchMessage;
  const openBytes = useRef(pdf.bytes);
  openBytes.current = pdf.bytes;
  const screen = usePageOnScreen(pdf.bytes, pdf.pageIndex + 1);

  const [draftBox, setDraftBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const pointer = useOnePointer();
  const dragStartRef = useRef<{ x: number; y: number; bytes: Uint8Array; pageIndex: number } | null>(null);

  useEffect(() => {
    setRects([]);
    setSearchMessage(null);
  }, [pdf.bytes]);

  useEffect(() => {
    if (!pdf.bytes) {
      setStatusText('Load a PDF to mark private areas and remove them for good');
      return;
    }
    const pageCount = rects.filter((r) => r.pageIndex === pdf.pageIndex).length;
    setStatusText(
      `PDF Redact: ${pdf.numPages} pages · ${rects.length} redaction box(es) (${pageCount} on page ${pdf.pageIndex + 1}) · ${dpi} DPI`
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
    if (!screen.look()?.bytes || !pointer.take(e)) return;
    const seen = screen.hold();
    if (!seen?.bytes) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    dragStartRef.current = { ...pt, bytes: seen.bytes, pageIndex: seen.pageNumber - 1 };
    setDraftBox({ x: pt.x, y: pt.y, width: 0, height: 0 });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || !pointer.isDrawing(e)) return;
    const pt = getNormPoint(e);
    const x = Math.min(dragStartRef.current.x, pt.x);
    const y = Math.min(dragStartRef.current.y, pt.y);
    const width = Math.abs(pt.x - dragStartRef.current.x);
    const height = Math.abs(pt.y - dragStartRef.current.y);
    setDraftBox({ x, y, width, height });
  };

  const stopDragging = () => {
    dragStartRef.current = null;
    pointer.free();
    setDraftBox(null);
    screen.release();
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.isDrawing(e)) stopDragging();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointer.isDrawing(e)) return;
    const start = dragStartRef.current;
    stopDragging();
    if (!start || !draftBox || start.bytes !== pdf.bytes) return;
    if (draftBox.width >= 0.015 && draftBox.height >= 0.012) {
      setRects((prev) => [
        ...prev,
        {
          id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageIndex: start.pageIndex,
          x: draftBox.x,
          y: draftBox.y,
          width: draftBox.width,
          height: draftBox.height,
          color: fillColor
        }
      ]);
      setSearchMessage(null);
    }
  };

  const handleFindAndMark = async () => {
    const searched = pdf.bytes;
    if (!searched || !searchQuery.trim()) return;
    setSearching(searched);
    setSearchMessage(null);
    let message = '';
    try {
      const matches = await findTextRedactionMatches(searched, searchQuery, { caseSensitive, color: fillColor });
      if (openBytes.current !== searched) return;
      if (matches.length > 0) {
        setRects((prev) => [...prev, ...matches]);
        setPageIndexSafe(matches[0].pageIndex);
      }
      message = matches.length > 0
        ? `Marked ${matches.length} text match(es) for "${searchQuery.trim()}".`
        : `No text matches found for "${searchQuery.trim()}".`;
    } catch (err) {
      message = err instanceof Error ? err.message : 'Text search failed.';
    } finally {
      setSearching((now) => (now === searched ? null : now));
      if (openBytes.current === searched) setSearchMessage(message);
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
        pageIndex: screen.page.pageNumber - 1,
        x: 0.08,
        y: 0.25,
        width: 0.52,
        height: 0.06,
        color: fillColor,
        label: 'Manual region'
      }
    ]);
    setSearchMessage(null);
  };

  const handleExportRedacted = () => {
    const { bytes: source, fileName } = pdf;
    if (!source || rects.length === 0) return;
    setSearchMessage(null);
    void job.run(async () => {
      const bytes = await exportSecureRedactedPdf(source, rects, {
        dpi: Math.max(200, dpi),
        format: 'png',
        rasterizeAllPages,
        stripMetadata: true
      });
      const verifyDoc = await loadPdfJsDocument(bytes);
      let extractedChars = 0;
      try {
        for (const pageIndex of new Set(rects.map((r) => r.pageIndex))) {
          if (pageIndex >= verifyDoc.numPages) continue;
          const { items } = await (await verifyDoc.getPage(pageIndex + 1)).getTextContent();
          for (const item of items) extractedChars += ((item as { str?: string }).str ?? '').trim().length;
        }
      } finally {
        await verifyDoc.destroy();
      }
      return {
        bytes,
        name: `${fileName.replace(/\.pdf$/i, '') || 'document'}-redacted.pdf`,
        summary: `Exported ${Math.max(200, dpi)} DPI bitmap PDF (${bytes.byteLength.toLocaleString()} B). Redacted page extractable text: ${extractedChars} chars.`
      };
    }, ({ bytes, name }) => saveFile(bytes, name));
  };

  const activePageRects = rects.filter((r) => r.pageIndex === screen.page.pageNumber - 1);

  return (
    <div className="space-y-4">
      <PdfUploadBar
        onPickFile={pdf.loadFromFile}
        hasPdf={Boolean(pdf.bytes)}
        fileName={pdf.fileName}
        pageIndex={pdf.pageIndex}
        numPages={pdf.numPages}
        onPageChange={pdf.setPageIndex}
        onDownload={() => handleExportRedacted()}
        downloadLabel={busy ? 'Redacting…' : 'Export Redacted PDF'}
        downloadDisabled={busy || rects.length === 0}
      />

      <RefusedPdfAlert pdf={pdf} />

      {!pdf.bytes ? (
        <EmptyPdfDropPrompt
          onPickFile={pdf.loadFromFile}
          onLoadSample={() => void pdf.loadSample('redact')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface overflow-auto flex justify-center">
            <div
              className="relative inline-block border border-[var(--line-strong)] [box-shadow:var(--shadow-md)] cursor-crosshair touch-none"
              style={{ width: screen.size.width, maxWidth: '100%' }}
              data-testid="pdf-redact-stage"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              onLostPointerCapture={onPointerCancel}
            >
              <PdfPageCanvas
                pdfBytes={pdf.bytes}
                {...screen.canvas}
                scale={1.15}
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
                  title={r.label || `Redaction #${idx + 1}`}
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

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <ShieldAlert className="w-4 h-4 text-[var(--danger-text)]" />
              <span>True Bitmap Redaction</span>
            </div>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              Redacted pages are rasterized at {Math.max(200, dpi)} DPI. The page becomes a picture, so the text under the boxes is gone.
            </p>

            <div className="space-y-2 pt-2 border-t border-[var(--line)]/20">
              <label htmlFor="redact-search-input" className="block text-xs font-medium">
                Find & Mark Text
              </label>
              <div className="flex gap-1.5">
                <input
                  id="redact-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="e.g. SSN, secret, email..."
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
                  <span>Mark</span>
                </button>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={caseSensitive}
                  onChange={(e) => setCaseSensitive(e.target.checked)}
                />
                <span>Case-sensitive search</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--line)]/20">
              <div>
                <label htmlFor="redact-fill-select" className="block text-[11px] font-medium mb-1">
                  Box Fill
                </label>
                <select
                  id="redact-fill-select"
                  value={fillColor}
                  onChange={(e) => setFillColor(e.target.value as 'black' | 'white')}
                  className="jk-select w-full text-xs"
                >
                  <option value="black">Solid Black</option>
                  <option value="white">Solid White</option>
                </select>
              </div>
              <div>
                <label htmlFor="redact-dpi-select" className="block text-[11px] font-medium mb-1">
                  Raster DPI
                </label>
                <select
                  id="redact-dpi-select"
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="jk-select w-full text-xs"
                >
                  <option value={200}>200 DPI</option>
                  <option value={220}>220 DPI (Default)</option>
                  <option value={300}>300 DPI (High)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={rasterizeAllPages}
                onChange={(e) => setRasterizeAllPages(e.target.checked)}
              />
              <span>Rasterize all pages (even unmarked)</span>
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!screen.isCurrent}
                onClick={handleAddSampleBox}
                className="px-2.5 py-1.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Add Sample Redaction Box
              </button>
              <button
                type="button"
                aria-label="Undo"
                title="Undo"
                disabled={rects.length === 0}
                onClick={() => setRects((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Clear All"
                title="Clear All"
                disabled={rects.length === 0}
                onClick={() => setRects([])}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Eraser className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[var(--line)]/20">
              <div className="text-xs font-semibold">
                Marked Regions ({rects.length})
              </div>
              <div
                data-testid="pdf-redact-list"
                className="max-h-44 overflow-y-auto space-y-1 text-xs"
              >
                {rects.length === 0 ? (
                  <p className="text-[var(--ink-muted)]">
                    Drag on the PDF page or use Find & Mark Text above.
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
                        aria-label={`Remove redaction ${i + 1}`}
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
              onClick={() => handleExportRedacted()}
              className="w-full py-2.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {busy ? 'Rasterizing & Baking…' : 'Export Secure Redacted PDF'}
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

            {exported && (
              <button
                type="button"
                onClick={() => saveFile(exported.bytes, exported.name)}
                className="w-full py-1.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Download Again ({exported.bytes.byteLength.toLocaleString()} B)
              </button>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
