/**
 * Pure TypeScript + Web Crypto API engine for hashing, HMAC, and JWT operations.
 * Zero external network calls; 100% browser-local execution.
 */

export type HashAlgorithm = 'MD5' | 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';
export type HmacHashAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';
export type JwtHmacAlgorithm = 'HS256' | 'HS384' | 'HS512';

export interface HashDigestResult {
  algorithm: HashAlgorithm;
  bits: number;
  hex: string;
  hexUpper: string;
  base64: string;
}

export interface JwtClaimInfo {
  key: string;
  label: string;
  value: unknown;
  formatted?: string;
}

export interface JwtStructureResult {
  validFormat: boolean;
  strippedBearer: boolean;
  rawParts: [string, string, string];
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  headerJson: string;
  payloadJson: string;
  signingInput: string;
  signatureB64u: string;
  algorithm: string;
  claims: JwtClaimInfo[];
  isExpired: boolean;
  isNotYetValid: boolean;
  warnings: string[];
}

export interface JwtDecodeResult extends JwtStructureResult {
  signatureVerified: boolean | null;
  verificationMessage: string;
}

export interface JwtGenerateOptions {
  algorithm?: JwtHmacAlgorithm;
  header?: Record<string, unknown>;
  autoIat?: boolean;
  expiresInSeconds?: number | null;
  nowMs?: number;
  secretIsBase64?: boolean;
}

export interface JwtGenerateResult {
  token: string;
  algorithm: JwtHmacAlgorithm;
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  headerJson: string;
  payloadJson: string;
  signingInput: string;
  signatureB64u: string;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: false });

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto API is unavailable in this environment.');
  }
  return subtle;
}

export function utf8ToBytes(text: string): Uint8Array {
  return textEncoder.encode(text);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  return textDecoder.decode(bytes);
}

export function bytesToHex(bytes: Uint8Array, upper = false): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return upper ? out.toUpperCase() : out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) {
    throw new Error('Invalid Base64 string.');
  }
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(b64u: string): Uint8Array {
  const trimmed = b64u.trim();
  if (!/^[A-Za-z0-9_-]*={0,2}$/.test(trimmed)) {
    throw new Error('Invalid Base64URL encoding.');
  }
  const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return base64ToBytes(normalized + '='.repeat(padLen));
}

export function utf8ToBase64Url(text: string): string {
  return bytesToBase64Url(utf8ToBytes(text));
}

export function base64UrlToUtf8(b64u: string): string {
  return bytesToUtf8(base64UrlToBytes(b64u));
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

// ============================================================================
// Pure TypeScript MD5 (RFC 1321)
// ============================================================================

const MD5_SHIFTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
];

const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i++) {
  MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
}

function rotl32(x: number, n: number): number {
  return ((x << n) | (x >>> (32 - n))) >>> 0;
}

export function md5Bytes(input: Uint8Array): Uint8Array {
  const bitLen = input.length * 8;
  const paddedLen = (((input.length + 8) >>> 6) + 1) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(input);
  buf[input.length] = 0x80;

  const view = new DataView(buf.buffer);
  const lowBits = bitLen >>> 0;
  const highBits = Math.floor(bitLen / 0x100000000) >>> 0;
  view.setUint32(paddedLen - 8, lowBits, true);
  view.setUint32(paddedLen - 4, highBits, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const M = new Uint32Array(16);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let j = 0; j < 16; j++) {
      M[j] = view.getUint32(offset + j * 4, true);
    }

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }

      const sum = (A + F + MD5_K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + rotl32(sum, MD5_SHIFTS[i])) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return out;
}

export function md5Hex(text: string): string {
  return bytesToHex(md5Bytes(utf8ToBytes(text)));
}

// ============================================================================
// Web Crypto Hashing & HMAC
// ============================================================================

const ALG_BITS: Record<HashAlgorithm, number> = {
  MD5: 128,
  'SHA-1': 160,
  'SHA-256': 256,
  'SHA-384': 384,
  'SHA-512': 512
};

