// Cuts the stitches of the buffalo and the egret out of a valley file, into a small file of the same kind.

const zip = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const unzip = (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
/** Bytes for one stitch and for one corner of the cloth. The first few numbers have two bytes each. */
const [STITCH, STITCH_PAIRS, CORNER, CORNER_PAIRS] = [21, 3, 20, 6];

/** Takes some rows out of a table that is stored column by column. */
function rowsOf(table, count, bytes, pairs, wanted) {
  const out = new Uint8Array(wanted.length * bytes);
  let [from, to] = [0, 0];
  for (let c = 0; c < bytes - pairs; c++) {
    const size = c < pairs ? 2 : 1;
    wanted.forEach((i, k) => { for (let b = 0; b < size; b++) out[to + k * size + b] = table[from + i * size + b]; });
    from += count * size;
    to += wanted.length * size;
  }
  return out;
}
/** The neck of the buffalo begins with this ring of the body, in mm. The round front of the body would lie in the same place as the neck, so it is cut off. */
const SHOULDER = 15.5;
/** The far side of the body and the legs never shows. This is how much a stitch may face away. */
const FACES_AWAY = 0.5;
const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);

export async function cutAnimals(file) {
  const start = 4 + new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, start - 4)));
  const [a, b, c] = head.sizes;
  const counts = new Uint16Array(file.slice(start, start + a));
  const [stitches, fabric] = await Promise.all([[a, b], [a + b, c]].map(([from, size]) => unzip(new Uint8Array(file, start + from, size))));
  const own = ({ node }) => node in head.joints;
  const cloth16 = new Int16Array(fabric, 0, head.n * 3);
  const yarn = new Uint8Array(fabric, head.n * 16, head.n);
  const ahead = (i) => cloth16[i] / head.quant[yarn[i]] > SHOULDER;

  const steps = new Int32Array(fabric, head.n * CORNER, head.ni);
  const charts = new Int16Array(fabric, head.n * 10, head.n);
  const [groups, corners, index] = [[], [], []];
  let [last, from] = [0, 0];
  for (const group of head.groups) {
    const triangles = [];
    for (let i = 0; i < group.count; i++) triangles.push((last += steps[group.start + i]));
    const to = triangles.reduce((n, v) => Math.max(n, v + 1), from);
    if (own(group)) {
      const start = index.length;
      const kept = triangles.filter((_, i) => group.node !== 'body' || range(0, 3).some((k) => !ahead(triangles[i - (i % 3) + k])));
      const numbers = new Map();
      for (const v of kept) {
        if (!numbers.has(v)) numbers.set(v, corners.push(v) - 1);
        index.push(numbers.get(v));
      }
      groups.push({ ...group, start, count: kept.length });
    }
    from = to;
  }
  const cloth = rowsOf(new Uint8Array(fabric), head.n, CORNER, CORNER_PAIRS, corners);
  const used = [...new Set(corners.map((i) => charts[i]))].sort((x, y) => x - y);
  const chart = new Int16Array(cloth.buffer, corners.length * 10, corners.length);
  chart.forEach((v, i) => { chart[i] = used.indexOf(v); });

  const place = new Int16Array(stitches, 0, head.m * 3);
  const [facing, kinds] = [new Int8Array(stitches), new Uint8Array(stitches)];
  const shows = (node, i) => {
    if (!/^(body|[fh][lr])$/.test(node)) return true;
    const size = head.quant[kinds[17 * head.m + i]];
    return facing[7 * head.m + i] / 127 < FACES_AWAY && !(node === 'body' && place[i] / size > SHOULDER);
  };
  const [sg, loops] = [[], []];
  for (const group of head.sg.filter(own)) {
    const kept = range(group.start, group.start + group.count).filter((i) => shows(group.node, i));
    sg.push({ ...group, start: loops.length, count: kept.length });
    loops.push(...kept);
  }
  const parts = await Promise.all([
    zip(rowsOf(new Uint8Array(stitches), head.m, STITCH, STITCH_PAIRS, loops)),
    zip(new Uint8Array([...cloth, ...new Uint8Array(Int32Array.from(index, (v, i) => v - (index[i - 1] ?? 0)).buffer)]))
  ]);
  const rows = Uint16Array.from(used.flatMap((k) => [...counts.subarray(k * 128, (k + 1) * 128)]));
  const about = new TextEncoder().encode(JSON.stringify({
    ...head, groups, sg, n: corners.length, ni: index.length, m: loops.length, charts: used.map((k) => head.charts[k]),
    clouds: [], trees: [], nodes: {}, sizes: [rows.byteLength, ...parts.map((p) => p.length)]
  }));
  return new Blob([Uint32Array.of(about.length), about, rows, ...parts]).arrayBuffer();
}
