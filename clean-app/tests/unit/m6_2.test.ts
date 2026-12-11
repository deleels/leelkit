import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import m62Tools from '../../src/tools/security/batch-m6-2';
import m62I18n from '../../src/i18n/tools/m6_2.json';

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));

import BatchM62Ui from '../../src/tools/security/batch-m6-2-ui';
import { ReDoSGuardError } from '../../src/engines/dev-utilities';
import { computeAllHashes } from '../../src/engines/encoding-crypto';
import {
  DEFAULT_PBKDF2_ITERATIONS,
  base32Decode,
  base32Encode,
  decryptFileBytes,
  decryptText,
  encryptFileBytes,
  encryptText,
  estimateEntropyBits,
  generateAsymmetricKeyPair,
  generatePassphrases,
  generatePasswords,
  generatePins,
  generateRandomBase64,
  generateRandomHex,
  generateRandomStrings,
  generateRsaKeyPair,
  generateSecrets,
  generateSshKeyPair,
  generateTotpCode,
  inspectImageMetadata,
  inspectJkencEnvelope,
  inspectJwtSecurity,
  redactText,
  renderTotpQrSvg,
  stripImageMetadata,
  verifyTotpCode
} from '../../src/engines/security-crypto';

const EXPECTED_SLUGS = [
  'decrypt-file',
  'decrypt-text',
  'encrypt-file',
  'encrypt-text',
  'exif-remover',
  'exif-viewer',
  'file-hash',
  'jwt-inspect',
  'key-pair-generator',
  'passphrase-generator',
  'password-generator',
  'pin-generator',
  'random-base64',
  'random-hex',
  'random-string',
  'rsa-key-generator',
  'secret-generator',
  'ssh-key-generator',
  'text-redactor',
  'totp-generator'
] as const;

/** Builds a minimal valid JPEG containing APP0, APP1 (EXIF Make='JellyCam'), APP13, COM, SOF0, SOS scan data, and EOI. */
function buildTestJpegWithExif(): {
  jpeg: Uint8Array;
  scanSegment: Uint8Array;
} {
  const app0 = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00
  ]);

  // Minimal TIFF (little-endian) inside APP1 EXIF: IFD0 with 1 entry: Tag 0x010F (Make) ASCII "JellyCam\0"
  const tiff = new Uint8Array([
    0x49, 0x49, 0x2a, 0x00, // "II" + 42
    0x08, 0x00, 0x00, 0x00, // IFD0 offset = 8
    0x01, 0x00,             // 1 directory entry
    0x0f, 0x01,             // Tag 0x010F (Make)
    0x02, 0x00,             // Type ASCII (2)
    0x09, 0x00, 0x00, 0x00, // Count = 9
    0x1a, 0x00, 0x00, 0x00, // Value offset = 26 (8 + 2 + 12 + 4)
    0x00, 0x00, 0x00, 0x00, // Next IFD = 0
    // "JellyCam\0"
    0x4a, 0x65, 0x6c, 0x6c, 0x79, 0x43, 0x61, 0x6d, 0x00
  ]);
  const exifHeader = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0x00, 0x00]); // "Exif\0\0"
  const app1Len = 2 + exifHeader.length + tiff.length;
  const app1 = new Uint8Array(2 + app1Len);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1[2] = (app1Len >> 8) & 0xff;
  app1[3] = app1Len & 0xff;
  app1.set(exifHeader, 4);
  app1.set(tiff, 4 + exifHeader.length);

  // APP13 dummy metadata
  const app13 = new Uint8Array([0xff, 0xed, 0x00, 0x06, 0x50, 0x53, 0x33, 0x00]);
  // COM segment: "private note"
  const comBytes = new TextEncoder().encode('private note');
  const comLen = 2 + comBytes.length;
  const com = new Uint8Array(2 + comLen);
  com[0] = 0xff;
  com[1] = 0xfe;
  com[2] = (comLen >> 8) & 0xff;
  com[3] = comLen & 0xff;
  com.set(comBytes, 4);

  // Minimal SOF0 (1x1 grayscale)
  const sof0 = new Uint8Array([
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00
  ]);
  // SOS + entropy bytes + EOI
  const scanSegment = new Uint8Array([
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
    0xaa, 0xbb, 0xcc, 0xdd,
    0xff, 0xd9
  ]);

  const parts = [new Uint8Array([0xff, 0xd8]), app0, app1, app13, com, sof0, scanSegment];
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const jpeg = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    jpeg.set(p, off);
    off += p.length;
  }
  return { jpeg, scanSegment };
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  // Deterministic dummy CRC for structural chunk-parser test
  view.setUint32(8 + data.length, 0x12345678, false);
  return chunk;
}

