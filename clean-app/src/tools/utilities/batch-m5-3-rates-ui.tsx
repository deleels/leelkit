import { useEffect, useMemo, useState } from 'react';
import {
  calculateCagr,
  calculateInflation,
  calculateRuleOf72,
  calculateSimpleInterest,
  formatMoney,
  scheduleToCsv
} from '../../engines/finance-calculators';
import { ErrorAlert, ScheduleTableCard, StatCard, type ToolResultMeta } from './batch-m5-3-schedule';

export type RatesMode = 'simple-interest' | 'cagr' | 'inflation' | 'rule-of-72';

export interface RatesPanelProps {
  mode: RatesMode;
  slug: string;
  currencySymbol: string;
  seededNumber?: string | null;
  onResultMeta: (meta: ToolResultMeta) => void;
}

export function BatchM53RatesPanel({
  mode,
  slug,
  currencySymbol,
  seededNumber,
  onResultMeta
}: RatesPanelProps) {
  const [principal, setPrincipal] = useState<string>('10000');
  const [rate, setRate] = useState<string>('8');
  const [years, setYears] = useState<string>('5');
  const [simpleTimeUnit, setSimpleTimeUnit] = useState<'years' | 'months' | 'days'>('years');

  const [cagrStart, setCagrStart] = useState<string>('10000');
  const [cagrEnd, setCagrEnd] = useState<string>('25937');
  const [cagrYears, setCagrYears] = useState<string>('10');

  const [infAmount, setInfAmount] = useState<string>('1000');
  const [infRate, setInfRate] = useState<string>('3.5');
  const [infYears, setInfYears] = useState<string>('20');
  const [infDir, setInfDir] = useState<'future-cost' | 'purchasing-power'>('future-cost');

  const [r72Rate, setR72Rate] = useState<string>('8');
  const [r72Principal, setR72Principal] = useState<string>('10000');
  const [r72SolveFor, setR72SolveFor] = useState<'years' | 'rate'>('years');
  const [r72TargetYears, setR72TargetYears] = useState<string>('9');

  useEffect(() => {
    if (!seededNumber) return;
    if (mode === 'simple-interest') setPrincipal(seededNumber);
    else if (mode === 'cagr') setCagrStart(seededNumber);
    else if (mode === 'inflation') setInfAmount(seededNumber);
    else if (mode === 'rule-of-72') setR72Rate(seededNumber);
  }, [seededNumber, mode]);

  const simpleState = useMemo(() => {
    if (mode !== 'simple-interest') return null;
    try {
      const tRaw = Number(years);
      const tYears =
        simpleTimeUnit === 'months' ? tRaw / 12 : simpleTimeUnit === 'days' ? tRaw / 365 : tRaw;
      return {
        error: null,
        result: calculateSimpleInterest({
          principal: Number(principal),
          annualRatePercent: Number(rate),
          years: tYears
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid inputs.', result: null };
    }
  }, [mode, principal, rate, years, simpleTimeUnit]);

  const cagrState = useMemo(() => {
    if (mode !== 'cagr') return null;
    try {
      return {
        error: null,
        result: calculateCagr({
          startValue: Number(cagrStart),
          endValue: Number(cagrEnd),
          years: Number(cagrYears)
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid CAGR inputs.', result: null };
    }
  }, [mode, cagrStart, cagrEnd, cagrYears]);

  const inflationState = useMemo(() => {
    if (mode !== 'inflation') return null;
    try {
      return {
        error: null,
        result: calculateInflation({
          amount: Number(infAmount),
          annualInflationPercent: Number(infRate),
          years: Number(infYears),
          direction: infDir
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid inflation inputs.', result: null };
    }
  }, [mode, infAmount, infRate, infYears, infDir]);

  const r72State = useMemo(() => {
    if (mode !== 'rule-of-72') return null;
    try {
      return {
        error: null,
        result: calculateRuleOf72({
          annualRatePercent: Number(r72Rate),
          principal: Number(r72Principal) || 10000,
          solveFor: r72SolveFor,
          targetYears: Number(r72TargetYears)
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid Rule of 72 inputs.', result: null };
    }
  }, [mode, r72Rate, r72Principal, r72SolveFor, r72TargetYears]);

  useEffect(() => {
    if (mode === 'simple-interest' && simpleState) {
      if (simpleState.error) onResultMeta({ statusText: simpleState.error, copyPayload: '', exportData: null });
      else if (simpleState.result) {
        const res = simpleState.result;
        const txt = `Total: ${formatMoney(res.totalAmount, currencySymbol)} · Interest: ${formatMoney(res.totalInterest, currencySymbol)}`;
        onResultMeta({
          statusText: txt,
          copyPayload: txt,
          exportData: { content: scheduleToCsv(res.yearlySchedule), ext: 'csv', mime: 'text/csv;charset=utf-8' }
        });
      }
    } else if (mode === 'cagr' && cagrState) {
      if (cagrState.error) onResultMeta({ statusText: cagrState.error, copyPayload: '', exportData: null });
      else if (cagrState.result) {
        const res = cagrState.result;
        const txt = `CAGR: ${res.cagrPercent}% · Total Growth: ${res.totalGrowthPercent}%`;
        onResultMeta({
          statusText: txt,
          copyPayload: txt,
          exportData: { content: scheduleToCsv(res.yearlySchedule), ext: 'csv', mime: 'text/csv;charset=utf-8' }
        });
      }
    } else if (mode === 'inflation' && inflationState) {
      if (inflationState.error) onResultMeta({ statusText: inflationState.error, copyPayload: '', exportData: null });
      else if (inflationState.result) {
        const res = inflationState.result;
        const txt = `Adjusted: ${formatMoney(res.adjustedAmount, currencySymbol)} · Cumulative Inflation: ${res.cumulativeInflationPercent}%`;
        onResultMeta({
          statusText: txt,
          copyPayload: txt,
          exportData: { content: scheduleToCsv(res.yearlySchedule), ext: 'csv', mime: 'text/csv;charset=utf-8' }
        });
      }
    } else if (mode === 'rule-of-72' && r72State) {
      if (r72State.error) onResultMeta({ statusText: r72State.error, copyPayload: '', exportData: null });
      else if (r72State.result) {
        const res = r72State.result;
        const txt =
          r72SolveFor === 'rate'
            ? `Required Return: ${res.requiredRateExact}% (Rule of 72: ${res.requiredRateRule72}%)`
            : `Rule of 72: ${res.rule72Years} yrs (Exact: ${res.exactDoublingYears} yrs)`;
        onResultMeta({
          statusText: txt,
          copyPayload: txt,
          exportData: { content: scheduleToCsv(res.yearlySchedule), ext: 'csv', mime: 'text/csv;charset=utf-8' }
        });
      }
    }
  }, [mode, simpleState, cagrState, inflationState, r72State, r72SolveFor, currencySymbol, onResultMeta]);

  if (mode === 'simple-interest') {
    const res = simpleState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-si-principal" className="block font-mono-jk text-xs font-extrabold uppercase">Principal ({currencySymbol})</label>
              <input id="m53-si-principal" type="number" min={1} value={principal} onChange={(e) => setPrincipal(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-si-rate" className="block font-mono-jk text-xs font-extrabold uppercase">Annual Interest Rate (%)</label>
              <input id="m53-si-rate" type="number" min={0} step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-si-time" className="block font-mono-jk text-xs font-extrabold uppercase">Time Period</label>
              <div className="flex gap-2">
                <input id="m53-si-time" type="number" min={1} value={years} onChange={(e) => setYears(e.target.value)} className="jk-input font-mono-jk font-bold" />
                <select aria-label="Time unit" value={simpleTimeUnit} onChange={(e) => setSimpleTimeUnit(e.target.value as 'years' | 'months' | 'days')} className="jk-select">
                  <option value="years">Years</option>
                  <option value="months">Months</option>
                  <option value="days">Days</option>
                </select>
              </div>
            </div>
          </div>
          <ErrorAlert message={simpleState?.error} />
        </div>

        {res && (
          <>
            <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard label="Total Interest (P·R·T)" value={formatMoney(res.totalInterest, currencySymbol)} accent="yellow" />
              <StatCard label="Total Maturity Amount" value={formatMoney(res.totalAmount, currencySymbol)} accent="mint" />
              <StatCard label="Monthly Interest" value={formatMoney(res.monthlyInterest, currencySymbol)} />
              <StatCard label="Daily Interest" value={formatMoney(res.dailyInterest, currencySymbol)} />
            </div>
            <ScheduleTableCard title="Simple Interest Yearly Breakdown" yearlyRows={res.yearlySchedule} currencySymbol={currencySymbol} filenameSlug={slug} />
          </>
        )}
      </div>
    );
  }

  if (mode === 'cagr') {
    const res = cagrState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-cagr-start" className="block font-mono-jk text-xs font-extrabold uppercase">Beginning Value ({currencySymbol})</label>
              <input id="m53-cagr-start" type="number" min={0.01} value={cagrStart} onChange={(e) => setCagrStart(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-cagr-end" className="block font-mono-jk text-xs font-extrabold uppercase">Ending Value ({currencySymbol})</label>
              <input id="m53-cagr-end" type="number" min={0.01} value={cagrEnd} onChange={(e) => setCagrEnd(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-cagr-years" className="block font-mono-jk text-xs font-extrabold uppercase">Number of Years</label>
              <input id="m53-cagr-years" type="number" min={0.1} step="0.5" value={cagrYears} onChange={(e) => setCagrYears(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
          </div>
          <ErrorAlert message={cagrState?.error} />
        </div>

        {res && (
          <>
            <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard label="CAGR" value={`${res.cagrPercent}%`} sublabel="Annualized growth rate" accent="yellow" />
              <StatCard label="Total Growth" value={`${res.totalGrowthPercent}%`} />
              <StatCard label="Absolute Gain" value={formatMoney(res.absoluteGain, currencySymbol)} accent="mint" />
              <StatCard label="Doubling Time" value={res.doublingYears !== null ? `${res.doublingYears} yrs` : '—'} sublabel="At this CAGR" />
            </div>
            <ScheduleTableCard title="Smoothed CAGR Yearly Trajectory" yearlyRows={res.yearlySchedule} currencySymbol={currencySymbol} interestLabel="Annual Growth" filenameSlug={slug} />
          </>
        )}
      </div>
    );
  }

  if (mode === 'inflation') {
    const res = inflationState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {([
              { id: 'future-cost', label: 'Future Cost Equivalent' },
              { id: 'purchasing-power', label: 'Purchasing Power Erosion' }
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setInfDir(opt.id)}
                className={`px-3 py-1.5 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${
                  infDir === opt.id ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)] text-[var(--ink)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-inf-amount" className="block font-mono-jk text-xs font-extrabold uppercase">Amount Today ({currencySymbol})</label>
              <input id="m53-inf-amount" type="number" min={1} value={infAmount} onChange={(e) => setInfAmount(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-inf-rate" className="block font-mono-jk text-xs font-extrabold uppercase">Annual Inflation Rate (%)</label>
              <input id="m53-inf-rate" type="number" step="0.1" value={infRate} onChange={(e) => setInfRate(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-inf-years" className="block font-mono-jk text-xs font-extrabold uppercase">Years</label>
              <input id="m53-inf-years" type="number" min={1} max={150} value={infYears} onChange={(e) => setInfYears(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
          </div>
          <ErrorAlert message={inflationState?.error} />
        </div>

        {res && (
          <>
            <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard
                label={infDir === 'future-cost' ? 'Future Equivalent Cost' : 'Future Purchasing Power'}
                value={formatMoney(res.adjustedAmount, currencySymbol)}
                sublabel={`After ${infYears} years @ ${infRate}%`}
                accent="yellow"
              />
              <StatCard label="Purchasing Power" value={formatMoney(res.purchasingPowerOfOriginal, currencySymbol)} sublabel="In today's money" />
              <StatCard label="Cumulative Inflation" value={`${res.cumulativeInflationPercent}%`} accent="orange" />
              <StatCard label="Value Eroded" value={formatMoney(res.valueLost, currencySymbol)} />
            </div>
            <ScheduleTableCard title="Year-by-Year Inflation Impact" yearlyRows={res.yearlySchedule} currencySymbol={currencySymbol} interestLabel="Annual Delta" filenameSlug={slug} />
          </>
        )}
      </div>
    );
  }

  const r72 = r72State?.result;
  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 jk-surface space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'years', label: 'Find Years to Double' },
            { id: 'rate', label: 'Find Required Return Rate' }
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setR72SolveFor(opt.id)}
              className={`px-3 py-1.5 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${
                r72SolveFor === opt.id ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)] text-[var(--ink)]'
              }`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {r72SolveFor === 'years' ? (
            <div className="space-y-1.5">
              <label htmlFor="m53-r72-rate" className="block font-mono-jk text-xs font-extrabold uppercase">Annual Return Rate (%)</label>
              <input id="m53-r72-rate" type="number" min={0.1} step="0.5" value={r72Rate} onChange={(e) => setR72Rate(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="m53-r72-target-years" className="block font-mono-jk text-xs font-extrabold uppercase">Target Years to Double</label>
              <input id="m53-r72-target-years" type="number" min={0.5} step="0.5" value={r72TargetYears} onChange={(e) => setR72TargetYears(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="m53-r72-principal" className="block font-mono-jk text-xs font-extrabold uppercase">Sample Starting Amount ({currencySymbol})</label>
            <input id="m53-r72-principal" type="number" min={1} value={r72Principal} onChange={(e) => setR72Principal(e.target.value)} className="jk-input font-mono-jk font-bold" />
          </div>
        </div>
        <ErrorAlert message={r72State?.error} />
      </div>

      {r72 && (
        <>
          <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {r72SolveFor === 'rate' ? (
              <>
                <StatCard label="Rule of 72 Rate" value={`${r72.requiredRateRule72}%`} sublabel={`72 / ${r72TargetYears} years`} accent="yellow" />
                <StatCard label="Exact Compound Rate" value={`${r72.requiredRateExact}%`} sublabel="2^(1/t) - 1" accent="mint" />
                <StatCard label="Doubling Time" value={`${r72.exactDoublingYears} yrs`} />
                <StatCard label="Tripling Time" value={`${r72.exactTriplingYears} yrs`} />
              </>
            ) : (
              <>
                <StatCard label="Rule of 72 Estimate" value={`${r72.rule72Years} yrs`} sublabel={`72 / ${r72Rate}%`} accent="yellow" />
                <StatCard label="Exact Doubling Time" value={`${r72.exactDoublingYears} yrs`} sublabel={`Diff: ${r72.differenceYears} yrs`} accent="mint" />
                <StatCard label="Rule of 70 / 69.3" value={`${r72.rule70Years} / ${r72.rule693Years} yrs`} sublabel="Continuous approx" />
                <StatCard label="Exact Tripling Time" value={`${r72.exactTriplingYears} yrs`} sublabel="ln(3) / ln(1+r)" />
              </>
            )}
          </div>
          <ScheduleTableCard title="Doubling Growth Schedule" yearlyRows={r72.yearlySchedule} currencySymbol={currencySymbol} interestLabel="Annual Gain" filenameSlug={slug} />
        </>
      )}
    </div>
  );
}
