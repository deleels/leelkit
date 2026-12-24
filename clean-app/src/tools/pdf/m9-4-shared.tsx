import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Download, FileUp } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  generateSamplePdfBytes,
  loadPdfJsDocument
} from '../../engines/pdf-editor-studio';
import { FileDrop } from '../../components/shell/FileDrop';
import { tx } from '../../i18n/ui';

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
        error: err instanceof Error ? err.message : tx('Unable to parse PDF file.')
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
          error: err instanceof Error ? err.message : tx('Unable to read PDF file.')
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
          error: err instanceof Error ? err.message : tx('Unable to generate sample PDF.')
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

  // Without a file the drop area below does this job.
  if (!hasPdf) return null;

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
          aria-label={tx('Choose PDF')}
          title={tx('Choose PDF')}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-4 h-4" aria-hidden="true" />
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
              aria-label={tx('Previous page')}
              disabled={pageIndex <= 0}
              onClick={() => onPageChange(Math.max(0, pageIndex - 1))}
              className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="jk-pill bg-[var(--bg-subtle)]" data-testid="pdf-page-indicator">
              {tx('Page')} {pageIndex + 1} / {numPages}
            </span>
            <button
              type="button"
              aria-label={tx('Next page')}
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
            aria-label={tx(downloadLabel)}
            title={tx(downloadLabel)}
            disabled={!hasPdf || downloadDisabled}
            onClick={onDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyPdfDropPrompt({
  onPickFile,
  onLoadSample,
  sampleLabel = 'Load Sample PDF'
}: {
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  sampleLabel?: string;
}) {
  return (
    <FileDrop
      title={tx('Drop a PDF here')}
      chooseLabel={tx('Choose PDF')}
      accept=".pdf,application/pdf"
      onFiles={([file]) => onPickFile(file)}
      samples={[{ label: tx(sampleLabel), onClick: onLoadSample }]}
    />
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

      const cssW = Math.max(1, Math.floor(viewport.width));
      const cssH = Math.max(1, Math.floor(viewport.height));
      // Draw off screen, then copy. pdf.js refuses to start on a canvas that an earlier,
      // cancelled render still uses, which left the page blank.
      const buffer = document.createElement('canvas');
      buffer.width = Math.max(1, Math.floor(viewport.width * dpr));
      buffer.height = Math.max(1, Math.floor(viewport.height * dpr));
      const ctx = buffer.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cssW, cssH);

      await page.render({ canvasContext: ctx, viewport }).promise;
      if (cancelled) return;
      canvas.width = buffer.width;
      canvas.height = buffer.height;
      canvas.style.width = `${cssW}px`;
      canvas.style.maxWidth = '100%';
      canvas.style.height = 'auto';
      canvas.getContext('2d')?.drawImage(buffer, 0, 0);
      onDimensions?.({ width: cssW, height: cssH });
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
