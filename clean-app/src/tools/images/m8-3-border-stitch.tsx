import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import {
  createSampleSvgDataUrl,
  fileToDataUrl,
  loadImageElement,
  renderBorderToCanvas,
  renderStitchToCanvas,
  renderWatermarkToCanvas,
  type ImageExportFormat
} from '../../engines/image-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyImageDropPrompt,
  exportCanvasDownload,
  ImageUploadBar,
  useImageInput
} from './m8-3-shared';

export function ImageBorderTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'photo');
  const [borderWidth, setBorderWidth] = useState(24);
  const [borderColor, setBorderColor] = useState('#ffffff');
  const [radius, setRadius] = useState(12);
  const [outerPad, setOuterPad] = useState(24);
  const [outerBg, setOuterBg] = useState('#ffd84d');
  const [polaroidBottom, setPolaroidBottom] = useState(64);
  const [caption, setCaption] = useState('Summer 2026');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !imgState.img) return;
    const out = renderBorderToCanvas(imgState.img, {
      borderWidth,
      borderColor,
      radius,
      outerPad,
      outerBg,
      polaroidBottom,
      caption
    });
    c.width = out.width;
    c.height = out.height;
    c.getContext('2d')?.drawImage(out, 0, 0);
    setStatusText(`Framed image: ${out.width} × ${out.height}px`);
  }, [imgState.img, borderWidth, borderColor, radius, outerPad, outerBg, polaroidBottom, caption, setStatusText]);

  const handleDownload = async () => {
    if (!imgState.img) return;
    const out = renderBorderToCanvas(imgState.img, {
      borderWidth,
      borderColor,
      radius,
      outerPad,
      outerBg,
      polaroidBottom,
      caption
    });
    await exportCanvasDownload(out, `${imgState.fileName}-framed`, 'image/png');
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('photo')}
        hasImage={Boolean(imgState.img)}
        onDownload={handleDownload}
        downloadLabel="Download Framed PNG"
      />
      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface flex items-center justify-center">
            <canvas ref={canvasRef} data-testid="border-canvas" className="max-w-full max-h-[520px] border border-[var(--line-strong)]" />
          </div>
          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-bold">Frame Thickness ({borderWidth}px)</span>
              <input type="range" min={0} max={80} value={borderWidth} onChange={(e) => setBorderWidth(Number(e.target.value))} className="w-full" />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Outer Padding ({outerPad}px)</span>
              <input type="range" min={0} max={80} value={outerPad} onChange={(e) => setOuterPad(Number(e.target.value))} className="w-full" />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Corner Radius ({radius}px)</span>
              <input type="range" min={0} max={48} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full" />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Polaroid Bottom ({polaroidBottom}px)</span>
              <input type="range" min={0} max={120} value={polaroidBottom} onChange={(e) => setPolaroidBottom(Number(e.target.value))} className="w-full" />
            </label>
            {polaroidBottom >= 30 && (
              <label className="block space-y-1">
                <span className="font-bold">Frame Note</span>
                <input type="text" value={caption} onChange={(e) => setCaption(e.target.value)} className="jk-input text-xs" />
              </label>
            )}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between font-bold">
                <span>Frame</span>
                <input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} />
              </label>
              <label className="flex items-center justify-between font-bold">
                <span>Matte</span>
                <input type="color" value={outerBg} onChange={(e) => setOuterBg(e.target.value)} />
              </label>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export function ImageWatermarkTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'photo');
  const [text, setText] = useState('© LEELKIT LOCAL');
  const [mode, setMode] = useState<'tiled' | 'corner' | 'center'>('tiled');
  const [corner, setCorner] = useState<'br' | 'bl' | 'tr' | 'tl'>('br');
  const [opacity, setOpacity] = useState(0.32);
  const [fontSize, setFontSize] = useState(28);
  const [color, setColor] = useState('#111111');
  const [angle, setAngle] = useState(-28);
  const [spacing, setSpacing] = useState(180);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !imgState.img) return;
    const out = renderWatermarkToCanvas(imgState.img, {
      text,
      mode,
      corner,
      opacity,
      fontSize,
      color,
      angle,
      spacing
    });
    c.width = out.width;
    c.height = out.height;
    c.getContext('2d')?.drawImage(out, 0, 0);
    setStatusText(`Watermark (${mode}, ${Math.round(opacity * 100)}% opacity)`);
  }, [imgState.img, text, mode, corner, opacity, fontSize, color, angle, spacing, setStatusText]);

  const handleDownload = async () => {
    if (!imgState.img) return;
    const out = renderWatermarkToCanvas(imgState.img, {
      text,
      mode,
      corner,
      opacity,
      fontSize,
      color,
      angle,
      spacing
    });
    await exportCanvasDownload(out, `${imgState.fileName}-watermarked`, 'image/png');
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('photo')}
        hasImage={Boolean(imgState.img)}
        onDownload={handleDownload}
        downloadLabel="Download Watermarked PNG"
      />
      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface flex items-center justify-center">
            <canvas ref={canvasRef} data-testid="watermark-canvas" className="max-w-full max-h-[520px] border border-[var(--line-strong)]" />
          </div>
          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-bold">Watermark Text</span>
              <input aria-label="Watermark text" type="text" value={text} onChange={(e) => setText(e.target.value)} className="jk-input text-xs" />
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['tiled', 'corner', 'center'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`py-1.5 font-bold uppercase cursor-pointer ${
                    mode === m ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                  }`}
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  {m}
                </button>
              ))}
            </div>
            {mode === 'corner' && (
              <select value={corner} onChange={(e) => setCorner(e.target.value as typeof corner)} className="jk-select w-full text-xs">
                <option value="br">Bottom Right</option>
                <option value="bl">Bottom Left</option>
                <option value="tr">Top Right</option>
                <option value="tl">Top Left</option>
              </select>
            )}
            <label className="block space-y-1">
              <span className="font-bold">Opacity ({Math.round(opacity * 100)}%)</span>
              <input type="range" min={5} max={100} value={Math.round(opacity * 100)} onChange={(e) => setOpacity(Number(e.target.value) / 100)} className="w-full" />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Size ({fontSize}px)</span>
              <input type="range" min={14} max={72} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full" />
            </label>
            {mode === 'tiled' && (
              <label className="block space-y-1">
                <span className="font-bold">Tile Spacing ({spacing}px)</span>
                <input type="range" min={90} max={360} value={spacing} onChange={(e) => setSpacing(Number(e.target.value))} className="w-full" />
              </label>
            )}
            <label className="block space-y-1">
              <span className="font-bold">Rotation ({angle}°)</span>
              <input type="range" min={-60} max={60} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full" />
            </label>
            <label className="flex items-center justify-between font-bold">
              <span>Color</span>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </label>
          </aside>
        </div>
      )}
    </div>
  );
}

