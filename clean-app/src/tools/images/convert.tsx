import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { encodeCanvasToFormat, formatBytes, replaceFileExtension } from '../../engines/image-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  CHECKERBOARD_STYLE,
  formatSavingsLabel,
  ImageDropBar,
  useSingleImageState
} from './convert-edit-shared';
import { useOfferResult } from '../../state/tool-result';
import { saveFile } from '../../state/save-file';

export type ConvertPreset =
  | 'any'
  | 'avif-to-jpg'
  | 'avif-to-png'
  | 'bmp-to-png'
  | 'jpg-to-png'
  | 'jpg-to-webp'
  | 'png-to-jpg'
  | 'png-to-webp'
  | 'webp-to-jpg'
  | 'webp-to-png';

function defaultTargetFormat(preset: ConvertPreset): 'png' | 'jpg' | 'webp' | 'avif' {
  if (preset.endsWith('-to-jpg')) return 'jpg';
  if (preset.endsWith('-to-webp')) return 'webp';
  if (preset.endsWith('-to-png')) return 'png';
  return 'webp';
}

function defaultSampleVariant(preset: ConvertPreset): 'png' | 'jpg' | 'webp' | 'bmp' | 'alpha' {
  if (preset.startsWith('bmp-')) return 'bmp';
  if (preset.startsWith('jpg-')) return 'jpg';
  if (preset.startsWith('webp-')) return 'webp';
  if (preset.startsWith('png-')) return 'alpha';
  return 'png';
}

export function ImageConvertTool({
  preset = 'any',
  initialFile,
  onClearInitialFile
}: {
  preset?: ConvertPreset;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const { image, loading, error, loadFile, loadSample, clear } = useSingleImageState(
    initialFile,
    onClearInitialFile
  );
  const [targetFormat, setTargetFormat] = useState<'png' | 'jpg' | 'webp' | 'avif'>(() =>
    defaultTargetFormat(preset)
  );
  const [quality, setQuality] = useState(0.9);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [result, setResult] = useState<{
    bytes: Uint8Array;
    mime: string;
    actualFormat: string;
    previewUrl: string;
    filename: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  useOfferResult(busy ? null : result?.bytes, result?.filename ?? '', result?.mime ?? '');

  useEffect(() => {
    setTargetFormat(defaultTargetFormat(preset));
  }, [preset]);

  const latest = useRef(0);

  const runConvert = useCallback(async () => {
    const run = ++latest.current;
    if (!image) {
      setResult(null);
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      const encoded = await encodeCanvasToFormat(image.canvas, {
        format: targetFormat,
        quality,
        backgroundColor: bgColor
      });
      if (run !== latest.current) return;
      const blob = new Blob([new Uint8Array(encoded.bytes)], { type: encoded.mime });
      const previewUrl = URL.createObjectURL(blob);
      const filename = replaceFileExtension(image.file.name, encoded.actualFormat);
      setResult((prev) => {
        if (prev?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(prev.previewUrl);
        return {
          bytes: encoded.bytes,
          mime: encoded.mime,
          actualFormat: encoded.actualFormat,
          previewUrl,
          filename
        };
      });
      setStatusText(
        `Converted ${image.file.name} → ${filename} (${formatSavingsLabel(image.bytes.length, encoded.bytes.length)})`
      );
    } finally {
      if (run === latest.current) setBusy(false);
    }
  }, [image, targetFormat, quality, bgColor, setStatusText]);

  useEffect(() => {
    void runConvert();
  }, [runConvert]);

  return (
    <div className="space-y-4">
      <ImageDropBar
        onFiles={(files) => {
          if (files[0]) void loadFile(files[0]);
        }}
        onLoadSample={() => void loadSample(defaultSampleVariant(preset))}
        fileSummary={image ? `${image.file.name} · ${image.width}×${image.height} · ${formatBytes(image.bytes.length)}` : null}
        onClear={() => {
          clear();
          setResult(null);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-2 text-xs font-medium">
          <span>Output Format:</span>
          <select
            aria-label="Output format"
            value={targetFormat}
            onChange={(e) => setTargetFormat(e.target.value as typeof targetFormat)}
            className="jk-select text-xs"
          >
            <option value="png">PNG (Lossless)</option>
            <option value="jpg">JPG (JPEG)</option>
            <option value="webp">WebP</option>
            <option value="avif">AVIF</option>
          </select>
        </label>

        {targetFormat !== 'png' && (
          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <span>Quality: {Math.round(quality * 100)}%</span>
            <input
              type="range"
              aria-label="Output quality"
              min={0.1}
              max={1}
              step={0.05}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
            />
          </label>
        )}

        {targetFormat === 'jpg' && (
          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <span>Transparency Fill:</span>
            <input
              type="color"
              aria-label="Background fill color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="w-8 h-7 border border-[var(--line)] rounded cursor-pointer"
            />
          </label>
        )}

        <button
          type="button"
          disabled={!image || busy || loading}
          onClick={() => void runConvert()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Converting...' : 'Convert'}</span>
        </button>

        {result && (
          <button
            type="button"
            disabled={busy}
            onClick={() => saveFile(result.bytes, result.filename, result.mime)}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-45"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download {result.actualFormat.toUpperCase()}</span>
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] font-medium text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div data-testid="convert-result" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Original</span>
            <span>{image ? `${image.header.format} · ${formatBytes(image.bytes.length)}` : 'Waiting for image'}</span>
          </div>
          <div
            className="min-h-[220px] flex items-center justify-center rounded border border-[var(--line-strong)] overflow-hidden p-2"
            style={CHECKERBOARD_STYLE}
          >
            {image ? (
              <img
                src={image.previewUrl}
                alt="Original input preview"
                className="max-h-64 max-w-full object-contain"
              />
            ) : (
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                Choose an image or click Load Sample Image
              </span>
            )}
          </div>
        </div>

        <div className="jk-surface p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Converted output</span>
            <span>
              {result && image
                ? `${result.filename} · ${formatSavingsLabel(image.bytes.length, result.bytes.length)}`
                : '—'}
            </span>
          </div>
          <div
            className="min-h-[220px] flex items-center justify-center rounded border border-[var(--line-strong)] overflow-hidden p-2"
            style={CHECKERBOARD_STYLE}
          >
            {result ? (
              <img
                src={result.previewUrl}
                alt="Converted output preview"
                className="max-h-64 max-w-full object-contain"
              />
            ) : (
              <span className="text-xs font-semibold text-[var(--ink-muted)]">Output preview appears here</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
