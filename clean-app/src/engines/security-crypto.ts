/**
 * Security & Cryptography Engine (Milestone M6.2)
 * Zero external network calls; 100% browser-local execution via Web Crypto API,
 * binary JPEG/PNG chunk parsing, exifr metadata inspection, and CSPRNG helpers.
 */

import exifr from 'exifr';
import QRCode from 'qrcode';
import {
  base64ToBytes,
  base64UrlToBytes,
  bytesToBase64,
  bytesToBase64Url,
  bytesToHex,
  bytesToUtf8,
  decodeJwt,
  hmacBytes,
  md5Bytes,
  parseJwtStructure,
  utf8ToBytes,
  type JwtStructureResult
} from './encoding-crypto';
import { assertSafeRegex, ReDoSGuardError, REGEX_MAX_INPUT_LENGTH } from './dev-utilities';

const JKENC_MAGIC = new Uint8Array([0x4a, 0x4b, 0x45, 0x4e, 0x43]); // "JKENC"
const JKENC_VERSION = 0x01;
const JKENC_ALG_AES_GCM_PBKDF2 = 0x01;
const JKENC_KIND_TEXT = 0x01;
const JKENC_KIND_FILE = 0x02;
const JKENC_HEADER_LEN = 40;
const JKENC_SALT_LEN = 16;
const JKENC_IV_LEN = 12;
export const DEFAULT_PBKDF2_ITERATIONS = 250_000;

const ARMOR_HEADER = '-----BEGIN JELLYKIT ENCRYPTED MESSAGE-----';
const ARMOR_FOOTER = '-----END JELLYKIT ENCRYPTED MESSAGE-----';

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto API is unavailable in this environment.');
  }
  return subtle;
}

function getRandomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}

function toBufferSource(bytes: Uint8Array): BufferSource {
  const NodeBuffer = (globalThis as { Buffer?: { from(data: Uint8Array): Uint8Array } }).Buffer;
  if (NodeBuffer) {
    return NodeBuffer.from(bytes) as unknown as BufferSource;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function wrapLines(str: string, width = 64): string {
  const lines: string[] = [];
  for (let i = 0; i < str.length; i += width) {
    lines.push(str.slice(i, i + width));
  }
  return lines.join('\n');
}

function derToPem(der: ArrayBuffer | Uint8Array, label: string): string {
  const bytes = der instanceof Uint8Array ? der : new Uint8Array(der);
  const b64 = bytesToBase64(bytes);
  return `-----BEGIN ${label}-----\n${wrapLines(b64, 64)}\n-----END ${label}-----`;
}

function pemToDer(pem: string): Uint8Array {
  const cleaned = pem
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('Empty PEM block.');
  }
  return base64ToBytes(cleaned);
}

// ============================================================================
// 1. AES-256-GCM + PBKDF2-SHA256 Envelope Encryption / Decryption
// ============================================================================

export interface JkencEnvelopeInfo {
  version: number;
  algorithm: 'AES-256-GCM + PBKDF2-SHA256';
  kind: 'text' | 'file';
  iterations: number;
  saltHex: string;
  ivHex: string;
  ciphertextBytes: number;
}

export interface TextEncryptResult {
  ciphertext: string;
  rawBase64: string;
  armored: boolean;
  envelope: JkencEnvelopeInfo;
}

export interface TextDecryptResult {
  plaintext: string;
  envelope: JkencEnvelopeInfo;
  embeddedFileName?: string;
}

export interface FileEncryptResult {
  encryptedBytes: Uint8Array;
  suggestedName: string;
  envelope: JkencEnvelopeInfo;
}

export interface FileDecryptResult {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  envelope: JkencEnvelopeInfo;
}

async function deriveAes256GcmKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  if (!password) {
    throw new Error('Password cannot be empty.');
  }
  const subtle = getSubtle();
  const baseKey = await subtle.importKey(
    'raw',
    toBufferSource(utf8ToBytes(password)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toBufferSource(salt),
      iterations,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

function buildEnvelopeBytes(
  kind: number,
  iterations: number,
  salt: Uint8Array,
  iv: Uint8Array,
  ciphertext: Uint8Array
): Uint8Array {
  const out = new Uint8Array(JKENC_HEADER_LEN + ciphertext.length);
  out.set(JKENC_MAGIC, 0);
  out[5] = JKENC_VERSION;
  out[6] = JKENC_ALG_AES_GCM_PBKDF2;
  out[7] = kind;
  const view = new DataView(out.buffer);
  view.setUint32(8, iterations >>> 0, false);
  out.set(salt, 12);
  out.set(iv, 28);
  out.set(ciphertext, JKENC_HEADER_LEN);
  return out;
}

export function inspectJkencEnvelope(envelopeBytes: Uint8Array): JkencEnvelopeInfo {
  if (envelopeBytes.length < JKENC_HEADER_LEN + 16) {
    throw new Error('Invalid encrypted payload: data is shorter than the JKENC envelope header.');
  }
  for (let i = 0; i < JKENC_MAGIC.length; i++) {
    if (envelopeBytes[i] !== JKENC_MAGIC[i]) {
      throw new Error('Invalid encrypted payload: missing JKENC envelope magic header.');
    }
  }
  const version = envelopeBytes[5];
  if (version !== JKENC_VERSION) {
    throw new Error(`Unsupported JKENC envelope version: ${version}.`);
  }
  const alg = envelopeBytes[6];
  if (alg !== JKENC_ALG_AES_GCM_PBKDF2) {
    throw new Error(`Unsupported JKENC cipher algorithm ID: ${alg}.`);
  }
  const kindByte = envelopeBytes[7];
  if (kindByte !== JKENC_KIND_TEXT && kindByte !== JKENC_KIND_FILE) {
    throw new Error(`Unknown JKENC payload kind: ${kindByte}.`);
  }
  const view = new DataView(envelopeBytes.buffer, envelopeBytes.byteOffset, envelopeBytes.byteLength);
  const iterations = view.getUint32(8, false);
  if (iterations < 1) {
    throw new Error('Invalid PBKDF2 iteration count in envelope.');
  }
  const salt = envelopeBytes.subarray(12, 28);
  const iv = envelopeBytes.subarray(28, 40);
  return {
    version,
    algorithm: 'AES-256-GCM + PBKDF2-SHA256',
    kind: kindByte === JKENC_KIND_FILE ? 'file' : 'text',
    iterations,
    saltHex: bytesToHex(salt),
    ivHex: bytesToHex(iv),
    ciphertextBytes: envelopeBytes.length - JKENC_HEADER_LEN
  };
}

function decodeTextEnvelopeInput(input: string): Uint8Array {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Paste an encrypted Base64 or armored JKENC message.');
  }
  let body = trimmed;
  if (body.includes(ARMOR_HEADER)) {
    body = body
      .replace(ARMOR_HEADER, '')
      .replace(ARMOR_FOOTER, '')
      .trim();
  } else if (/^JKENC1[:.]/i.test(body)) {
    body = body.slice(7).trim();
  }
  return base64ToBytes(body);
}

function encodeFilePayloadFrame(fileBytes: Uint8Array, fileName: string, mimeType: string): Uint8Array {
  const nameBytes = utf8ToBytes(fileName).subarray(0, 1024);
  const mimeBytes = utf8ToBytes(mimeType).subarray(0, 256);
  const frame = new Uint8Array(4 + nameBytes.length + mimeBytes.length + fileBytes.length);
  const view = new DataView(frame.buffer);
  view.setUint16(0, nameBytes.length, false);
  frame.set(nameBytes, 2);
  const mimeOffset = 2 + nameBytes.length;
  view.setUint16(mimeOffset, mimeBytes.length, false);
  frame.set(mimeBytes, mimeOffset + 2);
  frame.set(fileBytes, mimeOffset + 2 + mimeBytes.length);
  return frame;
}

function decodeFilePayloadFrame(frame: Uint8Array): { fileName: string; mimeType: string; bytes: Uint8Array } {
  if (frame.length < 4) {
    throw new Error('Corrupted file payload frame.');
  }
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  const nameLen = view.getUint16(0, false);
  if (4 + nameLen > frame.length) {
    throw new Error('Corrupted filename length in decrypted file.');
  }
  const fileName = bytesToUtf8(frame.subarray(2, 2 + nameLen)) || 'decrypted.bin';
  const mimeLenOffset = 2 + nameLen;
  const mimeLen = view.getUint16(mimeLenOffset, false);
  const dataOffset = mimeLenOffset + 2 + mimeLen;
  if (dataOffset > frame.length) {
    throw new Error('Corrupted MIME header in decrypted file.');
  }
  const mimeType = bytesToUtf8(frame.subarray(mimeLenOffset + 2, dataOffset)) || 'application/octet-stream';
  return {
    fileName,
    mimeType,
    bytes: frame.slice(dataOffset)
  };
}

export async function encryptText(
  plaintext: string,
  password: string,
  options?: { armor?: boolean; iterations?: number }
): Promise<TextEncryptResult> {
  const iterations = Math.max(10_000, Math.floor(options?.iterations ?? DEFAULT_PBKDF2_ITERATIONS));
  const salt = getRandomBytes(JKENC_SALT_LEN);
  const iv = getRandomBytes(JKENC_IV_LEN);
  const key = await deriveAes256GcmKey(password, salt, iterations, 'encrypt');
  const subtle = getSubtle();
  const encryptedBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: toBufferSource(iv) },
    key,
    toBufferSource(utf8ToBytes(plaintext))
  );
  const envelopeBytes = buildEnvelopeBytes(
    JKENC_KIND_TEXT,
    iterations,
    salt,
    iv,
    new Uint8Array(encryptedBuf)
  );
  const rawBase64 = bytesToBase64(envelopeBytes);
  const armored = Boolean(options?.armor);
  const ciphertext = armored
    ? `${ARMOR_HEADER}\n${wrapLines(rawBase64, 64)}\n${ARMOR_FOOTER}`
    : rawBase64;
  return {
    ciphertext,
    rawBase64,
    armored,
    envelope: inspectJkencEnvelope(envelopeBytes)
  };
}

