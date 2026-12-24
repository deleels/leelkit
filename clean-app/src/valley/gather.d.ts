export function gather(files: Record<'animals' | 'nets' | 'things' | 'scenery' | 'field' | 'sparkle' | 'balls', string>, signal: AbortSignal): {
  card: Promise<unknown>;
  stitches: Promise<unknown>;
  pictures: Promise<Record<string, ImageBitmap>>;
};
