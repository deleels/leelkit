import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const PdfInterleaveTool = lazyComponent(() => import('./merge-split').then((m) => m.PdfInterleaveTool));
const PdfMergeTool = lazyComponent(() => import('./merge-split').then((m) => m.PdfMergeTool));
const PdfSplitTool = lazyComponent(() => import('./merge-split').then((m) => m.PdfSplitTool));
const PdfOrganizerTool = lazyComponent(() => import('./organize').then((m) => m.PdfOrganizerTool));
const PdfReorderTool = lazyComponent(() => import('./organize').then((m) => m.PdfReorderTool));
const PdfRotateTool = lazyComponent(() => import('./organize').then((m) => m.PdfRotateTool));
const PdfDeleteBlankTool = lazyComponent(() => import('./pick-pages').then((m) => m.PdfDeleteBlankTool));
const PdfDeletePagesTool = lazyComponent(() => import('./pick-pages').then((m) => m.PdfDeletePagesTool));
const PdfDuplicateTool = lazyComponent(() => import('./pick-pages').then((m) => m.PdfDuplicateTool));
const PdfExtractOddEvenTool = lazyComponent(() => import('./pick-pages').then((m) => m.PdfExtractOddEvenTool));
const PdfExtractTool = lazyComponent(() => import('./pick-pages').then((m) => m.PdfExtractTool));
const PdfReverseTool = lazyComponent(() => import('./pick-pages').then((m) => m.PdfReverseTool));
const PdfBookletTool = lazyComponent(() => import('./page-layout').then((m) => m.PdfBookletTool));
const PdfCropTool = lazyComponent(() => import('./page-layout').then((m) => m.PdfCropTool));
const PdfFlattenTool = lazyComponent(() => import('./page-layout').then((m) => m.PdfFlattenTool));
const PdfMarginsTool = lazyComponent(() => import('./page-layout').then((m) => m.PdfMarginsTool));
const PdfNUpTool = lazyComponent(() => import('./page-layout').then((m) => m.PdfNUpTool));
const PdfResizeTool = lazyComponent(() => import('./page-layout').then((m) => m.PdfResizeTool));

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
