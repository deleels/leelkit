import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const ScreenRecorderTool = lazyComponent(() => import('./m10-2-capture').then((m) => m.ScreenRecorderTool));
const WebcamPhotoTool = lazyComponent(() => import('./m10-2-capture').then((m) => m.WebcamPhotoTool));
const WebcamRecorderTool = lazyComponent(() => import('./m10-2-capture').then((m) => m.WebcamRecorderTool));
const GifFramesTool = lazyComponent(() => import('./m10-2-gif').then((m) => m.GifFramesTool));
const GifMakerMediaTool = lazyComponent(() => import('./m10-2-gif').then((m) => m.GifMakerMediaTool));
const VideoToGifTool = lazyComponent(() => import('./m10-2-gif').then((m) => m.VideoToGifTool));
const MuteVideoTool = lazyComponent(() => import('./m10-2-video').then((m) => m.MuteVideoTool));
const VideoCompressTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoCompressTool));
const VideoConverterTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoConverterTool));
const VideoCropTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoCropTool));
const VideoFramesTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoFramesTool));
const VideoInspectorTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoInspectorTool));
const VideoResizeTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoResizeTool));
const VideoRotateTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoRotateTool));
const VideoSpeedTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoSpeedTool));
const VideoThumbnailsTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoThumbnailsTool));
const VideoTrimTool = lazyComponent(() => import('./m10-2-video').then((m) => m.VideoTrimTool));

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
