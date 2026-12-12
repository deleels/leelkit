import { useCallback, useEffect, useRef, useState } from 'react';
import {
  analyzeAudioMetrics,
  audioBufferToWavBlob,
  computeWaveformPeaks,
  createSampleAudioFile,
  decodeAudioBytes,
  getDurationSec,
  type AudioBufferData,
  type AudioMetrics
} from '../../engines/audio-dsp';

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0.00s';
  if (sec < 60) return `${sec.toFixed(2)}s`;
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(1).padStart(4, '0');
  return `${mins}m ${rem}s`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface LoadedAudioState {
  file: File | null;
  rawBytes: Uint8Array | null;
  buffer: AudioBufferData | null;
  metrics: AudioMetrics | null;
  loading: boolean;
  error: string | null;
  loadFile: (file: File) => Promise<void>;
  loadSample: () => Promise<void>;
  clear: () => void;
}

export function useAudioFileLoader(
  initialFile?: File | null,
  onClearInitialFile?: () => void
): LoadedAudioState {
  const [file, setFile] = useState<File | null>(null);
  const [rawBytes, setRawBytes] = useState<Uint8Array | null>(null);
  const [buffer, setBuffer] = useState<AudioBufferData | null>(null);
  const [metrics, setMetrics] = useState<AudioMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFile = useCallback(async (target: File) => {
    setLoading(true);
    setError(null);
    setFile(target);
    try {
      const ab = await target.arrayBuffer();
      const bytes = new Uint8Array(ab);
      setRawBytes(bytes);
      const decoded = await decodeAudioBytes(bytes);
      setBuffer(decoded);
      setMetrics(analyzeAudioMetrics(decoded));
    } catch (err) {
      setBuffer(null);
      setMetrics(null);
      setError(err instanceof Error ? err.message : 'Unable to decode audio file.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSample = useCallback(async () => {
    const sample = createSampleAudioFile('leelkit-sample.wav');
    await loadFile(sample);
  }, [loadFile]);

  const clear = useCallback(() => {
    setFile(null);
    setRawBytes(null);
    setBuffer(null);
    setMetrics(null);
    setError(null);
    onClearInitialFile?.();
  }, [onClearInitialFile]);

  useEffect(() => {
    if (initialFile) {
      void loadFile(initialFile);
      onClearInitialFile?.();
    }
  }, [initialFile, loadFile, onClearInitialFile]);

  return { file, rawBytes, buffer, metrics, loading, error, loadFile, loadSample, clear };
}

export function AudioInputPanel({
  state,
  accept = 'audio/*,.wav,.mp3,.ogg,.flac,.m4a,.webm',
  sampleLabel = 'Load Sample Audio',
  helperText = 'Drop an audio file here or synthesize an in-browser sample track.'
}: {
  state: LoadedAudioState;
  accept?: string;
  sampleLabel?: string;
  helperText?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      className="jk-surface p-4 space-y-3"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const dropped = e.dataTransfer.files?.[0];
        if (dropped) void state.loadFile(dropped);
      }}
      style={
        dragOver
          ? { backgroundColor: 'var(--accent-primary)', color: 'var(--ink-on-accent)' }
          : undefined
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
            Audio Source (100% Local)
          </div>
          <p className="text-xs text-[var(--ink-muted)] m-0">{helperText}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) void state.loadFile(picked);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Choose File
          </button>
          <button
            type="button"
            onClick={() => void state.loadSample()}
            className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {sampleLabel}
          </button>
          {state.file && (
            <button
              type="button"
              onClick={state.clear}
              className="px-2.5 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {state.loading && (
        <div className="text-xs font-mono-jk font-bold">Decoding audio buffer locally...</div>
      )}

      {state.error && (
        <div
          className="p-2.5 text-xs font-bold bg-[var(--accent-danger)] text-[#111111]"
          style={{ border: 'var(--border-on-accent)', borderRadius: 'var(--radius-sm)' }}
        >
          {state.error}
        </div>
      )}

      {state.file && state.buffer && state.metrics && (
        <div
          className="flex flex-wrap items-center gap-3 p-2.5 bg-[var(--bg-subtle)] text-xs font-mono-jk"
          style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
          data-testid="audio-source-info"
        >
          <span className="font-bold">{state.file.name}</span>
          <span>{formatBytes(state.file.size)}</span>
          <span>{formatDuration(state.metrics.durationSec)}</span>
          <span>{state.metrics.sampleRate} Hz</span>
          <span>{state.metrics.channelCount} ch</span>
          <span>Peak {state.metrics.peakDb.toFixed(1)} dBFS</span>
        </div>
      )}
    </div>
  );
}

