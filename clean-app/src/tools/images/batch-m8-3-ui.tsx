import type { ToolComponentProps } from '../../types/tool';
import {
  ImageBorderTool,
  ImageWatermarkTool,
  MultiImageStitchTool
} from './m8-3-border-stitch';
import { IconPackGeneratorTool, TextFaviconTool } from './m8-3-icons-meta';
import {
  ImageMetadataTool,
  ImageToAsciiTool,
  PlaceholderImageTool,
  RemoveMetadataTool
} from './m8-3-meta-ascii';
import { MockupStudioTool } from './m8-3-mockups';
import {
  AddCaptionTool,
  AddTextToImageTool,
  MemeGeneratorTool
} from './m8-3-overlays-stitch';
import { PhotoEditorTool } from './m8-3-photo-redact';
import { ImageCompareTool, ImageRedactTool } from './m8-3-redact-compare';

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
