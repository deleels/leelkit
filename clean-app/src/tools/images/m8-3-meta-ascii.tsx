import { useEffect, useMemo, useState } from 'react';
import {
  canvasToBlob,
  downloadBlob,
  downloadTextFile,
  loadImageElement,
  parseImageMetadata,
  renderPlaceholderSvg,
  rgbaToAscii,
  stripBinaryMetadata,
  type ParsedImageMetadata,
  type StripMetadataResult
} from '../../engines/image-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyImageDropPrompt,
  ImageUploadBar,
  useImageInput
} from './m8-3-shared';

export function ImageMetadataTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'photo');
  const [meta, setMeta] = useState<ParsedImageMetadata | null>(null);

  useEffect(() => {
    if (!imgState.bytes) return;
    void parseImageMetadata(imgState.bytes, imgState.fileName, imgState.mimeType).then((res) => {
      setMeta(res);
      setStatusText(`${res.format} · ${res.width ?? '?'}×${res.height ?? '?'} · ${res.byteSize} bytes`);
    });
  }, [imgState.bytes, imgState.fileName, imgState.mimeType, setStatusText]);

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('photo')}
        hasImage={Boolean(meta)}
        dimensionsLabel={meta?.width && meta?.height ? `${meta.width}×${meta.height}` : undefined}
        extraActions={
          meta && (
            <button
              type="button"
              onClick={() => downloadTextFile(JSON.stringify(meta, null, 2), `${meta.fileName}-metadata.json`, 'application/json')}
              className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Export JSON
            </button>
          )
        }
      />

      {!meta ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
          title="Drop a JPEG, PNG, WebP, or TIFF photo to inspect EXIF, GPS, and dimensions"
        />
      ) : (
        <div data-testid="metadata-report" className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4">
          <div className="p-4 bg-[var(--surface)] jk-surface space-y-3">
            <img src={imgState.dataUrl} alt="Inspected preview" className="w-full max-h-56 object-contain border border-[var(--line-strong)]" />
            <div className="font-mono-jk text-xs space-y-1">
              <div><strong>Format:</strong> {meta.format}</div>
              <div><strong>Dimensions:</strong> {meta.width ?? '—'} × {meta.height ?? '—'}</div>
              <div><strong>Aspect:</strong> {meta.aspectRatio ?? '—'}</div>
              <div><strong>Size:</strong> {(meta.byteSize / 1024).toFixed(1)} KB</div>
            </div>
          </div>

          <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            {meta.sections.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)] font-mono-jk">
                No embedded EXIF/XMP/IPTC tags found in this image.
              </p>
            ) : (
              meta.sections.map((sec) => (
                <div key={sec.group} className="space-y-2">
                  <h3 className="font-mono-jk text-xs font-extrabold uppercase">{sec.group}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {sec.entries.map((entry) => (
                      <div
                        key={entry.key}
                        className="p-2 bg-[var(--bg-subtle)] font-mono-jk flex justify-between gap-2"
                        style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                      >
                        <span className="font-bold truncate">{entry.key}</span>
                        <span className="text-[var(--ink-muted)] truncate">{entry.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function RemoveMetadataTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'photo');
  const [stripResult, setStripResult] = useState<StripMetadataResult | null>(null);

  useEffect(() => {
    if (!imgState.bytes) return;
    const res = stripBinaryMetadata(imgState.bytes);
    setStripResult(res);
    setStatusText(
      `Cleaned ${res.format.toUpperCase()} · removed ${res.removedChunks.length} metadata chunk(s)`
    );
  }, [imgState.bytes, setStatusText]);

  const handleDownloadClean = async () => {
    if (!imgState.img || !stripResult) return;
    if (stripResult.format === 'jpeg' || stripResult.format === 'png') {
      const mime = stripResult.format === 'jpeg' ? 'image/jpeg' : 'image/png';
      downloadBlob(
        new Blob([stripResult.cleaned as BlobPart], { type: mime }),
        `clean-${imgState.fileName}`
      );
      return;
    }
    const c = document.createElement('canvas');
    c.width = imgState.width;
    c.height = imgState.height;
    c.getContext('2d')?.drawImage(imgState.img, 0, 0);
    const blob = await canvasToBlob(c, 'image/png');
    downloadBlob(blob, `clean-${imgState.fileName.replace(/\.[^.]+$/, '')}.png`);
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('photo')}
        hasImage={Boolean(stripResult)}
        dimensionsLabel={imgState.img ? `${imgState.width}×${imgState.height}` : undefined}
        onDownload={handleDownloadClean}
        downloadLabel="Download Clean Image"
      />

      {!stripResult ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
          title="Strip EXIF, GPS, camera serial numbers, and text chunks locally"
        />
      ) : (
        <div data-testid="remove-metadata-report" className="p-5 bg-[var(--surface)] jk-surface space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-jk text-xs">
            <div className="p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">FORMAT</div>
              <div className="text-sm font-extrabold uppercase">{stripResult.format}</div>
            </div>
            <div className="p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">ORIGINAL</div>
              <div className="text-sm font-extrabold">{stripResult.originalBytes} B</div>
            </div>
            <div className="p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">CLEANED</div>
              <div className="text-sm font-extrabold">{stripResult.cleanedBytes} B</div>
            </div>
            <div className="p-3 bg-[var(--accent-success)] text-[#111111]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div>STRIPPED CHUNKS</div>
              <div className="text-sm font-extrabold">{stripResult.removedChunks.length}</div>
            </div>
          </div>
          <p className="text-xs font-mono-jk text-[var(--ink-muted)]">
            {stripResult.removedChunks.length > 0
              ? `Removed chunks: ${stripResult.removedChunks.join(', ')}`
              : 'Image already clean — ready to download verified zero-metadata copy.'}
          </p>
        </div>
      )}
    </div>
  );
}

const ASCII_CHARSETS = {
  standard: ' .:-=+*#%@',
  detailed: ' .\'`^",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
  blocks: ' ░▒▓█',
  binary: ' 01'
} as const;

export function ImageToAsciiTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'portrait');
  const [cols, setCols] = useState(72);
  const [preset, setPreset] = useState<keyof typeof ASCII_CHARSETS>('standard');
  const [invert, setInvert] = useState(false);

  const ascii = useMemo(() => {
    if (!imgState.img) return null;
    const c = document.createElement('canvas');
    const w = Math.min(320, Math.max(32, imgState.width));
    const h = Math.max(16, Math.round((imgState.height / Math.max(1, imgState.width)) * w));
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(imgState.img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    return rgbaToAscii(data, w, h, { cols, charset: ASCII_CHARSETS[preset], invert });
  }, [imgState.img, imgState.width, imgState.height, cols, preset, invert]);

  useEffect(() => {
    if (ascii) {
      setStatusText(`ASCII Art: ${ascii.cols} cols × ${ascii.rows} rows`);
    }
  }, [ascii, setStatusText]);

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('portrait')}
        hasImage={Boolean(ascii)}
        extraActions={
          ascii && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(ascii.text)}
                className="px-3 py-1.5 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Copy ASCII
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(ascii.text, 'ascii-art.txt')}
                className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Download .TXT
              </button>
            </div>
          )
        }
      />

      {!ascii ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('portrait')}
          title="Convert any photo into monospace ASCII character art"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4">
          <pre
            data-testid="ascii-output"
            className="p-4 bg-[#111111] text-[#6ee7b7] font-mono-jk text-[9px] leading-[1.05] overflow-auto border border-[var(--line-strong)] max-h-[540px]"
          >
            {ascii.text}
          </pre>

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-bold">Columns ({cols})</span>
              <input
                type="range"
                min={24}
                max={160}
                value={cols}
                onChange={(e) => setCols(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Character Ramp</span>
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value as keyof typeof ASCII_CHARSETS)}
                className="jk-select w-full text-xs"
              >
                <option value="standard">Standard (10 chars)</option>
                <option value="detailed">Detailed (70 chars)</option>
                <option value="blocks">Unicode Blocks</option>
                <option value="binary">Binary (0/1)</option>
              </select>
            </label>
            <label className="flex items-center gap-2 font-bold cursor-pointer">
              <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} />
              <span>Invert Brightness</span>
            </label>
          </aside>
        </div>
      )}
    </div>
  );
}

