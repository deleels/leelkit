import { FileImage, FileLock2, FileMinus2, FileOutput, FilePen, Files, Image, Images, ImageUpscale,
  Info, type LucideIcon
} from 'lucide-react';
import type { CategoryId } from '../../types/tool';

const TOOL_ICONS: Record<string, LucideIcon> = {
  'pdf-compress': FileMinus2,
  'pdf-organizer': Files,
  'pdf-editor': FilePen,
  'images-to-pdf': FileImage,
  'pdf-to-images': FileOutput,
  'pdf-protect': FileLock2,
  'image-convert': Image,
  'image-transform': ImageUpscale,
  'image-combine': Images,
  'image-metadata': Info
};

const CATEGORY_ICONS: Partial<Record<CategoryId, LucideIcon>> = { pdf: Files, images: Image };

export function ToolIcon({ slug, category, className = 'w-5 h-5' }: { slug?: string; category: CategoryId; className?: string }) {
  const Glyph = (slug && TOOL_ICONS[slug]) || CATEGORY_ICONS[category] || Files;
  return <Glyph className={`shrink-0 ${className}`} strokeWidth={1.75} aria-hidden="true" />;
}
