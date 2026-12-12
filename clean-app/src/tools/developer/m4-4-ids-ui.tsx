import { useEffect, useMemo, useState } from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  NANOID_ALPHABETS,
  convertTimestamp,
  generateNanoids,
  generateUuidBatch,
  inspectUuid,
  type NanoidPresetId,
  type TimestampInputUnit,
  type UuidFormat,
  type UuidVersion
} from '../../engines/dev-utilities';
import { ActionBtn, CopyButton, DownloadButton, ErrorBanner } from './m4-4-shared';

export function UuidGeneratorView() {
  const { setStatusText } = useToolShell();
  const [version, setVersion] = useState<UuidVersion>('v4');
  const [count, setCount] = useState(5);
  const [format, setFormat] = useState<UuidFormat>('standard');
  const [nonce, setNonce] = useState(0);
  const [inspectInput, setInspectInput] = useState('');

  const uuids = useMemo(
    () => generateUuidBatch({ version, count, format }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, count, format, nonce]
  );

  const inspected = useMemo(
    () => (inspectInput.trim() ? inspectUuid(inspectInput) : null),
    [inspectInput]
  );

  useEffect(() => {
    setStatusText(`Generated ${uuids.length} ${version.toUpperCase()} UUID${uuids.length === 1 ? '' : 's'}`);
  }, [uuids.length, version, setStatusText]);

  const output = uuids.join('\n');

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <ActionBtn bg="bg-[var(--accent-primary)]" onClick={() => setNonce((n) => n + 1)}>
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Regenerate</span>
        </ActionBtn>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Version:</span>
          <select aria-label="UUID version" value={version} onChange={(e) => setVersion(e.target.value as UuidVersion)} className="jk-select py-1 text-xs">
            <option value="v4">UUID v4 (Random)</option>
            <option value="v7">UUID v7 (Time-ordered RFC 9562)</option>
            <option value="nil">Nil UUID (All zeros)</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Format:</span>
          <select aria-label="UUID format" value={format} onChange={(e) => setFormat(e.target.value as UuidFormat)} className="jk-select py-1 text-xs">
            <option value="standard">lowercase</option>
            <option value="uppercase">UPPERCASE</option>
            <option value="no-hyphens">No hyphens</option>
            <option value="braces">{'{braces}'}</option>
            <option value="urn">urn:uuid:...</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Count:</span>
          <input
            type="number"
            min={1}
            max={500}
            aria-label="UUID count"
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>

        <div className="ms-auto flex items-center gap-1.5">
          <CopyButton text={output} label="Copy All" />
          <DownloadButton filename="uuids.txt" content={output} />
        </div>
      </div>

      <div className="jk-surface overflow-hidden">
        <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
          Generated UUIDs
        </div>
        <textarea
          aria-label="Generated UUIDs"
          data-testid="uuid-output"
          readOnly
          value={output}
          rows={Math.min(14, Math.max(5, count + 1))}
          className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
        />
      </div>

      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="uuid-inspect-input" className="text-xs font-extrabold uppercase">
            Inspect Existing UUID (Detect Version, Variant &amp; v7 Timestamp)
          </label>
          <ActionBtn onClick={() => setInspectInput(uuids[0] ?? '')}>
            <span>Inspect First Generated</span>
          </ActionBtn>
        </div>
        <input
          id="uuid-inspect-input"
          type="text"
          value={inspectInput}
          onChange={(e) => setInspectInput(e.target.value)}
          placeholder="Paste a UUID to inspect (e.g. 0193a5... or 550e8400-e29b-41d4-a716-446655440000)"
          className="jk-input font-mono-jk text-xs"
        />
        {inspected && (
          inspected.valid ? (
            <div className="flex flex-wrap gap-2 font-mono-jk text-xs">
              <span className="jk-pill jk-pill-mint">Version: {inspected.version}</span>
              <span className="jk-pill jk-pill-yellow">Variant: {inspected.variant}</span>
              {inspected.timestampIso && (
                <span className="jk-pill bg-[var(--accent-info)] text-[#111111]">v7 Time: {inspected.timestampIso}</span>
              )}
            </div>
          ) : (
            <ErrorBanner title="Invalid UUID" message={inspected.error ?? 'Invalid UUID'} />
          )
        )}
      </div>
    </div>
  );
}

