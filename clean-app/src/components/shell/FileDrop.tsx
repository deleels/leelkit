import { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { filesIn } from '../../state/dropped-files';
import { usePicking } from '../../state/picked-file';

export interface FileDropProps {
  title: string;
  chooseLabel: string;
  inputLabel?: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  samples?: Array<{ label: string; onClick: () => void }>;
}

export function FileDrop({ title, chooseLabel, inputLabel, accept, multiple = false, disabled, onFiles, samples = [] }: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const isBlocked = usePicking().reading > 0 || disabled;
  const take = (files: File[]) => {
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
        take(filesIn(e.dataTransfer));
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
          take(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      <FileUp className="w-9 h-9" strokeWidth={1.5} aria-hidden="true" />
      <p className="jk-drop-title">{title}</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" disabled={isBlocked} onClick={() => inputRef.current?.click()} className="jk-btn-ink">
          {chooseLabel}
        </button>
        {samples.map((sample) => (
          <button key={sample.label} type="button" disabled={isBlocked} onClick={sample.onClick} className="jk-btn-glass">
            {sample.label}
          </button>
        ))}
      </div>
    </div>
  );
}
