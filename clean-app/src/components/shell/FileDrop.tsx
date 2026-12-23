import { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';

export interface FileDropProps {
  title: string;
  hint?: string;
  chooseLabel: string;
  inputLabel?: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  /** Quiet buttons beside the main one, such as "Load Sample PDF". */
  samples?: Array<{ label: string; onClick: () => void }>;
}

/**
 * The start of every tool that needs a file. While it shows, tokens.css hides the options that
 * follow it, because they do nothing without a file.
 */
export function FileDrop({ title, hint, chooseLabel, inputLabel, accept, multiple = false, disabled, onFiles, samples = [] }: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const take = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
  };

  return (
    <div
      className="jk-file-drop"
      data-drag-over={dragOver}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        take(e.dataTransfer.files);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        aria-label={inputLabel ?? chooseLabel}
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
      />
      <FileUp className="w-9 h-9" strokeWidth={1.5} aria-hidden="true" />
      <div className="space-y-1">
        <p className="jk-drop-title">{title}</p>
        {hint && <p className="text-[0.8125rem] text-[var(--ink-muted)]">{hint}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()} className="jk-btn-ink">
          {chooseLabel}
        </button>
        {samples.map((sample) => (
          <button key={sample.label} type="button" disabled={disabled} onClick={sample.onClick} className="jk-btn-glass">
            {sample.label}
          </button>
        ))}
      </div>
    </div>
  );
}