interface StitchItem {
  id: string;
  name: string;
  img: HTMLImageElement;
}

export function MultiImageStitchTool({
  defaultDirection,
  isContactSheet = false,
  initialFile,
  onClearInitialFile
}: {
  defaultDirection: 'horizontal' | 'vertical' | 'grid';
  isContactSheet?: boolean;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [items, setItems] = useState<StitchItem[]>([]);
  const [direction, setDirection] = useState<'horizontal' | 'vertical' | 'grid'>(defaultDirection);
  const [columns, setColumns] = useState(isContactSheet ? 3 : 2);
  const [gap, setGap] = useState(16);
  const [padding, setPadding] = useState(20);
  const [bgColor, setBgColor] = useState('#f4f0e8');
  const [matchScale, setMatchScale] = useState(!isContactSheet);
  const [showLabels, setShowLabels] = useState(isContactSheet);
  const [format, setFormat] = useState<ImageExportFormat>('image/png');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setDirection(defaultDirection);
    setShowLabels(isContactSheet);
  }, [defaultDirection, isContactSheet]);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    const loaded: StitchItem[] = [];
    for (const f of Array.from(files)) {
      const url = await fileToDataUrl(f);
      const img = await loadImageElement(url);
      loaded.push({ id: `${f.name}-${Date.now()}-${Math.random()}`, name: f.name, img });
    }
    setItems((prev) => [...prev, ...loaded]);
  }, []);

  useEffect(() => {
    if (initialFile) {
      void addFiles([initialFile]).finally(() => onClearInitialFile?.());
    }
  }, [initialFile, addFiles, onClearInitialFile]);

  const loadSampleSet = async () => {
    const variants: Array<{ variant: 'dashboard' | 'photo' | 'after' | 'portrait'; name: string }> = [
      { variant: 'dashboard', name: 'screen-01.png' },
      { variant: 'photo', name: 'screen-02.png' },
      { variant: 'after', name: 'screen-03.png' },
      ...(isContactSheet ? [{ variant: 'portrait' as const, name: 'screen-04.png' }] : [])
    ];
    const loaded: StitchItem[] = [];
    for (const v of variants) {
      const img = await loadImageElement(createSampleSvgDataUrl(v.variant, 640, 420));
      loaded.push({ id: `${v.name}-${Date.now()}`, name: v.name, img });
    }
    setItems(loaded);
  };

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || items.length === 0) return;
    const out = renderStitchToCanvas(items, {
      direction,
      columns,
      gap,
      padding,
      matchScale,
      labelHeight: direction === 'grid' && showLabels ? 26 : 0,
      bgColor
    });
    c.width = out.width;
    c.height = out.height;
    c.getContext('2d')?.drawImage(out, 0, 0);
    setStatusText(`Stitched ${items.length} images (${out.width} × ${out.height}px)`);
  }, [items, direction, columns, gap, padding, matchScale, showLabels, bgColor, setStatusText]);

  const handleDownload = async () => {
    if (items.length === 0) return;
    const out = renderStitchToCanvas(items, {
      direction,
      columns,
      gap,
      padding,
      matchScale,
      labelHeight: direction === 'grid' && showLabels ? 26 : 0,
      bgColor
    });
    await exportCanvasDownload(out, isContactSheet ? 'contact-sheet' : `stitched-${direction}`, format);
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    setItems((prev) => {
      const next = [...prev];
      const target = idx + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[var(--surface)] jk-surface">
        <div className="flex flex-wrap items-center gap-2">
          <label className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
            Add Images
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => e.target.files && void addFiles(e.target.files)}
            />
          </label>
          <button
            type="button"
            onClick={() => void loadSampleSet()}
            className="px-3 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Load Sample Images
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Export format"
            value={format}
            onChange={(e) => setFormat(e.target.value as ImageExportFormat)}
            className="jk-select text-xs"
          >
            <option value="image/png">PNG</option>
            <option value="image/jpeg">JPG</option>
            <option value="image/webp">WebP</option>
          </select>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleDownload}
            className="px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Export Composite
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-8 text-center bg-[var(--bg-subtle)] jk-surface space-y-3">
          <p className="text-sm font-extrabold">Add 2 or more screenshots/images or load a sample set</p>
          <button
            type="button"
            onClick={() => void loadSampleSet()}
            className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Load Sample Images
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface flex items-center justify-center">
            <canvas ref={canvasRef} data-testid="stitch-canvas" className="max-w-full max-h-[540px] border border-[var(--line-strong)]" />
          </div>

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-1.5">
              {(['horizontal', 'vertical', 'grid'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirection(dir)}
                  className={`py-1.5 font-bold uppercase cursor-pointer ${
                    direction === dir ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                  }`}
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  {dir}
                </button>
              ))}
            </div>

            {direction === 'grid' && (
              <>
                <label className="block space-y-1">
                  <span className="font-bold">Columns ({columns})</span>
                  <input type="range" min={1} max={6} value={columns} onChange={(e) => setColumns(Number(e.target.value))} className="w-full" />
                </label>
                <label className="flex items-center gap-2 font-bold cursor-pointer">
                  <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
                  <span>Show Filename Labels</span>
                </label>
              </>
            )}

            <label className="block space-y-1">
              <span className="font-bold">Gap ({gap}px)</span>
              <input type="range" min={0} max={64} value={gap} onChange={(e) => setGap(Number(e.target.value))} className="w-full" />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Padding ({padding}px)</span>
              <input type="range" min={0} max={64} value={padding} onChange={(e) => setPadding(Number(e.target.value))} className="w-full" />
            </label>
            <label className="flex items-center justify-between font-bold">
              <span>Background</span>
              <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
            </label>
            {direction !== 'grid' && (
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input type="checkbox" checked={matchScale} onChange={(e) => setMatchScale(e.target.checked)} />
                <span>Match Scale Across Images</span>
              </label>
            )}

            <div className="space-y-1.5 pt-2">
              <div className="font-mono-jk font-bold uppercase">Order ({items.length})</div>
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between px-2 py-1 bg-[var(--bg-subtle)]"
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  <span className="truncate font-mono-jk">{idx + 1}. {item.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => moveItem(idx, -1)} aria-label="Move up" className="p-0.5 cursor-pointer">
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => moveItem(idx, 1)} aria-label="Move down" className="p-0.5 cursor-pointer">
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((it) => it.id !== item.id))}
                      aria-label="Remove image"
                      className="p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
