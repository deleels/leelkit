import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, FileUp, Sparkles, X } from 'lucide-react';
import type { FileDetectionResult } from '../../types/tool';
import { useT } from '../../i18n';
import {
  detectFileType,
  matchToolsForFile,
  setPendingHandoff
} from '../../state/file-handoff';
import { getAllModeDefinitions, getToolBySlug } from '../../tools/registry';
import { modeOf } from '../../tools/groups';
import { CategoryIcon } from '../layout/Icons';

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
    // A preset and the mode it belongs to are one choice.
    const modes = matchToolsForFile(detected, getAllModeDefinitions()).map((item) => modeOf(item.slug));
    return [...new Set(modes)].slice(0, 8);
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
              <h2 className="text-base font-bold tracking-[-0.01em] truncate">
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
                <div className="text-xs font-semibold text-[var(--ink-muted)]">
                  {t(suggestions.length > 0 ? 'dialogs.universalFile.suggestedTools' : 'dialogs.universalFile.noTools')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {suggestions.map((slug) => {
                    const tool = getToolBySlug(slug);
                    return (
                      <button
                        key={slug}
                        type="button"
                        onClick={() => handleOpenInTool(slug)}
                        className="flex items-center justify-between gap-2 p-3 text-start bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                        style={{ borderRadius: 'var(--radius-sm)' }}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {tool && <CategoryIcon category={tool.category} className="w-7 h-7 shrink-0" />}
                          <span className="text-sm font-semibold">{modeMeta(slug).name}</span>
                        </span>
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
