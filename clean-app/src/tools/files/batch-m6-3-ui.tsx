import { useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { FileTypeDetectorTool, HexViewerTool } from './m6-3-hex-type';
import { FileInspectorTool } from './m6-3-file-inspector';
import { ZipBrowserTool } from './m6-3-zip-tools';
import { ZipCreateTool } from './m6-3-zip-create';
import { DuplicateFilesTool, FileCompareTool } from './m6-3-compare-dup';
import { FileSizeAnalyzerTool, FolderInspectorTool } from './m6-3-batch-folder';
import { BatchRenameTool } from './m6-3-batch-rename';
import { BatchImagesTool } from './m6-3-batch-images';

function ZipToolkitView({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const [tab, setTab] = useState<'edit' | 'browse'>('edit');

  return (
    <div className="space-y-4">
      <div className="max-w-6xl mx-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('edit')}
          className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
            tab === 'edit' ? 'bg-[var(--accent-yellow)] text-[#111111]' : 'bg-[var(--surface)]'
          }`}
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Create / Repackage ZIP
        </button>
        <button
          type="button"
          onClick={() => setTab('browse')}
          className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
            tab === 'browse' ? 'bg-[var(--accent-yellow)] text-[#111111]' : 'bg-[var(--surface)]'
          }`}
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Browse / Extract Entries
        </button>
      </div>

      {tab === 'edit' ? (
        <ZipCreateTool allowOpenExisting initialFile={initialFile} onClearInitialFile={onClearInitialFile} />
      ) : (
        <ZipBrowserTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />
      )}
    </div>
  );
}

export default function BatchM63Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  switch (tool.slug) {
    case 'hex-viewer':
      return <HexViewerTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'file-type-detector':
      return <FileTypeDetectorTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'file-inspector':
      return <FileInspectorTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'zip-browser':
      return <ZipBrowserTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'zip-create':
      return <ZipCreateTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'zip-tool':
      return <ZipToolkitView initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'file-compare':
      return <FileCompareTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'duplicate-files':
      return <DuplicateFilesTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'batch-rename':
      return <BatchRenameTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'batch-images':
      return <BatchImagesTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'file-size-analyzer':
      return <FileSizeAnalyzerTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'folder-inspector':
      return <FolderInspectorTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    default:
      return <FileInspectorTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
  }
}
