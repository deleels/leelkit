import { encodeCcittG4 } from './ccitt';
import { concatBytes } from './bytes';
import { optimizeContent } from './content';
import { getCodecs, type Codecs } from './codecs';
import { encodeImage, encodeMask, type ImageJob, type ImageResult, type MaskJob, type MaskResult } from './image-job';
import { bitmapFromSamples, encodeGenericPage, encodeSymbolDocument } from './jbig2';

// The heavy, self-contained steps of the engine: samples in, encoded bytes out, no PDF
// objects. In the browser they run in a pool of workers (task-pool.ts); tests and the Node
// benchmark run them in place.

const NEWLINE = new Uint8Array([0x0a]);

/** A 1-bit image as PDF sample rows (MSB first, rows padded to whole bytes). */
export interface PackedBitmap {
  samples: Uint8Array;
  width: number;
  height: number;
  inkIsZero: boolean;
}

export interface BilevelGroupResult {
  /** Symbol dictionary shared by the group's JBIG2 pages, when that was smallest. */
  globals: Uint8Array | null;
  symbol: boolean;
  images: Array<{ data: Uint8Array; kind: 'jbig2' | 'g4' }>;
}

/** Stream data to compress again. `deflated` says it is zlib data now. */
export interface DeflateItem { bytes: Uint8Array; deflated: boolean }

/** A page's or form's content, in parts that read as one stream. */
export interface ContentJob { parts: DeflateItem[]; page: boolean }

export interface ImageTasks {
  image(job: ImageJob): Promise<ImageResult>;
  mask(job: MaskJob): Promise<MaskResult>;
  /** Zlib data at the highest level, or null for items whose own zlib data is damaged. */
  deflate(items: DeflateItem[]): Promise<Array<Uint8Array | null>>;
  /** Optimized and deflated content, or null when it cannot be parsed safely or would not shrink. */
  content(jobs: ContentJob[]): Promise<Array<Uint8Array | null>>;
  bilevelGroup(pages: PackedBitmap[]): Promise<BilevelGroupResult>;
}

export function localTasks(load: () => Promise<Codecs> = getCodecs): ImageTasks {
  const kernel = async () => (await load()).kernel();
  return {
    image: async (job) => encodeImage(await kernel(), job),
    mask: async (job) => encodeMask(await kernel(), job),
    async deflate(items) {
      const k = await kernel();
      return items.map(({ bytes, deflated }) => k.job(() => {
        const raw = deflated ? k.inflate(bytes) : bytes;
        return raw && k.deflate(raw);
      }));
    },
    async content(jobs) {
      const k = await kernel();
      return jobs.map(({ parts, page }) => k.job(() => {
        const raw = parts.map((p) => (p.deflated ? k.inflate(p.bytes) : p.bytes));
        if (raw.some((r) => !r)) return null;
        const whole = concatBytes(raw.flatMap((r) => [r!, NEWLINE]));
        const out = optimizeContent(whole, { pageDefaults: page });
        return out && (page || out.length < whole.length - 1) ? k.deflate(out) : null;
      }));
    },
    async bilevelGroup(pages) {
      const bitmaps = pages.map((p) => bitmapFromSamples(p.samples, p.width, p.height, p.inkIsZero));
      const symbolDoc = encodeSymbolDocument(bitmaps);
      const total = symbolDoc.pages.reduce((s, p) => s + p.length, symbolDoc.globals?.length ?? 0);
      // The other coders run page by page, only until their total shows that symbols win.
      const images: BilevelGroupResult['images'] = [];
      let sum = 0;
      for (const bm of bitmaps) {
        // CCITT G4 uses 0 = black with BlackIs1 false; our foreground is "black".
        const g4 = encodeCcittG4(bm);
        const generic = encodeGenericPage(bm);
        images.push(g4.length < generic.length ? { data: g4, kind: 'g4' } : { data: generic, kind: 'jbig2' });
        sum += images[images.length - 1].data.length;
        if (sum > total) break;
      }
      if (sum <= total) return { globals: null, symbol: false, images };
      return { globals: symbolDoc.globals, symbol: true, images: symbolDoc.pages.map((data) => ({ data, kind: 'jbig2' as const })) };
    }
  };
}

