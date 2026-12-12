import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import {
  addSubtractDate,
  calculateAge,
  calculateDateDifference,
  calculateWorkingDays,
  getIsoWeekInfo,
  type M54Mode
} from '../../engines/datetime-qr-random';
import { readFileText, useM54ShellSync, type ExportSpec } from './m5-4-shared';

const WEEKDAY_TOGGLES = [
  { day: 0, label: 'Sun' },
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' }
] as const;

export function M54DatesUi({
  mode,
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps & { mode: M54Mode }) {
  const [startDate, setStartDate] = useState('2026-01-15');
  const [endDate, setEndDate] = useState('2026-06-30');
  const [birthDate, setBirthDate] = useState('1995-05-20');
  const [asOfDate, setAsOfDate] = useState('2026-12-07');

  const [addOp, setAddOp] = useState<'add' | 'subtract'>('add');
  const [addYears, setAddYears] = useState('0');
  const [addMonths, setAddMonths] = useState('0');
  const [addWeeks, setAddWeeks] = useState('0');
  const [addDays, setAddDays] = useState('45');

  const [weekendDays, setWeekendDays] = useState<number[]>([0, 6]);
  const [holidaysText, setHolidaysText] = useState('2026-01-01\n2026-05-25');
  const [includeEndDate, setIncludeEndDate] = useState(true);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      const m = txt.match(/\d{4}-\d{2}-\d{2}/);
      if (m && (mode === 'date-add' || mode === 'week-number')) {
        setStartDate(m[0]);
      }
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile, mode]);

  const dateAddState = useMemo(() => {
    if (mode !== 'date-add') return null;
    try {
      return {
        error: null,
        res: addSubtractDate(startDate, addOp, {
          years: Number(addYears || 0),
          months: Number(addMonths || 0),
          weeks: Number(addWeeks || 0),
          days: Number(addDays || 0)
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid date input.', res: null };
    }
  }, [mode, startDate, addOp, addYears, addMonths, addWeeks, addDays]);

  const ageState = useMemo(() => {
    if (mode !== 'age') return null;
    try {
      return { error: null, res: calculateAge(birthDate, asOfDate) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid date input.', res: null };
    }
  }, [mode, birthDate, asOfDate]);

  const diffState = useMemo(() => {
    if (mode !== 'date-diff') return null;
    try {
      return { error: null, res: calculateDateDifference(startDate, endDate) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid date range.', res: null };
    }
  }, [mode, startDate, endDate]);

  const workState = useMemo(() => {
    if (mode !== 'working-days') return null;
    try {
      const holidays = holidaysText.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
      return {
        error: null,
        res: calculateWorkingDays(startDate, endDate, { weekendDays, holidays, includeEndDate })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid working days input.', res: null };
    }
  }, [mode, startDate, endDate, weekendDays, holidaysText, includeEndDate]);

  const weekState = useMemo(() => {
    if (mode !== 'week-number') return null;
    try {
      return { error: null, res: getIsoWeekInfo(startDate) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid date.', res: null };
    }
  }, [mode, startDate]);

  const { statusText, copyPayload, exportSpec } = useMemo(() => {
    let status = 'Ready';
    let copy = '';
    let exp: ExportSpec | null = null;
    if (dateAddState?.res) {
      status = `${dateAddState.res.resultDate} (${dateAddState.res.weekday})`;
      copy = dateAddState.res.resultDate;
      exp = { content: JSON.stringify(dateAddState.res, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    } else if (ageState?.res) {
      const r = ageState.res;
      status = `${r.years}y ${r.months}m ${r.days}d (${r.totalDays} days)`;
      copy = `${r.years} years, ${r.months} months, ${r.days} days`;
      exp = { content: JSON.stringify(r, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    } else if (diffState?.res) {
      const r = diffState.res;
      status = `${r.totalDays} days (${r.years}y ${r.months}m ${r.days}d)`;
      copy = `${r.totalDays} days`;
      exp = { content: JSON.stringify(r, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    } else if (workState?.res) {
      const r = workState.res;
      status = `${r.workingDays} working days of ${r.totalCalendarDays} calendar days`;
      copy = String(r.workingDays);
      exp = { content: JSON.stringify(r, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    } else if (weekState?.res) {
      const r = weekState.res;
      status = `${r.isoYear}-W${String(r.isoWeek).padStart(2, '0')} · Day ${r.dayOfYear}/${r.daysInYear}`;
      copy = `${r.isoYear}-W${String(r.isoWeek).padStart(2, '0')}`;
      exp = { content: JSON.stringify(r, null, 2), filename: `${tool.slug}.json`, mime: 'application/json;charset=utf-8' };
    }
    return { statusText: status, copyPayload: copy, exportSpec: exp };
  }, [dateAddState, ageState, diffState, workState, weekState, tool.slug]);

  useM54ShellSync(statusText, copyPayload, exportSpec);
  const activeError = dateAddState?.error || ageState?.error || diffState?.error || workState?.error || weekState?.error;

  const toggleWeekendDay = (day: number) => {
    setWeekendDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {mode === 'date-add' && (
        <>
          <div className="p-4 sm:p-5 jk-surface space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="m54-start-date" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Start Date
                </label>
                <input
                  id="m54-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="jk-input font-mono-jk font-bold"
                />
              </div>
              <div className="space-y-1.5">
                <span className="block font-mono-jk text-xs font-extrabold uppercase">Operation</span>
                <div className="flex gap-2">
                  {(['add', 'subtract'] as const).map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => setAddOp(op)}
                      className={`flex-1 py-2 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${
                        addOp === op ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                      }`}
                      style={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      {op === 'add' ? '+ Add' : '− Subtract'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { id: 'm54-add-years', label: 'Years', val: addYears, set: setAddYears },
                { id: 'm54-add-months', label: 'Months', val: addMonths, set: setAddMonths },
                { id: 'm54-add-weeks', label: 'Weeks', val: addWeeks, set: setAddWeeks },
                { id: 'm54-add-days', label: 'Days', val: addDays, set: setAddDays }
              ].map((f) => (
                <div key={f.id} className="space-y-1">
                  <label htmlFor={f.id} className="block font-mono-jk text-xs font-bold uppercase">
                    {f.label}
                  </label>
                  <input
                    id={f.id}
                    type="number"
                    min="0"
                    value={f.val}
                    onChange={(e) => f.set(e.target.value)}
                    className="jk-input font-mono-jk font-bold"
                  />
                </div>
              ))}
            </div>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            <div className="font-mono-jk text-xs font-extrabold uppercase">Resulting Date</div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono-jk mt-1">
              {dateAddState?.res ? `${dateAddState.res.resultDate} · ${dateAddState.res.weekday}` : '—'}
            </div>
            {dateAddState?.res && (
              <div className="mt-2 font-mono-jk text-xs font-bold flex flex-wrap gap-3">
                <span>ISO Week: {dateAddState.res.isoYear}-W{String(dateAddState.res.isoWeek).padStart(2, '0')}</span>
                <span>Day of Year: {dateAddState.res.dayOfYear}</span>
                <span>Net Offset: {dateAddState.res.totalDaysOffset >= 0 ? `+${dateAddState.res.totalDaysOffset}` : dateAddState.res.totalDaysOffset} days</span>
              </div>
            )}
          </div>
        </>
      )}

      {mode === 'age' && (
        <>
          <div className="p-4 sm:p-5 jk-surface grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="m54-birth-date" className="block font-mono-jk text-xs font-extrabold uppercase">
                Date of Birth
              </label>
              <input
                id="m54-birth-date"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m54-asof-date" className="block font-mono-jk text-xs font-extrabold uppercase">
                Age As Of Date
              </label>
              <input
                id="m54-asof-date"
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            <div className="font-mono-jk text-xs font-extrabold uppercase">Exact Chronological Age</div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono-jk mt-1">
              {ageState?.res
                ? `${ageState.res.years} years, ${ageState.res.months} months, ${ageState.res.days} days`
                : '—'}
            </div>
            {ageState?.res && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                {[
                  { label: 'Total Days', value: ageState.res.totalDays.toLocaleString() },
                  { label: 'Total Weeks', value: ageState.res.totalWeeks.toLocaleString() },
                  { label: 'Born On', value: ageState.res.birthWeekday },
                  { label: 'Next Birthday', value: `${ageState.res.daysUntilNextBirthday} days` }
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

      {(mode === 'date-diff' || mode === 'working-days') && (
        <>
          <div className="p-4 sm:p-5 jk-surface space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="m54-range-start" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Start Date
                </label>
                <input
                  id="m54-range-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="jk-input font-mono-jk font-bold"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="m54-range-end" className="block font-mono-jk text-xs font-extrabold uppercase">
                  End Date
                </label>
                <input
                  id="m54-range-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="jk-input font-mono-jk font-bold"
                />
              </div>
            </div>

            {mode === 'working-days' && (
              <div className="space-y-3 pt-2 border-t border-[var(--line)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="block font-mono-jk text-xs font-extrabold uppercase mb-1.5">
                      Weekend Days
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAY_TOGGLES.map((d) => {
                        const active = weekendDays.includes(d.day);
                        return (
                          <button
                            key={d.day}
                            type="button"
                            onClick={() => toggleWeekendDay(d.day)}
                            aria-pressed={active}
                            className={`px-2.5 py-1 text-xs font-mono-jk font-bold jk-tactile-sm cursor-pointer ${
                              active ? 'bg-[var(--accent-orange)] text-[#111111]' : 'bg-[var(--surface)]'
                            }`}
                            style={{ borderRadius: 'var(--radius-sm)' }}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeEndDate}
                      onChange={(e) => setIncludeEndDate(e.target.checked)}
                    />
                    <span>Include end date</span>
                  </label>
                </div>

                <div className="space-y-1">
                  <label htmlFor="m54-holidays" className="block font-mono-jk text-xs font-extrabold uppercase">
                    Excluded Holidays (YYYY-MM-DD, one per line or comma-separated)
                  </label>
                  <textarea
                    id="m54-holidays"
                    rows={3}
                    value={holidaysText}
                    onChange={(e) => setHolidaysText(e.target.value)}
                    className="jk-input font-mono-jk text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            {mode === 'date-diff' && (
              <>
                <div className="font-mono-jk text-xs font-extrabold uppercase">Calendar Span</div>
                <div className="text-2xl sm:text-3xl font-extrabold font-mono-jk mt-1">
                  {diffState?.res
                    ? `${diffState.res.totalDays.toLocaleString()} days (${diffState.res.years}y ${diffState.res.months}m ${diffState.res.days}d)`
                    : '—'}
                </div>
                {diffState?.res && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                    {[
                      { label: 'Weeks', value: `${diffState.res.totalWeeks}w ${diffState.res.remainderDays}d` },
                      { label: 'Weekdays', value: diffState.res.weekdaysCount.toLocaleString() },
                      { label: 'Weekend Days', value: diffState.res.weekendDaysCount.toLocaleString() },
                      { label: 'Hours', value: diffState.res.totalHours.toLocaleString() }
                    ].map((c) => (
                      <div key={c.label} className="p-2.5 bg-[var(--surface)] text-[var(--ink)] jk-surface">
                        <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">{c.label}</div>
                        <div className="font-mono-jk text-sm font-extrabold">{c.value}</div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {mode === 'working-days' && (
              <>
                <div className="font-mono-jk text-xs font-extrabold uppercase">Business / Working Days</div>
                <div className="text-2xl sm:text-3xl font-extrabold font-mono-jk mt-1">
                  {workState?.res ? `${workState.res.workingDays.toLocaleString()} working days` : '—'}
                </div>
                {workState?.res && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                    {[
                      { label: 'Calendar Days', value: workState.res.totalCalendarDays.toLocaleString() },
                      { label: 'Weekend Days', value: workState.res.weekendDays.toLocaleString() },
                      { label: 'Holidays Excluded', value: String(workState.res.holidayDaysExcluded) },
                      { label: 'Matched Holidays', value: workState.res.matchedHolidays.join(', ') || 'None' }
                    ].map((c) => (
                      <div key={c.label} className="p-2.5 bg-[var(--surface)] text-[var(--ink)] jk-surface">
                        <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">{c.label}</div>
                        <div className="font-mono-jk text-sm font-extrabold truncate">{c.value}</div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {mode === 'week-number' && (
        <>
          <div className="p-4 sm:p-5 jk-surface flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[200px] space-y-1.5">
              <label htmlFor="m54-week-date" className="block font-mono-jk text-xs font-extrabold uppercase">
                Select Date
              </label>
              <input
                id="m54-week-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <button
              type="button"
              onClick={() => setStartDate(new Date().toISOString().slice(0, 10))}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Today</span>
            </button>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            <div className="font-mono-jk text-xs font-extrabold uppercase">ISO-8601 Week Number</div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono-jk mt-1">
              {weekState?.res
                ? `Week ${weekState.res.isoWeek} (${weekState.res.isoYear}-W${String(weekState.res.isoWeek).padStart(2, '0')})`
                : '—'}
            </div>
            {weekState?.res && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                {[
                  { label: 'Week Span (Mon–Sun)', value: `${weekState.res.weekStart} → ${weekState.res.weekEnd}` },
                  { label: 'Day of Year', value: `${weekState.res.dayOfYear} / ${weekState.res.daysInYear}` },
                  { label: 'Quarter & Weekday', value: `Q${weekState.res.quarter} · ${weekState.res.weekdayName}` },
                  { label: 'Weeks in ISO Year', value: `${weekState.res.weeksInIsoYear} weeks (${weekState.res.leapYear ? 'Leap' : 'Common'})` }
                ].map((c) => (
                  <div key={c.label} className="p-2.5 bg-[var(--surface)] text-[var(--ink)] jk-surface">
                    <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">{c.label}</div>
                    <div className="font-mono-jk text-xs font-extrabold">{c.value}</div>
                  </div>
                ))}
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
