import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, ImagePlus, RotateCcw, Sparkles, Upload } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import { rgbToHex, type PaletteColor, type PixelBuffer } from '../../engines/image-filters';
import { createSamplePixelBuffer } from './m8-2-samples';
import {
  computeAlphaCoverage,
  decodeImageFile,
  DEFAULT_M82_PARAMS,
  downscalePixelBuffer,
  encodePixelBufferToBlob,
  isPaletteTool,
  isTransparentOutputTool,
  runM82Filter,
  type M82Params
} from './m8-2-shared';
import { lazyComponent } from '../../utils/lazy-component';

const M82ExtractPanel = lazyComponent(() => import('./m8-2-extract-panel').then((m) => m.M82ExtractPanel));
const M82FiltersPanel = lazyComponent(() => import('./m8-2-filters-panel').then((m) => m.M82FiltersPanel));

const EXTRACT_PANEL_IDS = new Set([
  'color-extractor',
  'image-palette',
  'green-screen-remover',
  'remove-white-background',
  'remove-background',
  'signature-extractor'
]);

export default function BatchM82Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const toolId = tool.slug;
  const transparentMode = isTransparentOutputTool(toolId);
  const paletteMode = isPaletteTool(toolId);

  const [params, setParams] = useState<M82Params>(DEFAULT_M82_PARAMS);
  const [fullSrc, setFullSrc] = useState<PixelBuffer | null>(null);
  const [previewSrc, setPreviewSrc] = useState<PixelBuffer | null>(null);
  const [fileName, setFileName] = useState<string>('sample.png');
  const [viewMode, setViewMode] = useState<'after' | 'split' | 'before'>('after');
  const [splitPct, setSplitPct] = useState<number>(50);
  const [exportFormat, setExportFormat] = useState<'png' | 'jpeg' | 'webp'>('png');
  const [exportQuality, setExportQuality] = useState<number>(92);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setExportFormat('png');
    setViewMode(paletteMode ? 'after' : 'split');
  }, [toolId, paletteMode]);

  const applyLoadedBuffer = useCallback((buf: PixelBuffer, name: string) => {
    setFullSrc(buf);
    setPreviewSrc(downscalePixelBuffer(buf, 680));
    setFileName(name);
    setErrorMsg(null);
  }, []);

  const handleFile = useCallback(
    async (file: File) => {
      setBusy(true);
      setErrorMsg(null);
      try {
        const decoded = await decodeImageFile(file);
        applyLoadedBuffer(decoded, file.name);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to decode image');
      } finally {
        setBusy(false);
      }
    },
    [applyLoadedBuffer]
  );

  const loadSample = useCallback(() => {
    const sample = createSamplePixelBuffer(toolId);
    applyLoadedBuffer(sample, `${toolId}-sample.png`);
    setParams((prev) => ({ ...prev, bgSeed: null }));
  }, [toolId, applyLoadedBuffer]);

  useEffect(() => {
    if (initialFile) {
      void handleFile(initialFile).finally(() => {
        onClearInitialFile?.();
      });
    }
  }, [initialFile, handleFile, onClearInitialFile]);

  const processed = useMemo(() => {
    if (!previewSrc) return null;
    const t0 = performance.now();
    const res = runM82Filter(toolId, previewSrc, params);
    const ms = Math.max(1, Math.round(performance.now() - t0));
    const alphaStats = transparentMode ? computeAlphaCoverage(res.output) : { transparentPct: 0 };
    return { ...res, ms, transparentPct: alphaStats.transparentPct };
  }, [previewSrc, toolId, params, transparentMode]);

  useEffect(() => {
    if (!previewSrc || !processed) {
      setStatusText('Drop an image or load a sample to begin');
      return;
    }
    const dimLabel = fullSrc ? `${fullSrc.width}×${fullSrc.height}` : `${previewSrc.width}×${previewSrc.height}`;
    if (paletteMode) {
      setStatusText(`${dimLabel} · ${processed.palette.length} palette colors · ${processed.ms} ms`);
    } else if (transparentMode) {
      setStatusText(`${dimLabel} · ${processed.transparentPct}% transparent · ${processed.ms} ms`);
    } else {
      setStatusText(`${dimLabel} · rendered locally in ${processed.ms} ms`);
    }
  }, [previewSrc, fullSrc, processed, paletteMode, transparentMode, setStatusText]);

  // Paint Before/After/Split onto preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !previewSrc || !processed) return;
    canvas.width = previewSrc.width;
    canvas.height = previewSrc.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = previewSrc.width;
    const h = previewSrc.height;
    const imgData = ctx.createImageData(w, h);
    const dst = imgData.data;
    const before = previewSrc.data;
    const after = processed.output.data;

    if (viewMode === 'before') {
      dst.set(before);
    } else if (viewMode === 'after') {
      dst.set(after);
    } else {
      const splitX = Math.round((w * splitPct) / 100);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const srcArr = x < splitX ? before : after;
          dst[idx] = srcArr[idx];
          dst[idx + 1] = srcArr[idx + 1];
          dst[idx + 2] = srcArr[idx + 2];
          dst[idx + 3] = srcArr[idx + 3];
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);

    if (viewMode === 'split') {
      const splitX = Math.round((w * splitPct) / 100);
      ctx.save();
      ctx.fillStyle = '#111111';
      ctx.fillRect(Math.max(0, splitX - 1), 0, 3, h);
      ctx.fillStyle = '#FFD84D';
      ctx.fillRect(splitX, 0, 1, h);
      ctx.restore();
    }
  }, [previewSrc, processed, viewMode, splitPct]);

  const updateParams = useCallback((patch: Partial<M82Params>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!previewSrc) return;
    if (toolId !== 'green-screen-remover' && toolId !== 'remove-background') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(previewSrc.width - 1, Math.floor(((e.clientX - rect.left) / rect.width) * previewSrc.width)));
    const y = Math.max(0, Math.min(previewSrc.height - 1, Math.floor(((e.clientY - rect.top) / rect.height) * previewSrc.height)));

    if (toolId === 'green-screen-remover') {
      const idx = (y * previewSrc.width + x) * 4;
      const hex = rgbToHex(previewSrc.data[idx], previewSrc.data[idx + 1], previewSrc.data[idx + 2]);
      updateParams({ greenKeyHex: hex });
    } else if (toolId === 'remove-background') {
      updateParams({ bgSeed: { x, y } });
    }
  };

  const handleDownload = async () => {
    if (!fullSrc) return;
    setBusy(true);
    try {
      const fullResult = runM82Filter(toolId, fullSrc, params);
      const blob = await encodePixelBufferToBlob(
        fullResult.output,
        exportFormat,
        exportQuality / 100
      );
      const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
      const base = fileName.replace(/\.[^.]+$/, '') || 'image';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}-${toolId}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusText(`Downloaded ${base}-${toolId}.${ext} (${Math.round(blob.size / 1024)} KB)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPng = async () => {
    if (!fullSrc) return;
    setBusy(true);
    try {
      const fullResult = runM82Filter(toolId, fullSrc, params);
      const blob = await encodePixelBufferToBlob(fullResult.output, 'png', 1);
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setStatusText('Copied processed PNG to clipboard');
      } else {
        setStatusText('Clipboard image write unavailable in this browser');
      }
    } catch {
      setStatusText('Unable to copy PNG to clipboard');
    } finally {
      setBusy(false);
    }
  };

  const checkerboardBg = {
    backgroundImage:
      'linear-gradient(45deg, #d8d4ca 25%, transparent 25%), linear-gradient(-45deg, #d8d4ca 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d8d4ca 75%), linear-gradient(-45deg, transparent 75%, #d8d4ca 75%)',
    backgroundSize: '18px 18px',
    backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
    backgroundColor: '#f7f5f0'
  };

  const pixelArtPalette: PaletteColor[] =
    toolId === 'pixel-art-maker' && processed ? processed.palette : [];

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 jk-surface">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Upload className="w-3.5 h-3.5" />
            Choose Image
          </button>
          <button
            type="button"
            data-testid="load-sample-btn"
            onClick={loadSample}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Load Sample Image
          </button>
          <button
            type="button"
            onClick={() => setParams(DEFAULT_M82_PARAMS)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        {fullSrc && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Export format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as 'png' | 'jpeg' | 'webp')}
              className="jk-select text-xs"
            >
              <option value="png">PNG {transparentMode ? '(Transparent)' : ''}</option>
              <option value="jpeg">JPG</option>
              <option value="webp">WebP</option>
            </select>
            {exportFormat !== 'png' && (
              <label className="inline-flex items-center gap-1.5 text-xs font-mono-jk font-bold">
                <span>Q:{exportQuality}%</span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={exportQuality}
                  onChange={(e) => setExportQuality(Number(e.target.value))}
                  className="w-20"
                />
              </label>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCopyPng()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy PNG
            </button>
            <button
              type="button"
              data-testid="download-btn"
              disabled={busy}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Download className="w-3.5 h-3.5" />
              Download {exportFormat.toUpperCase()}
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs jk-surface">
          {errorMsg}
        </div>
      )}

      {/* Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Preview Column */}
        <div className="lg:col-span-8 p-4 jk-surface space-y-3">
          {!previewSrc ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              data-drag-over={dragOver}
              className="jk-dropzone-striped p-10 text-center space-y-4"
            >
              <div className="w-12 h-12 mx-auto bg-[var(--surface)] border border-[var(--line-strong)] rounded-md flex items-center justify-center shadow-sm">
                <ImagePlus className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-extrabold uppercase tracking-tight">
                  Drop an image here
                </h2>
                <p className="text-xs font-semibold">
                  PNG, JPG, WebP, GIF, BMP, or AVIF — processed 100% locally in your browser.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] border border-[var(--line-strong)] rounded cursor-pointer"
                >
                  Choose Image
                </button>
                <button
                  type="button"
                  onClick={loadSample}
                  className="px-4 py-2 text-xs font-extrabold bg-white text-[#111111] border border-[var(--line-strong)] rounded cursor-pointer"
                >
                  Load Sample Image
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono-jk text-xs font-bold truncate">
                  {fileName} · {fullSrc?.width}×{fullSrc?.height}px
                </div>
                {!paletteMode && (
                  <div className="flex items-center gap-1.5">
                    {(['before', 'split', 'after'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setViewMode(m)}
                        className={`px-2.5 py-1 text-[11px] font-bold uppercase jk-tactile-sm cursor-pointer ${
                          viewMode === m ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                        }`}
                        style={{ borderRadius: 'var(--radius-sm)' }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {viewMode === 'split' && !paletteMode && (
                <label className="flex items-center gap-3 text-xs font-bold">
                  <span className="shrink-0 font-mono-jk">Before / After Split</span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={splitPct}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    className="w-full accent-[var(--accent-blue)] cursor-pointer"
                  />
                  <span className="font-mono-jk w-10 text-end">{splitPct}%</span>
                </label>
              )}

              <div
                className="relative overflow-hidden border border-[var(--line-strong)] rounded-md flex items-center justify-center min-h-[260px] p-2"
                style={checkerboardBg}
              >
                <canvas
                  ref={canvasRef}
                  data-testid="preview-canvas"
                  data-width={processed?.output.width ?? previewSrc.width}
                  data-height={processed?.output.height ?? previewSrc.height}
                  onClick={handleCanvasClick}
                  className={`max-w-full max-h-[520px] h-auto object-contain ${
                    toolId === 'green-screen-remover' || toolId === 'remove-background'
                      ? 'cursor-crosshair'
                      : ''
                  }`}
                />
              </div>
            </>
          )}
        </div>

        {/* Parameters / Output Inspector Column */}
        <div className="lg:col-span-4 p-4 jk-surface space-y-4">
          <div className="font-mono-jk text-xs font-extrabold uppercase tracking-wider pb-2 border-b-2 border-[var(--line)]">
            {paletteMode ? 'Color Extraction' : 'Parameters'}
          </div>
          {EXTRACT_PANEL_IDS.has(toolId) ? (
            <M82ExtractPanel
              toolId={toolId}
              params={params}
              palette={processed?.palette ?? []}
              transparentPct={processed?.transparentPct ?? 0}
              onChange={updateParams}
            />
          ) : (
            <M82FiltersPanel
              toolId={toolId}
              params={params}
              usedThreshold={processed?.usedThreshold}
              pixelArtPalette={pixelArtPalette}
              onChange={updateParams}
            />
          )}
        </div>
      </div>
    </div>
  );
}
