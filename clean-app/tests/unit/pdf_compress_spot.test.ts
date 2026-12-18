// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { installNodeCodecs } from '../../scripts/bench/node-codecs';
import { getCodecs } from '../../src/engines/pdf-compress/codecs';
import { compressDocument } from '../../src/engines/pdf-compress/engine';

installNodeCodecs();

describe('pdf-compress spot colour images', () => {
  it('shrinks a JPEG in a Separation colour space and keeps the colour space', async () => {
    const w = 900, h = 900;
    const data = new Uint8Array(w * h).map((_, i) => 128 + 60 * Math.sin((i % w) / 30) + 40 * Math.cos(i / w / 20) + ((i * 7919) % 13));
    const jpeg = await (await getCodecs()).encodeJpeg({ data, width: w, height: h, channels: 1 }, { quality: 97, subsample: '444' });
    const doc = await PDFDocument.create();
    const ctx = doc.context;
    const tint = ctx.obj({ FunctionType: 2, Domain: [0, 1], C0: [0, 0, 0, 0], C1: [0, 0, 0, 1], N: 1 });
    const image = ctx.register(ctx.stream(jpeg, { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, BitsPerComponent: 8, Filter: 'DCTDecode', ColorSpace: ctx.obj(['Separation', 'Black', 'DeviceCMYK', tint]) }));
    const page = doc.addPage([216, 216]);
    page.node.setXObject(PDFName.of('Im0'), image);
    page.node.set(PDFName.of('Contents'), ctx.register(ctx.stream('q 216 0 0 216 0 0 cm /Im0 Do Q')));
    const res = await compressDocument(await doc.save(), { level: 'recommended' });
    expect(res.images?.imagesRecompressed).toBe(1);
    const out = await PDFDocument.load(res.bytes);
    const img = out.context.enumerateIndirectObjects().map(([, o]) => o).find((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype'))?.toString() === '/Image')!;
    expect(img.contents.length).toBeLessThan(jpeg.length / 2);
    expect(out.context.lookup(img.dict.get(PDFName.of('ColorSpace')))?.toString()).toContain('/Separation');
  });
});
