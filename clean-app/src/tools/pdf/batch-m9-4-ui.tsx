import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const PdfOverlayStudioTool = lazyComponent(() => import('./m9-4-editor').then((m) => m.PdfOverlayStudioTool));
const PdfRedactTool = lazyComponent(() => import('./m9-4-redact').then((m) => m.PdfRedactTool));
const PdfStampTool = lazyComponent(() => import('./m9-4-stamps').then((m) => m.PdfStampTool));

export default function BatchM94Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  switch (tool.slug) {
    case 'pdf-editor':
      return (
        <PdfOverlayStudioTool
          key={tool.slug}
          variant="editor"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-studio':
      return (
        <PdfOverlayStudioTool
          key={tool.slug}
          variant="studio"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-annotate':
      return (
        <PdfOverlayStudioTool
          key={tool.slug}
          variant="annotate"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-sign':
      return (
        <PdfOverlayStudioTool
          key={tool.slug}
          variant="sign"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-redact':
      return (
        <PdfRedactTool
          key={tool.slug}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-add-date':
      return (
        <PdfStampTool
          key={tool.slug}
          variant="add-date"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-bates':
      return (
        <PdfStampTool
          key={tool.slug}
          variant="bates"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-header-footer':
      return (
        <PdfStampTool
          key={tool.slug}
          variant="header-footer"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-page-numbers':
      return (
        <PdfStampTool
          key={tool.slug}
          variant="page-numbers"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-watermark':
      return (
        <PdfStampTool
          key={tool.slug}
          variant="watermark"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    default:
      return (
        <div className="p-6 jk-surface text-xs font-medium">
          Unknown PDF tool: {tool.slug}
        </div>
      );
  }
}
