import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const ImageBorderTool = lazyComponent(() => import('./m8-3-border-stitch').then((m) => m.ImageBorderTool));
const ImageWatermarkTool = lazyComponent(() => import('./m8-3-border-stitch').then((m) => m.ImageWatermarkTool));
const MultiImageStitchTool = lazyComponent(() => import('./m8-3-border-stitch').then((m) => m.MultiImageStitchTool));
const IconPackGeneratorTool = lazyComponent(() => import('./m8-3-icons-meta').then((m) => m.IconPackGeneratorTool));
const TextFaviconTool = lazyComponent(() => import('./m8-3-icons-meta').then((m) => m.TextFaviconTool));
const ImageMetadataTool = lazyComponent(() => import('./m8-3-meta-ascii').then((m) => m.ImageMetadataTool));
const ImageToAsciiTool = lazyComponent(() => import('./m8-3-meta-ascii').then((m) => m.ImageToAsciiTool));
const PlaceholderImageTool = lazyComponent(() => import('./m8-3-meta-ascii').then((m) => m.PlaceholderImageTool));
const RemoveMetadataTool = lazyComponent(() => import('./m8-3-meta-ascii').then((m) => m.RemoveMetadataTool));
const MockupStudioTool = lazyComponent(() => import('./m8-3-mockups').then((m) => m.MockupStudioTool));
const AddCaptionTool = lazyComponent(() => import('./m8-3-overlays-stitch').then((m) => m.AddCaptionTool));
const AddTextToImageTool = lazyComponent(() => import('./m8-3-overlays-stitch').then((m) => m.AddTextToImageTool));
const MemeGeneratorTool = lazyComponent(() => import('./m8-3-overlays-stitch').then((m) => m.MemeGeneratorTool));
const PhotoEditorTool = lazyComponent(() => import('./m8-3-photo-redact').then((m) => m.PhotoEditorTool));
const ImageCompareTool = lazyComponent(() => import('./m8-3-redact-compare').then((m) => m.ImageCompareTool));
const ImageRedactTool = lazyComponent(() => import('./m8-3-redact-compare').then((m) => m.ImageRedactTool));

export default function BatchM83Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  switch (tool.slug) {
    case 'photo-editor':
      return <PhotoEditorTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-redact':
      return <ImageRedactTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-compare':
      return <ImageCompareTool />;

    case 'screenshot-studio':
      return (
        <MockupStudioTool
          defaultKind="studio"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'browser-mockup':
      return (
        <MockupStudioTool
          defaultKind="browser"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'laptop-mockup':
      return (
        <MockupStudioTool
          defaultKind="laptop"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'phone-mockup':
      return (
        <MockupStudioTool
          defaultKind="phone"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'macos-window-frame':
      return (
        <MockupStudioTool
          defaultKind="macos"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'windows-window-frame':
      return (
        <MockupStudioTool
          defaultKind="windows"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );

    case 'app-icon-generator':
      return (
        <IconPackGeneratorTool
          mode="app-icon"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'favicon-generator':
      return (
        <IconPackGeneratorTool
          mode="favicon"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'text-favicon':
      return <TextFaviconTool />;
    case 'image-metadata':
      return <ImageMetadataTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'remove-metadata':
      return <RemoveMetadataTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-to-ascii':
      return <ImageToAsciiTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'placeholder-image':
      return <PlaceholderImageTool />;

    case 'add-caption':
      return <AddCaptionTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'add-text-to-image':
      return <AddTextToImageTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'meme-generator':
      return <MemeGeneratorTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-border':
      return <ImageBorderTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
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
      return <PhotoEditorTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
  }
}
