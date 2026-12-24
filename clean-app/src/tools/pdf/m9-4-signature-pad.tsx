import { useRef, useState } from 'react';
import { Eraser, PenTool, Type, Upload } from 'lucide-react';
import { renderTypedSignatureToPngBytes } from '../../engines/pdf-editor-studio';
import { tx } from '../../i18n/ui';

export interface SignatureAsset {
  pngBytes: Uint8Array;
  dataUrl: string;
  label: string;
}

export function SignaturePadPanel({
  activeSignature,
  onCreateSignature
}: {
  activeSignature: SignatureAsset | null;
  onCreateSignature: (sig: SignatureAsset) => void;
}) {
  const [tab, setTab] = useState<'draw' | 'type' | 'upload'>('draw');
  const [penColor, setPenColor] = useState('#111111');
  const [typedName, setTypedName] = useState('Jane Doe');
  const [typedStyle, setTypedStyle] = useState<'script' | 'serif' | 'mono'>('script');
  const [hasInk, setHasInk] = useState(false);

  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const getCanvasPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPt(e);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setHasInk(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPt(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    drawingRef.current = false;
  };

  const clearPad = () => {
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  };

  const saveDrawnSignature = async () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return;
    const pngBytes = new Uint8Array(await blob.arrayBuffer());
    const dataUrl = canvas.toDataURL('image/png');
    onCreateSignature({ pngBytes, dataUrl, label: tx('Drawn Signature') });
  };

  const saveTypedSignature = async () => {
    if (!typedName.trim()) return;
    const res = await renderTypedSignatureToPngBytes(typedName, typedStyle, penColor);
    onCreateSignature({ ...res, label: tx('Signed: {v1}', { v1: typedName.trim() }) });
  };

  const handleUploadImage = async (file: File) => {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(tx('Could not decode signature image.')));
        el.src = url;
      });
      const c = document.createElement('canvas');
      c.width = Math.min(800, Math.max(120, img.naturalWidth || 400));
      c.height = Math.min(360, Math.max(60, img.naturalHeight || 160));
      const ctx = c.getContext('2d');
      ctx?.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/png'));
      if (!blob) return;
      const pngBytes = new Uint8Array(await blob.arrayBuffer());
      onCreateSignature({
        pngBytes,
        dataUrl: c.toDataURL('image/png'),
        label: file.name || tx('Uploaded Signature')
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="p-3 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold">{tx('Signature Pad')}</span>
        <input
          type="color"
          aria-label={tx('Signature ink color')}
          value={penColor}
          onChange={(e) => setPenColor(e.target.value)}
          className="w-7 h-7 border border-[var(--line)] rounded cursor-pointer bg-transparent"
        />
      </div>

      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => setTab('draw')}
          className={`inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium border border-[var(--line-strong)] rounded cursor-pointer ${ tab === 'draw' ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
        >
          <PenTool className="w-3 h-3" />
          <span>{tx('Draw')}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('type')}
          className={`inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium border border-[var(--line-strong)] rounded cursor-pointer ${ tab === 'type' ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
        >
          <Type className="w-3 h-3" />
          <span>{tx('Type')}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('upload')}
          className={`inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium border border-[var(--line-strong)] rounded cursor-pointer ${ tab === 'upload' ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
        >
          <Upload className="w-3 h-3" />
          <span>{tx('PNG')}</span>
        </button>
      </div>

      {tab === 'draw' && (
        <div className="space-y-2">
          <canvas
            ref={drawCanvasRef}
            width={480}
            height={160}
            data-testid="signature-draw-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            className="w-full h-28 bg-white border border-[var(--line-strong)] rounded cursor-crosshair touch-none"
          />
          <div className="flex gap-2">
            <button
              aria-label={tx('Clear')}
              title={tx('Clear')}
              type="button"
              onClick={clearPad}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[0.8125rem] font-medium bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Eraser className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!hasInk}
              onClick={() => void saveDrawnSignature()}
              className="flex-1 py-1 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {tx('Use Drawn Signature')}
            </button>
          </div>
        </div>
      )}

      {tab === 'type' && (
        <div className="space-y-2">
          <input
            type="text"
            aria-label={tx('Typed signature name')}
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            placeholder={tx('Full name')}
            className="jk-input text-xs py-1.5"
          />
          <select
            aria-label={tx('Typed signature style')}
            value={typedStyle}
            onChange={(e) => setTypedStyle(e.target.value as 'script' | 'serif' | 'mono')}
            className="jk-select w-full text-xs"
          >
            <option value="script">{tx('Italic Script')}</option>
            <option value="serif">{tx('Formal Serif')}</option>
            <option value="mono">{tx('Monospace Stamp')}</option>
          </select>
          <button
            type="button"
            disabled={!typedName.trim()}
            onClick={() => void saveTypedSignature()}
            className="w-full py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {tx('Generate & Use Signature')}
          </button>
        </div>
      )}

      {tab === 'upload' && (
        <div className="space-y-2">
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUploadImage(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="w-full py-2 text-[0.8125rem] font-semibold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {tx('Choose Signature PNG / Image')}
          </button>
        </div>
      )}

      {activeSignature && (
        <div className="p-2 bg-white border border-[var(--line-strong)] rounded space-y-1">
          <div className="text-xs font-medium text-[var(--ink)]">
            {tx('Active:')} {tx(activeSignature.label)}
          </div>
          <img
            src={activeSignature.dataUrl}
            alt={tx('Active signature preview')}
            className="h-12 w-auto object-contain mx-auto"
          />
        </div>
      )}
    </div>
  );
}
