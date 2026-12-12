import { useEffect, useMemo, useState } from 'react';
import {
  calculateLoan,
  calculateMortgage,
  formatMoney,
  scheduleToCsv,
  type PaymentFrequency
} from '../../engines/finance-calculators';
import { ErrorAlert, ScheduleTableCard, StatCard, type ToolResultMeta } from './batch-m5-3-schedule';

export interface LoansPanelProps {
  mode: 'loan' | 'mortgage' | 'emi';
  slug: string;
  currencySymbol: string;
  seededNumber?: string | null;
  onResultMeta: (meta: ToolResultMeta) => void;
}

export function BatchM53LoansPanel({
  mode,
  slug,
  currencySymbol,
  seededNumber,
  onResultMeta
}: LoansPanelProps) {
  // Loan & EMI shared state
  const [principal, setPrincipal] = useState<string>(mode === 'emi' ? '500000' : '25000');
  const [rate, setRate] = useState<string>(mode === 'emi' ? '8.5' : '6.5');
  const [termValue, setTermValue] = useState<string>(mode === 'emi' ? '60' : '5');
  const [termUnit, setTermUnit] = useState<'years' | 'months'>(mode === 'emi' ? 'months' : 'years');
  const [frequency, setFrequency] = useState<PaymentFrequency>('monthly');
  const [extraPayment, setExtraPayment] = useState<string>('0');
  const [originationFee, setOriginationFee] = useState<string>('0');

  // Mortgage state
  const [homePrice, setHomePrice] = useState<string>('450000');
  const [downPaymentVal, setDownPaymentVal] = useState<string>('90000');
  const [downPaymentMode, setDownPaymentMode] = useState<'amount' | 'percent'>('amount');
  const [mortgageRate, setMortgageRate] = useState<string>('6.25');
  const [mortgageYears, setMortgageYears] = useState<string>('30');
  const [annualTax, setAnnualTax] = useState<string>('4800');
  const [annualInsurance, setAnnualInsurance] = useState<string>('1600');
  const [monthlyHoa, setMonthlyHoa] = useState<string>('0');
  const [pmiRate, setPmiRate] = useState<string>('0.5');
  const [mortgageExtra, setMortgageExtra] = useState<string>('0');

  useEffect(() => {
    if (mode === 'emi') {
      setPrincipal('500000');
      setRate('8.5');
      setTermValue('60');
      setTermUnit('months');
      setFrequency('monthly');
      setExtraPayment('0');
      setOriginationFee('0');
    } else if (mode === 'loan') {
      setPrincipal('25000');
      setRate('6.5');
      setTermValue('5');
      setTermUnit('years');
      setFrequency('monthly');
      setExtraPayment('0');
      setOriginationFee('0');
    } else {
      setHomePrice('450000');
      setDownPaymentVal('90000');
      setDownPaymentMode('amount');
      setMortgageRate('6.25');
      setMortgageYears('30');
      setAnnualTax('4800');
      setAnnualInsurance('1600');
      setMonthlyHoa('0');
      setPmiRate('0.5');
      setMortgageExtra('0');
    }
  }, [mode]);

  useEffect(() => {
    if (!seededNumber) return;
    if (mode === 'mortgage') setHomePrice(seededNumber);
    else setPrincipal(seededNumber);
  }, [seededNumber, mode]);

  const loanState = useMemo(() => {
    if (mode === 'mortgage') return null;
    try {
      const termNum = Number(termValue);
      const termMonths = termUnit === 'years' ? termNum * 12 : termNum;
      const res = calculateLoan({
        principal: Number(principal),
        annualRatePercent: Number(rate),
        termMonths,
        extraPayment: Number(extraPayment) || 0,
        frequency: mode === 'emi' ? 'monthly' : frequency,
        originationFee: mode === 'loan' ? Number(originationFee) || 0 : 0
      });
      return { error: null, result: res };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid loan parameters.', result: null };
    }
  }, [mode, principal, rate, termValue, termUnit, frequency, extraPayment, originationFee]);

  const mortgageState = useMemo(() => {
    if (mode !== 'mortgage') return null;
    try {
      const price = Number(homePrice);
      const rawDown = Number(downPaymentVal);
      const downAmount =
        downPaymentMode === 'percent' ? (price * rawDown) / 100 : rawDown;
      const res = calculateMortgage({
        homePrice: price,
        downPayment: downAmount,
        annualRatePercent: Number(mortgageRate),
        termYears: Number(mortgageYears),
        annualPropertyTax: Number(annualTax) || 0,
        annualInsurance: Number(annualInsurance) || 0,
        monthlyHoa: Number(monthlyHoa) || 0,
        pmiRatePercent: Number(pmiRate) || 0,
        extraMonthlyPayment: Number(mortgageExtra) || 0
      });
      return { error: null, result: res };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid mortgage parameters.', result: null };
    }
  }, [
    mode,
    homePrice,
    downPaymentVal,
    downPaymentMode,
    mortgageRate,
    mortgageYears,
    annualTax,
    annualInsurance,
    monthlyHoa,
    pmiRate,
    mortgageExtra
  ]);

  useEffect(() => {
    if (mode !== 'mortgage' && loanState) {
      if (loanState.error) {
        onResultMeta({ statusText: loanState.error, copyPayload: '', exportData: null });
      } else if (loanState.result) {
        const r = loanState.result;
        const label = mode === 'emi' ? 'EMI' : frequency === 'biweekly' ? 'Biweekly' : frequency === 'weekly' ? 'Weekly' : 'Monthly';
        const copyPayload = `${label}: ${formatMoney(r.periodicPayment, currencySymbol)} · Total Interest: ${formatMoney(r.totalInterest, currencySymbol)} · Total Cost: ${formatMoney(r.totalCost, currencySymbol)}`;
        onResultMeta({
          statusText: copyPayload,
          copyPayload,
          exportData: {
            content: scheduleToCsv(r.monthlySchedule),
            ext: 'csv',
            mime: 'text/csv;charset=utf-8'
          }
        });
      }
    } else if (mode === 'mortgage' && mortgageState) {
      if (mortgageState.error) {
        onResultMeta({ statusText: mortgageState.error, copyPayload: '', exportData: null });
      } else if (mortgageState.result) {
        const m = mortgageState.result;
        const copyPayload = `Total Monthly: ${formatMoney(m.totalMonthlyPayment, currencySymbol)} (P&I ${formatMoney(m.monthlyPrincipalAndInterest, currencySymbol)}) · Loan: ${formatMoney(m.loanAmount, currencySymbol)}`;
        onResultMeta({
          statusText: copyPayload,
          copyPayload,
          exportData: {
            content: scheduleToCsv(m.monthlySchedule),
            ext: 'csv',
            mime: 'text/csv;charset=utf-8'
          }
        });
      }
    }
  }, [mode, loanState, mortgageState, frequency, currencySymbol, onResultMeta]);

  if (mode === 'mortgage') {
    const m = mortgageState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono-jk text-[11px] font-bold uppercase text-[var(--ink-muted)] me-1">
              Presets:
            </span>
            {[
              { label: '30Y Fixed $450k', price: 450000, down: 90000, rate: 6.25, years: 30 },
              { label: '15Y Fixed $450k', price: 450000, down: 90000, rate: 5.5, years: 15 },
              { label: 'Starter $280k (10% down)', price: 280000, down: 28000, rate: 6.5, years: 30 }
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setHomePrice(String(p.price));
                  setDownPaymentMode('amount');
                  setDownPaymentVal(String(p.down));
                  setMortgageRate(String(p.rate));
                  setMortgageYears(String(p.years));
                }}
                className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-home-price" className="block font-mono-jk text-xs font-extrabold uppercase">
                Home Price ({currencySymbol})
              </label>
              <input
                id="m53-home-price"
                type="number"
                min={1}
                value={homePrice}
                onChange={(e) => setHomePrice(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <label htmlFor="m53-down-payment" className="font-mono-jk text-xs font-extrabold uppercase">
                  Down Payment
                </label>
                <div className="inline-flex gap-1">
                  {(['amount', 'percent'] as const).map((dm) => (
                    <button
                      key={dm}
                      type="button"
                      onClick={() => setDownPaymentMode(dm)}
                      className={`px-1.5 py-0.5 text-[10px] font-mono-jk font-extrabold border border-[var(--line)] rounded cursor-pointer ${
                        downPaymentMode === dm ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {dm === 'amount' ? currencySymbol : '%'}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="m53-down-payment"
                type="number"
                min={0}
                value={downPaymentVal}
                onChange={(e) => setDownPaymentVal(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="m53-mortgage-rate" className="block font-mono-jk text-xs font-extrabold uppercase">
                Interest Rate (% APR)
              </label>
              <input
                id="m53-mortgage-rate"
                type="number"
                min={0}
                step="0.05"
                value={mortgageRate}
                onChange={(e) => setMortgageRate(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="m53-mortgage-years" className="block font-mono-jk text-xs font-extrabold uppercase">
                Loan Term (Years)
              </label>
              <input
                id="m53-mortgage-years"
                type="number"
                min={1}
                max={50}
                value={mortgageYears}
                onChange={(e) => setMortgageYears(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="m53-property-tax" className="block font-mono-jk text-xs font-extrabold uppercase">
                Property Tax / Year
              </label>
              <input
                id="m53-property-tax"
                type="number"
                min={0}
                value={annualTax}
                onChange={(e) => setAnnualTax(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="m53-home-insurance" className="block font-mono-jk text-xs font-extrabold uppercase">
                Home Insurance / Year
              </label>
              <input
                id="m53-home-insurance"
                type="number"
                min={0}
                value={annualInsurance}
                onChange={(e) => setAnnualInsurance(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="m53-hoa" className="block font-mono-jk text-xs font-extrabold uppercase">
                HOA Fee / Month
              </label>
              <input
                id="m53-hoa"
                type="number"
                min={0}
                value={monthlyHoa}
                onChange={(e) => setMonthlyHoa(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="m53-mortgage-extra" className="block font-mono-jk text-xs font-extrabold uppercase">
                Extra Monthly Principal
              </label>
              <input
                id="m53-mortgage-extra"
                type="number"
                min={0}
                value={mortgageExtra}
                onChange={(e) => setMortgageExtra(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
          </div>

          <ErrorAlert message={mortgageState?.error} />
        </div>

        {m && (
          <>
            <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard
                label="Total Monthly (PITI)"
                value={formatMoney(m.totalMonthlyPayment, currencySymbol)}
                sublabel={`P&I: ${formatMoney(m.monthlyPrincipalAndInterest, currencySymbol)}`}
                accent="yellow"
              />
              <StatCard
                label="Loan Amount"
                value={formatMoney(m.loanAmount, currencySymbol)}
                sublabel={`Down: ${m.downPaymentPercent.toFixed(1)}% · LTV ${m.ltvPercent.toFixed(1)}%`}
              />
              <StatCard
                label="Total Interest"
                value={formatMoney(m.totalInterest, currencySymbol)}
                sublabel={`Payoff in ${m.monthsToPayoff} months`}
              />
              <StatCard
                label="Monthly Escrow + PMI"
                value={formatMoney(
                  m.monthlyPropertyTax + m.monthlyInsurance + m.monthlyPmi + m.monthlyHoa,
                  currencySymbol
                )}
                sublabel={`Tax ${formatMoney(m.monthlyPropertyTax, currencySymbol)} · Ins ${formatMoney(m.monthlyInsurance, currencySymbol)}${m.monthlyPmi > 0 ? ` · PMI ${formatMoney(m.monthlyPmi, currencySymbol)}` : ''}`}
                accent="mint"
              />
            </div>

            <ScheduleTableCard
              title="Mortgage Amortization Schedule"
              yearlyRows={m.yearlySchedule}
              monthlyRows={m.monthlySchedule}
              currencySymbol={currencySymbol}
              filenameSlug={slug}
            />
          </>
        )}
      </div>
    );
  }

  const r = loanState?.result;
  const paymentTitle =
    mode === 'emi'
      ? 'Monthly EMI'
      : frequency === 'biweekly'
        ? 'Biweekly Payment'
        : frequency === 'weekly'
          ? 'Weekly Payment'
          : 'Monthly Payment';

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 jk-surface space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono-jk text-[11px] font-bold uppercase text-[var(--ink-muted)] me-1">
            Presets:
          </span>
          {(mode === 'emi'
            ? [
                { label: 'Home EMI 50L @ 8.5%', p: 5000000, r: 8.5, t: 240, u: 'months' as const },
                { label: 'Car EMI 8L @ 9.2%', p: 800000, r: 9.2, t: 60, u: 'months' as const },
                { label: 'Personal 3L @ 11.5%', p: 300000, r: 11.5, t: 36, u: 'months' as const }
              ]
            : [
                { label: 'Auto $25k · 5y @ 6.5%', p: 25000, r: 6.5, t: 5, u: 'years' as const },
                { label: 'Personal $10k · 3y @ 9.9%', p: 10000, r: 9.9, t: 3, u: 'years' as const },
                { label: 'Student $40k · 10y @ 5.0%', p: 40000, r: 5.0, t: 10, u: 'years' as const }
              ]
          ).map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setPrincipal(String(p.p));
                setRate(String(p.r));
                setTermValue(String(p.t));
                setTermUnit(p.u);
              }}
              className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="m53-loan-principal" className="block font-mono-jk text-xs font-extrabold uppercase">
              Loan Principal ({currencySymbol})
            </label>
            <input
              id="m53-loan-principal"
              type="number"
              min={1}
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
              className="jk-input font-mono-jk font-bold"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="m53-loan-rate" className="block font-mono-jk text-xs font-extrabold uppercase">
              Interest Rate (% p.a.)
            </label>
            <input
              id="m53-loan-rate"
              type="number"
              min={0}
              step="0.1"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="jk-input font-mono-jk font-bold"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="m53-loan-term" className="block font-mono-jk text-xs font-extrabold uppercase">
              Tenure
            </label>
            <div className="flex gap-2">
              <input
                id="m53-loan-term"
                type="number"
                min={1}
                value={termValue}
                onChange={(e) => setTermValue(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
              <select
                aria-label="Tenure unit"
                value={termUnit}
                onChange={(e) => setTermUnit(e.target.value as 'years' | 'months')}
                className="jk-select"
              >
                <option value="years">Years</option>
                <option value="months">Months</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="m53-extra-payment" className="block font-mono-jk text-xs font-extrabold uppercase">
              Extra Payment / Period
            </label>
            <input
              id="m53-extra-payment"
              type="number"
              min={0}
              value={extraPayment}
              onChange={(e) => setExtraPayment(e.target.value)}
              className="jk-input font-mono-jk font-bold"
            />
          </div>

          {mode === 'loan' && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="m53-loan-freq" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Payment Frequency
                </label>
                <select
                  id="m53-loan-freq"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as PaymentFrequency)}
                  className="jk-select w-full"
                >
                  <option value="monthly">Monthly (12/yr)</option>
                  <option value="biweekly">Biweekly (26/yr)</option>
                  <option value="weekly">Weekly (52/yr)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="m53-origination-fee" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Origination Fee ({currencySymbol})
                </label>
                <input
                  id="m53-origination-fee"
                  type="number"
                  min={0}
                  value={originationFee}
                  onChange={(e) => setOriginationFee(e.target.value)}
                  className="jk-input font-mono-jk font-bold"
                />
              </div>
            </>
          )}
        </div>

        <ErrorAlert message={loanState?.error} />
      </div>

      {r && (
        <>
          <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              label={paymentTitle}
              value={formatMoney(r.periodicPayment, currencySymbol)}
              sublabel={r.periodsSaved > 0 ? `Base: ${formatMoney(r.basePeriodicPayment, currencySymbol)}` : `${r.actualPeriods} payments`}
              accent="yellow"
            />
            <StatCard
              label="Total Principal"
              value={formatMoney(r.totalPrincipal, currencySymbol)}
              sublabel={`${((r.totalPrincipal / Math.max(1, r.totalCost)) * 100).toFixed(1)}% of total cost`}
            />
            <StatCard
              label="Total Interest"
              value={formatMoney(r.totalInterest, currencySymbol)}
              sublabel={r.interestSaved > 0 ? `Saved ${formatMoney(r.interestSaved, currencySymbol)}` : `${((r.totalInterest / Math.max(1, r.totalCost)) * 100).toFixed(1)}% of total cost`}
            />
            <StatCard
              label="Total Repayment"
              value={formatMoney(r.totalCost, currencySymbol)}
              sublabel={r.periodsSaved > 0 ? `${r.periodsSaved} periods shaved off` : 'Principal + Interest'}
              accent="mint"
            />
          </div>

          <ScheduleTableCard
            title={mode === 'emi' ? 'EMI Amortization Schedule' : 'Loan Amortization Schedule'}
            yearlyRows={r.yearlySchedule}
            monthlyRows={r.monthlySchedule}
            currencySymbol={currencySymbol}
            filenameSlug={slug}
          />
        </>
      )}
    </div>
  );
}
