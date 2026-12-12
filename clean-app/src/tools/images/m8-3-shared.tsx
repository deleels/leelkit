import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, ImagePlus, Sparkles } from 'lucide-react';
import {
  canvasToBlob,
  createSampleSvgDataUrl,
  downloadBlob,
  fileToDataUrl,
  loadImageElement,
  type ImageExportFormat
} from '../../engines/image-studio';

export interface LoadedImageState {
  img: HTMLImageElement | null;
  dataUrl: string;
  fileName: string;
  bytes: Uint8Array | null;
  mimeType: string;
  width: number;
  height: number;
}

export function useImageInput(
  initialFile?: File | null,
  onClearInitialFile?: () => void,
  sampleVariant: 'dashboard' | 'photo' | 'after' | 'portrait' = 'dashboard'
) {
  const [state, setState] = useState<LoadedImageState>({
    img: null,
    dataUrl: '',
    fileName: 'sample.png',
    bytes: null,
    mimeType: 'image/png',
    width: 0,
    height: 0
  });
  const [error, setError] = useState<string | null>(null);
  const loadedInitialRef = useRef<File | null>(null);

  const loadFromFile = useCallback(async (file: File) => {
    setError(null);
    try {
      const [buf, url] = await Promise.all([file.arrayBuffer(), fileToDataUrl(file)]);
      const img = await loadImageElement(url);
      setState({
        img,
        dataUrl: url,
        fileName: file.name || 'image.png',
        bytes: new Uint8Array(buf),
        mimeType: file.type || 'image/png',
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load image file.');
    }
  }, []);

  const loadSample = useCallback(
    async (variant: 'dashboard' | 'photo' | 'after' | 'portrait' = sampleVariant) => {
      setError(null);
      try {
        const svgUrl = createSampleSvgDataUrl(variant);
        const img = await loadImageElement(svgUrl);
        // Rasterize to PNG bytes so metadata/binary/redact tools also have real PNG bytes
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || 960;
        c.height = img.naturalHeight || 600;
        const ctx = c.getContext('2d');
        ctx?.drawImage(img, 0, 0, c.width, c.height);
        const blob = await canvasToBlob(c, 'image/png');
        const buf = new Uint8Array(await blob.arrayBuffer());
        const pngUrl = await fileToDataUrl(blob);
        const pngImg = await loadImageElement(pngUrl);
        setState({
          img: pngImg,
          dataUrl: pngUrl,
          fileName: `sample-${variant}.png`,
          bytes: buf,
          mimeType: 'image/png',
          width: pngImg.naturalWidth || c.width,
          height: pngImg.naturalHeight || c.height
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate sample image.');
      }
    },
    [sampleVariant]
  );

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialRef.current) {
      loadedInitialRef.current = initialFile;
      void loadFromFile(initialFile).finally(() => onClearInitialFile?.());
    }
  }, [initialFile, loadFromFile, onClearInitialFile]);

  return {
    ...state,
    error,
    loadFromFile,
    loadSample
  };
}

export async function exportCanvasDownload(
  canvas: HTMLCanvasElement,
  baseName: string,
  format: ImageExportFormat = 'image/png',
  quality = 0.92
): Promise<void> {
  const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';
  const cleanBase = baseName.replace(/\.[^.]+$/, '') || 'leelkit-image';
  const blob = await canvasToBlob(canvas, format, quality);
  downloadBlob(blob, `${cleanBase}.${ext}`);
}

export interface ImageToolbarProps {
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  sampleLabel?: string;
  hasImage: boolean;
  dimensionsLabel?: string;
  format?: ImageExportFormat;
  onFormatChange?: (fmt: ImageExportFormat) => void;
  onDownload?: () => void;
  downloadLabel?: string;
  extraActions?: ReactNode;
}

export function ImageUploadBar({
  onPickFile,
  onLoadSample,
  sampleLabel = 'Load Sample',
  hasImage,
  dimensionsLabel,
  format,
  onFormatChange,
  onDownload,
  downloadLabel = 'Download',
  extraActions
}: ImageToolbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[var(--surface)] jk-surface">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onPickFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <ImagePlus className="w-4 h-4" aria-hidden="true" />
          <span>Choose Image</span>
        </button>

        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{sampleLabel}</span>
        </button>

        {dimensionsLabel && (
          <span className="jk-pill bg-[var(--bg-subtle)]">{dimensionsLabel}</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {extraActions}
        {format && onFormatChange && (
          <select
            aria-label="Export format"
            value={format}
            onChange={(e) => onFormatChange(e.target.value as ImageExportFormat)}
            className="jk-select text-xs"
          >
            <option value="image/png">PNG</option>
            <option value="image/jpeg">JPG</option>
            <option value="image/webp">WebP</option>
          </select>
        )}
        {onDownload && (
          <button
            type="button"
            disabled={!hasImage}
            onClick={onDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{downloadLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyImageDropPrompt({
  onPickFile,
  onLoadSample,
  title = 'Drop an image here or load a sample to begin',
  sampleLabel = 'Load Sample Image'
}: {
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  title?: string;
  sampleLabel?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      data-drag-over={dragOver ? 'true' : 'false'}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onPickFile(file);
      }}
      className="p-8 text-center bg-[var(--bg-subtle)] jk-surface space-y-4"
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPickFile(file);
          e.target.value = '';
        }}
      />
      <p className="text-sm font-extrabold">{title}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Choose Image File
        </button>
        <button
          type="button"
          onClick={onLoadSample}
          className="px-4 py-2 text-xs font-bold bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {sampleLabel}
        </button>
      </div>
    </div>
  );
}