export function PlaceholderImageTool() {
  const { setStatusText } = useToolShell();
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(450);
  const [bgColor, setBgColor] = useState('#ffd84d');
  const [textColor, setTextColor] = useState('#111111');
  const [label, setLabel] = useState('');
  const [pattern, setPattern] = useState<'solid' | 'grid' | 'diagonal' | 'checker'>('grid');

  const svg = useMemo(
    () => renderPlaceholderSvg({ width, height, bgColor, textColor, label, pattern }),
    [width, height, bgColor, textColor, label, pattern]
  );

  useEffect(() => {
    setStatusText(`Placeholder ${width}×${height} (${pattern}) ready`);
  }, [width, height, pattern, setStatusText]);

  const downloadPng = async () => {
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    const img = await loadImageElement(svgUrl);
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    c.getContext('2d')?.drawImage(img, 0, 0, width, height);
    const blob = await canvasToBlob(c, 'image/png');
    downloadBlob(blob, `placeholder-${width}x${height}.png`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
      <div className="p-4 bg-[var(--bg-subtle)] jk-surface flex flex-col items-center justify-center gap-4">
        <img
          data-testid="placeholder-preview"
          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
          alt="Placeholder graphic preview"
          className="max-w-full max-h-[460px] border border-[var(--line-strong)]"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadTextFile(svg, `placeholder-${width}x${height}.svg`, 'image/svg+xml')}
            className="px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Download SVG
          </button>
          <button
            type="button"
            onClick={() => void downloadPng()}
            className="px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Download PNG
          </button>
          <button
            type="button"
            onClick={() => void navigator.clipboard?.writeText(svg)}
            className="px-3.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Copy SVG
          </button>
        </div>
      </div>

      <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="font-bold">Width</span>
            <input
              aria-label="Placeholder width"
              type="number"
              min={16}
              max={4096}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value) || 16)}
              className="jk-input text-xs"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-bold">Height</span>
            <input
              aria-label="Placeholder height"
              type="number"
              min={16}
              max={4096}
              value={height}
              onChange={(e) => setHeight(Number(e.target.value) || 16)}
              className="jk-input text-xs"
            />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="font-bold">Custom Label (optional)</span>
          <input
            aria-label="Placeholder label"
            type="text"
            placeholder={`${width} × ${height}`}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="jk-input text-xs"
          />
        </label>
        <label className="block space-y-1">
          <span className="font-bold">Pattern</span>
          <select
            value={pattern}
            onChange={(e) => setPattern(e.target.value as typeof pattern)}
            className="jk-select w-full text-xs"
          >
            <option value="solid">Solid</option>
            <option value="grid">Grid</option>
            <option value="diagonal">Diagonal Stripes</option>
            <option value="checker">Checkerboard</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between font-bold">
            <span>Background</span>
            <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
          </label>
          <label className="flex items-center justify-between font-bold">
            <span>Text</span>
            <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} />
          </label>
        </div>
      </aside>
    </div>
  );
}
