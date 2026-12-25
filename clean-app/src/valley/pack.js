// The nets of the valley in one small file: lists of numbers, and whatever else fits in JSON. Numbers with a fraction
// are counted in small steps. Places get 18 bits, which is less than a tenth of a pixel, and the rest get 15. Lists that
// mix large and small numbers get 22. Of every number only the change since an earlier one is kept, and its bytes lie
// sorted by weight, so they zip well.

const KINDS = { Float32Array, Uint32Array, Uint16Array, Uint8Array };
const bitsOf = (name) => (/^(foot|pin)$/.test(name) ? 22 : /^(position|uv|ball)$/.test(name) ? 18 : 15);
/** How far back the number to compare with is. Corners have 2 to 4 numbers, and loose triangles have 9. */
const BACK = [0, 1, 2, 3, 4, 9];

/** Takes the lists out of a value and leaves their number in their place. */
function split(value, lists, key) {
  if (ArrayBuffer.isView(value)) {
    const whole = value.every(Number.isInteger);
    const [low, high] = value.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [0, 0]);
    const list = { $: lists.length, kind: value.constructor.name, n: value.length, step: whole ? 1 : (high - low) / 2 ** bitsOf(key) };
    lists.push({ list, counts: Int32Array.from(value, (v) => Math.round(v / list.step)) });
    return list;
  }
  if (Array.isArray(value)) return value.map((v) => split(v, lists));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, split(v, lists, k)]));
  return typeof value === 'number' ? Number(value.toPrecision(7)) : value;
}

const through = (bytes, stream) => new Response(new Blob(bytes).stream().pipeThrough(stream)).arrayBuffer();
const zip = async (bytes) => new Uint8Array(await through(bytes, new CompressionStream('gzip')));

/** The changes since the number `back` places earlier, with the sign in the lowest bit */
function changes(counts, back) {
  const n = counts.length;
  const bytes = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const d = back && i >= back ? counts[i] - counts[i - back] : counts[i];
    const w = (d << 1) ^ (d >> 31);
    for (let b = 0; b < 4; b++) bytes[b * n + i] = w >>> (8 * b);
  }
  return bytes;
}

export async function pack(value) {
  const lists = [];
  const tree = split(value, lists);
  const bytes = await Promise.all(lists.map(async ({ list, counts }) => {
    const tried = await Promise.all(BACK.map(async (back) => {
      const own = changes(counts, back);
      return { back, own, size: (await zip([own])).length };
    }));
    const best = tried.reduce((a, b) => (b.size < a.size ? b : a));
    list.back = best.back;
    return best.own;
  }));
  const head = new TextEncoder().encode(JSON.stringify(tree));
  return zip([Uint32Array.of(head.length), head, ...bytes]);
}

export async function unpack(file) {
  const all = new Uint8Array(await through([file], new DecompressionStream('gzip')));
  let at = 4 + new DataView(all.buffer).getUint32(0, true);
  const lists = [];
  const head = JSON.parse(new TextDecoder().decode(all.subarray(4, at)), (_, v) => {
    if (v && v.$ !== undefined) lists[v.$] = v;
    return v;
  });
  for (const list of lists) {
    const { kind, n, step, back } = list;
    const values = new KINDS[kind](n);
    const counts = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const w = all[at + i] | (all[at + n + i] << 8) | (all[at + 2 * n + i] << 16) | (all[at + 3 * n + i] << 24);
      counts[i] = ((w >>> 1) ^ -(w & 1)) + (back && i >= back ? counts[i - back] : 0);
      values[i] = counts[i] * step;
    }
    at += n * 4;
    list.out = values;
  }
  const join = (v) => {
    if (v?.$ !== undefined) return v.out;
    if (v && typeof v === 'object') for (const k in v) v[k] = join(v[k]);
    return v;
  };
  return join(head);
}
