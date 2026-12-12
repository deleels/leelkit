import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download, Layers, Play, RefreshCw } from 'lucide-react';
import {
  computeResizeDimensions,
  computeSpriteSheetLayout,
  createImagesZip,
  encodeCanvasToFormat,
  renderTransformedCanvas,
  replaceFileExtension
} from '../../engines/image-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  CHECKERBOARD_STYLE,
  formatSavingsLabel,
  ImageDropBar,
  triggerDownloadBytes,
  useMultiImageState
} from './m8-1-shared';

export function SpriteSheetTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const { items, error, addFiles, loadSampleSet, clear } = useMultiImageState(
    initialFile,
    onClearInitialFile
  );
  const [layoutMode, setLayoutMode] = useState<'grid' | 'horizontal' | 'vertical'>('grid');
  const [columns, setColumns] = useState(3);
  const [padding, setPadding] = useState(4);
  const [copiedCss, setCopiedCss] = useState(false);
  const [sheet, setSheet] = useState<{
    bytes: Uint8Array;
    previewUrl: string;
    width: number;
    height: number;
    cssText: string;
    jsonText: string;
  } | null>(null);

  useEffect(() => {
    if (items.length === 0) {
      setSheet(null);
      return;
    }
    let active = true;
    const layout = computeSpriteSheetLayout(
      items.map((it) => ({ name: it.file.name, width: it.width, height: it.height })),
      { mode: layoutMode, columns, padding }
    );
    const canvas = document.createElement('canvas');
    canvas.width = layout.width;
    canvas.height = layout.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      for (const p of layout.placements) {
        const src = items[p.index];
        if (src) ctx.drawImage(src.canvas, p.x, p.y);
      }
    }
    canvas.toBlob(async (blob) => {
      if (!active || !blob) return;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      setSheet({
        bytes,
        previewUrl: canvas.toDataURL('image/png'),
        width: layout.width,
        height: layout.height,
        cssText: layout.cssText,
        jsonText: layout.jsonText
      });
      setStatusText(`Sprite sheet: ${layout.width}×${layout.height} (${items.length} sprites)`);
    }, 'image/png');

    return () => {
      active = false;
    };
  }, [items, layoutMode, columns, padding, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <ImageDropBar
        multiple
        onFiles={(files) => void addFiles(files)}
        onLoadSample={() => void loadSampleSet(4)}
        sampleLabel="Load Sample Image"
        uploadLabel={`Add Sprites (${items.length})`}
        fileSummary={sheet ? `${sheet.width}×${sheet.height} · ${items.length} sprites` : null}
        onClear={() => {
          clear();
          setSheet(null);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Layout:</span>
          <select
            aria-label="Sprite layout mode"
            value={layoutMode}
            onChange={(e) => setLayoutMode(e.target.value as typeof layoutMode)}
            className="jk-select py-1 text-xs"
          >
            <option value="grid">Grid</option>
            <option value="horizontal">Horizontal Strip</option>
            <option value="vertical">Vertical Strip</option>
          </select>
        </label>

        {layoutMode === 'grid' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Columns:</span>
            <input
              type="number"
              aria-label="Grid columns"
              min={1}
              max={16}
              value={columns}
              onChange={(e) => setColumns(Math.max(1, Number(e.target.value) || 2))}
              className="jk-input py-1 px-2 text-xs w-16 font-mono-jk"
            />
          </label>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Padding (px):</span>
          <input
            type="number"
            aria-label="Sprite padding"
            min={0}
            max={64}
            value={padding}
            onChange={(e) => setPadding(Math.max(0, Number(e.target.value) || 0))}
            className="jk-input py-1 px-2 text-xs w-16 font-mono-jk"
          />
        </label>

        {sheet && (
          <button
            type="button"
            onClick={() => triggerDownloadBytes(sheet.bytes, 'sprite-sheet.png', 'image/png')}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download Sprite PNG</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div data-testid="sprite-sheet-result" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <div className="font-mono-jk text-xs font-bold uppercase">Packed Sprite Sheet</div>
          <div className="min-h-[220px] flex items-center justify-center rounded border border-[var(--line-strong)] p-2" style={CHECKERBOARD_STYLE}>
            {sheet ? (
              <img src={sheet.previewUrl} alt="Generated sprite sheet" className="max-h-72 max-w-full object-contain" />
            ) : (
              <span className="text-xs text-[#4a4740]">Add sprites or click Load Sample Image</span>
            )}
          </div>
        </div>

        <div className="jk-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono-jk text-xs font-bold uppercase">Generated CSS &amp; Frame Map</span>
            {sheet && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(sheet.cssText);
                  setCopiedCss(true);
                  setTimeout(() => setCopiedCss(false), 1500);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {copiedCss ? <Check className="w-3 h-3" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
                <span>{copiedCss ? 'Copied CSS' : 'Copy CSS'}</span>
              </button>
            )}
          </div>
          <textarea readOnly rows={6} aria-label="Generated sprite CSS" value={sheet?.cssText ?? ''} className="jk-input font-mono-jk text-[11px]" />
          <textarea readOnly rows={5} aria-label="Generated sprite JSON" value={sheet?.jsonText ?? ''} className="jk-input font-mono-jk text-[11px]" />
        </div>
      </div>
    </div>
  );
}

export type BatchPipelineMode = 'convert' | 'compress' | 'resize' | 'crop' | 'rotate';

interface BatchResultRow {
  id: string;
  inputName: string;
  outputName: string;
  srcDims: string;
  outDims: string;
  origSize: number;
  bytes: Uint8Array;
  mime: string;
}

export function BatchImagePipelineTool({
  mode,
  initialFile,
  onClearInitialFile
}: {
  mode: BatchPipelineMode;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const { items, error, addFiles, loadSampleSet, clear } = useMultiImageState(
    initialFile,
    onClearInitialFile
  );

  const [format, setFormat] = useState<'png' | 'jpg' | 'webp'>('webp');
  const [quality, setQuality] = useState(mode === 'compress' ? 0.7 : 0.88);
  const [pngColors, setPngColors] = useState(128);
  const [resizeMode, setResizeMode] = useState<'width' | 'height' | 'percent' | 'exact'>('width');
  const [targetW, setTargetW] = useState(800);
  const [targetH, setTargetH] = useState(600);
  const [scalePct, setScalePct] = useState(50);
  const [cropRatio, setCropRatio] = useState<'1:1' | '4:3' | '16:9' | 'trim10'>('1:1');
  const [rotateDeg, setRotateDeg] = useState(90);
  const [flipH, setFlipH] = useState(false);
  const [results, setResults] = useState<BatchResultRow[]>([]);
  const [busy, setBusy] = useState(false);

  const runBatch = useCallback(async () => {
    if (items.length === 0) {
      setResults([]);
      return;
    }
    setBusy(true);
    const out: BatchResultRow[] = [];
    try {
      for (const item of items) {
        let cropSpec: { x: number; y: number; width: number; height: number } | null = null;
        if (mode === 'crop') {
          if (cropRatio === 'trim10') {
            const mx = Math.round(item.width * 0.1);
            const my = Math.round(item.height * 0.1);
            cropSpec = { x: mx, y: my, width: Math.max(1, item.width - mx * 2), height: Math.max(1, item.height - my * 2) };
          } else {
            const r = cropRatio === '1:1' ? 1 : cropRatio === '4:3' ? 4 / 3 : 16 / 9;
            let cw = item.width;
            let ch = Math.round(cw / r);
            if (ch > item.height) {
              ch = item.height;
              cw = Math.round(ch * r);
            }
            cropSpec = {
              x: Math.round((item.width - cw) / 2),
              y: Math.round((item.height - ch) / 2),
              width: Math.max(1, cw),
              height: Math.max(1, ch)
            };
          }
        }

        const resizeSpec =
          mode === 'resize'
            ? computeResizeDimensions(item.width, item.height, {
                mode: resizeMode,
                width: targetW,
                height: targetH,
                percent: scalePct,
                keepAspect: resizeMode !== 'exact'
              })
            : null;

        const transformed = renderTransformedCanvas(item.canvas, {
          crop: cropSpec,
          resize: resizeSpec,
          rotateDeg: mode === 'rotate' ? rotateDeg : 0,
          flipH: mode === 'rotate' ? flipH : false
        });

        const encoded = await encodeCanvasToFormat(transformed, {
          format,
          quality,
          pngQuantizeColors: mode === 'compress' && format === 'png' ? pngColors : 0
        });

        out.push({
          id: item.id,
          inputName: item.file.name,
          outputName: replaceFileExtension(item.file.name, encoded.actualFormat),
          srcDims: `${item.width}×${item.height}`,
          outDims: `${transformed.width}×${transformed.height}`,
          origSize: item.bytes.length,
          bytes: encoded.bytes,
          mime: encoded.mime
        });
      }
      setResults(out);
      setStatusText(`Batch ${mode}: processed ${out.length} image(s)`);
    } finally {
      setBusy(false);
    }
  }, [items, mode, format, quality, pngColors, resizeMode, targetW, targetH, scalePct, cropRatio, rotateDeg, flipH, setStatusText]);

  useEffect(() => {
    void runBatch();
  }, [runBatch]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <ImageDropBar
        multiple
        onFiles={(files) => void addFiles(files)}
        onLoadSample={() => void loadSampleSet(2)}
        sampleLabel="Load Sample Image"
        uploadLabel={`Add Images (${items.length})`}
        fileSummary={items.length > 0 ? `${items.length} queued` : null}
        onClear={() => {
          clear();
          setResults([]);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        {mode === 'resize' && (
          <>
            <select aria-label="Batch resize mode" value={resizeMode} onChange={(e) => setResizeMode(e.target.value as typeof resizeMode)} className="jk-select py-1 text-xs">
              <option value="width">Max Width</option>
              <option value="height">Max Height</option>
              <option value="percent">Scale %</option>
              <option value="exact">Exact px</option>
            </select>
            {(resizeMode === 'width' || resizeMode === 'exact') && (
              <input type="number" aria-label="Target width" min={1} value={targetW} onChange={(e) => setTargetW(Math.max(1, Number(e.target.value) || 100))} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
            )}
            {(resizeMode === 'height' || resizeMode === 'exact') && (
              <input type="number" aria-label="Target height" min={1} value={targetH} onChange={(e) => setTargetH(Math.max(1, Number(e.target.value) || 100))} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
            )}
            {resizeMode === 'percent' && (
              <input type="number" aria-label="Scale percent" min={1} max={400} value={scalePct} onChange={(e) => setScalePct(Math.max(1, Number(e.target.value) || 50))} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
            )}
          </>
        )}

        {mode === 'crop' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Crop Preset:</span>
            <select aria-label="Batch crop preset" value={cropRatio} onChange={(e) => setCropRatio(e.target.value as typeof cropRatio)} className="jk-select py-1 text-xs">
              <option value="1:1">Center 1:1 Square</option>
              <option value="4:3">Center 4:3</option>
              <option value="16:9">Center 16:9</option>
              <option value="trim10">Trim 10% Margins</option>
            </select>
          </label>
        )}

        {mode === 'rotate' && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Angle:</span>
              <select aria-label="Batch rotation angle" value={rotateDeg} onChange={(e) => setRotateDeg(Number(e.target.value))} className="jk-select py-1 text-xs">
                <option value={90}>90° CW</option>
                <option value={180}>180°</option>
                <option value={270}>270° (90° CCW)</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} />
              <span>Flip H</span>
            </label>
          </>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Output:</span>
          <select aria-label="Batch output format" value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="jk-select py-1 text-xs">
            <option value="webp">WebP</option>
            <option value="png">PNG</option>
            <option value="jpg">JPG</option>
          </select>
        </label>

        {mode === 'compress' && format === 'png' ? (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Colors:</span>
            <select aria-label="PNG palette colors" value={pngColors} onChange={(e) => setPngColors(Number(e.target.value))} className="jk-select py-1 text-xs">
              <option value={256}>256</option>
              <option value={128}>128</option>
              <option value={64}>64</option>
            </select>
          </label>
        ) : (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Quality: {Math.round(quality * 100)}%</span>
            <input type="range" aria-label="Batch quality" min={0.1} max={1} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
          </label>
        )}

        <button
          type="button"
          disabled={items.length === 0 || busy}
          onClick={() => void runBatch()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{busy ? 'Processing...' : 'Process Batch'}</span>
        </button>

        {results.length > 0 && (
          <button
            type="button"
            onClick={() =>
              triggerDownloadBytes(
                createImagesZip(results.map((r) => ({ path: r.outputName, data: r.bytes }))),
                `batch-${mode}.zip`,
                'application/zip'
              )
            }
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download ZIP ({results.length})</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div data-testid="batch-results" className="jk-surface p-4">
        {results.length > 0 ? (
          <div className="space-y-2">
            {results.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[var(--bg-subtle)] rounded border border-[var(--line)] font-mono-jk text-xs">
                <span className="font-bold">{r.inputName} → {r.outputName}</span>
                <span>{r.srcDims} → {r.outDims} · {formatSavingsLabel(r.origSize, r.bytes.length)}</span>
                <button
                  type="button"
                  onClick={() => triggerDownloadBytes(r.bytes, r.outputName, r.mime)}
                  className="px-2.5 py-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer font-bold"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  Download
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
            Add images or click Load Sample Image to run the local batch pipeline and export a ZIP archive.
          </div>
        )}
      </div>
    </div>
  );
}
