import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, Play, RefreshCw } from 'lucide-react';
import {
  computeBatchImageDimensions,
  createZipArchive,
  formatBytes
} from '../../engines/zip-binary-engine';
import { useToolShell } from '../../components/shell/ToolShell';

function triggerDownload(bytes: Uint8Array, fileName: string, mime: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

interface ConvertedImgItem {
  id: string;
  originalName: string;
  outputName: string;
  srcWidth: number;
  srcHeight: number;
  outWidth: number;
  outHeight: number;
  origSize: number;
  outBytes: Uint8Array;
  mime: string;
}

export function BatchImagesTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [sourceFiles, setSourceFiles] = useState<File[]>([]);
  const [format, setFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/webp');
  const [quality, setQuality] = useState(0.85);
  const [resizeMode, setResizeMode] = useState<'keep' | 'max-width' | 'exact' | 'percent'>('max-width');
  const [targetWidth, setTargetWidth] = useState(1280);
  const [targetHeight, setTargetHeight] = useState(720);
  const [scalePercent, setScalePercent] = useState(50);
  const [keepAspect, setKeepAspect] = useState(true);
  const [results, setResults] = useState<ConvertedImgItem[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!initialFile) return;
    setSourceFiles((prev) => [...prev, initialFile]);
    onClearInitialFile?.();
  }, [initialFile, onClearInitialFile]);

  const processAll = useCallback(async () => {
    if (sourceFiles.length === 0) {
      setResults([]);
      return;
    }
    setBusy(true);
    const out: ConvertedImgItem[] = [];
    const ext = format === 'image/png' ? 'png' : format === 'image/jpeg' ? 'jpg' : 'webp';

    for (const file of sourceFiles) {
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error(`Failed to decode ${file.name}`));
          el.src = url;
        });
        const dims = computeBatchImageDimensions(img.naturalWidth || 1, img.naturalHeight || 1, resizeMode, targetWidth, targetHeight, scalePercent, keepAspect);
        const canvas = document.createElement('canvas');
        canvas.width = dims.width;
        canvas.height = dims.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, dims.width, dims.height);
        }
        const blob = await new Promise<Blob>((resolve) => {
          canvas.toBlob((b) => resolve(b ?? new Blob([new Uint8Array(0)], { type: format })), format, quality);
        });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const stem = file.name.replace(/\.[^.]+$/, '') || 'image';
        out.push({
          id: `${file.name}-${Math.random().toString(36).slice(2, 7)}`,
          originalName: file.name,
          outputName: `${stem}.${ext}`,
          srcWidth: img.naturalWidth,
          srcHeight: img.naturalHeight,
          outWidth: dims.width,
          outHeight: dims.height,
          origSize: file.size,
          outBytes: bytes,
          mime: format
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    setResults(out);
    setBusy(false);
    setStatusText(`Converted ${out.length} images to ${ext.toUpperCase()}`);
  }, [sourceFiles, format, quality, resizeMode, targetWidth, targetHeight, scalePercent, keepAspect, setStatusText]);

  const loadSampleImages = async () => {
    const samples: File[] = [];
    const colors = ['#ffd84d', '#6ee7b7'];
    for (let i = 0; i < colors.length; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = colors[i];
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = '#111111';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText(`Sample ${i + 1}`, 24, 96);
      }
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (blob) {
        samples.push(new File([blob], `sample-${i + 1}.png`, { type: 'image/png' }));
      }
    }
    setSourceFiles(samples);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        multiple
        accept="image/*"
        aria-label="Upload multiple images"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) setSourceFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Images ({sourceFiles.length})</span>
        </button>

        <button
          type="button"
          onClick={() => void loadSampleImages()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample Images</span>
        </button>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Format:</span>
          <select aria-label="Output image format" value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="jk-select py-1 text-xs">
            <option value="image/webp">WebP</option>
            <option value="image/png">PNG</option>
            <option value="image/jpeg">JPEG</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Resize:</span>
          <select aria-label="Resize mode" value={resizeMode} onChange={(e) => setResizeMode(e.target.value as typeof resizeMode)} className="jk-select py-1 text-xs">
            <option value="keep">Keep original</option>
            <option value="max-width">Max width</option>
            <option value="exact">Exact px</option>
            <option value="percent">Scale %</option>
          </select>
        </label>

        {(resizeMode === 'max-width' || resizeMode === 'exact') && (
          <input type="number" aria-label="Target width" value={targetWidth} onChange={(e) => setTargetWidth(Number(e.target.value) || 800)} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
        )}
        {resizeMode === 'exact' && !keepAspect && (
          <input type="number" aria-label="Target height" value={targetHeight} onChange={(e) => setTargetHeight(Number(e.target.value) || 600)} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
        )}
        {resizeMode === 'percent' && (
          <input type="number" aria-label="Scale percentage" value={scalePercent} onChange={(e) => setScalePercent(Number(e.target.value) || 50)} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
        )}
        {resizeMode === 'exact' && (
          <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={keepAspect} onChange={(e) => setKeepAspect(e.target.checked)} />
            <span>Aspect</span>
          </label>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Quality: {Math.round(quality * 100)}%</span>
          <input type="range" min={0.1} max={1} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
        </label>

        <button
          type="button"
          disabled={sourceFiles.length === 0 || busy}
          onClick={() => void processAll()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Converting...' : 'Process Batch'}</span>
        </button>

        {results.length > 0 && (
          <button
            type="button"
            onClick={() => triggerDownload(createZipArchive(results.map((r) => ({ path: r.outputName, data: r.outBytes })), 6), 'batch-images.zip', 'application/zip')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer ms-auto"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download ZIP</span>
          </button>
        )}
      </div>

      <div data-testid="batch-images-results" className="jk-surface p-4">
        {results.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
            {sourceFiles.length === 0
              ? 'Add images or click Load Sample Images, then press Process Batch.'
              : `${sourceFiles.length} images queued. Click Process Batch to resize/convert locally.`}
          </div>
        ) : (
          <div className="space-y-2">
            {results.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[var(--bg-subtle)] rounded font-mono-jk text-xs">
                <span className="font-bold">{r.originalName} → {r.outputName}</span>
                <span>{r.srcWidth}×{r.srcHeight} → {r.outWidth}×{r.outHeight} · {formatBytes(r.origSize)} → {formatBytes(r.outBytes.length)}</span>
                <button
                  type="button"
                  onClick={() => triggerDownload(r.outBytes, r.outputName, r.mime)}
                  className="px-2.5 py-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer font-bold"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  Download
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
