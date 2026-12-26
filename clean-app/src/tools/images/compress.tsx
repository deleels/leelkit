import { useState } from 'react';
import { Download } from 'lucide-react';
import {
  computeResizeDimensions,
  renderTransformedCanvas,
  replaceFileExtension
} from '../../engines/image-convert';
import { compressCanvas, type CompressFormat } from '../../engines/image-compress-client';
import type { ImageLevel } from '../../engines/image-compress';
import { useToolShell } from '../../components/shell/ToolShell';
import { SizeChart } from '../../components/shell/SizeChart';
import {
  CHECKERBOARD_STYLE,
  formatSavingsLabel,
  ImageDropBar,
  useBlobUrl,
  useSingleImageState
} from './convert-edit-shared';
import { useAutoJob } from '../../state/job';
import { useOfferResult } from '../../state/tool-result';
import { saveFile } from '../../state/save-file';
import { formatBytes } from '../../utils/format-bytes';

export const IMAGE_LEVEL_LABELS: ReadonlyArray<readonly [ImageLevel, string]> = [
  ['recommended', 'Recommended'],
  ['strong', 'Strong'],
  ['lossless', 'Lossless']
];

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

  const [format, setFormat] = useState<CompressFormat>(optimizerMode ? 'webp' : 'auto');
  const [level, setLevel] = useState<ImageLevel>('recommended');
  const [maxWidth, setMaxWidth] = useState(optimizerMode ? 1280 : 0);

  const { busy, result, last: output, error: failure } = useAutoJob<{
    bytes: Uint8Array;
    mime: string;
    actualFormat: string;
    keptOriginal: boolean;
    width: number;
    height: number;
  }>(Boolean(image), image, [format, level, maxWidth], async () => {
    const { bytes, canvas, file, header, width } = image!;
    const resize = maxWidth > 0 && width > maxWidth ? computeResizeDimensions(width, image!.height, { mode: 'width', width: maxWidth }) : null;
    const target = resize ? renderTransformedCanvas(canvas, { resize }) : canvas;
    const made = await compressCanvas(target, level, format);
    const originalFormat = header.format === 'JPEG' ? 'jpg' : header.format.toLowerCase();
    const keptOriginal = !resize && made.bytes.length >= bytes.length && (format === 'auto' || format === originalFormat);
    const kept = keptOriginal ? { bytes, mime: file.type, actualFormat: originalFormat } : made;
    return { bytes: kept.bytes, mime: kept.mime, actualFormat: kept.actualFormat, keptOriginal, width: target.width, height: target.height };
  }, ({ bytes, keptOriginal }) => setStatusText(
    keptOriginal
      ? `${image!.file.name} is already as small as this level can make it. The original is kept.`
      : `Compressed ${image!.file.name}: ${formatBytes(image!.bytes.length)} → ${formatSavingsLabel(image!.bytes.length, bytes.length)}`
  ));
  const outputUrl = useBlobUrl(output?.bytes, output?.mime);

  const outName = image && output
    ? replaceFileExtension(`${image.file.name.replace(/\.[^.]+$/, '')}-min`, output.actualFormat)
    : '';
  useOfferResult(result?.bytes, outName, result?.mime ?? '');

  return (
    <div className="space-y-4">
      <ImageDropBar
        onFiles={(files) => {
          if (files[0]) void loadFile(files[0]);
        }}
        onLoadSample={() => void loadSample('png')}
        fileSummary={image ? `${image.file.name} · ${formatBytes(image.bytes.length)}` : null}
        onClear={clear}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
        <div role="group" aria-label="Compression level" className="flex flex-wrap gap-2">
          {IMAGE_LEVEL_LABELS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={level === id}
              onClick={() => setLevel(id)}
              className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${level === id ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-white'}`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs font-medium">
          <span>Format:</span>
          <select
            aria-label="Compression format"
            value={format}
            onChange={(e) => setFormat(e.target.value as CompressFormat)}
            className="jk-select py-1 text-xs"
          >
            <option value="auto">Automatic (smallest)</option>
            <option value="jpg">JPG</option>
            <option value="png">PNG</option>
            <option value="webp">WebP</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-medium">
          <span>Max Width (0 = keep):</span>
          <input
            type="number"
            aria-label="Max width"
            min={0}
            step={100}
            value={maxWidth}
            onChange={(e) => setMaxWidth(Math.max(0, Number(e.target.value) || 0))}
            className="jk-input py-1 px-2 text-xs w-24"
          />
        </label>

        {output && image && (
          <button
            type="button"
            disabled={!result}
            onClick={() =>
              saveFile(output.bytes, outName, output.mime)
            }
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-45"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download ({formatSavingsLabel(image.bytes.length, output.bytes.length)})</span>
          </button>
        )}
      </div>

      {(error || failure) && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] font-medium text-xs rounded border border-[var(--line-strong)]">
          {error || failure}
        </div>
      )}

      {image && output && !output.keptOriginal && <SizeChart before={image.bytes.length} after={output.bytes.length} />}

      <div data-testid="compress-result" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <div className="flex justify-between text-xs font-medium">
            <span>Before</span>
            <span>{image ? `${image.width}×${image.height} · ${formatBytes(image.bytes.length)}` : '—'}</span>
          </div>
          <div className="min-h-[220px] flex items-center justify-center rounded border border-[var(--line-strong)] p-2" style={CHECKERBOARD_STYLE}>
            {image ? (
              <img src={image.previewUrl} alt="Original before compression" className="max-h-64 max-w-full object-contain" />
            ) : (
              <span className="text-xs text-[var(--ink-muted)]">Load an image to compress</span>
            )}
          </div>
        </div>

        <div className="jk-surface p-4 space-y-2">
          <div className="flex justify-between text-xs font-medium">
            <span>{busy ? 'Compressing...' : 'After compression'}</span>
            <span>
              {output?.keptOriginal && image
                ? `Original kept · ${formatBytes(image.bytes.length)}`
                : output && image
                ? `${output.width}×${output.height} · ${formatSavingsLabel(image.bytes.length, output.bytes.length)}`
                : '—'}
            </span>
          </div>
          <div className="min-h-[220px] flex items-center justify-center rounded border border-[var(--line-strong)] p-2" style={CHECKERBOARD_STYLE}>
            {output ? (
              <img src={outputUrl} alt="Compressed preview" className="max-h-64 max-w-full object-contain" />
            ) : (
              <span className="text-xs text-[var(--ink-muted)]">Compressed result appears here</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