function buildTestPngWithMetadata(): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = makePngChunk('IHDR', new Uint8Array(13));
  const exif = makePngChunk('eXIf', new Uint8Array([0x49, 0x49, 0x2a, 0x00]));
  const text = makePngChunk('tEXt', new TextEncoder().encode('Author\0Vishal'));
  const ztxt = makePngChunk('zTXt', new Uint8Array([0x41, 0x00, 0x00, 0x78]));
  const itxt = makePngChunk('iTXt', new TextEncoder().encode('Comment\0\0\0\0hello'));
  const idat = makePngChunk('IDAT', new Uint8Array([0x08, 0xd7, 0x63, 0x00, 0x00]));
  const iend = makePngChunk('IEND', new Uint8Array(0));
  const parts = [sig, ihdr, exif, text, ztxt, itxt, idat, iend];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

describe('M6.2 Batch Manifest & i18n Coverage', () => {
  it('registers all 20 M6.2 security tools with valid i18n metadata and lazy UI loader', () => {
    expect(m62Tools).toHaveLength(20);
    const slugs = m62Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of m62Tools) {
      expect(tool.category).toBe('security');
      expect(tool.milestone).toBe('M6.2');
      expect(typeof tool.load).toBe('function');
      const meta = (m62I18n as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.length).toBeGreaterThan(2);
      expect(meta.shortDesc.length).toBeGreaterThan(15);
    }
  });
});

describe('M6.2 AES-256-GCM + PBKDF2-SHA256 Text & File Encryption', () => {
  it('encrypts and decrypts text with 250,000 PBKDF2 iterations, unique salt/IV, and armor support', async () => {
    const secretMsg = 'Top secret payload — こんにちは 🔐';
    const enc1 = await encryptText(secretMsg, 'hunter2-strong', { armor: false });
    const enc2 = await encryptText(secretMsg, 'hunter2-strong', { armor: true });

    expect(enc1.envelope.iterations).toBe(DEFAULT_PBKDF2_ITERATIONS);
    expect(enc1.envelope.saltHex).not.toBe(enc2.envelope.saltHex);
    expect(enc1.envelope.ivHex).not.toBe(enc2.envelope.ivHex);
    expect(enc2.ciphertext).toContain('-----BEGIN JELLYKIT ENCRYPTED MESSAGE-----');

    const dec1 = await decryptText(enc1.ciphertext, 'hunter2-strong');
    const dec2 = await decryptText(enc2.ciphertext, 'hunter2-strong');
    expect(dec1.plaintext).toBe(secretMsg);
    expect(dec2.plaintext).toBe(secretMsg);

    await expect(decryptText(enc1.ciphertext, 'wrong-password')).rejects.toThrow(/Decryption failed/);
  });

  it('encrypts and decrypts binary .jkenc files preserving magic header, filename, MIME, and exact bytes', async () => {
    const originalBytes = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 42, 99]);
    const enc = await encryptFileBytes(originalBytes, 'file-vault-pw', {
      fileName: 'backup.bin',
      mimeType: 'application/octet-stream'
    });
    expect(enc.suggestedName).toBe('backup.bin.jkenc');
    expect(new TextDecoder().decode(enc.encryptedBytes.subarray(0, 5))).toBe('JKENC');

    const info = inspectJkencEnvelope(enc.encryptedBytes);
    expect(info.kind).toBe('file');
    expect(info.iterations).toBe(250_000);

    const dec = await decryptFileBytes(enc.encryptedBytes, 'file-vault-pw');
    expect(dec.fileName).toBe('backup.bin');
    expect(dec.mimeType).toBe('application/octet-stream');
    expect(Array.from(dec.bytes)).toEqual(Array.from(originalBytes));

    await expect(decryptFileBytes(enc.encryptedBytes, 'bad-pw')).rejects.toThrow(/File decryption failed/);
  });
});

