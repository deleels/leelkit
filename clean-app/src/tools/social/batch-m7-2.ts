import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m7-2-ui');

const IMAGE_ACCEPTS: FileAcceptSpec = {
  extensions: ['.png', '.jpg', '.jpeg', '.webp', '.svg'],
  kinds: ['png', 'jpeg', 'webp', 'svg'],
  mimes: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
};

const TEXT_ACCEPTS: FileAcceptSpec = {
  extensions: ['.txt', '.md'],
  kinds: ['text', 'markdown'],
  mimes: ['text/plain', 'text/markdown']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'instagram-post-image',
    category: 'social',
    secondaryCategories: ['design', 'images'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['instagram', 'post', 'square', '1080x1080', 'social', 'canvas', 'graphic'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'instagram-story-image',
    category: 'social',
    secondaryCategories: ['design', 'images'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['instagram', 'story', 'reel', '9:16', '1080x1920', 'vertical', 'social'],
    load: loadUi
  },
  {
    slug: 'linkedin-banner-image',
    category: 'social',
    secondaryCategories: ['design', 'images'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['linkedin', 'banner', 'cover', '1584x396', 'profile', 'header'],
    load: loadUi
  },
  {
    slug: 'linkedin-post-image',
    category: 'social',
    secondaryCategories: ['design', 'images'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['linkedin', 'post', 'feed', '1200x627', 'carousel', 'card'],
    load: loadUi
  },
  {
    slug: 'og-image-maker',
    category: 'social',
    secondaryCategories: ['design', 'developer'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['og', 'open graph', 'meta', '1200x630', 'social card', 'twitter card', 'seo'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'profile-picture-maker',
    category: 'social',
    secondaryCategories: ['images', 'design'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['profile', 'avatar', 'pfp', 'circle', 'ring', '800x800', 'crop'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'social-image-maker',
    category: 'social',
    secondaryCategories: ['design', 'images'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['social', 'image', 'maker', 'template', 'banner', 'post', 'canvas'],
    load: loadUi
  },
  {
    slug: 'social-image-resizer',
    category: 'social',
    secondaryCategories: ['images', 'files'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['resize', 'social', 'batch', 'zip', 'aspect ratio', 'cover', 'contain', 'multi-platform'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'x-header-image',
    category: 'social',
    secondaryCategories: ['design', 'images'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['x', 'twitter', 'header', 'banner', '1500x500', 'cover'],
    load: loadUi
  },
  {
    slug: 'x-post-image',
    category: 'social',
    secondaryCategories: ['design', 'images'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['x', 'twitter', 'post', '1200x675', '16:9', 'graphic'],
    load: loadUi
  },
  {
    slug: 'youtube-banner-image',
    category: 'social',
    secondaryCategories: ['design', 'images'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['youtube', 'banner', 'channel art', '2560x1440', 'safe zone', 'tv', 'mobile'],
    load: loadUi
  },
  {
    slug: 'youtube-thumbnail-image',
    category: 'social',
    secondaryCategories: ['design', 'images'],
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['youtube', 'thumbnail', '1280x720', '16:9', 'video cover'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'caption-formatter',
    category: 'social',
    secondaryCategories: ['text'],
    milestone: 'M7.2',
    accepts: TEXT_ACCEPTS,
    keywords: ['caption', 'instagram', 'linkedin', 'bold', 'italic', 'bullets', 'spacing'],
    load: loadUi
  },
  {
    slug: 'hashtag-formatter',
    category: 'social',
    secondaryCategories: ['text'],
    milestone: 'M7.2',
    accepts: TEXT_ACCEPTS,
    keywords: ['hashtag', 'tags', 'deduplicate', 'camelCase', 'PascalCase', 'instagram', 'tiktok'],
    load: loadUi
  },
  {
    slug: 'line-break-formatter',
    category: 'social',
    secondaryCategories: ['text'],
    milestone: 'M7.2',
    accepts: TEXT_ACCEPTS,
    keywords: ['line break', 'invisible space', 'instagram', 'linkedin', 'paragraph', 'spacer'],
    load: loadUi
  },
  {
    slug: 'social-character-counter',
    category: 'social',
    secondaryCategories: ['text'],
    milestone: 'M7.2',
    accepts: TEXT_ACCEPTS,
    keywords: ['character counter', 'limit', 'x', 'twitter', 'instagram', 'linkedin', 'tiktok', 'youtube'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'thread-splitter',
    category: 'social',
    secondaryCategories: ['text'],
    milestone: 'M7.2',
    accepts: TEXT_ACCEPTS,
    keywords: ['thread', 'splitter', 'x', 'twitter', 'threads', '280', 'numbering', 'posts'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
