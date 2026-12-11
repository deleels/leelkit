import type { ToolComponentProps } from '../../types/tool';
import {
  ImageConvertTool,
  ImageToBase64Tool,
  ImageToIcoTool
} from './m8-1-converters';
import { ImageGeometryTool } from './m8-1-geometry';
import { ImageCompressTool } from './m8-1-compress';
import {
  ImageDimensionsTool,
  ImageSplitTool,
  ImageViewerTool
} from './m8-1-inspect';
import { GifMakerTool, GifToPngTool } from './m8-1-gif';
import { BatchImagePipelineTool, SpriteSheetTool } from './m8-1-batch';

export default function BatchM81Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  switch (tool.slug) {
    case 'avif-to-jpg':
      return <ImageConvertTool preset="avif-to-jpg" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'avif-to-png':
      return <ImageConvertTool preset="avif-to-png" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'bmp-to-png':
      return <ImageConvertTool preset="bmp-to-png" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'jpg-to-png':
      return <ImageConvertTool preset="jpg-to-png" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'jpg-to-webp':
      return <ImageConvertTool preset="jpg-to-webp" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'png-to-jpg':
      return <ImageConvertTool preset="png-to-jpg" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'png-to-webp':
      return <ImageConvertTool preset="png-to-webp" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'webp-to-jpg':
      return <ImageConvertTool preset="webp-to-jpg" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'webp-to-png':
      return <ImageConvertTool preset="webp-to-png" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-convert':
      return <ImageConvertTool preset="any" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-to-base64':
      return <ImageToBase64Tool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-to-ico':
      return <ImageToIcoTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-resize':
      return <ImageGeometryTool mode="resize" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-crop':
      return <ImageGeometryTool mode="crop" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'circle-crop':
      return <ImageGeometryTool mode="circle" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'rounded-corners':
      return <ImageGeometryTool mode="rounded" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-rotate':
      return <ImageGeometryTool mode="rotate" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-flip':
      return <ImageGeometryTool mode="flip" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-transform':
      return <ImageGeometryTool mode="transform" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-compress':
      return <ImageCompressTool optimizerMode={false} initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-optimizer':
      return <ImageCompressTool optimizerMode initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-viewer':
      return <ImageViewerTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-dimensions':
      return <ImageDimensionsTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'image-split':
      return <ImageSplitTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'gif-maker':
      return <GifMakerTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'gif-to-png':
      return <GifToPngTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'sprite-sheet-generator':
      return <SpriteSheetTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'batch-convert':
      return <BatchImagePipelineTool mode="convert" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'batch-compress':
      return <BatchImagePipelineTool mode="compress" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'batch-resize':
      return <BatchImagePipelineTool mode="resize" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'batch-crop':
      return <BatchImagePipelineTool mode="crop" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'batch-rotate':
      return <BatchImagePipelineTool mode="rotate" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    default:
      return <ImageConvertTool preset="any" initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
  }
}
