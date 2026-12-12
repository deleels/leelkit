import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const PdfAttachmentsTool = lazyComponent(() => import('./m9-3-crypto').then((m) => m.PdfAttachmentsTool));
const PdfChangePasswordTool = lazyComponent(() => import('./m9-3-crypto').then((m) => m.PdfChangePasswordTool));
const PdfCompressTool = lazyComponent(() => import('./m9-3-crypto').then((m) => m.PdfCompressTool));
const PdfProtectTool = lazyComponent(() => import('./m9-3-crypto').then((m) => m.PdfProtectTool));
const PdfRemoveMetadataTool = lazyComponent(() => import('./m9-3-crypto').then((m) => m.PdfRemoveMetadataTool));
const PdfRestrictTool = lazyComponent(() => import('./m9-3-crypto').then((m) => m.PdfRestrictTool));
const PdfUnlockTool = lazyComponent(() => import('./m9-3-crypto').then((m) => m.PdfUnlockTool));
const PdfColorSpaceTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfColorSpaceTool));
const PdfCompareTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfCompareTool));
const PdfFontsTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfFontsTool));
const PdfInspectorTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfInspectorTool));
const PdfPageCounterTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfPageCounterTool));
const PdfPageDimensionsTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfPageDimensionsTool));
const PdfSizeAnalyzerTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfSizeAnalyzerTool));
const PdfStructureTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfStructureTool));
const PdfVersionTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfVersionTool));
const PdfWordCounterTool = lazyComponent(() => import('./m9-3-inspect').then((m) => m.PdfWordCounterTool));
const PdfPresentationTool = lazyComponent(() => import('./m9-3-viewer-present').then((m) => m.PdfPresentationTool));
const PdfViewerTool = lazyComponent(() => import('./m9-3-viewer-present').then((m) => m.PdfViewerTool));

export default function BatchM93Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  const props = { initialFile, onClearInitialFile };

  switch (tool.slug) {
    case 'pdf-viewer':
      return <PdfViewerTool {...props} />;
    case 'pdf-presentation':
      return <PdfPresentationTool {...props} />;
    case 'pdf-attachments':
      return <PdfAttachmentsTool {...props} />;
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
    case 'pdf-color-space':
      return <PdfColorSpaceTool {...props} />;
    case 'pdf-compare':
      return <PdfCompareTool {...props} />;
    case 'pdf-fonts':
      return <PdfFontsTool {...props} />;
    case 'pdf-inspector':
      return <PdfInspectorTool {...props} />;
    case 'pdf-page-counter':
      return <PdfPageCounterTool {...props} />;
    case 'pdf-page-dimensions':
      return <PdfPageDimensionsTool {...props} />;
    case 'pdf-size-analyzer':
      return <PdfSizeAnalyzerTool {...props} />;
    case 'pdf-structure':
      return <PdfStructureTool {...props} />;
    case 'pdf-version':
      return <PdfVersionTool {...props} />;
    case 'pdf-word-counter':
      return <PdfWordCounterTool {...props} />;
    default:
      return (
        <div className="p-6 jk-surface text-xs font-bold">
          Unknown M9.3 tool slug: {tool.slug}
        </div>
      );
  }
}
