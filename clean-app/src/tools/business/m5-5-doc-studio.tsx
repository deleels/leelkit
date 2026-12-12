import { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Printer, RotateCcw, Trash2 } from 'lucide-react';
import {
  computeDocumentTotals,
  createDefaultDocument,
  DOC_TEMPLATES,
  formatMoney,
  generateBusinessDocumentPdf,
  type BusinessDocumentData,
  type DocLineItem,
  type DocSlug
} from '../../engines/document-pdf-gen';
import { M55_CURRENCIES, NumField, type M55ResultMeta } from './m5-5-shared';
import { M55A4Preview } from './m5-5-doc-preview';

const ACCENT_SWATCHES = ['#ffd84d', '#6ee7b7', '#7fd8ff', '#b8f34a', '#7fe3d4', '#ffa94d', '#ff6b5e'] as const;

const INVOICE_CURRENCIES = typeof Intl.supportedValuesOf === 'function'
  ? Intl.supportedValuesOf('currency')
  : ['AUD', 'CAD', 'EUR', 'GBP', 'INR', 'JPY', 'SGD', 'USD'];

export function M55DocStudio({
  docType,
  seededJson,
  onResultMeta
}: {
  docType: DocSlug;
  seededJson: string | null;
  onResultMeta: (meta: M55ResultMeta) => void;
}) {
  const tpl = DOC_TEMPLATES[docType];
  const [doc, setDoc] = useState<BusinessDocumentData>(() => createDefaultDocument(docType));
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    setDoc(createDefaultDocument(docType));
  }, [docType]);

  useEffect(() => {
    if (!seededJson) return;
    try {
      const parsed = JSON.parse(seededJson) as Partial<BusinessDocumentData>;
      if (parsed && typeof parsed === 'object') {
        setDoc((prev) => ({
          ...prev,
          ...parsed,
          items: Array.isArray(parsed.items) && parsed.items.length > 0 ? parsed.items : prev.items
        }));
      }
    } catch {
      setDoc((prev) => ({ ...prev, notes: seededJson.slice(0, 800) }));
    }
  }, [seededJson]);

  const totals = computeDocumentTotals(doc);
  const isPacking = docType === 'packing-slip' && !doc.showPrices;

  const handleDownloadPdf = useCallback(async () => {
    setGenerating(true);
    try {
      const bytes = await generateBusinessDocumentPdf(doc);
      const copyBuffer = new Uint8Array(bytes.byteLength);
      copyBuffer.set(bytes);
      const blob = new Blob([copyBuffer.buffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeNum = (doc.docNumber || docType).replace(/[^a-zA-Z0-9_-]+/g, '-');
      a.href = url;
      a.download = `${docType}-${safeNum}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setGenerating(false);
    }
  }, [doc, docType]);

  useEffect(() => {
    const summaryText = isPacking
      ? `${tpl.title} ${doc.docNumber} · ${totals.totalUnits} units · ${totals.subtotal.toFixed(2)} kg`
      : `${tpl.title} ${doc.docNumber} · ${tpl.totalLabel}: ${formatMoney(totals.grandTotal, doc.currency)}`;
    onResultMeta({
      statusText: summaryText,
      copyPayload: [
        `${tpl.title} (${doc.docNumber})`,
        `${tpl.fromLabel}: ${doc.fromName}`,
        `${tpl.toLabel}: ${doc.toName}`,
        ...doc.items.map((it) => `- ${it.description} (${it.qty} × ${it.unitPrice})`),
        summaryText
      ].join('\n'),
      exportData: {
        content: JSON.stringify(doc, null, 2),
        mime: 'application/json',
        ext: 'json',
        filename: `${docType}-${doc.docNumber || 'document'}.json`
      }
    });
  }, [doc, docType, isPacking, onResultMeta, totals.grandTotal, totals.subtotal, totals.totalUnits, tpl]);

  const addItem = () => {
    setDoc((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `${docType}-item-${Date.now()}-${prev.items.length}`,
          description: 'New Line Item',
          detail: '',
          qty: 1,
          unitPrice: isPacking ? 1 : 100
        }
      ]
    }));
  };

  const updateItem = (id: string, patch: Partial<DocLineItem>) => {
    setDoc((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it))
    }));
  };

  const removeItem = (id: string) => {
    setDoc((prev) => ({
      ...prev,
      items: prev.items.length > 1 ? prev.items.filter((it) => it.id !== id) : prev.items
    }));
  };

  return (
    <div className="space-y-4">
      {/* Action Bar */}
      <div className="p-3 jk-surface flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="m55-download-pdf"
            disabled={generating}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold uppercase bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{generating ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>
          <button
            type="button"
            data-testid="m55-print-doc"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold uppercase bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Print A4</span>
          </button>
          <button
            type="button"
            onClick={() => setDoc(createDefaultDocument(docType))}
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-bold bg-[var(--bg-subtle)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Sample</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1" role="group" aria-label="Document accent color">
            {ACCENT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Accent ${hex}`}
                onClick={() => setDoc((prev) => ({ ...prev, accentHex: hex }))}
                className="w-5 h-5 border border-[var(--line-strong)] cursor-pointer"
                style={{
                  backgroundColor: hex,
                  borderRadius: '4px',
                  transform: doc.accentHex === hex ? 'scale(1.15)' : undefined
                }}
              />
            ))}
          </div>
          {docType === 'invoice-generator' && (
            <label className="flex items-center gap-2 text-xs">
              Brand colour
              <input type="color" value={doc.accentHex} onChange={event => {
                const accentHex = event.target.value;
                setDoc(prev => ({ ...prev, accentHex }));
              }} />
            </label>
          )}
          {!isPacking && (
            <select
              aria-label="Document currency"
              value={doc.currency}
              onChange={(e) => setDoc((prev) => ({ ...prev, currency: e.target.value }))}
              className="jk-select text-xs font-mono-jk"
            >
              {M55_CURRENCIES.map((c) => (
                <option key={c.symbol} value={c.symbol}>
                  {c.label}
                </option>
              ))}
              {docType === 'invoice-generator' && INVOICE_CURRENCIES.map(code => (
                <option key={code} value={code}>{code}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Two-Column Workbench: Editor + Live A4 Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-6 space-y-4">
          {/* Document Details */}
          <div className="p-4 jk-surface space-y-3">
            <h2 className="font-mono-jk text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
              Document Metadata
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="m55-doc-number" className="block text-xs font-extrabold uppercase">
                  {tpl.numberLabel}
                </label>
                <input
                  id="m55-doc-number"
                  type="text"
                  value={doc.docNumber}
                  onChange={(e) => setDoc((p) => ({ ...p, docNumber: e.target.value }))}
                  className="jk-input font-mono-jk"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="m55-doc-ref" className="block text-xs font-extrabold uppercase">
                  {doc.referenceLabel || tpl.refLabel}
                </label>
                <input
                  id="m55-doc-ref"
                  type="text"
                  value={doc.referenceValue}
                  onChange={(e) => setDoc((p) => ({ ...p, referenceValue: e.target.value }))}
                  className="jk-input"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="m55-doc-issue" className="block text-xs font-extrabold uppercase">
                  {tpl.issueLabel}
                </label>
                <input
                  id="m55-doc-issue"
                  type="date"
                  value={doc.issueDate}
                  onChange={(e) => setDoc((p) => ({ ...p, issueDate: e.target.value }))}
                  className="jk-input font-mono-jk"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="m55-doc-due" className="block text-xs font-extrabold uppercase">
                  {tpl.dueLabel}
                </label>
                <input
                  id="m55-doc-due"
                  type="date"
                  value={doc.dueDate}
                  onChange={(e) => setDoc((p) => ({ ...p, dueDate: e.target.value }))}
                  className="jk-input font-mono-jk"
                />
              </div>
            </div>
          </div>

          {/* Parties */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 jk-surface space-y-2.5">
              <h3 className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">
                {tpl.fromLabel}
              </h3>
              <div>
                <label htmlFor="m55-from-name" className="block text-[11px] font-bold mb-1">
                  Name / Company
                </label>
                <input
                  id="m55-from-name"
                  type="text"
                  value={doc.fromName}
                  onChange={(e) => setDoc((p) => ({ ...p, fromName: e.target.value }))}
                  className="jk-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="m55-from-addr" className="block text-[11px] font-bold mb-1">
                  Address
                </label>
                <textarea
                  id="m55-from-addr"
                  rows={2}
                  value={doc.fromAddress}
                  onChange={(e) => setDoc((p) => ({ ...p, fromAddress: e.target.value }))}
                  className="jk-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="m55-from-email" className="block text-[11px] font-bold mb-1">
                  Email / Contact
                </label>
                <input
                  id="m55-from-email"
                  type="text"
                  value={doc.fromEmail}
                  onChange={(e) => setDoc((p) => ({ ...p, fromEmail: e.target.value }))}
                  className="jk-input text-sm font-mono-jk"
                />
              </div>
            </div>

            <div className="p-4 jk-surface space-y-2.5">
              <h3 className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">
                {tpl.toLabel}
              </h3>
              <div>
                <label htmlFor="m55-to-name" className="block text-[11px] font-bold mb-1">
                  Name / Recipient
                </label>
                <input
                  id="m55-to-name"
                  type="text"
                  value={doc.toName}
                  onChange={(e) => setDoc((p) => ({ ...p, toName: e.target.value }))}
                  className="jk-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="m55-to-addr" className="block text-[11px] font-bold mb-1">
                  Address
                </label>
                <textarea
                  id="m55-to-addr"
                  rows={2}
                  value={doc.toAddress}
                  onChange={(e) => setDoc((p) => ({ ...p, toAddress: e.target.value }))}
                  className="jk-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="m55-to-email" className="block text-[11px] font-bold mb-1">
                  Email / Contact
                </label>
                <input
                  id="m55-to-email"
                  type="text"
                  value={doc.toEmail}
                  onChange={(e) => setDoc((p) => ({ ...p, toEmail: e.target.value }))}
                  className="jk-input text-sm font-mono-jk"
                />
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="p-4 jk-surface space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">
                Line Items ({doc.items.length})
              </h3>
              <button
                type="button"
                data-testid="m55-add-item"
                onClick={addItem}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Line Item</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {doc.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 bg-[var(--bg-subtle)] space-y-2"
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-jk text-[11px] font-extrabold text-[var(--ink-muted)]">
                      ITEM #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      disabled={doc.items.length <= 1}
                      aria-label={`Remove item ${idx + 1}`}
                      className="p-1 text-xs font-bold hover:bg-[var(--accent-danger)] hover:text-[#111111] rounded cursor-pointer disabled:opacity-35"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-6">
                      <label htmlFor={`m55-item-desc-${idx}`} className="block text-[11px] font-bold mb-0.5">
                        Description
                      </label>
                      <input
                        id={`m55-item-desc-${idx}`}
                        type="text"
                        value={item.description}
                        onChange={(e) => updateItem(item.id, { description: e.target.value })}
                        className="jk-input text-sm"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label htmlFor={`m55-item-qty-${idx}`} className="block text-[11px] font-bold mb-0.5">
                        {tpl.qtyLabel}
                      </label>
                      <input
                        id={`m55-item-qty-${idx}`}
                        type="number"
                        min={0}
                        step="any"
                        value={item.qty}
                        onChange={(e) => updateItem(item.id, { qty: Math.max(0, parseFloat(e.target.value) || 0) })}
                        className="jk-input text-sm font-mono-jk"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label htmlFor={`m55-item-price-${idx}`} className="block text-[11px] font-bold mb-0.5">
                        {tpl.priceLabel}
                      </label>
                      <input
                        id={`m55-item-price-${idx}`}
                        type="number"
                        min={0}
                        step="any"
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateItem(item.id, { unitPrice: Math.max(0, parseFloat(e.target.value) || 0) })
                        }
                        className="jk-input text-sm font-mono-jk"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`m55-item-detail-${idx}`} className="block text-[11px] font-bold mb-0.5">
                      Detail / SKU / Date
                    </label>
                    <input
                      id={`m55-item-detail-${idx}`}
                      type="text"
                      value={item.detail}
                      onChange={(e) => updateItem(item.id, { detail: e.target.value })}
                      className="jk-input text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Adjustments & Notes */}
          <div className="p-4 jk-surface space-y-3">
            <h3 className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">
              Taxes, Discounts & Notes
            </h3>
            {docType === 'packing-slip' && (
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={doc.showPrices}
                  onChange={(e) => setDoc((p) => ({ ...p, showPrices: e.target.checked }))}
                />
                <span>Show financial totals instead of weight manifest</span>
              </label>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {!isPacking && (
                <>
                  <NumField
                    id="m55-doc-tax"
                    label="Tax Rate (%)"
                    value={doc.taxRatePct}
                    onChange={(v) => setDoc((p) => ({ ...p, taxRatePct: Math.max(0, v) }))}
                  />
                  <div className="space-y-1">
                    <label htmlFor="m55-doc-discount" className="block text-xs font-extrabold uppercase">
                      {tpl.discountLabel}
                    </label>
                    <div className="flex gap-1">
                      <input
                        id="m55-doc-discount"
                        type="number"
                        min={0}
                        step="any"
                        value={doc.discountValue}
                        onChange={(e) =>
                          setDoc((p) => ({ ...p, discountValue: Math.max(0, parseFloat(e.target.value) || 0) }))
                        }
                        className="jk-input font-mono-jk"
                      />
                      <select
                        aria-label="Discount type"
                        value={doc.discountType}
                        onChange={(e) =>
                          setDoc((p) => ({ ...p, discountType: e.target.value as 'percent' | 'flat' }))
                        }
                        className="jk-select text-xs font-mono-jk"
                      >
                        <option value="flat">{doc.currency}</option>
                        <option value="percent">%</option>
                      </select>
                    </div>
                  </div>
                </>
              )}
              <NumField
                id="m55-doc-shipping"
                label={tpl.shippingLabel}
                value={doc.shippingAmount}
                onChange={(v) => setDoc((p) => ({ ...p, shippingAmount: Math.max(0, v) }))}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="m55-doc-notes" className="block text-xs font-extrabold uppercase">
                Notes & Payment Terms
              </label>
              <textarea
                id="m55-doc-notes"
                rows={3}
                value={doc.notes}
                onChange={(e) => setDoc((p) => ({ ...p, notes: e.target.value }))}
                className="jk-input text-sm"
              />
            </div>
          </div>
        </div>

        {/* Live A4 Preview */}
        <div className="xl:col-span-6 xl:sticky xl:top-16">
          <div className="mb-2 flex items-center justify-between font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">
            <span>Live A4 Preview</span>
            <span>{doc.items.length} item(s)</span>
          </div>
          <M55A4Preview doc={doc} />
        </div>
      </div>
    </div>
  );
}
