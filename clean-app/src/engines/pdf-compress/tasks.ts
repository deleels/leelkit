import { encodeCcittG4 } from './ccitt';
import { concatBytes } from './bytes';
import { optimizeContent } from './content';
import { getCodecs, type Codecs } from './codecs';
import { encodeImage, encodeMask, type ImageJob, type ImageResult, type MaskJob, type MaskResult } from './image-job';
import { bitmapFromSamples, encodeGenericPage, encodeSymbolDocument } from './jbig2';

const NEWLINE = new Uint8Array([0x0a]);

export interface PackedBitmap {
  samples: Uint8Array;
  width: number;
  height: number;
  inkIsZero: boolean;
}

export interface BilevelGroupResult {
  globals: Uint8Array | null;
  symbol: boolean;
  images: Array<{ data: Uint8Array; kind: 'jbig2' | 'g4' }>;
}

export interface DeflateItem { bytes: Uint8Array; deflated: boolean }

export interface ContentJob { parts: DeflateItem[]; page: boolean }

export interface ImageTasks {
  image(job: ImageJob): Promise<ImageResult>;
  mask(job: MaskJob): Promise<MaskResult>;
  deflate(items: DeflateItem[]): Promise<Array<Uint8Array | null>>;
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