export async function decryptText(ciphertextInput: string, password: string): Promise<TextDecryptResult> {
  const envelopeBytes = decodeTextEnvelopeInput(ciphertextInput);
  const envelope = inspectJkencEnvelope(envelopeBytes);
  const salt = envelopeBytes.subarray(12, 28);
  const iv = envelopeBytes.subarray(28, 40);
  const ciphertext = envelopeBytes.subarray(JKENC_HEADER_LEN);
  const key = await deriveAes256GcmKey(password, salt, envelope.iterations, 'decrypt');
  const subtle = getSubtle();
  let plainBuf: ArrayBuffer;
  try {
    plainBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: toBufferSource(iv) },
      key,
      toBufferSource(ciphertext)
    );
  } catch {
    throw new Error('Decryption failed: wrong password or corrupted/tampered ciphertext.');
  }
  const plainBytes = new Uint8Array(plainBuf);
  if (envelope.kind === 'file') {
    const unpacked = decodeFilePayloadFrame(plainBytes);
    return {
      plaintext: bytesToUtf8(unpacked.bytes),
      envelope,
      embeddedFileName: unpacked.fileName
    };
  }
  return {
    plaintext: bytesToUtf8(plainBytes),
    envelope
  };
}

export async function encryptFileBytes(
  fileBytes: Uint8Array,
  password: string,
  options?: { fileName?: string; mimeType?: string; iterations?: number }
): Promise<FileEncryptResult> {
  const iterations = Math.max(10_000, Math.floor(options?.iterations ?? DEFAULT_PBKDF2_ITERATIONS));
  const fileName = options?.fileName?.trim() || 'file.bin';
  const mimeType = options?.mimeType?.trim() || 'application/octet-stream';
  const salt = getRandomBytes(JKENC_SALT_LEN);
  const iv = getRandomBytes(JKENC_IV_LEN);
  const key = await deriveAes256GcmKey(password, salt, iterations, 'encrypt');
  const framed = encodeFilePayloadFrame(fileBytes, fileName, mimeType);
  const subtle = getSubtle();
  const encryptedBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: toBufferSource(iv) },
    key,
    toBufferSource(framed)
  );
  const encryptedBytes = buildEnvelopeBytes(
    JKENC_KIND_FILE,
    iterations,
    salt,
    iv,
    new Uint8Array(encryptedBuf)
  );
  return {
    encryptedBytes,
    suggestedName: fileName.endsWith('.jkenc') ? fileName : `${fileName}.jkenc`,
    envelope: inspectJkencEnvelope(encryptedBytes)
  };
}

export async function decryptFileBytes(
  jkencBytes: Uint8Array,
  password: string
): Promise<FileDecryptResult> {
  const envelope = inspectJkencEnvelope(jkencBytes);
  const salt = jkencBytes.subarray(12, 28);
  const iv = jkencBytes.subarray(28, 40);
  const ciphertext = jkencBytes.subarray(JKENC_HEADER_LEN);
  const key = await deriveAes256GcmKey(password, salt, envelope.iterations, 'decrypt');
  const subtle = getSubtle();
  let plainBuf: ArrayBuffer;
  try {
    plainBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: toBufferSource(iv) },
      key,
      toBufferSource(ciphertext)
    );
  } catch {
    throw new Error('File decryption failed: wrong password or corrupted .jkenc archive.');
  }
  const plainBytes = new Uint8Array(plainBuf);
  if (envelope.kind === 'file') {
    const unpacked = decodeFilePayloadFrame(plainBytes);
    return {
      ...unpacked,
      envelope
    };
  }
  return {
    bytes: plainBytes,
    fileName: 'decrypted.txt',
    mimeType: 'text/plain;charset=utf-8',
    envelope
  };
}

// ============================================================================
// 2. Asymmetric Key Pair Generators (RSA, ECDSA, Ed25519, OpenSSH)
// ============================================================================

export type AsymmetricAlgorithmChoice =
  | 'RSA-OAEP'
  | 'RSA-PSS'
  | 'ECDSA-P256'
  | 'ECDSA-P384'
  | 'Ed25519';

export type RsaKeyAlgorithm = 'RSA-OAEP' | 'RSA-PSS' | 'RSASSA-PKCS1-v1_5';
export type RsaModulusBits = 2048 | 4096;
export type RsaHashAlg = 'SHA-256' | 'SHA-384' | 'SHA-512';
export type SshKeyTypeChoice = 'ed25519' | 'rsa-2048' | 'rsa-4096' | 'ecdsa-p256' | 'ecdsa-p384';

export interface GeneratedKeyPairResult {
  supported: boolean;
  algorithmLabel: string;
  fallbackNotice?: string;
  publicKeyPem: string;
  privateKeyPem: string;
  publicKeyJwk: JsonWebKey | null;
  privateKeyJwk: JsonWebKey | null;
  sshPublicKey?: string;
  sshPrivateKey?: string;
  fingerprintSha256?: string;
  fingerprintMd5?: string;
}

function sshEncodeString(input: string | Uint8Array): Uint8Array {
  const data = typeof input === 'string' ? utf8ToBytes(input) : input;
  const out = new Uint8Array(4 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length >>> 0, false);
  out.set(data, 4);
  return out;
}

function sshEncodeMpint(raw: Uint8Array): Uint8Array {
  let start = 0;
  while (start < raw.length && raw[start] === 0) {
    start++;
  }
  const trimmed = raw.subarray(start);
  if (trimmed.length === 0) {
    return new Uint8Array(4);
  }
  if ((trimmed[0] & 0x80) !== 0) {
    const prefixed = new Uint8Array(trimmed.length + 1);
    prefixed[0] = 0x00;
    prefixed.set(trimmed, 1);
    return sshEncodeString(prefixed);
  }
  return sshEncodeString(trimmed);
}

function sshUint32(val: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, val >>> 0, false);
  return out;
}

async function computeSshFingerprints(pubBlob: Uint8Array): Promise<{ sha256: string; md5: string }> {
  const subtle = getSubtle();
  const shaBuf = await subtle.digest('SHA-256', toBufferSource(pubBlob));
  const shaB64 = bytesToBase64(new Uint8Array(shaBuf)).replace(/=+$/g, '');
  const md5 = md5Bytes(pubBlob);
  const md5Pairs = bytesToHex(md5).match(/../g) ?? [];
  return {
    sha256: `SHA256:${shaB64}`,
    md5: md5Pairs.join(':')
  };
}

function buildOpenSshPrivateKeyPem(pubBlob: Uint8Array, privateKeyBody: Uint8Array): string {
  const check = new Uint8Array(4);
  globalThis.crypto.getRandomValues(check);
  const rawPrivate = concatBytes(check, check, privateKeyBody);
  const padNeeded = (8 - (rawPrivate.length % 8)) % 8;
  const padding = new Uint8Array(padNeeded);
  for (let i = 0; i < padNeeded; i++) {
    padding[i] = i + 1;
  }
  const paddedPrivate = concatBytes(rawPrivate, padding);
  const magic = utf8ToBytes('openssh-key-v1\0');
  const fullBlob = concatBytes(
    magic,
    sshEncodeString('none'),
    sshEncodeString('none'),
    sshEncodeString(new Uint8Array(0)),
    sshUint32(1),
    sshEncodeString(pubBlob),
    sshEncodeString(paddedPrivate)
  );
  return `-----BEGIN OPENSSH PRIVATE KEY-----\n${wrapLines(bytesToBase64(fullBlob), 70)}\n-----END OPENSSH PRIVATE KEY-----`;
}

export async function isEd25519Supported(): Promise<boolean> {
  try {
    const subtle = getSubtle();
    const pair = await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    return Boolean(pair?.publicKey && pair?.privateKey);
  } catch {
    return false;
  }
}

