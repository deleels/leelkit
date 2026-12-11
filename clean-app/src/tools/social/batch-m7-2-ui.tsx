import type { ToolComponentProps } from '../../types/tool';
import { SocialCanvasWorkspace } from './m7-2-canvas-ui';
import { SocialCopyFormatterWorkspace } from './m7-2-copy-ui';
import {
  SocialCharacterCounterWorkspace,
  ThreadSplitterWorkspace
} from './m7-2-counter-thread-ui';
import { SocialImageResizerWorkspace } from './m7-2-resizer-ui';

export default function BatchM72Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  switch (tool.slug) {
    case 'instagram-post-image':
    case 'instagram-story-image':
    case 'linkedin-banner-image':
    case 'linkedin-post-image':
    case 'og-image-maker':
    case 'profile-picture-maker':
    case 'social-image-maker':
    case 'x-header-image':
    case 'x-post-image':
    case 'youtube-banner-image':
    case 'youtube-thumbnail-image':
      return (
        <SocialCanvasWorkspace
          toolKind={tool.slug}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'social-image-resizer':
      return (
        <SocialImageResizerWorkspace
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'caption-formatter':
    case 'hashtag-formatter':
    case 'line-break-formatter':
      return (
        <SocialCopyFormatterWorkspace
          kind={tool.slug}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'social-character-counter':
      return (
        <SocialCharacterCounterWorkspace
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'thread-splitter':
      return (
        <ThreadSplitterWorkspace
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    default:
      return (
        <SocialCanvasWorkspace
          toolKind="social-image-maker"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
  }
}
