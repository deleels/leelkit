import { useEffect, useState } from 'react';
import {
  buildCsvString,
  calculateConversionRate,
  calculateCpc,
  calculateCpm,
  calculateCtr,
  calculateRoas,
  formatMoney
} from '../../engines/document-pdf-gen';
import { fmtInt, fmtNum, MetricCard, NumField, ScenarioTable, type M55ResultMeta } from './m5-5-shared';

export type AdsCalcMode =
  | 'conversion-rate'
  | 'cpc-calculator'
  | 'cpm-calculator'
  | 'ctr-calculator'
  | 'roas-calculator';

function triggerCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function M55CalcAdsPanel({
  mode,
  currencySymbol,
  seededNumber,
  onResultMeta
}: {
  mode: AdsCalcMode;
  currencySymbol: string;
  seededNumber: string | null;
  onResultMeta: (meta: M55ResultMeta) => void;
}) {
  // Conversion rate
  const [cvVisitors, setCvVisitors] = useState(25000);
  const [cvConversions, setCvConversions] = useState(750);
  const [cvAov, setCvAov] = useState(85);

  // CPC
  const [cpcSpend, setCpcSpend] = useState(2500);
  const [cpcClicks, setCpcClicks] = useState(1250);
  const [cpcConv, setCpcConv] = useState(65);
  const [cpcRev, setCpcRev] = useState(6500);

  // CPM
  const [cpmSolve, setCpmSolve] = useState<'cpm' | 'cost' | 'impressions'>('cpm');
  const [cpmSpend, setCpmSpend] = useState(1500);
  const [cpmImp, setCpmImp] = useState(250000);
  const [cpmRate, setCpmRate] = useState(6);

  // CTR
  const [ctrImp, setCtrImp] = useState(120000);
  const [ctrClicks, setCtrClicks] = useState(3000);
  const [ctrSpend, setCtrSpend] = useState(1800);

  // ROAS
  const [roasSpend, setRoasSpend] = useState(4000);
  const [roasRev, setRoasRev] = useState(18000);
  const [roasMargin, setRoasMargin] = useState(60);

  useEffect(() => {
    if (!seededNumber) return;
    const n = Math.max(0, parseFloat(seededNumber));
    if (!Number.isFinite(n)) return;
    if (mode === 'conversion-rate') setCvVisitors(n);
    else if (mode === 'cpc-calculator') setCpcSpend(n);
    else if (mode === 'cpm-calculator') setCpmSpend(n);
    else if (mode === 'ctr-calculator') setCtrImp(n);
    else if (mode === 'roas-calculator') setRoasSpend(n);
  }, [mode, seededNumber]);

  const cvRes = calculateConversionRate(cvVisitors, cvConversions, cvAov);
  const cpcRes = calculateCpc(cpcSpend, cpcClicks, cpcConv, cpcRev);
  const cpmRes = calculateCpm(cpmSolve, cpmSpend, cpmImp, cpmRate);
  const ctrRes = calculateCtr(ctrImp, ctrClicks, ctrSpend);
  const roasRes = calculateRoas(roasSpend, roasRev, roasMargin);

  useEffect(() => {
    if (mode === 'conversion-rate') {
      const headers = ['Scenario', 'CVR %', 'Conversions', 'Revenue', 'Incremental Rev'];
      const rows = cvRes.scenarios.map((s) => [
        s.liftLabel,
        `${fmtNum(s.projectedRatePct)}%`,
        s.projectedConversions,
        formatMoney(s.projectedRevenue, currencySymbol),
        formatMoney(s.incrementalRevenue, currencySymbol)
      ]);
      const summary = `Conversion Rate: ${fmtNum(cvRes.ratePct)}% · Revenue: ${formatMoney(cvRes.totalRevenue, currencySymbol)}`;
      onResultMeta({
        statusText: summary,
        copyPayload: summary,
        exportData: { content: buildCsvString(headers, rows), mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else if (mode === 'cpc-calculator') {
      const headers = ['Scenario', 'CPC', 'Est. Clicks', 'Est. Conversions', 'Est. CPA'];
      const rows = cpcRes.scenarios.map((s) => [
        s.label,
        formatMoney(s.cpc, currencySymbol),
        s.estClicks,
        s.estConv,
        formatMoney(s.estCpa, currencySymbol)
      ]);
      const summary = `CPC: ${formatMoney(cpcRes.cpc, currencySymbol)} · CPA: ${formatMoney(cpcRes.cpa, currencySymbol)}`;
      onResultMeta({
        statusText: summary,
        copyPayload: `${summary} · ROAS: ${fmtNum(cpcRes.roas)}x`,
        exportData: { content: buildCsvString(headers, rows), mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else if (mode === 'cpm-calculator') {
      const headers = ['Impressions', 'Estimated Cost', 'Daily Budget (30d)'];
      const rows = cpmRes.scales.map((s) => [
        s.impressions,
        formatMoney(s.cost, currencySymbol),
        formatMoney(s.dailyBudget30d, currencySymbol)
      ]);
      const summary = `CPM: ${formatMoney(cpmRes.cpm, currencySymbol)} · ${fmtInt(cpmRes.impressions)} impressions`;
      onResultMeta({
        statusText: summary,
        copyPayload: summary,
        exportData: { content: buildCsvString(headers, rows), mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else if (mode === 'ctr-calculator') {
      const headers = ['CTR Benchmark', 'Est. Clicks', 'Effective CPC', 'Click Delta'];
      const rows = ctrRes.benchmarks.map((b) => [
        `${b.ctrPct}%`,
        b.estClicks,
        formatMoney(b.estCpc, currencySymbol),
        b.clickDelta
      ]);
      const summary = `CTR: ${fmtNum(ctrRes.ctrPct)}% · eCPC: ${formatMoney(ctrRes.effectiveCpc, currencySymbol)}`;
      onResultMeta({
        statusText: summary,
        copyPayload: summary,
        exportData: { content: buildCsvString(headers, rows), mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    } else {
      const headers = ['ROAS Tier', 'Revenue', 'Net Profit After COGS', 'ACoS %'];
      const rows = roasRes.tiers.map((t) => [
        `${t.roas}x`,
        formatMoney(t.revenue, currencySymbol),
        formatMoney(t.netProfit, currencySymbol),
        `${fmtNum(t.acosPct)}%`
      ]);
      const summary = `ROAS: ${fmtNum(roasRes.roasRatio)}x (${fmtNum(roasRes.roasPct)}%) · Break-Even: ${fmtNum(roasRes.breakEvenRoas)}x`;
      onResultMeta({
        statusText: summary,
        copyPayload: summary,
        exportData: { content: buildCsvString(headers, rows), mime: 'text/csv;charset=utf-8', ext: 'csv' }
      });
    }
  }, [cpcRes, cpmRes, ctrRes, currencySymbol, cvRes, mode, onResultMeta, roasRes]);

  if (mode === 'conversion-rate') {
    const headers = ['Scenario', 'Projected CVR', 'Conversions', 'Projected Revenue', 'Incremental Lift'];
    const rows = cvRes.scenarios.map((s) => [
      s.liftLabel,
      `${fmtNum(s.projectedRatePct)}%`,
      s.projectedConversions.toLocaleString(),
      formatMoney(s.projectedRevenue, currencySymbol),
      formatMoney(s.incrementalRevenue, currencySymbol)
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-3 gap-3">
          <NumField id="m55-cv-visitors" label="Total Visitors / Sessions" value={cvVisitors} onChange={setCvVisitors} />
          <NumField id="m55-cv-conversions" label="Conversions / Orders" value={cvConversions} onChange={setCvConversions} />
          <NumField id="m55-cv-aov" label={`Avg Order Value (${currencySymbol})`} value={cvAov} onChange={setCvAov} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label="Conversion Rate"
            value={`${fmtNum(cvRes.ratePct)}%`}
            sub={`1 conversion per ${fmtNum(cvRes.visitorsPerConversion, 1)} visitors`}
          />
          <MetricCard label="Total Revenue" value={formatMoney(cvRes.totalRevenue, currencySymbol)} sub={`${fmtInt(cvConversions)} orders`} />
          <MetricCard label="Revenue per Visitor" value={formatMoney(cvRes.revenuePerVisitor, currencySymbol)} sub="RPV" />
          <MetricCard label="Visitors / Conversion" value={fmtNum(cvRes.visitorsPerConversion, 1)} sub="Traffic needed per sale" />
        </div>
        <ScenarioTable
          title="Conversion Rate Optimization (CRO) Lift Table"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('conversion-rate-lift.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  if (mode === 'cpc-calculator') {
    const headers = ['CPC Scenario', 'CPC', 'Clicks for Spend', 'Est. Conversions', 'Est. CPA'];
    const rows = cpcRes.scenarios.map((s) => [
      s.label,
      formatMoney(s.cpc, currencySymbol),
      s.estClicks.toLocaleString(),
      s.estConv.toLocaleString(),
      formatMoney(s.estCpa, currencySymbol)
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <NumField id="m55-cpc-spend" label={`Ad Spend (${currencySymbol})`} value={cpcSpend} onChange={setCpcSpend} />
          <NumField id="m55-cpc-clicks" label="Total Clicks" value={cpcClicks} onChange={setCpcClicks} />
          <NumField id="m55-cpc-conv" label="Conversions" value={cpcConv} onChange={setCpcConv} />
          <NumField id="m55-cpc-rev" label={`Attributed Revenue (${currencySymbol})`} value={cpcRev} onChange={setCpcRev} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label="Cost Per Click (CPC)"
            value={formatMoney(cpcRes.cpc, currencySymbol)}
            sub={`${fmtNum(cpcRes.clicksPer100, 1)} clicks per ${currencySymbol}100`}
          />
          <MetricCard label="Cost Per Acquisition (CPA)" value={formatMoney(cpcRes.cpa, currencySymbol)} sub={`${fmtNum(cpcRes.convRatePct)}% click-to-conv`} />
          <MetricCard label="Campaign ROAS" value={`${fmtNum(cpcRes.roas)}x`} sub={`${formatMoney(cpcRev, currencySymbol)} rev`} />
          <MetricCard label={`Clicks per ${currencySymbol}100`} value={fmtNum(cpcRes.clicksPer100, 1)} sub="Budget traffic efficiency" />
        </div>
        <ScenarioTable
          title="Bid & CPC Sensitivity Scenarios"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('cpc-sensitivity.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  if (mode === 'cpm-calculator') {
    const headers = ['Impressions', 'Estimated Spend', 'Daily Budget (30d)'];
    const rows = cpmRes.scales.map((s) => [
      s.impressions.toLocaleString(),
      formatMoney(s.cost, currencySymbol),
      formatMoney(s.dailyBudget30d, currencySymbol)
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface space-y-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'cpm' as const, label: 'Solve for CPM' },
              { id: 'cost' as const, label: 'Solve for Total Cost' },
              { id: 'impressions' as const, label: 'Solve for Impressions' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCpmSolve(tab.id)}
                className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
                  cpmSolve === tab.id ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {cpmSolve !== 'cost' && (
              <NumField id="m55-cpm-spend" label={`Campaign Spend (${currencySymbol})`} value={cpmSpend} onChange={setCpmSpend} />
            )}
            {cpmSolve !== 'impressions' && (
              <NumField id="m55-cpm-imp" label="Total Impressions" value={cpmImp} onChange={setCpmImp} />
            )}
            {cpmSolve !== 'cpm' && (
              <NumField id="m55-cpm-rate" label={`Target CPM (${currencySymbol})`} value={cpmRate} onChange={setCpmRate} />
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label={cpmSolve === 'cpm' ? 'Calculated CPM' : cpmSolve === 'cost' ? 'Total Ad Spend' : 'Estimated Impressions'}
            value={
              cpmSolve === 'cpm'
                ? formatMoney(cpmRes.cpm, currencySymbol)
                : cpmSolve === 'cost'
                  ? formatMoney(cpmRes.adSpend, currencySymbol)
                  : fmtInt(cpmRes.impressions)
            }
            sub={`CPM: ${formatMoney(cpmRes.cpm, currencySymbol)}`}
          />
          <MetricCard label="Total Spend" value={formatMoney(cpmRes.adSpend, currencySymbol)} sub="Campaign budget" />
          <MetricCard label="Impressions" value={fmtInt(cpmRes.impressions)} sub={`${fmtNum(cpmRes.impressionsPerDollar, 0)} per ${currencySymbol}1`} />
          <MetricCard label="Cost per Impression" value={`${currencySymbol}${cpmRes.costPerImpression.toFixed(5)}`} sub="Single view cost" />
        </div>
        <ScenarioTable
          title="Impression Scale Budget Table"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('cpm-scale.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  if (mode === 'ctr-calculator') {
    const headers = ['Benchmark CTR', 'Projected Clicks', 'Effective CPC', 'Delta vs Current'];
    const rows = ctrRes.benchmarks.map((b) => [
      `${b.ctrPct}%`,
      b.estClicks.toLocaleString(),
      formatMoney(b.estCpc, currencySymbol),
      (b.clickDelta >= 0 ? '+' : '') + b.clickDelta.toLocaleString()
    ]);
    return (
      <div className="space-y-4">
        <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-3 gap-3">
          <NumField id="m55-ctr-imp" label="Total Impressions" value={ctrImp} onChange={setCtrImp} />
          <NumField id="m55-ctr-clicks" label="Total Clicks" value={ctrClicks} onChange={setCtrClicks} />
          <NumField id="m55-ctr-spend" label={`Ad Spend (${currencySymbol}, optional)`} value={ctrSpend} onChange={setCtrSpend} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            primary
            accent="var(--accent-primary)"
            label="Click-Through Rate (CTR)"
            value={`${fmtNum(ctrRes.ctrPct)}%`}
            sub={`${fmtInt(ctrClicks)} clicks / ${fmtInt(ctrImp)} views`}
          />
          <MetricCard label="Impressions per Click" value={fmtNum(ctrRes.impressionsPerClick, 1)} sub="Views needed for 1 click" />
          <MetricCard label="Effective CPC" value={formatMoney(ctrRes.effectiveCpc, currencySymbol)} sub="Spend / Clicks" />
          <MetricCard label="Effective CPM" value={formatMoney(ctrRes.effectiveCpm, currencySymbol)} sub="Cost per 1,000 views" />
        </div>
        <ScenarioTable
          title="CTR Benchmark Projections"
          headers={headers}
          rows={rows}
          onExportCsv={() => triggerCsv('ctr-benchmarks.csv', buildCsvString(headers, rows))}
        />
      </div>
    );
  }

  // roas-calculator
  const headers = ['ROAS Tier', 'Attributed Revenue', 'Net Profit (after COGS)', 'ACoS %'];
  const rows = roasRes.tiers.map((t) => [
    `${t.roas}x (${t.roas * 100}%)`,
    formatMoney(t.revenue, currencySymbol),
    formatMoney(t.netProfit, currencySymbol),
    `${fmtNum(t.acosPct)}%`
  ]);
  return (
    <div className="space-y-4">
      <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-3 gap-3">
        <NumField id="m55-roas-spend" label={`Ad Spend (${currencySymbol})`} value={roasSpend} onChange={setRoasSpend} />
        <NumField id="m55-roas-rev" label={`Ad-Attributed Revenue (${currencySymbol})`} value={roasRev} onChange={setRoasRev} />
        <NumField id="m55-roas-margin" label="Product Gross Margin (%)" value={roasMargin} onChange={setRoasMargin} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          primary
          accent="var(--accent-primary)"
          label="Return on Ad Spend (ROAS)"
          value={`${fmtNum(roasRes.roasRatio)}x`}
          sub={`${fmtNum(roasRes.roasPct)}% · ACoS ${fmtNum(roasRes.acosPct)}%`}
        />
        <MetricCard label="Break-Even ROAS" value={`${fmtNum(roasRes.breakEvenRoas)}x`} sub={`At ${fmtNum(roasMargin)}% gross margin`} />
        <MetricCard label="Profit After COGS & Ads" value={formatMoney(roasRes.netProfitAfterCogs, currencySymbol)} sub="Contribution profit" />
        <MetricCard label="Net Ad Revenue" value={formatMoney(roasRes.netAdRevenue, currencySymbol)} sub="Revenue minus ad spend" />
      </div>
      <ScenarioTable
        title="ROAS Efficiency Tiers"
        headers={headers}
        rows={rows}
        onExportCsv={() => triggerCsv('roas-tiers.csv', buildCsvString(headers, rows))}
      />
    </div>
  );
}
