import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Download, FileUp } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  countPagesToEdit,
  generateSamplePdfBytes,
  loadPdfJsDocument
} from '../../engines/pdf-editor-studio';
import { openFile, useCarriedFile, usePicking } from '../../state/picked-file';
import { FileDrop } from '../../components/shell/FileDrop';

export interface ExportedPdf {
  bytes: Uint8Array;
  name: string;
  summary: string;
}

interface OpenedPdf {
  bytes: Uint8Array | null;
  fileName: string;
  numPages: number;
}

export function usePdfInput(
  initialFile?: File | null,
  onClearInitialFile?: () => void,
  sampleVariant: 'general' | 'redact' | 'contract' = 'general'
) {
  const [opened, setOpened] = useState<OpenedPdf>({ bytes: null, fileName: 'document.pdf', numPages: 0 });
  const [pageIndex, setPageIndex] = useState(0);
  const { refusal } = usePicking();

  const load = (read: () => Promise<Uint8Array>, fileName: string) =>
    openFile(async () => {
      const bytes = await read();
      return { bytes, fileName, numPages: await countPagesToEdit(bytes) };
    }, (next) => {
      setOpened(next);
      setPageIndex(0);
    });
  const loadFromFile = (file: File) => load(async () => new Uint8Array(await file.arrayBuffer()), file.name || 'document.pdf');
  const loadSample = (variant: 'general' | 'redact' | 'contract' = sampleVariant) => load(() => generateSamplePdfBytes(variant), `sample-${variant}.pdf`);
  useCarriedFile(initialFile, onClearInitialFile, (file) => void loadFromFile(file));

  return {
    ...opened,
    refusal,
    pageIndex,
    setPageIndex,
    loadFromFile,
    loadSample
  };
}

export function RefusedPdfAlert({ pdf: { refusal, bytes, fileName } }: { pdf: Pick<ReturnType<typeof usePdfInput>, 'refusal' | 'bytes' | 'fileName'> }) {
  if (!refusal) return null;
  return (
    <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] jk-surface text-xs font-medium space-y-1">
      <p>{refusal}</p>
      {bytes && <p className="font-semibold break-all">{`"${fileName}" is still open with your changes.`}</p>}
    </div>
  );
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
          aria-label="Choose PDF"
          title="Choose PDF"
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
            aria-label={downloadLabel}
            title={downloadLabel}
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
      title="Drop a PDF here"
      chooseLabel="Choose PDF"
      accept=".pdf,application/pdf"
      onFiles={([file]) => onPickFile(file)}
      samples={[{ label: sampleLabel, onClick: onLoadSample }]}
    />
  );
}

type Touch = Pick<ReactPointerEvent<Element>, 'pointerId' | 'pointerType'>;

export function useOnePointer() {
  const [pointer] = useState(() => {
    let active: (Touch & { area: Element }) | null = null;
    return {
      take: ({ pointerId, pointerType, currentTarget }: ReactPointerEvent<Element>) => {
        const isPenOverPalm = pointerType === 'pen' && active?.pointerType === 'touch';
        const isHeld = active?.area.isConnected && active.area.hasPointerCapture(active.pointerId);
        if (isHeld && active?.pointerId !== pointerId && !isPenOverPalm) return false;
        currentTarget.setPointerCapture(pointerId);
        active = { pointerId, pointerType, area: currentTarget };
        return true;
      },
      isDrawing: ({ pointerId }: Touch) => active?.pointerId === pointerId,
      free: () => { active = null; }
    };
  });
  return pointer;
}

export interface DrawnPage {
  bytes: Uint8Array | null;
  pageNumber: number;
  rotation: number;
  width: number;
  height: number;
}

const EMPTY_PAGE = { width: 612, height: 792 };

export function usePageOnScreen(bytes: Uint8Array | null, pageNumber: number, rotation = 0) {
  const [drawn, setDrawn] = useState<DrawnPage | null>(null);
  const [held, setHeld] = useState<DrawnPage | null>(null);
  const latest = useRef<DrawnPage | null>(null);
  const onDrawn = useCallback((page: DrawnPage) => {
    latest.current = page;
    setDrawn(page);
  }, []);
  const wanted: DrawnPage = { bytes, pageNumber, rotation, ...EMPTY_PAGE };
  const target = held?.bytes === bytes ? held : wanted;

  const look = () => {
    const seen = latest.current ?? wanted;
    return seen.bytes === bytes ? seen : null;
  };
  const hold = () => {
    const seen = look();
    setHeld(seen);
    return seen;
  };

  return {
    page: drawn?.bytes === bytes ? drawn : wanted,
    size: drawn ?? EMPTY_PAGE,
    isCurrent: drawn?.bytes === bytes && drawn?.pageNumber === pageNumber && drawn?.rotation === rotation,
    canvas: { pageNumber: target.pageNumber, rotationDelta: target.rotation, onDrawn },
    look,
    hold,
    release: () => setHeld(null)
  };
}

export function PdfPageCanvas({
  pdfBytes,
  pageNumber,
  scale = 1.25,
  rotationDelta = 0,
  onDrawn,
  testId = 'pdf-render-canvas'
}: {
  pdfBytes: Uint8Array;
  pageNumber: number;
  scale?: number;
  rotationDelta?: number;
  onDrawn?: (page: DrawnPage) => void;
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
      onDrawn?.({ bytes: pdfBytes, pageNumber, rotation: rotationDelta, width: cssW, height: cssH });
    }

    void render().catch(() => {
      const canvas = canvasRef.current;
      if (cancelled || !canvas || !onDrawn) return;
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      onDrawn({ bytes: pdfBytes, pageNumber, rotation: rotationDelta, ...EMPTY_PAGE });
    });

    return () => {
      cancelled = true;
      if (doc) {
        void doc.destroy();
      }
    };
  }, [pdfBytes, pageNumber, scale, rotationDelta, onDrawn]);

  return (
    <canvas
      ref={canvasRef}
      data-testid={testId}
      className="block bg-white select-none"
    />
  );
}
