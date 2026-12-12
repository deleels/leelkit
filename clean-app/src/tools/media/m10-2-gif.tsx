import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Film, Package, Trash2 } from 'lucide-react';
import {
  convertVideoToGif,
  createMediaZip,
  createSampleAnimatedGifFile,
  decodeGifToFrames,
  encodeFramesToGif,
  encodeRgbaToPng,
  formatBytes,
  readBlobBytes
} from '../../engines/video-gif';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  MediaDropBar,
  replaceExt,
  triggerDownloadBytes,
  useVideoFileState
} from './m10-2-shared';

interface DecodedPngFrameView {
  index: number;
  width: number;
  height: number;
  delayMs: number;
  startMs: number;
  pngBytes: Uint8Array;
  previewUrl: string;
  filename: string;
}

function rgbaToDataUrl(rgba: Uint8ClampedArray, width: number, height: number): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const imgData = new ImageData(new Uint8ClampedArray(rgba), width, height);
      ctx.putImageData(imgData, 0, 0);
      return canvas.toDataURL('image/png');
    }
  } catch {
    // Fallback below
  }
  return '';
}

export function GifFramesTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [file, setFile] = useState<File | null>(null);
  const [frames, setFrames] = useState<DecodedPngFrameView[]>([]);
  const [dims, setDims] = useState<{ width: number; height: number; loopCount: number; totalMs: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const decodeFile = useCallback(
    async (picked: File) => {
      setBusy(true);
      setError(null);
      try {
        const bytes = await readBlobBytes(picked);
        const decoded = decodeGifToFrames(bytes);
        const stem = (picked.name || 'gif').replace(/\.[^/.]+$/, '');
        const rendered: DecodedPngFrameView[] = decoded.frames.map((f) => {
          const pngBytes = encodeRgbaToPng(f.rgba, f.width, f.height);
          const url =
            rgbaToDataUrl(f.rgba, f.width, f.height) ||
            URL.createObjectURL(new Blob([new Uint8Array(pngBytes)], { type: 'image/png' }));
          return {
            index: f.index,
            width: f.width,
            height: f.height,
            delayMs: f.delayMs,
            startMs: f.startMs,
            pngBytes,
            previewUrl: url,
            filename: `${stem}_frame_${String(f.index + 1).padStart(3, '0')}.png`
          };
        });
        setFile(picked);
        setFrames(rendered);
        setDims({
          width: decoded.width,
          height: decoded.height,
          loopCount: decoded.loopCount,
          totalMs: decoded.totalDurationMs
        });
        setStatusText(
          `Decoded ${rendered.length} GIF frame(s) (${decoded.width}×${decoded.height}) · ${(decoded.totalDurationMs / 1000).toFixed(2)}s`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to decode GIF frames');
      } finally {
        setBusy(false);
      }
    },
    [setStatusText]
  );

  useEffect(() => {
    if (!initialFile) return;
    void decodeFile(initialFile);
    onClearInitialFile?.();
  }, [initialFile, decodeFile, onClearInitialFile]);

  const handleDownloadZip = () => {
    if (frames.length === 0) return;
    const zipBytes = createMediaZip(frames.map((f) => ({ path: f.filename, data: f.pngBytes })));
    triggerDownloadBytes(zipBytes, `${replaceExt(file?.name || 'gif', 'zip')}`, 'application/zip');
    setStatusText(`Downloaded ${frames.length} PNG frames in ZIP (${formatBytes(zipBytes.length)})`);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <MediaDropBar
        accept="image/gif,.gif"
        uploadLabel="Choose GIF"
        sampleLabel="Load Sample GIF"
        busy={busy}
        fileSummary={file ? `${file.name} · ${formatBytes(file.size)}` : null}
        onFiles={(list) => void decodeFile(list[0])}
        onLoadSample={() => void decodeFile(createSampleAnimatedGifFile())}
        onClear={() => {
          setFile(null);
          setFrames([]);
          setDims(null);
          setError(null);
        }}
      />

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      {dims && frames.length > 0 && (
        <div className="p-4 jk-surface flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono-jk text-xs flex flex-wrap gap-4">
            <span><strong>Dimensions:</strong> {dims.width}×{dims.height}</span>
            <span><strong>Frames:</strong> {frames.length}</span>
            <span><strong>Total Duration:</strong> {(dims.totalMs / 1000).toFixed(2)}s</span>
            <span><strong>Loops:</strong> {dims.loopCount === 0 ? 'Infinite' : dims.loopCount}</span>
          </div>
          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Package className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download All PNGs (ZIP)</span>
          </button>
        </div>
      )}

      <div data-testid="gif-frames-gallery" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {frames.map((frame) => (
          <div key={frame.index} className="p-3 jk-surface flex flex-col gap-2">
            <div className="bg-[var(--bg-subtle)] rounded border border-[var(--line)] p-1 flex items-center justify-center min-h-[96px]">
              {frame.previewUrl ? (
                <img src={frame.previewUrl} alt={frame.filename} className="max-h-32 object-contain" />
              ) : (
                <span className="font-mono-jk text-xs">Frame #{frame.index + 1}</span>
              )}
            </div>
            <div className="font-mono-jk text-[11px] flex items-center justify-between">
              <span className="font-bold">#{frame.index + 1}</span>
              <span className="text-[var(--ink-muted)]">{frame.delayMs} ms</span>
            </div>
            <button
              type="button"
              onClick={() => triggerDownloadBytes(frame.pngBytes, frame.filename, 'image/png')}
              className="w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Download className="w-3 h-3" aria-hidden="true" />
              <span>PNG ({formatBytes(frame.pngBytes.length)})</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

interface TimelineImageItem {
  id: string;
  name: string;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  previewUrl: string;
}

async function decodeImageToCanvas(file: File): Promise<TimelineImageItem> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode ${file.name}`));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 160;
    canvas.height = img.naturalHeight || 100;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.drawImage(img, 0, 0);
    return {
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      width: canvas.width,
      height: canvas.height,
      canvas,
      previewUrl: canvas.toDataURL('image/png')
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function GifMakerMediaTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [items, setItems] = useState<TimelineImageItem[]>([]);
  const [fps, setFps] = useState(6);
  const [targetWidth, setTargetWidth] = useState(320);
  const [repeat, setRepeat] = useState(0);
  const [maxColors, setMaxColors] = useState(128);
  const [gifResult, setGifResult] = useState<{ bytes: Uint8Array; previewUrl: string; width: number; height: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevUrlRef = useRef<string | null>(null);

  const addFiles = useCallback(async (files: File[]) => {
    setBusy(true);
    setError(null);
    const added: TimelineImageItem[] = [];
    for (const f of files) {
      try {
        if (f.type === 'image/gif' || f.name.toLowerCase().endsWith('.gif')) {
          const bytes = await readBlobBytes(f);
          const decoded = decodeGifToFrames(bytes);
          for (const frame of decoded.frames.slice(0, 24)) {
            const c = document.createElement('canvas');
            c.width = frame.width;
            c.height = frame.height;
            const ctx = c.getContext('2d');
            if (ctx) ctx.putImageData(new ImageData(new Uint8ClampedArray(frame.rgba), frame.width, frame.height), 0, 0);
            added.push({
              id: `${f.name}-${frame.index}-${Math.random().toString(36).slice(2, 6)}`,
              name: `${f.name}#${frame.index + 1}`,
              width: frame.width,
              height: frame.height,
              canvas: c,
              previewUrl: c.toDataURL('image/png')
            });
          }
        } else {
          added.push(await decodeImageToCanvas(f));
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : `Failed to load ${f.name}`);
      }
    }
    setItems((prev) => [...prev, ...added]);
    setBusy(false);
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    void addFiles([initialFile]);
    onClearInitialFile?.();
  }, [initialFile, addFiles, onClearInitialFile]);

  const loadSampleFrames = useCallback(() => {
    const colors = ['#ffd84d', '#6ee7b7', '#7fd8ff', '#ff6b5e'];
    const sampleItems: TimelineImageItem[] = colors.map((color, idx) => {
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 150;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#f4f0e8';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
        ctx.fillStyle = color;
        const bx = 24 + idx * 42;
        ctx.fillRect(bx, 42, 64, 64);
        ctx.strokeRect(bx, 42, 64, 64);
        ctx.fillStyle = '#111111';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(`FRAME ${idx + 1}`, 20, 28);
      }
      return {
        id: `sample-${idx}`,
        name: `sample_${idx + 1}.png`,
        width: c.width,
        height: c.height,
        canvas: c,
        previewUrl: c.toDataURL('image/png')
      };
    });
    setItems(sampleItems);
  }, []);

  const buildGif = useCallback(() => {
    if (items.length === 0) {
      setGifResult(null);
      return;
    }
    const w = Math.max(48, Math.min(800, targetWidth || items[0].width));
    const h = Math.max(32, Math.round((items[0].height * w) / Math.max(1, items[0].width)));
    const delayMs = Math.max(20, Math.round(1000 / Math.max(1, fps)));
    const frames = items.map((item) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        const scale = Math.min(w / item.width, h / item.height);
        const dw = Math.round(item.width * scale);
        const dh = Math.round(item.height * scale);
        ctx.drawImage(item.canvas, Math.round((w - dw) / 2), Math.round((h - dh) / 2), dw, dh);
      }
      const rgba = ctx ? ctx.getImageData(0, 0, w, h).data : new Uint8ClampedArray(w * h * 4);
      return { rgba, width: w, height: h, delayMs };
    });

    const bytes = encodeFramesToGif(frames, { repeat, maxColors });
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/gif' }));
    if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
    prevUrlRef.current = url;
    setGifResult({ bytes, previewUrl: url, width: w, height: h });
    setStatusText(`Encoded ${frames.length}-frame GIF (${w}×${h}, ${fps} fps) · ${formatBytes(bytes.length)}`);
  }, [items, fps, targetWidth, repeat, maxColors, setStatusText]);

  useEffect(() => {
    buildGif();
  }, [buildGif]);

  const moveItem = (idx: number, dir: -1 | 1) => {
    setItems((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.splice(target, 0, picked);
      return copy;
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <MediaDropBar
        accept="image/*"
        multiple
        uploadLabel={`Add Images (${items.length})`}
        sampleLabel="Load Sample Frames"
        busy={busy}
        fileSummary={items.length > 0 ? `${items.length} frame(s)` : null}
        onFiles={(list) => void addFiles(list)}
        onLoadSample={loadSampleFrames}
        onClear={() => {
          setItems([]);
          setGifResult(null);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>FPS:</span>
          <input
            type="number"
            min={1}
            max={30}
            value={fps}
            onChange={(e) => setFps(Math.max(1, Math.min(30, Number(e.target.value) || 6)))}
            className="jk-input py-1 px-2 text-xs w-16 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Width (px):</span>
          <input
            type="number"
            min={48}
            max={800}
            value={targetWidth}
            onChange={(e) => setTargetWidth(Math.max(48, Math.min(800, Number(e.target.value) || 320)))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Loop:</span>
          <select value={repeat} onChange={(e) => setRepeat(Number(e.target.value))} className="jk-select py-1 text-xs">
            <option value={0}>Forever</option>
            <option value={-1}>Once</option>
            <option value={3}>3x</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Colors:</span>
          <select value={maxColors} onChange={(e) => setMaxColors(Number(e.target.value))} className="jk-select py-1 text-xs">
            <option value={256}>256</option>
            <option value={128}>128</option>
            <option value={64}>64</option>
            <option value={32}>32</option>
          </select>
        </label>

        {gifResult && (
          <button
            type="button"
            onClick={() => triggerDownloadBytes(gifResult.bytes, 'animated.gif', 'image/gif')}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download GIF ({formatBytes(gifResult.bytes.length)})</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error}
        </div>
      )}

      <div data-testid="gif-maker-media-result" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <div className="font-mono-jk text-xs font-bold uppercase">Frame Timeline ({items.length})</div>
          {items.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
              Add multiple images or click Load Sample Frames to compose an animated GIF.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto jk-scroll-area">
              {items.map((item, idx) => (
                <div key={item.id} className="flex items-center gap-2 p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
                  <img src={item.previewUrl} alt={item.name} className="w-12 h-10 object-contain rounded border border-[var(--line)] bg-white" />
                  <div className="min-w-0 flex-1 font-mono-jk text-xs">
                    <div className="font-bold truncate">#{idx + 1} · {item.name}</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">{item.width}×{item.height}</div>
                  </div>
                  <button type="button" onClick={() => moveItem(idx, -1)} aria-label="Move up" className="p-1 jk-tactile-sm bg-[var(--surface)] rounded cursor-pointer">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => moveItem(idx, 1)} aria-label="Move down" className="p-1 jk-tactile-sm bg-[var(--surface)] rounded cursor-pointer">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== item.id))} aria-label="Remove frame" className="p-1 jk-tactile-sm bg-[var(--accent-danger)] text-[#111111] rounded cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="jk-surface p-4 flex flex-col items-center justify-center min-h-[260px] gap-3">
          {gifResult ? (
            <>
              <img src={gifResult.previewUrl} alt="Animated GIF preview" className="max-h-64 rounded border border-[var(--line-strong)]" />
              <div className="font-mono-jk text-xs text-[var(--ink-muted)]">
                {gifResult.width}×{gifResult.height} · {items.length} frames · {formatBytes(gifResult.bytes.length)}
              </div>
            </>
          ) : (
            <div className="font-mono-jk text-xs text-[var(--ink-muted)]">GIF preview appears here</div>
          )}
        </div>
      </div>
    </div>
  );
}

export function VideoToGifTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const { videoState, loading, error, loadFile, loadSampleVideo, clear } = useVideoFileState(
    initialFile,
    onClearInitialFile
  );
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(1.2);
  const [fps, setFps] = useState(8);
  const [targetWidth, setTargetWidth] = useState(320);
  const [maxColors, setMaxColors] = useState(128);
  const [busy, setBusy] = useState(false);
  const [gifOut, setGifOut] = useState<{ bytes: Uint8Array; previewUrl: string; width: number; height: number; frameCount: number } | null>(null);
  const [convError, setConvError] = useState<string | null>(null);

  useEffect(() => {
    if (!videoState) return;
    setStartSec(0);
    setEndSec(Number(Math.min(5, Math.max(0.5, videoState.duration)).toFixed(2)));
    setTargetWidth(Math.min(480, videoState.width || 320));
    setGifOut(null);
  }, [videoState]);

  const handleConvert = async () => {
    if (!videoState) return;
    setBusy(true);
    setConvError(null);
    try {
      const res = await convertVideoToGif(videoState.file, {
        startSec,
        endSec,
        fps,
        targetWidth,
        maxColors
      });
      const url = URL.createObjectURL(new Blob([new Uint8Array(res.bytes)], { type: 'image/gif' }));
      setGifOut((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return { bytes: res.bytes, previewUrl: url, width: res.width, height: res.height, frameCount: res.frameCount };
      });
      setStatusText(`Converted ${res.frameCount} frames to GIF (${res.width}×${res.height}) · ${formatBytes(res.bytes.length)}`);
    } catch (err) {
      setConvError(err instanceof Error ? err.message : 'Failed to convert video to GIF');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <MediaDropBar
        accept="video/*,.mp4,.webm,.mov"
        uploadLabel="Choose Video"
        sampleLabel="Load Sample Video"
        busy={loading || busy}
        fileSummary={videoState ? `${videoState.file.name} · ${videoState.width}×${videoState.height} · ${videoState.duration.toFixed(2)}s` : null}
        onFiles={(list) => void loadFile(list[0])}
        onLoadSample={() => void loadSampleVideo()}
        onClear={() => {
          clear();
          setGifOut(null);
        }}
      />

      {(error || convError) && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error || convError}
        </div>
      )}

      {videoState && (
        <>
          <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Start (s):</span>
              <input type="number" min={0} step={0.1} value={startSec} onChange={(e) => setStartSec(Math.max(0, Number(e.target.value) || 0))} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>End (s):</span>
              <input type="number" min={0.1} step={0.1} value={endSec} onChange={(e) => setEndSec(Math.max(0.1, Number(e.target.value) || 1))} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>FPS:</span>
              <input type="number" min={2} max={20} value={fps} onChange={(e) => setFps(Math.max(2, Math.min(20, Number(e.target.value) || 8)))} className="jk-input py-1 px-2 text-xs w-16 font-mono-jk" />
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Width (px):</span>
              <input type="number" min={64} max={800} value={targetWidth} onChange={(e) => setTargetWidth(Math.max(64, Math.min(800, Number(e.target.value) || 320)))} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Colors:</span>
              <select value={maxColors} onChange={(e) => setMaxColors(Number(e.target.value))} className="jk-select py-1 text-xs">
                <option value={256}>256</option>
                <option value={128}>128</option>
                <option value={64}>64</option>
              </select>
            </label>

            <button
              type="button"
              disabled={busy || !videoState.playable}
              onClick={() => void handleConvert()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{busy ? 'Encoding GIF...' : 'Convert to GIF'}</span>
            </button>

            {gifOut && (
              <button
                type="button"
                onClick={() => triggerDownloadBytes(gifOut.bytes, replaceExt(videoState.file.name, 'gif'), 'image/gif')}
                className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download GIF ({formatBytes(gifOut.bytes.length)})</span>
              </button>
            )}
          </div>

          <div data-testid="video-to-gif-result" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="jk-surface p-4 space-y-2">
              <div className="font-mono-jk text-xs font-bold uppercase">Source Video</div>
              <video src={videoState.previewUrl} controls muted className="w-full max-h-64 rounded border border-[var(--line)] bg-black" />
            </div>
            <div className="jk-surface p-4 flex flex-col items-center justify-center min-h-[220px] gap-2">
              {gifOut ? (
                <>
                  <img src={gifOut.previewUrl} alt="Converted GIF" className="max-h-60 rounded border border-[var(--line-strong)]" />
                  <div className="font-mono-jk text-xs">
                    {gifOut.width}×{gifOut.height} · {gifOut.frameCount} frames · {formatBytes(gifOut.bytes.length)}
                  </div>
                </>
              ) : (
                <div className="font-mono-jk text-xs text-[var(--ink-muted)]">
                  Click "Convert to GIF" to extract frames and encode an animated GIF.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
