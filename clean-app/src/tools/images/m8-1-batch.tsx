import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Play, RefreshCw } from 'lucide-react';
import {
  computeResizeDimensions,
  createImagesZip,
  encodeCanvasToFormat,
  renderTransformedCanvas,
  replaceFileExtension
} from '../../engines/image-convert';
import { compressCanvas, type CompressFormat } from '../../engines/image-compress-client';
import type { ImageLevel } from '../../engines/image-compress';
import { useToolShell } from '../../components/shell/ToolShell';
import { formatSavingsLabel, ImageDropBar, triggerDownloadBytes, useMultiImageState } from './m8-1-shared';
import { IMAGE_LEVEL_LABELS } from './m8-1-compress';
import { tx } from '../../i18n/ui';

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

  const [format, setFormat] = useState<CompressFormat>(mode === 'compress' ? 'auto' : 'webp');
  const [quality, setQuality] = useState(0.88);
  const [level, setLevel] = useState<ImageLevel>('recommended');
  const [resizeMode, setResizeMode] = useState<'width' | 'height' | 'percent' | 'exact'>('width');
  const [targetW, setTargetW] = useState(800);
  const [targetH, setTargetH] = useState(600);
  const [scalePct, setScalePct] = useState(50);
  const [cropRatio, setCropRatio] = useState<'1:1' | '4:3' | '16:9' | 'trim10'>('1:1');
  const [rotateDeg, setRotateDeg] = useState(90);
  const [flipH, setFlipH] = useState(false);
  const [results, setResults] = useState<BatchResultRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const latest = useRef(0);

  const runBatch = useCallback(async () => {
    const run = ++latest.current;
    if (items.length === 0) {
      setResults([]);
      setFailure(null);
      setBusy(false);
      return;
    }
    setBusy(true);
    setFailure(null);
    const out: BatchResultRow[] = [];
    const failed: string[] = [];
    const reasons = new Set<string>();
    for (const item of items) {
      try {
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

        let encoded =
          mode === 'compress' || format === 'auto'
            ? await compressCanvas(transformed, level, format)
            : await encodeCanvasToFormat(transformed, { format, quality });
        // Keep an original that compression cannot beat.
        if (mode === 'compress' && format === 'auto' && encoded.bytes.length >= item.bytes.length) {
          encoded = {
            bytes: item.bytes,
            mime: item.file.type,
            actualFormat: item.file.name.split('.').pop()?.toLowerCase() || encoded.actualFormat
          };
        }

        // A newer run, or an empty list, makes this one useless.
        if (run !== latest.current) return;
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
      } catch (err) {
        if (run !== latest.current) return;
        failed.push(item.file.name);
        if (err instanceof Error) reasons.add(err.message);
      }
    }
    setResults(out);
    if (failed.length > 0) setFailure([tx('Could not process: {names}.', { names: failed.join(', ') }), ...reasons].join(' '));
    setStatusText(tx('Batch {mode}: processed {length} image(s)', { mode, length: out.length }));
    setBusy(false);
  }, [items, mode, format, quality, level, resizeMode, targetW, targetH, scalePct, cropRatio, rotateDeg, flipH, setStatusText]);

  useEffect(() => {
    void runBatch();
  }, [runBatch]);

  return (
    <div className="space-y-4">
      <ImageDropBar
        multiple
        onFiles={(files) => void addFiles(files)}
        onLoadSample={() => void loadSampleSet(2)}
        sampleLabel={tx('Load Sample Image')}
        uploadLabel={tx('Add Images ({length})', { length: items.length })}
        fileSummary={items.length > 0 ? `${items.length} queued` : null}
        onClear={() => {
          clear();
          setResults([]);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        {mode === 'resize' && (
          <>
            <select aria-label={tx('Batch resize mode')} value={resizeMode} onChange={(e) => setResizeMode(e.target.value as typeof resizeMode)} className="jk-select py-1 text-xs">
              <option value="width">{tx('Max Width')}</option>
              <option value="height">{tx('Max Height')}</option>
              <option value="percent">{tx('Scale %')}</option>
              <option value="exact">{tx('Exact px')}</option>
            </select>
            {(resizeMode === 'width' || resizeMode === 'exact') && (
              <input type="number" aria-label={tx('Target width')} min={1} value={targetW} onChange={(e) => setTargetW(Math.max(1, Number(e.target.value) || 100))} className="jk-input py-1 px-2 text-xs w-20" />
            )}
            {(resizeMode === 'height' || resizeMode === 'exact') && (
              <input type="number" aria-label={tx('Target height')} min={1} value={targetH} onChange={(e) => setTargetH(Math.max(1, Number(e.target.value) || 100))} className="jk-input py-1 px-2 text-xs w-20" />
            )}
            {resizeMode === 'percent' && (
              <input type="number" aria-label={tx('Scale percent')} min={1} max={400} value={scalePct} onChange={(e) => setScalePct(Math.max(1, Number(e.target.value) || 50))} className="jk-input py-1 px-2 text-xs w-20" />
            )}
          </>
        )}

        {mode === 'crop' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-medium">
            <span>{tx('Crop Preset:')}</span>
            <select aria-label={tx('Batch crop preset')} value={cropRatio} onChange={(e) => setCropRatio(e.target.value as typeof cropRatio)} className="jk-select py-1 text-xs">
              <option value="1:1">{tx('Center 1:1 Square')}</option>
              <option value="4:3">{tx('Center 4:3')}</option>
              <option value="16:9">{tx('Center 16:9')}</option>
              <option value="trim10">{tx('Trim 10% Margins')}</option>
            </select>
          </label>
        )}

        {mode === 'rotate' && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium">
              <span>{tx('Angle:')}</span>
              <select aria-label={tx('Batch rotation angle')} value={rotateDeg} onChange={(e) => setRotateDeg(Number(e.target.value))} className="jk-select py-1 text-xs">
                <option value={90}>{tx('90° CW')}</option>
                <option value={180}>180°</option>
                <option value={270}>{tx('270° (90° CCW)')}</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} />
              <span>{tx('Flip H')}</span>
            </label>
          </>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs font-medium">
          <span>{tx('Output:')}</span>
          <select aria-label={tx('Batch output format')} value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="jk-select py-1 text-xs">
            {mode === 'compress' && <option value="auto">{tx('Automatic (smallest)')}</option>}
            <option value="webp">{tx('WebP')}</option>
            <option value="png">{tx('PNG')}</option>
            <option value="jpg">{tx('JPG')}</option>
          </select>
        </label>

        {mode === 'compress' ? (
          <label className="inline-flex items-center gap-1.5 text-xs font-medium">
            <span>{tx('Level:')}</span>
            <select aria-label={tx('Compression level')} value={level} onChange={(e) => setLevel(e.target.value as ImageLevel)} className="jk-select py-1 text-xs">
              {IMAGE_LEVEL_LABELS.map(([id, label]) => (
                <option key={id} value={id}>{tx(label)}</option>
              ))}
            </select>
          </label>
        ) : (
          <label className="inline-flex items-center gap-1.5 text-xs font-medium">
            <span>{tx('Quality:')} {Math.round(quality * 100)}%</span>
            <input type="range" aria-label={tx('Batch quality')} min={0.1} max={1} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
          </label>
        )}

        <button
          type="button"
          disabled={items.length === 0 || busy}
          onClick={() => void runBatch()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{busy ? tx('Processing...') : tx('Process Batch')}</span>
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
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Download ZIP (')}{results.length})</span>
          </button>
        )}
      </div>

      {(error || failure) && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] font-medium text-xs rounded border border-[var(--line-strong)]">
          {error || failure}
        </div>
      )}

      <div data-testid="batch-results" className="jk-surface p-4">
        {results.length > 0 ? (
          <div className="space-y-2">
            {results.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[var(--bg-subtle)] rounded border border-[var(--line)] text-xs">
                <span className="font-medium">{r.inputName} → {r.outputName}</span>
                <span>{r.srcDims} → {r.outDims} · {formatSavingsLabel(r.origSize, r.bytes.length)}</span>
                <button
                  type="button"
                  aria-label={tx('Download')}
                  title={tx('Download')}
                  onClick={() => triggerDownloadBytes(r.bytes, r.outputName, r.mime)}
                  className="px-2.5 py-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer font-medium"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
            {tx('Add images or click Load Sample Image to run the local batch pipeline and export a ZIP archive.')}
          </div>
        )}
      </div>
    </div>
  );
}
