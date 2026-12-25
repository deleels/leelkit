import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, ImagePlus } from 'lucide-react';
import {
  canvasToBlob,
  createSampleSvgDataUrl,
  fileToDataUrl,
  loadImageElement,
  type ImageExportFormat
} from '../../engines/image-studio';
import { FileDrop } from '../../components/shell/FileDrop';
import { useFilePick } from '../../state/picked-file';
import type { useSaveAndOffer } from '../../state/save-file';

export interface LoadedImageState {
  img: HTMLImageElement | null;
  dataUrl: string;
  fileName: string;
  bytes: Uint8Array | null;
  mimeType: string;
  width: number;
  height: number;
}

const NO_IMAGE: LoadedImageState = { img: null, dataUrl: '', fileName: 'sample.png', bytes: null, mimeType: 'image/png', width: 0, height: 0 };

async function openImage(blob: Blob, fileName: string): Promise<LoadedImageState> {
  const [buf, dataUrl] = await Promise.all([blob.arrayBuffer(), fileToDataUrl(blob)]);
  const img = await loadImageElement(dataUrl);
  return {
    img,
    dataUrl,
    fileName,
    bytes: new Uint8Array(buf),
    mimeType: blob.type || 'image/png',
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height
  };
}

async function drawSample(variant: SampleVariant): Promise<Blob> {
  const img = await loadImageElement(createSampleSvgDataUrl(variant));
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 960;
  c.height = img.naturalHeight || 600;
  c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
  return canvasToBlob(c, 'image/png');
}

type SampleVariant = 'dashboard' | 'photo' | 'after' | 'portrait';

export function useImageInput(
  initialFile: File | null | undefined,
  onClearInitialFile: (() => void) | undefined,
  { sampleVariant, keepsWork }: { sampleVariant: SampleVariant; keepsWork: boolean }
) {
  const [state, setState] = useState(NO_IMAGE);
  const { error, pick } = useFilePick();
  const loadedInitialRef = useRef<File | null>(null);

  const load = useCallback((open: () => Promise<LoadedImageState>) => {
    if (!keepsWork) setState(NO_IMAGE);
    return pick(open, setState);
  }, [pick, keepsWork]);

  const loadFromFile = useCallback((file: File) => load(() => openImage(file, file.name || 'image.png')), [load]);

  const loadSample = useCallback(
    (variant: SampleVariant = sampleVariant) => load(async () => openImage(await drawSample(variant), `sample-${variant}.png`)),
    [load, sampleVariant]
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
  save: ReturnType<typeof useSaveAndOffer>,
  canvas: HTMLCanvasElement,
  baseName: string,
  format: ImageExportFormat = 'image/png',
  quality = 0.92
): Promise<void> {
  const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';
  const cleanBase = baseName.replace(/\.[^.]+$/, '') || 'leelkit-image';
  const blob = await canvasToBlob(canvas, format, quality);
  save(blob, `${cleanBase}.${ext}`);
}

export function RefusedImageAlert({ error, openName }: { error: string | null; openName?: string | null }) {
  if (!error) return null;
  return (
    <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] jk-surface text-xs font-medium space-y-1">
      <p>{error}</p>
      {openName && <p className="font-semibold break-all">{`"${openName}" is still open with your changes.`}</p>}
    </div>
  );
}

export interface ImageToolbarProps {
  onPickFile: (file: File) => void;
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
  hasImage,
  dimensionsLabel,
  format,
  onFormatChange,
  onDownload,
  downloadLabel = 'Download',
  extraActions
}: ImageToolbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  if (!hasImage) return null;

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
          aria-label="Choose Image"
          title="Choose Image"
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <ImagePlus className="w-4 h-4" aria-hidden="true" />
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
            aria-label={downloadLabel}
            title={downloadLabel}
            type="button"
            disabled={!hasImage}
            onClick={onDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyImageDropPrompt({
  onPickFile,
  onLoadSample,
  sampleLabel = 'Load Sample Image'
}: {
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  sampleLabel?: string;
}) {
  return (
    <FileDrop
      title="Drop an image here"
      chooseLabel="Choose Image"
      accept="image/*"
      onFiles={([file]) => onPickFile(file)}
      samples={[{ label: sampleLabel, onClick: onLoadSample }]}
    />
  );
}
