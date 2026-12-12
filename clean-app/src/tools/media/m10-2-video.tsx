import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Copy, Crop, Download, Film, Gauge, Grid, Image as ImageIcon,
  Info, Maximize2, Package, RefreshCw, RotateCw, Scissors, VolumeX
} from 'lucide-react';
import {
  buildContactSheetFromFrames, computeVideoCropRect, computeVideoOutputSize,
  createMediaZip, extractVideoFrames, formatBytes, formatTimecode,
  processVideoWithCanvas, selectSupportedRecorderMime,
  type ExtractedVideoFrame, type Mp4BoxNode, type ProcessedVideoResult,
  type VideoCropRect, type VideoProcessOptions
} from '../../engines/video-gif';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  MediaDropBar, replaceExt, triggerDownloadBlob, triggerDownloadBytes,
  useVideoFileState, type LoadedVideoState
} from './m10-2-shared';

interface VideoToolProps {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}
type VideoTransformMode = 'trim' | 'crop' | 'resize' | 'rotate' | 'speed' | 'mute' | 'compress' | 'converter';
const VIDEO_ACCEPT = 'video/*,.mp4,.webm,.mov,.m4v,.mkv,.ogv';
const BTN_CHIP = 'px-2.5 py-1 text-xs font-bold jk-tactile-sm rounded cursor-pointer';

function NumField({
  label, value, min, max, step = 1, widthClass = 'w-20', onChange
}: {
  label: string; value: number; min?: number; max?: number; step?: number; widthClass?: string; onChange: (n: number) => void;
}) {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs font-bold">
      <span>{label}</span>
      <input
        type="number" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`jk-input py-1 px-2 text-xs ${widthClass} font-mono-jk`}
      />
    </label>
  );
}

