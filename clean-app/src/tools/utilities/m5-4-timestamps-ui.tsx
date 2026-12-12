import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import {
  convertUnixTimestamp,
  formatIso8601,
  formatRelativeTime,
  parseFlexibleDateTime,
  type M54Mode,
  type TimestampUnit
} from '../../engines/datetime-qr-random';
import { readFileText, useM54ShellSync, type ExportSpec } from './m5-4-shared';

export function M54TimestampsUi({
  mode,
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps & { mode: M54Mode }) {
  const [isoInput, setIsoInput] = useState('2026-12-07T15:30:00Z');
  const [unixInput, setUnixInput] = useState('1765121400');
  const [unixUnit, setUnixUnit] = useState<TimestampUnit>('auto');
  const [relTarget, setRelTarget] = useState('2026-12-31T23:59:59Z');
  const [relRef, setRelRef] = useState('2026-12-07T12:00:00Z');
  const [relLocale, setRelLocale] = useState('en');

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      const line = txt.trim().split(/\r?\n/)[0] ?? '';
      if (line) {
        if (mode === 'iso-8601') setIsoInput(line);
        else if (mode === 'unix-ts') setUnixInput(line);
      }
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile, mode]);

  const isoState = useMemo(() => {
    if (mode !== 'iso-8601') return null;
    try {
      return { error: null, res: formatIso8601(isoInput) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid date/time.', res: null };
    }
  }, [mode, isoInput]);

  const unixState = useMemo(() => {
    if (mode !== 'unix-ts') return null;
    try {
      return { error: null, res: convertUnixTimestamp(unixInput, unixUnit) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid timestamp.', res: null };
    }
  }, [mode, unixInput, unixUnit]);

  const relState = useMemo(() => {
    if (mode !== 'relative-time') return null;
    try {
      const target = parseFlexibleDateTime(relTarget);
      const ref = parseFlexibleDateTime(relRef);
      return { error: null, res: formatRelativeTime(target.getTime(), ref.getTime(), relLocale) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid date input.', res: null };
    }
  }, [mode, relTarget, relRef, relLocale]);

  const { statusText, copyPayload, exportSpec } = useMemo(() => {
    let status = 'Ready';
    let copy = '';
    let exp: ExportSpec | null = null;
    if (isoState?.res) {
      status = isoState.res.utcIso;
      copy = isoState.res.utcIso;
      exp = { content: JSON.stringify(isoState.res, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    } else if (unixState?.res) {
      status = `${unixState.res.seconds}s → ${unixState.res.utcIso}`;
      copy = unixState.res.utcIso;
      exp = { content: JSON.stringify(unixState.res, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    } else if (relState?.res) {
      status = `${relState.res.primary} (${relState.res.breakdown})`;
      copy = relState.res.primary;
      exp = { content: JSON.stringify(relState.res, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    }
    return { statusText: status, copyPayload: copy, exportSpec: exp };
  }, [isoState, unixState, relState, tool.slug]);

  const { copiedKey, copyText } = useM54ShellSync(statusText, copyPayload, exportSpec);
  const activeError = isoState?.error || unixState?.error || relState?.error;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {mode === 'iso-8601' && (
        <>
          <div className="p-4 sm:p-5 jk-surface flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[240px] space-y-1.5">
              <label htmlFor="m54-iso-input" className="block font-mono-jk text-xs font-extrabold uppercase">
                Date, Time, or Timestamp Input
              </label>
              <input
                id="m54-iso-input"
                type="text"
                value={isoInput}
                onChange={(e) => setIsoInput(e.target.value)}
                placeholder="2026-12-07T15:30:00Z or 1765121400"
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <button
              type="button"
              onClick={() => setIsoInput(new Date().toISOString())}
              className="px-3 py-2.5 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Use Now (UTC)
            </button>
          </div>

          <div data-testid="m54-primary-output" className="space-y-2">
            {isoState?.res &&
              [
                { label: 'ISO-8601 UTC (Extended)', value: isoState.res.utcIso },
                { label: 'ISO-8601 UTC (No Millis)', value: isoState.res.utcNoMs },
                { label: 'ISO-8601 Basic Compact', value: isoState.res.utcBasic },
                { label: 'Local Timezone Offset', value: isoState.res.localOffsetIso },
                { label: 'ISO Week Date', value: isoState.res.weekDate },
                { label: 'ISO Ordinal Date', value: isoState.res.ordinalDate },
                { label: 'RFC 2822 / HTTP', value: isoState.res.rfc2822 },
                { label: 'Unix Seconds', value: String(isoState.res.unixSeconds) }
              ].map((row) => (
                <div key={row.label} className="p-3 jk-surface flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">{row.label}</div>
                    <div className="font-mono-jk text-sm font-extrabold truncate">{row.value}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(row.value, row.label)}
                    aria-label={`Copy ${row.label}`}
                    className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer shrink-0"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {copiedKey === row.label ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
          </div>
        </>
      )}

      {mode === 'unix-ts' && (
        <>
          <div className="p-4 sm:p-5 jk-surface flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[220px] space-y-1.5">
              <label htmlFor="m54-unix-input" className="block font-mono-jk text-xs font-extrabold uppercase">
                Unix Epoch or Date String
              </label>
              <input
                id="m54-unix-input"
                type="text"
                value={unixInput}
                onChange={(e) => setUnixInput(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m54-unix-unit" className="block font-mono-jk text-xs font-extrabold uppercase">
                Input Unit
              </label>
              <select
                id="m54-unix-unit"
                value={unixUnit}
                onChange={(e) => setUnixUnit(e.target.value as TimestampUnit)}
                className="jk-select"
              >
                <option value="auto">Auto-detect</option>
                <option value="seconds">Seconds (s)</option>
                <option value="milliseconds">Milliseconds (ms)</option>
                <option value="microseconds">Microseconds (µs)</option>
                <option value="nanoseconds">Nanoseconds (ns)</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setUnixInput(String(Math.floor(Date.now() / 1000)))}
              className="px-3 py-2.5 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Current Epoch
            </button>
          </div>

          <div data-testid="m54-primary-output" className="space-y-2">
            {unixState?.res &&
              [
                { label: 'UTC ISO-8601', value: unixState.res.utcIso },
                { label: 'UTC Formatted', value: unixState.res.utcFormatted },
                { label: 'Local Formatted', value: unixState.res.localFormatted },
                { label: 'Unix Seconds', value: String(unixState.res.seconds) },
                { label: 'Unix Milliseconds', value: String(unixState.res.milliseconds) },
                { label: 'Unix Microseconds', value: unixState.res.microseconds },
                { label: 'Relative', value: `${unixState.res.relative} (unit: ${unixState.res.detectedUnit})` }
              ].map((row) => (
                <div key={row.label} className="p-3 jk-surface flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">{row.label}</div>
                    <div className="font-mono-jk text-sm font-extrabold truncate">{row.value}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(row.value, row.label)}
                    aria-label={`Copy ${row.label}`}
                    className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer shrink-0"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {copiedKey === row.label ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
          </div>
        </>
      )}

      {mode === 'relative-time' && (
        <>
          <div className="p-4 sm:p-5 jk-surface grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m54-rel-target" className="block font-mono-jk text-xs font-extrabold uppercase">
                Target Date / Timestamp
              </label>
              <input
                id="m54-rel-target"
                type="text"
                value={relTarget}
                onChange={(e) => setRelTarget(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m54-rel-ref" className="block font-mono-jk text-xs font-extrabold uppercase">
                Reference Date (Now)
              </label>
              <input
                id="m54-rel-ref"
                type="text"
                value={relRef}
                onChange={(e) => setRelRef(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m54-rel-locale" className="block font-mono-jk text-xs font-extrabold uppercase">
                Intl Locale
              </label>
              <select
                id="m54-rel-locale"
                value={relLocale}
                onChange={(e) => setRelLocale(e.target.value)}
                className="jk-select w-full"
              >
                {['en', 'es', 'fr', 'de', 'ja', 'zh', 'hi', 'ar'].map((loc) => (
                  <option key={loc} value={loc}>
                    {loc.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            <div className="font-mono-jk text-xs font-extrabold uppercase">Relative Phrase</div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono-jk mt-1">
              {relState?.res ? relState.res.primary : '—'}
            </div>
            {relState?.res && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="p-2.5 bg-[var(--surface)] text-[var(--ink)] jk-surface">
                  <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">Short Style</div>
                  <div className="font-mono-jk text-sm font-extrabold">{relState.res.short}</div>
                </div>
                <div className="p-2.5 bg-[var(--surface)] text-[var(--ink)] jk-surface">
                  <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">Narrow Style</div>
                  <div className="font-mono-jk text-sm font-extrabold">{relState.res.narrow}</div>
                </div>
                <div className="p-2.5 bg-[var(--surface)] text-[var(--ink)] jk-surface">
                  <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">Exact Breakdown</div>
                  <div className="font-mono-jk text-sm font-extrabold">{relState.res.breakdown}</div>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {activeError && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{activeError}</span>
        </div>
      )}
    </div>
  );
}