function toBufferSource(bytes: Uint8Array): BufferSource {
  const NodeBuffer = (globalThis as { Buffer?: { from(data: Uint8Array): Uint8Array } }).Buffer;
  if (NodeBuffer) {
    return NodeBuffer.from(bytes) as unknown as BufferSource;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function hashBytes(algorithm: HashAlgorithm, bytes: Uint8Array): Promise<HashDigestResult> {
  let digest: Uint8Array;
  if (algorithm === 'MD5') {
    digest = md5Bytes(bytes);
  } else {
    const subtle = getSubtle();
    const buf = await subtle.digest(algorithm, toBufferSource(bytes));
    digest = new Uint8Array(buf);
  }
  const hex = bytesToHex(digest, false);
  return {
    algorithm,
    bits: ALG_BITS[algorithm],
    hex,
    hexUpper: hex.toUpperCase(),
    base64: bytesToBase64(digest)
  };
}

export async function hashText(algorithm: HashAlgorithm, text: string): Promise<HashDigestResult> {
  return hashBytes(algorithm, utf8ToBytes(text));
}

export async function computeAllHashes(input: string | Uint8Array): Promise<HashDigestResult[]> {
  const bytes = typeof input === 'string' ? utf8ToBytes(input) : input;
  const algs: HashAlgorithm[] = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
  return Promise.all(algs.map((alg) => hashBytes(alg, bytes)));
}

export async function hmacBytes(
  algorithm: HmacHashAlgorithm,
  keyBytes: Uint8Array,
  messageBytes: Uint8Array
): Promise<Uint8Array> {
  const subtle = getSubtle();
  const key = await subtle.importKey(
    'raw',
    toBufferSource(keyBytes),
    { name: 'HMAC', hash: { name: algorithm } },
    false,
    ['sign']
  );
  const sig = await subtle.sign('HMAC', key, toBufferSource(messageBytes));
  return new Uint8Array(sig);
}

export async function hmacText(
  algorithm: HmacHashAlgorithm,
  secret: string,
  message: string
): Promise<{ hex: string; hexUpper: string; base64: string; base64Url: string }> {
  const sig = await hmacBytes(algorithm, utf8ToBytes(secret), utf8ToBytes(message));
  const hex = bytesToHex(sig, false);
  return {
    hex,
    hexUpper: hex.toUpperCase(),
    base64: bytesToBase64(sig),
    base64Url: bytesToBase64Url(sig)
  };
}

export async function hmacVerifyBytes(
  algorithm: HmacHashAlgorithm,
  keyBytes: Uint8Array,
  messageBytes: Uint8Array,
  signatureBytes: Uint8Array
): Promise<boolean> {
  const expected = await hmacBytes(algorithm, keyBytes, messageBytes);
  return constantTimeEqual(expected, signatureBytes);
}

// ============================================================================
// JWT Decoder, Verifier & Generator (HS256 / HS384 / HS512)
// ============================================================================

const JWT_ALG_TO_HASH: Record<JwtHmacAlgorithm, HmacHashAlgorithm> = {
  HS256: 'SHA-256',
  HS384: 'SHA-384',
  HS512: 'SHA-512'
};

const REGISTERED_CLAIM_LABELS: Record<string, string> = {
  iss: 'Issuer',
  sub: 'Subject',
  aud: 'Audience',
  exp: 'Expiration Time',
  nbf: 'Not Before',
  iat: 'Issued At',
  jti: 'JWT ID'
};

function formatDeltaSeconds(deltaSec: number): string {
  const abs = Math.abs(Math.round(deltaSec));
  const units: Array<[string, number]> = [
    ['d', 86400],
    ['h', 3600],
    ['m', 60],
    ['s', 1]
  ];
  const parts: string[] = [];
  let rem = abs;
  for (const [label, size] of units) {
    if (rem >= size || (label === 's' && parts.length === 0)) {
      const val = Math.floor(rem / size);
      rem %= size;
      if (val > 0 || parts.length === 0) {
        parts.push(`${val}${label}`);
      }
      if (parts.length >= 2) break;
    }
  }
  const span = parts.join(' ');
  return deltaSec >= 0 ? `in ${span}` : `${span} ago`;
}

function formatEpochClaim(val: unknown, nowSec: number): string | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  const date = new Date(val * 1000);
  if (Number.isNaN(date.getTime())) return undefined;
  return `${date.toISOString()} (${formatDeltaSeconds(val - nowSec)})`;
}

export function parseJwtStructure(rawToken: string, nowMs = Date.now()): JwtStructureResult {
  const trimmed = rawToken.trim();
  if (!trimmed) {
    throw new Error('Paste a JWT token to decode.');
  }

  let strippedBearer = false;
  let token = trimmed;
  if (/^bearer\s+/i.test(token)) {
    token = token.replace(/^bearer\s+/i, '').trim();
    strippedBearer = true;
  }

  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1]) {
    throw new Error('Invalid JWT format. Expected 3 dot-separated segments (header.payload.signature).');
  }

  const [headerB64, payloadB64, sigB64] = parts;

  let headerRaw: string;
  let payloadRaw: string;
  try {
    headerRaw = base64UrlToUtf8(headerB64);
  } catch {
    throw new Error('Invalid Base64URL encoding in JWT header.');
  }
  try {
    payloadRaw = base64UrlToUtf8(payloadB64);
  } catch {
    throw new Error('Invalid Base64URL encoding in JWT payload.');
  }

  let headerParsed: unknown;
  let payloadParsed: unknown;
  try {
    headerParsed = JSON.parse(headerRaw);
  } catch {
    throw new Error('JWT header is not valid JSON.');
  }
  try {
    payloadParsed = JSON.parse(payloadRaw);
  } catch {
    throw new Error('JWT payload is not valid JSON.');
  }

  if (!headerParsed || typeof headerParsed !== 'object' || Array.isArray(headerParsed)) {
    throw new Error('JWT header must be a JSON object.');
  }
  if (!payloadParsed || typeof payloadParsed !== 'object' || Array.isArray(payloadParsed)) {
    throw new Error('JWT payload must be a JSON object.');
  }

  const header = headerParsed as Record<string, unknown>;
  const payload = payloadParsed as Record<string, unknown>;
  const algorithm = typeof header.alg === 'string' ? header.alg : 'unknown';
  const nowSec = Math.floor(nowMs / 1000);

  const warnings: string[] = [];
  if (algorithm.toLowerCase() === 'none') {
    warnings.push('Unsecured JWT: alg is "none". Do not trust unverified tokens in production.');
  }
  if (!sigB64 && algorithm.toLowerCase() !== 'none') {
    warnings.push('JWT has an empty signature segment.');
  }

  const exp = typeof payload.exp === 'number' ? payload.exp : undefined;
  const nbf = typeof payload.nbf === 'number' ? payload.nbf : undefined;
  const isExpired = exp !== undefined && nowSec >= exp;
  const isNotYetValid = nbf !== undefined && nowSec < nbf;

  if (isExpired) {
    warnings.push(`Token expired ${formatDeltaSeconds(exp - nowSec)}.`);
  }
  if (isNotYetValid) {
    warnings.push(`Token not valid until ${new Date(nbf * 1000).toISOString()}.`);
  }

  const claims: JwtClaimInfo[] = Object.entries(payload).map(([key, value]) => {
    const label = REGISTERED_CLAIM_LABELS[key] ?? 'Custom Claim';
    const formatted =
      key === 'exp' || key === 'iat' || key === 'nbf' ? formatEpochClaim(value, nowSec) : undefined;
    return { key, label, value, formatted };
  });

  return {
    validFormat: true,
    strippedBearer,
    rawParts: [headerB64, payloadB64, sigB64],
    header,
    payload,
    headerJson: JSON.stringify(header, null, 2),
    payloadJson: JSON.stringify(payload, null, 2),
    signingInput: `${headerB64}.${payloadB64}`,
    signatureB64u: sigB64,
    algorithm,
    claims,
    isExpired,
    isNotYetValid,
    warnings
  };
}