export function NanoidGeneratorView() {
  const { setStatusText } = useToolShell();
  const [size, setSize] = useState(21);
  const [count, setCount] = useState(5);
  const [preset, setPreset] = useState<NanoidPresetId>('url-safe');
  const [customAlphabetStr, setCustomAlphabetStr] = useState('ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
  const [nonce, setNonce] = useState(0);

  const { result, error } = useMemo(() => {
    try {
      return {
        result: generateNanoids({ size, count, preset, customAlphabetStr }),
        error: null as string | null
      };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : 'Failed to generate NanoIDs'
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, count, preset, customAlphabetStr, nonce]);

  useEffect(() => {
    if (result) {
      setStatusText(`Generated ${result.ids.length} NanoIDs (${result.entropyBits} bits entropy)`);
    }
  }, [result, setStatusText]);

  const output = result?.ids.join('\n') ?? '';

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <ActionBtn bg="bg-[var(--accent-primary)]" onClick={() => setNonce((n) => n + 1)}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Regenerate</span>
          </ActionBtn>

          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Length:</span>
            <input
              type="number"
              min={1}
              max={128}
              aria-label="NanoID length"
              value={size}
              onChange={(e) => setSize(Math.max(1, Math.min(128, Number(e.target.value) || 21)))}
              className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
            />
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Count:</span>
            <input
              type="number"
              min={1}
              max={500}
              aria-label="NanoID count"
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
              className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
            />
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Alphabet:</span>
            <select aria-label="NanoID alphabet preset" value={preset} onChange={(e) => setPreset(e.target.value as NanoidPresetId)} className="jk-select py-1 text-xs">
              <option value="url-safe">Default URL-safe (64 chars)</option>
              <option value="alphanumeric">Alphanumeric (62 chars)</option>
              <option value="no-lookalikes">No lookalikes (49 chars)</option>
              <option value="hex-lower">Hex lowercase (16 chars)</option>
              <option value="hex-upper">Hex uppercase (16 chars)</option>
              <option value="lowercase">Lowercase a-z (26 chars)</option>
              <option value="numbers">Digits 0-9 (10 chars)</option>
              <option value="custom">Custom alphabet</option>
            </select>
          </label>

          {result && (
            <span className="jk-pill jk-pill-mint ms-auto">{result.entropyBits} bits entropy</span>
          )}
        </div>

        {preset === 'custom' ? (
          <input
            type="text"
            aria-label="Custom NanoID alphabet"
            value={customAlphabetStr}
            onChange={(e) => setCustomAlphabetStr(e.target.value)}
            placeholder="Enter 2–256 unique characters..."
            className="jk-input font-mono-jk text-xs"
          />
        ) : (
          <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] break-all">
            Alphabet ({NANOID_ALPHABETS[preset].length} chars): {NANOID_ALPHABETS[preset]}
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="jk-surface overflow-hidden">
        <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
          <span className="font-mono-jk text-xs font-extrabold uppercase">Generated NanoIDs</span>
          <div className="flex items-center gap-1.5">
            <CopyButton text={output} label="Copy All" />
            <DownloadButton filename="nanoids.txt" content={output} />
          </div>
        </div>
        <textarea
          aria-label="Generated NanoIDs"
          data-testid="nanoid-output"
          readOnly
          value={output}
          rows={Math.min(14, Math.max(5, count + 1))}
          className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
        />
      </div>
    </div>
  );
}

export function TimestampConverterView() {
  const { setStatusText } = useToolShell();
  const [input, setInput] = useState('1700000000');
  const [unit, setUnit] = useState<TimestampInputUnit>('auto');
  const [deltaSec, setDeltaSec] = useState(0);

  const res = useMemo(
    () => convertTimestamp(input, { unit, extraDeltaSeconds: deltaSec }),
    [input, unit, deltaSec]
  );

  useEffect(() => {
    setStatusText(res.valid ? `Converted (${res.detectedUnit}) → ${res.isoUtc}` : 'Invalid timestamp');
  }, [res, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <ActionBtn bg="bg-[var(--accent-primary)]" onClick={() => { setInput(String(Math.floor(Date.now() / 1000))); setDeltaSec(0); }}>
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Now (Epoch)</span>
          </ActionBtn>
          <ActionBtn onClick={() => { setInput(new Date().toISOString()); setDeltaSec(0); }}>
            <span>Now (ISO)</span>
          </ActionBtn>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Unit:</span>
            <select aria-label="Timestamp unit" value={unit} onChange={(e) => setUnit(e.target.value as TimestampInputUnit)} className="jk-select py-1 text-xs">
              <option value="auto">Auto-detect</option>
              <option value="s">Seconds (s)</option>
              <option value="ms">Milliseconds (ms)</option>
              <option value="us">Microseconds (us)</option>
              <option value="ns">Nanoseconds (ns)</option>
            </select>
          </label>
          <div className="flex items-center gap-1 ms-auto">
            {[
              ['-1d', -86400],
              ['-1h', -3600],
              ['Reset', 0],
              ['+1h', 3600],
              ['+1d', 86400]
            ].map(([label, d]) => (
              <button
                key={String(label)}
                type="button"
                onClick={() => setDeltaSec((prev) => (d === 0 ? 0 : prev + Number(d)))}
                className="px-2 py-1 text-[11px] font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <input
          type="text"
          aria-label="Timestamp or date string"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter Unix epoch (1700000000) or ISO/RFC date string (2026-12-07T00:00:00Z)..."
          className="jk-input font-mono-jk text-sm"
        />
      </div>

      {!res.valid ? (
        <ErrorBanner title="Invalid Timestamp" message={res.error ?? 'Could not parse timestamp.'} />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="timestamp-output">
            {[
              ['ISO 8601 (UTC)', res.isoUtc],
              ['ISO 8601 (Local)', res.isoLocal],
              ['Unix Seconds (s)', String(res.epochSeconds)],
              ['Unix Milliseconds (ms)', String(res.epochMillis)],
              ['Unix Microseconds (us)', res.epochMicros],
              ['Unix Nanoseconds (ns)', res.epochNanos],
              ['RFC 2822 / HTTP', res.rfc2822],
              ['Relative & Calendar', `${res.relative} · Day ${res.dayOfYear} · ISO Week ${res.weekNumber}${res.isLeapYear ? ' (Leap)' : ''}`]
            ].map(([label, value]) => (
              <div key={label} className="p-3 jk-surface flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">{label}</div>
                  <div className="font-mono-jk text-xs font-bold break-all mt-0.5">{value}</div>
                </div>
                <CopyButton text={value} />
              </div>
            ))}
          </div>

          <div className="jk-surface overflow-x-auto">
            <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
              World Timezones
            </div>
            <table className="w-full text-start border-collapse font-mono-jk text-xs">
              <tbody>
                {res.timezoneRows.map((row) => (
                  <tr key={row.zone} style={{ borderBlockStart: '1px solid var(--bg-subtle)' }}>
                    <td className="p-2.5 font-extrabold">{row.label}</td>
                    <td className="p-2.5 text-[var(--ink-muted)]">{row.zone}</td>
                    <td className="p-2.5 font-bold">{row.formatted}</td>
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
