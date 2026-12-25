import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';

const HILLS = ['foothills', 'range', 'range_far']; // from near to far
const folder = process.env.PATTERNS ?? path.resolve(__dirname, '../../studio/valley');

const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

/** For each row of hills: how wide a stitch looks, as a share of its distance, and how steep its cloth is, in degrees */
function hills(file: string) {
  const bytes = fs.readFileSync(path.join(folder, file));
  const long = bytes.readUInt32LE(0);
  const head = JSON.parse(bytes.toString('utf8', 4, 4 + long));
  const from = 4 + long + head.sizes[0];
  const data = zlib.gunzipSync(bytes.subarray(from, from + head.sizes[1]));
  const count = head.m;
  return HILLS.map((name) => {
    const place = head.nodes[name];
    const scale = place[0];
    const [widths, slopes]: number[][] = [[], []];
    for (const run of head.sg.filter((one: { node: string }) => one.node === name)) {
      for (let i = run.start; i < run.start + run.count; i++) {
        const at = [0, 1, 2].map((k) => (data.readInt16LE((k * count + i) * 2) / head.quant[data[17 * count + i]]) * scale + place[12 + k]);
        const out = [6, 7, 8].map((k) => data.readInt8(k * count + i) / 127);
        const seen = out[0] * at[0] + out[1] * at[1] + out[2] * (at[2] - 450) < 0;
        if (!seen) continue;
        widths.push((0.4 * 400 ** (data[15 * count + i] / 255) * scale) / at[1]);
        slopes.push((Math.acos(Math.min(1, out[2] / Math.hypot(...out))) * 180) / Math.PI);
      }
    }
    return { name, width: middle(widths), slope: middle(slopes) };
  });
}

describe.each(['wide.bin', 'tall.bin'])('the hills behind the fields, %s', (file) => {
  const rows = hills(file);

  it('have smaller stitches the further away they are', () => {
    const [near, mid, far] = rows.map(({ width }) => width);
    expect(mid / near, 'middle hills beside near hills').toBeLessThan(0.9);
    expect(far / mid, 'far hills beside middle hills').toBeLessThan(0.9);
  });

  it('lean back and do not stand up', () => {
    for (const { name, slope } of rows) expect(slope, `${name}, in degrees`).toBeLessThan(28);
  });

});
