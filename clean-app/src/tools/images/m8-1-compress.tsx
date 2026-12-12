import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  computeResizeDimensions,
  encodeCanvasToFormat,
  formatBytes,
  renderTransformedCanvas,
  replaceFileExtension
} from '../../engines/image-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  CHECKERBOARD_STYLE,
  formatSavingsLabel,
  ImageDropBar,
  triggerDownloadBytes,
  useSingleImageState
} from './m8-1-shared';

export function ImageCompressTool({
  optimizerMode = false,
  initialFile,
  onClearInitialFile
}: {
  optimizerMode?: boolean;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const { image, error, loadFile, loadSample, clear } = useSingleImageState(
    initialFile,
    onClearInitialFile
  );

  const [format, setFormat] = useState<'png' | 'webp' | 'jpg'>(optimizerMode ? 'webp' : 'png');
  const [quality, setQuality] = useState(0.75);
  const [pngColors, setPngColors] = useState(optimizerMode ? 128 : 256);
  const [maxWidth, setMaxWidth] = useState(optimizerMode ? 1280 : 0);
  const [output, setOutput] = useState<{
    bytes: Uint8Array;
    mime: string;
    actualFormat: string;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    if (!image) {
      setOutput(null);
      return;
    }
    let active = true;
    const resize =
      maxWidth > 0 && image.width > maxWidth
        ? computeResizeDimensions(image.width, image.height, { mode: 'width', width: maxWidth })
        : null;
    const targetCanvas = resize
      ? renderTransformedCanvas(image.canvas, { resize })
      : image.canvas;

    encodeCanvasToFormat(targetCanvas, {
      format,
      quality,
      pngQuantizeColors: format === 'png' ? pngColors : 0
    }).then((res) => {
      if (!active) return;
      const blob = new Blob([new Uint8Array(res.bytes)], { type: res.mime });
      const previewUrl = URL.createObjectURL(blob);
      setOutput((prev) => {
        if (prev?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(prev.previewUrl);
        return {
          bytes: res.bytes,
          mime: res.mime,
          actualFormat: res.actualFormat,
          previewUrl,
          width: targetCanvas.width,
          height: targetCanvas.height
        };
      });
      setStatusText(
        `Compressed ${image.file.name}: ${formatBytes(image.bytes.length)} → ${formatSavingsLabel(image.bytes.length, res.bytes.length)}`
      );
    });

    return () => {
      active = false;
    };
  }, [image, format, quality, pngColors, maxWidth, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <ImageDropBar
        onFiles={(files) => {
          if (files[0]) void loadFile(files[0]);
        }}
        onLoadSample={() => void loadSample('png')}
        fileSummary={image ? `${image.file.name} · ${formatBytes(image.bytes.length)}` : null}
        onClear={() => {
          clear();
          setOutput(null);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Format:</span>
          <select
            aria-label="Compression format"
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
            className="jk-select py-1 text-xs"
          >
            <option value="png">PNG (UPNG Quantized)</option>
            <option value="webp">WebP</option>
            <option value="jpg">JPG (JPEG)</option>
          </select>
        </label>

        {format === 'png' ? (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Palette Colors:</span>
            <select
              aria-label="PNG palette colors"
              value={pngColors}
              onChange={(e) => setPngColors(Number(e.target.value))}
              className="jk-select py-1 text-xs"
            >
              <option value={256}>256 colors (Balanced)</option>
              <option value={128}>128 colors (Compact)</option>
              <option value={64}>64 colors (Tiny)</option>
              <option value={32}>32 colors (Ultra-small)</option>
              <option value={0}>Lossless (0)</option>
            </select>
          </label>
        ) : (
          <label className="inline-flex items-center gap-2 text-xs font-bold">
            <span>Quality: {Math.round(quality * 100)}%</span>
            <input
              type="range"
              aria-label="Compression quality"
              min={0.1}
              max={1}
              step={0.05}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
            />
          </label>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Max Width (0 = keep):</span>
          <input
            type="number"
            aria-label="Max width"
            min={0}
            step={100}
            value={maxWidth}
            onChange={(e) => setMaxWidth(Math.max(0, Number(e.target.value) || 0))}
            className="jk-input py-1 px-2 text-xs w-24 font-mono-jk"
          />
        </label>

        {output && image && (
          <button
            type="button"
            onClick={() =>
              triggerDownloadBytes(
                output.bytes,
                replaceFileExtension(`${image.file.name.replace(/\.[^.]+$/, '')}-min`, output.actualFormat),
                output.mime
              )
            }
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download ({formatSavingsLabel(image.bytes.length, output.bytes.length)})</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div data-testid="compress-result" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <div className="flex justify-between font-mono-jk text-xs font-bold">
            <span>BEFORE</span>
            <span>{image ? `${image.width}×${image.height} · ${formatBytes(image.bytes.length)}` : '—'}</span>
          </div>
          <div className="min-h-[220px] flex items-center justify-center rounded border border-[var(--line-strong)] p-2" style={CHECKERBOARD_STYLE}>
            {image ? (
              <img src={image.previewUrl} alt="Original before compression" className="max-h-64 max-w-full object-contain" />
            ) : (
              <span className="text-xs text-[#4a4740]">Load an image to compress</span>
            )}
          </div>
        </div>

        <div className="jk-surface p-4 space-y-2">
          <div className="flex justify-between font-mono-jk text-xs font-bold">
            <span>AFTER COMPRESSION</span>
            <span>
              {output && image
                ? `${output.width}×${output.height} · ${formatSavingsLabel(image.bytes.length, output.bytes.length)}`
                : '—'}
            </span>
          </div>
          <div className="min-h-[220px] flex items-center justify-center rounded border border-[var(--line-strong)] p-2" style={CHECKERBOARD_STYLE}>
            {output ? (
              <img src={output.previewUrl} alt="Compressed preview" className="max-h-64 max-w-full object-contain" />
            ) : (
              <span className="text-xs text-[#4a4740]">Compressed result appears here</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
