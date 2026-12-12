import { useEffect, useMemo, useState } from 'react';
import {
  CURRENCY_SPECS,
  calculateDiscount,
  calculateTip,
  calculateVat,
  convertAmountToWords,
  formatMoney,
  type CurrencyCode,
  type WordsCasing
} from '../../engines/finance-calculators';
import { ErrorAlert, StatCard, type ToolResultMeta } from './batch-m5-3-schedule';

export type EverydayMode = 'amount-in-words' | 'discount' | 'vat' | 'tip';

export interface EverydayPanelProps {
  mode: EverydayMode;
  currencySymbol: string;
  seededNumber?: string | null;
  onResultMeta: (meta: ToolResultMeta) => void;
}

export function BatchM53EverydayPanel({
  mode,
  currencySymbol,
  seededNumber,
  onResultMeta
}: EverydayPanelProps) {
  const [amountStr, setAmountStr] = useState<string>('125430.75');
  const [wordsCurrency, setWordsCurrency] = useState<CurrencyCode>('USD');
  const [casing, setCasing] = useState<WordsCasing>('title');
  const [appendOnly, setAppendOnly] = useState<boolean>(true);

  const [origPrice, setOrigPrice] = useState<string>('120');
  const [discPct, setDiscPct] = useState<string>('25');
  const [extraDiscPct, setExtraDiscPct] = useState<string>('10');
  const [discTaxPct, setDiscTaxPct] = useState<string>('0');

  const [vatAmount, setVatAmount] = useState<string>('100');
  const [vatRate, setVatRate] = useState<string>('20');
  const [vatMode, setVatMode] = useState<'add' | 'remove'>('add');

  const [tipBill, setTipBill] = useState<string>('85');
  const [tipPct, setTipPct] = useState<string>('18');
  const [tipSplit, setTipSplit] = useState<string>('2');
  const [tipTaxPct, setTipTaxPct] = useState<string>('0');
  const [tipPreTax, setTipPreTax] = useState<boolean>(true);
  const [tipRound, setTipRound] = useState<'none' | 'up' | 'nearest'>('none');

  useEffect(() => {
    if (!seededNumber) return;
    if (mode === 'amount-in-words') setAmountStr(seededNumber);
    else if (mode === 'discount') setOrigPrice(seededNumber);
    else if (mode === 'vat') setVatAmount(seededNumber);
    else if (mode === 'tip') setTipBill(seededNumber);
  }, [seededNumber, mode]);

  const wordsState = useMemo(() => {
    if (mode !== 'amount-in-words') return null;
    try {
      return {
        error: null,
        result: convertAmountToWords(amountStr, { currency: wordsCurrency, casing, appendOnly })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid amount.', result: null };
    }
  }, [mode, amountStr, wordsCurrency, casing, appendOnly]);

  const discState = useMemo(() => {
    if (mode !== 'discount') return null;
    try {
      return {
        error: null,
        result: calculateDiscount({
          originalPrice: Number(origPrice),
          discountPercent: Number(discPct),
          extraDiscountPercent: Number(extraDiscPct) || 0,
          taxPercent: Number(discTaxPct) || 0
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid discount inputs.', result: null };
    }
  }, [mode, origPrice, discPct, extraDiscPct, discTaxPct]);

  const vatState = useMemo(() => {
    if (mode !== 'vat') return null;
    try {
      return {
        error: null,
        result: calculateVat({
          amount: Number(vatAmount),
          vatRatePercent: Number(vatRate),
          mode: vatMode
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid VAT inputs.', result: null };
    }
  }, [mode, vatAmount, vatRate, vatMode]);

  const tipState = useMemo(() => {
    if (mode !== 'tip') return null;
    try {
      return {
        error: null,
        result: calculateTip({
          billAmount: Number(tipBill),
          tipPercent: Number(tipPct),
          splitCount: Number(tipSplit),
          taxPercent: Number(tipTaxPct) || 0,
          tipOnPreTax: tipPreTax,
          roundPerPerson: tipRound
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid tip inputs.', result: null };
    }
  }, [mode, tipBill, tipPct, tipSplit, tipTaxPct, tipPreTax, tipRound]);

  useEffect(() => {
    if (mode === 'amount-in-words' && wordsState) {
      if (wordsState.error) onResultMeta({ statusText: wordsState.error, copyPayload: '', exportData: null });
      else if (wordsState.result) {
        onResultMeta({
          statusText: `${wordsState.result.formattedNumeric} → ${wordsState.result.words}`,
          copyPayload: wordsState.result.words,
          exportData: { content: JSON.stringify(wordsState.result, null, 2), ext: 'json', mime: 'application/json;charset=utf-8' }
        });
      }
    } else if (mode === 'discount' && discState) {
      if (discState.error) onResultMeta({ statusText: discState.error, copyPayload: '', exportData: null });
      else if (discState.result) {
        const r = discState.result;
        const txt = `Final: ${formatMoney(r.finalPrice, currencySymbol)} · Saved: ${formatMoney(r.totalSavings, currencySymbol)} (${r.effectiveDiscountPercent}%)`;
        onResultMeta({ statusText: txt, copyPayload: txt, exportData: { content: JSON.stringify(r, null, 2), ext: 'json', mime: 'application/json;charset=utf-8' } });
      }
    } else if (mode === 'vat' && vatState) {
      if (vatState.error) onResultMeta({ statusText: vatState.error, copyPayload: '', exportData: null });
      else if (vatState.result) {
        const r = vatState.result;
        const txt = `Net: ${formatMoney(r.netAmount, currencySymbol)} · VAT: ${formatMoney(r.vatAmount, currencySymbol)} · Gross: ${formatMoney(r.grossAmount, currencySymbol)}`;
        onResultMeta({ statusText: txt, copyPayload: txt, exportData: { content: JSON.stringify(r, null, 2), ext: 'json', mime: 'application/json;charset=utf-8' } });
      }
    } else if (mode === 'tip' && tipState) {
      if (tipState.error) onResultMeta({ statusText: tipState.error, copyPayload: '', exportData: null });
      else if (tipState.result) {
        const r = tipState.result;
        const txt = `Tip: ${formatMoney(r.tipAmount, currencySymbol)} · Total: ${formatMoney(r.totalBill, currencySymbol)} · Per Person: ${formatMoney(r.perPersonTotal, currencySymbol)}`;
        onResultMeta({ statusText: txt, copyPayload: txt, exportData: { content: JSON.stringify(r, null, 2), ext: 'json', mime: 'application/json;charset=utf-8' } });
      }
    }
  }, [mode, wordsState, discState, vatState, tipState, currencySymbol, onResultMeta]);

  if (mode === 'amount-in-words') {
    const res = wordsState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono-jk text-[11px] font-bold uppercase text-[var(--ink-muted)] me-1">Quick:</span>
            {[
              { label: '$1,250.50 USD', val: '1250.50', cur: 'USD' as const },
              { label: '₹1,25,000.75 INR', val: '125000.75', cur: 'INR' as const },
              { label: '₹2,50,00,000 INR (Crore)', val: '25000000', cur: 'INR' as const },
              { label: '€9,999.99 EUR', val: '9999.99', cur: 'EUR' as const },
              { label: '£420.05 GBP', val: '420.05', cur: 'GBP' as const },
              { label: '¥150,000 JPY', val: '150000', cur: 'JPY' as const }
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setAmountStr(p.val);
                  setWordsCurrency(p.cur);
                }}
                className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5 lg:col-span-2">
              <label htmlFor="m53-words-amount" className="block font-mono-jk text-xs font-extrabold uppercase">Amount</label>
              <input id="m53-words-amount" type="text" inputMode="decimal" value={amountStr} onChange={(e) => setAmountStr(e.target.value)} placeholder="e.g. 125430.75" className="jk-input font-mono-jk font-bold text-base" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-words-currency" className="block font-mono-jk text-xs font-extrabold uppercase">Currency System</label>
              <select id="m53-words-currency" value={wordsCurrency} onChange={(e) => setWordsCurrency(e.target.value as CurrencyCode)} className="jk-select w-full">
                {Object.values(CURRENCY_SPECS).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.symbol} {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-words-casing" className="block font-mono-jk text-xs font-extrabold uppercase">Text Case</label>
              <select id="m53-words-casing" value={casing} onChange={(e) => setCasing(e.target.value as WordsCasing)} className="jk-select w-full">
                <option value="title">Title Case</option>
                <option value="sentence">Sentence case</option>
                <option value="upper">UPPERCASE</option>
                <option value="lower">lowercase</option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={appendOnly} onChange={(e) => setAppendOnly(e.target.checked)} />
            <span>Append &ldquo;Only&rdquo; (cheque / invoice style)</span>
          </label>
          <ErrorAlert message={wordsState?.error} />
        </div>

        {res && (
          <div data-testid="m53-primary-output" className="space-y-3">
            <div className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-jk text-xs font-extrabold uppercase">
                  {res.currency.code} · {res.currency.grouping === 'indian' ? 'Indian Lakh/Crore System' : 'International System'}
                </span>
                <span className="jk-pill bg-[var(--surface)] text-[var(--ink)]">{res.formattedNumeric}</span>
              </div>
              <div className="text-lg sm:text-2xl font-extrabold leading-snug break-words">{res.words}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <StatCard label="Major Unit" value={res.majorWords} sublabel={`Integer: ${res.majorValue}`} />
              <StatCard
                label="Subunit (Cents / Paise)"
                value={res.minorWords || (res.currency.decimals === 0 ? 'None (0 decimals)' : `Zero ${res.currency.minorPlural}`)}
                sublabel={res.currency.decimals > 0 ? `Subunit value: ${res.minorValue}/100` : 'JPY uses integer yen'}
                accent="mint"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'discount') {
    const res = discState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-disc-price" className="block font-mono-jk text-xs font-extrabold uppercase">Original Price ({currencySymbol})</label>
              <input id="m53-disc-price" type="number" min={0} step="0.01" value={origPrice} onChange={(e) => setOrigPrice(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-disc-pct" className="block font-mono-jk text-xs font-extrabold uppercase">Discount (%)</label>
              <input id="m53-disc-pct" type="number" min={0} max={100} value={discPct} onChange={(e) => setDiscPct(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-disc-extra" className="block font-mono-jk text-xs font-extrabold uppercase">Extra Coupon (%)</label>
              <input id="m53-disc-extra" type="number" min={0} max={100} value={extraDiscPct} onChange={(e) => setExtraDiscPct(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-disc-tax" className="block font-mono-jk text-xs font-extrabold uppercase">Sales Tax (%)</label>
              <input id="m53-disc-tax" type="number" min={0} max={100} step="0.1" value={discTaxPct} onChange={(e) => setDiscTaxPct(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
          </div>
          <ErrorAlert message={discState?.error} />
        </div>

        {res && (
          <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Final Price" value={formatMoney(res.finalPrice, currencySymbol)} sublabel={res.taxAmount > 0 ? `Includes ${formatMoney(res.taxAmount, currencySymbol)} tax` : 'Pre-tax total'} accent="yellow" />
            <StatCard label="Total Savings" value={formatMoney(res.totalSavings, currencySymbol)} sublabel={`${res.effectiveDiscountPercent}% combined off`} accent="mint" />
            <StatCard label="After 1st Discount" value={formatMoney(res.priceAfterFirst, currencySymbol)} sublabel={`-${formatMoney(res.firstDiscountAmount, currencySymbol)}`} />
            <StatCard label="Extra Coupon Saved" value={formatMoney(res.extraDiscountAmount, currencySymbol)} sublabel={`Subtotal: ${formatMoney(res.subtotalAfterDiscounts, currencySymbol)}`} />
          </div>
        )}
      </div>
    );
  }

  if (mode === 'vat') {
    const res = vatState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {([
                { id: 'add', label: 'Add VAT (Net → Gross)' },
                { id: 'remove', label: 'Remove VAT (Gross → Net)' }
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setVatMode(m.id)}
                  className={`px-3 py-1.5 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${
                    vatMode === m.id ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)] text-[var(--ink)]'
                  }`}
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[5, 10, 12, 15, 18, 20, 21, 25].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setVatRate(String(r))}
                  className="px-2 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {r}%
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-vat-amount" className="block font-mono-jk text-xs font-extrabold uppercase">
                {vatMode === 'add' ? `Net Amount Excl. VAT (${currencySymbol})` : `Gross Amount Incl. VAT (${currencySymbol})`}
              </label>
              <input id="m53-vat-amount" type="number" min={0} step="0.01" value={vatAmount} onChange={(e) => setVatAmount(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-vat-rate" className="block font-mono-jk text-xs font-extrabold uppercase">VAT / GST Rate (%)</label>
              <input id="m53-vat-rate" type="number" min={0} max={100} step="0.5" value={vatRate} onChange={(e) => setVatRate(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
          </div>
          <ErrorAlert message={vatState?.error} />
        </div>

        {res && (
          <div data-testid="m53-primary-output" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatCard label="Net Price (Excl. VAT)" value={formatMoney(res.netAmount, currencySymbol)} accent={vatMode === 'remove' ? 'yellow' : 'none'} />
            <StatCard label={`VAT Amount (${res.effectiveVatPercent}%)`} value={formatMoney(res.vatAmount, currencySymbol)} accent="mint" />
            <StatCard label="Gross Price (Incl. VAT)" value={formatMoney(res.grossAmount, currencySymbol)} accent={vatMode === 'add' ? 'yellow' : 'none'} />
          </div>
        )}
      </div>
    );
  }

  const res = tipState?.result;
  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 jk-surface space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono-jk text-[11px] font-bold uppercase text-[var(--ink-muted)] me-1">Tip %:</span>
          {[10, 15, 18, 20, 22, 25].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setTipPct(String(p))}
              className={`px-2.5 py-1 text-xs font-mono-jk font-bold jk-tactile-sm cursor-pointer ${
                Number(tipPct) === p ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
              }`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {p}%
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="m53-tip-bill" className="block font-mono-jk text-xs font-extrabold uppercase">Bill Amount ({currencySymbol})</label>
            <input id="m53-tip-bill" type="number" min={0} step="0.01" value={tipBill} onChange={(e) => setTipBill(e.target.value)} className="jk-input font-mono-jk font-bold" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="m53-tip-pct" className="block font-mono-jk text-xs font-extrabold uppercase">Tip (%)</label>
            <input id="m53-tip-pct" type="number" min={0} max={200} value={tipPct} onChange={(e) => setTipPct(e.target.value)} className="jk-input font-mono-jk font-bold" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="m53-tip-split" className="block font-mono-jk text-xs font-extrabold uppercase">Split Between</label>
            <input id="m53-tip-split" type="number" min={1} max={200} value={tipSplit} onChange={(e) => setTipSplit(e.target.value)} className="jk-input font-mono-jk font-bold" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="m53-tip-round" className="block font-mono-jk text-xs font-extrabold uppercase">Rounding</label>
            <select id="m53-tip-round" value={tipRound} onChange={(e) => setTipRound(e.target.value as 'none' | 'up' | 'nearest')} className="jk-select w-full">
              <option value="none">Exact cents</option>
              <option value="up">Round up per person</option>
              <option value="nearest">Nearest whole unit</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-bold">
            <span>Tax %:</span>
            <input type="number" min={0} max={100} value={tipTaxPct} onChange={(e) => setTipTaxPct(e.target.value)} className="jk-input w-20 py-1 text-xs font-mono-jk font-bold" />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={tipPreTax} onChange={(e) => setTipPreTax(e.target.checked)} />
            <span>Calculate tip on pre-tax subtotal</span>
          </label>
        </div>
        <ErrorAlert message={tipState?.error} />
      </div>

      {res && (
        <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Per Person Total" value={formatMoney(res.perPersonTotal, currencySymbol)} sublabel={`Tip: ${formatMoney(res.perPersonTip, currencySymbol)} / person`} accent="yellow" />
          <StatCard label="Total Tip" value={formatMoney(res.tipAmount, currencySymbol)} sublabel={`Effective: ${res.effectiveTipPercent}%`} accent="mint" />
          <StatCard label="Grand Total" value={formatMoney(res.totalBill, currencySymbol)} />
          <StatCard label="Tax Included" value={formatMoney(res.taxAmount, currencySymbol)} sublabel={`Bill: ${formatMoney(res.subtotal, currencySymbol)}`} />
        </div>
      )}
    </div>
  );
}
