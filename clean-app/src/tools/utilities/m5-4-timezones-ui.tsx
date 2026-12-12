import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, Plus, Trash2 } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import {
  CURATED_TIMEZONES,
  calculateDurationBetween,
  calculateTimeArithmetic,
  convertTimezone,
  getSupportedTimezones,
  getWorldClockSnapshot,
  type M54Mode
} from '../../engines/datetime-qr-random';
import { useM54ShellSync, type ExportSpec } from './m5-4-shared';

const DEFAULT_WORLD_ZONES = [
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Australia/Sydney'
];

export function M54TimezonesUi({
  mode,
  tool
}: ToolComponentProps & { mode: M54Mode }) {
  const [timeRows, setTimeRows] = useState<Array<{ id: number; op: 'add' | 'sub'; value: string }>>([
    { id: 1, op: 'add', value: '02:30:00' },
    { id: 2, op: 'add', value: '01:45:30' }
  ]);
  const [durStart, setDurStart] = useState('2026-12-07T09:00');
  const [durEnd, setDurEnd] = useState('2026-12-08T17:30');

  const allTimezones = useMemo(() => getSupportedTimezones(), []);
  const [tzWallClock, setTzWallClock] = useState('2026-12-07T14:30');
  const [fromTz, setFromTz] = useState('America/New_York');
  const [toTz, setToTz] = useState('Asia/Tokyo');

  const [worldZones, setWorldZones] = useState<string[]>(DEFAULT_WORLD_ZONES);
  const [addZoneChoice, setAddZoneChoice] = useState<string>(CURATED_TIMEZONES[1]);
  const [clockHour24, setClockHour24] = useState(true);
  const [nowTick, setNowTick] = useState(() => new Date());

  useEffect(() => {
    if (mode !== 'world-clock') return;
    const id = window.setInterval(() => setNowTick(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  const timeCalcState = useMemo(() => {
    if (mode !== 'time-calc') return null;
    try {
      return { error: null, res: calculateTimeArithmetic(timeRows) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid time format.', res: null };
    }
  }, [mode, timeRows]);

  const durState = useMemo(() => {
    if (mode !== 'duration') return null;
    try {
      return { error: null, res: calculateDurationBetween(durStart, durEnd) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid timestamp.', res: null };
    }
  }, [mode, durStart, durEnd]);

  const tzState = useMemo(() => {
    if (mode !== 'timezone') return null;
    try {
      return { error: null, res: convertTimezone(tzWallClock, fromTz, toTz) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid timezone conversion.', res: null };
    }
  }, [mode, tzWallClock, fromTz, toTz]);

  const worldSnapshot = useMemo(() => {
    if (mode !== 'world-clock') return [];
    return getWorldClockSnapshot(worldZones, nowTick);
  }, [mode, worldZones, nowTick]);

  const { statusText, copyPayload, exportSpec } = useMemo(() => {
    let status = 'Ready';
    let copy = '';
    let exp: ExportSpec | null = null;
    if (timeCalcState?.res) {
      status = `${timeCalcState.res.formattedHms} (${timeCalcState.res.decimalHours.toFixed(2)} hrs)`;
      copy = timeCalcState.res.formattedHms;
      exp = { content: JSON.stringify(timeCalcState.res, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    } else if (durState?.res) {
      status = `${durState.res.formattedHms} (${durState.res.totalHours.toFixed(2)} hrs)`;
      copy = durState.res.formattedHms;
      exp = { content: JSON.stringify(durState.res, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    } else if (tzState?.res) {
      status = `${tzState.res.toFormatted} (${tzState.res.toOffsetLabel})`;
      copy = tzState.res.toFormatted;
      exp = { content: JSON.stringify(tzState.res, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    } else if (mode === 'world-clock') {
      status = `Tracking ${worldSnapshot.length} time zones live`;
      copy = worldSnapshot.map((w) => `${w.city}: ${clockHour24 ? w.time24 : w.time12} (${w.offsetLabel})`).join('\n');
      exp = { content: JSON.stringify(worldSnapshot, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    }
    return { statusText: status, copyPayload: copy, exportSpec: exp };
  }, [timeCalcState, durState, tzState, mode, worldSnapshot, clockHour24, tool.slug]);

  useM54ShellSync(statusText, copyPayload, exportSpec);
  const activeError = timeCalcState?.error || durState?.error || tzState?.error;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {mode === 'time-calc' && (
        <>
          <div className="p-4 sm:p-5 jk-surface space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono-jk text-xs font-extrabold uppercase">Time Entries (HH:MM:SS or HH:MM)</span>
              <button
                type="button"
                onClick={() =>
                  setTimeRows((prev) => [...prev, { id: Date.now() + prev.length, op: 'add', value: '00:30:00' }])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Row</span>
              </button>
            </div>
            <div className="space-y-2">
              {timeRows.map((row, idx) => (
                <div key={row.id} className="flex items-center gap-2">
                  <select
                    aria-label={`Row ${idx + 1} operation`}
                    value={row.op}
                    onChange={(e) =>
                      setTimeRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, op: e.target.value as 'add' | 'sub' } : r))
                      )
                    }
                    className="jk-select"
                  >
                    <option value="add">+ Add</option>
                    <option value="sub">− Subtract</option>
                  </select>
                  <input
                    type="text"
                    aria-label={`Row ${idx + 1} duration`}
                    value={row.value}
                    onChange={(e) =>
                      setTimeRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r))
                      )
                    }
                    placeholder="01:30:00"
                    className="jk-input font-mono-jk font-bold"
                  />
                  {timeRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setTimeRows((prev) => prev.filter((r) => r.id !== row.id))}
                      aria-label={`Remove row ${idx + 1}`}
                      className="p-2 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            <div className="font-mono-jk text-xs font-extrabold uppercase">Total Time</div>
            <div className="text-3xl font-extrabold font-mono-jk mt-1">
              {timeCalcState?.res ? timeCalcState.res.formattedHms : '—'}
            </div>
            {timeCalcState?.res && (
              <div className="mt-2 font-mono-jk text-xs font-bold flex flex-wrap gap-4">
                <span>Days + HMS: {timeCalcState.res.formattedDaysHms}</span>
                <span>Decimal Hours: {timeCalcState.res.decimalHours.toFixed(4)} hrs</span>
                <span>Total Seconds: {timeCalcState.res.totalSeconds.toLocaleString()} s</span>
              </div>
            )}
          </div>
        </>
      )}

      {mode === 'duration' && (
        <>
          <div className="p-4 sm:p-5 jk-surface grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="m54-dur-start" className="block font-mono-jk text-xs font-extrabold uppercase">
                Start Date & Time
              </label>
              <input
                id="m54-dur-start"
                type="datetime-local"
                value={durStart}
                onChange={(e) => setDurStart(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m54-dur-end" className="block font-mono-jk text-xs font-extrabold uppercase">
                End Date & Time
              </label>
              <input
                id="m54-dur-end"
                type="datetime-local"
                value={durEnd}
                onChange={(e) => setDurEnd(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            <div className="font-mono-jk text-xs font-extrabold uppercase">Elapsed Duration</div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono-jk mt-1">
              {durState?.res
                ? `${durState.res.formattedHms} (${durState.res.days}d ${durState.res.hours}h ${durState.res.minutes}m ${durState.res.seconds}s)`
                : '—'}
            </div>
            {durState?.res && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                {[
                  { label: 'Total Hours', value: durState.res.totalHours.toFixed(2) },
                  { label: 'Total Minutes', value: durState.res.totalMinutes.toLocaleString() },
                  { label: 'Total Seconds', value: durState.res.totalSeconds.toLocaleString() },
                  { label: 'Total Days', value: durState.res.totalDays.toFixed(3) }
                ].map((c) => (
                  <div key={c.label} className="p-2.5 bg-[var(--surface)] text-[var(--ink)] jk-surface">
                    <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">{c.label}</div>
                    <div className="font-mono-jk text-sm font-extrabold">{c.value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {mode === 'timezone' && (
        <>
          <div className="p-4 sm:p-5 jk-surface space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="m54-tz-dt" className="block font-mono-jk text-xs font-extrabold uppercase">
                Date & Time (in Source Zone)
              </label>
              <input
                id="m54-tz-dt"
                type="datetime-local"
                value={tzWallClock}
                onChange={(e) => setTzWallClock(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
              <div className="space-y-1.5">
                <label htmlFor="m54-from-tz" className="block font-mono-jk text-xs font-extrabold uppercase">
                  From Time Zone
                </label>
                <select
                  id="m54-from-tz"
                  value={fromTz}
                  onChange={(e) => setFromTz(e.target.value)}
                  className="jk-select w-full"
                >
                  {allTimezones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFromTz(toTz);
                  setToTz(fromTz);
                }}
                aria-label="Swap time zones"
                className="px-3 py-2.5 bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer inline-flex items-center justify-center"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="space-y-1.5">
                <label htmlFor="m54-to-tz" className="block font-mono-jk text-xs font-extrabold uppercase">
                  To Time Zone
                </label>
                <select
                  id="m54-to-tz"
                  value={toTz}
                  onChange={(e) => setToTz(e.target.value)}
                  className="jk-select w-full"
                >
                  {allTimezones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            <div className="font-mono-jk text-xs font-extrabold uppercase">Converted Time ({toTz})</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-jk mt-1">
              {tzState?.res ? tzState.res.toFormatted : '—'}
            </div>
            {tzState?.res && (
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: 'Source Offset', value: tzState.res.fromOffsetLabel },
                  { label: 'Target Offset', value: `${tzState.res.toOffsetLabel} (${tzState.res.toZoneShortName})` },
                  {
                    label: 'Difference',
                    value: `${tzState.res.hourDifference >= 0 ? `+${tzState.res.hourDifference}` : tzState.res.hourDifference} hours`
                  },
                  { label: 'UTC Instant', value: tzState.res.utcIso }
                ].map((c) => (
                  <div key={c.label} className="p-2.5 bg-[var(--surface)] text-[var(--ink)] jk-surface">
                    <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">{c.label}</div>
                    <div className="font-mono-jk text-xs font-extrabold truncate">{c.value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {mode === 'world-clock' && (
        <>
          <div className="p-4 jk-surface flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Add time zone"
                value={addZoneChoice}
                onChange={(e) => setAddZoneChoice(e.target.value)}
                className="jk-select"
              >
                {allTimezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  setWorldZones((prev) => (prev.includes(addZoneChoice) ? prev : [...prev, addZoneChoice]))
                }
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add City</span>
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={clockHour24}
                onChange={(e) => setClockHour24(e.target.checked)}
              />
              <span>24-hour format</span>
            </label>
          </div>

          <div data-testid="m54-primary-output" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {worldSnapshot.map((entry) => (
              <div key={entry.timeZone} className="p-4 jk-surface space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-base truncate">{entry.city}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-jk text-[10px] font-bold px-1.5 py-0.5 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">
                      {entry.offsetLabel}
                    </span>
                    {worldZones.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setWorldZones((prev) => prev.filter((z) => z !== entry.timeZone))}
                        aria-label={`Remove ${entry.city}`}
                        className="p-1 hover:bg-[var(--bg-subtle)] rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="font-mono-jk text-2xl font-extrabold">
                  {clockHour24 ? entry.time24 : entry.time12}
                </div>
                <div className="font-mono-jk text-xs text-[var(--ink-muted)] flex items-center justify-between">
                  <span>{entry.dateLabel}</span>
                  <span>{entry.isDaytime ? 'Day' : 'Night'}</span>
                </div>
              </div>
            ))}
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
