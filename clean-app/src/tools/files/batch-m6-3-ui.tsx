import { useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const FileTypeDetectorTool = lazyComponent(() => import('./m6-3-hex-type').then((m) => m.FileTypeDetectorTool));
const HexViewerTool = lazyComponent(() => import('./m6-3-hex-type').then((m) => m.HexViewerTool));
const FileInspectorTool = lazyComponent(() => import('./m6-3-file-inspector').then((m) => m.FileInspectorTool));
const ZipBrowserTool = lazyComponent(() => import('./m6-3-zip-tools').then((m) => m.ZipBrowserTool));
const ZipCreateTool = lazyComponent(() => import('./m6-3-zip-create').then((m) => m.ZipCreateTool));
const DuplicateFilesTool = lazyComponent(() => import('./m6-3-compare-dup').then((m) => m.DuplicateFilesTool));
const FileCompareTool = lazyComponent(() => import('./m6-3-compare-dup').then((m) => m.FileCompareTool));
const FileSizeAnalyzerTool = lazyComponent(() => import('./m6-3-batch-folder').then((m) => m.FileSizeAnalyzerTool));
const FolderInspectorTool = lazyComponent(() => import('./m6-3-batch-folder').then((m) => m.FolderInspectorTool));
const BatchRenameTool = lazyComponent(() => import('./m6-3-batch-rename').then((m) => m.BatchRenameTool));
const BatchImagesTool = lazyComponent(() => import('./m6-3-batch-images').then((m) => m.BatchImagesTool));

function ZipToolkitView({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const [tab, setTab] = useState<'edit' | 'browse'>('edit');

  return (
    <div className="space-y-4">
      <div className="max-w-6xl mx-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('edit')}
          className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
            tab === 'edit' ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
          }`}
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Create / Repackage ZIP
        </button>
        <button
          type="button"
          onClick={() => setTab('browse')}
          className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
            tab === 'browse' ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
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