export async function generateRsaKeyPair(options?: {
  algorithm?: RsaKeyAlgorithm;
  modulusBits?: RsaModulusBits;
  hash?: RsaHashAlg;
  comment?: string;
}): Promise<GeneratedKeyPairResult> {
  const algorithm = options?.algorithm ?? 'RSA-OAEP';
  const modulusLength = options?.modulusBits ?? 2048;
  const hash = options?.hash ?? 'SHA-256';
  const comment = options?.comment?.trim() || 'jellykit-local';
  const usages: KeyUsage[] = algorithm === 'RSA-OAEP' ? ['encrypt', 'decrypt'] : ['sign', 'verify'];
  const subtle = getSubtle();

  const keyPair = (await subtle.generateKey(
    {
      name: algorithm,
      modulusLength,
      publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
      hash
    },
    true,
    usages
  )) as CryptoKeyPair;

  const [spki, pkcs8, pubJwk, privJwk] = await Promise.all([
    subtle.exportKey('spki', keyPair.publicKey),
    subtle.exportKey('pkcs8', keyPair.privateKey),
    subtle.exportKey('jwk', keyPair.publicKey),
    subtle.exportKey('jwk', keyPair.privateKey)
  ]);

  let sshPublicKey: string | undefined;
  let sshPrivateKey: string | undefined;
  let fingerprintSha256: string | undefined;
  let fingerprintMd5: string | undefined;

  if (pubJwk.n && pubJwk.e) {
    const nBytes = base64UrlToBytes(pubJwk.n);
    const eBytes = base64UrlToBytes(pubJwk.e);
    const pubBlob = concatBytes(
      sshEncodeString('ssh-rsa'),
      sshEncodeMpint(eBytes),
      sshEncodeMpint(nBytes)
    );
    sshPublicKey = `ssh-rsa ${bytesToBase64(pubBlob)} ${comment}`;
    const fps = await computeSshFingerprints(pubBlob);
    fingerprintSha256 = fps.sha256;
    fingerprintMd5 = fps.md5;

    if (privJwk.d && privJwk.p && privJwk.q && privJwk.qi) {
      const privBody = concatBytes(
        sshEncodeString('ssh-rsa'),
        sshEncodeMpint(nBytes),
        sshEncodeMpint(eBytes),
        sshEncodeMpint(base64UrlToBytes(privJwk.d)),
        sshEncodeMpint(base64UrlToBytes(privJwk.qi)),
        sshEncodeMpint(base64UrlToBytes(privJwk.p)),
        sshEncodeMpint(base64UrlToBytes(privJwk.q)),
        sshEncodeString(comment)
      );
      sshPrivateKey = buildOpenSshPrivateKeyPem(pubBlob, privBody);
    }
  }

  return {
    supported: true,
    algorithmLabel: `${algorithm} (${modulusLength}-bit, ${hash})`,
    publicKeyPem: derToPem(spki, 'PUBLIC KEY'),
    privateKeyPem: derToPem(pkcs8, 'PRIVATE KEY'),
    publicKeyJwk: pubJwk,
    privateKeyJwk: privJwk,
    sshPublicKey,
    sshPrivateKey,
    fingerprintSha256,
    fingerprintMd5
  };
}

