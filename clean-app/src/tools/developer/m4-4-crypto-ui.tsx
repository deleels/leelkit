import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileUp, KeyRound, Play, RotateCcw, ShieldCheck, ShieldX } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  computeAllHashes,
  decodeJwt,
  hmacText,
  signJwt,
  type HashDigestResult,
  type HmacHashAlgorithm,
  type JwtDecodeResult,
  type JwtGenerateResult,
  type JwtHmacAlgorithm
} from '../../engines/encoding-crypto';
import { ActionBtn, CopyButton, DownloadButton, ErrorBanner, readFileBytes } from './m4-4-shared';

const SAMPLE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfNDIiLCJuYW1lIjoiQWRhIExvdmVsYWNlIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE5MDAwMDAwMDB9.N0j7iH4Y6y-1a3g8W9H2E2mT1yF3H4sW8K2sQ4M1q5c';

export function HashGeneratorView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [textInput, setTextInput] = useState('hello world');
  const [fileBytes, setFileBytes] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [uppercase, setUppercase] = useState(false);
  const [hmacEnabled, setHmacEnabled] = useState(false);
  const [hmacSecret, setHmacSecret] = useState('my-secret-key');
  const [hmacAlg, setHmacAlg] = useState<HmacHashAlgorithm>('SHA-256');
  const [hashes, setHashes] = useState<HashDigestResult[]>([]);
  const [hmacResult, setHmacResult] = useState<{ hex: string; hexUpper: string; base64: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileBytes(initialFile).then((bytes) => {
      if (!active) return;
      setFileBytes({ name: initialFile.name, bytes });
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  useEffect(() => {
    let active = true;
    setError(null);
    const source = fileBytes ? fileBytes.bytes : textInput;
    void computeAllHashes(source)
      .then((res) => {
        if (!active) return;
        setHashes(res);
        setStatusText(
          fileBytes
            ? `Computed 5 digests for ${fileBytes.name} (${fileBytes.bytes.length} bytes)`
            : `Computed 5 digests for ${textInput.length} chars`
        );
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Hashing failed.');
      });
    return () => {
      active = false;
    };
  }, [textInput, fileBytes, setStatusText]);

  useEffect(() => {
    if (!hmacEnabled || fileBytes) {
      setHmacResult(null);
      return;
    }
    let active = true;
    void hmacText(hmacAlg, hmacSecret, textInput)
      .then((res) => {
        if (active) setHmacResult(res);
      })
      .catch(() => {
        if (active) setHmacResult(null);
      });
    return () => {
      active = false;
    };
  }, [hmacEnabled, hmacAlg, hmacSecret, textInput, fileBytes]);

  const exportText = useMemo(
    () => hashes.map((h) => `${h.algorithm}: ${uppercase ? h.hexUpper : h.hex}`).join('\n'),
    [hashes, uppercase]
  );

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        aria-label="Hash local file"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void readFileBytes(f).then((bytes) => setFileBytes({ name: f.name, bytes }));
          e.target.value = '';
        }}
      />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <ActionBtn onClick={() => fileRef.current?.click()} bg="bg-[var(--accent-lavender)]">
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Hash File</span>
        </ActionBtn>
        {fileBytes && (
          <ActionBtn onClick={() => setFileBytes(null)}>
            <span>Switch back to Text ({fileBytes.name})</span>
          </ActionBtn>
        )}
        <ActionBtn
          onClick={() => {
            setFileBytes(null);
            setTextInput('');
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </ActionBtn>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer ms-1">
          <input type="checkbox" checked={uppercase} onChange={(e) => setUppercase(e.target.checked)} />
          <span>UPPERCASE HEX</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer ms-1">
          <input type="checkbox" checked={hmacEnabled} onChange={(e) => setHmacEnabled(e.target.checked)} disabled={Boolean(fileBytes)} />
          <span>HMAC Mode</span>
        </label>
        <div className="ms-auto flex items-center gap-1.5">
          <CopyButton text={exportText} label="Copy All" />
          <DownloadButton filename="hashes.txt" content={exportText} />
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {!fileBytes && (
        <div className="jk-surface overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            Input Text
          </div>
          <textarea
            aria-label="Text to hash"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            rows={4}
            placeholder="Type or paste text to hash locally..."
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>
      )}

      {hmacEnabled && !fileBytes && (
        <div className="p-4 jk-surface space-y-3 bg-[var(--surface-raised)]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>HMAC Hash:</span>
              <select aria-label="HMAC algorithm" value={hmacAlg} onChange={(e) => setHmacAlg(e.target.value as HmacHashAlgorithm)} className="jk-select py-1 text-xs">
                <option value="SHA-256">HMAC-SHA256</option>
                <option value="SHA-384">HMAC-SHA384</option>
                <option value="SHA-512">HMAC-SHA512</option>
                <option value="SHA-1">HMAC-SHA1</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold flex-1 min-w-[220px]">
              <span>Secret Key:</span>
              <input
                type="text"
                aria-label="HMAC secret key"
                value={hmacSecret}
                onChange={(e) => setHmacSecret(e.target.value)}
                className="jk-input py-1 font-mono-jk text-xs"
              />
            </label>
          </div>
          {hmacResult && (
            <div className="p-2.5 bg-[var(--bg-subtle)] flex items-center justify-between gap-2 font-mono-jk text-xs break-all" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <span data-testid="hmac-output">{uppercase ? hmacResult.hexUpper : hmacResult.hex}</span>
              <CopyButton text={uppercase ? hmacResult.hexUpper : hmacResult.hex} />
            </div>
          )}
        </div>
      )}

      <div className="space-y-2.5" data-testid="hash-results">
        {hashes.map((h) => {
          const val = uppercase ? h.hexUpper : h.hex;
          return (
            <div key={h.algorithm} className="p-3 jk-surface flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="jk-pill jk-pill-yellow">{h.algorithm}</span>
                  <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{h.bits}-bit</span>
                </div>
                <div data-testid={`hash-${h.algorithm.toLowerCase()}`} className="font-mono-jk text-xs break-all select-all">
                  {val}
                </div>
                <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] break-all">
                  Base64: {h.base64}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <CopyButton text={val} label="Copy Hex" />
                <CopyButton text={h.base64} label="B64" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function JwtDecoderView() {
  const { setStatusText } = useToolShell();
  const [token, setToken] = useState(SAMPLE_JWT);
  const [secret, setSecret] = useState('');
  const [secretIsBase64, setSecretIsBase64] = useState(false);
  const [decoded, setDecoded] = useState<JwtDecodeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!token.trim()) {
      setDecoded(null);
      setError(null);
      setStatusText('Paste a JWT token to inspect');
      return;
    }
    void decodeJwt(token, { secret, secretIsBase64 })
      .then((res) => {
        if (!active) return;
        setDecoded(res);
        setError(null);
        setStatusText(`JWT decoded (${res.algorithm}) · ${res.claims.length} claims`);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setDecoded(null);
        setError(err instanceof Error ? err.message : 'Invalid JWT token');
        setStatusText('Invalid JWT token');
      });
    return () => {
      active = false;
    };
  }, [token, secret, secretIsBase64, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <ActionBtn bg="bg-[var(--accent-lavender)]" onClick={() => setToken(SAMPLE_JWT)}>
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample JWT</span>
        </ActionBtn>
        <ActionBtn
          onClick={() => {
            setToken('');
            setSecret('');
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </ActionBtn>
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <KeyRound className="w-4 h-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
          <input
            type="text"
            aria-label="Verification secret"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="Optional HMAC secret (HS256/384/512) to verify signature..."
            className="jk-input py-1 font-mono-jk text-xs"
          />
          <label className="inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap cursor-pointer">
            <input type="checkbox" checked={secretIsBase64} onChange={(e) => setSecretIsBase64(e.target.checked)} />
            <span>Base64</span>
          </label>
        </div>
      </div>

      <div className="jk-surface overflow-hidden">
        <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
          <label htmlFor="jwt-decoder-input" className="font-mono-jk text-xs font-extrabold uppercase">Encoded JWT (Header.Payload.Signature)</label>
          <CopyButton text={token} />
        </div>
        <textarea
          id="jwt-decoder-input"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          rows={4}
          spellCheck={false}
          placeholder="eyJhbGciOi..."
          className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] break-all resize-y focus:outline-none"
        />
      </div>

      {error && <ErrorBanner title="Invalid JWT" message={error} />}

      {decoded && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="jk-pill jk-pill-yellow">alg: {decoded.algorithm}</span>
            {decoded.signatureVerified === true && (
              <span data-testid="jwt-sig-status" className="jk-pill jk-pill-mint">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{decoded.verificationMessage}</span>
              </span>
            )}
            {decoded.signatureVerified === false && (
              <span data-testid="jwt-sig-status" className="jk-pill bg-[var(--accent-danger)] text-[#111111]">
                <ShieldX className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{decoded.verificationMessage}</span>
              </span>
            )}
            {decoded.signatureVerified === null && (
              <span data-testid="jwt-sig-status" className="jk-pill bg-[var(--bg-subtle)]">
                <span>{decoded.verificationMessage}</span>
              </span>
            )}
          </div>

          {decoded.warnings.length > 0 && (
            <div className="p-3 bg-[var(--accent-orange)] text-[#111111] jk-surface text-xs font-bold space-y-1">
              {decoded.warnings.map((w) => (
                <div key={w}>Warning: {w}</div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="jk-surface overflow-hidden">
              <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
                <span className="font-mono-jk text-xs font-extrabold uppercase">Header</span>
                <CopyButton text={decoded.headerJson} />
              </div>
              <pre data-testid="jwt-header-output" className="p-3 font-mono-jk text-xs overflow-auto">{decoded.headerJson}</pre>
            </div>

            <div className="jk-surface overflow-hidden">
              <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
                <span className="font-mono-jk text-xs font-extrabold uppercase">Payload</span>
                <CopyButton text={decoded.payloadJson} />
              </div>
              <pre data-testid="jwt-payload-output" className="p-3 font-mono-jk text-xs overflow-auto">{decoded.payloadJson}</pre>
            </div>
          </div>

          <div className="jk-surface overflow-x-auto">
            <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
              Decoded Claims
            </div>
            <table className="w-full text-start border-collapse font-mono-jk text-xs">
              <tbody>
                {decoded.claims.map((c) => (
                  <tr key={c.key} style={{ borderBlockStart: '1px solid var(--bg-subtle)' }}>
                    <td className="p-2.5 font-extrabold w-28">{c.key}</td>
                    <td className="p-2.5 text-[var(--ink-muted)] w-44">{c.label}</td>
                    <td className="p-2.5 break-all">
                      {c.formatted ?? (typeof c.value === 'string' ? c.value : JSON.stringify(c.value))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export function JwtGeneratorView() {
  const { setStatusText } = useToolShell();
  const [algorithm, setAlgorithm] = useState<JwtHmacAlgorithm>('HS256');
  const [secret, setSecret] = useState('super-secret-signing-key');
  const [secretIsBase64, setSecretIsBase64] = useState(false);
  const [payloadText, setPayloadText] = useState('{\n  "sub": "usr_101",\n  "name": "Ada Lovelace",\n  "role": "developer"\n}');
  const [autoIat, setAutoIat] = useState(true);
  const [expiresInSec, setExpiresInSec] = useState('3600');
  const [result, setResult] = useState<JwtGenerateResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let parsedPayload: Record<string, unknown>;
    try {
      const p = JSON.parse(payloadText);
      if (!p || typeof p !== 'object' || Array.isArray(p)) {
        throw new Error('Payload must be a JSON object.');
      }
      parsedPayload = p as Record<string, unknown>;
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Invalid payload JSON.');
      setStatusText('Invalid JWT payload JSON');
      return;
    }

    const expNum = expiresInSec.trim() ? Number(expiresInSec) : null;
    void signJwt(parsedPayload, secret, {
      algorithm,
      autoIat,
      expiresInSeconds: expNum && expNum > 0 ? expNum : null,
      secretIsBase64
    })
      .then((res) => {
        if (!active) return;
        setResult(res);
        setError(null);
        setStatusText(`Signed ${res.algorithm} JWT (${res.token.length} chars)`);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setResult(null);
        setError(err instanceof Error ? err.message : 'Failed to sign JWT');
      });

    return () => {
      active = false;
    };
  }, [algorithm, secret, secretIsBase64, payloadText, autoIat, expiresInSec, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Algorithm:</span>
          <select aria-label="JWT signing algorithm" value={algorithm} onChange={(e) => setAlgorithm(e.target.value as JwtHmacAlgorithm)} className="jk-select py-1 text-xs">
            <option value="HS256">HS256 (HMAC SHA-256)</option>
            <option value="HS384">HS384 (HMAC SHA-384)</option>
            <option value="HS512">HS512 (HMAC SHA-512)</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold flex-1 min-w-[220px]">
          <span>Secret:</span>
          <input
            type="text"
            aria-label="JWT signing secret"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            className="jk-input py-1 font-mono-jk text-xs"
          />
        </label>
        <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={secretIsBase64} onChange={(e) => setSecretIsBase64(e.target.checked)} />
          <span>Base64 secret</span>
        </label>
        <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={autoIat} onChange={(e) => setAutoIat(e.target.checked)} />
          <span>Auto iat</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>TTL (s):</span>
          <input
            type="number"
            min={0}
            aria-label="Expiration seconds"
            value={expiresInSec}
            onChange={(e) => setExpiresInSec(e.target.value)}
            className="jk-input py-1 px-2 text-xs w-24 font-mono-jk"
          />
        </label>
      </div>

      {error && <ErrorBanner title="JWT Signing Error" message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            Claims Payload (JSON)
          </div>
          <textarea
            aria-label="JWT payload JSON"
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            rows={10}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>

        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#047857]" aria-hidden="true" />
              <span>Signed Token</span>
            </span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={result?.token ?? ''} label="Copy JWT" />
              <DownloadButton filename="token.jwt" content={result?.token ?? ''} />
            </div>
          </div>
          <textarea
            aria-label="Generated JWT token"
            data-testid="jwt-generated-output"
            readOnly
            value={result?.token ?? ''}
            rows={10}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] break-all resize-y focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
