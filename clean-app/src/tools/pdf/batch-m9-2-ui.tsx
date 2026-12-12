import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const PdfExtractImagesTool = lazyComponent(() => import('./m9-2-from-pdf').then((m) => m.PdfExtractImagesTool));
const PdfRenderImagesTool = lazyComponent(() => import('./m9-2-from-pdf').then((m) => m.PdfRenderImagesTool));
const PdfToHtmlTool = lazyComponent(() => import('./m9-2-from-pdf').then((m) => m.PdfToHtmlTool));
const PdfToTextTool = lazyComponent(() => import('./m9-2-from-pdf').then((m) => m.PdfToTextTool));
const DocxToPdfTool = lazyComponent(() => import('./m9-2-to-pdf').then((m) => m.DocxToPdfTool));
const ImagesToPdfTool = lazyComponent(() => import('./m9-2-to-pdf').then((m) => m.ImagesToPdfTool));
const MarkupTextToPdfTool = lazyComponent(() => import('./m9-2-to-pdf').then((m) => m.MarkupTextToPdfTool));
const PptxToPdfTool = lazyComponent(() => import('./m9-2-to-pdf').then((m) => m.PptxToPdfTool));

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
    case 'pdf-screenshot':
      return (
        <PdfRenderImagesTool
          mode="screenshot"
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
    case 'pdf-to-html':
      return (
        <PdfToHtmlTool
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
    case 'text-to-pdf':
      return (
        <MarkupTextToPdfTool
          mode="text"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'markdown-to-pdf':
      return (
        <MarkupTextToPdfTool
          mode="markdown"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'html-to-pdf':
      return (
        <MarkupTextToPdfTool
          mode="html"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'docx-to-pdf':
      return (
        <DocxToPdfTool
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pptx-to-pdf':
      return (
        <PptxToPdfTool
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
