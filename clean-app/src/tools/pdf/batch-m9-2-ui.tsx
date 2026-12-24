import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const PdfExtractImagesTool = lazyComponent(() => import('./m9-2-from-pdf').then((m) => m.PdfExtractImagesTool));
const PdfRenderImagesTool = lazyComponent(() => import('./m9-2-from-pdf').then((m) => m.PdfRenderImagesTool));
const PdfToTextTool = lazyComponent(() => import('./m9-2-from-pdf').then((m) => m.PdfToTextTool));
const ImagesToPdfTool = lazyComponent(() => import('./m9-2-to-pdf').then((m) => m.ImagesToPdfTool));
export default function BatchM92Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  switch (tool.slug) {
    case 'pdf-to-images':
      return (
        <PdfRenderImagesTool
          mode="images"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-to-png':
      return (
        <PdfRenderImagesTool
          mode="png"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-to-jpg':
      return (
        <PdfRenderImagesTool
          mode="jpg"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-to-webp':
      return (
        <PdfRenderImagesTool
          mode="webp"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-images':
      return (
        <PdfExtractImagesTool
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-to-text':
      return (
        <PdfToTextTool
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'images-to-pdf':
      return (
        <ImagesToPdfTool
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    default:
      return (
        <PdfRenderImagesTool
          mode="images"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
  }
}