export async function decodeJwt(
  rawToken: string,
  options?: { secret?: string; secretIsBase64?: boolean; nowMs?: number }
): Promise<JwtDecodeResult> {
  const structure = parseJwtStructure(rawToken, options?.nowMs);
  const secret = options?.secret ?? '';

  if (!secret) {
    return {
      ...structure,
      signatureVerified: null,
      verificationMessage: 'Enter an HMAC secret (HS256/HS384/HS512) to verify the signature.'
    };
  }

  const alg = structure.algorithm as JwtHmacAlgorithm;
  if (!(alg in JWT_ALG_TO_HASH)) {
    return {
      ...structure,
      signatureVerified: null,
      verificationMessage: `Symmetric HMAC verification supports HS256, HS384, and HS512 (token uses "${structure.algorithm}").`
    };
  }

  if (!structure.signatureB64u) {
    return {
      ...structure,
      signatureVerified: false,
      verificationMessage: 'Signature missing.'
    };
  }

  let sigBytes: Uint8Array;
  try {
    sigBytes = base64UrlToBytes(structure.signatureB64u);
  } catch {
    return {
      ...structure,
      signatureVerified: false,
      verificationMessage: 'Malformed Base64URL signature.'
    };
  }

  const keyBytes = options?.secretIsBase64 ? base64ToBytes(secret) : utf8ToBytes(secret);
  const ok = await hmacVerifyBytes(
    JWT_ALG_TO_HASH[alg],
    keyBytes,
    utf8ToBytes(structure.signingInput),
    sigBytes
  );

  return {
    ...structure,
    signatureVerified: ok,
    verificationMessage: ok
      ? `Signature verified (${alg}).`
      : `Signature mismatch for ${alg} with the provided secret.`
  };
}

