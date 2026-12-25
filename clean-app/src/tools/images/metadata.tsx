import { useEffect, useState } from 'react';
import {
  canvasToBlob,
  parseImageMetadata,
  type ParsedImageMetadata
} from '../../engines/image-studio';
import { stripBinaryMetadata, type StripMetadataResult } from '../../engines/photo-details';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyImageDropPrompt,
  ImageUploadBar,
  useImageInput
} from './combine-protect-shared';
import { tx } from '../../i18n/ui';
import { saveAndOffer, saveFile } from '../../state/save-file';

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
      setStatusText(tx('{format} · {v2}×{v3} · {byteSize} bytes', { format: res.format, v2: res.width ?? '?', v3: res.height ?? '?', byteSize: res.byteSize }));
    });
  }, [imgState.bytes, imgState.fileName, imgState.mimeType, setStatusText]);

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        hasImage={Boolean(meta)}
        dimensionsLabel={meta?.width && meta?.height ? `${meta.width}×${meta.height}` : undefined}
        extraActions={
          meta && (
            <button
              type="button"
              onClick={() => saveFile(new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' }), `${meta.fileName}-metadata.json`)}
              className="px-3 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {tx('Export JSON')}
            </button>
          )
        }
      />

      {!meta ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
        />
      ) : (
        <div data-testid="metadata-report" className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4">
          <div className="p-4 bg-[var(--surface)] jk-surface space-y-3">
            <img src={imgState.dataUrl} alt={tx('Inspected preview')} className="w-full max-h-56 object-contain border border-[var(--line-strong)]" />
            <div className="font-mono-jk text-xs space-y-1">
              <div><strong>{tx('Format:')}</strong> {meta.format}</div>
              <div><strong>{tx('Dimensions:')}</strong> {meta.width ?? '—'} × {meta.height ?? '—'}</div>
              <div><strong>{tx('Aspect:')}</strong> {meta.aspectRatio ?? '—'}</div>
              <div><strong>{tx('Size:')}</strong> {(meta.byteSize / 1024).toFixed(1)} {tx('KB')}</div>
            </div>
          </div>

          <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            {meta.sections.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)] font-mono-jk">
                {tx('No embedded EXIF/XMP/IPTC tags found in this image.')}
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
                        <span className="font-medium truncate">{entry.key}</span>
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
      tx('Cleaned {v1} · removed {length} metadata chunk(s)', { v1: res.format.toUpperCase(), length: res.removedChunks.length })
    );
  }, [imgState.bytes, setStatusText]);

  const handleDownloadClean = async () => {
    if (!imgState.img || !stripResult) return;
    if (stripResult.format === 'jpeg' || stripResult.format === 'png') {
      const mime = stripResult.format === 'jpeg' ? 'image/jpeg' : 'image/png';
      saveAndOffer(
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
    saveAndOffer(blob, `clean-${imgState.fileName.replace(/\.[^.]+$/, '')}.png`);
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        hasImage={Boolean(stripResult)}
        dimensionsLabel={imgState.img ? `${imgState.width}×${imgState.height}` : undefined}
        onDownload={handleDownloadClean}
        downloadLabel={tx('Download Clean Image')}
      />

      {!stripResult ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('photo')}
        />
      ) : (
        <div data-testid="remove-metadata-report" className="p-5 bg-[var(--surface)] jk-surface space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-jk text-xs">
            <div className="p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">{tx('Format')}</div>
              <div className="text-sm font-semibold">{stripResult.format}</div>
            </div>
            <div className="p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">{tx('Original')}</div>
              <div className="text-sm font-semibold">{stripResult.originalBytes} B</div>
            </div>
            <div className="p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">{tx('Cleaned')}</div>
              <div className="text-sm font-semibold">{stripResult.cleanedBytes} B</div>
            </div>
            <div className="p-3 bg-[var(--accent-success)] text-[var(--ink)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div>{tx('Stripped chunks')}</div>
              <div className="text-sm font-semibold">{stripResult.removedChunks.length}</div>
            </div>
          </div>
          <p className="text-xs font-mono-jk text-[var(--ink-muted)]">
            {stripResult.removedChunks.length > 0
              ? tx('Removed chunks: {v1}', { v1: stripResult.removedChunks.join(', ') })
              : tx('This image has no hidden details. It is ready to download.')}
          </p>
        </div>
      )}
    </div>
  );
}
