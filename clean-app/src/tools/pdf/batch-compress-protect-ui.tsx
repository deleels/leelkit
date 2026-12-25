import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const PdfChangePasswordTool = lazyComponent(() => import('./compress-protect').then((m) => m.PdfChangePasswordTool));
const PdfCompressTool = lazyComponent(() => import('./compress-protect').then((m) => m.PdfCompressTool));
const PdfProtectTool = lazyComponent(() => import('./compress-protect').then((m) => m.PdfProtectTool));
const PdfRemoveMetadataTool = lazyComponent(() => import('./compress-protect').then((m) => m.PdfRemoveMetadataTool));
const PdfRestrictTool = lazyComponent(() => import('./compress-protect').then((m) => m.PdfRestrictTool));
const PdfUnlockTool = lazyComponent(() => import('./compress-protect').then((m) => m.PdfUnlockTool));
export default function BatchM93Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  const props = { initialFile, onClearInitialFile };

  switch (tool.slug) {
    case 'pdf-change-password':
      return <PdfChangePasswordTool {...props} />;
    case 'pdf-compress':
      return <PdfCompressTool {...props} />;
    case 'pdf-protect':
      return <PdfProtectTool {...props} />;
    case 'pdf-remove-metadata':
      return <PdfRemoveMetadataTool {...props} />;
    case 'pdf-restrict':
      return <PdfRestrictTool {...props} />;
    case 'pdf-unlock':
      return <PdfUnlockTool {...props} />;
    default:
      return (
        <div className="p-6 jk-surface text-xs font-medium">
          Unknown tool: {tool.slug}
        </div>
      );
  }
}
