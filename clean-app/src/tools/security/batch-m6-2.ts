import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m6-2-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'decrypt-file',
    category: 'security',
    milestone: 'M6.2',
    accepts: { extensions: ['.jkenc', '.enc', '.bin'], kinds: ['binary'] },
    keywords: ['decrypt', 'file', 'aes', 'aes-256-gcm', 'pbkdf2', 'jkenc', 'unlock'],
    load: loadUi
  },
  {
    slug: 'decrypt-text',
    category: 'security',
    milestone: 'M6.2',
    accepts: { extensions: ['.txt', '.enc'], kinds: ['text'] },
    keywords: ['decrypt', 'text', 'aes', 'aes-256-gcm', 'pbkdf2', 'message', 'base64'],
    load: loadUi
  },
  {
    slug: 'encrypt-file',
    category: 'security',
    milestone: 'M6.2',
    accepts: {
      extensions: ['.txt', '.pdf', '.png', '.jpg', '.json', '.csv', '.zip', '.bin'],
      kinds: ['binary', 'text', 'pdf', 'png', 'jpeg', 'json', 'csv', 'zip']
    },
    keywords: ['encrypt', 'file', 'aes', 'aes-256-gcm', 'pbkdf2', 'jkenc', 'vault'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'encrypt-text',
    category: 'security',
    milestone: 'M6.2',
    accepts: { extensions: ['.txt', '.json', '.md'], kinds: ['text', 'json', 'markdown'] },
    keywords: ['encrypt', 'text', 'aes', 'aes-256-gcm', 'pbkdf2', 'message', 'password'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'exif-remover',
    category: 'security',
    milestone: 'M6.2',
    secondaryCategories: ['images'],
    accepts: {
      mimes: ['image/jpeg', 'image/png'],
      extensions: ['.jpg', '.jpeg', '.png'],
      kinds: ['jpeg', 'png']
    },
    keywords: ['exif', 'remove', 'strip', 'metadata', 'gps', 'privacy', 'jpeg', 'png', 'lossless'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'exif-viewer',
    category: 'security',
    milestone: 'M6.2',
    secondaryCategories: ['images'],
    accepts: {
      mimes: ['image/jpeg', 'image/png', 'image/webp', 'image/tiff'],
      extensions: ['.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff'],
      kinds: ['jpeg', 'png', 'webp']
    },
    keywords: ['exif', 'iptc', 'xmp', 'metadata', 'gps', 'camera', 'photo', 'inspector'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'file-hash',
    category: 'security',
    milestone: 'M6.2',
    secondaryCategories: ['files'],
    accepts: { extensions: ['.bin', '.zip', '.pdf', '.png', '.txt'], kinds: ['binary', 'zip', 'pdf', 'png', 'text'] },
    keywords: ['file', 'hash', 'checksum', 'md5', 'sha1', 'sha256', 'sha384', 'sha512', 'verify'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'jwt-inspect',
    category: 'security',
    milestone: 'M6.2',
    secondaryCategories: ['developer'],
    keywords: ['jwt', 'inspect', 'token', 'claims', 'rs256', 'es256', 'hs256', 'signature', 'audit'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'key-pair-generator',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['keypair', 'rsa', 'ecdsa', 'ed25519', 'pem', 'jwk', 'spki', 'pkcs8', 'crypto'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'passphrase-generator',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['passphrase', 'diceware', 'words', 'password', 'entropy', 'memorable'],
    load: loadUi
  },
  {
    slug: 'password-generator',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['password', 'generator', 'random', 'entropy', 'strong', 'csprng'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pin-generator',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['pin', 'numeric', 'passcode', '4-digit', '6-digit', 'random'],
    load: loadUi
  },
  {
    slug: 'random-base64',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['random', 'base64', 'base64url', 'token', 'bytes', 'csprng'],
    load: loadUi
  },
  {
    slug: 'random-hex',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['random', 'hex', 'hexadecimal', 'bytes', 'key', 'salt'],
    load: loadUi
  },
  {
    slug: 'random-string',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['random', 'string', 'charset', 'alphanumeric', 'base58', 'token'],
    load: loadUi
  },
  {
    slug: 'rsa-key-generator',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['rsa', '2048', '4096', 'rsa-oaep', 'rsa-pss', 'pem', 'jwk', 'public key'],
    load: loadUi
  },
  {
    slug: 'secret-generator',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['secret', 'api key', 'jwt secret', 'webhook', 'env', 'aes key'],
    load: loadUi
  },
  {
    slug: 'ssh-key-generator',
    category: 'security',
    milestone: 'M6.2',
    secondaryCategories: ['developer'],
    keywords: ['ssh', 'ssh-ed25519', 'ssh-rsa', 'fingerprint', 'openssh', 'authorized_keys'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'text-redactor',
    category: 'security',
    milestone: 'M6.2',
    secondaryCategories: ['text'],
    accepts: { extensions: ['.txt', '.log', '.csv', '.json'], kinds: ['text', 'csv', 'json'] },
    keywords: ['redact', 'pii', 'sanitize', 'email', 'ssn', 'credit card', 'api key', 'privacy'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'totp-generator',
    category: 'security',
    milestone: 'M6.2',
    keywords: ['totp', '2fa', 'otp', 'otpauth', 'qr', 'authenticator', 'rfc 6238', 'base32'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
