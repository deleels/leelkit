import type { Bitmap } from './jbig2';

// CCITT Group 4 (T.6) encoder for PDF's CCITTFaxDecode filter with K = -1 and
// BlackIs1 = false. Bitmap value 1 is black, which decodes to sample 0.

const WHITE_TERM = [
  '00110101', '000111', '0111', '1000', '1011', '1100', '1110', '1111', '10011', '10100', '00111', '01000', '001000', '000011', '110100', '110101',
  '101010', '101011', '0100111', '0001100', '0001000', '0010111', '0000011', '0000100', '0101000', '0101011', '0010011', '0100100', '0011000', '00000010', '00000011', '00011010',
  '00011011', '00010010', '00010011', '00010100', '00010101', '00010110', '00010111', '00101000', '00101001', '00101010', '00101011', '00101100', '00101101', '00000100', '00000101', '00001010',
  '00001011', '01010010', '01010011', '01010100', '01010101', '00100100', '00100101', '01011000', '01011001', '01011010', '01011011', '01001010', '01001011', '00110010', '00110011', '00110100'
];
const WHITE_MAKEUP = [
  '11011', '10010', '010111', '0110111', '00110110', '00110111', '01100100', '01100101', '01101000', '01100111', '011001100', '011001101', '011010010', '011010011',
  '011010100', '011010101', '011010110', '011010111', '011011000', '011011001', '011011010', '011011011', '010011000', '010011001', '010011010', '011000', '010011011'
];
const BLACK_TERM = [
  '0000110111', '010', '11', '10', '011', '0011', '0010', '00011', '000101', '000100', '0000100', '0000101', '0000111', '00000100', '00000111', '000011000',
  '0000010111', '0000011000', '0000001000', '00001100111', '00001101000', '00001101100', '00000110111', '00000101000', '00000010111', '00000011000', '000011001010', '000011001011', '000011001100', '000011001101', '000001101000', '000001101001',
  '000001101010', '000001101011', '000011010010', '000011010011', '000011010100', '000011010101', '000011010110', '000011010111', '000001101100', '000001101101', '000011011010', '000011011011', '000001010100', '000001010101', '000001010110', '000001010111',
  '000001100100', '000001100101', '000001010010', '000001010011', '000000100100', '000000110111', '000000111000', '000000100111', '000000101000', '000001011000', '000001011001', '000000101011', '000000101100', '000001011010', '000001100110', '000001100111'
];
const BLACK_MAKEUP = [
  '0000001111', '000011001000', '000011001001', '000001011011', '000000110011', '000000110100', '000000110101', '0000001101100', '0000001101101', '0000001001010', '0000001001011', '0000001001100', '0000001001101', '0000001110010',
  '0000001110011', '0000001110100', '0000001110101', '0000001110110', '0000001110111', '0000001010010', '0000001010011', '0000001010100', '0000001010101', '0000001011010', '0000001011011', '0000001100100', '0000001100101'
];
const EXT_MAKEUP = ['00000001000', '00000001100', '00000001101', '000000010010', '000000010011', '000000010100', '000000010101', '000000010110', '000000010111', '000000011100', '000000011101', '000000011110', '000000011111'];
const VERTICAL: Record<number, string> = { [-3]: '0000010', [-2]: '000010', [-1]: '010', 0: '1', 1: '011', 2: '000011', 3: '0000011' };

class BitWriter {
  private bytes: number[] = [];
  private acc = 0;
  private n = 0;
  put(code: string): void {
    for (let i = 0; i < code.length; i++) {
      this.acc = (this.acc << 1) | (code.charCodeAt(i) - 48);
      if (++this.n === 8) { this.bytes.push(this.acc); this.acc = 0; this.n = 0; }
    }
  }
  finish(): Uint8Array {
    if (this.n) this.bytes.push(this.acc << (8 - this.n));
    return Uint8Array.from(this.bytes);
  }
}

function putRun(w: BitWriter, run: number, black: boolean): void {
  while (run >= 2560) { w.put(EXT_MAKEUP[12]); run -= 2560; }
  if (run >= 64) {
    const m = Math.floor(run / 64);
    if (m >= 28) w.put(EXT_MAKEUP[m - 28]);
    else w.put((black ? BLACK_MAKEUP : WHITE_MAKEUP)[m - 1]);
    run -= m * 64;
  }
  w.put((black ? BLACK_TERM : WHITE_TERM)[run]);
}

/** Positions where the colour changes, followed by two width sentinels. */
function changes(row: Uint8Array, offset: number, width: number, out: Int32Array): number {
  let n = 0;
  let prev = 0;
  for (let x = 0; x < width; x++) {
    const v = row[offset + x];
    if (v !== prev) { out[n++] = x; prev = v; }
  }
  out[n] = width;
  out[n + 1] = width;
  return n;
}

export function encodeCcittG4(bm: Bitmap): Uint8Array {
  const { width, height, data } = bm;
  const w = new BitWriter();
  let ref = new Int32Array(width + 3);
  let cur = new Int32Array(width + 3);
  let nr = 0; // the imaginary first reference line is all white: no changes
  for (let y = 0; y < height; y++) {
    const nc = changes(data, y * width, width, cur);
    let a0 = -1;
    let color = 0; // colour of a0: 0 white, 1 black
    let ia = 0;
    let p = 0;
    while (a0 < width) {
      while (ia < nc && cur[ia] <= a0) ia++;
      const a1 = ia < nc ? cur[ia] : width;
      while (p < nr && ref[p] <= a0) p++;
      // Changes at even index turn black, odd index turn white; b1 must have the colour opposite to a0's.
      let j = p;
      if (j < nr && (j & 1) !== color) j++;
      const b1 = j < nr ? ref[j] : width;
      const b2 = j + 1 < nr ? ref[j + 1] : width;
      if (b2 < a1) {
        w.put('0001');
        a0 = b2;
        continue;
      }
      const d = a1 - b1;
      if (d >= -3 && d <= 3) {
        w.put(VERTICAL[d]);
        a0 = a1;
        color ^= 1;
        continue;
      }
      const a2 = ia + 1 < nc ? cur[ia + 1] : width;
      w.put('001');
      putRun(w, a1 - Math.max(a0, 0), color === 1);
      putRun(w, a2 - a1, color === 0);
      a0 = a2;
    }
    const t = ref; ref = cur; cur = t;
    nr = nc;
  }
  // EOFB
  w.put('000000000001000000000001');
  return w.finish();
}