export async function signJwt(
  payloadInput: Record<string, unknown>,
  secret: string,
  options?: JwtGenerateOptions
): Promise<JwtGenerateResult> {
  if (!payloadInput || typeof payloadInput !== 'object' || Array.isArray(payloadInput)) {
    throw new Error('JWT payload must be a JSON object.');
  }
  if (!secret) {
    throw new Error('Signing secret is required for HMAC JWT generation.');
  }

  const algorithm: JwtHmacAlgorithm = options?.algorithm ?? 'HS256';
  const hashAlg = JWT_ALG_TO_HASH[algorithm];
  if (!hashAlg) {
    throw new Error(`Unsupported JWT signing algorithm: ${algorithm}`);
  }

  const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  const header: Record<string, unknown> = {
    ...(options?.header ?? {}),
    alg: algorithm,
    typ: typeof options?.header?.typ === 'string' ? options.header.typ : 'JWT'
  };

  const payload: Record<string, unknown> = { ...payloadInput };
  if (options?.autoIat && payload.iat === undefined) {
    payload.iat = nowSec;
  }
  if (
    typeof options?.expiresInSeconds === 'number' &&
    Number.isFinite(options.expiresInSeconds) &&
    options.expiresInSeconds > 0 &&
    payload.exp === undefined
  ) {
    payload.exp = nowSec + Math.round(options.expiresInSeconds);
  }

  const headerJson = JSON.stringify(header, null, 2);
  const payloadJson = JSON.stringify(payload, null, 2);
  const headerB64u = utf8ToBase64Url(JSON.stringify(header));
  const payloadB64u = utf8ToBase64Url(JSON.stringify(payload));
  const signingInput = `${headerB64u}.${payloadB64u}`;

  const keyBytes = options?.secretIsBase64 ? base64ToBytes(secret) : utf8ToBytes(secret);
  const sigBytes = await hmacBytes(hashAlg, keyBytes, utf8ToBytes(signingInput));
  const signatureB64u = bytesToBase64Url(sigBytes);

  return {
    token: `${signingInput}.${signatureB64u}`,
    algorithm,
    header,
    payload,
    headerJson,
    payloadJson,
    signingInput,
    signatureB64u
  };
}
