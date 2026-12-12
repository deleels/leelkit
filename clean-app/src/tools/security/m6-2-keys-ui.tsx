import { useState } from 'react';
import { KeyRound, RefreshCw, ShieldAlert } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  generateAsymmetricKeyPair,
  generateRsaKeyPair,
  generateSshKeyPair,
  type AsymmetricAlgorithmChoice,
  type GeneratedKeyPairResult,
  type RsaHashAlg,
  type RsaKeyAlgorithm,
  type RsaModulusBits,
  type SshKeyTypeChoice
} from '../../engines/security-crypto';
import { ActionBtn, CopyButton, DownloadTextBtn, ErrorBanner, NoticeBanner } from './m6-2-shared';

function KeyPairOutputGrid({
  result,
  showSsh = false,
  filePrefix = 'keypair'
}: {
  result: GeneratedKeyPairResult;
  showSsh?: boolean;
  filePrefix?: string;
}) {
  const [showJwk, setShowJwk] = useState(false);

  if (!result.supported) {
    return (
      <NoticeBanner
        title={result.algorithmLabel}
        message={result.fallbackNotice ?? 'This algorithm is unavailable in the current browser runtime.'}
        bg="bg-[var(--accent-orange)]"
      />
    );
  }

  const pubJwkJson = result.publicKeyJwk ? JSON.stringify(result.publicKeyJwk, null, 2) : '';
  const privJwkJson = result.privateKeyJwk ? JSON.stringify(result.privateKeyJwk, null, 2) : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="jk-pill jk-pill-mint">{result.algorithmLabel}</span>
        {result.fingerprintSha256 && (
          <span data-testid="ssh-fingerprint" className="jk-pill bg-[var(--bg-subtle)]">
            {result.fingerprintSha256}
          </span>
        )}
        {result.fingerprintMd5 && (
          <span className="jk-pill bg-[var(--bg-subtle)]">MD5: {result.fingerprintMd5}</span>
        )}
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer ms-auto">
          <input
            type="checkbox"
            checked={showJwk}
            onChange={(e) => setShowJwk(e.target.checked)}
          />
          <span>Show JWK JSON</span>
        </label>
      </div>

      {showSsh && result.sshPublicKey && (
        <div className="jk-surface overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <span className="font-mono-jk text-xs font-extrabold uppercase">
              OpenSSH Public Key (.pub / authorized_keys)
            </span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={result.sshPublicKey} label="Copy" />
              <DownloadTextBtn
                filename={`${filePrefix}.pub`}
                content={`${result.sshPublicKey}\n`}
                label=".pub"
              />
            </div>
          </div>
          <textarea
            aria-label="OpenSSH public key"
            data-testid="ssh-public-output"
            readOnly
            rows={3}
            value={result.sshPublicKey}
            className="w-full p-3 font-mono-jk text-xs leading-5 bg-[var(--surface)] break-all focus:outline-none"
          />
        </div>
      )}

      {showSsh && result.sshPrivateKey && (
        <div className="jk-surface overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <span className="font-mono-jk text-xs font-extrabold uppercase">
              OpenSSH Private Key (openssh-key-v1)
            </span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={result.sshPrivateKey} label="Copy" />
              <DownloadTextBtn
                filename={filePrefix}
                content={`${result.sshPrivateKey}\n`}
                label="Download"
              />
            </div>
          </div>
          <textarea
            aria-label="OpenSSH private key"
            data-testid="ssh-private-output"
            readOnly
            rows={8}
            value={result.sshPrivateKey}
            className="w-full p-3 font-mono-jk text-xs leading-5 bg-[var(--surface)] focus:outline-none"
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <span className="font-mono-jk text-xs font-extrabold uppercase">
              Public Key (SPKI PEM)
            </span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={result.publicKeyPem} label="Copy" />
              <DownloadTextBtn
                filename={`${filePrefix}-public.pem`}
                content={`${result.publicKeyPem}\n`}
                label=".pem"
              />
            </div>
          </div>
          <textarea
            aria-label="Public key PEM"
            data-testid="public-pem-output"
            readOnly
            rows={9}
            value={result.publicKeyPem}
            className="w-full p-3 font-mono-jk text-xs leading-5 bg-[var(--surface)] focus:outline-none"
          />
        </div>

        <div className="jk-surface overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <span className="font-mono-jk text-xs font-extrabold uppercase">
              Private Key (PKCS#8 PEM)
            </span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={result.privateKeyPem} label="Copy" />
              <DownloadTextBtn
                filename={`${filePrefix}-private.pem`}
                content={`${result.privateKeyPem}\n`}
                label=".pem"
              />
            </div>
          </div>
          <textarea
            aria-label="Private key PEM"
            data-testid="private-pem-output"
            readOnly
            rows={9}
            value={result.privateKeyPem}
            className="w-full p-3 font-mono-jk text-xs leading-5 bg-[var(--surface)] focus:outline-none"
          />
        </div>
      </div>

      {showJwk && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="jk-surface overflow-hidden">
            <div
              className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between"
              style={{ borderBlockEnd: 'var(--border)' }}
            >
              <span className="font-mono-jk text-xs font-extrabold uppercase">Public JWK</span>
              <CopyButton text={pubJwkJson} label="Copy" />
            </div>
            <pre className="p-3 font-mono-jk text-xs overflow-auto max-h-64">{pubJwkJson}</pre>
          </div>
          <div className="jk-surface overflow-hidden">
            <div
              className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between"
              style={{ borderBlockEnd: 'var(--border)' }}
            >
              <span className="font-mono-jk text-xs font-extrabold uppercase">Private JWK</span>
              <CopyButton text={privJwkJson} label="Copy" />
            </div>
            <pre className="p-3 font-mono-jk text-xs overflow-auto max-h-64">{privJwkJson}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

export function KeyPairGeneratorView() {
  const { setStatusText } = useToolShell();
  const [algorithm, setAlgorithm] = useState<AsymmetricAlgorithmChoice>('ECDSA-P256');
  const [modulusBits, setModulusBits] = useState<RsaModulusBits>(2048);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GeneratedKeyPairResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await generateAsymmetricKeyPair({ algorithm, modulusBits });
      setResult(res);
      setStatusText(
        res.supported
          ? `Generated ${res.algorithmLabel} key pair locally`
          : `${algorithm} unavailable in this runtime`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Key generation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Algorithm:</span>
          <select
            aria-label="Key pair algorithm"
            value={algorithm}
            onChange={(e) => setAlgorithm(e.target.value as AsymmetricAlgorithmChoice)}
            className="jk-select py-1 text-xs"
          >
            <option value="ECDSA-P256">ECDSA (P-256)</option>
            <option value="ECDSA-P384">ECDSA (P-384)</option>
            <option value="Ed25519">Ed25519</option>
            <option value="RSA-OAEP">RSA-OAEP (Encryption)</option>
            <option value="RSA-PSS">RSA-PSS (Signing)</option>
          </select>
        </label>

        {(algorithm === 'RSA-OAEP' || algorithm === 'RSA-PSS') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Modulus:</span>
            <select
              aria-label="RSA modulus size"
              value={modulusBits}
              onChange={(e) => setModulusBits(Number(e.target.value) as RsaModulusBits)}
              className="jk-select py-1 text-xs"
            >
              <option value={2048}>2048-bit</option>
              <option value={4096}>4096-bit</option>
            </select>
          </label>
        )}

        <ActionBtn
          onClick={() => void handleGenerate()}
          disabled={busy}
          bg="bg-[var(--accent-success)]"
        >
          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Generating…' : 'Generate Key Pair'}</span>
        </ActionBtn>
      </div>

      {error && <ErrorBanner title="Key Generation Error" message={error} />}
      {result && <KeyPairOutputGrid result={result} showSsh filePrefix={algorithm.toLowerCase()} />}
    </div>
  );
}

export function RsaKeyGeneratorView() {
  const { setStatusText } = useToolShell();
  const [algorithm, setAlgorithm] = useState<RsaKeyAlgorithm>('RSA-OAEP');
  const [modulusBits, setModulusBits] = useState<RsaModulusBits>(2048);
  const [hash, setHash] = useState<RsaHashAlg>('SHA-256');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GeneratedKeyPairResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await generateRsaKeyPair({ algorithm, modulusBits, hash });
      setResult(res);
      setStatusText(`Generated ${res.algorithmLabel} key pair`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'RSA key generation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Scheme:</span>
          <select
            aria-label="RSA scheme"
            value={algorithm}
            onChange={(e) => setAlgorithm(e.target.value as RsaKeyAlgorithm)}
            className="jk-select py-1 text-xs"
          >
            <option value="RSA-OAEP">RSA-OAEP (Encrypt/Decrypt)</option>
            <option value="RSA-PSS">RSA-PSS (Sign/Verify)</option>
            <option value="RSASSA-PKCS1-v1_5">RSASSA-PKCS1-v1_5 (RS256/384/512)</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Key Size:</span>
          <select
            aria-label="RSA key size"
            value={modulusBits}
            onChange={(e) => setModulusBits(Number(e.target.value) as RsaModulusBits)}
            className="jk-select py-1 text-xs"
          >
            <option value={2048}>2048-bit (Fast)</option>
            <option value={4096}>4096-bit (High Security)</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Hash:</span>
          <select
            aria-label="RSA hash algorithm"
            value={hash}
            onChange={(e) => setHash(e.target.value as RsaHashAlg)}
            className="jk-select py-1 text-xs"
          >
            <option value="SHA-256">SHA-256</option>
            <option value="SHA-384">SHA-384</option>
            <option value="SHA-512">SHA-512</option>
          </select>
        </label>
        <ActionBtn
          onClick={() => void handleGenerate()}
          disabled={busy}
          bg="bg-[var(--accent-success)]"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Generating…' : 'Generate RSA Keys'}</span>
        </ActionBtn>
      </div>

      {error && <ErrorBanner title="RSA Error" message={error} />}
      {result && <KeyPairOutputGrid result={result} showSsh filePrefix={`rsa-${modulusBits}`} />}
    </div>
  );
}

export function SshKeyGeneratorView() {
  const { setStatusText } = useToolShell();
  const [keyType, setKeyType] = useState<SshKeyTypeChoice>('ed25519');
  const [comment, setComment] = useState('user@leelkit.local');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GeneratedKeyPairResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await generateSshKeyPair({ keyType, comment });
      setResult(res);
      setStatusText(
        res.supported
          ? `Generated SSH key (${res.fingerprintSha256 ?? res.algorithmLabel})`
          : 'Ed25519 unavailable in this browser runtime'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SSH key generation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>SSH Key Type:</span>
          <select
            aria-label="SSH key type"
            value={keyType}
            onChange={(e) => setKeyType(e.target.value as SshKeyTypeChoice)}
            className="jk-select py-1 text-xs"
          >
            <option value="ed25519">ssh-ed25519 (Recommended)</option>
            <option value="rsa-2048">ssh-rsa (2048-bit)</option>
            <option value="rsa-4096">ssh-rsa (4096-bit)</option>
            <option value="ecdsa-p256">ecdsa-sha2-nistp256</option>
            <option value="ecdsa-p384">ecdsa-sha2-nistp384</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold flex-1 min-w-[200px]">
          <span>Comment:</span>
          <input
            type="text"
            aria-label="SSH key comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="user@host"
            className="jk-input py-1 font-mono-jk text-xs"
          />
        </label>
        <ActionBtn
          onClick={() => void handleGenerate()}
          disabled={busy}
          bg="bg-[var(--accent-success)]"
        >
          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Generating…' : 'Generate SSH Key'}</span>
        </ActionBtn>
      </div>

      <div className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs flex items-center gap-2" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
        <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          Keys are generated in-browser with Web Crypto API and never leave this tab. Save your private key securely (`chmod 600`).
        </span>
      </div>

      {error && <ErrorBanner title="SSH Key Error" message={error} />}
      {result && <KeyPairOutputGrid result={result} showSsh filePrefix={`id_${keyType.replace('-', '_')}`} />}
    </div>
  );
}
