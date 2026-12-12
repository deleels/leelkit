// Minimal TrueType/OpenType table reader: enough to map codes to glyphs (cmap) and to
// compare glyph outlines and metrics between an original font and its subset.

export interface SfntTables {
  data: Uint8Array;
  view: DataView;
  tables: Map<string, { offset: number; length: number }>;
}

export function readSfnt(data: Uint8Array): SfntTables | null {
  if (data.length < 12) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tag = view.getUint32(0);
  if (tag !== 0x00010000 && tag !== 0x74727565 /* true */ && tag !== 0x4f54544f /* OTTO */) return null;
  const numTables = view.getUint16(4);
  if (12 + numTables * 16 > data.length) return null;
  const tables = new Map<string, { offset: number; length: number }>();
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const name = String.fromCharCode(data[rec], data[rec + 1], data[rec + 2], data[rec + 3]);
    const offset = view.getUint32(rec + 8);
    const length = view.getUint32(rec + 12);
    if (offset + length > data.length) return null;
    tables.set(name, { offset, length });
  }
  return { data, view, tables };
}

export function numGlyphs(font: SfntTables): number {
  const maxp = font.tables.get('maxp');
  return maxp ? font.view.getUint16(maxp.offset + 4) : 0;
}

/** Returns the raw glyf bytes of a glyph, or an empty array for an empty glyph. Null when unreadable. */
export function glyphBytes(font: SfntTables, gid: number): Uint8Array | null {
  const head = font.tables.get('head');
  const loca = font.tables.get('loca');
  const glyf = font.tables.get('glyf');
  if (!head || !loca || !glyf) return null;
  if (gid >= numGlyphs(font)) return new Uint8Array(0);
  const long = font.view.getInt16(head.offset + 50) === 1;
  let start: number;
  let end: number;
  if (long) {
    if (loca.offset + (gid + 2) * 4 > font.data.length) return null;
    start = font.view.getUint32(loca.offset + gid * 4);
    end = font.view.getUint32(loca.offset + gid * 4 + 4);
  } else {
    if (loca.offset + (gid + 2) * 2 > font.data.length) return null;
    start = font.view.getUint16(loca.offset + gid * 2) * 2;
    end = font.view.getUint16(loca.offset + gid * 2 + 2) * 2;
  }
  if (end < start || glyf.offset + end > font.data.length) return null;
  return font.data.subarray(glyf.offset + start, glyf.offset + end);
}

/** Advance width and left side bearing from hmtx. */
export function hmetrics(font: SfntTables, gid: number): [number, number] | null {
  const hhea = font.tables.get('hhea');
  const hmtx = font.tables.get('hmtx');
  if (!hhea || !hmtx) return null;
  const n = font.view.getUint16(hhea.offset + 34);
  if (n === 0) return null;
  if (gid < n) return [font.view.getUint16(hmtx.offset + gid * 4), font.view.getInt16(hmtx.offset + gid * 4 + 2)];
  const adv = font.view.getUint16(hmtx.offset + (n - 1) * 4);
  const lsbAt = hmtx.offset + n * 4 + (gid - n) * 2;
  if (lsbAt + 2 > hmtx.offset + hmtx.length) return [adv, 0];
  return [adv, font.view.getInt16(lsbAt)];
}

export type CmapLookup = (code: number) => number;

/** Reads one cmap subtable (formats 0, 4, 6, 12) for a platform/encoding pair. */
export function cmapSubtable(font: SfntTables, platform: number, encoding: number): CmapLookup | null {
  const cmap = font.tables.get('cmap');
  if (!cmap) return null;
  const v = font.view;
  const base = cmap.offset;
  const count = v.getUint16(base + 2);
  for (let i = 0; i < count; i++) {
    const rec = base + 4 + i * 8;
    if (v.getUint16(rec) !== platform || v.getUint16(rec + 2) !== encoding) continue;
    const off = base + v.getUint32(rec + 4);
    const format = v.getUint16(off);
    if (format === 0) {
      return (code) => (code < 256 ? font.data[off + 6 + code] : 0);
    }
    if (format === 6) {
      const first = v.getUint16(off + 6);
      const n = v.getUint16(off + 8);
      return (code) => (code >= first && code < first + n ? v.getUint16(off + 10 + (code - first) * 2) : 0);
    }
    if (format === 4) {
      const segX2 = v.getUint16(off + 6);
      const ends = off + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const ranges = deltas + segX2;
      return (code) => {
        for (let s = 0; s < segX2; s += 2) {
          const end = v.getUint16(ends + s);
          if (code > end) continue;
          const start = v.getUint16(starts + s);
          if (code < start) return 0;
          const delta = v.getInt16(deltas + s);
          const ro = v.getUint16(ranges + s);
          if (ro === 0) return (code + delta) & 0xffff;
          const at = ranges + s + ro + (code - start) * 2;
          const g = v.getUint16(at);
          return g === 0 ? 0 : (g + delta) & 0xffff;
        }
        return 0;
      };
    }
    if (format === 12) {
      const groups = v.getUint32(off + 12);
      return (code) => {
        for (let g = 0; g < groups; g++) {
          const r = off + 16 + g * 12;
          const s = v.getUint32(r);
          const e = v.getUint32(r + 4);
          if (code >= s && code <= e) return v.getUint32(r + 8) + (code - s);
        }
        return 0;
      };
    }
    return null;
  }
  return null;
}

/** All code points in a cmap subtable that map to a glyph in the given set. */
export function codepointsForGlyphs(font: SfntTables, platform: number, encoding: number, gids: Set<number>): number[] {
  const lookup = cmapSubtable(font, platform, encoding);
  if (!lookup) return [];
  const out: number[] = [];
  const limit = platform === 3 && encoding === 10 ? 0x10ffff : 0xffff;
  // Scanning 64K code points is fast enough; full Unicode only for format 12 fonts.
  for (let c = 0; c <= Math.min(limit, 0x2ffff); c++) {
    const g = lookup(c);
    if (g && gids.has(g)) out.push(c);
  }
  return out;
}
