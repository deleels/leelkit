import { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, ShieldX } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  generateTotpCode,
  generateTotpSecret,
  renderTotpQrSvg,
  verifyTotpCode,
  type TotpAlgorithm,
  type TotpResult
} from '../../engines/security-crypto';
import { ActionBtn, CopyButton, DownloadTextBtn, ErrorBanner } from './m6-2-shared';

const DEFAULT_SECRET = 'JBSWY3DPEHPK3PXP';

export function TotpGeneratorView() {
  const { setStatusText } = useToolShell();
  const [secret, setSecret] = useState(DEFAULT_SECRET);
  const [issuer, setIssuer] = useState('Jellykit Site');
  const [account, setAccount] = useState('ada@example.com');
  const [algorithm, setAlgorithm] = useState<TotpAlgorithm>('SHA-1');
  const [digits, setDigits] = useState<6 | 7 | 8>(6);
  const [period, setPeriod] = useState(30);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [totp, setTotp] = useState<TotpResult | null>(null);
  const [qrSvg, setQrSvg] = useState<string>('');
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<{ valid: boolean; delta: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    void generateTotpCode({
      secret,
      algorithm,
      digits,
      period,
      nowMs,
      account,
      issuer
    })
      .then(async (res) => {
        if (!active) return;
        setTotp(res);
        setError(null);
        setStatusText(`TOTP ${res.code} (${res.algorithm}, refreshes in ${res.remainingSeconds}s)`);
        const svg = await renderTotpQrSvg(res.otpauthUri, 200);
        if (active) setQrSvg(svg);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setTotp(null);
        setQrSvg('');
        setError(err instanceof Error ? err.message : 'Invalid TOTP secret.');
      });
    return () => {
      active = false;
    };
  }, [secret, algorithm, digits, period, nowMs, account, issuer, setStatusText]);

  useEffect(() => {
    if (!verifyInput.trim()) {
      setVerifyResult(null);
      return;
    }
    let active = true;
    void verifyTotpCode(verifyInput, { secret, algorithm, digits, period, nowMs, window: 1 })
      .then((res) => {
        if (active) setVerifyResult(res);
      })
      .catch(() => {
        if (active) setVerifyResult(null);
      });
    return () => {
      active = false;
    };
  }, [verifyInput, secret, algorithm, digits, period, nowMs]);

  const progressPct = totp ? Math.round((totp.remainingSeconds / totp.period) * 100) : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold flex-1 min-w-[230px]">
            <span>Base32 Secret:</span>
            <input
              type="text"
              aria-label="Base32 TOTP secret"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              className="jk-input py-1 font-mono-jk text-xs uppercase"
            />
          </label>
          <ActionBtn
            onClick={() => setSecret(generateTotpSecret(20))}
            bg="bg-[var(--accent-yellow)]"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Secret</span>
          </ActionBtn>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold flex-1 min-w-[160px]">
            <span>Issuer:</span>
            <input
              type="text"
              aria-label="TOTP issuer"
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
              className="jk-input py-1 text-xs"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold flex-1 min-w-[180px]">
            <span>Account:</span>
            <input
              type="text"
              aria-label="TOTP account"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              className="jk-input py-1 text-xs"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Hash:</span>
            <select
              aria-label="TOTP algorithm"
              value={algorithm}
              onChange={(e) => setAlgorithm(e.target.value as TotpAlgorithm)}
              className="jk-select py-1 text-xs"
            >
              <option value="SHA-1">SHA-1</option>
              <option value="SHA-256">SHA-256</option>
              <option value="SHA-512">SHA-512</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Digits:</span>
            <select
              aria-label="TOTP digits"
              value={digits}
              onChange={(e) => setDigits(Number(e.target.value) as 6 | 7 | 8)}
              className="jk-select py-1 text-xs"
            >
              <option value={6}>6</option>
              <option value={7}>7</option>
              <option value={8}>8</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Period (s):</span>
            <input
              type="number"
              min={5}
              max={300}
              aria-label="TOTP period seconds"
              value={period}
              onChange={(e) => setPeriod(Math.max(5, Math.min(300, Number(e.target.value) || 30)))}
              className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
            />
          </label>
        </div>
      </div>

      {error && <ErrorBanner title="TOTP Error" message={error} />}

      {totp && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 jk-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="jk-pill jk-pill-mint">RFC 6238 · {totp.algorithm}</span>
              <span className="font-mono-jk text-xs font-bold">
                Expires in {totp.remainingSeconds}s
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div
                data-testid="totp-code-output"
                className="font-mono-jk text-4xl sm:text-5xl font-extrabold tracking-widest select-all"
              >
                {totp.code}
              </div>
              <CopyButton text={totp.code} label="Copy Code" />
            </div>

            <div className="w-full h-3 bg-[var(--bg-subtle)] overflow-hidden" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div
                className="h-full bg-[var(--accent-yellow)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono-jk text-xs">
              <div className="p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                <div className="text-[var(--ink-muted)]">Previous Window</div>
                <div className="font-extrabold text-sm">{totp.previousCode}</div>
              </div>
              <div className="p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                <div className="text-[var(--ink-muted)]">Next Window</div>
                <div className="font-extrabold text-sm">{totp.nextCode}</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-jk text-xs font-extrabold uppercase">otpauth:// URI</span>
                <CopyButton text={totp.otpauthUri} label="Copy URI" />
              </div>
              <div data-testid="totp-uri-output" className="p-2.5 bg-[var(--bg-subtle)] font-mono-jk text-[11px] break-all" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                {totp.otpauthUri}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <span>Verify Code:</span>
                <input
                  type="text"
                  aria-label="Verify TOTP token"
                  value={verifyInput}
                  onChange={(e) => setVerifyInput(e.target.value)}
                  placeholder="Enter 6-digit code..."
                  className="jk-input py-1 px-2.5 font-mono-jk text-xs w-40"
                />
              </label>
              {verifyResult && (
                <span
                  className={`jk-pill ${
                    verifyResult.valid
                      ? 'jk-pill-mint'
                      : 'bg-[var(--accent-coral)] text-[#111111]'
                  }`}
                >
                  {verifyResult.valid ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Valid (step offset {verifyResult.delta})</span>
                    </>
                  ) : (
                    <>
                      <ShieldX className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Invalid code</span>
                    </>
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="jk-surface p-4 flex flex-col items-center justify-center gap-3">
            <div className="font-mono-jk text-xs font-extrabold uppercase">Authenticator QR</div>
            {qrSvg ? (
              <img
                data-testid="totp-qr-img"
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`}
                alt="otpauth TOTP QR Code"
                className="w-48 h-48 bg-white p-2"
                style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
              />
            ) : (
              <div className="w-48 h-48 grid place-items-center bg-[var(--bg-subtle)] font-mono-jk text-xs">
                Generating QR…
              </div>
            )}
            <DownloadTextBtn
              filename="totp-qr.svg"
              content={qrSvg}
              mime="image/svg+xml;charset=utf-8"
              label="Save SVG"
            />
          </div>
        </div>
      )}
    </div>
  );
}
