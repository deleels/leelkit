import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  downloadBytes,
  extractPdfPagesText,
  openPdfJsDocument,
  type PageTextMetrics
} from '../../engines/pdf-inspect-crypto';
import { useToolShell } from '../../components/shell/ToolShell';
import { EmptyPdfDropPrompt, PdfUploadBar, usePdfInput } from './m9-3-shared';

export function PdfViewerTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1.1);
  const [searchQuery, setSearchQuery] = useState('');
  const [pageTexts, setPageTexts] = useState<PageTextMetrics[]>([]);
  const [docError, setDocError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pdf.bytes) return;
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;
    setDocError(null);

    void (async () => {
      try {
        loadedDoc = await openPdfJsDocument(pdf.bytes!);
        if (cancelled) {
          await loadedDoc.destroy();
          return;
        }
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        setCurrentPage(1);
        const extracted = await extractPdfPagesText(pdf.bytes!);
        if (!cancelled) {
          setPageTexts(extracted);
          setStatusText(`Loaded ${pdf.fileName} · ${loadedDoc.numPages} page(s)`);
        }
      } catch (err) {
        if (!cancelled) {
          setDocError(err instanceof Error ? err.message : 'Unable to render PDF.');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (loadedDoc) void loadedDoc.destroy();
    };
  }, [pdf.bytes, pdf.fileName, setStatusText]);

  useEffect(() => {
    if (!pdfDoc || !containerRef.current) return;
    let cancelled = false;
    const container = containerRef.current;
    container.innerHTML = '';

    void (async () => {
      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        if (cancelled) break;
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) break;
        const viewport = page.getViewport({ scale: zoom });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const wrapper = document.createElement('div');
        wrapper.id = `jk-pdf-page-${pageNum}`;
        wrapper.className = 'space-y-1.5 flex flex-col items-center';

        const label = document.createElement('div');
        label.className = 'font-mono-jk text-[11px] font-bold text-[var(--ink-muted)]';
        label.textContent = `Page ${pageNum} of ${pdfDoc.numPages}`;
        wrapper.appendChild(label);

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        canvas.className =
          'bg-white border border-[var(--line-strong)] [box-shadow:var(--shadow-md)] block max-w-full h-auto';
        canvas.setAttribute('data-testid', `pdf-viewer-page-${pageNum}`);
        wrapper.appendChild(canvas);
        container.appendChild(wrapper);

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, viewport.width, viewport.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, zoom]);

  const jumpToPage = useCallback(
    (target: number) => {
      const clamped = Math.max(1, Math.min(numPages || 1, target));
      setCurrentPage(clamped);
      document
        .getElementById(`jk-pdf-page-${clamped}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [numPages]
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return pageTexts
      .map((p) => {
        const lower = p.text.toLowerCase();
        let count = 0;
        let idx = lower.indexOf(q);
        while (idx !== -1) {
          count++;
          idx = lower.indexOf(q, idx + q.length);
        }
        return { pageNumber: p.pageNumber, count, snippet: p.text.slice(0, 140) };
      })
      .filter((m) => m.count > 0);
  }, [pageTexts, searchQuery]);

  return (
    <div className="space-y-4">
      <PdfUploadBar
        onPickFile={pdf.loadFromFile}
        onLoadSample={() => void pdf.loadSample('report')}
        hasPdf={Boolean(pdf.bytes)}
        fileName={pdf.fileName}
        sizeBytes={pdf.sizeBytes}
        onDownload={
          pdf.bytes ? () => downloadBytes(pdf.bytes!, pdf.fileName) : undefined
        }
      />

      {docError && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface text-xs font-bold">
          {docError}
        </div>
      )}

      {!pdf.bytes ? (
        <EmptyPdfDropPrompt
          onPickFile={pdf.loadFromFile}
          onLoadSample={() => void pdf.loadSample('report')}
          title="Open any PDF locally for multi-page viewing, zoom, and full-text search"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[var(--surface)] jk-surface">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => jumpToPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  aria-label="Previous page"
                  className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono-jk text-xs font-bold px-2">
                  Page{' '}
                  <input
                    aria-label="Current page number"
                    type="number"
                    min={1}
                    max={Math.max(1, numPages)}
                    value={currentPage}
                    onChange={(e) => jumpToPage(Number(e.target.value) || 1)}
                    className="w-12 px-1.5 py-0.5 text-center border border-[var(--line-strong)] bg-[var(--surface)]"
                  />{' '}
                  / {numPages}
                </span>
                <button
                  type="button"
                  onClick={() => jumpToPage(currentPage + 1)}
                  disabled={currentPage >= numPages}
                  aria-label="Next page"
                  className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))}
                  aria-label="Zoom out"
                  className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="font-mono-jk text-xs font-bold min-w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 100) / 100))}
                  aria-label="Zoom in"
                  className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              ref={containerRef}
              data-testid="pdf-viewer-pages"
              className="p-4 bg-[var(--bg-subtle)] jk-surface space-y-6 max-h-[680px] overflow-auto"
            />
          </div>

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            <div className="space-y-2">
              <label className="font-mono-jk text-xs font-extrabold uppercase flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Search Document</span>
              </label>
              <input
                aria-label="Search PDF text"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search words or phrases..."
                className="jk-input text-xs"
              />
            </div>

            {searchQuery.trim() ? (
              <div data-testid="pdf-search-results" className="space-y-2">
                <div className="font-mono-jk text-[11px] font-bold text-[var(--ink-muted)]">
                  {searchMatches.length === 0
                    ? 'No matches found'
                    : `Found on ${searchMatches.length} page(s)`}
                </div>
                {searchMatches.map((m) => (
                  <button
                    key={m.pageNumber}
                    type="button"
                    onClick={() => jumpToPage(m.pageNumber)}
                    className="w-full text-start p-2.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer space-y-1"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <div className="flex justify-between font-mono-jk text-xs font-extrabold">
                      <span>Page {m.pageNumber}</span>
                      <span>{m.count} hit(s)</span>
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)] line-clamp-2">{m.snippet}</p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="font-mono-jk text-xs font-extrabold uppercase">
                  Extracted Text Summary
                </div>
                <div className="space-y-2 max-h-[420px] overflow-auto">
                  {pageTexts.map((p) => (
                    <button
                      key={p.pageNumber}
                      type="button"
                      onClick={() => jumpToPage(p.pageNumber)}
                      className="w-full text-start p-2.5 bg-[var(--bg-subtle)] hover:bg-[var(--accent-primary)] transition-colors cursor-pointer space-y-1"
                      style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                    >
                      <div className="flex justify-between font-mono-jk text-[11px] font-bold">
                        <span>Page {p.pageNumber}</span>
                        <span>{p.words} words</span>
                      </div>
                      <p className="text-[11px] text-[var(--ink-muted)] line-clamp-2">
                        {p.text || 'No selectable text on page.'}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export function PdfPresentationTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [slideIndex, setSlideIndex] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!pdf.bytes) return;
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    void (async () => {
      loaded = await openPdfJsDocument(pdf.bytes!);
      if (cancelled) {
        await loaded.destroy();
        return;
      }
      setPdfDoc(loaded);
      setNumPages(loaded.numPages);
      setSlideIndex(1);
      setStatusText(`Presentation ready · ${loaded.numPages} slide(s)`);
    })();
    return () => {
      cancelled = true;
      if (loaded) void loaded.destroy();
    };
  }, [pdf.bytes, setStatusText]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    void (async () => {
      const page = await pdfDoc.getPage(slideIndex);
      if (cancelled || !canvasRef.current) return;
      const baseVp = page.getViewport({ scale: 1 });
      const targetWidth = isFullscreen ? 1280 : 880;
      const scale = targetWidth / Math.max(1, baseVp.width);
      const vp = page.getViewport({ scale });
      const canvas = canvasRef.current;
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, slideIndex, isFullscreen]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const toggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen?.().catch(() => undefined);
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.().catch(() => undefined);
      setIsFullscreen(false);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!pdfDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setSlideIndex((s) => Math.min(numPages, s + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideIndex((s) => Math.max(1, s - 1));
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pdfDoc, numPages, toggleFullscreen]);

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div className="space-y-4">
      <PdfUploadBar
        onPickFile={pdf.loadFromFile}
        onLoadSample={() => void pdf.loadSample('deck')}
        sampleLabel="Load Sample Deck"
        hasPdf={Boolean(pdf.bytes)}
        fileName={pdf.fileName}
        sizeBytes={pdf.sizeBytes}
      />

      {!pdf.bytes ? (
        <EmptyPdfDropPrompt
          onPickFile={pdf.loadFromFile}
          onLoadSample={() => void pdf.loadSample('deck')}
          sampleLabel="Load Sample Deck"
          title="Present any PDF deck fullscreen with keyboard navigation (Left/Right/F) and speaker timer"
        />
      ) : (
        <div ref={stageRef} className="p-4 bg-[#141413] text-[#f4f0e8] jk-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSlideIndex((s) => Math.max(1, s - 1))}
                disabled={slideIndex <= 1}
                className="px-3 py-1.5 text-xs font-extrabold bg-[#ffd84d] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Prev
              </button>
              <span data-testid="slide-counter" className="font-mono-jk text-xs font-bold px-2">
                Slide {slideIndex} / {numPages}
              </span>
              <button
                type="button"
                onClick={() => setSlideIndex((s) => Math.min(numPages, s + 1))}
                disabled={slideIndex >= numPages}
                className="px-3 py-1.5 text-xs font-extrabold bg-[#ffd84d] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Next
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span data-testid="speaker-timer" className="font-mono-jk text-xs font-bold px-2.5 py-1 bg-[#222220] border border-[#f4f0e8]">
                {mm}:{ss}
              </span>
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[#6ee7b7] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{timerRunning ? 'Pause' : 'Start Timer'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSec(0);
                }}
                aria-label="Reset timer"
                className="p-1.5 bg-[#2a2a27] text-[#f4f0e8] border border-[#f4f0e8] cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold bg-[#7fd8ff] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen (F)'}</span>
              </button>
            </div>
          </div>

          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              data-testid="presentation-canvas"
              className="max-w-full max-h-[65vh] bg-white border-2 border-[#f4f0e8] [box-shadow:var(--shadow-lg)]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
