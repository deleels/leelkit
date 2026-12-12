import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  canvasToBlob,
  clamp,
  createSampleSvgDataUrl,
  downloadBlob,
  fileToDataUrl,
  loadImageElement,
  renderRedactedCanvas,
  type RedactionBox,
  type RedactMode
} from '../../engines/image-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyImageDropPrompt,
  ImageUploadBar,
  useImageInput
} from './m8-3-shared';

export function ImageRedactTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'dashboard');
  const [boxes, setBoxes] = useState<RedactionBox[]>([]);
  const [redactMode, setRedactMode] = useState<RedactMode>('solid');
  const [solidColor, setSolidColor] = useState('#111111');
  const [strength, setStrength] = useState(14);
  const [dragBox, setDragBox] = useState<RedactionBox | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgState.img) return;
    const allBoxes = dragBox ? [...boxes, dragBox] : boxes;
    const rendered = renderRedactedCanvas(imgState.img, allBoxes);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(rendered, 0, 0);
    setStatusText(`Image Redact: ${boxes.length} permanent redaction zone(s) ready for PNG export`);
  }, [imgState.img, boxes, dragBox, setStatusText]);

  const toNorm = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1)
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imgState.img) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNorm(e);
    dragOriginRef.current = pt;
    setDragBox({
      id: `r-${Date.now()}`,
      x: pt.x,
      y: pt.y,
      width: 0.01,
      height: 0.01,
      mode: redactMode,
      color: solidColor,
      strength
    });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragOriginRef.current || !dragBox) return;
    const pt = toNorm(e);
    const ox = dragOriginRef.current.x;
    const oy = dragOriginRef.current.y;
    setDragBox({
      ...dragBox,
      x: Math.min(ox, pt.x),
      y: Math.min(oy, pt.y),
      width: Math.max(0.01, Math.abs(pt.x - ox)),
      height: Math.max(0.01, Math.abs(pt.y - oy))
    });
  };

  const onPointerUp = () => {
    if (dragBox && dragBox.width > 0.012 && dragBox.height > 0.012) {
      setBoxes((prev) => [...prev, dragBox]);
    }
    dragOriginRef.current = null;
    setDragBox(null);
  };

  const handleExportPng = async () => {
    if (!imgState.img) return;
    const baked = renderRedactedCanvas(imgState.img, boxes);
    const blob = await canvasToBlob(baked, 'image/png');
    const cleanName = imgState.fileName.replace(/\.[^.]+$/, '') || 'redacted';
    downloadBlob(blob, `${cleanName}-redacted.png`);
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('dashboard')}
        hasImage={Boolean(imgState.img)}
        dimensionsLabel={imgState.img ? `${imgState.width}×${imgState.height}` : undefined}
        onDownload={handleExportPng}
        downloadLabel="Export Redacted PNG"
      />

      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('dashboard')}
          title="Load a screenshot or photo to permanently redact sensitive areas"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface flex items-center justify-center">
            <canvas
              ref={canvasRef}
              data-testid="redact-canvas"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              className="max-w-full max-h-[540px] object-contain border border-[var(--line-strong)] cursor-crosshair touch-none"
            />
          </div>

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            <div className="space-y-2">
              <div className="font-mono-jk text-xs font-bold uppercase">Redaction Style</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['solid', 'blur', 'pixelate'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRedactMode(m)}
                    className={`py-1.5 text-xs font-extrabold uppercase cursor-pointer ${
                      redactMode === m ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                    }`}
                    style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {redactMode === 'solid' ? (
              <label className="flex items-center justify-between text-xs font-bold">
                <span>Fill Color</span>
                <input type="color" value={solidColor} onChange={(e) => setSolidColor(e.target.value)} />
              </label>
            ) : (
              <label className="block space-y-1 text-xs">
                <span className="font-bold">Strength ({strength})</span>
                <input
                  type="range"
                  min={4}
                  max={32}
                  value={strength}
                  onChange={(e) => setStrength(Number(e.target.value))}
                  className="w-full"
                />
              </label>
            )}

            <button
              type="button"
              onClick={() =>
                setBoxes((prev) => [
                  ...prev,
                  {
                    id: `preset-${Date.now()}`,
                    x: 0.42,
                    y: 0.31,
                    width: 0.44,
                    height: 0.14,
                    mode: redactMode,
                    color: solidColor,
                    strength
                  }
                ])
              }
              className="w-full py-2 text-xs font-bold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Add Sample Redaction Box
            </button>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-jk text-xs font-bold uppercase">
                  Boxes ({boxes.length})
                </span>
                {boxes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBoxes([])}
                    className="text-xs font-bold text-[var(--danger-text)] cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>
              <div data-testid="redact-box-list" className="space-y-1.5 max-h-48 overflow-y-auto">
                {boxes.map((b, idx) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between px-2.5 py-1.5 text-xs bg-[var(--bg-subtle)]"
                    style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    <span className="font-mono-jk font-bold">
                      #{idx + 1} {b.mode} ({Math.round(b.width * 100)}%×{Math.round(b.height * 100)}%)
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove box ${idx + 1}`}
                      onClick={() => setBoxes((prev) => prev.filter((it) => it.id !== b.id))}
                      className="p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export function ImageCompareTool() {
  const { setStatusText } = useToolShell();
  const [beforeUrl, setBeforeUrl] = useState('');
  const [afterUrl, setAfterUrl] = useState('');
  const [splitPct, setSplitPct] = useState(50);

  const loadSamplePair = async () => {
    setBeforeUrl(createSampleSvgDataUrl('photo', 900, 560));
    setAfterUrl(createSampleSvgDataUrl('after', 900, 560));
    setStatusText('Loaded Before & After sample images');
  };

  const handleFile = async (file: File, side: 'before' | 'after') => {
    const url = await fileToDataUrl(file);
    if (side === 'before') setBeforeUrl(url);
    else setAfterUrl(url);
  };

  const handleExportSplit = async () => {
    if (!beforeUrl || !afterUrl) return;
    const [imgA, imgB] = await Promise.all([loadImageElement(beforeUrl), loadImageElement(afterUrl)]);
    const w = Math.max(imgA.naturalWidth || 800, imgB.naturalWidth || 800);
    const h = Math.max(imgA.naturalHeight || 500, imgB.naturalHeight || 500);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(imgB, 0, 0, w, h);
    const splitX = Math.round((splitPct / 100) * w);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    ctx.drawImage(imgA, 0, 0, w, h);
    ctx.restore();
    ctx.fillStyle = '#111111';
    ctx.fillRect(splitX - 2, 0, 4, h);
    const blob = await canvasToBlob(canvas, 'image/png');
    downloadBlob(blob, 'comparison-split.png');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[var(--surface)] jk-surface">
        <div className="flex flex-wrap items-center gap-2">
          <label className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
            Before Image
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && void handleFile(e.target.files[0], 'before')}
            />
          </label>
          <label className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
            After Image
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && void handleFile(e.target.files[0], 'after')}
            />
          </label>
          <button
            type="button"
            onClick={loadSamplePair}
            className="px-3 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Load Sample Pair
          </button>
        </div>

        <button
          type="button"
          disabled={!beforeUrl || !afterUrl}
          onClick={handleExportSplit}
          className="px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Export Split PNG
        </button>
      </div>

      {beforeUrl && afterUrl ? (
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-3">
          <div
            data-testid="compare-stage"
            className="relative mx-auto max-w-3xl overflow-hidden border border-[var(--line-strong)] select-none"
          >
            <img src={afterUrl} alt="After comparison" className="block w-full h-auto" />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <img src={beforeUrl} alt="Before comparison" className="block w-full h-auto" />
            </div>
            <div
              className="absolute inset-y-0 w-1 bg-[#111111]"
              style={{ left: `${splitPct}%` }}
            />
          </div>
          <label className="flex items-center gap-3 max-w-xl mx-auto text-xs font-bold">
            <span>Split ({splitPct}%)</span>
            <input
              aria-label="Split position"
              type="range"
              min={0}
              max={100}
              value={splitPct}
              onChange={(e) => setSplitPct(Number(e.target.value))}
              className="flex-1"
            />
          </label>
        </div>
      ) : (
        <div className="p-8 text-center bg-[var(--bg-subtle)] jk-surface space-y-3">
          <p className="text-sm font-extrabold">Upload Before & After images or load a sample pair</p>
          <button
            type="button"
            onClick={loadSamplePair}
            className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Load Sample Pair
          </button>
        </div>
      )}
    </div>
  );
}
