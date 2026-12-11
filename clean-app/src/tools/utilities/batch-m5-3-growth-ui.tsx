import { useEffect, useMemo, useState } from 'react';
import {
  calculateCompoundInterest,
  calculateSavingsGoal,
  calculateSip,
  formatMoney,
  scheduleToCsv,
  type CompoundingFrequency
} from '../../engines/finance-calculators';
import { ErrorAlert, ScheduleTableCard, StatCard, type ToolResultMeta } from './batch-m5-3-schedule';

export type GrowthMode = 'compound-interest' | 'sip' | 'savings-goal';

export interface GrowthPanelProps {
  mode: GrowthMode;
  slug: string;
  currencySymbol: string;
  seededNumber?: string | null;
  onResultMeta: (meta: ToolResultMeta) => void;
}

export function BatchM53GrowthPanel({
  mode,
  slug,
  currencySymbol,
  seededNumber,
  onResultMeta
}: GrowthPanelProps) {
  const [principal, setPrincipal] = useState<string>('10000');
  const [rate, setRate] = useState<string>('8');
  const [years, setYears] = useState<string>('10');
  const [compFreq, setCompFreq] = useState<CompoundingFrequency>('monthly');
  const [monthlyContrib, setMonthlyContrib] = useState<string>('200');

  const [sipMonthly, setSipMonthly] = useState<string>('5000');
  const [sipReturn, setSipReturn] = useState<string>('12');
  const [sipYears, setSipYears] = useState<string>('15');
  const [sipStepUp, setSipStepUp] = useState<string>('0');

  const [goalTarget, setGoalTarget] = useState<string>('50000');
  const [goalCurrent, setGoalCurrent] = useState<string>('5000');
  const [goalApy, setGoalApy] = useState<string>('4.5');
  const [goalTime, setGoalTime] = useState<string>('36');
  const [goalUnit, setGoalUnit] = useState<'months' | 'years'>('months');

  useEffect(() => {
    if (!seededNumber) return;
    if (mode === 'compound-interest') setPrincipal(seededNumber);
    else if (mode === 'sip') setSipMonthly(seededNumber);
    else if (mode === 'savings-goal') setGoalTarget(seededNumber);
  }, [seededNumber, mode]);

  const compoundState = useMemo(() => {
    if (mode !== 'compound-interest') return null;
    try {
      return {
        error: null,
        result: calculateCompoundInterest({
          principal: Number(principal),
          annualRatePercent: Number(rate),
          years: Number(years),
          frequency: compFreq,
          monthlyContribution: Number(monthlyContrib) || 0
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid inputs.', result: null };
    }
  }, [mode, principal, rate, years, compFreq, monthlyContrib]);

  const sipState = useMemo(() => {
    if (mode !== 'sip') return null;
    try {
      return {
        error: null,
        result: calculateSip({
          monthlyInvestment: Number(sipMonthly),
          annualReturnPercent: Number(sipReturn),
          years: Number(sipYears),
          annualStepUpPercent: Number(sipStepUp) || 0
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid SIP inputs.', result: null };
    }
  }, [mode, sipMonthly, sipReturn, sipYears, sipStepUp]);

  const goalState = useMemo(() => {
    if (mode !== 'savings-goal') return null;
    try {
      const m = goalUnit === 'years' ? Number(goalTime) * 12 : Number(goalTime);
      return {
        error: null,
        result: calculateSavingsGoal({
          targetAmount: Number(goalTarget),
          currentSavings: Number(goalCurrent) || 0,
          annualReturnPercent: Number(goalApy),
          months: m
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid savings goal inputs.', result: null };
    }
  }, [mode, goalTarget, goalCurrent, goalApy, goalTime, goalUnit]);

  useEffect(() => {
    if (mode === 'compound-interest' && compoundState) {
      if (compoundState.error) onResultMeta({ statusText: compoundState.error, copyPayload: '', exportData: null });
      else if (compoundState.result) {
        const res = compoundState.result;
        const txt = `Final: ${formatMoney(res.finalBalance, currencySymbol)} · Interest: ${formatMoney(res.totalInterest, currencySymbol)} · APY: ${res.effectiveAnnualRatePercent}%`;
        onResultMeta({
          statusText: txt,
          copyPayload: txt,
          exportData: { content: scheduleToCsv(res.yearlySchedule), ext: 'csv', mime: 'text/csv;charset=utf-8' }
        });
      }
    } else if (mode === 'sip' && sipState) {
      if (sipState.error) onResultMeta({ statusText: sipState.error, copyPayload: '', exportData: null });
      else if (sipState.result) {
        const res = sipState.result;
        const txt = `Maturity: ${formatMoney(res.maturityValue, currencySymbol)} · Invested: ${formatMoney(res.totalInvested, currencySymbol)} · Gain: ${formatMoney(res.estimatedGain, currencySymbol)}`;
        onResultMeta({
          statusText: txt,
          copyPayload: txt,
          exportData: { content: scheduleToCsv(res.yearlySchedule), ext: 'csv', mime: 'text/csv;charset=utf-8' }
        });
      }
    } else if (mode === 'savings-goal' && goalState) {
      if (goalState.error) onResultMeta({ statusText: goalState.error, copyPayload: '', exportData: null });
      else if (goalState.result) {
        const res = goalState.result;
        const txt = `Monthly Deposit: ${formatMoney(res.requiredMonthlyDeposit, currencySymbol)} · Final: ${formatMoney(res.finalBalance, currencySymbol)}`;
        onResultMeta({
          statusText: txt,
          copyPayload: txt,
          exportData: { content: scheduleToCsv(res.monthlySchedule), ext: 'csv', mime: 'text/csv;charset=utf-8' }
        });
      }
    }
  }, [mode, compoundState, sipState, goalState, currencySymbol, onResultMeta]);

  if (mode === 'compound-interest') {
    const res = compoundState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-ci-principal" className="block font-mono-jk text-xs font-extrabold uppercase">Initial Principal ({currencySymbol})</label>
              <input id="m53-ci-principal" type="number" min={0} value={principal} onChange={(e) => setPrincipal(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-ci-contrib" className="block font-mono-jk text-xs font-extrabold uppercase">Monthly Deposit ({currencySymbol})</label>
              <input id="m53-ci-contrib" type="number" min={0} value={monthlyContrib} onChange={(e) => setMonthlyContrib(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-ci-rate" className="block font-mono-jk text-xs font-extrabold uppercase">Annual Rate (%)</label>
              <input id="m53-ci-rate" type="number" min={0} step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-ci-years" className="block font-mono-jk text-xs font-extrabold uppercase">Years</label>
              <input id="m53-ci-years" type="number" min={0.1} step="0.5" value={years} onChange={(e) => setYears(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-ci-freq" className="block font-mono-jk text-xs font-extrabold uppercase">Compounding</label>
              <select id="m53-ci-freq" value={compFreq} onChange={(e) => setCompFreq(e.target.value as CompoundingFrequency)} className="jk-select w-full">
                <option value="annually">Annually (1x)</option>
                <option value="semi-annually">Semi-Annually (2x)</option>
                <option value="quarterly">Quarterly (4x)</option>
                <option value="monthly">Monthly (12x)</option>
                <option value="daily">Daily (365x)</option>
                <option value="continuous">Continuous</option>
              </select>
            </div>
          </div>
          <ErrorAlert message={compoundState?.error} />
        </div>

        {res && (
          <>
            <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard label="Final Balance" value={formatMoney(res.finalBalance, currencySymbol)} sublabel={`APY: ${res.effectiveAnnualRatePercent}%`} accent="yellow" />
              <StatCard label="Total Contributed" value={formatMoney(res.totalContributions, currencySymbol)} />
              <StatCard label="Total Interest" value={formatMoney(res.totalInterest, currencySymbol)} accent="mint" />
              <StatCard label="Interest Share" value={`${((res.totalInterest / Math.max(1, res.finalBalance)) * 100).toFixed(1)}%`} sublabel="Of ending balance" />
            </div>
            <ScheduleTableCard
              title="Compound Growth Schedule"
              yearlyRows={res.yearlySchedule}
              monthlyRows={res.monthlySchedule}
              currencySymbol={currencySymbol}
              paymentLabel="Deposits"
              principalLabel="Deposits"
              interestLabel="Interest"
              filenameSlug={slug}
            />
          </>
        )}
      </div>
    );
  }

  if (mode === 'sip') {
    const res = sipState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-sip-monthly" className="block font-mono-jk text-xs font-extrabold uppercase">Monthly SIP ({currencySymbol})</label>
              <input id="m53-sip-monthly" type="number" min={1} value={sipMonthly} onChange={(e) => setSipMonthly(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-sip-return" className="block font-mono-jk text-xs font-extrabold uppercase">Expected Return (% p.a.)</label>
              <input id="m53-sip-return" type="number" min={0} step="0.5" value={sipReturn} onChange={(e) => setSipReturn(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-sip-years" className="block font-mono-jk text-xs font-extrabold uppercase">Duration (Years)</label>
              <input id="m53-sip-years" type="number" min={1} max={60} value={sipYears} onChange={(e) => setSipYears(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-sip-stepup" className="block font-mono-jk text-xs font-extrabold uppercase">Annual Step-Up (%)</label>
              <input id="m53-sip-stepup" type="number" min={0} max={100} value={sipStepUp} onChange={(e) => setSipStepUp(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
          </div>
          <ErrorAlert message={sipState?.error} />
        </div>

        {res && (
          <>
            <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard label="Maturity Value" value={formatMoney(res.maturityValue, currencySymbol)} sublabel={`Final monthly SIP: ${formatMoney(res.finalMonthlySip, currencySymbol)}`} accent="yellow" />
              <StatCard label="Total Invested" value={formatMoney(res.totalInvested, currencySymbol)} />
              <StatCard label="Estimated Wealth Gain" value={formatMoney(res.estimatedGain, currencySymbol)} accent="mint" />
              <StatCard label="Absolute Return" value={`${res.absoluteReturnPercent}%`} sublabel={`Over ${sipYears} years`} />
            </div>
            <ScheduleTableCard
              title="SIP Wealth Projection Schedule"
              yearlyRows={res.yearlySchedule}
              monthlyRows={res.monthlySchedule}
              currencySymbol={currencySymbol}
              paymentLabel="Invested"
              principalLabel="Invested"
              interestLabel="Returns"
              filenameSlug={slug}
            />
          </>
        )}
      </div>
    );
  }

  const res = goalState?.result;
  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 jk-surface space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="m53-goal-target" className="block font-mono-jk text-xs font-extrabold uppercase">Savings Goal ({currencySymbol})</label>
            <input id="m53-goal-target" type="number" min={1} value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} className="jk-input font-mono-jk font-bold" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="m53-goal-current" className="block font-mono-jk text-xs font-extrabold uppercase">Current Savings ({currencySymbol})</label>
            <input id="m53-goal-current" type="number" min={0} value={goalCurrent} onChange={(e) => setGoalCurrent(e.target.value)} className="jk-input font-mono-jk font-bold" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="m53-goal-apy" className="block font-mono-jk text-xs font-extrabold uppercase">Annual Yield (APY %)</label>
            <input id="m53-goal-apy" type="number" min={0} step="0.1" value={goalApy} onChange={(e) => setGoalApy(e.target.value)} className="jk-input font-mono-jk font-bold" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="m53-goal-time" className="block font-mono-jk text-xs font-extrabold uppercase">Timeframe</label>
            <div className="flex gap-2">
              <input id="m53-goal-time" type="number" min={1} value={goalTime} onChange={(e) => setGoalTime(e.target.value)} className="jk-input font-mono-jk font-bold" />
              <select aria-label="Timeframe unit" value={goalUnit} onChange={(e) => setGoalUnit(e.target.value as 'months' | 'years')} className="jk-select">
                <option value="months">Months</option>
                <option value="years">Years</option>
              </select>
            </div>
          </div>
        </div>
        <ErrorAlert message={goalState?.error} />
      </div>

      {res && (
        <>
          <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              label="Required Monthly Deposit"
              value={formatMoney(res.requiredMonthlyDeposit, currencySymbol)}
              sublabel={res.alreadyFunded ? 'Current savings already reach goal!' : `${formatMoney(res.requiredWeeklyDeposit, currencySymbol)} / week`}
              accent="yellow"
            />
            <StatCard label="Total Principal" value={formatMoney(res.totalPrincipalContributed, currencySymbol)} />
            <StatCard label="Interest Earned" value={formatMoney(res.totalInterestEarned, currencySymbol)} accent="mint" />
            <StatCard label="Projected Balance" value={formatMoney(res.finalBalance, currencySymbol)} />
          </div>
          <ScheduleTableCard
            title="Savings Goal Progress Schedule"
            yearlyRows={res.yearlySchedule}
            monthlyRows={res.monthlySchedule}
            currencySymbol={currencySymbol}
            paymentLabel="Deposit"
            principalLabel="Deposit"
            interestLabel="Interest"
            filenameSlug={slug}
          />
        </>
      )}
    </div>
  );
}
