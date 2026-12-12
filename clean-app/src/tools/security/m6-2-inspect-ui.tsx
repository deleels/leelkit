import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileUp,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldX
} from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import { computeAllHashes, type HashDigestResult } from '../../engines/encoding-crypto';
import {
  BUILTIN_REDACT_RULES,
  inspectJwtSecurity,
  redactText,
  type JwtInspectResult,
  type RedactResult,
  type RedactRuleId,
  type RedactStyle
} from '../../engines/security-crypto';
import {
  ActionBtn,
  CopyButton,
  DownloadTextBtn,
  ErrorBanner,
  formatBytes,
  readFileBytes,
  readFileText
} from './m6-2-shared';

const SAMPLE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfNDIiLCJuYW1lIjoiQWRhIExvdmVsYWNlIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE5MDAwMDAwMDB9.N0j7iH4Y6y-1a3g8W9H2E2mT1yF3H4sW8K2sQ4M1q5c';

const SAMPLE_REDACT_TEXT =
  'User alice@example.com (phone: +1 (415) 555-0192, IP: 192.168.1.42) submitted SSN 123-45-6789 with API key sk-live-9876543210abcdef.';

export function FileHashView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [uppercase, setUppercase] = useState(false);
  const [expectedHash, setExpectedHash] = useState('');
  const [hashes, setHashes] = useState<HashDigestResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const hashFile = async (file: File) => {
    setError(null);
    try {
      const bytes = await readFileBytes(file);
      const digests = await computeAllHashes(bytes);
      setFileName(file.name);
      setFileSize(bytes.length);
      setHashes(digests);
      setStatusText(`Computed 5 digests for ${file.name} (${formatBytes(bytes.length)})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to hash file.');
    }
  };

  useEffect(() => {
    if (!initialFile) return;
    void hashFile(initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, onClearInitialFile]);

  const expectedNorm = expectedHash.trim().toLowerCase();
  const matchedAlg = expectedNorm
    ? hashes.find((h) => h.hex.toLowerCase() === expectedNorm)?.algorithm ?? null
    : null;

  const exportText = hashes
    .map((h) => `${h.algorithm} (${fileName}): ${uppercase ? h.hexUpper : h.hex}`)
    .join('\n');

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        aria-label="Choose file to hash"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void hashFile(f);
          e.target.value = '';
        }}
      />

      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <ActionBtn onClick={() => fileRef.current?.click()} bg="bg-[var(--accent-primary)]">
            <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Select Local File</span>
          </ActionBtn>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={uppercase}
              onChange={(e) => setUppercase(e.target.checked)}
            />
            <span>UPPERCASE</span>
          </label>
          {fileName && (
            <span className="jk-pill bg-[var(--bg-subtle)]">
              {fileName} · {formatBytes(fileSize)}
            </span>
          )}
          <div className="ms-auto flex items-center gap-1.5">
            <CopyButton text={exportText} label="Copy All" />
            <DownloadTextBtn filename={`${fileName || 'file'}-checksums.txt`} content={exportText} />
          </div>
        </div>

        <label className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span>Verify Expected Checksum:</span>
          <input
            type="text"
            aria-label="Expected checksum to compare"
            value={expectedHash}
            onChange={(e) => setExpectedHash(e.target.value)}
            placeholder="Paste MD5 / SHA-1 / SHA-256 / SHA-384 / SHA-512 hex to verify..."
            className="jk-input py-1 font-mono-jk text-xs flex-1 min-w-[240px]"
          />
          {expectedNorm && hashes.length > 0 && (
            <span
              data-testid="file-hash-verify-badge"
              className={`jk-pill ${
                matchedAlg ? 'jk-pill-mint' : 'bg-[var(--accent-danger)] text-[#111111]'
              }`}
            >
              {matchedAlg ? `Match (${matchedAlg})` : 'No Match'}
            </span>
          )}
        </label>
      </div>

      {error && <ErrorBanner title="File Hash Error" message={error} />}

      {hashes.length > 0 && (
        <div data-testid="file-hash-results" className="space-y-2.5">
          {hashes.map((h) => {
            const val = uppercase ? h.hexUpper : h.hex;
            return (
              <div
                key={h.algorithm}
                className="p-3 jk-surface flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="jk-pill jk-pill-yellow">{h.algorithm}</span>
                    <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{h.bits}-bit</span>
                  </div>
                  <div data-testid={`file-hash-${h.algorithm.toLowerCase()}`} className="font-mono-jk text-xs break-all select-all">
                    {val}
                  </div>
                </div>
                <CopyButton text={val} label="Copy" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function JwtInspectView() {
  const { setStatusText } = useToolShell();
  const [token, setToken] = useState(SAMPLE_JWT);
  const [keyOrSecret, setKeyOrSecret] = useState('');
  const [result, setResult] = useState<JwtInspectResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!token.trim()) {
      setResult(null);
      setError(null);
      return;
    }
    void inspectJwtSecurity(token, { keyOrSecret })
      .then((res) => {
        if (!active) return;
        setResult(res);
        setError(null);
        setStatusText(`Inspected ${res.algorithm} JWT (${res.claims.length} claims)`);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setResult(null);
        setError(err instanceof Error ? err.message : 'Invalid JWT.');
      });
    return () => {
      active = false;
    };
  }, [token, keyOrSecret, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <ActionBtn bg="bg-[var(--accent-lavender)]" onClick={() => setToken(SAMPLE_JWT)}>
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sample JWT</span>
        </ActionBtn>
        <ActionBtn
          onClick={() => {
            setToken('');
            setKeyOrSecret('');
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </ActionBtn>
        <input
          type="text"
          aria-label="Verification secret or public PEM or JWK"
          value={keyOrSecret}
          onChange={(e) => setKeyOrSecret(e.target.value)}
          placeholder="HMAC secret, SPKI PEM (-----BEGIN PUBLIC KEY-----), or JWK..."
          className="jk-input py-1 font-mono-jk text-xs flex-1 min-w-[260px]"
        />
      </div>

      <textarea
        aria-label="JWT token to inspect"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        rows={4}
        spellCheck={false}
        className="jk-input font-mono-jk text-xs leading-6 break-all resize-y"
      />

      {error && <ErrorBanner title="Invalid JWT" message={error} />}

      {result && (
        <div data-testid="jwt-inspect-output" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="jk-pill jk-pill-yellow">alg: {result.algorithm}</span>
            <span className="jk-pill bg-[var(--bg-subtle)]">
              Header {result.headerBytesLength} B · Payload {result.payloadBytesLength} B · Sig {result.signatureBytesLength} B
            </span>
            {result.signatureVerified === true && (
              <span className="jk-pill jk-pill-mint">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{result.verificationMessage}</span>
              </span>
            )}
            {result.signatureVerified === false && (
              <span className="jk-pill bg-[var(--accent-danger)] text-[#111111]">
                <ShieldX className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{result.verificationMessage}</span>
              </span>
            )}
          </div>

          <div className="jk-surface p-3 space-y-1.5">
            <div className="font-mono-jk text-xs font-extrabold uppercase">Security Audit</div>
            {result.findings.map((f, idx) => (
              <div key={idx} className="flex items-center gap-2 font-mono-jk text-xs">
                {f.level === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-[#b45309] shrink-0" aria-hidden="true" />
                )}
                <span>{f.message}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="jk-surface overflow-hidden">
              <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
                <span className="font-mono-jk text-xs font-extrabold uppercase">Header</span>
                <CopyButton text={result.headerJson} />
              </div>
              <pre className="p-3 font-mono-jk text-xs overflow-auto">{result.headerJson}</pre>
            </div>
            <div className="jk-surface overflow-hidden">
              <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
                <span className="font-mono-jk text-xs font-extrabold uppercase">Payload</span>
                <CopyButton text={result.payloadJson} />
              </div>
              <pre className="p-3 font-mono-jk text-xs overflow-auto">{result.payloadJson}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TextRedactorView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const [input, setInput] = useState(SAMPLE_REDACT_TEXT);
  const [enabledRules, setEnabledRules] = useState<RedactRuleId[]>(
    BUILTIN_REDACT_RULES.map((r) => r.id)
  );
  const [style, setStyle] = useState<RedactStyle>('tag');
  const [customPattern, setCustomPattern] = useState('');

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      setInput(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const outcome = useMemo<{ res: RedactResult | null; err: string | null }>(() => {
    try {
      const res = redactText(input, { enabledRules, style, customPattern });
      return { res, err: null };
    } catch (err) {
      return { res: null, err: err instanceof Error ? err.message : 'Redaction failed.' };
    }
  }, [input, enabledRules, style, customPattern]);

  useEffect(() => {
    if (outcome.res) {
      setStatusText(`Redacted ${outcome.res.totalRedactions} sensitive matches locally`);
    }
  }, [outcome.res, setStatusText]);

  const toggleRule = (id: RedactRuleId) => {
    setEnabledRules((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {BUILTIN_REDACT_RULES.map((rule) => (
            <label key={rule.id} className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={enabledRules.includes(rule.id)}
                onChange={() => toggleRule(rule.id)}
              />
              <span>{rule.label}</span>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Style:</span>
            <select
              aria-label="Redaction style"
              value={style}
              onChange={(e) => setStyle(e.target.value as RedactStyle)}
              className="jk-select py-1 text-xs"
            >
              <option value="tag">[REDACTED:TYPE]</option>
              <option value="mask">Block Mask (████)</option>
              <option value="partial">Partial Mask (a***@dom)</option>
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs font-bold flex-1 min-w-[220px]">
            <span>Custom Regex (ReDoS-Safe):</span>
            <input
              type="text"
              aria-label="Custom redaction regex"
              value={customPattern}
              onChange={(e) => setCustomPattern(e.target.value)}
              placeholder="e.g. EMP-\d{5}"
              className="jk-input py-1 font-mono-jk text-xs"
            />
          </label>
        </div>
      </div>

      {outcome.err && <ErrorBanner title="ReDoS / Regex Guard" message={outcome.err} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            Raw Input
          </div>
          <textarea
            aria-label="Text to redact"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={8}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>

        <div className="jk-surface overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">
              Redacted Output ({outcome.res?.totalRedactions ?? 0} matches)
            </span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={outcome.res?.redactedText ?? ''} />
              <DownloadTextBtn filename="redacted.txt" content={outcome.res?.redactedText ?? ''} />
            </div>
          </div>
          <textarea
            aria-label="Redacted output"
            data-testid="redacted-output"
            readOnly
            value={outcome.res?.redactedText ?? ''}
            rows={8}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
