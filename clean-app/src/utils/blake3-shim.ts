const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const MASK_64 = 0xffffffffffffffffn;
const GOLDEN_GAMMA_64 = 0x9e3779b97f4a7c15n;

function splitMix64(x: bigint): bigint {
  let z = (x + GOLDEN_GAMMA_64) & MASK_64;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK_64;
  return (z ^ (z >> 31n)) & MASK_64;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export class ShimHash extends Uint8Array {
  override toString(encoding: string = 'hex'): string {
    if (encoding === 'hex') {
      return bytesToHex(this);
    }
    if (encoding === 'base64') {
      return bytesToBase64(this);
    }
    if (encoding === 'utf8' || encoding === 'utf-8') {
      return textDecoder.decode(this);
    }
    throw new Error(`Unsupported encoding: ${encoding}`);
  }
}

export function hash(
  input: string | Uint8Array,
  options?: { length?: number }
): Uint8Array & { toString(encoding?: string): string } {
  const rawLength = options?.length ?? 32;
  const length = Number.isFinite(rawLength) ? Math.max(0, Math.floor(rawLength)) : 32;
  const bytes = typeof input === 'string' ? textEncoder.encode(input) : input;

  // Dual 32-bit FNV-1a / Murmur-style accumulation for fast, position-sensitive mixing
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    h1 ^= b;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (b + i) | 0;
    h2 = Math.imul(h2, 0x85ebca6b);
  }

  h1 = Math.imul(h1 ^ bytes.length, 0x01000193) >>> 0;
  h2 = Math.imul(h2 ^ bytes.length, 0xc2b2ae35) >>> 0;

  let state = (BigInt(h1) << 32n) | BigInt(h2);
  const out = new ShimHash(length);

  let offset = 0;
  while (offset < length) {
    state = splitMix64(state);
    for (let shift = 56n; shift >= 0n && offset < length; shift -= 8n) {
      out[offset++] = Number((state >> shift) & 0xffn);
    }
  }

  return out;
}
