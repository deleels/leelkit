// Builds a 4-component Adobe YCCK JPEG from two mozjpeg files: a 3-component JPEG of
// the inverted C, M, Y samples (mozjpeg's RGB to YCbCr step is the YCCK transform) and a
// 1-component JPEG of K. Scans of different components may follow each other in one
// progressive or baseline frame, and each DHT segment precedes the scan that uses it,
// so the segments can be concatenated once component ids and table ids are renumbered.

interface Segment { marker: number; data: Uint8Array }

interface Parsed {
  head: Segment[]; // before the frame header
  sof: Segment;
  tail: Segment[]; // after the frame header, scans with their entropy-coded data
}

function parse(jpeg: Uint8Array): Parsed | null {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null;
  const head: Segment[] = [];
  const tail: Segment[] = [];
  let sof: Segment | null = null;
  let i = 2;
  while (i < jpeg.length) {
    if (jpeg[i] !== 0xff) return null;
    const marker = jpeg[i + 1];
    if (marker === 0xd9) break;
    const len = (jpeg[i + 2] << 8) | jpeg[i + 3];
    let end = i + 2 + len;
    if (marker === 0xda) {
      // Entropy-coded data runs to the next marker that is not a stuffed 0xFF00 or RSTn.
      while (end < jpeg.length) {
        if (jpeg[end] === 0xff && jpeg[end + 1] !== 0 && !(jpeg[end + 1] >= 0xd0 && jpeg[end + 1] <= 0xd7)) break;
        end++;
      }
    }
    const seg = { marker, data: jpeg.subarray(i, end) };
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) sof = seg;
    else if (!sof) head.push(seg);
    else tail.push(seg);
    i = end;
  }
  return sof ? { head, sof, tail } : null;
}

function frameComponents(sof: Segment): Array<{ id: number; hv: number; tq: number }> {
  const d = sof.data;
  const n = d[9];
  const out = [];
  for (let k = 0; k < n; k++) out.push({ id: d[10 + k * 3], hv: d[11 + k * 3], tq: d[12 + k * 3] });
  return out;
}

const ADOBE_YCCK = new Uint8Array([0xff, 0xee, 0, 14, 0x41, 0x64, 0x6f, 0x62, 0x65, 0, 100, 0, 0, 0, 0, 2]);

export function mergeYcck(color: Uint8Array, gray: Uint8Array): Uint8Array | null {
  const c = parse(color);
  const g = parse(gray);
  if (!c || !g || c.sof.marker !== g.sof.marker) return null;
  const cc = frameComponents(c.sof);
  const gc = frameComponents(g.sof);
  if (cc.length !== 3 || gc.length !== 1) return null;
  const cd = c.sof.data;
  const gd = g.sof.data;
  // Same size, and full-resolution K so the frame sampling stays consistent.
  if (cd[5] !== gd[5] || cd[6] !== gd[6] || cd[7] !== gd[7] || cd[8] !== gd[8]) return null;
  // K gets the luma sampling factors. A single-component scan's block grid depends only on
  // the component's own size, which then equals the image size, as in the gray file.
  const lumaHv = cc[0].hv;
  if (gc[0].hv !== 0x11 || cc[1].hv !== 0x11 || cc[2].hv !== 0x11) return null;
  const usedQ = new Set(cc.map((x) => x.tq));
  const kTable = [0, 1, 2, 3].find((t) => !usedQ.has(t));
  if (kTable === undefined) return null;
  const parts: Uint8Array[] = [new Uint8Array([0xff, 0xd8]), ADOBE_YCCK];
  for (const s of c.head) if (s.marker === 0xdb) parts.push(s.data);
  let kDqt: Uint8Array | null = null;
  for (const s of g.head) {
    if (s.marker !== 0xdb) continue;
    let p = 4;
    while (p < s.data.length) {
      const pq = s.data[p] >> 4;
      const size = 1 + (pq ? 128 : 64);
      if ((s.data[p] & 15) === gc[0].tq) {
        kDqt = new Uint8Array(4 + size);
        kDqt.set([0xff, 0xdb, 0, 2 + size]);
        kDqt.set(s.data.subarray(p, p + size), 4);
        kDqt[4] = (pq << 4) | kTable;
      }
      p += size;
    }
  }
  if (!kDqt) return null;
  parts.push(kDqt);
  // Frame header with four components; K takes id 4 and the K quantization table.
  const sof = new Uint8Array(2 + 2 + 6 + 12);
  sof.set(cd.subarray(0, 9));
  sof[2] = 0;
  sof[3] = 8 + 12;
  sof[9] = 4;
  cc.forEach((x, k) => { sof[10 + k * 3] = k + 1; sof[11 + k * 3] = x.hv; sof[12 + k * 3] = x.tq; });
  sof[19] = 4; sof[20] = lumaHv; sof[21] = kTable;
  parts.push(sof);
  const remapScan = (s: Segment, ids: Map<number, number>): Uint8Array => {
    const d = s.data.slice();
    const ns = d[4];
    for (let k = 0; k < ns; k++) d[5 + k * 2] = ids.get(d[5 + k * 2]) ?? d[5 + k * 2];
    return d;
  };
  const colorIds = new Map(cc.map((x, k) => [x.id, k + 1]));
  for (const s of c.tail) parts.push(s.marker === 0xda ? remapScan(s, colorIds) : s.data);
  const grayIds = new Map([[gc[0].id, 4]]);
  for (const s of g.tail) {
    if (s.marker === 0xdd) return null; // restart intervals would need one DRI for both
    parts.push(s.marker === 0xda ? remapScan(s, grayIds) : s.data);
  }
  parts.push(new Uint8Array([0xff, 0xd9]));
  let len = 0;
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
