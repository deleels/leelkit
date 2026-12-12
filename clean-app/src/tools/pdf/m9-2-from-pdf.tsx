import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, Camera, Check, Copy, Download, Image as ImageIcon, RefreshCw } from 'lucide-react';
import {
  createZipFromEntries,
  extractPdfEmbeddedImages,
  formatFileBytes,
  renderPdfPagesToImages,
  type ExtractedPdfImage,
  type RenderImageFormat,
  type RenderedPdfPageImage
} from '../../engines/pdf-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import { deriveOutputName, downloadPdfBytes } from './m9-1-shared';
import { EmptyDropPrompt, FromPdfToolbar, usePdfBytesSource, type LoadedPdfDoc } from './m9-2-shared';

export { PdfToHtmlTool, PdfToTextTool } from './m9-2-text-html';

export function PdfRenderImagesTool({
  mode,
  initialFile,
  onClearInitialFile
}: {
  mode: 'images' | 'png' | 'jpg' | 'webp' | 'screenshot';
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const fixedFormat: RenderImageFormat | null =
    mode === 'png' || mode === 'jpg' || mode === 'webp' ? mode : null;

  const [format, setFormat] = useState<RenderImageFormat>(fixedFormat ?? 'png');
  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState<number>(0.92);
  const [pageRange, setPageRange] = useState<string>(mode === 'screenshot' ? '1' : '');
  const [background, setBackground] = useState<'white' | 'transparent'>('white');
  const [borderFrame, setBorderFrame] = useState<boolean>(mode === 'screenshot');
  const [pages, setPages] = useState<RenderedPdfPageImage[]>([]);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [copiedPage, setCopiedPage] = useState<number | null>(null);
  const runSeqRef = useRef(0);
  const pagesRef = useRef<RenderedPdfPageImage[]>([]);
  pagesRef.current = pages;

  useEffect(() => {
    setFormat(fixedFormat ?? 'png');
    setBorderFrame(mode === 'screenshot');
    setPageRange(mode === 'screenshot' ? '1' : '');
    setPages((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return [];
    });
  }, [fixedFormat, mode]);

  useEffect(() => {
    return () => {
      pagesRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  const executeRender = useCallback(
    async (
      targetDoc: LoadedPdfDoc,
      opts: {
        format: RenderImageFormat;
        scale: number;
        quality: number;
        pageRange: string;
        background: 'white' | 'transparent';
        borderFrame: boolean;
      }
    ) => {
      const seq = ++runSeqRef.current;
      setProgress({ done: 0, total: 1 });
      const res = await renderPdfPagesToImages(targetDoc.bytes, targetDoc.fileName, {
        ...opts,
        onProgress: (done, total) => {
          if (seq === runSeqRef.current) setProgress({ done, total });
        }
      });
      if (seq !== runSeqRef.current) {
        res.pages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
        return;
      }
      setPages((prev) => {
        prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
        return res.pages;
      });
      setTotalPages(res.totalPages);
      setProgress(null);
      setStatusText(
        `Rendered ${res.pages.length} of ${res.totalPages} page(s) as ${opts.format.toUpperCase()} (${opts.scale}x)`
      );
    },
    [setStatusText]
  );

  const source = usePdfBytesSource({
    initialFile,
    onClearInitialFile,
    onLoaded: async (loaded) => {
      await executeRender(loaded, {
        format: fixedFormat ?? format,
        scale,
        quality,
        pageRange,
        background,
        borderFrame
      });
    }
  });

  const handleRerender = async () => {
    if (!source.doc) return;
    source.setLoading(true);
    source.setError(null);
    try {
      await executeRender(source.doc, {
        format: fixedFormat ?? format,
        scale,
        quality,
        pageRange,
        background,
        borderFrame
      });
    } catch (err) {
      source.setError(err instanceof Error ? err.message : 'Rendering failed.');
      setProgress(null);
    } finally {
      source.setLoading(false);
    }
  };

  const handleDownloadZip = () => {
    if (!source.doc || pages.length === 0) return;
    const zipBytes = createZipFromEntries(pages.map((p) => ({ name: p.fileName, bytes: p.bytes })));
    downloadPdfBytes(
      deriveOutputName(source.doc.fileName, `${mode}-${format}`, 'zip'),
      zipBytes,
      'application/zip'
    );
    setStatusText(`Downloaded ZIP archive (${pages.length} image(s))`);
  };

  const handleCopyImage = async (page: RenderedPdfPageImage) => {
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        setStatusText('Image clipboard write is unavailable; use Download instead.');
        return;
      }
      let pngBlob: Blob;
      if (page.mime === 'image/png') {
        pngBlob = new Blob([new Uint8Array(page.bytes)], { type: 'image/png' });
      } else {
        const img = new Image();
        img.src = page.previewUrl;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = page.width;
        canvas.height = page.height;
        canvas.getContext('2d')?.drawImage(img, 0, 0);
        pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
        });
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setCopiedPage(page.pageNumber);
      setTimeout(() => setCopiedPage(null), 1800);
      setStatusText(`Copied Page ${page.pageNumber} snapshot to clipboard`);
    } catch {
      setStatusText('Could not copy image to clipboard; use Download instead.');
    }
  };

  const activeFormat = fixedFormat ?? format;

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <FromPdfToolbar
        doc={source.doc}
        loading={source.loading}
        error={source.error}
        onPickFile={(f) => void source.loadFile(f)}
        onLoadSample={() => void source.loadSample()}
        extraActions={
          pages.length > 0 && (
            <>
              {pages.length === 1 && (
                <button
                  type="button"
                  onClick={() => downloadPdfBytes(pages[0].fileName, pages[0].bytes, pages[0].mime)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download {activeFormat.toUpperCase()}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadZip}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download ZIP ({pages.length})</span>
              </button>
            </>
          )
        }
      />

      {!source.doc ? (
        <EmptyDropPrompt
          title={
            mode === 'screenshot'
              ? 'Drop a PDF to capture high-resolution page screenshots'
              : `Drop a PDF to render pages as ${activeFormat.toUpperCase()} images`
          }
          subtitle="100% client-side via PDF.js — zero uploads, zero network requests."
          sampleLabel="Load Sample PDF"
          onPickFile={(f) => void source.loadFile(f)}
          onLoadSample={() => void source.loadSample()}
        />
      ) : (
        <>
          <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
            {!fixedFormat && (
              <label className="space-y-1 text-xs font-bold">
                <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Format</span>
                <select value={format} onChange={(e) => setFormat(e.target.value as RenderImageFormat)} className="jk-select">
                  <option value="png">PNG (Lossless)</option>
                  <option value="jpg">JPG (Compressed)</option>
                  <option value="webp">WebP (Modern)</option>
                </select>
              </label>
            )}

            <label className="space-y-1 text-xs font-bold">
              <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Resolution Scale</span>
              <select value={scale} onChange={(e) => setScale(Number(e.target.value))} className="jk-select">
                <option value={1}>1x (72 DPI)</option>
                <option value={2}>2x (144 DPI)</option>
                <option value={3}>3x (216 DPI)</option>
              </select>
            </label>

            {(activeFormat === 'jpg' || activeFormat === 'webp') && (
              <label className="space-y-1 text-xs font-bold min-w-[140px]">
                <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">
                  Quality ({Math.round(quality * 100)}%)
                </span>
                <input
                  type="range"
                  min={0.4}
                  max={1}
                  step={0.04}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-[#111111]"
                />
              </label>
            )}

            {activeFormat !== 'jpg' && (
              <label className="space-y-1 text-xs font-bold">
                <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Background</span>
                <select
                  value={background}
                  onChange={(e) => setBackground(e.target.value as 'white' | 'transparent')}
                  className="jk-select"
                >
                  <option value="white">Solid White</option>
                  <option value="transparent">Transparent</option>
                </select>
              </label>
            )}

            <label className="space-y-1 text-xs font-bold flex-1 min-w-[160px]">
              <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">
                Pages (blank = all {totalPages || ''})
              </span>
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="e.g. 1-2, 4"
                className="jk-input font-mono-jk text-xs"
              />
            </label>

            {(mode === 'screenshot' || mode === 'images') && (
              <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-bold bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer">
                <input type="checkbox" checked={borderFrame} onChange={(e) => setBorderFrame(e.target.checked)} />
                <span>Framed Snapshot</span>
              </label>
            )}

            <button
              type="button"
              onClick={() => void handleRerender()}
              disabled={source.loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-60"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {mode === 'screenshot' ? <Camera className="w-3.5 h-3.5" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>{mode === 'screenshot' ? 'Capture Snapshot' : 'Render Pages'}</span>
            </button>
          </div>

          {progress && (
            <div className="p-3 jk-surface font-mono-jk text-xs font-bold">
              Rendering page {progress.done} of {progress.total}...
            </div>
          )}

          {pages.length > 0 && (
            <div data-testid="pdf-rendered-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pages.map((p) => (
                <div key={p.pageNumber} className="p-3 jk-surface space-y-2.5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 font-mono-jk text-xs">
                    <span className="font-extrabold">Page {p.pageNumber}</span>
                    <span className="text-[var(--ink-muted)]">
                      {p.width}×{p.height} · {formatFileBytes(p.bytes.byteLength)}
                    </span>
                  </div>
                  <div className="bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded p-2 flex items-center justify-center min-h-[200px]">
                    <img src={p.previewUrl} alt={`Rendered page ${p.pageNumber}`} className="max-h-64 w-auto object-contain" />
                  </div>
                  <div className="flex items-center gap-2 mt-auto pt-1">
                    <button
                      type="button"
                      onClick={() => downloadPdfBytes(p.fileName, p.bytes, p.mime)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                    {mode === 'screenshot' && (
                      <button
                        type="button"
                        onClick={() => void handleCopyImage(p)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--surface-raised)] jk-tactile-sm cursor-pointer"
                        style={{ borderRadius: 'var(--radius-sm)' }}
                      >
                        {copiedPage === p.pageNumber ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedPage === p.pageNumber ? 'Copied' : 'Copy'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function PdfExtractImagesTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [pageRange, setPageRange] = useState('');
  const [fallbackToSnapshot, setFallbackToSnapshot] = useState(true);
  const [images, setImages] = useState<ExtractedPdfImage[]>([]);
  const [metaSummary, setMetaSummary] = useState<{ totalPages: number; fallbackCount: number } | null>(null);
  const imagesRef = useRef<ExtractedPdfImage[]>([]);
  imagesRef.current = images;

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, []);

  const runExtract = useCallback(
    async (targetDoc: LoadedPdfDoc, range: string, fallback: boolean) => {
      const res = await extractPdfEmbeddedImages(targetDoc.bytes, targetDoc.fileName, {
        pageRange: range,
        fallbackToPageSnapshot: fallback
      });
      setImages((prev) => {
        prev.forEach((img) => URL.revokeObjectURL(img.previewUrl));
        return res.images;
      });
      setMetaSummary({ totalPages: res.totalPages, fallbackCount: res.usedFallbackCount });
      setStatusText(`Extracted ${res.images.length} image(s) from ${res.totalPages} page(s)`);
    },
    [setStatusText]
  );

  const source = usePdfBytesSource({
    initialFile,
    onClearInitialFile,
    onLoaded: async (loaded) => runExtract(loaded, pageRange, fallbackToSnapshot)
  });

  const handleRerun = async () => {
    if (!source.doc) return;
    source.setLoading(true);
    source.setError(null);
    try {
      await runExtract(source.doc, pageRange, fallbackToSnapshot);
    } catch (err) {
      source.setError(err instanceof Error ? err.message : 'Image extraction failed.');
    } finally {
      source.setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <FromPdfToolbar
        doc={source.doc}
        loading={source.loading}
        error={source.error}
        onPickFile={(f) => void source.loadFile(f)}
        onLoadSample={() => void source.loadSample()}
        extraActions={
          images.length > 0 && source.doc && (
            <button
              type="button"
              onClick={() => {
                const zipBytes = createZipFromEntries(images.map((img) => ({ name: img.fileName, bytes: img.bytes })));
                downloadPdfBytes(deriveOutputName(source.doc!.fileName, 'extracted-images', 'zip'), zipBytes, 'application/zip');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Download All ZIP ({images.length})</span>
            </button>
          )
        }
      />

      {!source.doc ? (
        <EmptyDropPrompt
          title="Drop a PDF to inspect and extract embedded XObject images"
          subtitle="Extracts raster XObjects, inline images, or optional page snapshots locally."
          sampleLabel="Load Sample PDF"
          onPickFile={(f) => void source.loadFile(f)}
          onLoadSample={() => void source.loadSample()}
        />
      ) : (
        <>
          <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-xs font-bold flex-1 min-w-[160px]">
              <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Pages (blank = all)</span>
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="e.g. 1-3"
                className="jk-input font-mono-jk text-xs"
              />
            </label>

            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-bold bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer">
              <input type="checkbox" checked={fallbackToSnapshot} onChange={(e) => setFallbackToSnapshot(e.target.checked)} />
              <span>Fallback to page snapshot if no embedded raster</span>
            </label>

            <button
              type="button"
              onClick={() => void handleRerun()}
              disabled={source.loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Extract Images</span>
            </button>
          </div>

          {metaSummary && (
            <div data-testid="extracted-images-summary" className="jk-pill bg-[var(--surface)]">
              Found {images.length} image(s) across {metaSummary.totalPages} page(s)
              {metaSummary.fallbackCount > 0 ? ` · ${metaSummary.fallbackCount} page snapshot(s)` : ''}
            </div>
          )}

          {images.length === 0 ? (
            <div className="p-6 jk-surface text-sm text-[var(--ink-muted)] font-mono-jk">
              No embedded images found in the selected pages. Enable page snapshot fallback to capture vector pages.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {images.map((img) => (
                <div key={img.id} className="p-3 jk-surface space-y-2.5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 font-mono-jk text-xs">
                    <span className="font-extrabold">Page {img.pageNumber}</span>
                    <span className="jk-pill bg-[var(--accent-primary)] text-[#111111] py-0.5 px-1.5 text-[10px]">
                      {img.source}
                    </span>
                  </div>
                  <div className="bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded p-2 flex items-center justify-center min-h-[160px]">
                    <img src={img.previewUrl} alt={img.fileName} className="max-h-52 w-auto object-contain" />
                  </div>
                  <div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
                    {img.width}×{img.height} · {formatFileBytes(img.bytes.byteLength)}
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadPdfBytes(img.fileName, img.bytes, 'image/png')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer mt-auto"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
