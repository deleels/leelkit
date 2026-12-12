import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, RefreshCw } from 'lucide-react';
import {
  buildBase64Outputs,
  buildMultiSizeIcoFromCanvas,
  encodeCanvasToFormat,
  formatBytes,
  ICO_DEFAULT_SIZES,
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

  useEffect(() => {
    setTargetFormat(defaultTargetFormat(preset));
  }, [preset]);

  const runConvert = useCallback(async () => {
    if (!image) {
      setResult(null);
      return;
    }
    setBusy(true);
    try {
      const encoded = await encodeCanvasToFormat(image.canvas, {
        format: targetFormat,
        quality,
        backgroundColor: bgColor
      });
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
      setBusy(false);
    }
  }, [image, targetFormat, quality, bgColor, setStatusText]);

  useEffect(() => {
    void runConvert();
  }, [runConvert]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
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
        <label className="inline-flex items-center gap-2 text-xs font-bold">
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
          <label className="inline-flex items-center gap-2 text-xs font-bold">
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
          <label className="inline-flex items-center gap-2 text-xs font-bold">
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
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Converting...' : 'Convert'}</span>
        </button>

        {result && (
          <button
            type="button"
            onClick={() => triggerDownloadBytes(result.bytes, result.filename, result.mime)}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download {result.actualFormat.toUpperCase()}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div data-testid="convert-result" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <div className="flex items-center justify-between font-mono-jk text-xs font-bold">
            <span>ORIGINAL</span>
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
              <span className="text-xs font-semibold text-[#4a4740]">
                Choose an image or click Load Sample Image
              </span>
            )}
          </div>
        </div>

        <div className="jk-surface p-4 space-y-2">
          <div className="flex items-center justify-between font-mono-jk text-xs font-bold">
            <span>CONVERTED OUTPUT</span>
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
              <span className="text-xs font-semibold text-[#4a4740]">Output preview appears here</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ImageToBase64Tool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const { image, error, loadFile, loadSample, clear } = useSingleImageState(
    initialFile,
    onClearInitialFile
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const outputs = useMemo(() => {
    if (!image) return null;
    const mime = image.file.type || image.header.mime || 'image/png';
    return buildBase64Outputs(image.bytes, mime, image.file.name);
  }, [image]);

  useEffect(() => {
    if (outputs && image) {
      setStatusText(
        `Encoded ${image.file.name} (${formatBytes(outputs.byteLength)} → ${outputs.base64Length.toLocaleString()} Base64 chars)`
      );
    }
  }, [outputs, image, setStatusText]);

  const copyValue = async (key: string, val: string) => {
    await navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <ImageDropBar
        onFiles={(files) => {
          if (files[0]) void loadFile(files[0]);
        }}
        onLoadSample={() => void loadSample('png')}
        fileSummary={image ? `${image.file.name} · ${formatBytes(image.bytes.length)}` : null}
        onClear={clear}
      />

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      {outputs && image ? (
        <div data-testid="base64-outputs" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="jk-surface p-4 space-y-3">
            <div className="font-mono-jk text-xs font-bold uppercase">Preview &amp; Stats</div>
            <div
              className="h-44 flex items-center justify-center rounded border border-[var(--line-strong)] p-2"
              style={CHECKERBOARD_STYLE}
            >
              <img src={outputs.dataUrl} alt={image.file.name} className="max-h-36 max-w-full object-contain" />
            </div>
            <div className="font-mono-jk text-xs space-y-1 bg-[var(--bg-subtle)] p-2.5 rounded">
              <div>Binary: {formatBytes(outputs.byteLength)}</div>
              <div>Base64 chars: {outputs.base64Length.toLocaleString()}</div>
              <div>Dimensions: {image.width}×{image.height}</div>
            </div>
          </div>

          <div className="lg:col-span-2 jk-surface p-4 space-y-3">
            {(
              [
                { key: 'raw', label: 'Raw Base64', value: outputs.rawBase64 },
                { key: 'dataUrl', label: 'Data URL (data:...)', value: outputs.dataUrl },
                { key: 'cssUrl', label: 'CSS url(...)', value: outputs.cssUrl },
                { key: 'htmlImg', label: 'HTML <img src="...">', value: outputs.htmlImg }
              ] as const
            ).map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono-jk text-xs font-extrabold uppercase">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => void copyValue(item.key, item.value)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {copiedKey === item.key ? (
                      <>
                        <Check className="w-3 h-3" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  readOnly
                  aria-label={item.label}
                  rows={item.key === 'cssUrl' || item.key === 'htmlImg' ? 2 : 3}
                  value={item.value}
                  className="jk-input font-mono-jk text-[11px]"
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div data-testid="base64-outputs" className="jk-surface p-8 text-center text-xs text-[var(--ink-muted)]">
          Upload an image or click Load Sample Image to generate Raw Base64, Data URL, CSS, and HTML snippets.
        </div>
      )}
    </div>
  );
}

export function ImageToIcoTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const { image, error, loadFile, loadSample, clear } = useSingleImageState(
    initialFile,
    onClearInitialFile
  );
  const [selectedSizes, setSelectedSizes] = useState<number[]>([...ICO_DEFAULT_SIZES]);
  const [icoResult, setIcoResult] = useState<{
    bytes: Uint8Array;
    previews: Array<{ size: number; dataUrl: string; byteLength: number }>;
  } | null>(null);

  useEffect(() => {
    if (!image || selectedSizes.length === 0) {
      setIcoResult(null);
      return;
    }
    let active = true;
    buildMultiSizeIcoFromCanvas(image.canvas, selectedSizes).then((res) => {
      if (!active) return;
      setIcoResult(res);
      setStatusText(
        `Built multi-size ICO (${res.previews.map((p) => `${p.size}px`).join(', ')}) · ${formatBytes(res.bytes.length)}`
      );
    });
    return () => {
      active = false;
    };
  }, [image, selectedSizes, setStatusText]);

  const toggleSize = (sz: number) => {
    setSelectedSizes((prev) => {
      if (prev.includes(sz)) {
        return prev.length > 1 ? prev.filter((s) => s !== sz) : prev;
      }
      return [...prev, sz].sort((a, b) => a - b);
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <ImageDropBar
        onFiles={(files) => {
          if (files[0]) void loadFile(files[0]);
        }}
        onLoadSample={() => void loadSample('alpha')}
        fileSummary={image ? `${image.file.name} · ${image.width}×${image.height}` : null}
        onClear={() => {
          clear();
          setIcoResult(null);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        <span className="text-xs font-extrabold uppercase font-mono-jk">Icon Sizes:</span>
        {ICO_DEFAULT_SIZES.map((sz) => (
          <label
            key={sz}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] rounded border border-[var(--line)] cursor-pointer"
          >
            <input
              type="checkbox"
              checked={selectedSizes.includes(sz)}
              onChange={() => toggleSize(sz)}
            />
            <span>{sz}×{sz}</span>
          </label>
        ))}

        {icoResult && image && (
          <button
            type="button"
            onClick={() =>
              triggerDownloadBytes(
                icoResult.bytes,
                replaceFileExtension(image.file.name, 'ico'),
                'image/x-icon'
              )
            }
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download .ICO ({formatBytes(icoResult.bytes.length)})</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div data-testid="ico-previews" className="jk-surface p-4">
        {icoResult ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {icoResult.previews.map((p) => (
              <div
                key={p.size}
                className="p-3 bg-[var(--bg-subtle)] rounded border border-[var(--line-strong)] flex flex-col items-center gap-2"
              >
                <div
                  className="w-24 h-24 flex items-center justify-center rounded border border-[var(--line)]"
                  style={CHECKERBOARD_STYLE}
                >
                  <img
                    src={p.dataUrl}
                    alt={`${p.size}x${p.size} icon preview`}
                    style={{ width: Math.min(64, p.size), height: Math.min(64, p.size) }}
                  />
                </div>
                <div className="font-mono-jk text-xs font-bold">
                  {p.size}×{p.size} px
                </div>
                <div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
                  {formatBytes(p.byteLength)} PNG
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
            Load an image to generate a multi-size Windows / favicon .ico bundle (16, 32, 48, 256 px).
          </div>
        )}
      </div>
    </div>
  );
}