describe('M6.2 Asymmetric Key Pair, RSA, and SSH Generators', () => {
  it('generates RSA-2048 SPKI/PKCS8 PEM, JWK, ssh-rsa public key, and SHA256 fingerprint', async () => {
    const rsa = await generateRsaKeyPair({
      algorithm: 'RSA-PSS',
      modulusBits: 2048,
      hash: 'SHA-256',
      comment: 'ci@jellykit.local'
    });
    expect(rsa.supported).toBe(true);
    expect(rsa.publicKeyPem).toContain('-----BEGIN PUBLIC KEY-----');
    expect(rsa.privateKeyPem).toContain('-----BEGIN PRIVATE KEY-----');
    expect(rsa.sshPublicKey).toMatch(/^ssh-rsa AAAA.+ ci@jellykit\.local$/);
    expect(rsa.sshPrivateKey).toContain('-----BEGIN OPENSSH PRIVATE KEY-----');
    expect(rsa.fingerprintSha256).toMatch(/^SHA256:[A-Za-z0-9+/]+$/);
    expect(rsa.publicKeyJwk?.kty).toBe('RSA');
  });

  it('generates ECDSA P-256 & SSH Ed25519 keys and handles Ed25519 unavailability gracefully', async () => {
    const ec = await generateAsymmetricKeyPair({ algorithm: 'ECDSA-P256', comment: 'ec@test' });
    expect(ec.supported).toBe(true);
    expect(ec.sshPublicKey).toMatch(/^ecdsa-sha2-nistp256 AAAA.+ ec@test$/);

    const sshEd = await generateSshKeyPair({ keyType: 'ed25519', comment: 'ed@test' });
    if (sshEd.supported) {
      expect(sshEd.sshPublicKey).toMatch(/^ssh-ed25519 AAAA.+ ed@test$/);
      expect(sshEd.sshPrivateKey).toContain('-----BEGIN OPENSSH PRIVATE KEY-----');
    } else {
      expect(sshEd.fallbackNotice).toContain('not supported');
    }

    // Verify clean fallback notice when Ed25519 WebCrypto throws NotSupportedError
    const spy = vi.spyOn(globalThis.crypto.subtle, 'generateKey').mockRejectedValueOnce(
      new Error('Ed25519 unsupported')
    );
    const fallback = await generateAsymmetricKeyPair({ algorithm: 'Ed25519' });
    expect(fallback.supported).toBe(false);
    expect(fallback.fallbackNotice).toContain('not supported');
    spy.mockRestore();
  });
});

describe('M6.2 TOTP (RFC 6238) + QR Code', () => {
  it('matches RFC 6238 Appendix B test vectors and builds valid otpauth QR SVG', async () => {
    const sha1Secret = base32Encode(new TextEncoder().encode('12345678901234567890'));
    expect(new TextDecoder().decode(base32Decode(sha1Secret))).toBe('12345678901234567890');

    const v1 = await generateTotpCode({
      secret: sha1Secret,
      algorithm: 'SHA-1',
      digits: 8,
      period: 30,
      nowMs: 59 * 1000
    });
    expect(v1.code).toBe('94287082');

    const v2 = await generateTotpCode({
      secret: sha1Secret,
      algorithm: 'SHA-1',
      digits: 8,
      period: 30,
      nowMs: 1111111109 * 1000
    });
    expect(v2.code).toBe('07081804');

    const sha256Secret = base32Encode(
      new TextEncoder().encode('12345678901234567890123456789012')
    );
    const v3 = await generateTotpCode({
      secret: sha256Secret,
      algorithm: 'SHA-256',
      digits: 8,
      period: 30,
      nowMs: 59 * 1000
    });
    expect(v3.code).toBe('46119246');

    const check = await verifyTotpCode('94287082', {
      secret: sha1Secret,
      algorithm: 'SHA-1',
      digits: 8,
      period: 30,
      nowMs: 59 * 1000
    });
    expect(check).toEqual({ valid: true, delta: 0 });

    const svg = await renderTotpQrSvg(v1.otpauthUri, 180);
    expect(svg).toContain('<svg');
    expect(v1.otpauthUri).toContain('otpauth://totp/');
  });
});

describe('M6.2 EXIF Viewer & Lossless Binary EXIF Remover', () => {
  it('inspects EXIF metadata via exifr and strips JPEG APP1..APP15/COM segments losslessly', async () => {
    const { jpeg, scanSegment } = buildTestJpegWithExif();
    const before = await inspectImageMetadata(jpeg);
    expect(before.format).toBe('JPEG');
    expect(before.hasMetadata).toBe(true);
    expect(JSON.stringify(before.sections)).toContain('JellyCam');

    const stripped = stripImageMetadata(jpeg);
    expect(stripped.format).toBe('JPEG');
    expect(stripped.removedItems.some((i) => i.name.includes('APP1'))).toBe(true);
    expect(stripped.removedItems.some((i) => i.name.includes('APP13'))).toBe(true);
    expect(stripped.removedItems.some((i) => i.name.includes('COM'))).toBe(true);
    expect(stripped.bytesRemoved).toBeGreaterThan(20);

    // Entropy-coded scan stream + EOI preserved verbatim (zero re-compression)
    const tail = stripped.cleanedBytes.subarray(stripped.cleanedBytes.length - scanSegment.length);
    expect(Array.from(tail)).toEqual(Array.from(scanSegment));

    const after = await inspectImageMetadata(stripped.cleanedBytes);
    expect(after.sections.some((s) => JSON.stringify(s).includes('JellyCam'))).toBe(false);
  });

  it('strips PNG eXIf, tEXt, zTXt, and iTXt chunks while preserving IHDR, IDAT, and IEND verbatim', () => {
    const png = buildTestPngWithMetadata();
    const stripped = stripImageMetadata(png);
    expect(stripped.format).toBe('PNG');
    expect(stripped.removedItems.map((i) => i.name)).toEqual(['eXIf', 'tEXt', 'zTXt', 'iTXt']);

    const ascii = new TextDecoder('latin1').decode(stripped.cleanedBytes);
    expect(ascii).toContain('IHDR');
    expect(ascii).toContain('IDAT');
    expect(ascii).toContain('IEND');
    expect(ascii).not.toContain('eXIf');
    expect(ascii).not.toContain('tEXt');
    expect(ascii).not.toContain('zTXt');
    expect(ascii).not.toContain('iTXt');
  });
});

