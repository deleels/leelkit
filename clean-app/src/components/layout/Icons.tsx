import type { CategoryId } from '../../types/tool';
import {
  Briefcase,
  Code2,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Image as ImageIcon,
  Music,
  Palette,
  Share2,
  Shield,
  Type,
  Wrench
} from 'lucide-react';

export function XLogoIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function CategoryIcon({
  category,
  className = 'w-4 h-4'
}: {
  category: CategoryId;
  className?: string;
}) {
  switch (category) {
    case 'images':
      return <ImageIcon className={className} aria-hidden="true" />;
    case 'pdf':
      return <FileText className={className} aria-hidden="true" />;
    case 'data':
      return <FileSpreadsheet className={className} aria-hidden="true" />;
    case 'developer':
      return <Code2 className={className} aria-hidden="true" />;
    case 'text':
      return <Type className={className} aria-hidden="true" />;
    case 'design':
      return <Palette className={className} aria-hidden="true" />;
    case 'files':
      return <FolderArchive className={className} aria-hidden="true" />;
    case 'utilities':
      return <Wrench className={className} aria-hidden="true" />;
    case 'media':
      return <Music className={className} aria-hidden="true" />;
    case 'business':
      return <Briefcase className={className} aria-hidden="true" />;
    case 'security':
      return <Shield className={className} aria-hidden="true" />;
    case 'social':
      return <Share2 className={className} aria-hidden="true" />;
  }
}