export async function generateAsymmetricKeyPair(options?: {
  algorithm?: AsymmetricAlgorithmChoice;
  modulusBits?: RsaModulusBits;
  hash?: RsaHashAlg;
  comment?: string;
}): Promise<GeneratedKeyPairResult> {
  const choice = options?.algorithm ?? 'ECDSA-P256';
  const comment = options?.comment?.trim() || 'jellykit-local';

  if (choice === 'RSA-OAEP' || choice === 'RSA-PSS') {
    return generateRsaKeyPair({
      algorithm: choice,
      modulusBits: options?.modulusBits ?? 2048,
      hash: options?.hash ?? 'SHA-256',
      comment
    });
  }

  const subtle = getSubtle();

  if (choice === 'Ed25519') {
    try {
      const keyPair = (await subtle.generateKey({ name: 'Ed25519' }, true, [
        'sign',
        'verify'
      ])) as CryptoKeyPair;
      const [spki, pkcs8, pubJwk, privJwk] = await Promise.all([
        subtle.exportKey('spki', keyPair.publicKey),
        subtle.exportKey('pkcs8', keyPair.privateKey),
        subtle.exportKey('jwk', keyPair.publicKey),
        subtle.exportKey('jwk', keyPair.privateKey)
      ]);
      let sshPublicKey: string | undefined;
      let sshPrivateKey: string | undefined;
      let fingerprintSha256: string | undefined;
      let fingerprintMd5: string | undefined;
      if (pubJwk.x) {
        const pub32 = base64UrlToBytes(pubJwk.x);
        const pubBlob = concatBytes(sshEncodeString('ssh-ed25519'), sshEncodeString(pub32));
        sshPublicKey = `ssh-ed25519 ${bytesToBase64(pubBlob)} ${comment}`;
        const fps = await computeSshFingerprints(pubBlob);
        fingerprintSha256 = fps.sha256;
        fingerprintMd5 = fps.md5;
        if (privJwk.d) {
          const priv32 = base64UrlToBytes(privJwk.d);
          const priv64 = concatBytes(priv32, pub32);
          const privBody = concatBytes(
            sshEncodeString('ssh-ed25519'),
            sshEncodeString(pub32),
            sshEncodeString(priv64),
            sshEncodeString(comment)
          );
          sshPrivateKey = buildOpenSshPrivateKeyPem(pubBlob, privBody);
        }
      }
      return {
        supported: true,
        algorithmLabel: 'Ed25519 (RFC 8032)',
        publicKeyPem: derToPem(spki, 'PUBLIC KEY'),
        privateKeyPem: derToPem(pkcs8, 'PRIVATE KEY'),
        publicKeyJwk: pubJwk,
        privateKeyJwk: privJwk,
        sshPublicKey,
        sshPrivateKey,
        fingerprintSha256,
        fingerprintMd5
      };
    } catch {
      return {
        supported: false,
        algorithmLabel: 'Ed25519 (Unavailable)',
        fallbackNotice:
          'Web Crypto Ed25519 is not supported in this browser runtime. Switch to ECDSA P-256 or RSA-2048/4096.',
        publicKeyPem: '',
        privateKeyPem: '',
        publicKeyJwk: null,
        privateKeyJwk: null
      };
    }
  }

  const namedCurve = choice === 'ECDSA-P384' ? 'P-384' : 'P-256';
  const sshCurve = choice === 'ECDSA-P384' ? 'nistp384' : 'nistp256';
  const sshType = `ecdsa-sha2-${sshCurve}`;

  const keyPair = (await subtle.generateKey(
    { name: 'ECDSA', namedCurve },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;

  const [spki, pkcs8, pubJwk, privJwk] = await Promise.all([
    subtle.exportKey('spki', keyPair.publicKey),
    subtle.exportKey('pkcs8', keyPair.privateKey),
    subtle.exportKey('jwk', keyPair.publicKey),
    subtle.exportKey('jwk', keyPair.privateKey)
  ]);

  let sshPublicKey: string | undefined;
  let fingerprintSha256: string | undefined;
  let fingerprintMd5: string | undefined;

  if (pubJwk.x && pubJwk.y) {
    const q = concatBytes(new Uint8Array([0x04]), base64UrlToBytes(pubJwk.x), base64UrlToBytes(pubJwk.y));
    const pubBlob = concatBytes(
      sshEncodeString(sshType),
      sshEncodeString(sshCurve),
      sshEncodeString(q)
    );
    sshPublicKey = `${sshType} ${bytesToBase64(pubBlob)} ${comment}`;
    const fps = await computeSshFingerprints(pubBlob);
    fingerprintSha256 = fps.sha256;
    fingerprintMd5 = fps.md5;
  }

  return {
    supported: true,
    algorithmLabel: `ECDSA (${namedCurve})`,
    publicKeyPem: derToPem(spki, 'PUBLIC KEY'),
    privateKeyPem: derToPem(pkcs8, 'PRIVATE KEY'),
    publicKeyJwk: pubJwk,
    privateKeyJwk: privJwk,
    sshPublicKey,
    fingerprintSha256,
    fingerprintMd5
  };
}

export async function generateSshKeyPair(options?: {
  keyType?: SshKeyTypeChoice;
  comment?: string;
}): Promise<GeneratedKeyPairResult> {
  const keyType = options?.keyType ?? 'ed25519';
  const comment = options?.comment?.trim() || 'user@jellykit.local';
  switch (keyType) {
    case 'ed25519':
      return generateAsymmetricKeyPair({ algorithm: 'Ed25519', comment });
    case 'rsa-2048':
      return generateRsaKeyPair({ algorithm: 'RSA-PSS', modulusBits: 2048, hash: 'SHA-256', comment });
    case 'rsa-4096':
      return generateRsaKeyPair({ algorithm: 'RSA-PSS', modulusBits: 4096, hash: 'SHA-256', comment });
    case 'ecdsa-p256':
      return generateAsymmetricKeyPair({ algorithm: 'ECDSA-P256', comment });
    case 'ecdsa-p384':
      return generateAsymmetricKeyPair({ algorithm: 'ECDSA-P384', comment });
  }
}

// ============================================================================
// 3. RFC 6238 TOTP Generator & QR URI Builder
// ============================================================================

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export type TotpAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-512';

export interface TotpResult {
  code: string;
  previousCode: string;
  nextCode: string;
  counter: number;
  remainingSeconds: number;
  period: number;
  digits: number;
  algorithm: TotpAlgorithm;
  otpauthUri: string;
  secretNormalized: string;
}

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[\s-]+/g, '').replace(/=+$/g, '');
  if (!clean) {
    throw new Error('Enter a Base32 TOTP secret key.');
  }
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character "${clean[i]}". Expected A-Z and 2-7.`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function generateTotpSecret(byteLength = 20): string {
  const clamped = Math.max(10, Math.min(64, Math.floor(byteLength)));
  return base32Encode(getRandomBytes(clamped));
}

export function buildOtpAuthUri(options: {
  secret: string;
  account?: string;
  issuer?: string;
  algorithm?: TotpAlgorithm;
  digits?: number;
  period?: number;
}): string {
  const secretClean = base32Encode(base32Decode(options.secret));
  const issuer = (options.issuer ?? 'Jellykit Site').trim() || 'Jellykit Site';
  const account = (options.account ?? 'user@example.com').trim() || 'user';
  const algorithm = options.algorithm ?? 'SHA-1';
  const digits = options.digits ?? 6;
  const period = options.period ?? 30;
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const algParam = algorithm.replace('-', '');
  const params = new URLSearchParams({
    secret: secretClean,
    issuer,
    algorithm: algParam,
    digits: String(digits),
    period: String(period)
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

async function computeHotpForCounter(
  secretBytes: Uint8Array,
  counter: number,
  digits: number,
  algorithm: TotpAlgorithm
): Promise<string> {
  const counterBytes = new Uint8Array(8);
  const hi = Math.floor(counter / 0x100000000);
  const lo = counter >>> 0;
  const view = new DataView(counterBytes.buffer);
  view.setUint32(0, hi >>> 0, false);
  view.setUint32(4, lo, false);

  const mac = await hmacBytes(algorithm, secretBytes, counterBytes);
  const offset = mac[mac.length - 1] & 0x0f;
  const binCode =
    ((mac[offset] & 0x7f) << 24) |
    ((mac[offset + 1] & 0xff) << 16) |
    ((mac[offset + 2] & 0xff) << 8) |
    (mac[offset + 3] & 0xff);
  const mod = 10 ** digits;
  return String(binCode % mod).padStart(digits, '0');
}

export async function generateTotpCode(options: {
  secret: string;
  algorithm?: TotpAlgorithm;
  digits?: 6 | 7 | 8;
  period?: number;
  nowMs?: number;
  account?: string;
  issuer?: string;
}): Promise<TotpResult> {
  const secretBytes = base32Decode(options.secret);
  const secretNormalized = base32Encode(secretBytes);
  const algorithm = options.algorithm ?? 'SHA-1';
  const digits = options.digits ?? 6;
  const period = Math.max(5, Math.min(300, Math.floor(options.period ?? 30)));
  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  const counter = Math.floor(nowSec / period);
  const elapsed = ((nowSec % period) + period) % period;
  const remainingSeconds = period - elapsed;

  const [previousCode, code, nextCode] = await Promise.all([
    computeHotpForCounter(secretBytes, Math.max(0, counter - 1), digits, algorithm),
    computeHotpForCounter(secretBytes, counter, digits, algorithm),
    computeHotpForCounter(secretBytes, counter + 1, digits, algorithm)
  ]);

  const otpauthUri = buildOtpAuthUri({
    secret: secretNormalized,
    account: options.account,
    issuer: options.issuer,
    algorithm,
    digits,
    period
  });

  return {
    code,
    previousCode,
    nextCode,
    counter,
    remainingSeconds,
    period,
    digits,
    algorithm,
    otpauthUri,
    secretNormalized
  };
}

export async function verifyTotpCode(
  candidate: string,
  options: {
    secret: string;
    algorithm?: TotpAlgorithm;
    digits?: 6 | 7 | 8;
    period?: number;
    nowMs?: number;
    window?: number;
  }
): Promise<{ valid: boolean; delta: number | null }> {
  const clean = candidate.replace(/\s+/g, '');
  const digits = options.digits ?? 6;
  if (!/^\d+$/.test(clean) || clean.length !== digits) {
    return { valid: false, delta: null };
  }
  const secretBytes = base32Decode(options.secret);
  const algorithm = options.algorithm ?? 'SHA-1';
  const period = Math.max(5, Math.min(300, Math.floor(options.period ?? 30)));
  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  const counter = Math.floor(nowSec / period);
  const window = Math.max(0, Math.min(4, Math.floor(options.window ?? 1)));

  for (let d = -window; d <= window; d++) {
    const c = counter + d;
    if (c < 0) continue;
    const expected = await computeHotpForCounter(secretBytes, c, digits, algorithm);
    if (expected === clean) {
      return { valid: true, delta: d };
    }
  }
  return { valid: false, delta: null };
}

export async function renderTotpQrSvg(otpauthUri: string, width = 200): Promise<string> {
  return QRCode.toString(otpauthUri, {
    type: 'svg',
    margin: 2,
    width,
    errorCorrectionLevel: 'M'
  });
}

// ============================================================================
// 4. EXIF Viewer (exifr) & Lossless Binary Metadata Remover (JPEG / PNG)
// ============================================================================

export interface ExifSectionEntry {
  key: string;
  value: string;
}

export interface ExifInspectionResult {
  format: 'JPEG' | 'PNG' | 'TIFF' | 'WebP' | 'Unknown';
  byteLength: number;
  hasMetadata: boolean;
  gps: { latitude: number; longitude: number } | null;
  orientation: number | null;
  sections: Array<{ name: string; entries: ExifSectionEntry[] }>;
  totalTags: number;
}

export interface MetadataRemovalItem {
  name: string;
  byteLength: number;
}

export interface MetadataRemovalResult {
  format: 'JPEG' | 'PNG';
  cleanedBytes: Uint8Array;
  originalSize: number;
  cleanedSize: number;
  bytesRemoved: number;
  removedItems: MetadataRemovalItem[];
}

function detectImageFormat(bytes: Uint8Array): ExifInspectionResult['format'] {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'JPEG';
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'PNG';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45
  ) {
    return 'WebP';
  }
  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))
  ) {
    return 'TIFF';
  }
  return 'Unknown';
}

function formatExifValue(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (val instanceof Uint8Array || ArrayBuffer.isView(val)) {
    return `<binary ${(val as Uint8Array).byteLength} bytes>`;
  }
  if (Array.isArray(val)) {
    if (val.length > 16) return `[${val.slice(0, 16).join(', ')}, ... (${val.length} items)]`;
    return val.map((v) => String(v)).join(', ');
  }
  if (val && typeof val === 'object') {
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  }
  return String(val);
}

export async function inspectImageMetadata(bytes: Uint8Array): Promise<ExifInspectionResult> {
  const format = detectImageFormat(bytes);
  let parsed: Record<string, unknown> | undefined;
  let gpsResult: { latitude: number; longitude: number } | null = null;
  let orientationVal: number | null = null;

  try {
    parsed = (await exifr.parse(bytes, {
      tiff: true,
      ifd1: true,
      exif: true,
      gps: true,
      interop: true,
      xmp: true,
      iptc: true,
      jfif: true,
      ihdr: true,
      icc: false,
      mergeOutput: false,
      translateKeys: true,
      translateValues: true,
      reviveValues: true
    })) as Record<string, unknown> | undefined;
  } catch {
    parsed = undefined;
  }

  try {
    const g = await exifr.gps(bytes);
    if (g && typeof g.latitude === 'number' && typeof g.longitude === 'number') {
      gpsResult = { latitude: g.latitude, longitude: g.longitude };
    }
  } catch {
    gpsResult = null;
  }

  try {
    const o = await exifr.orientation(bytes);
    if (typeof o === 'number') orientationVal = o;
  } catch {
    orientationVal = null;
  }

  const sections: Array<{ name: string; entries: ExifSectionEntry[] }> = [];
  let totalTags = 0;

  if (parsed && typeof parsed === 'object') {
    for (const [sectionName, sectionData] of Object.entries(parsed)) {
      if (!sectionData || typeof sectionData !== 'object') continue;
      if (sectionData instanceof Uint8Array) continue;
      const entries: ExifSectionEntry[] = [];
      for (const [k, v] of Object.entries(sectionData as Record<string, unknown>)) {
        if (v === undefined || v === null) continue;
        entries.push({ key: k, value: formatExifValue(v) });
      }
      if (entries.length > 0) {
        totalTags += entries.length;
        sections.push({ name: sectionName.toUpperCase(), entries });
      }
    }
  }

  return {
    format,
    byteLength: bytes.length,
    hasMetadata: totalTags > 0 || gpsResult !== null,
    gps: gpsResult,
    orientation: orientationVal,
    sections,
    totalTags
  };
}

const JPEG_APP_LABELS: Record<number, string> = {
  0xe1: 'APP1 (EXIF / XMP)',
  0xe2: 'APP2 (ICC Profile / FlashPix)',
  0xec: 'APP12 (Picture Info / Ducky)',
  0xed: 'APP13 (IPTC / Photoshop)',
  0xee: 'APP14 (Adobe)',
  0xfe: 'COM (JPEG Comment)'
};

function stripJpegMetadataLossless(
  bytes: Uint8Array,
  options?: { preserveIcc?: boolean }
): MetadataRemovalResult {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error('Invalid JPEG file: missing SOI marker (FF D8).');
  }

  const outChunks: Uint8Array[] = [bytes.subarray(0, 2)];
  const removedItems: MetadataRemovalItem[] = [];
  let pos = 2;

  while (pos < bytes.length) {
    if (bytes[pos] !== 0xff) {
      // Unexpected non-marker byte before SOS; append remainder safely
      outChunks.push(bytes.subarray(pos));
      break;
    }
    while (pos < bytes.length && bytes[pos] === 0xff) {
      pos++;
    }
    if (pos >= bytes.length) break;
    const marker = bytes[pos++];

    if (marker === 0xd9) {
      // EOI
      outChunks.push(new Uint8Array([0xff, 0xd9]));
      break;
    }

    if (marker === 0xda) {
      // SOS: copy SOS marker and entire entropy-coded scan stream verbatim (zero re-compression)
      outChunks.push(new Uint8Array([0xff, 0xda]));
      outChunks.push(bytes.subarray(pos));
      break;
    }

    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      outChunks.push(new Uint8Array([0xff, marker]));
      continue;
    }

    if (pos + 2 > bytes.length) {
      throw new Error('Truncated JPEG segment length.');
    }
    const segLen = (bytes[pos] << 8) | bytes[pos + 1];
    if (segLen < 2 || pos + segLen > bytes.length) {
      throw new Error(`Invalid JPEG segment length (${segLen}) at offset ${pos}.`);
    }

    const isAppMetadata = marker >= 0xe1 && marker <= 0xef;
    const isComment = marker === 0xfe;
    let shouldStrip = isAppMetadata || isComment;

    if (shouldStrip && options?.preserveIcc && marker === 0xe2 && segLen >= 14) {
      const tag = bytesToUtf8(bytes.subarray(pos + 2, pos + 13));
      if (tag === 'ICC_PROFILE') {
        shouldStrip = false;
      }
    }

    if (shouldStrip) {
      const label =
        JPEG_APP_LABELS[marker] ?? `APP${marker - 0xe0} (Metadata Segment)`;
      removedItems.push({ name: label, byteLength: 2 + segLen });
    } else {
      outChunks.push(new Uint8Array([0xff, marker]));
      outChunks.push(bytes.subarray(pos, pos + segLen));
    }

    pos += segLen;
  }

  const cleanedBytes = concatBytes(...outChunks);
  return {
    format: 'JPEG',
    cleanedBytes,
    originalSize: bytes.length,
    cleanedSize: cleanedBytes.length,
    bytesRemoved: bytes.length - cleanedBytes.length,
    removedItems
  };
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const PNG_STRIP_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt']);

function stripPngMetadataLossless(
  bytes: Uint8Array,
  options?: { stripTime?: boolean }
): MetadataRemovalResult {
  if (bytes.length < 8 || PNG_SIG.some((b, i) => bytes[i] !== b)) {
    throw new Error('Invalid PNG file: missing 8-byte PNG signature.');
  }

  const stripSet = new Set(PNG_STRIP_CHUNKS);
  if (options?.stripTime) stripSet.add('tIME');

  const outChunks: Uint8Array[] = [bytes.subarray(0, 8)];
  const removedItems: MetadataRemovalItem[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8;

  while (pos + 12 <= bytes.length) {
    const dataLen = view.getUint32(pos, false);
    const chunkEnd = pos + 12 + dataLen;
    if (chunkEnd > bytes.length || dataLen > 0x7fffffff) {
      throw new Error(`Corrupted PNG chunk length at offset ${pos}.`);
    }
    const chunkType = String.fromCharCode(
      bytes[pos + 4],
      bytes[pos + 5],
      bytes[pos + 6],
      bytes[pos + 7]
    );

    if (stripSet.has(chunkType)) {
      removedItems.push({ name: chunkType, byteLength: 12 + dataLen });
    } else {
      outChunks.push(bytes.subarray(pos, chunkEnd));
    }

    pos = chunkEnd;
    if (chunkType === 'IEND') {
      break;
    }
  }

  const cleanedBytes = concatBytes(...outChunks);
  return {
    format: 'PNG',
    cleanedBytes,
    originalSize: bytes.length,
    cleanedSize: cleanedBytes.length,
    bytesRemoved: bytes.length - cleanedBytes.length,
    removedItems
  };
}

export function stripImageMetadata(
  bytes: Uint8Array,
  options?: { preserveIcc?: boolean; stripTime?: boolean }
): MetadataRemovalResult {
  const format = detectImageFormat(bytes);
  if (format === 'JPEG') {
    return stripJpegMetadataLossless(bytes, options);
  }
  if (format === 'PNG') {
    return stripPngMetadataLossless(bytes, options);
  }
  throw new Error(
    `Lossless binary EXIF/chunk removal currently supports JPEG and PNG images (detected: ${format}).`
  );
}

// ============================================================================
// 5. JWT Security Inspector (Symmetric + Asymmetric Verification + Audit)
// ============================================================================

export interface JwtSecurityFinding {
  level: 'ok' | 'warn' | 'danger';
  message: string;
}

export interface JwtInspectResult extends JwtStructureResult {
  signatureVerified: boolean | null;
  verificationMessage: string;
  headerBytesLength: number;
  payloadBytesLength: number;
  signatureBytesLength: number;
  findings: JwtSecurityFinding[];
}

function getAsymmetricVerifySpec(alg: string): {
  importAlg: AlgorithmIdentifier | RsaHashedImportParams | EcKeyImportParams;
  verifyAlg: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
} | null {
  switch (alg) {
    case 'RS256':
      return { importAlg: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, verifyAlg: 'RSASSA-PKCS1-v1_5' };
    case 'RS384':
      return { importAlg: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' }, verifyAlg: 'RSASSA-PKCS1-v1_5' };
    case 'RS512':
      return { importAlg: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' }, verifyAlg: 'RSASSA-PKCS1-v1_5' };
    case 'PS256':
      return { importAlg: { name: 'RSA-PSS', hash: 'SHA-256' }, verifyAlg: { name: 'RSA-PSS', saltLength: 32 } };
    case 'PS384':
      return { importAlg: { name: 'RSA-PSS', hash: 'SHA-384' }, verifyAlg: { name: 'RSA-PSS', saltLength: 48 } };
    case 'PS512':
      return { importAlg: { name: 'RSA-PSS', hash: 'SHA-512' }, verifyAlg: { name: 'RSA-PSS', saltLength: 64 } };
    case 'ES256':
      return { importAlg: { name: 'ECDSA', namedCurve: 'P-256' }, verifyAlg: { name: 'ECDSA', hash: 'SHA-256' } };
    case 'ES384':
      return { importAlg: { name: 'ECDSA', namedCurve: 'P-384' }, verifyAlg: { name: 'ECDSA', hash: 'SHA-384' } };
    case 'ES512':
      return { importAlg: { name: 'ECDSA', namedCurve: 'P-521' }, verifyAlg: { name: 'ECDSA', hash: 'SHA-512' } };
    case 'EdDSA':
      return { importAlg: { name: 'Ed25519' }, verifyAlg: { name: 'Ed25519' } };
    default:
      return null;
  }
}

export async function inspectJwtSecurity(
  rawToken: string,
  options?: { keyOrSecret?: string; secretIsBase64?: boolean; nowMs?: number }
): Promise<JwtInspectResult> {
  const structure = parseJwtStructure(rawToken, options?.nowMs);
  const keyInput = options?.keyOrSecret?.trim() ?? '';
  const alg = structure.algorithm;

  const headerBytesLength = base64UrlToBytes(structure.rawParts[0]).length;
  const payloadBytesLength = base64UrlToBytes(structure.rawParts[1]).length;
  const signatureBytesLength = structure.signatureB64u
    ? base64UrlToBytes(structure.signatureB64u).length
    : 0;

  const findings: JwtSecurityFinding[] = [];
  if (alg.toLowerCase() === 'none') {
    findings.push({ level: 'danger', message: 'alg is "none": token has no cryptographic signature.' });
  } else {
    findings.push({ level: 'ok', message: `Algorithm declared in header: ${alg}` });
  }
  if (structure.payload.exp === undefined) {
    findings.push({ level: 'warn', message: 'Missing "exp" (Expiration Time) claim.' });
  } else if (structure.isExpired) {
    findings.push({ level: 'danger', message: 'Token is expired according to "exp" claim.' });
  } else {
    findings.push({ level: 'ok', message: 'Token expiration ("exp") is currently valid.' });
  }
  if (structure.isNotYetValid) {
    findings.push({ level: 'warn', message: 'Token "nbf" (Not Before) is in the future.' });
  }
  if (structure.header.jwk || structure.header.jku || structure.header.x5u) {
    findings.push({
      level: 'warn',
      message: 'Header embeds jwk/jku/x5u — servers must never blindly trust unpinned header keys.'
    });
  }

  let signatureVerified: boolean | null = null;
  let verificationMessage = 'Provide an HMAC secret, SPKI PEM public key, or JWK to verify the signature.';

  if (keyInput) {
    if (alg === 'HS256' || alg === 'HS384' || alg === 'HS512') {
      const res = await decodeJwt(rawToken, {
        secret: keyInput,
        secretIsBase64: options?.secretIsBase64,
        nowMs: options?.nowMs
      });
      signatureVerified = res.signatureVerified;
      verificationMessage = res.verificationMessage;
    } else {
      const spec = getAsymmetricVerifySpec(alg);
      if (!spec) {
        verificationMessage = `Unsupported verification algorithm "${alg}".`;
      } else if (!structure.signatureB64u) {
        signatureVerified = false;
        verificationMessage = 'Token signature segment is empty.';
      } else {
        try {
          const subtle = getSubtle();
          let cryptoKey: CryptoKey;
          if (keyInput.startsWith('{')) {
            const jwk = JSON.parse(keyInput) as JsonWebKey;
            cryptoKey = await subtle.importKey('jwk', jwk, spec.importAlg, false, ['verify']);
          } else {
            const spki = pemToDer(keyInput);
            cryptoKey = await subtle.importKey('spki', toBufferSource(spki), spec.importAlg, false, [
              'verify'
            ]);
          }
          const sigBytes = base64UrlToBytes(structure.signatureB64u);
          const ok = await subtle.verify(
            spec.verifyAlg,
            cryptoKey,
            toBufferSource(sigBytes),
            toBufferSource(utf8ToBytes(structure.signingInput))
          );
          signatureVerified = ok;
          verificationMessage = ok
            ? `Asymmetric signature verified (${alg}).`
            : `Asymmetric signature mismatch for ${alg}.`;
        } catch (err) {
          signatureVerified = false;
          verificationMessage = `Key import/verification failed: ${
            err instanceof Error ? err.message : 'Invalid key format'
          }`;
        }
      }
    }
  }

  return {
    ...structure,
    signatureVerified,
    verificationMessage,
    headerBytesLength,
    payloadBytesLength,
    signatureBytesLength,
    findings
  };
}

// ============================================================================
// 6. ReDoS-Safe Text & PII Redactor
// ============================================================================

export type RedactRuleId =
  | 'email'
  | 'phone'
  | 'ssn'
  | 'credit-card'
  | 'ipv4'
  | 'api-key'
  | 'jwt';

export type RedactStyle = 'tag' | 'mask' | 'partial';

export interface RedactFinding {
  ruleId: string;
  label: string;
  match: string;
  replacement: string;
  index: number;
}

export interface RedactResult {
  redactedText: string;
  totalRedactions: number;
  countsByRule: Record<string, number>;
  findings: RedactFinding[];
}

export interface BuiltinRedactRule {
  id: RedactRuleId;
  label: string;
  tag: string;
  pattern: string;
  flags: string;
}

export const BUILTIN_REDACT_RULES: readonly BuiltinRedactRule[] = [
  {
    id: 'jwt',
    label: 'JWT Tokens',
    tag: 'JWT',
    pattern: '\\beyJ[A-Za-z0-9_-]{4,}\\.eyJ[A-Za-z0-9_-]{4,}\\.[A-Za-z0-9_-]{4,}\\b',
    flags: 'g'
  },
  {
    id: 'api-key',
    label: 'API Keys & Secrets',
    tag: 'SECRET',
    pattern:
      '\\b(?:sk-(?:live|test|proj)?-?[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{12,}|whsec_[A-Za-z0-9]{16,})\\b',
    flags: 'g'
  },
  {
    id: 'email',
    label: 'Email Addresses',
    tag: 'EMAIL',
    pattern: '\\b[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,128}\\.[A-Za-z]{2,24}\\b',
    flags: 'g'
  },
  {
    id: 'ssn',
    label: 'US SSN',
    tag: 'SSN',
    pattern: '\\b\\d{3}-\\d{2}-\\d{4}\\b',
    flags: 'g'
  },
  {
    id: 'credit-card',
    label: 'Credit Cards (Luhn)',
    tag: 'CARD',
    pattern: '\\b(?:\\d[ -]?){13,19}\\b',
    flags: 'g'
  },
  {
    id: 'phone',
    label: 'Phone Numbers',
    tag: 'PHONE',
    pattern: '(?:\\+?\\d{1,3}[\\s.-]?)?(?:\\(\\d{3}\\)|\\d{3})[\\s.-]?\\d{3}[\\s.-]?\\d{4}\\b',
    flags: 'g'
  },
  {
    id: 'ipv4',
    label: 'IPv4 Addresses',
    tag: 'IPV4',
    pattern:
      '\\b(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)){3}\\b',
    flags: 'g'
  }
] as const;

function passesLuhn(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function formatRedactionReplacement(
  match: string,
  tag: string,
  style: RedactStyle,
  maskChar = '█'
): string {
  if (style === 'tag') {
    return `[REDACTED:${tag}]`;
  }
  if (style === 'mask') {
    return maskChar.repeat(Math.min(24, Math.max(4, match.length)));
  }
  // partial
  if (tag === 'EMAIL') {
    const atIdx = match.indexOf('@');
    if (atIdx > 0) {
      return `${match[0]}***${match.slice(atIdx)}`;
    }
  }
  if (match.length <= 4) return maskChar.repeat(match.length);
  return `${maskChar.repeat(Math.min(12, match.length - 4))}${match.slice(-4)}`;
}

export function redactText(
  input: string,
  options?: {
    enabledRules?: RedactRuleId[];
    style?: RedactStyle;
    maskChar?: string;
    customPattern?: string;
    customFlags?: string;
    customTag?: string;
  }
): RedactResult {
  if (input.length > REGEX_MAX_INPUT_LENGTH) {
    throw new ReDoSGuardError(
      `Input exceeds maximum safe redaction length (${REGEX_MAX_INPUT_LENGTH.toLocaleString()} chars).`
    );
  }

  const enabled = new Set<RedactRuleId>(
    options?.enabledRules ?? ['jwt', 'api-key', 'email', 'ssn', 'credit-card', 'phone', 'ipv4']
  );
  const style = options?.style ?? 'tag';
  const maskChar = (options?.maskChar ?? '█').slice(0, 1) || '█';

  const activeMatchers: Array<{
    id: string;
    label: string;
    tag: string;
    re: RegExp;
    validate?: (m: string) => boolean;
  }> = [];

  for (const rule of BUILTIN_REDACT_RULES) {
    if (!enabled.has(rule.id)) continue;
    activeMatchers.push({
      id: rule.id,
      label: rule.label,
      tag: rule.tag,
      re: new RegExp(rule.pattern, rule.flags),
      validate: rule.id === 'credit-card' ? passesLuhn : undefined
    });
  }

  const customPattern = options?.customPattern?.trim() ?? '';
  if (customPattern) {
    assertSafeRegex(customPattern, input);
    const rawFlags = (options?.customFlags ?? 'g').replace(/[^gimsuy]/g, '');
    const flags = rawFlags.includes('g') ? rawFlags : `${rawFlags}g`;
    activeMatchers.push({
      id: 'custom',
      label: 'Custom Pattern',
      tag: (options?.customTag ?? 'CUSTOM').trim().toUpperCase() || 'CUSTOM',
      re: new RegExp(customPattern, flags)
    });
  }

  // Collect non-overlapping spans in priority order
  interface Span {
    start: number;
    end: number;
    ruleId: string;
    label: string;
    match: string;
    replacement: string;
  }
  const spans: Span[] = [];
  const startedAt = performance.now();

  const overlapsExisting = (start: number, end: number) =>
    spans.some((s) => start < s.end && end > s.start);

  for (const matcher of activeMatchers) {
    let m: RegExpExecArray | null;
    let steps = 0;
    while ((m = matcher.re.exec(input)) !== null) {
      steps++;
      if (steps > 10_000 || performance.now() - startedAt > 250) {
        throw new ReDoSGuardError('Redaction pattern exceeded safe execution budget.');
      }
      if (m[0].length === 0) {
        matcher.re.lastIndex++;
        continue;
      }
      if (matcher.validate && !matcher.validate(m[0])) {
        continue;
      }
      const start = m.index;
      const end = start + m[0].length;
      if (!overlapsExisting(start, end)) {
        spans.push({
          start,
          end,
          ruleId: matcher.id,
          label: matcher.label,
          match: m[0],
          replacement: formatRedactionReplacement(m[0], matcher.tag, style, maskChar)
        });
      }
    }
  }

  spans.sort((a, b) => a.start - b.start);

  let out = '';
  let cursor = 0;
  const countsByRule: Record<string, number> = {};
  const findings: RedactFinding[] = [];

  for (const s of spans) {
    out += input.slice(cursor, s.start) + s.replacement;
    cursor = s.end;
    countsByRule[s.ruleId] = (countsByRule[s.ruleId] ?? 0) + 1;
    findings.push({
      ruleId: s.ruleId,
      label: s.label,
      match: s.match,
      replacement: s.replacement,
      index: s.start
    });
  }
  out += input.slice(cursor);

  return {
    redactedText: out,
    totalRedactions: spans.length,
    countsByRule,
    findings
  };
}

// ============================================================================
// 7. CSPRNG Generators (Password, Passphrase, PIN, Base64, Hex, String, Secret)
// ============================================================================

export type EntropyStrength = 'Weak' | 'Fair' | 'Strong' | 'Very Strong' | 'Maximum';

export interface EntropyReport {
  bits: number;
  strength: EntropyStrength;
  crackEstimate: string;
}

export function estimateEntropyBits(poolSize: number, length: number): EntropyReport {
  const bits = poolSize > 1 && length > 0 ? Math.round(length * Math.log2(poolSize) * 10) / 10 : 0;
  let strength: EntropyStrength = 'Weak';
  let crackEstimate = 'Instant';
  if (bits >= 128) {
    strength = 'Maximum';
    crackEstimate = 'Centuries+ (2^128+ offline)';
  } else if (bits >= 80) {
    strength = 'Very Strong';
    crackEstimate = 'Millions of years';
  } else if (bits >= 60) {
    strength = 'Strong';
    crackEstimate = 'Years to centuries';
  } else if (bits >= 40) {
    strength = 'Fair';
    crackEstimate = 'Hours to days';
  }
  return { bits, strength, crackEstimate };
}

function randomIntBelow(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  while (true) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < limit) {
      return buf[0] % maxExclusive;
    }
  }
}

function pickRandomChar(charset: string): string {
  return charset[randomIntBelow(charset.length)];
}

function shuffleChars(chars: string[]): string {
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIntBelow(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.<>?/';
const AMBIGUOUS_RE = /[0O1lI|]/g;

export interface PasswordOptions {
  length?: number;
  count?: number;
  uppercase?: boolean;
  lowercase?: boolean;
  digits?: boolean;
  symbols?: boolean;
  excludeAmbiguous?: boolean;
}

export function generatePasswords(opts: PasswordOptions = {}): {
  items: string[];
  poolSize: number;
  entropy: EntropyReport;
} {
  const length = Math.max(4, Math.min(128, Math.floor(opts.length ?? 16)));
  const count = Math.max(1, Math.min(50, Math.floor(opts.count ?? 5)));
  const useUpper = opts.uppercase ?? true;
  const useLower = opts.lowercase ?? true;
  const useDigits = opts.digits ?? true;
  const useSymbols = opts.symbols ?? true;
  const excludeAmbiguous = opts.excludeAmbiguous ?? false;

  const filterSet = (s: string) => (excludeAmbiguous ? s.replace(AMBIGUOUS_RE, '') : s);
  const pools: string[] = [];
  if (useUpper) pools.push(filterSet(UPPER));
  if (useLower) pools.push(filterSet(LOWER));
  if (useDigits) pools.push(filterSet(DIGITS));
  if (useSymbols) pools.push(SYMBOLS);

  const nonEmptyPools = pools.filter((p) => p.length > 0);
  if (nonEmptyPools.length === 0) {
    throw new Error('Select at least one character class.');
  }
  const combined = nonEmptyPools.join('');

  const items: string[] = [];
  for (let c = 0; c < count; c++) {
    const chars: string[] = [];
    for (let p = 0; p < nonEmptyPools.length && chars.length < length; p++) {
      chars.push(pickRandomChar(nonEmptyPools[p]));
    }
    while (chars.length < length) {
      chars.push(pickRandomChar(combined));
    }
    items.push(shuffleChars(chars));
  }

  return {
    items,
    poolSize: combined.length,
    entropy: estimateEntropyBits(combined.length, length)
  };
}

// 512 distinct, clean, memorable English words (9 bits per word)
const PASSPHRASE_WORDS = (
  'acorn actor adept admin adobe agate agent agile album alert algae alias alien align alloy aloof ' +
  'alpha altar amber ambit ample angel anger angle angry ankle annex anvil apart apple apply apron ' +
  'arena argue arise armor aroma array arrow arson asset atlas attic audio audit auger aura avail ' +
  'avoid await awake award aware axiom azure bacon badge bagel baker balmy banjo barge basil basin ' +
  'basis batch baton bayou beach beads beast beech began begin being belay belly below bench berry ' +
  'bezel bicker birch birdy bison black blade blame bland blank blast blaze bleak blend bless blimp ' +
  'blind blink bliss block blond blood bloom blown blues bluff blunt blurb blush board boast boaty ' +
  'bogus bolts bonus boost booth boots booze borax border bored borne bosom bossy botch bound boxer ' +
  'brace braid brain brake brand brass brave bravo bread break breed briar bribe brick bride brief ' +
  'brine bring brink brisk broad broil broke brood brook broom broth brown brush brute buddy budge ' +
  'buggy bugle build built bulge bulky bully bunch bunny buoyed burly burnt burst buyer cabin cable ' +
  'cacao cache caddy cadet caged cairn camel cameo canal candy canny canoe canon caper carat cargo ' +
  'carol carry carve caste catch cater cause cedar cello chafe chain chair chalk champ chant chaos ' +
  'chard charm chart chase chasm cheap cheat check cheek cheer chess chest chick chief child chili ' +
  'chill chime china chirp choke chord chore chose chuck chunk churn cider cigar cinch circa civic ' +
  'civil clack claim clamp clang clank clash clasp class clean clear cleat cleft clerk click cliff ' +
  'climb cling clink cloak clock clone close cloth cloud clout clove clown clubs cluck clump clung ' +
  'coach coast cobra cocoa coded coilz colon color comet comic comma conch condo coral cords corny ' +
  'couch cough could count coupe court cover covet coyly crack craft cramp crane crank crash crate ' +
  'crave crawl craze crazy creak cream credo creek creep crest crick cried crier crime crisp croak ' +
  'crock crone crony crook crops cross croup crowd crown crude cruel crumb crush crust crypt cubic ' +
  'cumin curio curly curry curse curve curvy cycle cynical dacha daddy daily dairy daisy dance dandy ' +
  'dated datum daunt dealt death debit debut decal decay decor decoy decry defer deity delay delta ' +
  'delve demon demur denim dense depot depth derby deter detox deuce devil diary dicey digit dimple ' +
  'diner dingo diode dirge dirty disco ditch ditto ditty diver dizzy dodge dodgy dogma doing dolly ' +
  'donor donut dopey doubt dough dowdy dowel downer dozen draft drain drake drama drank drape drawl ' +
  'drawn dread dream dress dried drier drift drill drink drive droit droll drone drool droop dross ' +
  'drove drown druid drunk dryer dryly duchess ducky ducted dueling duffy duke dummy dumpy dunce ' +
  'dusky dusty dutch duvet dwarf dwell dwelt dying eager eagle early earth easel eaten eater ebony ' +
  'eclat edict edify eerie egret eight eject elate elbow elder elect elegy elfin elide elite elope ' +
  'elude email embed ember emcee empty enact endow enema enemy enjoy ennui ensue enter entry envoy ' +
  'epoch epoxy equal equip erase erect erode error erupt essay ester ether ethic ethos evade event ' +
  'every evict evoke exact exalt excel exert exile exist expel extol extra exult eying fable facet ' +
  'faint fairy faith false fancy fanny farce fatal fatty fault fauna favor feast fecal feign feint ' +
  'fella felon femme femur fence feral ferry fetal fetch fetid fetus fever fewer fiber fibre ficus ' +
  'field fiend fiery fifth fifty fight filer filet filly filmy filth final finch finer first fishy ' +
  'fixer fizzy fjord flack flail flair flake flaky flame flank flare flash flask fleck fleet flesh ' +
  'flick flier fling flint flirt float flock flood floor flora floss flour flout flown fluff fluid ' +
  'fluke flume flung flunk flush flute flyer foamy focal focus foggy foist folio folly foray force ' +
  'forge forgo forte forth forty forum fossil found foxed foyer frail frame frank fraud freak freed ' +
  'fresh friar fried frill frisk fritz frock frond front frost froth frown froze fruit fudge fugue ' +
  'fully fungi funky funny furor furry fussy fuzzy gaffe gaily gamer gamma gamut gassy gaudy gauge ' +
  'gaunt gauze gavel gawky gayer gayly gazer gecko geeky geese genie genre ghost ghoul giant giddy ' +
  'gipsy girly girth given giver glade gland glare glass glaze gleam glean glide glint gloat globe ' +
  'gloom glory gloss glove glyph gnash gnome godly going golem golly gonad goner goody gooey goofy ' +
  'goose gorge gouge gourd grace grade graft grail grain grand grant grape graph grasp grass grate ' +
  'grave gravy graze great greed green greet grief grill grime grimy grind gripe groan groin groom'
).split(/\s+/);

export type PassphraseCase = 'lower' | 'title' | 'upper';

export interface PassphraseOptions {
  wordCount?: number;
  count?: number;
  separator?: string;
  casing?: PassphraseCase;
  includeNumber?: boolean;
}

export function generatePassphrases(opts: PassphraseOptions = {}): {
  items: string[];
  wordlistSize: number;
  entropy: EntropyReport;
} {
  const wordCount = Math.max(3, Math.min(16, Math.floor(opts.wordCount ?? 5)));
  const count = Math.max(1, Math.min(50, Math.floor(opts.count ?? 4)));
  const separator = opts.separator ?? '-';
  const casing = opts.casing ?? 'lower';
  const includeNumber = opts.includeNumber ?? false;
  const listLen = PASSPHRASE_WORDS.length;

  const formatWord = (w: string) => {
    if (casing === 'upper') return w.toUpperCase();
    if (casing === 'title') return w.charAt(0).toUpperCase() + w.slice(1);
    return w;
  };

  const items: string[] = [];
  for (let i = 0; i < count; i++) {
    const words = Array.from({ length: wordCount }, () =>
      formatWord(PASSPHRASE_WORDS[randomIntBelow(listLen)])
    );
    if (includeNumber) {
      const idx = randomIntBelow(words.length);
      words[idx] = `${words[idx]}${randomIntBelow(100)}`;
    }
    items.push(words.join(separator));
  }

  const baseBits = Math.round((wordCount * Math.log2(listLen) + (includeNumber ? Math.log2(100) : 0)) * 10) / 10;
  const entropy = estimateEntropyBits(2, baseBits);
  return {
    items,
    wordlistSize: listLen,
    entropy: { ...entropy, bits: baseBits }
  };
}

export interface PinOptions {
  length?: number;
  count?: number;
  avoidRepeats?: boolean;
  avoidSequential?: boolean;
}

function isSequentialPin(pin: string): boolean {
  if (pin.length < 3) return false;
  let asc = true;
  let desc = true;
  for (let i = 1; i < pin.length; i++) {
    const prev = pin.charCodeAt(i - 1);
    const curr = pin.charCodeAt(i);
    if (curr !== prev + 1) asc = false;
    if (curr !== prev - 1) desc = false;
  }
  return asc || desc;
}

export function generatePins(opts: PinOptions = {}): {
  items: string[];
  entropy: EntropyReport;
} {
  const length = Math.max(4, Math.min(16, Math.floor(opts.length ?? 6)));
  const count = Math.max(1, Math.min(50, Math.floor(opts.count ?? 5)));
  const avoidRepeats = opts.avoidRepeats ?? true;
  const avoidSequential = opts.avoidSequential ?? true;

  const items: string[] = [];
  for (let i = 0; i < count; i++) {
    let candidate = '';
    for (let attempt = 0; attempt < 40; attempt++) {
      let digits = '';
      for (let d = 0; d < length; d++) {
        digits += String(randomIntBelow(10));
      }
      if (avoidRepeats && /^(\d)\1+$/.test(digits)) continue;
      if (avoidSequential && isSequentialPin(digits)) continue;
      candidate = digits;
      break;
    }
    if (!candidate) {
      candidate = Array.from({ length }, () => String(randomIntBelow(10))).join('');
    }
    items.push(candidate);
  }

  return {
    items,
    entropy: estimateEntropyBits(10, length)
  };
}

export function generateRandomBase64(opts: {
  byteLength?: number;
  count?: number;
  urlSafe?: boolean;
  noPadding?: boolean;
} = {}): { items: string[]; byteLength: number; entropy: EntropyReport } {
  const byteLength = Math.max(4, Math.min(512, Math.floor(opts.byteLength ?? 32)));
  const count = Math.max(1, Math.min(50, Math.floor(opts.count ?? 5)));
  const urlSafe = opts.urlSafe ?? false;
  const noPadding = opts.noPadding ?? false;

  const items: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = getRandomBytes(byteLength);
    let val = urlSafe ? bytesToBase64Url(raw) : bytesToBase64(raw);
    if (noPadding) val = val.replace(/=+$/g, '');
    items.push(val);
  }
  return {
    items,
    byteLength,
    entropy: estimateEntropyBits(256, byteLength)
  };
}

export type HexDelimiter = 'none' | 'colon' | 'space' | 'dash';

export function generateRandomHex(opts: {
  byteLength?: number;
  count?: number;
  uppercase?: boolean;
  delimiter?: HexDelimiter;
  prefix0x?: boolean;
} = {}): { items: string[]; byteLength: number; entropy: EntropyReport } {
  const byteLength = Math.max(2, Math.min(512, Math.floor(opts.byteLength ?? 32)));
  const count = Math.max(1, Math.min(50, Math.floor(opts.count ?? 5)));
  const uppercase = opts.uppercase ?? false;
  const delimiter = opts.delimiter ?? 'none';
  const prefix0x = opts.prefix0x ?? false;

  const sep =
    delimiter === 'colon' ? ':' : delimiter === 'space' ? ' ' : delimiter === 'dash' ? '-' : '';

  const items: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = getRandomBytes(byteLength);
    const pairs = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
    let joined = pairs.join(sep);
    if (uppercase) joined = joined.toUpperCase();
    if (prefix0x && delimiter === 'none') joined = `0x${joined}`;
    items.push(joined);
  }
  return {
    items,
    byteLength,
    entropy: estimateEntropyBits(256, byteLength)
  };
}

export const RANDOM_STRING_PRESETS = {
  alphanumeric: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  'no-ambiguous': 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789',
  'url-safe': 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_',
  base58: '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',
  base32: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',
  hex: '0123456789abcdef'
} as const;

export type RandomStringPreset = keyof typeof RANDOM_STRING_PRESETS | 'custom';

export function generateRandomStrings(opts: {
  length?: number;
  count?: number;
  preset?: RandomStringPreset;
  customCharset?: string;
} = {}): { items: string[]; charsetLength: number; entropy: EntropyReport } {
  const length = Math.max(1, Math.min(512, Math.floor(opts.length ?? 24)));
  const count = Math.max(1, Math.min(50, Math.floor(opts.count ?? 5)));
  const preset = opts.preset ?? 'alphanumeric';
  const rawCharset =
    preset === 'custom' ? (opts.customCharset ?? '') : RANDOM_STRING_PRESETS[preset];
  const uniqueCharset = Array.from(new Set(Array.from(rawCharset))).join('');
  if (uniqueCharset.length < 2) {
    throw new Error('Charset must contain at least 2 unique characters.');
  }

  const items: string[] = [];
  for (let i = 0; i < count; i++) {
    let str = '';
    for (let j = 0; j < length; j++) {
      str += pickRandomChar(uniqueCharset);
    }
    items.push(str);
  }

  return {
    items,
    charsetLength: uniqueCharset.length,
    entropy: estimateEntropyBits(uniqueCharset.length, length)
  };
}

export type SecretPreset =
  | 'api-key'
  | 'jwt-secret'
  | 'webhook-secret'
  | 'aes-256-key'
  | 'session-secret'
  | 'env-bundle';

export function generateSecrets(opts: {
  preset?: SecretPreset;
  byteLength?: number;
  count?: number;
  prefix?: string;
} = {}): { items: string[]; entropy: EntropyReport } {
  const preset = opts.preset ?? 'api-key';
  const byteLength = Math.max(16, Math.min(128, Math.floor(opts.byteLength ?? 32)));
  const count = Math.max(1, Math.min(20, Math.floor(opts.count ?? 3)));

  if (preset === 'env-bundle') {
    const bundle = [
      `JWT_SECRET="${bytesToBase64Url(getRandomBytes(32))}"`,
      `SESSION_SECRET="${bytesToHex(getRandomBytes(32))}"`,
      `ENCRYPTION_KEY="${bytesToBase64(getRandomBytes(32))}"`,
      `WEBHOOK_SECRET="whsec_${bytesToBase64Url(getRandomBytes(24))}"`,
      `API_TOKEN="jk_live_${generateRandomStrings({ length: 32, count: 1, preset: 'alphanumeric' }).items[0]}"`
    ].join('\n');
    return {
      items: [bundle],
      entropy: estimateEntropyBits(256, 32)
    };
  }

  const items: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = getRandomBytes(byteLength);
    if (preset === 'api-key') {
      const pfx = (opts.prefix ?? 'sk_live_').trim();
      const token = generateRandomStrings({ length: Math.max(24, byteLength), count: 1, preset: 'alphanumeric' }).items[0];
      items.push(`${pfx}${token}`);
    } else if (preset === 'webhook-secret') {
      items.push(`whsec_${bytesToBase64Url(raw)}`);
    } else if (preset === 'aes-256-key') {
      items.push(bytesToHex(getRandomBytes(32)));
    } else if (preset === 'session-secret') {
      items.push(bytesToHex(raw));
    } else {
      items.push(bytesToBase64Url(raw));
    }
  }

  const bits = preset === 'aes-256-key' ? 256 : byteLength * 8;
  return {
    items,
    entropy: { ...estimateEntropyBits(256, byteLength), bits }
  };
}
