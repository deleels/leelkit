import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m10-2-ui');

const VIDEO_ACCEPTS = {
  extensions: ['.mp4', '.webm', '.mov', '.m4v', '.mkv', '.ogv'],
  kinds: ['mp4', 'webm'] as const,
  mimes: ['video/*']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'gif-frames',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: ['.gif'],
      kinds: ['gif'],
      mimes: ['image/gif']
    },
    keywords: ['gif', 'frames', 'extract', 'png', 'zip', 'omggif', 'split'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'gif-maker-media',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif'],
      kinds: ['png', 'jpeg', 'webp', 'bmp', 'gif'],
      mimes: ['image/*'],
      multiple: true
    },
    keywords: ['gif', 'maker', 'animate', 'frames', 'fps', 'loop', 'gifenc'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'mute-video',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['mute', 'video', 'remove audio', 'silent', 'strip sound'],
    load: loadUi
  },
  {
    slug: 'screen-recorder',
    category: 'media',
    milestone: 'M10.2',
    keywords: ['screen', 'recorder', 'capture', 'display', 'mic', 'webm'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'video-compress',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'compress', 'bitrate', 'shrink', 'size', 'webm'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'video-converter',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'converter', 'webm', 'mp4', 'vp9', 'vp8', 'transcode'],
    load: loadUi
  },
  {
    slug: 'video-crop',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'crop', 'aspect ratio', 'cut', 'frame'],
    load: loadUi
  },
  {
    slug: 'video-frames',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'frames', 'extract', 'screenshot', 'png', 'jpg', 'zip'],
    load: loadUi
  },
  {
    slug: 'video-inspector',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'inspector', 'metadata', 'mp4', 'isobmff', 'webm', 'ebml', 'codec'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'video-resize',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'resize', 'scale', '720p', '1080p', 'resolution'],
    load: loadUi
  },
  {
    slug: 'video-rotate',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'rotate', 'flip', 'mirror', '90', '180', '270'],
    load: loadUi
  },
  {
    slug: 'video-speed',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'speed', 'fast', 'slow motion', 'timelapse', 'playback'],
    load: loadUi
  },
  {
    slug: 'video-thumbnails',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'thumbnails', 'contact sheet', 'grid', 'preview', 'zip'],
    load: loadUi
  },
  {
    slug: 'video-to-gif',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'to gif', 'gif', 'animate', 'clip', 'gifenc'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'video-trim',
    category: 'media',
    milestone: 'M10.2',
    accepts: {
      extensions: VIDEO_ACCEPTS.extensions,
      kinds: [...VIDEO_ACCEPTS.kinds],
      mimes: VIDEO_ACCEPTS.mimes
    },
    keywords: ['video', 'trim', 'cut', 'clip', 'start', 'end'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'webcam-photo',
    category: 'media',
    milestone: 'M10.2',
    keywords: ['webcam', 'photo', 'camera', 'snapshot', 'mirror', 'filter'],
    load: loadUi
  },
  {
    slug: 'webcam-recorder',
    category: 'media',
    milestone: 'M10.2',
    keywords: ['webcam', 'recorder', 'camera', 'video', 'mic', 'webm'],
    load: loadUi
  }
];

export default TOOLS;
