import type { ComponentType } from 'react';

export type CategoryId =
  | 'images'
  | 'pdf'
  | 'data'
  | 'developer'
  | 'text'
  | 'design'
  | 'files'
  | 'utilities'
  | 'media'
  | 'business'
  | 'security'
  | 'social';

export type LocaleCode =
  | 'en'
  | 'zh'
  | 'ja'
  | 'es'
  | 'fr'
  | 'de'
  | 'hi'
  | 'pt'
  | 'ru'
  | 'te'
  | 'ta'
  | 'pl'
  | 'nl'
  | 'kn'
  | 'vi'
  | 'id'
  | 'ur'
  | 'bho'
  | 'mai'
  | 'ko'
  | 'bn'
  | 'ar';

export type ThemeMode = 'light' | 'dark' | 'system';

export type DetectedFileKind =
  | 'pdf'
  | 'png'
  | 'jpeg'
  | 'gif'
  | 'webp'
  | 'svg'
  | 'avif'
  | 'bmp'
  | 'ico'
  | 'wav'
  | 'mp3'
  | 'ogg'
  | 'flac'
  | 'mp4'
  | 'webm'
  | 'zip'
  | 'json'
  | 'csv'
  | 'tsv'
  | 'xml'
  | 'yaml'
  | 'latex'
  | 'markdown'
  | 'html'
  | 'css'
  | 'js'
  | 'sql'
  | 'text'
  | 'binary';

export interface FileAcceptSpec {
  mimes?: string[];
  extensions?: string[];
  kinds?: DetectedFileKind[];
  multiple?: boolean;
}

export interface ToolComponentProps {
  tool: ToolDefinition;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

export interface ToolDefinition {
  slug: string;
  category: CategoryId;
  secondaryCategories?: CategoryId[];
  milestone: string;
  accepts?: FileAcceptSpec;
  keywords: string[];
  featured?: boolean;
  /**
   * Set on a tool that groups several modes (see src/tools/groups.ts): the member slugs in tab order.
   * Each member keeps its own definition, which getModeDefinition returns.
   */
  modes?: readonly string[];
  load: () => Promise<{ default: ComponentType<ToolComponentProps> }>;
}

export interface CategoryMeta {
  id: CategoryId;
  accent: string;
  accentVar: string;
  order: number;
}

export interface RecentToolEntry {
  slug: string;
  ts: number;
}

export interface FileDetectionResult {
  kind: DetectedFileKind;
  mime: string;
  extension: string;
  confidence: 'magic' | 'mime' | 'heuristic' | 'fallback';
  label: string;
  isText: boolean;
}

export interface FileHandoffPayload {
  file: File;
  source: 'drop' | 'pick' | 'paste';
  detected: FileDetectionResult;
  targetSlug?: string;
}

export type ParsedRoute =
  | { kind: 'home'; locale: LocaleCode }
  | { kind: 'category'; category: CategoryId; locale: LocaleCode }
  | { kind: 'recent'; locale: LocaleCode }
  | { kind: 'favorites'; locale: LocaleCode }
  | { kind: 'privacy'; locale: LocaleCode }
  | { kind: 'settings'; locale: LocaleCode }
  | { kind: 'tool'; slug: string; locale: LocaleCode }
  | { kind: 'not-found'; path: string; locale: LocaleCode };
