import {
  computeDocumentTotals,
  DOC_TEMPLATES,
  formatMoney,
  type BusinessDocumentData
} from '../../engines/document-pdf-gen';

export function M55A4Preview({ doc }: { doc: BusinessDocumentData }) {
  const tpl = DOC_TEMPLATES[doc.slug];
  const totals = computeDocumentTotals(doc);
  const isPacking = doc.slug === 'packing-slip' && !doc.showPrices;

  return (
    <div className="space-y-3">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #m55-print-sheet, #m55-print-sheet * { visibility: visible !important; }
          #m55-print-sheet {
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            padding: 12mm !important;
          }
        }
      `}</style>
      <div
        id="m55-print-sheet"
        data-testid="m55-a4-preview"
        className="bg-white text-[#111111] border border-[var(--line-strong)] p-5 sm:p-7 space-y-5"
        style={{
          boxShadow: 'var(--shadow-lg)',
          borderRadius: '4px',
          minHeight: '640px'
        }}
      >
        {/* Neo-brutalist A4 Banner */}
        <div
          className="p-4 border border-[var(--line-strong)] flex flex-wrap items-start justify-between gap-3"
          style={{ backgroundColor: doc.accentHex || tpl.accentHex }}
        >
          <div>
            <div className="text-xl sm:text-2xl font-extrabold tracking-tight leading-none">{tpl.title}</div>
            <div className="mt-1.5 inline-block px-2 py-0.5 bg-[#111111] text-white font-mono-jk text-[10px] font-bold tracking-wider">
              {tpl.badge}
            </div>
          </div>
          <div className="text-end font-mono-jk text-xs">
            <div className="font-extrabold text-sm">
              {tpl.numberLabel}: {doc.docNumber || '—'}
            </div>
            <div className="mt-0.5">
              {tpl.issueLabel}: {doc.issueDate || '—'}
            </div>
          </div>
        </div>

        {/* Metadata Strip */}
        <div className="grid grid-cols-3 border border-[var(--line-strong)] bg-[#f6f3ec] divide-x-2 divide-[#111111] text-xs">
          <div className="p-2.5">
            <div className="font-mono-jk text-[10px] font-bold uppercase text-[#4a4740]">{tpl.issueLabel}</div>
            <div className="font-extrabold mt-0.5">{doc.issueDate || '—'}</div>
          </div>
          <div className="p-2.5">
            <div className="font-mono-jk text-[10px] font-bold uppercase text-[#4a4740]">{tpl.dueLabel}</div>
            <div className="font-extrabold mt-0.5">{doc.dueDate || '—'}</div>
          </div>
          <div className="p-2.5">
            <div className="font-mono-jk text-[10px] font-bold uppercase text-[#4a4740]">
              {doc.referenceLabel || tpl.refLabel}
            </div>
            <div className="font-extrabold mt-0.5 break-words">{doc.referenceValue || '—'}</div>
          </div>
        </div>

        {/* Parties */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 border border-[var(--line-strong)] space-y-1">
            <div className="font-mono-jk text-[10px] font-extrabold uppercase text-[#4a4740]">{tpl.fromLabel}</div>
            <div className="font-extrabold text-sm">{doc.fromName || '—'}</div>
            <div className="whitespace-pre-line text-[#333333] leading-snug">{doc.fromAddress}</div>
            {doc.fromEmail && <div className="font-mono-jk text-[11px] text-[#4a4740]">{doc.fromEmail}</div>}
          </div>
          <div className="p-3 border border-[var(--line-strong)] space-y-1">
            <div className="font-mono-jk text-[10px] font-extrabold uppercase text-[#4a4740]">{tpl.toLabel}</div>
            <div className="font-extrabold text-sm">{doc.toName || '—'}</div>
            <div className="whitespace-pre-line text-[#333333] leading-snug">{doc.toAddress}</div>
            {doc.toEmail && <div className="font-mono-jk text-[11px] text-[#4a4740]">{doc.toEmail}</div>}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="border border-[var(--line-strong)] overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="bg-[#111111] text-white font-mono-jk text-[10px] uppercase">
                <th className="px-3 py-2 text-start">Description</th>
                <th className="px-2.5 py-2 text-end">{tpl.qtyLabel}</th>
                <th className="px-2.5 py-2 text-end">{tpl.priceLabel}</th>
                <th className="px-3 py-2 text-end">{isPacking ? 'Weight' : 'Amount'}</th>
              </tr>
            </thead>
            <tbody>
              {doc.items.map((item, idx) => {
                const lineTotal =
                  (Number.isFinite(item.qty) ? item.qty : 0) * (Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
                return (
                  <tr
                    key={item.id}
                    className={idx % 2 === 1 ? 'bg-[#f6f3ec]' : 'bg-white'}
                    style={{ borderBlockEnd: '1px solid #d4cfc3' }}
                  >
                    <td className="px-3 py-2 align-top">
                      <div className="font-bold text-[#111111]">{item.description || 'Untitled Item'}</div>
                      {item.detail && <div className="text-[11px] text-[#4a4740]">{item.detail}</div>}
                    </td>
                    <td className="px-2.5 py-2 text-end font-mono-jk align-top">{item.qty}</td>
                    <td className="px-2.5 py-2 text-end font-mono-jk align-top">
                      {isPacking ? `${item.unitPrice.toFixed(2)} kg` : formatMoney(item.unitPrice, doc.currency)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono-jk font-bold align-top">
                      {isPacking ? `${lineTotal.toFixed(2)} kg` : formatMoney(lineTotal, doc.currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Notes + Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
          <div className="p-3 border border-[var(--line-strong)] bg-[#f6f3ec] text-xs space-y-1">
            <div className="font-mono-jk text-[10px] font-extrabold uppercase text-[#4a4740]">Notes & Terms</div>
            <p className="text-[#222222] whitespace-pre-line leading-relaxed">{doc.notes || '—'}</p>
          </div>
          <div className="border border-[var(--line-strong)] text-xs divide-y divide-[#d4cfc3]" data-testid="m55-primary-output">
            {isPacking ? (
              <>
                <div className="px-3 py-2 flex justify-between font-mono-jk">
                  <span>Line Items</span>
                  <span className="font-bold">{doc.items.length}</span>
                </div>
                <div className="px-3 py-2 flex justify-between font-mono-jk">
                  <span>Total Units Shipped</span>
                  <span className="font-bold">{totals.totalUnits}</span>
                </div>
                <div className="px-3 py-2 flex justify-between font-mono-jk">
                  <span>{tpl.shippingLabel}</span>
                  <span className="font-bold">{doc.shippingAmount || 1}</span>
                </div>
                <div
                  className="px-3 py-2.5 flex justify-between font-mono-jk font-extrabold text-sm border-t-2 border-[var(--line-strong)]"
                  style={{ backgroundColor: doc.accentHex || tpl.accentHex }}
                >
                  <span>Total Weight</span>
                  <span>{totals.subtotal.toFixed(2)} kg</span>
                </div>
              </>
            ) : (
              <>
                <div className="px-3 py-1.5 flex justify-between font-mono-jk">
                  <span>Subtotal</span>
                  <span className="font-bold">{formatMoney(totals.subtotal, doc.currency)}</span>
                </div>
                <div className="px-3 py-1.5 flex justify-between font-mono-jk">
                  <span>{tpl.discountLabel}</span>
                  <span className="font-bold">
                    {totals.discountAmount > 0 ? `-${formatMoney(totals.discountAmount, doc.currency)}` : formatMoney(0, doc.currency)}
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between font-mono-jk">
                  <span>Tax ({doc.taxRatePct}%)</span>
                  <span className="font-bold">{formatMoney(totals.taxAmount, doc.currency)}</span>
                </div>
                <div className="px-3 py-1.5 flex justify-between font-mono-jk">
                  <span>{tpl.shippingLabel}</span>
                  <span className="font-bold">{formatMoney(totals.shippingAmount, doc.currency)}</span>
                </div>
                <div
                  className="px-3 py-2.5 flex justify-between font-mono-jk font-extrabold text-sm border-t-2 border-[var(--line-strong)]"
                  style={{ backgroundColor: doc.accentHex || tpl.accentHex }}
                >
                  <span>{tpl.totalLabel}</span>
                  <span>{formatMoney(totals.grandTotal, doc.currency)}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
