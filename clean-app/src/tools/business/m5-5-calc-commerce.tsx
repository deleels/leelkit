import { useEffect, useState } from 'react';
import {
  buildCsvString,
  calculateBreakEven,
  calculateMarkup,
  calculateProfitMargin,
  calculateRevenue,
  calculateRoi,
  formatMoney
} from '../../engines/document-pdf-gen';
import { fmtNum, MetricCard, NumField, ScenarioTable, type M55ResultMeta } from './m5-5-shared';

export type CommerceCalcMode =
  | 'break-even-calculator'
  | 'profit-margin'
  | 'markup-calculator'
  | 'revenue-calculator'
  | 'roi-calculator';

function triggerCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function M55CalcCommercePanel({
  mode,
  currencySymbol,
  seededNumber,
  onResultMeta
}: {
  mode: CommerceCalcMode;
  currencySymbol: string;
  seededNumber: string | null;
  onResultMeta: (meta: M55ResultMeta) => void;
}) {
  // Break-even
  const [beFixed, setBeFixed] = useState(15000);
  const [beVar, setBeVar] = useState(25);
  const [bePrice, setBePrice] = useState(60);
  const [beTargetProfit, setBeTargetProfit] = useState(5000);

  // Profit Margin
  const [pmCost, setPmCost] = useState(45);
  const [pmRevenue, setPmRevenue] = useState(100);
  const [pmOpex, setPmOpex] = useState(15);

  // Markup
  const [mkCost, setMkCost] = useState(60);
  const [mkMode, setMkMode] = useState<'by-markup' | 'by-price'>('by-markup');
  const [mkPct, setMkPct] = useState(50);
  const [mkPrice, setMkPrice] = useState(90);

  // Revenue
  const [revPrice, setRevPrice] = useState(49);
  const [revUnits, setRevUnits] = useState(350);
  const [revDisc, setRevDisc] = useState(10);
  const [revTax, setRevTax] = useState(8);
  const [revPeriod, setRevPeriod] = useState<'monthly' | 'quarterly' | 'annual'>('monthly');

  // ROI
  const [roiInit, setRoiInit] = useState(10000);
  const [roiFinal, setRoiFinal] = useState(16500);
  const [roiExtra, setRoiExtra] = useState(500);
  const [roiYears, setRoiYears] = useState(2.5);

  useEffect(() => {
    if (!seededNumber) return;
    const n = Math.max(0, parseFloat(seededNumber));
    if (!Number.isFinite(n)) return;
    if (mode === 'break-even-calculator') setBeFixed(n);
    else if (mode === 'profit-margin') setPmRevenue(n);
    else if (mode === 'markup-calculator') setMkCost(n);
    else if (mode === 'revenue-calculator') setRevPrice(n);
    else if (mode === 'roi-calculator') setRoiInit(n);
  }, [mode, seededNumber]);

  const beRes = calculateBreakEven(beFixed, beVar, bePrice, beTargetProfit);
  const pmRes = calculateProfitMargin(pmCost, pmRevenue, pmOpex);
  const mkRes = calculateMarkup(mkCost, mkMode, mkPct, mkPrice);
  const revRes = calculateRevenue(revPrice, revUnits, revDisc, revTax, revPeriod);
  const roiRes = calculateRoi(roiInit, roiFinal, roiExtra, roiYears);

  useEffect(() => {
    if (mode === 'break-even-calculator') {
      const headers = ['Units', 'Revenue', 'Total Cost', 'Net Profit', 'Margin %'];
      const rows = beRes.scenarios.map((s) => [
        s.units,
        formatMoney(s.revenue, currencySymbol),
        formatMoney(s.totalCost, currencySymbol),
        formatMoney(s.profit, currencySymbol),
        `${fmtNum(s.marginPct)}%`
      ]);
      const csv = buildCsvString(headers, rows);
      const summary = beRes.viable
        ? `Break-Even: ${beRes.breakEvenUnits} units (${formatMoney(beRes.breakEvenRevenue, currencySymbol)})`
        : 'Price must exceed variable cost';
      onResultMeta({
        statusText: summary,
        copyPayload: `${summary}\nContribution Margin: ${formatMoney(beRes.contributionMargin, currencySymbol)} (${fmtNum(beRes.contributionMarginRatioPct)}%)`,
        exportData: { content: csv, mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else if (mode === 'profit-margin') {
      const headers = ['Target Margin %', 'Selling Price', 'Gross Profit', 'Markup %', 'Net Profit'];
      const rows = pmRes.targetMargins.map((t) => [
        `${t.targetMarginPct}%`,
        formatMoney(t.requiredPrice, currencySymbol),
        formatMoney(t.grossProfit, currencySymbol),
        `${fmtNum(t.markupPct)}%`,
        formatMoney(t.netProfit, currencySymbol)
      ]);
      const csv = buildCsvString(headers, rows);
      const summary = `Gross Margin: ${fmtNum(pmRes.grossMarginPct)}% · Net Margin: ${fmtNum(pmRes.netMarginPct)}%`;
      onResultMeta({
        statusText: summary,
        copyPayload: `${summary}\nGross Profit: ${formatMoney(pmRes.grossProfit, currencySymbol)} · Net Profit: ${formatMoney(pmRes.netProfit, currencySymbol)}`,
        exportData: { content: csv, mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else if (mode === 'markup-calculator') {
      const headers = ['Markup %', 'Selling Price', 'Profit', 'Gross Margin %'];
      const rows = mkRes.tiers.map((t) => [
        `${fmtNum(t.markupPct)}%`,
        formatMoney(t.sellingPrice, currencySymbol),
        formatMoney(t.profit, currencySymbol),
        `${fmtNum(t.grossMarginPct)}%`
      ]);
      const csv = buildCsvString(headers, rows);
      const summary = `Price: ${formatMoney(mkRes.sellingPrice, currencySymbol)} · Markup: ${fmtNum(mkRes.markupPct)}%`;
      onResultMeta({
        statusText: summary,
        copyPayload: `${summary}\nProfit: ${formatMoney(mkRes.profit, currencySymbol)} · Margin: ${fmtNum(mkRes.grossMarginPct)}%`,
        exportData: { content: csv, mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else if (mode === 'revenue-calculator') {
      const headers = ['Units', 'Gross Revenue', 'Net Revenue', 'Annualized Net'];
      const rows = revRes.scenarios.map((s) => [
        s.units,
        formatMoney(s.grossRevenue, currencySymbol),
        formatMoney(s.netRevenue, currencySymbol),
        formatMoney(s.annualizedNet, currencySymbol)
      ]);
      const csv = buildCsvString(headers, rows);
      const summary = `Net Revenue: ${formatMoney(revRes.netRevenue, currencySymbol)} · ARR: ${formatMoney(revRes.annualizedNet, currencySymbol)}`;
      onResultMeta({
        statusText: summary,
        copyPayload: `${summary}\nTotal Billed (incl. tax): ${formatMoney(revRes.totalBilled, currencySymbol)}`,
        exportData: { content: csv, mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else {
      const headers = ['Years', 'Projected Value', 'Net Gain', 'Cumulative ROI %'];
      const rows = roiRes.horizons.map((h) => [
        h.years,
        formatMoney(h.projectedValue, currencySymbol),
        formatMoney(h.netGain, currencySymbol),
        `${fmtNum(h.cumulativeRoiPct)}%`
      ]);
      const csv = buildCsvString(headers, rows);
      const summary = `ROI: ${fmtNum(roiRes.roiPct)}% · Annualized: ${fmtNum(roiRes.annualizedRoiPct)}%`;
      onResultMeta({
        statusText: summary,
        copyPayload: `${summary}\nNet Profit: ${formatMoney(roiRes.netProfit, currencySymbol)} · Multiple: ${fmtNum(roiRes.multiple)}x`,
        exportData: { content: csv, mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    }
  }, [beRes, currencySymbol, mkRes, mode, onResultMeta, pmRes, revRes, roiRes]);

  if (mode === 'break-even-calculator') {
    const headers = ['Units', 'Revenue', 'Total Cost', 'Net Profit', 'Margin %'];
    const rows = beRes.scenarios.map((s) => [
      s.units.toLocaleString(),
      formatMoney(s.revenue, currencySymbol),
      formatMoney(s.totalCost, currencySymbol),
      formatMoney(s.profit, currencySymbol),
      `${fmtNum(s.marginPct)}%`
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <NumField id="m55-be-fixed" label={`Fixed Costs (${currencySymbol})`} value={beFixed} onChange={setBeFixed} />
          <NumField id="m55-be-var" label={`Variable Cost / Unit (${currencySymbol})`} value={beVar} onChange={setBeVar} />
          <NumField id="m55-be-price" label={`Selling Price / Unit (${currencySymbol})`} value={bePrice} onChange={setBePrice} />
          <NumField id="m55-be-target" label={`Target Profit (${currencySymbol})`} value={beTargetProfit} onChange={setBeTargetProfit} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label="Break-Even Point"
            value={beRes.viable ? `${beRes.breakEvenUnits.toLocaleString()} units` : 'Not Viable'}
            sub={beRes.viable ? `Revenue: ${formatMoney(beRes.breakEvenRevenue, currencySymbol)}` : 'Price must exceed variable cost'}
          />
          <MetricCard
            label="Contribution Margin"
            value={formatMoney(beRes.contributionMargin, currencySymbol)}
            sub={`${fmtNum(beRes.contributionMarginRatioPct)}% CM Ratio`}
          />
          <MetricCard
            label="Units for Target Profit"
            value={beRes.viable ? `${beRes.targetProfitUnits.toLocaleString()} units` : '—'}
            sub={beRes.viable ? `Revenue: ${formatMoney(beRes.targetProfitRevenue, currencySymbol)}` : ''}
          />
          <MetricCard
            label="Break-Even Revenue"
            value={beRes.viable ? formatMoney(beRes.breakEvenRevenue, currencySymbol) : '—'}
            sub={`Covers ${formatMoney(beFixed, currencySymbol)} fixed`}
          />
        </div>
        <ScenarioTable
          title="Unit Volume Scenarios"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('break-even-scenarios.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  if (mode === 'profit-margin') {
    const headers = ['Target Margin %', 'Selling Price', 'Gross Profit', 'Markup %', 'Net Profit'];
    const rows = pmRes.targetMargins.map((t) => [
      `${t.targetMarginPct}%`,
      formatMoney(t.requiredPrice, currencySymbol),
      formatMoney(t.grossProfit, currencySymbol),
      `${fmtNum(t.markupPct)}%`,
      formatMoney(t.netProfit, currencySymbol)
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-3 gap-3">
          <NumField id="m55-pm-cost" label={`Cost / COGS (${currencySymbol})`} value={pmCost} onChange={setPmCost} />
          <NumField id="m55-pm-rev" label={`Selling Price / Revenue (${currencySymbol})`} value={pmRevenue} onChange={setPmRevenue} />
          <NumField id="m55-pm-opex" label={`Operating Expenses (${currencySymbol})`} value={pmOpex} onChange={setPmOpex} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label="Gross Margin"
            value={`${fmtNum(pmRes.grossMarginPct)}%`}
            sub={`Gross Profit: ${formatMoney(pmRes.grossProfit, currencySymbol)}`}
          />
          <MetricCard
            label="Net Margin"
            value={`${fmtNum(pmRes.netMarginPct)}%`}
            sub={`Net Profit: ${formatMoney(pmRes.netProfit, currencySymbol)}`}
          />
          <MetricCard label="Equivalent Markup" value={`${fmtNum(pmRes.markupPct)}%`} sub="Profit / Cost" />
          <MetricCard label="Total Costs" value={formatMoney(pmCost + pmOpex, currencySymbol)} sub="COGS + OpEx" />
        </div>
        <ScenarioTable
          title="Target Margin Pricing Tiers"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('profit-margin-tiers.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  if (mode === 'markup-calculator') {
    const headers = ['Markup %', 'Selling Price', 'Gross Profit', 'Gross Margin %'];
    const rows = mkRes.tiers.map((t) => [
      `${fmtNum(t.markupPct)}%`,
      formatMoney(t.sellingPrice, currencySymbol),
      formatMoney(t.profit, currencySymbol),
      `${fmtNum(t.grossMarginPct)}%`
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface space-y-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'by-markup' as const, label: 'Calculate Price from Markup %' },
              { id: 'by-price' as const, label: 'Calculate Markup % from Price' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMkMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
                  mkMode === tab.id ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NumField id="m55-mk-cost" label={`Unit Cost (${currencySymbol})`} value={mkCost} onChange={setMkCost} />
            {mkMode === 'by-markup' ? (
              <NumField id="m55-mk-pct" label="Markup (%)" value={mkPct} onChange={setMkPct} />
            ) : (
              <NumField id="m55-mk-price" label={`Selling Price (${currencySymbol})`} value={mkPrice} onChange={setMkPrice} />
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label={mkMode === 'by-markup' ? 'Selling Price' : 'Markup Percentage'}
            value={mkMode === 'by-markup' ? formatMoney(mkRes.sellingPrice, currencySymbol) : `${fmtNum(mkRes.markupPct)}%`}
            sub={`Profit: ${formatMoney(mkRes.profit, currencySymbol)}`}
          />
          <MetricCard label="Markup %" value={`${fmtNum(mkRes.markupPct)}%`} sub={`${fmtNum(mkRes.multiplier)}x cost`} />
          <MetricCard label="Gross Margin %" value={`${fmtNum(mkRes.grossMarginPct)}%`} sub="Profit / Selling Price" />
          <MetricCard label="Gross Profit" value={formatMoney(mkRes.profit, currencySymbol)} sub="Per unit sold" />
        </div>
        <ScenarioTable
          title="Standard Markup Reference Table"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('markup-tiers.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  if (mode === 'revenue-calculator') {
    const headers = ['Units Sold', 'Gross Revenue', 'Net Revenue', 'Annualized Net'];
    const rows = revRes.scenarios.map((s) => [
      s.units.toLocaleString(),
      formatMoney(s.grossRevenue, currencySymbol),
      formatMoney(s.netRevenue, currencySymbol),
      formatMoney(s.annualizedNet, currencySymbol)
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <NumField id="m55-rev-price" label={`Unit Price (${currencySymbol})`} value={revPrice} onChange={setRevPrice} />
          <NumField id="m55-rev-units" label="Units Sold" value={revUnits} onChange={setRevUnits} />
          <NumField id="m55-rev-disc" label="Discount (%)" value={revDisc} onChange={setRevDisc} />
          <NumField id="m55-rev-tax" label="Sales Tax (%)" value={revTax} onChange={setRevTax} />
          <div className="space-y-1">
            <label htmlFor="m55-rev-period" className="block text-xs font-extrabold uppercase">
              Billing Period
            </label>
            <select
              id="m55-rev-period"
              value={revPeriod}
              onChange={(e) => setRevPeriod(e.target.value as 'monthly' | 'quarterly' | 'annual')}
              className="jk-select w-full"
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="annual">Annual</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label="Net Revenue"
            value={formatMoney(revRes.netRevenue, currencySymbol)}
            sub={`Gross: ${formatMoney(revRes.grossRevenue, currencySymbol)}`}
          />
          <MetricCard label="Total Billed (with Tax)" value={formatMoney(revRes.totalBilled, currencySymbol)} sub={`Tax: ${formatMoney(revRes.taxAmount, currencySymbol)}`} />
          <MetricCard label="Annualized Run Rate (ARR)" value={formatMoney(revRes.annualizedNet, currencySymbol)} sub={`MRR: ${formatMoney(revRes.monthlyRunRate, currencySymbol)}`} />
          <MetricCard label="Discounts Granted" value={formatMoney(revRes.discountAmount, currencySymbol)} sub={`${fmtNum(revDisc)}% off gross`} />
        </div>
        <ScenarioTable
          title="Sales Volume Projections"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('revenue-projections.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  // roi-calculator
  const headers = ['Years', 'Projected Value', 'Net Gain', 'Cumulative ROI %'];
  const rows = roiRes.horizons.map((h) => [
    `${h.years} yr`,
    formatMoney(h.projectedValue, currencySymbol),
    formatMoney(h.netGain, currencySymbol),
    `${fmtNum(h.cumulativeRoiPct)}%`
  ]);
  return (
    <div className="space-y-4">
      <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <NumField id="m55-roi-init" label={`Initial Investment (${currencySymbol})`} value={roiInit} onChange={setRoiInit} />
        <NumField id="m55-roi-final" label={`Final / Current Value (${currencySymbol})`} value={roiFinal} onChange={setRoiFinal} />
        <NumField id="m55-roi-extra" label={`Additional Costs (${currencySymbol})`} value={roiExtra} onChange={setRoiExtra} />
        <NumField id="m55-roi-years" label="Holding Period (Years)" value={roiYears} onChange={setRoiYears} min={0.1} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          primary
          accent="var(--accent-primary)"
          label="Return on Investment (ROI)"
          value={`${fmtNum(roiRes.roiPct)}%`}
          sub={`Net Gain: ${formatMoney(roiRes.netProfit, currencySymbol)}`}
        />
        <MetricCard label="Annualized ROI" value={`${fmtNum(roiRes.annualizedRoiPct)}%`} sub={`Over ${roiYears} years`} />
        <MetricCard label="Capital Multiple" value={`${fmtNum(roiRes.multiple)}x`} sub={`Basis: ${formatMoney(roiRes.totalCostBasis, currencySymbol)}`} />
        <MetricCard label="Net Profit" value={formatMoney(roiRes.netProfit, currencySymbol)} sub="Final minus total cost" />
      </div>
      <ScenarioTable
        title="Compounding Horizon Scenarios"
        headers={headers}
        rows={rows}
        onExportCsv={() => triggerCsv('roi-horizons.csv', buildCsvString(headers, rows))}
      />
    </div>
  );
}
