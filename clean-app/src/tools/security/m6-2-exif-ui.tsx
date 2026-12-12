import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileUp, MapPin, Trash2 } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  inspectImageMetadata,
  stripImageMetadata,
  type ExifInspectionResult,
  type MetadataRemovalResult
} from '../../engines/security-crypto';
import {
  ActionBtn,
  CopyButton,
  DownloadTextBtn,
  ErrorBanner,
  downloadBinaryFile,
  formatBytes,
  readFileBytes
} from './m6-2-shared';

export function ExifViewerView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>('');
  const [result, setResult] = useState<ExifInspectionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inspectFile = async (file: File) => {
    setError(null);
    try {
      const bytes = await readFileBytes(file);
      const info = await inspectImageMetadata(bytes);
      setFileName(file.name);
      setResult(info);
      setStatusText(`${file.name}: ${info.format} · ${info.totalTags} metadata tags found`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to inspect image metadata.');
    }
  };

  useEffect(() => {
    if (!initialFile) return;
    void inspectFile(initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, onClearInitialFile]);

  const jsonExport = useMemo(() => (result ? JSON.stringify(result, null, 2) : ''), [result]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/tiff,.jpg,.jpeg,.png,.webp,.tif,.tiff"
        aria-label="Choose image for EXIF inspection"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void inspectFile(f);
          e.target.value = '';
        }}
      />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <ActionBtn onClick={() => fileRef.current?.click()} bg="bg-[var(--accent-primary)]">
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Choose Photo / Image</span>
        </ActionBtn>
        {fileName && <span className="font-mono-jk text-xs font-bold">{fileName}</span>}
        <div className="ms-auto flex items-center gap-1.5">
          <CopyButton text={jsonExport} label="Copy JSON" />
          <DownloadTextBtn
            filename={`${fileName || 'image'}-metadata.json`}
            content={jsonExport}
            mime="application/json"
          />
        </div>
      </div>

      {error && <ErrorBanner title="EXIF Inspection Error" message={error} />}

      {!result ? (
        <div className="p-8 jk-surface text-center font-mono-jk text-xs text-[var(--ink-muted)]">
          Select a JPEG, PNG, TIFF, or WebP image to inspect embedded EXIF, GPS, IPTC, and XMP tags offline.
        </div>
      ) : (
        <div data-testid="exif-viewer-results" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="jk-pill jk-pill-yellow">{result.format}</span>
            <span className="jk-pill bg-[var(--bg-subtle)]">{formatBytes(result.byteLength)}</span>
            <span className="jk-pill jk-pill-mint">{result.totalTags} tags</span>
            {result.gps && (
              <span data-testid="exif-gps-badge" className="jk-pill bg-[var(--accent-danger)] text-[#111111]">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  GPS: {result.gps.latitude.toFixed(5)}, {result.gps.longitude.toFixed(5)}
                </span>
              </span>
            )}
          </div>

          {!result.hasMetadata ? (
            <div className="p-5 jk-surface font-mono-jk text-xs">
              No EXIF, GPS, IPTC, or XMP metadata tags were detected in this file.
            </div>
          ) : (
            <div className="space-y-3">
              {result.sections.map((section) => (
                <div key={section.name} className="jk-surface overflow-x-auto">
                  <div
                    className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase"
                    style={{ borderBlockEnd: 'var(--border)' }}
                  >
                    {section.name} ({section.entries.length})
                  </div>
                  <table className="w-full text-start border-collapse font-mono-jk text-xs">
                    <tbody>
                      {section.entries.map((entry) => (
                        <tr key={entry.key} style={{ borderBlockStart: '1px solid var(--bg-subtle)' }}>
                          <td className="p-2.5 font-extrabold w-56 align-top">{entry.key}</td>
                          <td className="p-2.5 break-all">{entry.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ExifRemoverView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [sourceFile, setSourceFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [preserveIcc, setPreserveIcc] = useState(false);
  const [result, setResult] = useState<MetadataRemovalResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const processFile = (bytes: Uint8Array, keepIcc: boolean) => {
    setError(null);
    try {
      const cleaned = stripImageMetadata(bytes, { preserveIcc: keepIcc });
      setResult(cleaned);
      setStatusText(
        `Stripped ${cleaned.removedItems.length} metadata blocks (${formatBytes(cleaned.bytesRemoved)} saved) losslessly`
      );
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Failed to strip metadata.');
    }
  };

  const handleFile = async (file: File) => {
    const bytes = await readFileBytes(file);
    setSourceFile({ name: file.name, bytes });
    processFile(bytes, preserveIcc);
  };

  useEffect(() => {
    if (!initialFile) return;
    void handleFile(initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, onClearInitialFile]);

  const outFileName = sourceFile
    ? sourceFile.name.replace(/(\.[^.]+)$/, '-clean$1')
    : 'cleaned-image.jpg';

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        aria-label="Choose JPEG or PNG to strip EXIF"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.target.value = '';
        }}
      />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <ActionBtn onClick={() => fileRef.current?.click()} bg="bg-[var(--accent-primary)]">
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Choose JPEG or PNG</span>
        </ActionBtn>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={preserveIcc}
            onChange={(e) => {
              const next = e.target.checked;
              setPreserveIcc(next);
              if (sourceFile) processFile(sourceFile.bytes, next);
            }}
          />
          <span>Preserve JPEG ICC Color Profile (APP2)</span>
        </label>
        {result && (
          <ActionBtn
            onClick={() =>
              downloadBinaryFile(
                outFileName,
                result.cleanedBytes,
                result.format === 'PNG' ? 'image/png' : 'image/jpeg'
              )
            }
            bg="bg-[var(--accent-success)]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download Clean {result.format}</span>
          </ActionBtn>
        )}
      </div>

      {error && <ErrorBanner title="EXIF Removal Error" message={error} />}

      {!result ? (
        <div className="p-8 jk-surface text-center font-mono-jk text-xs text-[var(--ink-muted)]">
          Binary segment/chunk parser removes JPEG APP1–APP15 & COM segments and PNG eXIf, tEXt, zTXt, and iTXt chunks with zero re-compression.
        </div>
      ) : (
        <div data-testid="exif-remover-results" className="p-4 jk-surface space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="jk-pill jk-pill-mint">Lossless {result.format}</span>
            <span className="jk-pill bg-[var(--bg-subtle)]">
              Original: {formatBytes(result.originalSize)}
            </span>
            <span className="jk-pill bg-[var(--bg-subtle)]">
              Cleaned: {formatBytes(result.cleanedSize)}
            </span>
            <span className="jk-pill jk-pill-yellow">
              Removed: {formatBytes(result.bytesRemoved)}
            </span>
          </div>

          {result.removedItems.length === 0 ? (
            <div className="font-mono-jk text-xs text-[var(--ink-muted)]">
              No metadata segments/chunks found — image was already clean.
            </div>
          ) : (
            <ul className="space-y-1.5 font-mono-jk text-xs">
              {result.removedItems.map((item, idx) => (
                <li
                  key={`${item.name}-${idx}`}
                  className="p-2 bg-[var(--bg-subtle)] flex items-center justify-between"
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{item.name}</span>
                  </span>
                  <span>{formatBytes(item.byteLength)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
