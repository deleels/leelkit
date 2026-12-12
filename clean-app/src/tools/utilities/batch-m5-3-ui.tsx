import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import { M53_TOOL_SPECS } from '../../engines/finance-calculators';
import type { ToolResultMeta } from './batch-m5-3-schedule';
import { BatchM53GrowthPanel, type GrowthMode } from './batch-m5-3-growth-ui';
import { BatchM53RatesPanel, type RatesMode } from './batch-m5-3-rates-ui';
import { BatchM53EverydayPanel, type EverydayMode } from './batch-m5-3-everyday-ui';
import { BatchM53BillsPanel, type BillsMode } from './batch-m5-3-bills-ui';
import { lazyComponent } from '../../utils/lazy-component';

const BatchM53LoansPanel = lazyComponent(() => import('./batch-m5-3-loans-ui').then((m) => m.BatchM53LoansPanel));

const CURRENCY_SYMBOLS = [
  { symbol: '$', label: '$ USD' },
  { symbol: '€', label: '€ EUR' },
  { symbol: '£', label: '£ GBP' },
  { symbol: '₹', label: '₹ INR' },
  { symbol: '¥', label: '¥ JPY' }
] as const;

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

export default function BatchM53Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const spec = M53_TOOL_SPECS[tool.slug] ?? M53_TOOL_SPECS['loan-calculator'];
  const { setStatusText, setHeaderActions } = useToolShell();

  const [currencySymbol, setCurrencySymbol] = useState<string>(
    tool.slug === 'emi-calculator' || tool.slug === 'sip-calculator' ? '₹' : '$'
  );
  const [seededNumber, setSeededNumber] = useState<string | null>(null);
  const [resultMeta, setResultMeta] = useState<ToolResultMeta>({
    statusText: '',
    copyPayload: '',
    exportData: null
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCurrencySymbol(
      tool.slug === 'emi-calculator' || tool.slug === 'sip-calculator' ? '₹' : '$'
    );
    setSeededNumber(null);
    setCopied(false);
  }, [tool.slug]);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      const match = txt.match(/-?\d+(?:\.\d+)?/);
      if (match) {
        setSeededNumber(match[0]);
      }
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const handleResultMeta = useCallback((meta: ToolResultMeta) => {
    setResultMeta(meta);
  }, []);

  useEffect(() => {
    if (resultMeta.statusText) {
      setStatusText(resultMeta.statusText);
    }
  }, [resultMeta.statusText, setStatusText]);

  const handleCopy = useCallback(async () => {
    if (!resultMeta.copyPayload) return;
    try {
      await navigator.clipboard.writeText(resultMeta.copyPayload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be unavailable in non-secure test contexts
    }
  }, [resultMeta.copyPayload]);

  const handleExport = useCallback(() => {
    if (!resultMeta.exportData) return;
    const blob = new Blob([resultMeta.exportData.content], { type: resultMeta.exportData.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tool.slug}.${resultMeta.exportData.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [resultMeta.exportData, tool.slug]);

  useEffect(() => {
    setHeaderActions(
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void handleCopy()}
          disabled={!resultMeta.copyPayload}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
        <button
          type="button"
          onClick={handleExport}
          disabled={!resultMeta.exportData}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [setHeaderActions, handleCopy, handleExport, resultMeta.copyPayload, resultMeta.exportData, copied]);

  const isLoanMode = spec.mode === 'loan' || spec.mode === 'mortgage' || spec.mode === 'emi';
  const isGrowthMode =
    spec.mode === 'compound-interest' || spec.mode === 'sip' || spec.mode === 'savings-goal';
  const isRatesMode =
    spec.mode === 'simple-interest' ||
    spec.mode === 'cagr' ||
    spec.mode === 'inflation' ||
    spec.mode === 'rule-of-72';
  const isEverydayMode =
    spec.mode === 'amount-in-words' ||
    spec.mode === 'discount' ||
    spec.mode === 'vat' ||
    spec.mode === 'tip';

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      {spec.mode !== 'amount-in-words' && (
        <div className="px-3 py-2 jk-surface flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">
            Display Currency
          </span>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Display currency">
            {CURRENCY_SYMBOLS.map((c) => (
              <button
                key={c.symbol}
                type="button"
                onClick={() => setCurrencySymbol(c.symbol)}
                className={`px-2.5 py-1 text-xs font-mono-jk font-extrabold jk-tactile-sm cursor-pointer ${
                  currencySymbol === c.symbol
                    ? 'bg-[var(--ink)] text-[var(--surface)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {isLoanMode && (
        <BatchM53LoansPanel
          mode={spec.mode as 'loan' | 'mortgage' | 'emi'}
          slug={tool.slug}
          currencySymbol={currencySymbol}
          seededNumber={seededNumber}
          onResultMeta={handleResultMeta}
        />
      )}

      {isGrowthMode && (
        <BatchM53GrowthPanel
          mode={spec.mode as GrowthMode}
          slug={tool.slug}
          currencySymbol={currencySymbol}
          seededNumber={seededNumber}
          onResultMeta={handleResultMeta}
        />
      )}

      {isRatesMode && (
        <BatchM53RatesPanel
          mode={spec.mode as RatesMode}
          slug={tool.slug}
          currencySymbol={currencySymbol}
          seededNumber={seededNumber}
          onResultMeta={handleResultMeta}
        />
      )}

      {isEverydayMode && (
        <BatchM53EverydayPanel
          mode={spec.mode as EverydayMode}
          currencySymbol={currencySymbol}
          seededNumber={seededNumber}
          onResultMeta={handleResultMeta}
        />
      )}

      {!isLoanMode && !isGrowthMode && !isRatesMode && !isEverydayMode && (
        <BatchM53BillsPanel
          mode={spec.mode as BillsMode}
          currencySymbol={currencySymbol}
          seededNumber={seededNumber}
          onResultMeta={handleResultMeta}
        />
      )}
    </div>
  );
}
