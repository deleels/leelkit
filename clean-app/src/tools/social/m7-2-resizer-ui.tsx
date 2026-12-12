import { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, CheckSquare, Download, ImagePlus, Sparkles, Square } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  buildResizedZipBytes,
  exportCanvasToBlob,
  renderResizedPresetCanvas,
  SOCIAL_CANVAS_PRESETS,
  type ExportImageFormat,
  type ImageFitMode,
  type SocialPresetId
} from '../../engines/social-canvas';
import { downloadBlob, loadImageFile, type LoadedImageAsset } from './m7-2-shared';

function createSampleSourceCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 1000;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 1600, 1000);
    grad.addColorStop(0, '#ffd84d');
    grad.addColorStop(0.55, '#6ee7b7');
    grad.addColorStop(1, '#7fd8ff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1600, 1000);

    ctx.fillStyle = '#111111';
    ctx.fillRect(140, 140, 1320, 720);
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(128, 128, 1320, 720);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 8;
    ctx.strokeRect(128, 128, 1320, 720);

    ctx.fillStyle = '#111111';
    ctx.font = '800 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LEELKIT SOCIAL RESIZER', 788, 430);

    ctx.font = '600 38px sans-serif';
    ctx.fillStyle = '#4a4740';
    ctx.fillText('Upload any image to batch-export every platform size', 788, 530);
  }
  return c;
}

function PresetPreviewThumb({
  preset,
  source,
  srcW,
  srcH,
  fit,
  bgColor
}: {
  preset: (typeof SOCIAL_CANVAS_PRESETS)[number];
  source: CanvasImageSource | null;
  srcW: number;
  srcH: number;
  fit: ImageFitMode;
  bgColor: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // Preview scaled down cleanly to max 320px wide for crisp fast grid rendering
    const scale = Math.min(1, 320 / Math.max(preset.width, preset.height));
    const previewPreset = {
      label: preset.label,
      width: Math.max(48, Math.round(preset.width * scale)),
      height: Math.max(48, Math.round(preset.height * scale))
    };
    renderResizedPresetCanvas(canvas, previewPreset, source, srcW, srcH, fit, bgColor);
  }, [preset, source, srcW, srcH, fit, bgColor]);

  return (
    <canvas
      ref={ref}
      className="max-w-full max-h-36 w-auto h-auto mx-auto block border border-[var(--line)]"
    />
  );
}

