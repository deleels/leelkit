export function gather(files: Record<'animals' | 'nets' | 'things' | 'scenery' | 'field' | 'sparkle' | 'balls', string>, signal: AbortSignal): {
  card: Promise<{ destroy(): void } | undefined>;
  stitches: Promise<unknown>;
  pictures: Promise<Record<string, ImageBitmap>>;
};
