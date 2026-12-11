import type { ToolComponentProps } from '../../types/tool';
import {
  PdfAttachmentsTool,
  PdfChangePasswordTool,
  PdfCompressTool,
  PdfProtectTool,
  PdfRemoveMetadataTool,
  PdfRestrictTool,
  PdfUnlockTool
} from './m9-3-crypto';
import {
  PdfColorSpaceTool,
  PdfCompareTool,
  PdfFontsTool,
  PdfInspectorTool,
  PdfPageCounterTool,
  PdfPageDimensionsTool,
  PdfSizeAnalyzerTool,
  PdfStructureTool,
  PdfVersionTool,
  PdfWordCounterTool
} from './m9-3-inspect';
import { PdfPresentationTool, PdfViewerTool } from './m9-3-viewer-present';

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
