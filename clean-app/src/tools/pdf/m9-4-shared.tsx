import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Download, FileUp, Sparkles } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  generateSamplePdfBytes,
  loadPdfJsDocument
} from '../../engines/pdf-editor-studio';

export interface LoadedPdfState {
  bytes: Uint8Array | null;
  fileName: string;
  numPages: number;
  loading: boolean;
  error: string | null;
}

export function usePdfInput(
  initialFile?: File | null,
  onClearInitialFile?: () => void,
  sampleVariant: 'general' | 'redact' | 'contract' = 'general'
) {
  const [state, setState] = useState<LoadedPdfState>({
    bytes: null,
    fileName: 'document.pdf',
    numPages: 0,
    loading: false,
    error: null
  });
  const [pageIndex, setPageIndex] = useState(0);
  const loadedInitialRef = useRef<File | null>(null);

  const loadBytes = useCallback(async (bytes: Uint8Array, fileName: string) => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    let doc: PDFDocumentProxy | null = null;
    try {
      doc = await loadPdfJsDocument(bytes);
      const numPages = doc.numPages;
      setState({
        bytes,
        fileName,
        numPages,
        loading: false,
        error: null
      });
      setPageIndex(0);
    } catch (err) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Unable to parse PDF file.'
      }));
    } finally {
      if (doc) await doc.destroy();
    }
  }, []);

  const loadFromFile = useCallback(
    async (file: File) => {
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        await loadBytes(buf, file.name || 'document.pdf');
      } catch (err) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err instanceof Error ? err.message : 'Unable to read PDF file.'
        }));
      }
    },
    [loadBytes]
  );

  const loadSample = useCallback(
    async (variant: 'general' | 'redact' | 'contract' = sampleVariant) => {
      try {
        const bytes = await generateSamplePdfBytes(variant);
        await loadBytes(bytes, `sample-${variant}.pdf`);
      } catch (err) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err instanceof Error ? err.message : 'Unable to generate sample PDF.'
        }));
      }
    },
    [loadBytes, sampleVariant]
  );

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialRef.current) {
      loadedInitialRef.current = initialFile;
      void loadFromFile(initialFile).finally(() => onClearInitialFile?.());
    }
  }, [initialFile, loadFromFile, onClearInitialFile]);

  return {
    ...state,
    pageIndex,
    setPageIndex,
    loadFromFile,
    loadBytes,
    loadSample
  };
}

export function PdfUploadBar({
  onPickFile,
  onLoadSample,
  sampleLabel = 'Load Sample PDF',
  hasPdf,
  fileName,
  pageIndex,
  numPages,
  onPageChange,
  onDownload,
  downloadLabel = 'Download PDF',
  downloadDisabled,
  extraActions
}: {
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  sampleLabel?: string;
  hasPdf: boolean;
  fileName?: string;
  pageIndex?: number;
  numPages?: number;
  onPageChange?: (nextIndex: number) => void;
  onDownload?: () => void;
  downloadLabel?: string;
  downloadDisabled?: boolean;
  extraActions?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[var(--surface)] jk-surface">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onPickFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-4 h-4" aria-hidden="true" />
          <span>Choose PDF</span>
        </button>

        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{sampleLabel}</span>
        </button>

        {hasPdf && fileName && (
          <span className="jk-pill bg-[var(--bg-subtle)] max-w-[180px] truncate" title={fileName}>
            {fileName}
          </span>
        )}

        {hasPdf && typeof numPages === 'number' && numPages > 0 && typeof pageIndex === 'number' && onPageChange && (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous page"
              disabled={pageIndex <= 0}
              onClick={() => onPageChange(Math.max(0, pageIndex - 1))}
              className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="jk-pill bg-[var(--bg-subtle)]" data-testid="pdf-page-indicator">
              Page {pageIndex + 1} / {numPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={pageIndex >= numPages - 1}
              onClick={() => onPageChange(Math.min(numPages - 1, pageIndex + 1))}
              className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {extraActions}
        {onDownload && (
          <button
            type="button"
            disabled={!hasPdf || downloadDisabled}
            onClick={onDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{downloadLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyPdfDropPrompt({
  onPickFile,
  onLoadSample,
  title = 'Drop a PDF document here or load a sample PDF to begin',
  sampleLabel = 'Load Sample PDF'
}: {
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  title?: string;
  sampleLabel?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      data-drag-over={dragOver ? 'true' : 'false'}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onPickFile(file);
      }}
      className="p-8 text-center bg-[var(--bg-subtle)] jk-surface space-y-4"
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPickFile(file);
          e.target.value = '';
        }}
      />
      <p className="text-sm font-extrabold">{title}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Choose PDF File
        </button>
        <button
          type="button"
          onClick={onLoadSample}
          className="px-4 py-2 text-xs font-bold bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {sampleLabel}
        </button>
      </div>
    </div>
  );
}

export function PdfPageCanvas({
  pdfBytes,
  pageNumber,
  scale = 1.25,
  rotationDelta = 0,
  onDimensions,
  testId = 'pdf-render-canvas'
}: {
  pdfBytes: Uint8Array;
  pageNumber: number; // 1-based
  scale?: number;
  rotationDelta?: number;
  onDimensions?: (dims: { width: number; height: number }) => void;
  testId?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let doc: PDFDocumentProxy | null = null;

    async function render() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      doc = await loadPdfJsDocument(pdfBytes);
      if (cancelled) return;
      const safePage = Math.max(1, Math.min(doc.numPages, pageNumber));
      const page = await doc.getPage(safePage);
      if (cancelled) return;

      const totalRot = (((page.rotate || 0) + rotationDelta) % 360 + 360) % 360;
      const viewport = page.getViewport({ scale, rotation: totalRot });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
      canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
      const cssW = Math.max(1, Math.floor(viewport.width));
      const cssH = Math.max(1, Math.floor(viewport.height));
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cssW, cssH);

      await page.render({ canvasContext: ctx, viewport }).promise;
      if (!cancelled) {
        onDimensions?.({ width: cssW, height: cssH });
      }
    }

    void render().catch(() => undefined);

    return () => {
      cancelled = true;
      if (doc) {
        void doc.destroy();
      }
    };
  }, [pdfBytes, pageNumber, scale, rotationDelta, onDimensions]);

  return (
    <canvas
      ref={canvasRef}
      data-testid={testId}
      className="block bg-white select-none"
    />
  );
}
