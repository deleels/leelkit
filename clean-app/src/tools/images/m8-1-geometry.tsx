import { useEffect, useState } from 'react';
import {
  Crop,
  Download,
  FlipHorizontal,
  FlipVertical,
  RotateCcw,
  RotateCw
} from 'lucide-react';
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
  ImageDropBar,
  triggerDownloadBytes,
  useSingleImageState
} from './m8-1-shared';
import { useOfferResult } from '../../state/tool-result';
import { tx } from '../../i18n/ui';

export type GeometryMode =
  | 'resize'
  | 'crop'
  | 'circle'
  | 'rounded'
  | 'rotate'
  | 'flip'
  | 'transform';

export function ImageGeometryTool({
  mode,
  initialFile,
  onClearInitialFile
}: {
  mode: GeometryMode;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const { image, error, loadFile, loadSample, clear } = useSingleImageState(
    initialFile,
    onClearInitialFile
  );

  // Resize
  const [resizeMode, setResizeMode] = useState<'exact' | 'width' | 'height' | 'percent'>('width');
  const [targetW, setTargetW] = useState(640);
  const [targetH, setTargetH] = useState(480);
  const [scalePct, setScalePct] = useState(50);
  const [keepAspect, setKeepAspect] = useState(true);

  // Crop
  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [cropW, setCropW] = useState(320);
  const [cropH, setCropH] = useState(240);
  const [cropPreset, setCropPreset] = useState<'custom' | '1:1' | '4:3' | '16:9'>('custom');

  // Rotate & Flip
  const [rotateDeg, setRotateDeg] = useState(mode === 'rotate' ? 90 : 0);
  const [flipH, setFlipH] = useState(mode === 'flip');
  const [flipV, setFlipV] = useState(false);

  // Corners
  const [cornerRadius, setCornerRadius] = useState(36);
  const [transparentBg, setTransparentBg] = useState(true);
  const [bgColor, setBgColor] = useState('#ffffff');

  // Export format
  const [outFormat, setOutFormat] = useState<'png' | 'jpg' | 'webp'>(
    mode === 'circle' || mode === 'rounded' ? 'png' : 'png'
  );

  const [rendered, setRendered] = useState<{
    width: number;
    height: number;
    bytes: Uint8Array;
    mime: string;
    actualFormat: string;
    previewUrl: string;
  } | null>(null);

  useEffect(() => {
    setRotateDeg(mode === 'rotate' ? 90 : 0);
    setFlipH(mode === 'flip');
    setFlipV(false);
    setOutFormat('png');
  }, [mode]);

  useEffect(() => {
    if (!image) return;
    setTargetW(Math.max(1, Math.round(image.width / 2)));
    setTargetH(Math.max(1, Math.round(image.height / 2)));
    if (mode === 'circle') {
      const side = Math.min(image.width, image.height);
      setCropX(Math.round((image.width - side) / 2));
      setCropY(Math.round((image.height - side) / 2));
      setCropW(side);
      setCropH(side);
    } else {
      const marginX = Math.round(image.width * 0.1);
      const marginY = Math.round(image.height * 0.1);
      setCropX(mode === 'crop' ? marginX : 0);
      setCropY(mode === 'crop' ? marginY : 0);
      setCropW(mode === 'crop' ? Math.max(1, image.width - marginX * 2) : image.width);
      setCropH(mode === 'crop' ? Math.max(1, image.height - marginY * 2) : image.height);
    }
  }, [image, mode]);

  const applyAspectPreset = (preset: 'custom' | '1:1' | '4:3' | '16:9') => {
    setCropPreset(preset);
    if (!image || preset === 'custom') return;
    const ratio = preset === '1:1' ? 1 : preset === '4:3' ? 4 / 3 : 16 / 9;
    let w = image.width;
    let h = Math.round(w / ratio);
    if (h > image.height) {
      h = image.height;
      w = Math.round(h * ratio);
    }
    setCropX(Math.round((image.width - w) / 2));
    setCropY(Math.round((image.height - h) / 2));
    setCropW(w);
    setCropH(h);
  };

  useEffect(() => {
    if (!image) {
      setRendered(null);
      return;
    }
    let active = true;

    const useCrop = mode === 'crop' || mode === 'circle' || mode === 'transform';
    const cropSpec = useCrop ? { x: cropX, y: cropY, width: cropW, height: cropH } : null;

    const useResize = mode === 'resize' || mode === 'transform';
    const resizeSpec = useResize
      ? computeResizeDimensions(cropSpec ? cropSpec.width : image.width, cropSpec ? cropSpec.height : image.height, {
          mode: resizeMode,
          width: targetW,
          height: targetH,
          percent: scalePct,
          keepAspect
        })
      : null;

    const outCanvas = renderTransformedCanvas(image.canvas, {
      crop: cropSpec,
      resize: resizeSpec,
      rotateDeg: mode === 'rotate' || mode === 'transform' ? rotateDeg : 0,
      flipH: mode === 'flip' || mode === 'transform' ? flipH : false,
      flipV: mode === 'flip' || mode === 'transform' ? flipV : false,
      circleCrop: mode === 'circle',
      cornerRadiusPx: mode === 'rounded' ? cornerRadius : 0,
      backgroundColor:
        (mode === 'circle' || mode === 'rounded') && !transparentBg ? bgColor : null
    });

    encodeCanvasToFormat(outCanvas, {
      format: outFormat,
      quality: 0.92,
      backgroundColor: bgColor
    }).then((encoded) => {
      if (!active) return;
      const blob = new Blob([new Uint8Array(encoded.bytes)], { type: encoded.mime });
      const previewUrl = URL.createObjectURL(blob);
      setRendered((prev) => {
        if (prev?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(prev.previewUrl);
        return {
          width: outCanvas.width,
          height: outCanvas.height,
          bytes: encoded.bytes,
          mime: encoded.mime,
          actualFormat: encoded.actualFormat,
          previewUrl
        };
      });
      setStatusText(
        tx('Output: {width}×{height} · {v3} ({v4})', { width: outCanvas.width, height: outCanvas.height, v3: formatBytes(encoded.bytes.length), v4: encoded.actualFormat.toUpperCase() })
      );
    });

    return () => {
      active = false;
    };
  }, [
    image,
    mode,
    resizeMode,
    targetW,
    targetH,
    scalePct,
    keepAspect,
    cropX,
    cropY,
    cropW,
    cropH,
    rotateDeg,
    flipH,
    flipV,
    cornerRadius,
    transparentBg,
    bgColor,
    outFormat,
    setStatusText
  ]);

  const outName = image && rendered
    ? replaceFileExtension(`${image.file.name.replace(/\.[^.]+$/, '')}-${mode}`, rendered.actualFormat)
    : '';
  useOfferResult(rendered?.bytes, outName, rendered?.mime ?? '');

  return (
    <div className="space-y-4">
      <ImageDropBar
        onFiles={(files) => {
          if (files[0]) void loadFile(files[0]);
        }}
        onLoadSample={() => void loadSample('png')}
        fileSummary={image ? `${image.file.name} · ${image.width}×${image.height}` : null}
        onClear={() => {
          clear();
          setRendered(null);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        {(mode === 'resize' || mode === 'transform') && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium">
              <span>{tx('Resize:')}</span>
              <select
                aria-label={tx('Resize mode')}
                value={resizeMode}
                onChange={(e) => setResizeMode(e.target.value as typeof resizeMode)}
                className="jk-select py-1 text-xs"
              >
                <option value="width">{tx('By Width')}</option>
                <option value="height">{tx('By Height')}</option>
                <option value="percent">{tx('Percentage %')}</option>
                <option value="exact">{tx('Exact px')}</option>
              </select>
            </label>
            {(resizeMode === 'width' || resizeMode === 'exact') && (
              <label className="inline-flex items-center gap-1 text-xs font-medium">
                <span>W:</span>
                <input
                  type="number"
                  aria-label={tx('Target width')}
                  min={1}
                  value={targetW}
                  onChange={(e) => setTargetW(Math.max(1, Number(e.target.value) || 1))}
                  className="jk-input py-1 px-2 text-xs w-20"
                />
              </label>
            )}
            {(resizeMode === 'height' || (resizeMode === 'exact' && !keepAspect)) && (
              <label className="inline-flex items-center gap-1 text-xs font-medium">
                <span>H:</span>
                <input
                  type="number"
                  aria-label={tx('Target height')}
                  min={1}
                  value={targetH}
                  onChange={(e) => setTargetH(Math.max(1, Number(e.target.value) || 1))}
                  className="jk-input py-1 px-2 text-xs w-20"
                />
              </label>
            )}
            {resizeMode === 'percent' && (
              <label className="inline-flex items-center gap-1 text-xs font-medium">
                <span>{tx('Scale %:')}</span>
                <input
                  type="number"
                  aria-label={tx('Scale percentage')}
                  min={1}
                  max={400}
                  value={scalePct}
                  onChange={(e) => setScalePct(Math.max(1, Number(e.target.value) || 50))}
                  className="jk-input py-1 px-2 text-xs w-20"
                />
              </label>
            )}
            {resizeMode === 'exact' && (
              <label className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepAspect}
                  onChange={(e) => setKeepAspect(e.target.checked)}
                />
                <span>{tx('Keep aspect')}</span>
              </label>
            )}
          </>
        )}

        {(mode === 'crop' || mode === 'circle' || mode === 'transform') && (
          <>
            <span className="inline-flex items-center gap-1 text-xs font-semibold">
              <Crop className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tx('Crop:')}</span>
            </span>
            {mode !== 'circle' && (
              <select
                aria-label={tx('Crop aspect preset')}
                value={cropPreset}
                onChange={(e) => applyAspectPreset(e.target.value as typeof cropPreset)}
                className="jk-select py-1 text-xs"
              >
                <option value="custom">{tx('Custom')}</option>
                <option value="1:1">{tx('1:1 Square')}</option>
                <option value="4:3">4:3</option>
                <option value="16:9">16:9</option>
              </select>
            )}
            <label className="inline-flex items-center gap-1 text-xs font-medium">
              <span>X</span>
              <input
                type="number"
                aria-label={tx('Crop X')}
                min={0}
                value={cropX}
                onChange={(e) => setCropX(Math.max(0, Number(e.target.value) || 0))}
                className="jk-input py-1 px-1.5 text-xs w-16"
              />
            </label>
            <label className="inline-flex items-center gap-1 text-xs font-medium">
              <span>Y</span>
              <input
                type="number"
                aria-label={tx('Crop Y')}
                min={0}
                value={cropY}
                onChange={(e) => setCropY(Math.max(0, Number(e.target.value) || 0))}
                className="jk-input py-1 px-1.5 text-xs w-16"
              />
            </label>
            <label className="inline-flex items-center gap-1 text-xs font-medium">
              <span>W</span>
              <input
                type="number"
                aria-label={tx('Crop width')}
                min={1}
                value={cropW}
                onChange={(e) => setCropW(Math.max(1, Number(e.target.value) || 1))}
                className="jk-input py-1 px-1.5 text-xs w-16"
              />
            </label>
            <label className="inline-flex items-center gap-1 text-xs font-medium">
              <span>H</span>
              <input
                type="number"
                aria-label={tx('Crop height')}
                min={1}
                value={cropH}
                onChange={(e) => setCropH(Math.max(1, Number(e.target.value) || 1))}
                className="jk-input py-1 px-1.5 text-xs w-16"
              />
            </label>
          </>
        )}

        {(mode === 'rotate' || mode === 'transform') && (
          <>
            <button
              type="button"
              aria-label="-90°"
              title="-90°"
              onClick={() => setRotateDeg((d) => (d - 90 + 360) % 360)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[0.8125rem] font-medium bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="+90°"
              title="+90°"
              onClick={() => setRotateDeg((d) => (d + 90) % 360)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[0.8125rem] font-medium bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
            </button>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium">
              <span>{tx('Angle:')} {rotateDeg}°</span>
              <input
                type="range"
                aria-label={tx('Rotation angle')}
                min={-180}
                max={180}
                value={rotateDeg > 180 ? rotateDeg - 360 : rotateDeg}
                onChange={(e) => setRotateDeg(Number(e.target.value))}
              />
            </label>
          </>
        )}

        {(mode === 'flip' || mode === 'transform') && (
          <>
            <button
              type="button"
              aria-label={tx('Flip Horizontal')}
              title={tx('Flip Horizontal')}
              onClick={() => setFlipH((v) => !v)}
              aria-pressed={flipH}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[0.8125rem] font-medium jk-tactile-sm cursor-pointer ${ flipH ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <FlipHorizontal className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={tx('Flip Vertical')}
              title={tx('Flip Vertical')}
              onClick={() => setFlipV((v) => !v)}
              aria-pressed={flipV}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[0.8125rem] font-medium jk-tactile-sm cursor-pointer ${ flipV ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <FlipVertical className="w-4 h-4" aria-hidden="true" />
            </button>
          </>
        )}

        {mode === 'rounded' && (
          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <span>{tx('Corner Radius:')} {cornerRadius}{tx('px')}</span>
            <input
              type="range"
              aria-label={tx('Corner radius')}
              min={0}
              max={160}
              value={cornerRadius}
              onChange={(e) => setCornerRadius(Number(e.target.value))}
            />
          </label>
        )}

        {(mode === 'circle' || mode === 'rounded') && (
          <>
            <label className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
              />
              <span>{tx('Transparent corners')}</span>
            </label>
            {!transparentBg && (
              <input
                type="color"
                aria-label={tx('Corner background color')}
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-8 h-7 border border-[var(--line)] rounded cursor-pointer"
              />
            )}
          </>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs font-medium">
          <span>{tx('Format:')}</span>
          <select
            aria-label={tx('Export format')}
            value={outFormat}
            onChange={(e) => setOutFormat(e.target.value as typeof outFormat)}
            className="jk-select py-1 text-xs"
          >
            <option value="png">{tx('PNG')}</option>
            <option value="webp">{tx('WebP')}</option>
            <option value="jpg">{tx('JPG')}</option>
          </select>
        </label>

        {rendered && image && (
          <button
            type="button"
            onClick={() =>
              triggerDownloadBytes(rendered.bytes, outName, rendered.mime)
            }
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Download (')}{rendered.width}×{rendered.height})</span>
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] font-medium text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div data-testid="geometry-preview" className="jk-surface p-4 space-y-2">
        <div className="flex items-center justify-between text-xs font-medium">
          <span>{tx('Live transform preview')}</span>
          <span>
            {rendered
              ? `${rendered.width}×${rendered.height} · ${formatBytes(rendered.bytes.length)}`
              : tx('Waiting for image')}
          </span>
        </div>
        <div
          className="min-h-[280px] flex items-center justify-center rounded border border-[var(--line-strong)] p-3 overflow-hidden"
          style={CHECKERBOARD_STYLE}
        >
          {rendered ? (
            <img
              src={rendered.previewUrl}
              alt={tx('Transformed output preview')}
              className="max-h-80 max-w-full object-contain"
            />
          ) : (
            <span className="text-xs font-semibold text-[var(--ink-muted)]">
              {tx('Upload an image or click Load Sample Image to preview & export')}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
