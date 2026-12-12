import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import type { DocSlug } from '../../engines/document-pdf-gen';
import { M55_CURRENCIES, type M55ResultMeta } from './m5-5-shared';
import { M55CalcCommercePanel, type CommerceCalcMode } from './m5-5-calc-commerce';
import { M55CalcAdsPanel, type AdsCalcMode } from './m5-5-calc-ads';
import { M55CalcCompPanel, type CompCalcMode } from './m5-5-calc-comp';
import { lazyComponent } from '../../utils/lazy-component';

const M55DocStudio = lazyComponent(() => import('./m5-5-doc-studio').then((m) => m.M55DocStudio));

const DOC_SLUGS = new Set<string>([
  'bill-generator',
  'credit-note',
  'expense-report',
  'invoice-generator',
  'invoice-hours',
  'packing-slip',
  'proforma-invoice',
  'purchase-order',
  'quote-generator',
  'receipt-generator'
]);

const COMMERCE_SLUGS = new Set<string>([
  'break-even-calculator',
  'profit-margin',
  'markup-calculator',
  'revenue-calculator',
  'roi-calculator'
]);

const ADS_SLUGS = new Set<string>([
  'conversion-rate',
  'cpc-calculator',
  'cpm-calculator',
  'ctr-calculator',
  'roas-calculator'
]);

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

export default function BatchM55Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const activeKey = tool.slug;
  const isDocTool = DOC_SLUGS.has(activeKey);
  const { setStatusText, setHeaderActions } = useToolShell();

  const [currencySymbol, setCurrencySymbol] = useState<string>('$');
  const [seededNumber, setSeededNumber] = useState<string | null>(null);
  const [seededJson, setSeededJson] = useState<string | null>(null);
  const [resultMeta, setResultMeta] = useState<M55ResultMeta>({
    statusText: '',
    copyPayload: '',
    exportData: null
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSeededNumber(null);
    setSeededJson(null);
    setCopied(false);
  }, [activeKey]);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      if (isDocTool) {
        setSeededJson(txt);
      } else {
        const match = txt.match(/-?\d+(?:\.\d+)?/);
        if (match) setSeededNumber(match[0]);
      }
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, isDocTool, onClearInitialFile]);

  const handleResultMeta = useCallback((meta: M55ResultMeta) => {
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
    const raw = resultMeta.exportData.content;
    const payload: BlobPart =
      typeof raw === 'string' ? raw : new Uint8Array(raw).buffer;
    const blob = new Blob([payload], { type: resultMeta.exportData.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = resultMeta.exportData.filename ?? `${activeKey}.${resultMeta.exportData.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [resultMeta.exportData, activeKey]);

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
          <span>{isDocTool ? 'Export JSON' : 'Export'}</span>
        </button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [setHeaderActions, handleCopy, handleExport, resultMeta.copyPayload, resultMeta.exportData, copied, isDocTool]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {!isDocTool && (
        <div className="px-3 py-2 jk-surface flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">
            Display Currency
          </span>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Display currency">
            {M55_CURRENCIES.map((c) => (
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

      {isDocTool ? (
        <M55DocStudio
          docType={activeKey as DocSlug}
          seededJson={seededJson}
          onResultMeta={handleResultMeta}
        />
      ) : COMMERCE_SLUGS.has(activeKey) ? (
        <M55CalcCommercePanel
          mode={activeKey as CommerceCalcMode}
          currencySymbol={currencySymbol}
          seededNumber={seededNumber}
          onResultMeta={handleResultMeta}
        />
      ) : ADS_SLUGS.has(activeKey) ? (
        <M55CalcAdsPanel
          mode={activeKey as AdsCalcMode}
          currencySymbol={currencySymbol}
          seededNumber={seededNumber}
          onResultMeta={handleResultMeta}
        />
      ) : (
        <M55CalcCompPanel
          mode={activeKey as CompCalcMode}
          currencySymbol={currencySymbol}
          seededNumber={seededNumber}
          onResultMeta={handleResultMeta}
        />
      )}
    </div>
  );
}
