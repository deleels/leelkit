import type { ComponentType } from 'react';

export type CategoryId = 'images' | 'pdf';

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
  name: string;
  shortDesc: string;
  category: CategoryId;
  secondaryCategories?: CategoryId[];
  accepts?: FileAcceptSpec;
  keywords: string[];
  featured?: boolean;
  modes?: readonly string[];
  sections?: Readonly<Record<string, readonly string[]>>;
  load: () => Promise<{ default: ComponentType<ToolComponentProps> }>;
}

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  description: string;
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
  | { kind: 'home' }
  | { kind: 'category'; category: CategoryId }
  | { kind: 'saved' }
  | { kind: 'privacy' }
  | { kind: 'settings' }
  | { kind: 'tool'; slug: string }
  | { kind: 'not-found'; path: string };
