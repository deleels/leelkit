import { useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Check, Copy, Download } from 'lucide-react';
import { formatMoney, scheduleToCsv, type ScheduleRow } from '../../engines/finance-calculators';

export interface ExportPayload {
  content: string;
  ext: 'csv' | 'json' | 'txt';
  mime: string;
}

export interface ToolResultMeta {
  statusText: string;
  copyPayload: string;
  exportData: ExportPayload | null;
}

export interface ErrorAlertProps {
  message: string | null | undefined;
}

export function ErrorAlert({ message }: ErrorAlertProps) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold"
    >
      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export interface StatCardProps {
  label: string;
  value: string;
  sublabel?: string;
  accent?: 'yellow' | 'mint' | 'sky' | 'orange' | 'none';
}

export function StatCard({ label, value, sublabel, accent = 'none' }: StatCardProps) {
  const accentClass =
    accent === 'yellow'
      ? 'bg-[var(--accent-primary)] text-[#111111]'
      : accent === 'mint'
        ? 'bg-[var(--accent-success)] text-[#111111]'
        : accent === 'sky'
          ? 'bg-[var(--accent-info)] text-[#111111]'
          : accent === 'orange'
            ? 'bg-[var(--accent-orange)] text-[#111111]'
            : '';

  const mutedClass = accent === 'none' ? 'text-[var(--ink-muted)]' : 'opacity-80';

  return (
    <div className={`p-4 jk-surface ${accentClass}`}>
      <div className={`font-mono-jk text-[11px] font-extrabold uppercase ${mutedClass}`}>{label}</div>
      <div className="text-xl sm:text-2xl font-extrabold font-mono-jk mt-1 break-words">{value}</div>
      {sublabel && <div className={`font-mono-jk text-xs mt-1 ${mutedClass}`}>{sublabel}</div>}
    </div>
  );
}

export interface ScheduleTableCardProps {
  title: string;
  yearlyRows: readonly ScheduleRow[];
  monthlyRows?: readonly ScheduleRow[];
  currencySymbol?: string;
  principalLabel?: string;
  interestLabel?: string;
  paymentLabel?: string;
  filenameSlug: string;
  onCopyCsv?: (csv: string) => void;
}

export function ScheduleTableCard({
  title,
  yearlyRows,
  monthlyRows,
  currencySymbol = '$',
  principalLabel = 'Principal',
  interestLabel = 'Interest',
  paymentLabel = 'Payment',
  filenameSlug
}: ScheduleTableCardProps) {
  const hasMonthly = Boolean(monthlyRows && monthlyRows.length > 0);
  const [granularity, setGranularity] = useState<'yearly' | 'monthly'>('yearly');
  const [showAll, setShowAll] = useState(false);
  const [copiedCsv, setCopiedCsv] = useState(false);

  const activeRows = granularity === 'monthly' && monthlyRows ? monthlyRows : yearlyRows;
  const visibleRows = useMemo(
    () => (showAll ? activeRows : activeRows.slice(0, 24)),
    [activeRows, showAll]
  );

  const csvContent = useMemo(
    () =>
      scheduleToCsv(activeRows, {
        period: granularity === 'monthly' ? 'Period' : 'Year',
        payment: paymentLabel,
        principal: principalLabel,
        interest: interestLabel
      }),
    [activeRows, granularity, paymentLabel, principalLabel, interestLabel]
  );

  const handleDownloadCsv = () => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenameSlug}-${granularity}-schedule.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCsv = async () => {
    try {
      await navigator.clipboard.writeText(csvContent);
      setCopiedCsv(true);
      window.setTimeout(() => setCopiedCsv(false), 1500);
    } catch {
      // Clipboard may be unavailable in headless contexts
    }
  };

  if (yearlyRows.length === 0 && (!monthlyRows || monthlyRows.length === 0)) {
    return null;
  }

  return (
    <div data-testid="m53-schedule-card" className="p-4 jk-surface space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
          <h2 className="font-mono-jk text-xs font-extrabold uppercase">
            {title} ({activeRows.length} {granularity === 'monthly' ? 'periods' : 'years'})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasMonthly && (
            <div className="inline-flex items-center gap-1" role="group" aria-label="Schedule view">
              <button
                type="button"
                onClick={() => {
                  setGranularity('yearly');
                  setShowAll(false);
                }}
                className={`px-2.5 py-1 text-[11px] font-mono-jk font-extrabold uppercase jk-tactile-sm cursor-pointer ${
                  granularity === 'yearly'
                    ? 'bg-[var(--accent-primary)] text-[#111111]'
                    : 'bg-[var(--surface)] text-[var(--ink)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Yearly
              </button>
              <button
                type="button"
                onClick={() => {
                  setGranularity('monthly');
                  setShowAll(false);
                }}
                className={`px-2.5 py-1 text-[11px] font-mono-jk font-extrabold uppercase jk-tactile-sm cursor-pointer ${
                  granularity === 'monthly'
                    ? 'bg-[var(--accent-primary)] text-[#111111]'
                    : 'bg-[var(--surface)] text-[var(--ink)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Monthly
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleCopyCsv()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copiedCsv ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copiedCsv ? 'Copied CSV' : 'Copy CSV'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            data-testid="m53-export-csv"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-start border-collapse font-mono-jk text-xs">
          <thead>
            <tr className="bg-[var(--bg-subtle)]" style={{ borderBlockEnd: 'var(--border)' }}>
              <th className="p-2 text-start font-extrabold">Period</th>
              <th className="p-2 text-end font-extrabold">Opening</th>
              <th className="p-2 text-end font-extrabold">{paymentLabel}</th>
              <th className="p-2 text-end font-extrabold">{principalLabel}</th>
              <th className="p-2 text-end font-extrabold">{interestLabel}</th>
              <th className="p-2 text-end font-extrabold">Ending</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={`${granularity}-${row.period}`} style={{ borderBlockEnd: '1px solid var(--bg-subtle)' }}>
                <td className="p-2 font-bold whitespace-nowrap">{row.label}</td>
                <td className="p-2 text-end whitespace-nowrap">{formatMoney(row.openingBalance, currencySymbol)}</td>
                <td className="p-2 text-end whitespace-nowrap">{formatMoney(row.contributionOrPayment, currencySymbol)}</td>
                <td className="p-2 text-end whitespace-nowrap">{formatMoney(row.principalPart, currencySymbol)}</td>
                <td className="p-2 text-end whitespace-nowrap">{formatMoney(row.interestPart, currencySymbol)}</td>
                <td className="p-2 text-end font-extrabold whitespace-nowrap">{formatMoney(row.endingBalance, currencySymbol)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {activeRows.length > 24 && (
        <div className="flex items-center justify-between pt-1">
          <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
            Showing {visibleRows.length} of {activeRows.length} rows
          </span>
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="px-3 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {showAll ? 'Show first 24 rows' : `Show all ${activeRows.length} rows`}
          </button>
        </div>
      )}
    </div>
  );
}
