import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const PdfInterleaveTool = lazyComponent(() => import('./m9-1-assemble').then((m) => m.PdfInterleaveTool));
const PdfMergeTool = lazyComponent(() => import('./m9-1-assemble').then((m) => m.PdfMergeTool));
const PdfSplitTool = lazyComponent(() => import('./m9-1-assemble').then((m) => m.PdfSplitTool));
const PdfOrganizerTool = lazyComponent(() => import('./m9-1-organize').then((m) => m.PdfOrganizerTool));
const PdfReorderTool = lazyComponent(() => import('./m9-1-organize').then((m) => m.PdfReorderTool));
const PdfRotateTool = lazyComponent(() => import('./m9-1-organize').then((m) => m.PdfRotateTool));
const PdfDeleteBlankTool = lazyComponent(() => import('./m9-1-pages').then((m) => m.PdfDeleteBlankTool));
const PdfDeletePagesTool = lazyComponent(() => import('./m9-1-pages').then((m) => m.PdfDeletePagesTool));
const PdfDuplicateTool = lazyComponent(() => import('./m9-1-pages').then((m) => m.PdfDuplicateTool));
const PdfExtractOddEvenTool = lazyComponent(() => import('./m9-1-pages').then((m) => m.PdfExtractOddEvenTool));
const PdfExtractTool = lazyComponent(() => import('./m9-1-pages').then((m) => m.PdfExtractTool));
const PdfReverseTool = lazyComponent(() => import('./m9-1-pages').then((m) => m.PdfReverseTool));
const PdfBookletTool = lazyComponent(() => import('./m9-1-layout').then((m) => m.PdfBookletTool));
const PdfCropTool = lazyComponent(() => import('./m9-1-layout').then((m) => m.PdfCropTool));
const PdfFlattenTool = lazyComponent(() => import('./m9-1-layout').then((m) => m.PdfFlattenTool));
const PdfMarginsTool = lazyComponent(() => import('./m9-1-layout').then((m) => m.PdfMarginsTool));
const PdfNUpTool = lazyComponent(() => import('./m9-1-layout').then((m) => m.PdfNUpTool));
const PdfResizeTool = lazyComponent(() => import('./m9-1-layout').then((m) => m.PdfResizeTool));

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
