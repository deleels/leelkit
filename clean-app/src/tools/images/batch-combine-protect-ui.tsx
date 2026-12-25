import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const ImageWatermarkTool = lazyComponent(() => import('./watermark-combine').then((m) => m.ImageWatermarkTool));
const MultiImageStitchTool = lazyComponent(() => import('./watermark-combine').then((m) => m.MultiImageStitchTool));
const ImageMetadataTool = lazyComponent(() => import('./metadata').then((m) => m.ImageMetadataTool));
const RemoveMetadataTool = lazyComponent(() => import('./metadata').then((m) => m.RemoveMetadataTool));
const ImageRedactTool = lazyComponent(() => import('./redact').then((m) => m.ImageRedactTool));

export default function BatchM83Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  switch (tool.slug) {
    case 'image-redact':
      return <ImageRedactTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-metadata':
      return <ImageMetadataTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'remove-metadata':
      return <RemoveMetadataTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-watermark':
      return <ImageWatermarkTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;

    case 'image-combine':
    case 'screenshot-stitch-horizontal':
      return (
        <MultiImageStitchTool
          defaultDirection="horizontal"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'screenshot-stitch-vertical':
      return (
        <MultiImageStitchTool
          defaultDirection="vertical"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'contact-sheet':
      return (
        <MultiImageStitchTool
          defaultDirection="grid"
          isContactSheet
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );

    default:
      return <ImageMetadataTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
  }
}
