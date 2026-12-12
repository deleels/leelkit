import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Film, Trash2 } from 'lucide-react';
import {
  createImagesZip,
  decodeGifFrames,
  encodeAnimatedGif,
  formatBytes
} from '../../engines/image-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  CHECKERBOARD_STYLE,
  ImageDropBar,
  triggerDownloadBytes,
  useMultiImageState,
  useSingleImageState
} from './m8-1-shared';

export function GifMakerTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const { items, error, addFiles, loadSampleSet, removeItem, moveItem, clear } = useMultiImageState(
    initialFile,
    onClearInitialFile
  );
  const [delayMs, setDelayMs] = useState(300);
  const [repeat, setRepeat] = useState(0);
  const [maxColors, setMaxColors] = useState(128);
  const [gifResult, setGifResult] = useState<{ bytes: Uint8Array; previewUrl: string; width: number; height: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const buildGif = useCallback(async () => {
    if (items.length === 0) {
      setGifResult(null);
      return;
    }
    setBusy(true);
    try {
      const targetW = items[0].width;
      const targetH = items[0].height;
      const frames = items.map((item) => {
        const c = document.createElement('canvas');
        c.width = targetW;
        c.height = targetH;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetW, targetH);
          const scale = Math.min(targetW / item.width, targetH / item.height);
          const dw = Math.round(item.width * scale);
          const dh = Math.round(item.height * scale);
          ctx.drawImage(item.canvas, Math.round((targetW - dw) / 2), Math.round((targetH - dh) / 2), dw, dh);
        }
        const rgba = ctx ? ctx.getImageData(0, 0, targetW, targetH).data : new Uint8ClampedArray(targetW * targetH * 4);
        return { rgba, width: targetW, height: targetH, delayMs };
      });
      const bytes = encodeAnimatedGif(frames, { repeat, maxColors });
      const blob = new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
      const previewUrl = URL.createObjectURL(blob);
      setGifResult((prev) => {
        if (prev?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(prev.previewUrl);
        return { bytes, previewUrl, width: targetW, height: targetH };
      });
      setStatusText(`Encoded ${frames.length}-frame GIF (${targetW}×${targetH}) · ${formatBytes(bytes.length)}`);
    } finally {
      setBusy(false);
    }
  }, [items, delayMs, repeat, maxColors, setStatusText]);

  useEffect(() => {
    void buildGif();
  }, [buildGif]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <ImageDropBar
        multiple
        onFiles={(files) => void addFiles(files)}
        onLoadSample={() => void loadSampleSet(3)}
        sampleLabel="Load Sample Image"
        uploadLabel={`Add Frames (${items.length})`}
        fileSummary={items.length > 0 ? `${items.length} frame(s)` : null}
        onClear={() => {
          clear();
          setGifResult(null);
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Delay (ms):</span>
          <input
            type="number"
            aria-label="Frame delay ms"
            min={20}
            max={5000}
            step={50}
            value={delayMs}
            onChange={(e) => setDelayMs(Math.max(20, Number(e.target.value) || 200))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Loop:</span>
          <select
            aria-label="Loop count"
            value={repeat}
            onChange={(e) => setRepeat(Number(e.target.value))}
            className="jk-select py-1 text-xs"
          >
            <option value={0}>Forever</option>
            <option value={-1}>Play once</option>
            <option value={3}>3 times</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Colors:</span>
          <select
            aria-label="GIF palette colors"
            value={maxColors}
            onChange={(e) => setMaxColors(Number(e.target.value))}
            className="jk-select py-1 text-xs"
          >
            <option value={256}>256</option>
            <option value={128}>128</option>
            <option value={64}>64</option>
            <option value={32}>32</option>
          </select>
        </label>

        <button
          type="button"
          disabled={items.length === 0 || busy}
          onClick={() => void buildGif()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Film className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Encoding...' : 'Rebuild GIF'}</span>
        </button>

        {gifResult && (
          <button
            type="button"
            onClick={() => triggerDownloadBytes(gifResult.bytes, 'animated.gif', 'image/gif')}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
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

      <div data-testid="gif-maker-result" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <div className="font-mono-jk text-xs font-bold uppercase">Frames ({items.length})</div>
          {items.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
              Add multiple images or click Load Sample Image to compose an animated GIF.
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto jk-scroll-area">
              {items.map((item, idx) => (
                <div key={item.id} className="flex items-center gap-2 p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
                  <img src={item.previewUrl} alt={item.file.name} className="w-12 h-10 object-contain rounded border border-[var(--line)] bg-white" />
                  <div className="min-w-0 flex-1 font-mono-jk text-xs">
                    <div className="font-bold truncate">#{idx + 1} · {item.file.name}</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">{item.width}×{item.height}</div>
                  </div>
                  <button type="button" onClick={() => moveItem(idx, -1)} disabled={idx === 0} aria-label="Move frame up" className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-35" style={{ borderRadius: '4px' }}>
                    <ArrowUp className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => moveItem(idx, 1)} disabled={idx === items.length - 1} aria-label="Move frame down" className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-35" style={{ borderRadius: '4px' }}>
                    <ArrowDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => removeItem(item.id)} aria-label="Remove frame" className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={{ borderRadius: '4px' }}>
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="jk-surface p-4 space-y-2">
          <div className="font-mono-jk text-xs font-bold uppercase">Animated GIF Preview</div>
          <div className="min-h-[240px] flex items-center justify-center rounded border border-[var(--line-strong)] p-2" style={CHECKERBOARD_STYLE}>
            {gifResult ? (
              <img src={gifResult.previewUrl} alt="Animated GIF preview" className="max-h-64 max-w-full object-contain" />
            ) : (
              <span className="text-xs text-[#4a4740]">Animated GIF preview renders here</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function GifToPngTool({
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
  const [frames, setFrames] = useState<Array<{ index: number; delayMs: number; width: number; height: number; bytes: Uint8Array; previewUrl: string }>>([]);
  const [extractErr, setExtractErr] = useState<string | null>(null);

  useEffect(() => {
    if (!image) {
      setFrames([]);
      setExtractErr(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        setExtractErr(null);
        const decoded = decodeGifFrames(image.bytes);
        const out: Array<{ index: number; delayMs: number; width: number; height: number; bytes: Uint8Array; previewUrl: string }> = [];
        for (const f of decoded.frames) {
          const c = document.createElement('canvas');
          c.width = f.width;
          c.height = f.height;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.putImageData(new ImageData(new Uint8ClampedArray(f.rgba), f.width, f.height), 0, 0);
          }
          const blob = await new Promise<Blob>((resolve) => c.toBlob((b) => resolve(b ?? new Blob()), 'image/png'));
          const bytes = new Uint8Array(await blob.arrayBuffer());
          out.push({
            index: f.index,
            delayMs: f.delayMs,
            width: f.width,
            height: f.height,
            bytes,
            previewUrl: c.toDataURL('image/png')
          });
        }
        if (!active) return;
        setFrames(out);
        setStatusText(`Extracted ${out.length} PNG frame(s) from ${image.file.name}`);
      } catch (err) {
        if (!active) return;
        setFrames([]);
        setExtractErr(err instanceof Error ? err.message : 'Please select a valid GIF file');
      }
    })();

    return () => {
      active = false;
    };
  }, [image, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <ImageDropBar
        accept=".gif,image/gif"
        onFiles={(files) => {
          if (files[0]) void loadFile(files[0]);
        }}
        onLoadSample={() => void loadSample('gif')}
        fileSummary={image ? `${image.file.name} · ${frames.length} frame(s)` : null}
        onClear={() => {
          clear();
          setFrames([]);
        }}
      />

      {frames.length > 0 && (
        <div className="p-3.5 jk-surface flex items-center justify-between">
          <span className="font-mono-jk text-xs font-bold">
            Decoded {frames.length} frame(s) ({frames[0].width}×{frames[0].height})
          </span>
          <button
            type="button"
            onClick={() =>
              triggerDownloadBytes(
                createImagesZip(
                  frames.map((f) => ({
                    path: `frame-${String(f.index + 1).padStart(3, '0')}.png`,
                    data: f.bytes
                  }))
                ),
                'gif-frames.zip',
                'application/zip'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download All PNGs (ZIP)</span>
          </button>
        </div>
      )}

      {(error || extractErr) && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error || extractErr}
        </div>
      )}

      <div data-testid="gif-frames-grid" className="jk-surface p-4">
        {frames.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {frames.map((f) => (
              <div key={f.index} className="p-2.5 bg-[var(--bg-subtle)] rounded border border-[var(--line)] space-y-2">
                <div className="h-28 flex items-center justify-center rounded border border-[var(--line)] p-1" style={CHECKERBOARD_STYLE}>
                  <img src={f.previewUrl} alt={`Frame ${f.index + 1}`} className="max-h-24 max-w-full object-contain" />
                </div>
                <div className="flex items-center justify-between font-mono-jk text-[11px]">
                  <span className="font-bold">#{f.index + 1} · {f.delayMs}ms</span>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownloadBytes(f.bytes, `frame-${String(f.index + 1).padStart(3, '0')}.png`, 'image/png')
                    }
                    className="px-2 py-0.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer font-bold"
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
            Upload an animated GIF or click Load Sample Image to extract every frame as PNG.
          </div>
        )}
      </div>
    </div>
  );
}
