import { useEffect, useState } from 'react';
import {
  canvasToBlob,
  downloadBlob,
  downloadTextFile,
  parseImageMetadata,
  stripBinaryMetadata,
  type ParsedImageMetadata,
  type StripMetadataResult
} from '../../engines/image-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyImageDropPrompt,
  ImageUploadBar,
  useImageInput
} from './m8-3-shared';

export function ImageMetadataTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'photo');
  const [meta, setMeta] = useState<ParsedImageMetadata | null>(null);

  useEffect(() => {
    if (!imgState.bytes) return;
    void parseImageMetadata(imgState.bytes, imgState.fileName, imgState.mimeType).then((res) => {
      setMeta(res);
      setStatusText(`${res.format} · ${res.width ?? '?'}×${res.height ?? '?'} · ${res.byteSize} bytes`);
    });
  }, [imgState.bytes, imgState.fileName, imgState.mimeType, setStatusText]);

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('photo')}
        hasImage={Boolean(meta)}
        dimensionsLabel={meta?.width && meta?.height ? `${meta.width}×${meta.height}` : undefined}
        extraActions={
          meta && (
            <button
              type="button"
              onClick={() => downloadTextFile(JSON.stringify(meta, null, 2), `${meta.fileName}-metadata.json`, 'application/json')}
              className="px-3 py-1.5 text-xs font-extrabold bg-[var(--ink)] text-white jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Export JSON
            </button>
          )
        }
      />

      {!meta ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
          title="Drop a JPEG, PNG, WebP, or TIFF photo to inspect EXIF, GPS, and dimensions"
        />
      ) : (
        <div data-testid="metadata-report" className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4">
          <div className="p-4 bg-[var(--surface)] jk-surface space-y-3">
            <img src={imgState.dataUrl} alt="Inspected preview" className="w-full max-h-56 object-contain border border-[var(--line-strong)]" />
            <div className="font-mono-jk text-xs space-y-1">
              <div><strong>Format:</strong> {meta.format}</div>
              <div><strong>Dimensions:</strong> {meta.width ?? '—'} × {meta.height ?? '—'}</div>
              <div><strong>Aspect:</strong> {meta.aspectRatio ?? '—'}</div>
              <div><strong>Size:</strong> {(meta.byteSize / 1024).toFixed(1)} KB</div>
            </div>
          </div>

          <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            {meta.sections.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)] font-mono-jk">
                No embedded EXIF/XMP/IPTC tags found in this image.
              </p>
            ) : (
              meta.sections.map((sec) => (
                <div key={sec.group} className="space-y-2">
                  <h3 className="text-xs font-semibold">{sec.group}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {sec.entries.map((entry) => (
                      <div
                        key={entry.key}
                        className="p-2 bg-[var(--bg-subtle)] font-mono-jk flex justify-between gap-2"
                        style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                      >
                        <span className="font-bold truncate">{entry.key}</span>
                        <span className="text-[var(--ink-muted)] truncate">{entry.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function RemoveMetadataTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'photo');
  const [stripResult, setStripResult] = useState<StripMetadataResult | null>(null);

  useEffect(() => {
    if (!imgState.bytes) return;
    const res = stripBinaryMetadata(imgState.bytes);
    setStripResult(res);
    setStatusText(
      `Cleaned ${res.format.toUpperCase()} · removed ${res.removedChunks.length} metadata chunk(s)`
    );
  }, [imgState.bytes, setStatusText]);

  const handleDownloadClean = async () => {
    if (!imgState.img || !stripResult) return;
    if (stripResult.format === 'jpeg' || stripResult.format === 'png') {
      const mime = stripResult.format === 'jpeg' ? 'image/jpeg' : 'image/png';
      downloadBlob(
        new Blob([stripResult.cleaned as BlobPart], { type: mime }),
        `clean-${imgState.fileName}`
      );
      return;
    }
    const c = document.createElement('canvas');
    c.width = imgState.width;
    c.height = imgState.height;
    c.getContext('2d')?.drawImage(imgState.img, 0, 0);
    const blob = await canvasToBlob(c, 'image/png');
    downloadBlob(blob, `clean-${imgState.fileName.replace(/\.[^.]+$/, '')}.png`);
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('photo')}
        hasImage={Boolean(stripResult)}
        dimensionsLabel={imgState.img ? `${imgState.width}×${imgState.height}` : undefined}
        onDownload={handleDownloadClean}
        downloadLabel="Download Clean Image"
      />

      {!stripResult ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
          title="Strip EXIF, GPS, camera serial numbers, and text chunks locally"
        />
      ) : (
        <div data-testid="remove-metadata-report" className="p-5 bg-[var(--surface)] jk-surface space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-jk text-xs">
            <div className="p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">Format</div>
              <div className="text-sm font-semibold">{stripResult.format}</div>
            </div>
            <div className="p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">Original</div>
              <div className="text-sm font-extrabold">{stripResult.originalBytes} B</div>
            </div>
            <div className="p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">Cleaned</div>
              <div className="text-sm font-extrabold">{stripResult.cleanedBytes} B</div>
            </div>
            <div className="p-3 bg-[var(--accent-success)] text-[#111111]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div>Stripped chunks</div>
              <div className="text-sm font-extrabold">{stripResult.removedChunks.length}</div>
            </div>
          </div>
          <p className="text-xs font-mono-jk text-[var(--ink-muted)]">
            {stripResult.removedChunks.length > 0
              ? `Removed chunks: ${stripResult.removedChunks.join(', ')}`
              : 'Image already clean — ready to download verified zero-metadata copy.'}
          </p>
        </div>
      )}
    </div>
  );
}