function useProcessedVideoRunner(videoState: LoadedVideoState | null, slug: string) {
  const { setStatusText } = useToolShell();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(ProcessedVideoResult & { previewUrl: string }) | null>(null);
  const prevUrlRef = useRef<string | null>(null);

  const clearResult = useCallback(() => {
    if (prevUrlRef.current) { URL.revokeObjectURL(prevUrlRef.current); prevUrlRef.current = null; }
    setResult(null); setError(null); setProgress(0);
  }, []);

  useEffect(() => { clearResult(); }, [videoState, clearResult]);
  useEffect(() => () => { if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current); }, []);

  const run = useCallback(async (options: VideoProcessOptions) => {
    if (!videoState) return;
    setBusy(true); setError(null); setProgress(0);
    try {
      const out = await processVideoWithCanvas(videoState.file, options, setProgress);
      const url = URL.createObjectURL(out.blob);
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
      prevUrlRef.current = url;
      setResult({ ...out, previewUrl: url });
      setStatusText(`${slug}: ${out.width}×${out.height} · ${out.durationSec.toFixed(2)}s · ${formatBytes(out.bytes.length)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video processing failed');
    } finally {
      setBusy(false);
    }
  }, [videoState, slug, setStatusText]);

  return { busy, progress, error, result, run, clearResult };
}

function VideoSummaryStrip({ videoState }: { videoState: LoadedVideoState }) {
  return (
    <div className="p-3 jk-surface flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono-jk text-xs">
      <span><strong>Container:</strong> {videoState.inspection.container}</span>
      <span><strong>Resolution:</strong> {videoState.width}×{videoState.height}</span>
      <span><strong>Aspect:</strong> {videoState.aspectRatio}</span>
      <span><strong>Duration:</strong> {videoState.duration.toFixed(2)}s</span>
      <span><strong>Size:</strong> {formatBytes(videoState.file.size)}</span>
      {!videoState.playable && (
        <span className="px-2 py-0.5 bg-[var(--accent-primary)] text-[#111111] font-bold rounded border border-[var(--line-strong)]">
          Header-only / non-playable in browser
        </span>
      )}
    </div>
  );
}

function VideoTransformWorkspace({
  mode, actionLabel, actionIcon, testId, initialFile, onClearInitialFile
}: VideoToolProps & { mode: VideoTransformMode; actionLabel: string; actionIcon: ReactNode; testId: string }) {
  const { videoState, loading, error, loadFile, loadSampleVideo, clear } = useVideoFileState(initialFile, onClearInitialFile);
  const runner = useProcessedVideoRunner(videoState, mode);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(1.2);
  const [cropRect, setCropRect] = useState<VideoCropRect>({ x: 0, y: 0, width: 320, height: 180 });
  const [targetWidth, setTargetWidth] = useState(320);
  const [targetHeight, setTargetHeight] = useState(180);
  const [keepAspect, setKeepAspect] = useState(true);
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(90);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [speed, setSpeed] = useState(1.5);
  const [kbps, setKbps] = useState(600);
  const [fps, setFps] = useState(24);
  const [format, setFormat] = useState<'auto' | 'webm' | 'webm-vp9' | 'webm-vp8' | 'mp4'>('auto');

  useEffect(() => {
    if (!videoState) return;
    setStartSec(0);
    setEndSec(Number(Math.max(0.2, videoState.duration).toFixed(2)));
    setCropRect({ x: 0, y: 0, width: videoState.width, height: videoState.height });
    setTargetWidth(videoState.width);
    setTargetHeight(videoState.height);
  }, [videoState]);

  const mimeSelection = useMemo(() => selectSupportedRecorderMime(format), [format]);
  const projectedSize = useMemo(() => {
    if (!videoState) return { width: 0, height: 0 };
    return computeVideoOutputSize(videoState.width, videoState.height, {
      crop: mode === 'crop' ? cropRect : null,
      targetWidth: mode === 'resize' || mode === 'compress' ? targetWidth : null,
      targetHeight: mode === 'resize' && !keepAspect ? targetHeight : null,
      keepAspect,
      rotateDeg: mode === 'rotate' ? rotateDeg : 0
    });
  }, [videoState, mode, cropRect, targetWidth, targetHeight, keepAspect, rotateDeg]);

  const applyCropAspect = (rw: number, rh: number) => {
    if (!videoState) return;
    const sw = videoState.width, sh = videoState.height;
    let w = sw, h = Math.round((w * rh) / rw);
    if (h > sh) { h = sh; w = Math.round((h * rw) / rh); }
    setCropRect(computeVideoCropRect(sw, sh, { x: Math.round((sw - w) / 2), y: Math.round((sh - h) / 2), width: w, height: h }));
  };

  const handleRun = () => {
    if (!videoState) return;
    const opts: VideoProcessOptions = {};
    if (mode === 'trim') Object.assign(opts, { startSec, endSec });
    else if (mode === 'crop') opts.crop = cropRect;
    else if (mode === 'resize') Object.assign(opts, { targetWidth, targetHeight: keepAspect ? null : targetHeight, keepAspect });
    else if (mode === 'rotate') Object.assign(opts, { rotateDeg, flipH, flipV });
    else if (mode === 'speed') Object.assign(opts, { speed, fps });
    else if (mode === 'mute') Object.assign(opts, { mute: true, format });
    else if (mode === 'compress') Object.assign(opts, { videoBitsPerSecond: kbps * 1000, targetWidth, fps });
    else if (mode === 'converter') Object.assign(opts, { format, videoBitsPerSecond: kbps * 1000, fps });
    void runner.run(opts);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <MediaDropBar
        accept={VIDEO_ACCEPT} uploadLabel="Choose Video" sampleLabel="Load Sample Video" busy={loading || runner.busy}
        fileSummary={videoState ? `${videoState.file.name} · ${videoState.width}×${videoState.height}` : null}
        onFiles={(list) => void loadFile(list[0])} onLoadSample={() => void loadSampleVideo()}
        onClear={() => { clear(); runner.clearResult(); }}
      />
      {(error || runner.error) && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">
          {error || runner.error}
        </div>
      )}
      {videoState && (
        <>
          <VideoSummaryStrip videoState={videoState} />
          <div className="p-4 jk-surface space-y-3">
            {mode === 'trim' && (
              <div className="flex flex-wrap items-center gap-4">
                <NumField label="Start (s):" value={startSec} min={0} max={Math.max(0, endSec - 0.1)} step={0.1} widthClass="w-24" onChange={(n) => setStartSec(Math.max(0, n || 0))} />
                <NumField label="End (s):" value={endSec} min={startSec + 0.1} max={videoState.duration} step={0.1} widthClass="w-24" onChange={(n) => setEndSec(Math.min(videoState.duration, Math.max(startSec + 0.1, n || 0.2)))} />
                <span className="font-mono-jk text-xs text-[var(--ink-muted)]">Clip: {Math.max(0.1, endSec - startSec).toFixed(2)}s</span>
              </div>
            )}

            {mode === 'crop' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold">Presets:</span>
                  <button type="button" onClick={() => setCropRect({ x: 0, y: 0, width: videoState.width, height: videoState.height })} className={`${BTN_CHIP} bg-[var(--bg-subtle)]`}>Full</button>
                  {([[16, 9], [1, 1], [9, 16], [4, 3]] as const).map(([rw, rh]) => (
                    <button key={`${rw}:${rh}`} type="button" onClick={() => applyCropAspect(rw, rh)} className={`${BTN_CHIP} bg-[var(--bg-subtle)]`}>{rw}:{rh}</button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {(['x', 'y', 'width', 'height'] as const).map((key) => (
                    <NumField
                      key={key} label={`${key.toUpperCase()}:`} value={cropRect[key]}
                      min={key === 'width' || key === 'height' ? 16 : 0}
                      onChange={(n) => setCropRect((p) => computeVideoCropRect(videoState.width, videoState.height, { ...p, [key]: n || 0 }))}
                    />
                  ))}
                  <span className="font-mono-jk text-xs text-[var(--ink-muted)]">Output: {projectedSize.width}×{projectedSize.height}</span>
                </div>
              </div>
            )}

            {mode === 'resize' && (
              <div className="flex flex-wrap items-center gap-3">
                {[1280, 854, 640, 480, 320].map((w) => (
                  <button key={w} type="button" onClick={() => setTargetWidth(w)} className={`${BTN_CHIP} ${targetWidth === w ? 'bg-[var(--accent-info)] text-[#111111]' : 'bg-[var(--bg-subtle)]'}`}>{w}w</button>
                ))}
                <NumField label="Width:" value={targetWidth} min={32} max={3840} onChange={(n) => setTargetWidth(Math.max(32, n || 320))} />
                {!keepAspect && <NumField label="Height:" value={targetHeight} min={32} max={2160} onChange={(n) => setTargetHeight(Math.max(32, n || 180))} />}
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={keepAspect} onChange={(e) => setKeepAspect(e.target.checked)} /><span>Keep aspect</span></label>
                <span className="font-mono-jk text-xs text-[var(--ink-muted)]">Output: {projectedSize.width}×{projectedSize.height}</span>
              </div>
            )}

            {mode === 'rotate' && (
              <div className="flex flex-wrap items-center gap-3">
                {([0, 90, 180, 270] as const).map((deg) => (
                  <button key={deg} type="button" onClick={() => setRotateDeg(deg)} className={`${BTN_CHIP} ${rotateDeg === deg ? 'bg-[var(--accent-info)] text-[#111111]' : 'bg-[var(--bg-subtle)]'}`}>{deg}°</button>
                ))}
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} /><span>Flip Horizontal</span></label>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} /><span>Flip Vertical</span></label>
                <span className="font-mono-jk text-xs text-[var(--ink-muted)]">Output: {projectedSize.width}×{projectedSize.height}</span>
              </div>
            )}

            {mode === 'speed' && (
              <div className="flex flex-wrap items-center gap-3">
                {[0.5, 0.75, 1.25, 1.5, 2, 3].map((spd) => (
                  <button key={spd} type="button" onClick={() => setSpeed(spd)} className={`${BTN_CHIP} ${speed === spd ? 'bg-[var(--accent-info)] text-[#111111]' : 'bg-[var(--bg-subtle)]'}`}>{spd}×</button>
                ))}
                <NumField label="Custom:" value={speed} min={0.25} max={4} step={0.05} onChange={(n) => setSpeed(Math.max(0.25, Math.min(4, n || 1)))} />
                <span className="font-mono-jk text-xs text-[var(--ink-muted)]">Est. duration: {(videoState.duration / speed).toFixed(2)}s</span>
              </div>
            )}

            {mode === 'mute' && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-bold">Removes audio tracks locally via silent canvas stream capture.</span>
                <label className="inline-flex items-center gap-1.5 font-bold">
                  <span>Container:</span>
                  <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="jk-select py-1 text-xs">
                    <option value="auto">Auto ({mimeSelection.label})</option>
                    <option value="webm">WebM</option>
                    <option value="mp4">MP4 (if supported)</option>
                  </select>
                </label>
              </div>
            )}

            {(mode === 'compress' || mode === 'converter') && (
              <div className="flex flex-wrap items-center gap-4">
                {mode === 'converter' && (
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                    <span>Format:</span>
                    <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="jk-select py-1 text-xs">
                      <option value="auto">Auto (Best Supported)</option>
                      <option value="webm-vp9">WebM (VP9)</option>
                      <option value="webm-vp8">WebM (VP8)</option>
                      <option value="mp4">MP4 (H.264 if supported)</option>
                    </select>
                  </label>
                )}
                <NumField label="Bitrate (kbps):" value={kbps} min={150} max={8000} step={100} widthClass="w-24" onChange={(n) => setKbps(Math.max(150, Math.min(8000, n || 600)))} />
                {mode === 'compress' && <NumField label="Max Width:" value={targetWidth} min={120} max={1920} step={10} onChange={(n) => setTargetWidth(Math.max(120, n || 320))} />}
                <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                  <span>FPS:</span>
                  <select value={fps} onChange={(e) => setFps(Number(e.target.value))} className="jk-select py-1 text-xs">
                    <option value={15}>15</option><option value={24}>24</option><option value={30}>30</option>
                  </select>
                </label>
                {mode === 'converter' && (
                  <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
                    Encoder: {mimeSelection.label}{mimeSelection.fallbackUsed ? ' (browser fell back to WebM)' : ''}
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="button" disabled={runner.busy || !videoState.playable} onClick={handleRun} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm rounded cursor-pointer disabled:opacity-50">
                {actionIcon}<span>{runner.busy ? `Processing ${runner.progress}%...` : actionLabel}</span>
              </button>
              {runner.result && (
                <button type="button" onClick={() => triggerDownloadBlob(runner.result!.blob, replaceExt(`${mode}-${videoState.file.name}`, runner.result!.extension))} className="ms-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm rounded cursor-pointer">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download {runner.result.extension.toUpperCase()} ({formatBytes(runner.result.bytes.length)})</span>
                </button>
              )}
            </div>
          </div>

          <div data-testid={testId} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="jk-surface p-4 space-y-2">
              <div className="font-mono-jk text-xs font-bold uppercase">Source Video</div>
              {videoState.playable ? (
                <video src={videoState.previewUrl} controls muted className="w-full max-h-64 rounded border border-[var(--line)] bg-black" />
              ) : (
                <div className="p-6 text-center font-mono-jk text-xs text-[var(--ink-muted)] bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
                  No playable media stream in this file. Load a playable video to process frames.
                </div>
              )}
            </div>
            <div className="jk-surface p-4 space-y-2 flex flex-col justify-center min-h-[220px]">
              <div className="font-mono-jk text-xs font-bold uppercase">Processed Output</div>
              {runner.result ? (
                <>
                  <video src={runner.result.previewUrl} controls className="w-full max-h-64 rounded border border-[var(--line-strong)] bg-black" />
                  <div className="font-mono-jk text-xs text-[var(--ink-muted)] flex flex-wrap gap-3">
                    <span>{runner.result.width}×{runner.result.height}</span>
                    <span>{runner.result.durationSec.toFixed(2)}s</span>
                    <span>{runner.result.mime}</span>
                    <span>{formatBytes(runner.result.bytes.length)} ({Math.round((runner.result.bytes.length / Math.max(1, runner.result.originalBytes)) * 100)}%)</span>
                  </div>
                </>
              ) : (
                <div className="p-6 text-center font-mono-jk text-xs text-[var(--ink-muted)]">Click "{actionLabel}" to render the output video locally.</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function BoxTreeList({ boxes, depth = 0 }: { boxes: readonly Mp4BoxNode[]; depth?: number }) {
  return (
    <ul className="space-y-1 font-mono-jk text-xs" style={{ paddingInlineStart: depth > 0 ? '1rem' : 0 }}>
      {boxes.map((b, i) => (
        <li key={`${b.type}-${b.offset}-${i}`}>
          <div className="flex items-center gap-2 py-0.5 px-2 rounded bg-[var(--bg-subtle)] border border-[var(--line)]">
            <span className="font-extrabold">{b.type}</span>
            <span className="text-[var(--ink-muted)]">@ 0x{b.offset.toString(16)}</span>
            <span className="ms-auto">{formatBytes(b.size)}</span>
          </div>
          {b.children && b.children.length > 0 && <BoxTreeList boxes={b.children} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  );
}

export function VideoInspectorTool({ initialFile, onClearInitialFile }: VideoToolProps) {
  const { setStatusText } = useToolShell();
  const { videoState, loading, error, loadFile, loadSampleVideo, loadSampleHeader, clear } = useVideoFileState(initialFile, onClearInitialFile);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!videoState) return;
    setStatusText(`Inspected ${videoState.inspection.container} · ${videoState.width}×${videoState.height} · ${videoState.inspection.tracks.length} track(s)`);
  }, [videoState, setStatusText]);

  const handleCopyJson = async () => {
    if (!videoState) return;
    await navigator.clipboard?.writeText(JSON.stringify(videoState.inspection, null, 2)).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <MediaDropBar
        accept={VIDEO_ACCEPT} uploadLabel="Choose Video" sampleLabel="Load Sample Video" secondarySampleLabel="Load Sample MP4"
        busy={loading} fileSummary={videoState ? `${videoState.file.name} · ${videoState.inspection.container}` : null}
        onFiles={(list) => void loadFile(list[0])} onLoadSample={() => void loadSampleVideo()} onLoadSecondarySample={() => void loadSampleHeader('mp4')} onClear={clear}
      />
      {error && <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">{error}</div>}
      {videoState && (
        <div data-testid="video-inspector-result" className="space-y-4">
          <div className="p-4 jk-surface space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 font-extrabold text-sm"><Info className="w-4 h-4" aria-hidden="true" /><span>Container & Stream Metadata</span></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void loadSampleHeader('webm')} className={`${BTN_CHIP} bg-[var(--bg-subtle)]`}>Sample WebM</button>
                <button type="button" onClick={() => void handleCopyJson()} className={`${BTN_CHIP} inline-flex items-center gap-1 bg-[var(--accent-primary)] text-[#111111]`}>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" /><span>{copied ? 'Copied!' : 'Copy JSON'}</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-jk text-xs">
              {[
                ['Container', videoState.inspection.container],
                ['Resolution', `${videoState.width}×${videoState.height} (${videoState.aspectRatio})`],
                ['Duration & Bitrate', `${videoState.duration.toFixed(2)}s · ${videoState.bitrateKbps} kbps`],
                ['Codecs', videoState.inspection.codecs.join(', ') || videoState.inspection.mime]
              ].map(([k, v]) => (
                <div key={k} className="p-2.5 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
                  <div className="text-[10px] text-[var(--ink-muted)] uppercase">{k}</div>
                  <div className="font-bold truncate">{v}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 jk-surface space-y-3">
              <div className="font-mono-jk text-xs font-bold uppercase">Tracks ({videoState.inspection.tracks.length})</div>
              {videoState.inspection.tracks.length === 0 ? (
                <div className="text-xs text-[var(--ink-muted)]">No track entries found in container header.</div>
              ) : (
                <div className="space-y-2">
                  {videoState.inspection.tracks.map((tr) => (
                    <div key={tr.id} className="p-2.5 bg-[var(--bg-subtle)] rounded border border-[var(--line)] font-mono-jk text-xs flex flex-wrap gap-3">
                      <span className="font-extrabold uppercase">#{tr.id} {tr.kind}</span><span>Codec: {tr.codec}</span>
                      {tr.width && tr.height ? <span>{tr.width}×{tr.height}</span> : null}
                      {tr.sampleRate ? <span>{tr.sampleRate} Hz ({tr.channels ?? 1}ch)</span> : null}
                      {tr.language ? <span>Lang: {tr.language}</span> : null}
                    </div>
                  ))}
                </div>
              )}
              {videoState.inspection.notes.length > 0 && (
                <ul className="list-disc ps-4 text-xs text-[var(--ink-muted)] space-y-1">{videoState.inspection.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
              )}
            </div>
            <div className="p-4 jk-surface space-y-3 max-h-80 overflow-y-auto jk-scroll-area">
              <div className="font-mono-jk text-xs font-bold uppercase">Container Structure ({videoState.inspection.boxes.length} top nodes)</div>
              {videoState.inspection.boxes.length > 0 ? <BoxTreeList boxes={videoState.inspection.boxes} /> : <div className="text-xs text-[var(--ink-muted)]">No ISOBMFF/EBML box tree parsed.</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function VideoFrameExtractorBase({ mode, initialFile, onClearInitialFile }: VideoToolProps & { mode: 'frames' | 'thumbnails' }) {
  const { setStatusText } = useToolShell();
  const { videoState, loading, error, loadFile, loadSampleVideo, clear } = useVideoFileState(initialFile, onClearInitialFile);
  const [count, setCount] = useState(mode === 'thumbnails' ? 9 : 6);
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [targetWidth, setTargetWidth] = useState(320);
  const [columns, setColumns] = useState(3);
  const [showTimestamps, setShowTimestamps] = useState(true);
  const [busy, setBusy] = useState(false);
  const [extractErr, setExtractErr] = useState<string | null>(null);
  const [frames, setFrames] = useState<ExtractedVideoFrame[]>([]);
  const [sheet, setSheet] = useState<{ bytes: Uint8Array; dataUrl: string; width: number; height: number; mime: string } | null>(null);

  useEffect(() => { setFrames([]); setSheet(null); setExtractErr(null); }, [videoState]);

  const handleRun = async () => {
    if (!videoState) return;
    setBusy(true); setExtractErr(null);
    try {
      const res = await extractVideoFrames(videoState.file, { count, targetWidth, format });
      setFrames(res.frames);
      if (mode === 'thumbnails') {
        const contact = await buildContactSheetFromFrames(res.frames, { columns, tileWidth: Math.min(320, targetWidth), showTimestamps, format });
        setSheet(contact);
        setStatusText(`Built ${contact.width}×${contact.height} contact sheet (${res.frames.length} thumbnails)`);
      } else {
        setStatusText(`Extracted ${res.frames.length} ${format.toUpperCase()} frame(s) from ${videoState.file.name}`);
      }
    } catch (err) {
      setExtractErr(err instanceof Error ? err.message : 'Frame extraction failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <MediaDropBar
        accept={VIDEO_ACCEPT} uploadLabel="Choose Video" sampleLabel="Load Sample Video" busy={loading || busy}
        fileSummary={videoState ? `${videoState.file.name} · ${videoState.width}×${videoState.height}` : null}
        onFiles={(list) => void loadFile(list[0])} onLoadSample={() => void loadSampleVideo()} onClear={clear}
      />
      {(error || extractErr) && <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">{error || extractErr}</div>}
      {videoState && (
        <>
          <VideoSummaryStrip videoState={videoState} />
          <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
            <NumField label={mode === 'thumbnails' ? 'Thumbnails:' : 'Frames:'} value={count} min={1} max={48} widthClass="w-16" onChange={(n) => setCount(Math.max(1, Math.min(48, n || 6)))} />
            <NumField label="Width (px):" value={targetWidth} min={64} max={1280} onChange={(n) => setTargetWidth(Math.max(64, Math.min(1280, n || 320)))} />
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Format:</span>
              <select value={format} onChange={(e) => setFormat(e.target.value as 'png' | 'jpg')} className="jk-select py-1 text-xs"><option value="png">PNG</option><option value="jpg">JPEG</option></select>
            </label>
            {mode === 'thumbnails' && (
              <>
                <NumField label="Columns:" value={columns} min={1} max={6} widthClass="w-16" onChange={(n) => setColumns(Math.max(1, Math.min(6, n || 3)))} />
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={showTimestamps} onChange={(e) => setShowTimestamps(e.target.checked)} /><span>Timestamps</span></label>
              </>
            )}
            <button type="button" disabled={busy || !videoState.playable} onClick={() => void handleRun()} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm rounded cursor-pointer disabled:opacity-50">
              {mode === 'thumbnails' ? <Grid className="w-3.5 h-3.5" aria-hidden="true" /> : <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{busy ? 'Extracting...' : mode === 'thumbnails' ? 'Generate Contact Sheet' : 'Extract Frames'}</span>
            </button>
            {frames.length > 0 && (
              <button
                type="button"
                onClick={() => triggerDownloadBytes(createMediaZip(frames.map((f) => ({ path: f.filename, data: f.bytes }))), replaceExt(videoState.file.name, 'zip'), 'application/zip')}
                className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm rounded cursor-pointer"
              >
                <Package className="w-3.5 h-3.5" aria-hidden="true" /><span>Download ZIP</span>
              </button>
            )}
          </div>
          {sheet && (
            <div data-testid="video-thumbnails-result" className="p-4 jk-surface space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-jk text-xs font-bold uppercase">Contact Sheet ({sheet.width}×{sheet.height})</span>
                <button type="button" onClick={() => triggerDownloadBytes(sheet.bytes, replaceExt(`sheet-${videoState.file.name}`, format), sheet.mime)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm rounded cursor-pointer">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" /><span>Download Contact Sheet ({formatBytes(sheet.bytes.length)})</span>
                </button>
              </div>
              <img src={sheet.dataUrl} alt="Video thumbnail contact sheet" className="max-w-full rounded border border-[var(--line-strong)]" />
            </div>
          )}
          {frames.length > 0 && (
            <div data-testid={mode === 'frames' ? 'video-frames-result' : 'video-thumbnails-grid'} className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {frames.map((f) => (
                <div key={f.index} className="p-3 jk-surface space-y-2">
                  <img src={f.dataUrl} alt={f.filename} className="w-full max-h-32 object-contain rounded border border-[var(--line)] bg-[var(--bg-subtle)]" />
                  <div className="font-mono-jk text-[11px] flex items-center justify-between">
                    <span className="font-bold">#{f.index + 1}</span>
                    <span className="text-[var(--ink-muted)]">{formatTimecode(f.timeSec)}</span>
                  </div>
                  <button type="button" onClick={() => triggerDownloadBytes(f.bytes, f.filename, f.mime)} className="w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm rounded cursor-pointer">
                    <Download className="w-3 h-3" aria-hidden="true" /><span>{formatBytes(f.bytes.length)}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function VideoFramesTool(props: VideoToolProps) { return <VideoFrameExtractorBase mode="frames" {...props} />; }
export function VideoThumbnailsTool(props: VideoToolProps) { return <VideoFrameExtractorBase mode="thumbnails" {...props} />; }
export function VideoTrimTool(props: VideoToolProps) { return <VideoTransformWorkspace mode="trim" actionLabel="Trim Video" actionIcon={<Scissors className="w-3.5 h-3.5" aria-hidden="true" />} testId="video-trim-result" {...props} />; }
export function VideoCropTool(props: VideoToolProps) { return <VideoTransformWorkspace mode="crop" actionLabel="Crop Video" actionIcon={<Crop className="w-3.5 h-3.5" aria-hidden="true" />} testId="video-crop-result" {...props} />; }
export function VideoResizeTool(props: VideoToolProps) { return <VideoTransformWorkspace mode="resize" actionLabel="Resize Video" actionIcon={<Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />} testId="video-resize-result" {...props} />; }
export function VideoRotateTool(props: VideoToolProps) { return <VideoTransformWorkspace mode="rotate" actionLabel="Rotate & Flip" actionIcon={<RotateCw className="w-3.5 h-3.5" aria-hidden="true" />} testId="video-rotate-result" {...props} />; }
export function VideoSpeedTool(props: VideoToolProps) { return <VideoTransformWorkspace mode="speed" actionLabel="Apply Speed" actionIcon={<Gauge className="w-3.5 h-3.5" aria-hidden="true" />} testId="video-speed-result" {...props} />; }
export function MuteVideoTool(props: VideoToolProps) { return <VideoTransformWorkspace mode="mute" actionLabel="Mute Video" actionIcon={<VolumeX className="w-3.5 h-3.5" aria-hidden="true" />} testId="mute-video-result" {...props} />; }
export function VideoCompressTool(props: VideoToolProps) { return <VideoTransformWorkspace mode="compress" actionLabel="Compress Video" actionIcon={<Film className="w-3.5 h-3.5" aria-hidden="true" />} testId="video-compress-result" {...props} />; }
export function VideoConverterTool(props: VideoToolProps) { return <VideoTransformWorkspace mode="converter" actionLabel="Convert Video" actionIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />} testId="video-converter-result" {...props} />; }