export function MiniWaveformCanvas({
  buffer,
  highlightStartRatio = 0,
  highlightEndRatio = 1,
  height = 84
}: {
  buffer: AudioBufferData | null;
  highlightStartRatio?: number;
  highlightEndRatio?: number;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#141413';
    ctx.fillRect(0, 0, w, h);

    if (!buffer) return;
    const bins = computeWaveformPeaks(buffer, Math.min(240, Math.floor(w / 3)));
    const sRatio = Math.max(0, Math.min(1, highlightStartRatio));
    const eRatio = Math.max(sRatio, Math.min(1, highlightEndRatio));

    if (sRatio > 0 || eRatio < 1) {
      ctx.fillStyle = 'rgba(127, 216, 255, 0.16)';
      ctx.fillRect(sRatio * w, 0, (eRatio - sRatio) * w, h);
    }

    const mid = h / 2;
    const barW = w / bins.length;
    for (let i = 0; i < bins.length; i++) {
      const ratio = i / bins.length;
      const inRange = ratio >= sRatio && ratio <= eRatio;
      ctx.fillStyle = inRange ? '#7fd8ff' : '#6b675e';
      const top = mid - bins[i].max * (mid - 6);
      const bottom = mid - bins[i].min * (mid - 6);
      ctx.fillRect(i * barW, top, Math.max(1.5, barW - 1), Math.max(2, bottom - top));
    }
  }, [buffer, highlightStartRatio, highlightEndRatio]);

  return (
    <canvas
      ref={canvasRef}
      width={720}
      height={height}
      className="w-full block"
      style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)', height: `${height}px` }}
    />
  );
}

export function AudioOutputPlayer({
  buffer,
  filename,
  bitDepth = 16,
  title = 'Processed Audio Output',
  testId = 'audio-output-result'
}: {
  buffer: AudioBufferData | null;
  filename: string;
  bitDepth?: 16 | 24 | 32;
  title?: string;
  testId?: string;
}) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [wavBlob, setWavBlob] = useState<Blob | null>(null);

  useEffect(() => {
    if (!buffer) {
      setAudioUrl(null);
      setWavBlob(null);
      return;
    }
    const blob = audioBufferToWavBlob(buffer, bitDepth);
    const url = URL.createObjectURL(blob);
    setWavBlob(blob);
    setAudioUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [buffer, bitDepth]);

  if (!buffer || !audioUrl || !wavBlob) return null;
  const metrics = analyzeAudioMetrics(buffer);

  return (
    <div className="jk-surface p-4 space-y-3" data-testid={testId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-extrabold uppercase tracking-wider">{title}</div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono-jk">
          <span className="jk-pill jk-pill-mint">
            {formatDuration(getDurationSec(buffer))} · {buffer.sampleRate} Hz · {buffer.channels.length} ch
          </span>
          <span className="jk-pill bg-[var(--bg-subtle)]">
            Peak {metrics.peakDb.toFixed(1)} dBFS · RMS {metrics.rmsDb.toFixed(1)} dBFS
          </span>
        </div>
      </div>

      <MiniWaveformCanvas buffer={buffer} height={72} />

      <div className="flex flex-wrap items-center gap-3">
        <audio controls src={audioUrl} className="flex-1 min-w-[220px]" />
        <button
          type="button"
          onClick={() => triggerBlobDownload(wavBlob, filename)}
          className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Download WAV ({formatBytes(wavBlob.size)})
        </button>
      </div>
    </div>
  );
}
