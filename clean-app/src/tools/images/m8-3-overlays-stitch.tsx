import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  DEFAULT_PHOTO_ADJUSTMENTS,
  renderCaptionToCanvas,
  renderMemeToCanvas,
  renderPhotoStudioToCanvas,
  type ImageExportFormat,
  type PhotoTextAnnotation
} from '../../engines/image-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyImageDropPrompt,
  exportCanvasDownload,
  ImageUploadBar,
  useImageInput
} from './m8-3-shared';

export function AddCaptionTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'photo');
  const [caption, setCaption] = useState('Captured locally in LeelKit');
  const [position, setPosition] = useState<'bottom' | 'top'>('bottom');
  const [bgColor, setBgColor] = useState('#111111');
  const [textColor, setTextColor] = useState('#ffd84d');
  const [fontSize, setFontSize] = useState(28);
  const [padding, setPadding] = useState(22);
  const [format, setFormat] = useState<ImageExportFormat>('image/png');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !imgState.img) return;
    const out = renderCaptionToCanvas(imgState.img, {
      caption,
      position,
      bgColor,
      textColor,
      fontSize,
      padding
    });
    c.width = out.width;
    c.height = out.height;
    c.getContext('2d')?.drawImage(out, 0, 0);
    setStatusText(`Captioned image: ${out.width} × ${out.height}px`);
  }, [imgState.img, caption, position, bgColor, textColor, fontSize, padding, setStatusText]);

  const handleDownload = async () => {
    if (!imgState.img) return;
    const out = renderCaptionToCanvas(imgState.img, {
      caption,
      position,
      bgColor,
      textColor,
      fontSize,
      padding
    });
    await exportCanvasDownload(out, `${imgState.fileName}-captioned`, format);
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('photo')}
        hasImage={Boolean(imgState.img)}
        format={format}
        onFormatChange={setFormat}
        onDownload={handleDownload}
      />
      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface flex items-center justify-center">
            <canvas ref={canvasRef} data-testid="caption-canvas" className="max-w-full max-h-[520px] border border-[var(--line-strong)]" />
          </div>
          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-bold">Caption Text</span>
              <input
                aria-label="Caption text"
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="jk-input text-xs"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['bottom', 'top'] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosition(pos)}
                  className={`py-1.5 font-bold uppercase cursor-pointer ${
                    position === pos ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                  }`}
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  {pos}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between font-bold">
                <span>Bar</span>
                <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
              </label>
              <label className="flex items-center justify-between font-bold">
                <span>Text</span>
                <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-bold">Font Size ({fontSize}px)</span>
              <input type="range" min={14} max={64} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full" />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Bar Padding ({padding}px)</span>
              <input type="range" min={8} max={60} value={padding} onChange={(e) => setPadding(Number(e.target.value))} className="w-full" />
            </label>
          </aside>
        </div>
      )}
    </div>
  );
}

