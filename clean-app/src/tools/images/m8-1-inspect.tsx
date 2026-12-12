import { useEffect, useMemo, useState, type PointerEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Grid,
  Maximize2,
  RotateCcw,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import {
  computeAspectRatioLabel,
  computeMegapixels,
  computeSplitGrid,
  createImagesZip,
  formatBytes
} from '../../engines/image-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  CHECKERBOARD_STYLE,
  ImageDropBar,
  triggerDownloadBytes,
  useSingleImageState
} from './m8-1-shared';

export function ImageViewerTool({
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
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragOrigin, setDragOrigin] = useState({ x: 0, y: 0 });
  const [backdrop, setBackdrop] = useState<'checker' | 'light' | 'dark'>('checker');

  useEffect(() => {
    if (image) {
      setStatusText(
        `Viewing ${image.file.name} (${image.width}×${image.height}) at ${Math.round(zoom * 100)}% zoom`
      );
    }
  }, [image, zoom, setStatusText]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!image) return;
    setDragging(true);
    setDragOrigin({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setPan({ x: e.clientX - dragOrigin.x, y: e.clientY - dragOrigin.y });
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const stageStyle =
    backdrop === 'checker'
      ? CHECKERBOARD_STYLE
      : backdrop === 'dark'
        ? { backgroundColor: '#18181b' }
        : { backgroundColor: '#ffffff' };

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
          resetView();
        }}
      />

      <div className="p-3.5 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
          aria-label="Zoom out"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>−</span>
        </button>

        <span data-testid="viewer-zoom-level" className="font-mono-jk text-xs font-extrabold px-2">
          {Math.round(zoom * 100)}%
        </span>

        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
          aria-label="Zoom in"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          <span>+</span>
        </button>

        <button
          type="button"
          onClick={resetView}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Pan/Zoom</span>
        </button>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold ms-2">
          <span>Backdrop:</span>
          <select
            aria-label="Viewer backdrop"
            value={backdrop}
            onChange={(e) => setBackdrop(e.target.value as typeof backdrop)}
            className="jk-select py-1 text-xs"
          >
            <option value="checker">Checkerboard (Transparency)</option>
            <option value="light">Light (#FFFFFF)</option>
            <option value="dark">Dark (#18181B)</option>
          </select>
        </label>

        {image && (
          <span className="ms-auto font-mono-jk text-xs text-[var(--ink-muted)]">
            {image.header.format} · {image.header.colorDepthLabel} · {formatBytes(image.bytes.length)}
          </span>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div
        data-testid="image-viewer-stage"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        className="jk-surface h-[420px] flex items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing relative"
        style={stageStyle}
      >
        {image ? (
          <img
            src={image.previewUrl}
            alt={image.file.name}
            draggable={false}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
              transition: dragging ? 'none' : 'transform 100ms ease-out',
              maxWidth: '90%',
              maxHeight: '90%'
            }}
          />
        ) : (
          <div className="text-center space-y-1 text-xs font-semibold text-[#4a4740]">
            <Maximize2 className="w-6 h-6 mx-auto opacity-60" aria-hidden="true" />
            <div>Open an image or click Load Sample Image to pan, zoom, and inspect transparency</div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ImageDimensionsTool({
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
  const [copied, setCopied] = useState(false);

  const info = useMemo(() => {
    if (!image) return null;
    const w = image.width;
    const h = image.height;
    return {
      filename: image.file.name,
      format: image.header.format,
      mime: image.header.mime,
      width: w,
      height: h,
      aspectRatio: computeAspectRatioLabel(w, h),
      megapixels: computeMegapixels(w, h),
      totalPixels: (w * h).toLocaleString(),
      colorDepth: image.header.colorDepthLabel,
      hasAlpha: image.header.hasAlpha ? 'Yes (Transparent channel)' : 'No (Opaque)',
      frameCount: image.header.frameCount,
      fileSize: formatBytes(image.bytes.length),
      notes: image.header.notes
    };
  }, [image]);

  useEffect(() => {
    if (info) {
      setStatusText(`${info.width}×${info.height} · ${info.aspectRatio} · ${info.megapixels}`);
    }
  }, [info, setStatusText]);

  const copyJson = async () => {
    if (!info) return;
    await navigator.clipboard?.writeText(JSON.stringify(info, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <ImageDropBar
        onFiles={(files) => {
          if (files[0]) void loadFile(files[0]);
        }}
        onLoadSample={() => void loadSample('png')}
        fileSummary={image ? `${image.file.name} · ${image.width}×${image.height}` : null}
        onClear={clear}
      />

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      {info && image ? (
        <div data-testid="dimensions-report" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="jk-surface p-4 flex flex-col gap-3">
            <div className="font-mono-jk text-xs font-bold uppercase">Preview</div>
            <div className="flex-1 min-h-[200px] flex items-center justify-center rounded border border-[var(--line-strong)] p-2" style={CHECKERBOARD_STYLE}>
              <img src={image.previewUrl} alt={info.filename} className="max-h-56 max-w-full object-contain" />
            </div>
            <button
              type="button"
              onClick={() => void copyJson()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{copied ? 'Copied JSON' : 'Copy JSON Report'}</span>
            </button>
          </div>

          <div className="lg:col-span-2 jk-surface p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Dimensions', value: `${info.width} × ${info.height} px` },
              { label: 'Aspect Ratio', value: info.aspectRatio },
              { label: 'Megapixels', value: `${info.megapixels} (${info.totalPixels} px)` },
              { label: 'Color Depth', value: info.colorDepth },
              { label: 'Format / MIME', value: `${info.format} (${info.mime})` },
              { label: 'File Size', value: info.fileSize },
              { label: 'Alpha Channel', value: info.hasAlpha },
              { label: 'Frames', value: String(info.frameCount) },
              { label: 'Parser Notes', value: info.notes }
            ].map((card) => (
              <div key={card.label} className="p-3 bg-[var(--bg-subtle)] rounded border border-[var(--line)] space-y-1">
                <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">
                  {card.label}
                </div>
                <div className="font-mono-jk text-xs font-extrabold break-words">{card.value}</div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div data-testid="dimensions-report" className="jk-surface p-8 text-center text-xs text-[var(--ink-muted)]">
          Choose an image or click Load Sample Image to inspect exact dimensions, aspect ratio, megapixels, and color depth.
        </div>
      )}
    </div>
  );
}

export function ImageSplitTool({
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
  const [rows, setRows] = useState(2);
  const [cols, setCols] = useState(2);
  const [tiles, setTiles] = useState<Array<{ filename: string; width: number; height: number; bytes: Uint8Array; previewUrl: string }>>([]);

  useEffect(() => {
    if (!image) {
      setTiles([]);
      return;
    }
    let active = true;
    const stem = image.file.name.replace(/\.[^.]+$/, '') || 'tile';
    const specs = computeSplitGrid(image.width, image.height, rows, cols, stem, 'png');

    (async () => {
      const built: Array<{ filename: string; width: number; height: number; bytes: Uint8Array; previewUrl: string }> = [];
      for (const spec of specs) {
        const c = document.createElement('canvas');
        c.width = spec.width;
        c.height = spec.height;
        const ctx = c.getContext('2d');
        ctx?.drawImage(image.canvas, spec.x, spec.y, spec.width, spec.height, 0, 0, spec.width, spec.height);
        const blob = await new Promise<Blob>((resolve) => c.toBlob((b) => resolve(b ?? new Blob()), 'image/png'));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        built.push({
          filename: spec.filename,
          width: spec.width,
          height: spec.height,
          bytes,
          previewUrl: c.toDataURL('image/png')
        });
      }
      if (!active) return;
      setTiles(built);
      setStatusText(`Split into ${built.length} tiles (${rows}×${cols})`);
    })();

    return () => {
      active = false;
    };
  }, [image, rows, cols, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <ImageDropBar
        onFiles={(files) => {
          if (files[0]) void loadFile(files[0]);
        }}
        onLoadSample={() => void loadSample('png')}
        fileSummary={image ? `${image.file.name} · ${image.width}×${image.height}` : null}
        onClear={() => {
          clear();
          setTiles([]);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
          <Grid className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Grid:</span>
        </span>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Rows:</span>
          <input
            type="number"
            aria-label="Grid rows"
            min={1}
            max={12}
            value={rows}
            onChange={(e) => setRows(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
            className="jk-input py-1 px-2 text-xs w-16 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Cols:</span>
          <input
            type="number"
            aria-label="Grid columns"
            min={1}
            max={12}
            value={cols}
            onChange={(e) => setCols(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
            className="jk-input py-1 px-2 text-xs w-16 font-mono-jk"
          />
        </label>

        {tiles.length > 0 && (
          <button
            type="button"
            onClick={() =>
              triggerDownloadBytes(
                createImagesZip(tiles.map((t) => ({ path: t.filename, data: t.bytes }))),
                'split-tiles.zip',
                'application/zip'
              )
            }
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download ZIP ({tiles.length} tiles)</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div data-testid="split-tiles-grid" className="jk-surface p-4">
        {tiles.length > 0 ? (
          <div
            className="grid gap-3"
            style={{ gridTemplateColumns: `repeat(${Math.min(cols, 4)}, minmax(0, 1fr))` }}
          >
            {tiles.map((t) => (
              <div
                key={t.filename}
                className="p-2.5 bg-[var(--bg-subtle)] rounded border border-[var(--line)] space-y-2"
              >
                <div className="h-28 flex items-center justify-center rounded border border-[var(--line)] p-1" style={CHECKERBOARD_STYLE}>
                  <img src={t.previewUrl} alt={t.filename} className="max-h-24 max-w-full object-contain" />
                </div>
                <div className="flex items-center justify-between gap-2 font-mono-jk text-[11px]">
                  <span className="truncate font-bold">{t.filename}</span>
                  <button
                    type="button"
                    onClick={() => triggerDownloadBytes(t.bytes, t.filename, 'image/png')}
                    className="px-2 py-0.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer font-bold shrink-0"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    PNG
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
            Load an image to slice it into {rows}×{cols} downloadable PNG tiles.
          </div>
        )}
      </div>
    </div>
  );
}
