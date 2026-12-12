import type { ReactNode } from 'react';

export interface M55ResultMeta {
  statusText: string;
  copyPayload: string;
  exportData: {
    content: string | Uint8Array;
    mime: string;
    ext: string;
    filename?: string;
  } | null;
}

export const M55_CURRENCIES = [
  { symbol: '$', label: '$ USD' },
  { symbol: '€', label: '€ EUR' },
  { symbol: '£', label: '£ GBP' },
  { symbol: '₹', label: '₹ INR' },
  { symbol: '¥', label: '¥ JPY' }
] as const;

export function fmtNum(val: number, decimals = 2): string {
  const safe = Number.isFinite(val) ? val : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export function fmtInt(val: number): string {
  const safe = Number.isFinite(val) ? Math.round(val) : 0;
  return safe.toLocaleString('en-US');
}

export function NumField({
  id,
  label,
  value,
  onChange,
  min = 0,
  step = 'any',
  hint
}: {
  id: string;
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  step?: string;
  hint?: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-extrabold uppercase tracking-wide">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={min}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          onChange(Number.isFinite(parsed) ? parsed : 0);
        }}
        className="jk-input font-mono-jk"
      />
      {hint && <p className="text-[11px] text-[var(--ink-muted)]">{hint}</p>}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  sub,
  accent,
  primary
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
  primary?: boolean;
}) {
  return (
    <div
      data-testid={primary ? 'm55-primary-output' : undefined}
      className="p-3.5 jk-surface space-y-1"
      style={accent ? { backgroundColor: accent, color: '#111111', border: 'var(--border-on-accent)' } : undefined}
    >
      <div
        className="font-mono-jk text-[11px] font-extrabold uppercase tracking-wide"
        style={accent ? { color: '#111111', opacity: 0.78 } : { color: 'var(--ink-muted)' }}
      >
        {label}
      </div>
      <div className="text-xl sm:text-2xl font-extrabold font-mono-jk tracking-tight break-words">
        {value}
      </div>
      {sub && (
        <div
          className="text-xs font-semibold"
          style={accent ? { color: '#111111', opacity: 0.85 } : { color: 'var(--ink-muted)' }}
        >
          {sub}
        </div>
      )}
    </div>
  );
}

export function ScenarioTable({
  title,
  headers,
  rows,
  onExportCsv,
  extraActions
}: {
  title: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  onExportCsv: () => void;
  extraActions?: ReactNode;
}) {
  return (
    <div data-testid="m55-scenario-table" className="jk-surface overflow-hidden">
      <div
        className="px-4 py-2.5 bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-2"
        style={{ borderBlockEnd: 'var(--border)' }}
      >
        <h3 className="text-xs font-extrabold uppercase tracking-wider font-mono-jk">{title}</h3>
        <div className="flex items-center gap-2">
          {extraActions}
          <button
            type="button"
            data-testid="m55-export-csv"
            onClick={onExportCsv}
            className="px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Export CSV
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-start border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-[var(--surface-raised)]" style={{ borderBlockEnd: 'var(--border)' }}>
              {headers.map((h) => (
                <th key={h} className="px-3 py-2 text-start font-mono-jk text-[11px] font-extrabold uppercase">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className={rIdx % 2 === 1 ? 'bg-[var(--bg-subtle)]' : 'bg-[var(--surface)]'}
                style={{ borderBlockEnd: '1px solid var(--ink-muted)' }}
              >
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3 py-2 font-mono-jk font-semibold whitespace-nowrap">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