export function SocialImageResizerWorkspace({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedIds, setSelectedIds] = useState<SocialPresetId[]>([
    'instagram-post',
    'instagram-story',
    'linkedin-post',
    'og-image',
    'x-post',
    'youtube-thumbnail'
  ]);
  const [fitMode, setFitMode] = useState<ImageFitMode>('cover');
  const [bgColor, setBgColor] = useState('#141413');
  const [format, setFormat] = useState<ExportImageFormat>('png');
  const [quality, setQuality] = useState(0.92);
  const [imageAsset, setImageAsset] = useState<LoadedImageAsset | null>(null);
  const [sampleCanvas, setSampleCanvas] = useState<HTMLCanvasElement | null>(null);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (typeof document !== 'undefined') {
      setSampleCanvas(createSampleSourceCanvas());
    }
  }, []);

  useEffect(() => {
    return () => {
      if (imageAsset?.objectUrl) {
        URL.revokeObjectURL(imageAsset.objectUrl);
      }
    };
  }, [imageAsset]);

  useEffect(() => {
    if (!initialFile) return;
    let alive = true;
    void loadImageFile(initialFile)
      .then((asset) => {
        if (!alive) {
          URL.revokeObjectURL(asset.objectUrl);
          return;
        }
        setImageAsset(asset);
        setErrorMsg('');
        onClearInitialFile?.();
      })
      .catch((err: unknown) => {
        if (alive) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to decode image');
          onClearInitialFile?.();
        }
      });
    return () => {
      alive = false;
    };
  }, [initialFile, onClearInitialFile]);

  const activeSource: CanvasImageSource | null = imageAsset?.element ?? sampleCanvas;
  const activeSrcW = imageAsset?.width ?? sampleCanvas?.width ?? 1600;
  const activeSrcH = imageAsset?.height ?? sampleCanvas?.height ?? 1000;

  const activePresets = useMemo(
    () => SOCIAL_CANVAS_PRESETS.filter((p) => selectedIds.includes(p.id)),
    [selectedIds]
  );

  useEffect(() => {
    setStatusText(
      `${activePresets.length} presets selected · Source ${activeSrcW}×${activeSrcH}px · Fit: ${fitMode}`
    );
  }, [activePresets.length, activeSrcW, activeSrcH, fitMode, setStatusText]);

  const togglePreset = (id: SocialPresetId) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDownloadSingle = async (preset: (typeof SOCIAL_CANVAS_PRESETS)[number]) => {
    const outCanvas = document.createElement('canvas');
    renderResizedPresetCanvas(outCanvas, preset, activeSource, activeSrcW, activeSrcH, fitMode, bgColor);
    const blob = await exportCanvasToBlob(outCanvas, format, quality);
    const ext = format === 'jpeg' ? 'jpg' : format;
    downloadBlob(blob, `${preset.id}-${preset.width}x${preset.height}.${ext}`);
  };

  const handleDownloadZip = async () => {
    if (activePresets.length === 0) return;
    setIsExportingZip(true);
    try {
      const ext = format === 'jpeg' ? 'jpg' : format;
      const entries: Array<{ filename: string; bytes: Uint8Array }> = [];
      for (const preset of activePresets) {
        const outCanvas = document.createElement('canvas');
        renderResizedPresetCanvas(
          outCanvas,
          preset,
          activeSource,
          activeSrcW,
          activeSrcH,
          fitMode,
          bgColor
        );
        const blob = await exportCanvasToBlob(outCanvas, format, quality);
        const buffer = await blob.arrayBuffer();
        entries.push({
          filename: `${preset.id}-${preset.width}x${preset.height}.${ext}`,
          bytes: new Uint8Array(buffer)
        });
      }
      const zipBytes = buildResizedZipBytes(entries);
      const zipCopy = new Uint8Array(zipBytes.length);
      zipCopy.set(zipBytes);
      downloadBlob(
        new Blob([zipCopy.buffer], { type: 'application/zip' }),
        `social-resized-${activePresets.length}-presets.zip`
      );
    } finally {
      setIsExportingZip(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="Upload image to resize"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void loadImageFile(f)
              .then((asset) => {
                setImageAsset(asset);
                setErrorMsg('');
              })
              .catch((err: unknown) =>
                setErrorMsg(err instanceof Error ? err.message : 'Unable to decode image')
              );
          }
          e.target.value = '';
        }}
      />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{imageAsset ? 'Replace Image' : 'Upload Image'}</span>
        </button>

        {imageAsset && (
          <button
            type="button"
            onClick={() => setImageAsset(null)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Use Sample Graphic</span>
          </button>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Fit:</span>
          <select
            aria-label="Resize fit mode"
            value={fitMode}
            onChange={(e) => setFitMode(e.target.value as ImageFitMode)}
            className="jk-select py-1 text-xs"
          >
            <option value="cover">Cover (Crop to Fill)</option>
            <option value="contain">Contain (Letterbox)</option>
            <option value="fill">Fill (Stretch)</option>
          </select>
        </label>

        {fitMode === 'contain' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Backdrop:</span>
            <input
              type="color"
              aria-label="Contain backdrop color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="w-8 h-7 border border-[var(--line)] rounded cursor-pointer"
            />
          </label>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Format:</span>
          <select
            aria-label="Output format"
            value={format}
            onChange={(e) => setFormat(e.target.value as ExportImageFormat)}
            className="jk-select py-1 text-xs"
          >
            <option value="png">PNG</option>
            <option value="jpeg">JPG</option>
            <option value="webp">WebP</option>
          </select>
        </label>

        {format !== 'png' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Quality {Math.round(quality * 100)}%</span>
            <input
              type="range"
              min={0.5}
              max={1}
              step={0.02}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-20"
            />
          </label>
        )}

        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedIds(SOCIAL_CANVAS_PRESETS.map((p) => p.id))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
            <span>None</span>
          </button>
          <button
            type="button"
            data-testid="m72-resizer-zip-btn"
            disabled={activePresets.length === 0 || isExportingZip}
            onClick={() => void handleDownloadZip()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isExportingZip ? 'Packaging ZIP...' : `Download ZIP (${activePresets.length})`}
            </span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] text-xs font-bold jk-surface">
          {errorMsg}
        </div>
      )}

      {/* Preset Selection Pills */}
      <div className="p-3 jk-surface flex flex-wrap gap-2">
        {SOCIAL_CANVAS_PRESETS.map((preset) => {
          const checked = selectedIds.includes(preset.id);
          return (
            <label
              key={preset.id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold cursor-pointer border border-[var(--line)] rounded ${
                checked ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => togglePreset(preset.id)}
              />
              <span>{preset.label}</span>
              <span className="font-mono-jk text-[10px] opacity-80">
                {preset.width}×{preset.height}
              </span>
            </label>
          );
        })}
      </div>

      {/* Resized Preset Grid */}
      {activePresets.length === 0 ? (
        <div className="p-8 jk-surface text-center text-sm font-bold text-[var(--ink-muted)]">
          Select at least one social media preset above to preview and export.
        </div>
      ) : (
        <div
          data-testid="m72-resizer-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {activePresets.map((preset) => (
            <div key={preset.id} className="jk-surface p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold">{preset.label}</div>
                  <div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
                    {preset.width}×{preset.height}px · {preset.aspectLabel}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadSingle(preset)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer shrink-0"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save</span>
                </button>
              </div>
              <div className="p-2 bg-[var(--bg-subtle)] rounded flex items-center justify-center min-h-[150px]">
                <PresetPreviewThumb
                  preset={preset}
                  source={activeSource}
                  srcW={activeSrcW}
                  srcH={activeSrcH}
                  fit={fitMode}
                  bgColor={bgColor}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
