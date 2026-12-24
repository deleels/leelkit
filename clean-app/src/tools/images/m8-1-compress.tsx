import { useEffect, useLayoutEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  computeResizeDimensions,
  formatBytes,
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
  triggerDownloadBytes,
  useSingleImageState
} from './m8-1-shared';
import { useOfferResult } from '../../state/tool-result';
import { tx } from '../../i18n/ui';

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
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [maxWidth, setMaxWidth] = useState(optimizerMode ? 1280 : 0);
  const [output, setOutput] = useState<{
    bytes: Uint8Array;
    mime: string;
    actualFormat: string;
    keptOriginal: boolean;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);

  // The output belongs to one image. Without this, the last one could be saved under the next one's name.
  useLayoutEffect(() => {
    setOutput(null);
  }, [image]);

  useEffect(() => {
    if (!image) {
      setBusy(false);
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

    setBusy(true);
    setFailure(null);
    compressCanvas(targetCanvas, level, format).then((made) => {
      if (!active) return;
      // Keep the original when it has the wanted format and size, and compression cannot beat it.
      const originalFormat = image.header.format === 'JPEG' ? 'jpg' : image.header.format.toLowerCase();
      const keptOriginal =
        !resize && made.bytes.length >= image.bytes.length && (format === 'auto' || format === originalFormat);
      const res = keptOriginal ? { bytes: image.bytes, mime: image.file.type, actualFormat: originalFormat } : made;
      const blob = new Blob([new Uint8Array(res.bytes)], { type: res.mime });
      const previewUrl = URL.createObjectURL(blob);
      setOutput((prev) => {
        if (prev?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(prev.previewUrl);
        return {
          bytes: res.bytes,
          mime: res.mime,
          actualFormat: res.actualFormat,
          keptOriginal,
          previewUrl,
          width: targetCanvas.width,
          height: targetCanvas.height
        };
      });
      setStatusText(
        keptOriginal
          ? tx('{name} is already as small as this level can make it. The original is kept.', { name: image.file.name })
          : tx('Compressed {name}: {v2} → {v3}', { name: image.file.name, v2: formatBytes(image.bytes.length), v3: formatSavingsLabel(image.bytes.length, res.bytes.length) })
      );
    }).catch((err: unknown) => {
      if (!active) return;
      setOutput(null);
      setFailure(err instanceof Error ? err.message : tx('This image could not be compressed.'));
    }).finally(() => {
      if (active) setBusy(false);
    });

    return () => {
      active = false;
    };
  }, [image, format, level, maxWidth, setStatusText]);

  const outName = image && output
    ? replaceFileExtension(`${image.file.name.replace(/\.[^.]+$/, '')}-min`, output.actualFormat)
    : '';
  useOfferResult(output?.bytes, outName, output?.mime ?? '');

  return (
    <div className="space-y-4">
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
        <div role="group" aria-label={tx('Compression level')} className="flex flex-wrap gap-2">
          {IMAGE_LEVEL_LABELS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={level === id}
              onClick={() => setLevel(id)}
              className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${level === id ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-white'}`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {tx(label)}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs font-medium">
          <span>{tx('Format:')}</span>
          <select
            aria-label={tx('Compression format')}
            value={format}
            onChange={(e) => setFormat(e.target.value as CompressFormat)}
            className="jk-select py-1 text-xs"
          >
            <option value="auto">{tx('Automatic (smallest)')}</option>
            <option value="jpg">{tx('JPG')}</option>
            <option value="png">{tx('PNG')}</option>
            <option value="webp">{tx('WebP')}</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-medium">
          <span>{tx('Max Width (0 = keep):')}</span>
          <input
            type="number"
            aria-label={tx('Max width')}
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
            disabled={busy}
            onClick={() =>
              triggerDownloadBytes(output.bytes, outName, output.mime)
            }
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-45"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Download (')}{formatSavingsLabel(image.bytes.length, output.bytes.length)})</span>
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
            <span>{tx('Before')}</span>
            <span>{image ? `${image.width}×${image.height} · ${formatBytes(image.bytes.length)}` : '—'}</span>
          </div>
          <div className="min-h-[220px] flex items-center justify-center rounded border border-[var(--line-strong)] p-2" style={CHECKERBOARD_STYLE}>
            {image ? (
              <img src={image.previewUrl} alt={tx('Original before compression')} className="max-h-64 max-w-full object-contain" />
            ) : (
              <span className="text-xs text-[var(--ink-muted)]">{tx('Load an image to compress')}</span>
            )}
          </div>
        </div>

        <div className="jk-surface p-4 space-y-2">
          <div className="flex justify-between text-xs font-medium">
            <span>{busy ? tx('Compressing...') : tx('After compression')}</span>
            <span>
              {output?.keptOriginal && image
                ? tx('Original kept · {v1}', { v1: formatBytes(image.bytes.length) })
                : output && image
                ? `${output.width}×${output.height} · ${formatSavingsLabel(image.bytes.length, output.bytes.length)}`
                : '—'}
            </span>
          </div>
          <div className="min-h-[220px] flex items-center justify-center rounded border border-[var(--line-strong)] p-2" style={CHECKERBOARD_STYLE}>
            {output ? (
              <img src={output.previewUrl} alt={tx('Compressed preview')} className="max-h-64 max-w-full object-contain" />
            ) : (
              <span className="text-xs text-[var(--ink-muted)]">{tx('Compressed result appears here')}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
