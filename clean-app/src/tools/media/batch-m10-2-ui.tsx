import type { ToolComponentProps } from '../../types/tool';
import {
  ScreenRecorderTool,
  WebcamPhotoTool,
  WebcamRecorderTool
} from './m10-2-capture';
import {
  GifFramesTool,
  GifMakerMediaTool,
  VideoToGifTool
} from './m10-2-gif';
import {
  MuteVideoTool,
  VideoCompressTool,
  VideoConverterTool,
  VideoCropTool,
  VideoFramesTool,
  VideoInspectorTool,
  VideoResizeTool,
  VideoRotateTool,
  VideoSpeedTool,
  VideoThumbnailsTool,
  VideoTrimTool
} from './m10-2-video';

export default function BatchM102Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  switch (tool.slug) {
    case 'gif-frames':
      return <GifFramesTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'gif-maker-media':
      return <GifMakerMediaTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-to-gif':
      return <VideoToGifTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;

    case 'mute-video':
      return <MuteVideoTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-compress':
      return <VideoCompressTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-converter':
      return <VideoConverterTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-crop':
      return <VideoCropTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-frames':
      return <VideoFramesTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-inspector':
      return <VideoInspectorTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-resize':
      return <VideoResizeTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-rotate':
      return <VideoRotateTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-speed':
      return <VideoSpeedTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-thumbnails':
      return <VideoThumbnailsTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'video-trim':
      return <VideoTrimTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;

    case 'screen-recorder':
      return <ScreenRecorderTool />;
    case 'webcam-photo':
      return <WebcamPhotoTool />;
    case 'webcam-recorder':
      return <WebcamRecorderTool />;

    default:
      return <VideoInspectorTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
  }
}
