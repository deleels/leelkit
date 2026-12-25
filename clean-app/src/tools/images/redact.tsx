import { useEffect, useRef, useState } from 'react';
import { Eraser, Trash2 } from 'lucide-react';
import {
  canvasToBlob,
  clamp,
  renderRedactedCanvas,
  type RedactionBox,
  type RedactMode
} from '../../engines/image-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyImageDropPrompt,
  ImageUploadBar,
  RefusedImageAlert,
  useImageInput
} from './combine-protect-shared';
import { useSaveAndOffer } from '../../state/save-file';

export function ImageRedactTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, { sampleVariant: 'dashboard', keepsWork: true });
  const saveAndOffer = useSaveAndOffer();
  const [boxes, setBoxes] = useState<RedactionBox[]>([]);
  const [redactMode, setRedactMode] = useState<RedactMode>('solid');
  const [solidColor, setSolidColor] = useState('#111111');
  const [strength, setStrength] = useState(14);
  const [dragBox, setDragBox] = useState<RedactionBox | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setBoxes([]);
    setDragBox(null);
    dragOriginRef.current = null;
  }, [imgState.img]);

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
    saveAndOffer(blob, `${cleanName}-redacted.png`);
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        hasImage={Boolean(imgState.img)}
        dimensionsLabel={imgState.img ? `${imgState.width}×${imgState.height}` : undefined}
        onDownload={handleExportPng}
        downloadLabel="Export Redacted PNG"
      />

      <RefusedImageAlert error={imgState.error} openName={imgState.img && imgState.fileName} />
      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('dashboard')}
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
              <div className="text-xs font-medium">Redaction Style</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['solid', 'blur', 'pixelate'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRedactMode(m)}
                    className={` py-1.5 text-xs font-semibold cursor-pointer ${ redactMode === m ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--bg-subtle)]' }`}
                    style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {redactMode === 'solid' ? (
              <label className="flex items-center justify-between text-xs font-medium">
                <span>Fill Color</span>
                <input type="color" value={solidColor} onChange={(e) => setSolidColor(e.target.value)} />
              </label>
            ) : (
              <label className="block space-y-1 text-xs">
                <span className="font-medium">Strength ({strength})</span>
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
              className="w-full py-2 text-[0.8125rem] font-medium bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Add Sample Redaction Box
            </button>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium">
                  Boxes ({boxes.length})
                </span>
                {boxes.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear All"
                    title="Clear All"
                    onClick={() => setBoxes([])}
                    className="text-xs font-medium text-[var(--danger-text)] cursor-pointer"
                  >
                    <Eraser className="w-4 h-4" aria-hidden="true" />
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
                    <span className="font-medium">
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