describe('M6.2 File Hash, JWT Security Inspector & ReDoS-Safe Text Redactor', () => {
  it('computes file digests and inspects/verifies asymmetric ES256 JWTs', async () => {
    const hashes = await computeAllHashes(new TextEncoder().encode('abc'));
    expect(hashes.find((h) => h.algorithm === 'SHA-256')?.hex).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );

    // Sign an ES256 JWT using SubtleCrypto and verify via inspectJwtSecurity
    const kp = (await globalThis.crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    )) as CryptoKeyPair;
    const spki = await globalThis.crypto.subtle.exportKey('spki', kp.publicKey);
    const pem = `-----BEGIN PUBLIC KEY-----\n${Buffer.from(spki).toString('base64')}\n-----END PUBLIC KEY-----`;
    const b64u = (obj: unknown) =>
      Buffer.from(JSON.stringify(obj)).toString('base64url');
    const signingInput = `${b64u({ alg: 'ES256', typ: 'JWT' })}.${b64u({ sub: '42', exp: 1999999999 })}`;
    const sigBuf = await globalThis.crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      kp.privateKey,
      new TextEncoder().encode(signingInput)
    );
    const jwt = `${signingInput}.${Buffer.from(sigBuf).toString('base64url')}`;

    const inspected = await inspectJwtSecurity(jwt, { keyOrSecret: pem, nowMs: 1_700_000_000_000 });
    expect(inspected.signatureVerified).toBe(true);
    expect(inspected.algorithm).toBe('ES256');
  });

  it('redacts PII & secrets and blocks ReDoS custom patterns', () => {
    const text =
      'Contact bob@acme.io, +1 415-555-0144, SSN 123-45-6789, IP 10.0.0.1, key sk-live-1234567890abcdef.';
    const res = redactText(text, { style: 'tag' });
    expect(res.redactedText).toContain('[REDACTED:EMAIL]');
    expect(res.redactedText).toContain('[REDACTED:PHONE]');
    expect(res.redactedText).toContain('[REDACTED:SSN]');
    expect(res.redactedText).toContain('[REDACTED:IPV4]');
    expect(res.redactedText).toContain('[REDACTED:SECRET]');

    expect(() => redactText('aaaaaaaaaaaa!', { customPattern: '(a+)+' })).toThrow(ReDoSGuardError);
  });
});

describe('M6.2 CSPRNG Generators & Entropy Estimator', () => {
  it('generates unbiased passwords, passphrases, PINs, Base64, hex, strings, and secrets', () => {
    const pw = generatePasswords({ length: 20, count: 3 });
    expect(pw.items).toHaveLength(3);
    expect(pw.items.every((p) => p.length === 20)).toBe(true);
    expect(pw.entropy.bits).toBeGreaterThan(100);

    const pp = generatePassphrases({ wordCount: 6, count: 2, separator: '.' });
    expect(pp.items[0].split('.')).toHaveLength(6);

    const pins = generatePins({ length: 6, count: 4 });
    expect(pins.items.every((p) => /^\d{6}$/.test(p))).toBe(true);

    const b64 = generateRandomBase64({ byteLength: 32, urlSafe: true, noPadding: true });
    expect(b64.items[0]).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const hex = generateRandomHex({ byteLength: 16, uppercase: true, prefix0x: true });
    expect(hex.items[0]).toMatch(/^0x[0-9A-F]{32}$/);

    const strs = generateRandomStrings({ length: 16, preset: 'base58' });
    expect(strs.items[0]).toHaveLength(16);

    const secrets = generateSecrets({ preset: 'env-bundle' });
    expect(secrets.items[0]).toContain('JWT_SECRET=');
    expect(estimateEntropyBits(256, 16).bits).toBe(128);
  });
});

describe('M6.2 UI Component Integration', () => {
  it('mounts BatchM62Ui across security tool views cleanly', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    for (const slug of ['password-generator', 'totp-generator', 'text-redactor', 'jwt-inspect']) {
      const tool = m62Tools.find((t) => t.slug === slug)!;
      await act(async () => {
        root.render(createElement(BatchM62Ui, { tool }));
      });
      expect(container.textContent?.length).toBeGreaterThan(20);
    }

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