export function AddTextToImageTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'photo');
  const [layers, setLayers] = useState<PhotoTextAnnotation[]>([
    { id: 't1', text: 'LEELKIT STUDIO', x: 0.5, y: 0.16, size: 42, color: '#111111', bgColor: '#ffd84d' }
  ]);
  const [format, setFormat] = useState<ImageExportFormat>('image/png');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !imgState.img) return;
    const out = renderPhotoStudioToCanvas(imgState.img, DEFAULT_PHOTO_ADJUSTMENTS, [], layers);
    c.width = out.width;
    c.height = out.height;
    c.getContext('2d')?.drawImage(out, 0, 0);
    setStatusText(`${layers.length} text overlay layer(s)`);
  }, [imgState.img, layers, setStatusText]);

  const handleDownload = async () => {
    if (!imgState.img) return;
    const out = renderPhotoStudioToCanvas(imgState.img, DEFAULT_PHOTO_ADJUSTMENTS, [], layers);
    await exportCanvasDownload(out, `${imgState.fileName}-text`, format);
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('photo')}
        hasImage={Boolean(imgState.img)}
        format={format}
        onFormatChange={setFormat}
        onDownload={handleDownload}
      />
      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4">
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface flex items-center justify-center">
            <canvas ref={canvasRef} data-testid="add-text-canvas" className="max-w-full max-h-[520px] border border-[var(--line-strong)]" />
          </div>
          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
            <button
              type="button"
              onClick={() =>
                setLayers((prev) => [
                  ...prev,
                  { id: `t-${Date.now()}`, text: 'New Label', x: 0.5, y: 0.5, size: 32, color: '#ffffff', bgColor: '#111111' }
                ])
              }
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Plus className="w-4 h-4" aria-hidden="true" /> Add Text Layer
            </button>
            <div className="space-y-3 max-h-[420px] overflow-y-auto">
              {layers.map((layer, idx) => (
                <div
                  key={layer.id}
                  className="p-3 bg-[var(--bg-subtle)] space-y-2"
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-jk font-bold">Layer #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => setLayers((prev) => prev.filter((l) => l.id !== layer.id))}
                      aria-label={`Delete layer ${idx + 1}`}
                      className="cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={layer.text}
                    onChange={(e) =>
                      setLayers((prev) => prev.map((l) => (l.id === layer.id ? { ...l, text: e.target.value } : l)))
                    }
                    className="jk-input text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="font-bold">X ({Math.round(layer.x * 100)}%)</span>
                      <input
                        type="range"
                        min={5}
                        max={95}
                        value={Math.round(layer.x * 100)}
                        onChange={(e) =>
                          setLayers((prev) =>
                            prev.map((l) => (l.id === layer.id ? { ...l, x: Number(e.target.value) / 100 } : l))
                          )
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="font-bold">Y ({Math.round(layer.y * 100)}%)</span>
                      <input
                        type="range"
                        min={5}
                        max={95}
                        value={Math.round(layer.y * 100)}
                        onChange={(e) =>
                          setLayers((prev) =>
                            prev.map((l) => (l.id === layer.id ? { ...l, y: Number(e.target.value) / 100 } : l))
                          )
                        }
                        className="w-full"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1 font-bold">
                      <span>Text</span>
                      <input
                        type="color"
                        value={layer.color}
                        onChange={(e) =>
                          setLayers((prev) => prev.map((l) => (l.id === layer.id ? { ...l, color: e.target.value } : l)))
                        }
                      />
                    </label>
                    <label className="flex items-center gap-1 font-bold">
                      <span>Bg</span>
                      <input
                        type="color"
                        value={layer.bgColor || '#ffd84d'}
                        onChange={(e) =>
                          setLayers((prev) => prev.map((l) => (l.id === layer.id ? { ...l, bgColor: e.target.value } : l)))
                        }
                      />
                    </label>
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

export function MemeGeneratorTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'photo');
  const [topText, setTopText] = useState('WHEN YOUR TOOLS RUN');
  const [bottomText, setBottomText] = useState('100% OFFLINE IN BROWSER');
  const [fontSize, setFontSize] = useState(52);
  const [textColor, setTextColor] = useState('#ffffff');
  const [strokeColor, setStrokeColor] = useState('#111111');
  const [uppercase, setUppercase] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !imgState.img) return;
    const out = renderMemeToCanvas(imgState.img, {
      topText,
      bottomText,
      fontSize,
      textColor,
      strokeColor,
      uppercase
    });
    c.width = out.width;
    c.height = out.height;
    c.getContext('2d')?.drawImage(out, 0, 0);
    setStatusText(`Meme rendered (${out.width} × ${out.height}px)`);
  }, [imgState.img, topText, bottomText, fontSize, textColor, strokeColor, uppercase, setStatusText]);

  const handleDownload = async () => {
    if (!imgState.img) return;
    const out = renderMemeToCanvas(imgState.img, {
      topText,
      bottomText,
      fontSize,
      textColor,
      strokeColor,
      uppercase
    });
    await exportCanvasDownload(out, 'meme', 'image/png');
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('photo')}
        hasImage={Boolean(imgState.img)}
        onDownload={handleDownload}
        downloadLabel="Download Meme PNG"
      />
      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface flex items-center justify-center">
            <canvas ref={canvasRef} data-testid="meme-canvas" className="max-w-full max-h-[520px] border border-[var(--line-strong)]" />
          </div>
          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-bold">Top Text</span>
              <input aria-label="Top text" type="text" value={topText} onChange={(e) => setTopText(e.target.value)} className="jk-input text-xs" />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Bottom Text</span>
              <input aria-label="Bottom text" type="text" value={bottomText} onChange={(e) => setBottomText(e.target.value)} className="jk-input text-xs" />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Font Size ({fontSize}px)</span>
              <input type="range" min={24} max={96} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between font-bold">
                <span>Fill</span>
                <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} />
              </label>
              <label className="flex items-center justify-between font-bold">
                <span>Outline</span>
                <input type="color" value={strokeColor} onChange={(e) => setStrokeColor(e.target.value)} />
              </label>
            </div>
            <label className="flex items-center gap-2 font-bold cursor-pointer">
              <input type="checkbox" checked={uppercase} onChange={(e) => setUppercase(e.target.checked)} />
              <span>Force Uppercase</span>
            </label>
          </aside>
        </div>
      )}
    </div>
  );
}
