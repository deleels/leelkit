import type { ToolComponentProps } from '../../types/tool';
import {
  PdfInterleaveTool,
  PdfMergeTool,
  PdfSplitTool
} from './m9-1-assemble';
import {
  PdfOrganizerTool,
  PdfReorderTool,
  PdfRotateTool
} from './m9-1-organize';
import {
  PdfDeleteBlankTool,
  PdfDeletePagesTool,
  PdfDuplicateTool,
  PdfExtractOddEvenTool,
  PdfExtractTool,
  PdfReverseTool
} from './m9-1-pages';
import {
  PdfBookletTool,
  PdfCropTool,
  PdfFlattenTool,
  PdfMarginsTool,
  PdfNUpTool,
  PdfResizeTool
} from './m9-1-layout';

export default function BatchM91Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  switch (tool.slug) {
    case 'pdf-merge':
      return <PdfMergeTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-split':
      return <PdfSplitTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-interleave':
      return <PdfInterleaveTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-rotate':
      return <PdfRotateTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-reorder':
      return <PdfReorderTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-organizer':
      return <PdfOrganizerTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-delete-pages':
      return <PdfDeletePagesTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-extract':
      return <PdfExtractTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-extract-odd-even':
      return <PdfExtractOddEvenTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-reverse':
      return <PdfReverseTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-duplicate':
      return <PdfDuplicateTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-delete-blank':
      return <PdfDeleteBlankTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-crop':
      return <PdfCropTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-margins':
      return <PdfMarginsTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-resize':
      return <PdfResizeTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-n-up':
      return <PdfNUpTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-booklet':
      return <PdfBookletTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'pdf-flatten':
      return <PdfFlattenTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    default:
      return <PdfMergeTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
  }
}
