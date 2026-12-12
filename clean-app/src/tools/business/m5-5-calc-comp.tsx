import { useEffect, useState } from 'react';
import {
  buildCsvString,
  calculateCommission,
  calculateFreelanceRate,
  calculateSalary,
  formatMoney,
  type CommissionTier,
  type SalaryFrequency
} from '../../engines/document-pdf-gen';
import { fmtNum, MetricCard, NumField, ScenarioTable, type M55ResultMeta } from './m5-5-shared';

export type CompCalcMode = 'commission-calculator' | 'freelance-rate-calculator' | 'salary-calculator';

const DEFAULT_TIERS: CommissionTier[] = [
  { upTo: 25000, ratePct: 5 },
  { upTo: 75000, ratePct: 8 },
  { upTo: null, ratePct: 12 }
];

function triggerCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function M55CalcCompPanel({
  mode,
  currencySymbol,
  seededNumber,
  onResultMeta
}: {
  mode: CompCalcMode;
  currencySymbol: string;
  seededNumber: string | null;
  onResultMeta: (meta: M55ResultMeta) => void;
}) {
  // Commission
  const [commSales, setCommSales] = useState(60000);
  const [commBase, setCommBase] = useState(4000);
  const [commMode, setCommMode] = useState<'flat' | 'tiered'>('tiered');
  const [commFlatRate, setCommFlatRate] = useState(8);
  const [commBonusThreshold, setCommBonusThreshold] = useState(50000);
  const [commBonusAmount, setCommBonusAmount] = useState(1000);
  const [tiers, setTiers] = useState<CommissionTier[]>(DEFAULT_TIERS);

  // Freelance rate
  const [frNet, setFrNet] = useState(95000);
  const [frExpenses, setFrExpenses] = useState(12000);
  const [frTaxPct, setFrTaxPct] = useState(25);
  const [frWeeks, setFrWeeks] = useState(48);
  const [frHoursWk, setFrHoursWk] = useState(28);
  const [frBufferPct, setFrBufferPct] = useState(10);

  // Salary
  const [salAmount, setSalAmount] = useState(85000);
  const [salFreq, setSalFreq] = useState<SalaryFrequency>('annual');
  const [salHoursWk, setSalHoursWk] = useState(40);
  const [salWeeksYr, setSalWeeksYr] = useState(52);
  const [salTaxPct, setSalTaxPct] = useState(22);

  useEffect(() => {
    if (!seededNumber) return;
    const n = Math.max(0, parseFloat(seededNumber));
    if (!Number.isFinite(n)) return;
    if (mode === 'commission-calculator') setCommSales(n);
    else if (mode === 'freelance-rate-calculator') setFrNet(n);
    else if (mode === 'salary-calculator') setSalAmount(n);
  }, [mode, seededNumber]);

  const commRes = calculateCommission(
    commSales,
    commBase,
    commMode,
    commFlatRate,
    tiers,
    commBonusThreshold,
    commBonusAmount
  );
  const frRes = calculateFreelanceRate(frNet, frExpenses, frTaxPct, frWeeks, frHoursWk, frBufferPct);
  const salRes = calculateSalary(salAmount, salFreq, salHoursWk, salWeeksYr, salTaxPct);

  useEffect(() => {
    if (mode === 'commission-calculator') {
      const headers = ['Tier', 'Rate %', 'Sales in Tier', 'Commission'];
      const rows = commRes.tierRows.map((r) => [
        r.label,
        `${r.ratePct}%`,
        formatMoney(r.salesInTier, currencySymbol),
        formatMoney(r.commission, currencySymbol)
      ]);
      const summary = `Commission: ${formatMoney(commRes.commissionEarned, currencySymbol)} · Total Pay: ${formatMoney(commRes.totalCompensation, currencySymbol)}`;
      onResultMeta({
        statusText: summary,
        copyPayload: `${summary}\nBonus: ${formatMoney(commRes.bonusEarned, currencySymbol)} · Effective Rate: ${fmtNum(commRes.effectiveRatePct)}%`,
        exportData: { content: buildCsvString(headers, rows), mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else if (mode === 'freelance-rate-calculator') {
      const headers = ['Billable Hrs/Wk', 'Annual Hours', 'Hourly Rate', 'Day Rate (8h)'];
      const rows = frRes.scenarios.map((s) => [
        s.hoursPerWeek,
        s.annualHours,
        formatMoney(s.hourlyRate, currencySymbol),
        formatMoney(s.dayRate, currencySymbol)
      ]);
      const summary = `Minimum Hourly Rate: ${formatMoney(frRes.hourlyRate, currencySymbol)} · Day Rate: ${formatMoney(frRes.dayRate, currencySymbol)}`;
      onResultMeta({
        statusText: summary,
        copyPayload: `${summary}\nGross Target: ${formatMoney(frRes.grossRevenueNeeded, currencySymbol)}/yr · Monthly Retainer: ${formatMoney(frRes.monthlyRetainer, currencySymbol)}`,
        exportData: { content: buildCsvString(headers, rows), mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else {
      const headers = ['Frequency', 'Gross Pay', 'Est. Tax', 'Net Take-Home'];
      const rows = salRes.breakdown.map((b) => [
        b.label,
        formatMoney(b.gross, currencySymbol),
        formatMoney(b.tax, currencySymbol),
        formatMoney(b.net, currencySymbol)
      ]);
      const summary = `Annual Gross: ${formatMoney(salRes.annualGross, currencySymbol)} · Net: ${formatMoney(salRes.annualNet, currencySymbol)}`;
      onResultMeta({
        statusText: summary,
        copyPayload: summary,
        exportData: { content: buildCsvString(headers, rows), mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    }
  }, [commRes, currencySymbol, frRes, mode, onResultMeta, salRes]);

  if (mode === 'commission-calculator') {
    const headers = ['Tier Bracket', 'Rate %', 'Sales in Tier', 'Commission Earned'];
    const rows = commRes.tierRows.map((r) => [
      r.label,
      `${r.ratePct}%`,
      formatMoney(r.salesInTier, currencySymbol),
      formatMoney(r.commission, currencySymbol)
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface space-y-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'tiered' as const, label: 'Tiered Progressive Brackets' },
              { id: 'flat' as const, label: 'Flat Commission Rate' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCommMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
                  commMode === tab.id ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <NumField id="m55-comm-sales" label={`Total Sales (${currencySymbol})`} value={commSales} onChange={setCommSales} />
            <NumField id="m55-comm-base" label={`Base Salary (${currencySymbol})`} value={commBase} onChange={setCommBase} />
            <NumField id="m55-comm-bonus-thresh" label={`Bonus Threshold (${currencySymbol})`} value={commBonusThreshold} onChange={setCommBonusThreshold} />
            <NumField id="m55-comm-bonus-amt" label={`Attainment Bonus (${currencySymbol})`} value={commBonusAmount} onChange={setCommBonusAmount} />
          </div>
          {commMode === 'flat' ? (
            <div className="max-w-xs">
              <NumField id="m55-comm-flat" label="Flat Commission Rate (%)" value={commFlatRate} onChange={setCommFlatRate} />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {tiers.map((t, idx) => (
                <div key={idx} className="p-2.5 bg-[var(--bg-subtle)] space-y-1.5" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                  <div className="font-mono-jk text-[11px] font-extrabold">
                    Tier {idx + 1} ({t.upTo === null ? 'Top Bracket' : `Up to ${currencySymbol}${t.upTo.toLocaleString()}`})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {t.upTo !== null && (
                      <input
                        aria-label={`Tier ${idx + 1} cap`}
                        type="number"
                        value={t.upTo}
                        onChange={(e) =>
                          setTiers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, upTo: Math.max(0, parseFloat(e.target.value) || 0) } : row))
                          )
                        }
                        className="jk-input text-xs font-mono-jk"
                      />
                    )}
                    <input
                      aria-label={`Tier ${idx + 1} rate percent`}
                      type="number"
                      value={t.ratePct}
                      onChange={(e) =>
                        setTiers((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, ratePct: Math.max(0, parseFloat(e.target.value) || 0) } : row))
                        )
                      }
                      className="jk-input text-xs font-mono-jk"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label="Total Compensation"
            value={formatMoney(commRes.totalCompensation, currencySymbol)}
            sub={`Commission + Base + Bonus`}
          />
          <MetricCard label="Commission Earned" value={formatMoney(commRes.commissionEarned, currencySymbol)} sub={commMode === 'tiered' ? 'Progressive tiers' : `${commFlatRate}% flat`} />
          <MetricCard label="Attainment Bonus" value={formatMoney(commRes.bonusEarned, currencySymbol)} sub={commRes.bonusEarned > 0 ? 'Threshold reached' : 'Below threshold'} />
          <MetricCard label="Effective Commission %" value={`${fmtNum(commRes.effectiveRatePct)}%`} sub="Commission + bonus / sales" />
        </div>
        <ScenarioTable
          title="Commission Tier Breakdown"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('commission-breakdown.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  if (mode === 'freelance-rate-calculator') {
    const headers = ['Billable Hrs/Wk', 'Annual Billable Hrs', 'Required Hourly Rate', 'Day Rate (8h)'];
    const rows = frRes.scenarios.map((s) => [
      `${s.hoursPerWeek} hrs/wk`,
      s.annualHours.toLocaleString(),
      formatMoney(s.hourlyRate, currencySymbol),
      formatMoney(s.dayRate, currencySymbol)
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <NumField id="m55-fr-net" label={`Target Net Income / Yr (${currencySymbol})`} value={frNet} onChange={setFrNet} />
          <NumField id="m55-fr-exp" label={`Annual Overhead / Yr (${currencySymbol})`} value={frExpenses} onChange={setFrExpenses} />
          <NumField id="m55-fr-tax" label="Effective Tax Rate (%)" value={frTaxPct} onChange={setFrTaxPct} />
          <NumField id="m55-fr-weeks" label="Working Weeks / Year" value={frWeeks} onChange={setFrWeeks} min={1} />
          <NumField id="m55-fr-hours" label="Billable Hours / Week" value={frHoursWk} onChange={setFrHoursWk} min={1} />
          <NumField id="m55-fr-buffer" label="Profit / Risk Buffer (%)" value={frBufferPct} onChange={setFrBufferPct} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label="Minimum Hourly Rate"
            value={formatMoney(frRes.hourlyRate, currencySymbol)}
            sub={`${frRes.annualHours.toLocaleString()} billable hrs/yr`}
          />
          <MetricCard label="Day Rate (8h)" value={formatMoney(frRes.dayRate, currencySymbol)} sub={`Weekly: ${formatMoney(frRes.weeklyRate, currencySymbol)}`} />
          <MetricCard label="Monthly Retainer" value={formatMoney(frRes.monthlyRetainer, currencySymbol)} sub="12 equal billing cycles" />
          <MetricCard label="Annual Gross Revenue" value={formatMoney(frRes.grossRevenueNeeded, currencySymbol)} sub={`Includes ${formatMoney(frRes.taxReserve, currencySymbol)} tax`} />
        </div>
        <ScenarioTable
          title="Weekly Utilization Rate Scenarios"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('freelance-rate-scenarios.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  // salary-calculator
  const headers = ['Pay Frequency', 'Gross Pay', 'Estimated Tax', 'Net Take-Home'];
  const rows = salRes.breakdown.map((b) => [
    b.label,
    formatMoney(b.gross, currencySymbol),
    formatMoney(b.tax, currencySymbol),
    formatMoney(b.net, currencySymbol)
  ]);
  return (
    <div className="space-y-4">
      <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <NumField id="m55-sal-amount" label={`Compensation Amount (${currencySymbol})`} value={salAmount} onChange={setSalAmount} />
        <div className="space-y-1">
          <label htmlFor="m55-sal-freq" className="block text-xs font-extrabold uppercase">
            Input Frequency
          </label>
          <select
            id="m55-sal-freq"
            value={salFreq}
            onChange={(e) => setSalFreq(e.target.value as SalaryFrequency)}
            className="jk-select w-full"
          >
            <option value="hourly">Hourly</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="biweekly">Bi-Weekly</option>
            <option value="semimonthly">Semi-Monthly</option>
            <option value="monthly">Monthly</option>
            <option value="annual">Annual</option>
          </select>
        </div>
        <NumField id="m55-sal-hours" label="Hours / Week" value={salHoursWk} onChange={setSalHoursWk} min={1} />
        <NumField id="m55-sal-weeks" label="Weeks / Year" value={salWeeksYr} onChange={setSalWeeksYr} min={1} />
        <NumField id="m55-sal-tax" label="Effective Tax Rate (%)" value={salTaxPct} onChange={setSalTaxPct} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          primary
          accent="var(--accent-primary)"
          label="Annual Gross Salary"
          value={formatMoney(salRes.annualGross, currencySymbol)}
          sub={`Net Take-Home: ${formatMoney(salRes.annualNet, currencySymbol)}`}
        />
        <MetricCard
          label="Monthly Gross / Net"
          value={formatMoney(salRes.annualGross / 12, currencySymbol)}
          sub={`Net: ${formatMoney(salRes.annualNet / 12, currencySymbol)}`}
        />
        <MetricCard
          label="Hourly Gross / Net"
          value={formatMoney(salRes.annualGross / (salHoursWk * salWeeksYr), currencySymbol)}
          sub={`Net: ${formatMoney(salRes.annualNet / (salHoursWk * salWeeksYr), currencySymbol)}`}
        />
        <MetricCard label="Annual Tax Withheld" value={formatMoney(salRes.annualTax, currencySymbol)} sub={`${fmtNum(salTaxPct)}% effective rate`} />
      </div>
      <ScenarioTable
        title="Full Pay Frequency Breakdown"
        headers={headers}
        rows={rows}
        onExportCsv={() => triggerCsv('salary-breakdown.csv', buildCsvString(headers, rows))}
      />
    </div>
  );
}
