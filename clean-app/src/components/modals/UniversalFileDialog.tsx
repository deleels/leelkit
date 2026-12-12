import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, FileUp, Sparkles, X } from 'lucide-react';
import type { FileDetectionResult } from '../../types/tool';
import { useT } from '../../i18n';
import {
  detectFileType,
  matchToolsForFile,
  setPendingHandoff
} from '../../state/file-handoff';
import { getAllModeDefinitions, getCategoryMeta } from '../../tools/registry';

export interface UniversalFileDialogProps {
  open: boolean;
  file: File | null;
  source: 'drop' | 'pick' | 'paste';
  notice?: string | null;
  onClose: () => void;
  onSelectFile: (file: File, source: 'drop' | 'pick' | 'paste') => void;
  onNavigate: (canonicalPath: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UniversalFileDialog({
  open,
  file,
  source,
  notice,
  onClose,
  onSelectFile,
  onNavigate
}: UniversalFileDialogProps) {
  const { t, modeMeta } = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [detected, setDetected] = useState<FileDetectionResult | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    let active = true;
    if (!file) {
      setDetected(null);
      return;
    }
    detectFileType(file).then((res) => {
      if (active) setDetected(res);
    });
    return () => {
      active = false;
    };
  }, [file]);

  const suggestions = useMemo(() => {
    if (!detected) return [];
    return matchToolsForFile(detected, getAllModeDefinitions());
  }, [detected]);

  const handleOpenInTool = (slug: string) => {
    if (file && detected) {
      setPendingHandoff({
        file,
        source,
        detected,
        targetSlug: slug
      });
    }
    onClose();
    onNavigate(`/tools/${slug}/`);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label={t('dialogs.universalFile.title')}
      className="jk-dialog"
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="flex flex-col max-h-[82vh]">
        <div
          className="flex items-center justify-between gap-3 px-5 py-3.5"
          style={{
            backgroundColor: 'var(--accent-primary)',
            color: '#111111',
            borderBlockEnd: '1px solid var(--line-strong)'
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-base font-extrabold uppercase tracking-tight truncate">
                {t('dialogs.universalFile.title')}
              </h2>
              <p className="text-xs font-medium opacity-85 truncate">
                {t('dialogs.universalFile.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close file router"
            className="p-1.5 bg-white text-[#111111] border border-[var(--line-strong)] rounded cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto jk-scroll-area">
          {notice && (
            <div
              className="px-3 py-2 text-xs font-semibold bg-[var(--bg-subtle)]"
              style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
            >
              {notice}
            </div>
          )}

          <input
            ref={inputRef}
            type="file"
            className="sr-only"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) onSelectFile(picked, 'pick');
              e.target.value = '';
            }}
          />

          {!file || !detected ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) onSelectFile(dropped, 'drop');
              }}
              className="p-6 text-center space-y-3 jk-dropzone-striped"
            >
              <FileUp className="w-8 h-8 mx-auto" aria-hidden="true" />
              <p className="text-sm font-bold">{t('dialogs.universalFile.dropPrompt')}</p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] rounded cursor-pointer jk-tactile-sm"
              >
                {t('home.chooseFile')}
              </button>
            </div>
          ) : (
            <>
              <div
                className="p-3.5 bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-3"
                style={{ border: 'var(--border)', borderRadius: 'var(--radius-md)' }}
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-bold text-sm truncate">{file.name}</div>
                  <div className="flex flex-wrap items-center gap-2 font-mono-jk text-xs text-[var(--ink-muted)]">
                    <span className="jk-pill jk-pill-yellow">
                      {detected.kind.toUpperCase()} · {detected.confidence}
                    </span>
                    <span>{formatBytes(file.size)}</span>
                    <span>{detected.mime}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {t('dialogs.universalFile.chooseAnother')}
                </button>
              </div>

              <div className="space-y-2">
                <div className="font-mono-jk text-xs font-bold uppercase text-[var(--ink-muted)]">
                  {t('dialogs.universalFile.suggestedTools')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {suggestions.map((item) => {
                    const catMeta = getCategoryMeta(item.category as never);
                    const meta = modeMeta(item.slug);
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => handleOpenInTool(item.slug)}
                        className="flex items-center justify-between gap-2 p-3 text-start bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                        style={{ borderRadius: 'var(--radius-sm)' }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: catMeta.accent }}
                            />
                            <span className="text-sm font-extrabold truncate">
                              {meta.name}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--ink-muted)] truncate mt-0.5">
                            {item.reason}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
