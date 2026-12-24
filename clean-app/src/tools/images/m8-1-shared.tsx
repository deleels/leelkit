import { useCallback, useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import {
  decodeImageFileToCanvas,
  formatBytes,
  generateSampleCanvas,
  generateSampleImageFile,
  inspectImageHeader,
  readBlobBytes,
  type ImageHeaderInfo
} from '../../engines/image-convert';
import { FileDrop } from '../../components/shell/FileDrop';
import { tx } from '../../i18n/ui';

export const CHECKERBOARD_STYLE: CSSProperties = {
  backgroundColor: '#f4f9fc',
  backgroundImage:
    'linear-gradient(45deg, rgba(13,43,62,0.07) 25%, transparent 25%), ' +
    'linear-gradient(-45deg, rgba(13,43,62,0.07) 25%, transparent 25%), ' +
    'linear-gradient(45deg, transparent 75%, rgba(13,43,62,0.07) 75%), ' +
    'linear-gradient(-45deg, transparent 75%, rgba(13,43,62,0.07) 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px'
};

export function triggerDownloadBytes(bytes: Uint8Array, filename: string, mime: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface LoadedImageState {
  file: File;
  bytes: Uint8Array;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  header: ImageHeaderInfo;
  previewUrl: string;
}

export function useSingleImageState(
  initialFile?: File | null,
  onClearInitialFile?: () => void
) {
  const [image, setImage] = useState<LoadedImageState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevUrlRef = useRef<string | null>(null);

  const loadFile = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const bytes = await readBlobBytes(file);
      const header = inspectImageHeader(bytes, file.name, file.type);
      let canvas: HTMLCanvasElement;
      let width = header.width;
      let height = header.height;
      let nextUrl: string;
      try {
        const decoded = await decodeImageFileToCanvas(file);
        canvas = decoded.canvas;
        width = decoded.width;
        height = decoded.height;
        nextUrl = decoded.canvas.toDataURL('image/png');
      } catch (decodeErr) {
        if (
          decodeErr instanceof Error &&
          decodeErr.message === 'Canvas 2D context unavailable' &&
          header.width > 0
        ) {
          canvas = document.createElement('canvas');
          canvas.width = header.width;
          canvas.height = header.height;
          nextUrl = URL.createObjectURL(file);
        } else {
          throw decodeErr;
        }
      }
      if (prevUrlRef.current && prevUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(prevUrlRef.current);
      }
      prevUrlRef.current = nextUrl;
      setImage({
        file,
        bytes,
        canvas,
        width,
        height,
        header: {
          ...header,
          width: header.width || width,
          height: header.height || height
        },
        previewUrl: nextUrl
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('Failed to decode image'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    void loadFile(initialFile);
    onClearInitialFile?.();
  }, [initialFile, loadFile, onClearInitialFile]);

  const loadSample = useCallback(
    async (variant: 'png' | 'jpg' | 'webp' | 'bmp' | 'gif' | 'alpha' = 'png') => {
      const sample = await generateSampleImageFile(variant);
      await loadFile(sample);
    },
    [loadFile]
  );

  const clear = useCallback(() => {
    setImage(null);
    setError(null);
  }, []);

  return { image, loading, error, loadFile, loadSample, clear };
}

export interface MultiImageItem {
  id: string;
  file: File;
  bytes: Uint8Array;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  previewUrl: string;
}

export function useMultiImageState(
  initialFile?: File | null,
  onClearInitialFile?: () => void
) {
  const [items, setItems] = useState<MultiImageItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setLoading(true);
    setError(null);
    const added: MultiImageItem[] = [];
    for (const file of arr) {
      try {
        const bytes = await readBlobBytes(file);
        const decoded = await decodeImageFileToCanvas(file);
        added.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          bytes,
          canvas: decoded.canvas,
          width: decoded.width,
          height: decoded.height,
          previewUrl: decoded.canvas.toDataURL('image/png')
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : tx('Failed to load {name}', { name: file.name }));
      }
    }
    setItems((prev) => [...prev, ...added]);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    void addFiles([initialFile]);
    onClearInitialFile?.();
  }, [initialFile, addFiles, onClearInitialFile]);

  const loadSampleSet = useCallback(
    async (count = 3) => {
      setLoading(true);
      setError(null);
      const samples: MultiImageItem[] = [];
      for (let i = 0; i < count; i++) {
        const canvas = generateSampleCanvas(280, 200, 'frame', i);
        const blob = await new Promise<Blob>((resolve) => {
          canvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png');
        });
        const file = new File([blob], `sample-${i + 1}.png`, { type: 'image/png' });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        samples.push({
          id: `sample-${i}-${Date.now()}`,
          file,
          bytes,
          canvas,
          width: canvas.width,
          height: canvas.height,
          previewUrl: canvas.toDataURL('image/png')
        });
      }
      setItems(samples);
      setLoading(false);
    },
    []
  );

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const moveItem = useCallback((index: number, delta: -1 | 1) => {
    setItems((prev) => {
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  }, []);

  const clear = useCallback(() => {
    setItems([]);
    setError(null);
  }, []);

  return { items, loading, error, addFiles, loadSampleSet, removeItem, moveItem, clear };
}

export interface ImageDropBarProps {
  multiple?: boolean;
  accept?: string;
  onFiles: (files: File[]) => void;
  onLoadSample: () => void;
  sampleLabel?: string;
  uploadLabel?: string;
  fileSummary?: string | null;
  onClear?: () => void;
}

export function ImageDropBar({
  multiple = false,
  accept = 'image/*',
  onFiles,
  onLoadSample,
  sampleLabel = 'Load Sample Image',
  uploadLabel,
  fileSummary,
  onClear
}: ImageDropBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) {
      onFiles(Array.from(e.dataTransfer.files));
    }
  };

  if (!fileSummary) {
    return (
      <FileDrop
        title={multiple ? tx('Drop images here') : tx('Drop an image here')}
        chooseLabel={tx(uploadLabel) || (multiple ? tx('Add Images') : tx('Choose Image'))}
        inputLabel={tx(uploadLabel) || (multiple ? tx('Choose image files') : tx('Choose image file'))}
        accept={accept}
        multiple={multiple}
        onFiles={onFiles}
        samples={[{ label: tx(sampleLabel), onClick: onLoadSample }]}
      />
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      data-drag-over={dragOver ? 'true' : 'false'}
      className="p-3.5 jk-surface flex flex-wrap items-center gap-2.5 transition-colors"
      style={dragOver ? { backgroundColor: 'var(--accent-primary)', color: '#111111' } : undefined}
    >
      <input
        ref={inputRef}
        type="file"
        multiple={multiple}
        accept={accept}
        aria-label={tx(uploadLabel) || (multiple ? tx('Choose image files') : tx('Choose image file'))}
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) {
            onFiles(Array.from(e.target.files));
          }
          e.target.value = '';
        }}
      />

      <button
        aria-label={tx(uploadLabel) || (multiple ? tx('Add Images') : tx('Choose Image'))}
        title={tx(uploadLabel) || (multiple ? tx('Add Images') : tx('Choose Image'))}
        type="button"
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
        style={{ borderRadius: 'var(--radius-sm)' }}
      >
        <Upload className="w-4 h-4" aria-hidden="true" />
      </button>

      {fileSummary && (
        <span className="ms-auto inline-flex items-center gap-2 text-xs font-medium px-2.5 py-1 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
          <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate max-w-[260px]">{fileSummary}</span>
        </span>
      )}

      {onClear && fileSummary && (
        <button
          type="button"
          onClick={onClear}
          title={tx('Clear image')}
          aria-label={tx('Clear image')}
          className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function formatSavingsLabel(origBytes: number, outBytes: number): string {
  if (origBytes <= 0) return formatBytes(outBytes);
  const diff = origBytes - outBytes;
  const pct = Math.round((diff / origBytes) * 100);
  if (pct >= 0) return `${formatBytes(outBytes)} (−${pct}%)`;
  return `${formatBytes(outBytes)} (+${Math.abs(pct)}%)`;
}
