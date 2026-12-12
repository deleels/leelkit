import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Film, Play, Trash2, Upload } from 'lucide-react';
import {
  computeAspectRatioLabel,
  computeBitrateKbps,
  createMinimalMp4Sample,
  createMinimalWebmSample,
  createSamplePlayableVideoFile,
  formatBytes,
  inspectVideoBuffer,
  loadVideoElement,
  readBlobBytes,
  type VideoBufferInspection
} from '../../engines/video-gif';

export function triggerDownloadBytes(bytes: Uint8Array, filename: string, mime: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  triggerDownloadBlob(blob, filename);
}

export function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function replaceExt(name: string, nextExt: string): string {
  const cleanExt = nextExt.replace(/^\./, '');
  const stem = (name || 'media').replace(/\.[^/.]+$/, '') || 'media';
  return `${stem}.${cleanExt}`;
}

export interface LoadedVideoState {
  file: File;
  bytes: Uint8Array;
  previewUrl: string;
  width: number;
  height: number;
  duration: number;
  aspectRatio: string;
  bitrateKbps: number;
  playable: boolean;
  inspection: VideoBufferInspection;
}

export function useVideoFileState(
  initialFile?: File | null,
  onClearInitialFile?: () => void
) {
  const [videoState, setVideoState] = useState<LoadedVideoState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevUrlRef = useRef<string | null>(null);

  const loadFile = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const bytes = await readBlobBytes(file);
      const inspection = inspectVideoBuffer(bytes, file.name, file.type);
      const previewUrl = URL.createObjectURL(file);

      let width = inspection.width;
      let height = inspection.height;
      let duration = inspection.durationSeconds;
      let playable = false;

      try {
        const meta = await loadVideoElement(file);
        width = meta.width || width;
        height = meta.height || height;
        duration = meta.duration || duration;
        playable = true;
        meta.cleanup();
      } catch {
        // Header-only MP4/WebM binary test files can still be inspected even if not playable
        playable = false;
      }

      if (prevUrlRef.current && prevUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(prevUrlRef.current);
      }
      prevUrlRef.current = previewUrl;

      setVideoState({
        file,
        bytes,
        previewUrl,
        width,
        height,
        duration,
        aspectRatio: computeAspectRatioLabel(width, height),
        bitrateKbps: computeBitrateKbps(bytes.length, duration),
        playable,
        inspection
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load video file');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    void loadFile(initialFile);
    onClearInitialFile?.();
  }, [initialFile, loadFile, onClearInitialFile]);

  useEffect(() => {
    return () => {
      if (prevUrlRef.current && prevUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(prevUrlRef.current);
      }
    };
  }, []);

  const loadSampleVideo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sample = await createSamplePlayableVideoFile(1.2, 320, 180, 20);
      await loadFile(sample);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to synthesize sample video');
      setLoading(false);
    }
  }, [loadFile]);

  const loadSampleHeader = useCallback(
    async (kind: 'mp4' | 'webm') => {
      const bytes = kind === 'mp4' ? createMinimalMp4Sample(1280, 720, 5) : createMinimalWebmSample(640, 360, 3);
      const file = new File(
        [new Uint8Array(bytes)],
        kind === 'mp4' ? 'sample-header.mp4' : 'sample-header.webm',
        { type: kind === 'mp4' ? 'video/mp4' : 'video/webm' }
      );
      await loadFile(file);
    },
    [loadFile]
  );

  const clear = useCallback(() => {
    if (prevUrlRef.current && prevUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(prevUrlRef.current);
      prevUrlRef.current = null;
    }
    setVideoState(null);
    setError(null);
  }, []);

  return {
    videoState,
    loading,
    error,
    loadFile,
    loadSampleVideo,
    loadSampleHeader,
    clear
  };
}

export interface MediaDropBarProps {
  accept: string;
  multiple?: boolean;
  uploadLabel?: string;
  sampleLabel?: string;
  secondarySampleLabel?: string;
  fileSummary?: string | null;
  busy?: boolean;
  onFiles: (files: File[]) => void;
  onLoadSample: () => void;
  onLoadSecondarySample?: () => void;
  onClear?: () => void;
}

export function MediaDropBar({
  accept,
  multiple = false,
  uploadLabel = 'Choose File',
  sampleLabel = 'Load Sample Video',
  secondarySampleLabel,
  fileSummary,
  busy = false,
  onFiles,
  onLoadSample,
  onLoadSecondarySample,
  onClear
}: MediaDropBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const list = Array.from(e.dataTransfer.files || []);
    if (list.length > 0) onFiles(list);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      data-drag-over={dragOver ? 'true' : 'false'}
      className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5"
      style={{
        backgroundColor: dragOver ? 'var(--accent-info)' : 'var(--surface)'
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files || []);
          if (list.length > 0) onFiles(list);
          e.target.value = '';
        }}
      />

      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
        style={{ borderRadius: 'var(--radius-sm)' }}
      >
        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{uploadLabel}</span>
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={onLoadSample}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
        style={{ borderRadius: 'var(--radius-sm)' }}
      >
        <Play className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{busy ? 'Loading...' : sampleLabel}</span>
      </button>

      {secondarySampleLabel && onLoadSecondarySample && (
        <button
          type="button"
          disabled={busy}
          onClick={onLoadSecondarySample}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-50"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Film className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{secondarySampleLabel}</span>
        </button>
      )}

      {fileSummary && (
        <span className="font-mono-jk text-xs font-bold px-2.5 py-1 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
          {fileSummary}
        </span>
      )}

      {onClear && fileSummary && (
        <button
          type="button"
          onClick={onClear}
          className="ms-auto inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </button>
      )}
    </div>
  );
}

export { formatBytes };
