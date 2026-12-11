import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

export type DocSlug =
  | 'bill-generator'
  | 'credit-note'
  | 'expense-report'
  | 'invoice-generator'
  | 'invoice-hours'
  | 'packing-slip'
  | 'proforma-invoice'
  | 'purchase-order'
  | 'quote-generator'
  | 'receipt-generator';

export interface DocLineItem {
  id: string;
  description: string;
  detail: string;
  qty: number;
  unitPrice: number;
}

export interface BusinessDocumentData {
  slug: DocSlug;
  currency: string;
  docNumber: string;
  issueDate: string;
  dueDate: string;
  referenceLabel: string;
  referenceValue: string;
  fromName: string;
  fromAddress: string;
  fromEmail: string;
  toName: string;
  toAddress: string;
  toEmail: string;
  items: DocLineItem[];
  taxRatePct: number;
  discountType: 'percent' | 'flat';
  discountValue: number;
  shippingAmount: number;
  notes: string;
  accentHex: string;
  showPrices: boolean;
}

export interface DocTemplateMeta {
  title: string;
  badge: string;
  numberLabel: string;
  issueLabel: string;
  dueLabel: string;
  refLabel: string;
  fromLabel: string;
  toLabel: string;
  qtyLabel: string;
  priceLabel: string;
  totalLabel: string;
  discountLabel: string;
  shippingLabel: string;
  defaultNotes: string;
  defaultRef: string;
  defaultNumberPrefix: string;
  accentHex: string;
  showPricesDefault: boolean;
  defaultItems: Array<{ description: string; detail: string; qty: number; unitPrice: number }>;
}

export const DOC_TEMPLATES: Record<DocSlug, DocTemplateMeta> = {
  'invoice-generator': {
    title: 'INVOICE',
    badge: 'DUE ON RECEIPT / NET 30',
    numberLabel: 'Invoice #',
    issueLabel: 'Issue Date',
    dueLabel: 'Due Date',
    refLabel: 'Payment Terms',
    fromLabel: 'From',
    toLabel: 'Bill To',
    qtyLabel: 'Qty',
    priceLabel: 'Unit Price',
    totalLabel: 'Amount Due',
    discountLabel: 'Discount',
    shippingLabel: 'Shipping',
    defaultNotes: 'Thank you for your business. Please remit payment by the due date referencing the invoice number.',
    defaultRef: 'Net 30',
    defaultNumberPrefix: 'INV-2026-001',
    accentHex: '#ffd84d',
    showPricesDefault: true,
    defaultItems: [
      { description: 'Product Design Sprint', detail: 'UX wireframes & component library', qty: 1, unitPrice: 2400 },
      { description: 'Frontend Engineering', detail: 'TypeScript & responsive UI delivery', qty: 12, unitPrice: 125 }
    ]
  },
  'invoice-hours': {
    title: 'TIMESHEET INVOICE',
    badge: 'HOURLY BILLING',
    numberLabel: 'Timesheet #',
    issueLabel: 'Period End',
    dueLabel: 'Due Date',
    refLabel: 'Billing Period',
    fromLabel: 'Contractor',
    toLabel: 'Client',
    qtyLabel: 'Hours',
    priceLabel: 'Hourly Rate',
    totalLabel: 'Total Due',
    discountLabel: 'Retainer Credit',
    shippingLabel: 'Reimbursable',
    defaultNotes: 'Logged billable hours verified locally. Payment due within 14 days of receipt.',
    defaultRef: 'Week 1–2',
    defaultNumberPrefix: 'HRS-2026-014',
    accentHex: '#7fd8ff',
    showPricesDefault: true,
    defaultItems: [
      { description: 'API Architecture & Audits', detail: 'Mon–Wed engineering log', qty: 14.5, unitPrice: 110 },
      { description: 'Release QA & Deployment', detail: 'Thu–Fri verification & fixes', qty: 9, unitPrice: 110 }
    ]
  },
  'quote-generator': {
    title: 'QUOTE',
    badge: 'ESTIMATE',
    numberLabel: 'Quote #',
    issueLabel: 'Quote Date',
    dueLabel: 'Valid Until',
    refLabel: 'Project Ref',
    fromLabel: 'Prepared By',
    toLabel: 'Prepared For',
    qtyLabel: 'Qty',
    priceLabel: 'Unit Price',
    totalLabel: 'Estimated Total',
    discountLabel: 'Volume Discount',
    shippingLabel: 'Delivery / Setup',
    defaultNotes: 'This quotation is valid for 30 days from the quote date. Scope changes may adjust final pricing.',
    defaultRef: 'Q2 Web Refresh',
    defaultNumberPrefix: 'QUO-2026-042',
    accentHex: '#b8f34a',
    showPricesDefault: true,
    defaultItems: [
      { description: 'Discovery & Technical Spec', detail: 'Architecture blueprint & milestones', qty: 1, unitPrice: 950 },
      { description: 'Full-Stack Implementation', detail: 'Core modules & test suite', qty: 3, unitPrice: 1400 }
    ]
  },
  'proforma-invoice': {
    title: 'PROFORMA INVOICE',
    badge: 'PRE-SHIPMENT',
    numberLabel: 'Proforma #',
    issueLabel: 'Issue Date',
    dueLabel: 'Valid Until',
    refLabel: 'Incoterms',
    fromLabel: 'Exporter / Seller',
    toLabel: 'Importer / Buyer',
    qtyLabel: 'Qty',
    priceLabel: 'Unit Value',
    totalLabel: 'Proforma Total',
    discountLabel: 'Trade Discount',
    shippingLabel: 'Freight & Insurance',
    defaultNotes: 'Proforma invoice for customs and advance wire authorization. Goods ship upon cleared funds.',
    defaultRef: 'CIF - Air Freight',
    defaultNumberPrefix: 'PFI-2026-108',
    accentHex: '#c4b5fd',
    showPricesDefault: true,
    defaultItems: [
      { description: 'Precision Sensor Assembly', detail: 'HS Code 9031.80 · RoHS compliant', qty: 25, unitPrice: 84 },
      { description: 'Calibration Certificates', detail: 'ISO-17025 traceable pack', qty: 25, unitPrice: 12 }
    ]
  },
  'purchase-order': {
    title: 'PURCHASE ORDER',
    badge: 'APPROVED PO',
    numberLabel: 'PO #',
    issueLabel: 'Order Date',
    dueLabel: 'Delivery By',
    refLabel: 'Ship Via',
    fromLabel: 'Buyer / Ship To',
    toLabel: 'Vendor / Supplier',
    qtyLabel: 'Qty',
    priceLabel: 'Unit Cost',
    totalLabel: 'Order Total',
    discountLabel: 'Vendor Discount',
    shippingLabel: 'Freight',
    defaultNotes: 'Please reference this PO number on all packing slips, shipping labels, and vendor invoices.',
    defaultRef: 'Ground Courier',
    defaultNumberPrefix: 'PO-2026-509',
    accentHex: '#ffa94d',
    showPricesDefault: true,
    defaultItems: [
      { description: 'Thermal Shipping Labels (4x6)', detail: 'SKU LBL-406 · 1000/roll', qty: 20, unitPrice: 18.5 },
      { description: 'Corrugated Mailer Boxes', detail: 'SKU BOX-M12 · 25-pack', qty: 10, unitPrice: 42 }
    ]
  },
  'bill-generator': {
    title: 'BILLING STATEMENT',
    badge: 'ACCOUNT BILL',
    numberLabel: 'Bill #',
    issueLabel: 'Billing Date',
    dueLabel: 'Pay By',
    refLabel: 'Account ID',
    fromLabel: 'Biller',
    toLabel: 'Account Holder',
    qtyLabel: 'Units',
    priceLabel: 'Rate',
    totalLabel: 'Total Balance',
    discountLabel: 'Credits Applied',
    shippingLabel: 'Service Fee',
    defaultNotes: 'Please pay the balance by the due date to avoid late service charges.',
    defaultRef: 'ACCT-88412',
    defaultNumberPrefix: 'BILL-2026-310',
    accentHex: '#ffd84d',
    showPricesDefault: true,
    defaultItems: [
      { description: 'Managed Workspace Plan', detail: 'Monthly studio seat bundle', qty: 5, unitPrice: 45 },
      { description: 'Dedicated Backup Storage', detail: '2 TB encrypted snapshot tier', qty: 1, unitPrice: 39 }
    ]
  },
  'receipt-generator': {
    title: 'PAYMENT RECEIPT',
    badge: 'PAID IN FULL',
    numberLabel: 'Receipt #',
    issueLabel: 'Payment Date',
    dueLabel: 'Cleared Date',
    refLabel: 'Payment Method',
    fromLabel: 'Issued By',
    toLabel: 'Received From',
    qtyLabel: 'Qty',
    priceLabel: 'Unit Price',
    totalLabel: 'Total Paid',
    discountLabel: 'Promo Discount',
    shippingLabel: 'Shipping',
    defaultNotes: 'Payment received in full. Keep this receipt for your accounting and tax records.',
    defaultRef: 'Card •••• 4242',
    defaultNumberPrefix: 'RCPT-2026-771',
    accentHex: '#6ee7b7',
    showPricesDefault: true,
    defaultItems: [
      { description: 'Annual Studio License', detail: 'Single-team offline suite', qty: 1, unitPrice: 480 },
      { description: 'Onboarding Workshop', detail: '90-minute live team session', qty: 1, unitPrice: 150 }
    ]
  },
  'credit-note': {
    title: 'CREDIT NOTE',
    badge: 'CREDIT ISSUED',
    numberLabel: 'Credit Note #',
    issueLabel: 'Credit Date',
    dueLabel: 'Applied Date',
    refLabel: 'Original Invoice',
    fromLabel: 'Issuer',
    toLabel: 'Customer',
    qtyLabel: 'Qty',
    priceLabel: 'Unit Credit',
    totalLabel: 'Total Credit',
    discountLabel: 'Restocking Fee',
    shippingLabel: 'Return Freight Credit',
    defaultNotes: 'This credit note reduces your open account balance or applies toward your next invoice.',
    defaultRef: 'INV-2026-001',
    defaultNumberPrefix: 'CN-2026-019',
    accentHex: '#ff6b5e',
    showPricesDefault: true,
    defaultItems: [
      { description: 'Returned Hardware Unit', detail: 'Unopened RMA #4021', qty: 2, unitPrice: 145 },
      { description: 'Billing Overcharge Adjustment', detail: 'Duplicate seat adjustment', qty: 1, unitPrice: 45 }
    ]
  },
  'expense-report': {
    title: 'EXPENSE REPORT',
    badge: 'REIMBURSEMENT',
    numberLabel: 'Report #',
    issueLabel: 'Submitted',
    dueLabel: 'Period End',
    refLabel: 'Cost Center',
    fromLabel: 'Employee / Claimant',
    toLabel: 'Approver / Finance',
    qtyLabel: 'Qty / Days',
    priceLabel: 'Unit Cost',
    totalLabel: 'Net Reimbursement',
    discountLabel: 'Advance Deducted',
    shippingLabel: 'Mileage Allowance',
    defaultNotes: 'All listed expenses were incurred for approved business activities with receipts archived locally.',
    defaultRef: 'ENG-TRAVEL-Q2',
    defaultNumberPrefix: 'EXP-2026-088',
    accentHex: '#ff5c8a',
    showPricesDefault: true,
    defaultItems: [
      { description: 'Rail & Transit Tickets', detail: 'Client site visit · Apr 12', qty: 2, unitPrice: 64 },
      { description: 'Hotel Lodging', detail: '2 nights standard room', qty: 2, unitPrice: 185 },
      { description: 'Client Working Lunch', detail: '3 attendees · project kickoff', qty: 1, unitPrice: 92 }
    ]
  },
  'packing-slip': {
    title: 'PACKING SLIP',
    badge: 'SHIPMENT MANIFEST',
    numberLabel: 'Slip #',
    issueLabel: 'Ship Date',
    dueLabel: 'Est. Arrival',
    refLabel: 'Carrier / Tracking',
    fromLabel: 'Ship From',
    toLabel: 'Ship To',
    qtyLabel: 'Qty Shipped',
    priceLabel: 'Unit Weight (kg)',
    totalLabel: 'Total Weight / Value',
    discountLabel: 'Packaging Tare',
    shippingLabel: 'Total Cartons',
    defaultNotes: 'Inspect package contents upon arrival and report any discrepancies within 48 hours.',
    defaultRef: 'UPS #1Z999AA101',
    defaultNumberPrefix: 'PKG-2026-305',
    accentHex: '#7fd8ff',
    showPricesDefault: false,
    defaultItems: [
      { description: 'Aluminum Enclosure · Model A2', detail: 'SKU ENC-A2 · Bin B-14', qty: 8, unitPrice: 1.25 },
      { description: 'Power Adapter 65W USB-C', detail: 'SKU PWR-65 · Bin D-03', qty: 8, unitPrice: 0.35 }
    ]
  }
};

export interface DocumentTotals {
  subtotal: number;
  discountAmount: number;
  taxableBase: number;
  taxAmount: number;
  shippingAmount: number;
  grandTotal: number;
  totalUnits: number;
}

export function createDefaultDocument(slug: DocSlug): BusinessDocumentData {
  const tpl = DOC_TEMPLATES[slug];
  const today = '2026-04-15';
  const plus30 = '2026-05-15';
  return {
    slug,
    currency: '$',
    docNumber: tpl.defaultNumberPrefix,
    issueDate: today,
    dueDate: plus30,
    referenceLabel: tpl.refLabel,
    referenceValue: tpl.defaultRef,
    fromName: 'Northstar Studio LLC',
    fromAddress: '410 Market Street, Suite 300\nSan Francisco, CA 94105',
    fromEmail: 'billing@northstar.example',
    toName: 'Acme Operations Inc.',
    toAddress: '742 Evergreen Terrace\nAustin, TX 78701',
    toEmail: 'accounts@acme.example',
    items: tpl.defaultItems.map((it, idx) => ({
      id: `${slug}-item-${idx + 1}`,
      description: it.description,
      detail: it.detail,
      qty: it.qty,
      unitPrice: it.unitPrice
    })),
    taxRatePct: slug === 'packing-slip' ? 0 : 8.5,
    discountType: 'flat',
    discountValue: 0,
    shippingAmount: slug === 'packing-slip' ? 2 : 0,
    notes: tpl.defaultNotes,
    accentHex: tpl.accentHex,
    showPrices: tpl.showPricesDefault
  };
}

export function computeDocumentTotals(doc: BusinessDocumentData): DocumentTotals {
  const subtotal = doc.items.reduce((sum, item) => {
    const qty = Number.isFinite(item.qty) ? Math.max(0, item.qty) : 0;
    const price = Number.isFinite(item.unitPrice) ? Math.max(0, item.unitPrice) : 0;
    return sum + qty * price;
  }, 0);
  const totalUnits = doc.items.reduce(
    (sum, item) => sum + (Number.isFinite(item.qty) ? Math.max(0, item.qty) : 0),
    0
  );
  const rawDiscount = Number.isFinite(doc.discountValue) ? Math.max(0, doc.discountValue) : 0;
  const discountAmount =
    doc.discountType === 'percent' ? Math.min(subtotal, subtotal * (rawDiscount / 100)) : Math.min(subtotal, rawDiscount);
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxRate = Number.isFinite(doc.taxRatePct) ? Math.max(0, doc.taxRatePct) : 0;
  const taxAmount = taxableBase * (taxRate / 100);
  const shippingAmount = Number.isFinite(doc.shippingAmount) ? Math.max(0, doc.shippingAmount) : 0;
  const grandTotal = taxableBase + taxAmount + shippingAmount;
  return {
    subtotal,
    discountAmount,
    taxableBase,
    taxAmount,
    shippingAmount,
    grandTotal,
    totalUnits
  };
}

export function formatMoney(value: number, currency: string): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (/^[A-Z]{3}$/.test(currency)) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(safe).replace(/[^\S\r\n]+/g, ' ');
  }
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `${sign}${currency}${abs}`;
}

export function safePdfText(input: string): string {
  return String(input ?? '')
    .replace(/₹/g, 'INR ')
    .replace(/₩/g, 'KRW ')
    .replace(/₺/g, 'TRY ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, '-')
    .replace(/•/g, '*')
    .replace(/[^\x20-\x7E\xA0-\xFF€]/g, ' ');
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return [1, 0.85, 0.3];
  const r = parseInt(cleaned.slice(0, 2), 16) / 255;
  const g = parseInt(cleaned.slice(2, 4), 16) / 255;
  const b = parseInt(cleaned.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function wrapTextLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const paragraphs = safePdfText(text).split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

export async function generateBusinessDocumentPdf(doc: BusinessDocumentData): Promise<Uint8Array> {
  const tpl = DOC_TEMPLATES[doc.slug];
  const totals = computeDocumentTotals(doc);
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${tpl.title} ${safePdfText(doc.docNumber)}`);
  pdfDoc.setProducer('Jellykit Site Local Document Engine');

  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 42;
  const contentW = pageW - margin * 2;
  const ink = rgb(0.07, 0.07, 0.07);
  const muted = rgb(0.32, 0.3, 0.27);
  const subtleBg = rgb(0.96, 0.94, 0.9);
  const [ar, ag, ab] = hexToRgbTuple(doc.accentHex || tpl.accentHex);
  const accent = rgb(ar, ag, ab);
  const isPacking = doc.slug === 'packing-slip' && !doc.showPrices;
  const pdfCurrency = safePdfText(doc.currency);

  const pages: PDFPage[] = [];
  const newPage = (): PDFPage => {
    const p = pdfDoc.addPage([pageW, pageH]);
    pages.push(p);
    return p;
  };

  let page = newPage();
  let y = pageH - margin;

  // Neo-brutalist Header Banner
  const bannerH = 64;
  page.drawRectangle({
    x: margin,
    y: y - bannerH,
    width: contentW,
    height: bannerH,
    color: accent,
    borderColor: ink,
    borderWidth: 2
  });
  page.drawText(safePdfText(tpl.title), { x: margin + 16, y: y - 34, size: 20, font: fontBold, color: ink });
  page.drawText(safePdfText(tpl.badge), { x: margin + 16, y: y - 52, size: 8.5, font: fontBold, color: ink });

  const numStr = `${tpl.numberLabel}: ${safePdfText(doc.docNumber)}`;
  const numW = fontBold.widthOfTextAtSize(numStr, 11);
  page.drawText(numStr, { x: pageW - margin - 14 - numW, y: y - 28, size: 11, font: fontBold, color: ink });
  const dateStr = `${tpl.issueLabel}: ${safePdfText(doc.issueDate)}`;
  const dateW = fontReg.widthOfTextAtSize(dateStr, 9);
  page.drawText(dateStr, { x: pageW - margin - 14 - dateW, y: y - 44, size: 9, font: fontReg, color: ink });
  y -= bannerH + 16;

  // Metadata Strip
  const metaItems = [
    [tpl.issueLabel, doc.issueDate],
    [tpl.dueLabel, doc.dueDate],
    [doc.referenceLabel || tpl.refLabel, doc.referenceValue]
  ];
  const metaBoxW = contentW / 3;
  page.drawRectangle({
    x: margin,
    y: y - 38,
    width: contentW,
    height: 38,
    color: subtleBg,
    borderColor: ink,
    borderWidth: 1.5
  });
  metaItems.forEach(([label, val], idx) => {
    const mx = margin + idx * metaBoxW + 10;
    page.drawText(safePdfText(label.toUpperCase()), { x: mx, y: y - 14, size: 7.5, font: fontBold, color: muted });
    page.drawText(safePdfText(val || '-'), { x: mx, y: y - 29, size: 9.5, font: fontBold, color: ink });
  });
  y -= 54;

  // Parties Two-Column Block
  const partyColW = (contentW - 14) / 2;
  const fromLines = [
    doc.fromName,
    ...wrapTextLines(doc.fromAddress, fontReg, 9, partyColW - 20),
    doc.fromEmail
  ].filter(Boolean);
  const toLines = [
    doc.toName,
    ...wrapTextLines(doc.toAddress, fontReg, 9, partyColW - 20),
    doc.toEmail
  ].filter(Boolean);
  const partyH = Math.max(fromLines.length, toLines.length) * 13 + 30;
  [
    { label: tpl.fromLabel, lines: fromLines, x: margin },
    { label: tpl.toLabel, lines: toLines, x: margin + partyColW + 14 }
  ].forEach((party) => {
    page.drawRectangle({
      x: party.x,
      y: y - partyH,
      width: partyColW,
      height: partyH,
      color: rgb(1, 1, 1),
      borderColor: ink,
      borderWidth: 1.5
    });
    page.drawText(safePdfText(party.label.toUpperCase()), {
      x: party.x + 10,
      y: y - 14,
      size: 7.5,
      font: fontBold,
      color: muted
    });
    party.lines.forEach((line, idx) => {
      page.drawText(safePdfText(line), {
        x: party.x + 10,
        y: y - 29 - idx * 13,
        size: idx === 0 ? 10 : 8.8,
        font: idx === 0 ? fontBold : fontReg,
        color: ink
      });
    });
  });
  y -= partyH + 18;

  // Table Header Helper
  const drawTableHeader = (targetPage: PDFPage, startY: number): number => {
    targetPage.drawRectangle({
      x: margin,
      y: startY - 24,
      width: contentW,
      height: 24,
      color: ink
    });
    const white = rgb(1, 1, 1);
    targetPage.drawText('DESCRIPTION', { x: margin + 10, y: startY - 16, size: 8.5, font: fontBold, color: white });
    targetPage.drawText(safePdfText(tpl.qtyLabel.toUpperCase()), {
      x: margin + 305,
      y: startY - 16,
      size: 8.5,
      font: fontBold,
      color: white
    });
    targetPage.drawText(safePdfText(tpl.priceLabel.toUpperCase()), {
      x: margin + 368,
      y: startY - 16,
      size: 8.5,
      font: fontBold,
      color: white
    });
    targetPage.drawText(isPacking ? 'WEIGHT' : 'AMOUNT', {
      x: margin + 455,
      y: startY - 16,
      size: 8.5,
      font: fontBold,
      color: white
    });
    return startY - 24;
  };

  y = drawTableHeader(page, y);

  // Line Items with Multi-Page Wrapping
  for (let i = 0; i < doc.items.length; i++) {
    const item = doc.items[i];
    const descLines = wrapTextLines(item.description || 'Item', fontBold, 9.5, 275);
    const detailLines = item.detail ? wrapTextLines(item.detail, fontReg, 8.2, 275) : [];
    const rowH = Math.max(28, descLines.length * 12 + detailLines.length * 11 + 12);

    if (y - rowH < margin + 70) {
      page = newPage();
      y = pageH - margin;
      page.drawText(`${safePdfText(tpl.title)} ${safePdfText(doc.docNumber)} (continued)`, {
        x: margin,
        y: y - 12,
        size: 9,
        font: fontBold,
        color: muted
      });
      y -= 24;
      y = drawTableHeader(page, y);
    }

    if (i % 2 === 1) {
      page.drawRectangle({ x: margin, y: y - rowH, width: contentW, height: rowH, color: subtleBg });
    }
    page.drawLine({
      start: { x: margin, y: y - rowH },
      end: { x: pageW - margin, y: y - rowH },
      thickness: 0.8,
      color: rgb(0.8, 0.78, 0.74)
    });

    let lineY = y - 14;
    for (const dl of descLines) {
      page.drawText(dl, { x: margin + 10, y: lineY, size: 9.5, font: fontBold, color: ink });
      lineY -= 12;
    }
    for (const det of detailLines) {
      page.drawText(det, { x: margin + 10, y: lineY, size: 8.2, font: fontReg, color: muted });
      lineY -= 11;
    }

    const qtyText = String(Number.isFinite(item.qty) ? item.qty : 0);
    const unitText = isPacking
      ? `${(Number.isFinite(item.unitPrice) ? item.unitPrice : 0).toFixed(2)} kg`
      : formatMoney(item.unitPrice, pdfCurrency);
    const lineAmount = (Number.isFinite(item.qty) ? item.qty : 0) * (Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
    const amtText = isPacking ? `${lineAmount.toFixed(2)} kg` : formatMoney(lineAmount, pdfCurrency);

    page.drawText(qtyText, { x: margin + 305, y: y - 15, size: 9, font: fontReg, color: ink });
    page.drawText(unitText, { x: margin + 368, y: y - 15, size: 9, font: fontReg, color: ink });
    page.drawText(amtText, { x: margin + 455, y: y - 15, size: 9, font: fontBold, color: ink });

    y -= rowH;
  }

  y -= 16;

  // Totals + Notes Section (ensure fits on page)
  const noteLines = wrapTextLines(doc.notes || '', fontReg, 8.5, 265);
  const summaryH = Math.max(115, noteLines.length * 12 + 34);
  if (y - summaryH < margin + 30) {
    page = newPage();
    y = pageH - margin;
  }

  // Notes on left
  page.drawRectangle({
    x: margin,
    y: y - summaryH,
    width: 280,
    height: summaryH,
    color: subtleBg,
    borderColor: ink,
    borderWidth: 1.2
  });
  page.drawText('NOTES & TERMS', { x: margin + 10, y: y - 15, size: 8, font: fontBold, color: muted });
  noteLines.slice(0, 8).forEach((nl, idx) => {
    page.drawText(nl, { x: margin + 10, y: y - 30 - idx * 12, size: 8.5, font: fontReg, color: ink });
  });

  // Totals Box on right
  const totX = margin + 296;
  const totW = contentW - 296;
  page.drawRectangle({
    x: totX,
    y: y - summaryH,
    width: totW,
    height: summaryH,
    color: rgb(1, 1, 1),
    borderColor: ink,
    borderWidth: 1.5
  });

  const rows: Array<[string, string, boolean]> = isPacking
    ? [
        ['Total Line Items', String(doc.items.length), false],
        ['Total Units Shipped', String(totals.totalUnits), false],
        ['Total Cartons', String(doc.shippingAmount || 1), false],
        ['Total Weight', `${totals.subtotal.toFixed(2)} kg`, true]
      ]
    : [
        ['Subtotal', formatMoney(totals.subtotal, pdfCurrency), false],
        [
          tpl.discountLabel,
          totals.discountAmount > 0 ? `-${formatMoney(totals.discountAmount, pdfCurrency)}` : formatMoney(0, pdfCurrency),
          false
        ],
        [`Tax (${doc.taxRatePct}%)`, formatMoney(totals.taxAmount, pdfCurrency), false],
        [tpl.shippingLabel, formatMoney(totals.shippingAmount, pdfCurrency), false],
        [tpl.totalLabel, formatMoney(totals.grandTotal, pdfCurrency), true]
      ];

  let ty = y - 18;
  rows.forEach(([label, val, highlight]) => {
    if (highlight) {
      page.drawRectangle({ x: totX, y: ty - 8, width: totW, height: 24, color: accent });
    }
    page.drawText(safePdfText(label), {
      x: totX + 10,
      y: ty,
      size: highlight ? 9.5 : 8.5,
      font: highlight ? fontBold : fontReg,
      color: ink
    });
    const vw = (highlight ? fontBold : fontReg).widthOfTextAtSize(val, highlight ? 10 : 8.5);
    page.drawText(val, {
      x: totX + totW - 10 - vw,
      y: ty,
      size: highlight ? 10 : 8.5,
      font: highlight ? fontBold : fontReg,
      color: ink
    });
    ty -= 20;
  });

  // Page Footers
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.drawText(`Generated locally by Jellykit Site · Zero server uploads · Page ${idx + 1} of ${totalPages}`, {
      x: margin,
      y: 22,
      size: 7.5,
      font: fontReg,
      color: muted
    });
  });

  return pdfDoc.save();
}

// =============================================================================
// 13 Business Calculator Pure Functions
// =============================================================================

export interface BreakEvenResult {
  viable: boolean;
  contributionMargin: number;
  contributionMarginRatioPct: number;
  breakEvenUnits: number;
  breakEvenRevenue: number;
  targetProfitUnits: number;
  targetProfitRevenue: number;
  scenarios: Array<{ units: number; revenue: number; totalCost: number; profit: number; marginPct: number }>;
}

export function calculateBreakEven(
  fixedCosts: number,
  variableCostPerUnit: number,
  pricePerUnit: number,
  targetProfit = 0
): BreakEvenResult {
  const fc = Math.max(0, fixedCosts);
  const vc = Math.max(0, variableCostPerUnit);
  const price = Math.max(0, pricePerUnit);
  const tp = Math.max(0, targetProfit);
  const cm = price - vc;
  const cmRatio = price > 0 ? (cm / price) * 100 : 0;
  const viable = cm > 0;
  const exactBe = viable ? fc / cm : 0;
  const breakEvenUnits = viable ? Math.ceil(exactBe) : 0;
  const breakEvenRevenue = viable ? exactBe * price : 0;
  const targetProfitUnits = viable ? Math.ceil((fc + tp) / cm) : 0;
  const targetProfitRevenue = viable ? targetProfitUnits * price : 0;
  const baseUnits = viable && breakEvenUnits > 0 ? breakEvenUnits : 100;
  const factors = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
  const scenarios = factors.map((f) => {
    const units = Math.max(1, Math.round(baseUnits * f));
    const revenue = units * price;
    const totalCost = fc + units * vc;
    const profit = revenue - totalCost;
    const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0;
    return { units, revenue, totalCost, profit, marginPct };
  });
  return {
    viable,
    contributionMargin: cm,
    contributionMarginRatioPct: cmRatio,
    breakEvenUnits,
    breakEvenRevenue,
    targetProfitUnits,
    targetProfitRevenue,
    scenarios
  };
}

export interface CommissionTier {
  upTo: number | null;
  ratePct: number;
}

export function calculateCommission(
  salesAmount: number,
  baseSalary: number,
  mode: 'flat' | 'tiered',
  flatRatePct: number,
  tiers: CommissionTier[],
  bonusThreshold = 0,
  bonusAmount = 0
) {
  const sales = Math.max(0, salesAmount);
  const base = Math.max(0, baseSalary);
  const tierRows: Array<{ label: string; ratePct: number; salesInTier: number; commission: number }> = [];
  let commissionEarned = 0;

  if (mode === 'flat') {
    const rate = Math.max(0, flatRatePct);
    commissionEarned = sales * (rate / 100);
    tierRows.push({ label: 'All Sales', ratePct: rate, salesInTier: sales, commission: commissionEarned });
  } else {
    let prev = 0;
    for (const tier of tiers) {
      const cap = tier.upTo === null ? Infinity : Math.max(prev, tier.upTo);
      const slice = Math.max(0, Math.min(sales, cap) - prev);
      const comm = slice * (Math.max(0, tier.ratePct) / 100);
      commissionEarned += comm;
      tierRows.push({
        label: cap === Infinity ? `${prev.toLocaleString()}+` : `${prev.toLocaleString()} – ${cap.toLocaleString()}`,
        ratePct: tier.ratePct,
        salesInTier: slice,
        commission: comm
      });
      prev = cap;
      if (cap === Infinity) break;
    }
  }

  const bonusEarned = bonusThreshold > 0 && sales >= bonusThreshold ? Math.max(0, bonusAmount) : 0;
  const totalCompensation = base + commissionEarned + bonusEarned;
  const effectiveRatePct = sales > 0 ? ((commissionEarned + bonusEarned) / sales) * 100 : 0;
  return { commissionEarned, bonusEarned, totalCompensation, effectiveRatePct, tierRows };
}

export function calculateConversionRate(visitors: number, conversions: number, avgOrderValue: number) {
  const v = Math.max(0, visitors);
  const c = Math.max(0, conversions);
  const aov = Math.max(0, avgOrderValue);
  const ratePct = v > 0 ? (c / v) * 100 : 0;
  const visitorsPerConversion = c > 0 ? v / c : 0;
  const totalRevenue = c * aov;
  const revenuePerVisitor = v > 0 ? totalRevenue / v : 0;
  const lifts = [0, 0.5, 1, 2, 3, 5];
  const scenarios = lifts.map((lift) => {
    const projectedRatePct = Math.min(100, ratePct + lift);
    const projectedConversions = Math.round((v * projectedRatePct) / 100);
    const projectedRevenue = projectedConversions * aov;
    return {
      liftLabel: lift === 0 ? 'Current' : `+${lift}% CR`,
      projectedRatePct,
      projectedConversions,
      projectedRevenue,
      incrementalRevenue: projectedRevenue - totalRevenue
    };
  });
  return { ratePct, visitorsPerConversion, totalRevenue, revenuePerVisitor, scenarios };
}

export function calculateCpc(adSpend: number, clicks: number, conversions = 0, revenue = 0) {
  const spend = Math.max(0, adSpend);
  const clk = Math.max(0, clicks);
  const conv = Math.max(0, conversions);
  const rev = Math.max(0, revenue);
  const cpc = clk > 0 ? spend / clk : 0;
  const clicksPer100 = cpc > 0 ? 100 / cpc : 0;
  const cpa = conv > 0 ? spend / conv : 0;
  const convRatePct = clk > 0 ? (conv / clk) * 100 : 0;
  const roas = spend > 0 ? rev / spend : 0;
  const factors = [0.6, 0.8, 1, 1.2, 1.4];
  const scenarios = factors.map((f) => {
    const testCpc = cpc * f;
    const estClicks = testCpc > 0 ? Math.round(spend / testCpc) : 0;
    const estConv = Math.round(estClicks * (convRatePct / 100));
    return {
      label: f === 1 ? 'Current' : `${Math.round((f - 1) * 100)}% CPC`,
      cpc: testCpc,
      estClicks,
      estConv,
      estCpa: estConv > 0 ? spend / estConv : 0
    };
  });
  return { cpc, clicksPer100, cpa, convRatePct, roas, scenarios };
}

export function calculateCpm(
  solveFor: 'cpm' | 'cost' | 'impressions',
  adSpend: number,
  impressions: number,
  cpmRate: number
) {
  const spend = Math.max(0, adSpend);
  const imp = Math.max(0, impressions);
  const rate = Math.max(0, cpmRate);
  let finalSpend = spend;
  let finalImp = imp;
  let finalCpm = rate;
  if (solveFor === 'cpm') {
    finalCpm = imp > 0 ? (spend / imp) * 1000 : 0;
  } else if (solveFor === 'cost') {
    finalSpend = (imp / 1000) * rate;
  } else {
    finalImp = rate > 0 ? Math.round((spend / rate) * 1000) : 0;
  }
  const costPerImpression = finalImp > 0 ? finalSpend / finalImp : 0;
  const impressionsPerDollar = finalSpend > 0 ? finalImp / finalSpend : 0;
  const scales = [10_000, 50_000, 100_000, 250_000, 500_000, 1_000_000].map((qty) => ({
    impressions: qty,
    cost: (qty / 1000) * finalCpm,
    dailyBudget30d: ((qty / 1000) * finalCpm) / 30
  }));
  return {
    adSpend: finalSpend,
    impressions: finalImp,
    cpm: finalCpm,
    costPerImpression,
    impressionsPerDollar,
    scales
  };
}

export function calculateCtr(impressions: number, clicks: number, adSpend = 0) {
  const imp = Math.max(0, impressions);
  const clk = Math.max(0, clicks);
  const spend = Math.max(0, adSpend);
  const ctrPct = imp > 0 ? (clk / imp) * 100 : 0;
  const impressionsPerClick = clk > 0 ? imp / clk : 0;
  const effectiveCpc = clk > 0 ? spend / clk : 0;
  const effectiveCpm = imp > 0 ? (spend / imp) * 1000 : 0;
  const benchmarks = [0.5, 1, 2, 3.5, 5, 8].map((pct) => {
    const estClicks = Math.round((imp * pct) / 100);
    return {
      ctrPct: pct,
      estClicks,
      estCpc: estClicks > 0 ? spend / estClicks : 0,
      clickDelta: estClicks - clk
    };
  });
  return { ctrPct, impressionsPerClick, effectiveCpc, effectiveCpm, benchmarks };
}

export function calculateFreelanceRate(
  targetNetIncome: number,
  annualExpenses: number,
  taxRatePct: number,
  weeksPerYear: number,
  billableHoursPerWeek: number,
  profitBufferPct = 10
) {
  const net = Math.max(0, targetNetIncome);
  const exp = Math.max(0, annualExpenses);
  const taxDivisor = Math.max(0.05, 1 - Math.min(95, Math.max(0, taxRatePct)) / 100);
  const preTaxIncomeNeeded = net / taxDivisor;
  const grossRevenueNeeded = (preTaxIncomeNeeded + exp) * (1 + Math.max(0, profitBufferPct) / 100);
  const weeks = Math.max(1, weeksPerYear);
  const hoursWk = Math.max(1, billableHoursPerWeek);
  const annualHours = weeks * hoursWk;
  const hourlyRate = grossRevenueNeeded / annualHours;
  const dayRate = hourlyRate * 8;
  const weeklyRate = hourlyRate * hoursWk;
  const monthlyRetainer = grossRevenueNeeded / 12;
  const scenarios = [15, 20, 25, 28, 32, 36, 40].map((h) => ({
    hoursPerWeek: h,
    annualHours: h * weeks,
    hourlyRate: grossRevenueNeeded / (h * weeks),
    dayRate: (grossRevenueNeeded / (h * weeks)) * 8
  }));
  return {
    grossRevenueNeeded,
    taxReserve: preTaxIncomeNeeded - net,
    annualHours,
    hourlyRate,
    dayRate,
    weeklyRate,
    monthlyRetainer,
    scenarios
  };
}

export function calculateMarkup(cost: number, mode: 'by-markup' | 'by-price', markupPctInput: number, priceInput: number) {
  const c = Math.max(0, cost);
  let sellingPrice = Math.max(0, priceInput);
  let markupPct = markupPctInput;
  if (mode === 'by-markup') {
    sellingPrice = c * (1 + markupPct / 100);
  } else {
    markupPct = c > 0 ? ((sellingPrice - c) / c) * 100 : 0;
  }
  const profit = sellingPrice - c;
  const grossMarginPct = sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;
  const multiplier = c > 0 ? sellingPrice / c : 0;
  const tiers = [15, 25, 33.33, 50, 75, 100, 150, 200].map((m) => {
    const sp = c * (1 + m / 100);
    const pr = sp - c;
    return { markupPct: m, sellingPrice: sp, profit: pr, grossMarginPct: sp > 0 ? (pr / sp) * 100 : 0 };
  });
  return { sellingPrice, profit, markupPct, grossMarginPct, multiplier, tiers };
}

export function calculateProfitMargin(cost: number, revenue: number, operatingExpenses = 0) {
  const c = Math.max(0, cost);
  const rev = Math.max(0, revenue);
  const opex = Math.max(0, operatingExpenses);
  const grossProfit = rev - c;
  const grossMarginPct = rev > 0 ? (grossProfit / rev) * 100 : 0;
  const markupPct = c > 0 ? (grossProfit / c) * 100 : 0;
  const netProfit = grossProfit - opex;
  const netMarginPct = rev > 0 ? (netProfit / rev) * 100 : 0;
  const targetMargins = [15, 20, 30, 40, 50, 60, 75].map((m) => {
    const reqPrice = c / (1 - m / 100);
    const gp = reqPrice - c;
    return {
      targetMarginPct: m,
      requiredPrice: reqPrice,
      grossProfit: gp,
      markupPct: c > 0 ? (gp / c) * 100 : 0,
      netProfit: gp - opex
    };
  });
  return { grossProfit, grossMarginPct, markupPct, netProfit, netMarginPct, targetMargins };
}

export function calculateRevenue(
  unitPrice: number,
  unitsSold: number,
  discountPct = 0,
  taxPct = 0,
  period: 'monthly' | 'quarterly' | 'annual' = 'monthly'
) {
  const price = Math.max(0, unitPrice);
  const units = Math.max(0, unitsSold);
  const disc = Math.min(100, Math.max(0, discountPct));
  const tax = Math.max(0, taxPct);
  const grossRevenue = price * units;
  const discountAmount = grossRevenue * (disc / 100);
  const netRevenue = grossRevenue - discountAmount;
  const taxAmount = netRevenue * (tax / 100);
  const totalBilled = netRevenue + taxAmount;
  const periodFactor = period === 'monthly' ? 12 : period === 'quarterly' ? 4 : 1;
  const annualizedNet = netRevenue * periodFactor;
  const monthlyRunRate = annualizedNet / 12;
  const scenarios = [0.5, 0.75, 1, 1.25, 1.5, 2].map((f) => {
    const u = Math.round(units * f);
    const g = u * price;
    const n = g * (1 - disc / 100);
    return { units: u, grossRevenue: g, netRevenue: n, annualizedNet: n * periodFactor };
  });
  return { grossRevenue, discountAmount, netRevenue, taxAmount, totalBilled, annualizedNet, monthlyRunRate, scenarios };
}

export function calculateRoas(adSpend: number, adRevenue: number, grossMarginPct = 60) {
  const spend = Math.max(0, adSpend);
  const rev = Math.max(0, adRevenue);
  const gm = Math.max(0, grossMarginPct);
  const roasRatio = spend > 0 ? rev / spend : 0;
  const roasPct = roasRatio * 100;
  const netAdRevenue = rev - spend;
  const netProfitAfterCogs = rev * (gm / 100) - spend;
  const breakEvenRoas = gm > 0 ? 100 / gm : 0;
  const acosPct = rev > 0 ? (spend / rev) * 100 : 0;
  const tiers = [1.5, 2, 3, 4, 5, 8, 10].map((r) => {
    const rRev = spend * r;
    return {
      roas: r,
      revenue: rRev,
      netProfit: rRev * (gm / 100) - spend,
      acosPct: r > 0 ? 100 / r : 0
    };
  });
  return { roasRatio, roasPct, netAdRevenue, netProfitAfterCogs, breakEvenRoas, acosPct, tiers };
}

export function calculateRoi(initialInvestment: number, finalValue: number, additionalCosts = 0, years = 1) {
  const init = Math.max(0, initialInvestment);
  const fin = Math.max(0, finalValue);
  const extra = Math.max(0, additionalCosts);
  const yrs = Math.max(0.01, years);
  const totalCostBasis = init + extra;
  const netProfit = fin - totalCostBasis;
  const roiPct = totalCostBasis > 0 ? (netProfit / totalCostBasis) * 100 : 0;
  const annualizedRoiPct =
    totalCostBasis > 0 && fin > 0 ? (Math.pow(fin / totalCostBasis, 1 / yrs) - 1) * 100 : 0;
  const multiple = totalCostBasis > 0 ? fin / totalCostBasis : 0;
  const rate = annualizedRoiPct / 100;
  const horizons = [1, 2, 3, 5, 7, 10].map((y) => {
    const val = totalCostBasis * Math.pow(1 + rate, y);
    const gain = val - totalCostBasis;
    return { years: y, projectedValue: val, netGain: gain, cumulativeRoiPct: totalCostBasis > 0 ? (gain / totalCostBasis) * 100 : 0 };
  });
  return { totalCostBasis, netProfit, roiPct, annualizedRoiPct, multiple, horizons };
}

export type SalaryFrequency = 'hourly' | 'daily' | 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'annual';

export function calculateSalary(
  amount: number,
  frequency: SalaryFrequency,
  hoursPerWeek = 40,
  weeksPerYear = 52,
  taxRatePct = 22
) {
  const amt = Math.max(0, amount);
  const hrs = Math.max(1, hoursPerWeek);
  const wks = Math.max(1, weeksPerYear);
  const tax = Math.min(95, Math.max(0, taxRatePct)) / 100;

  let annualGross = amt;
  if (frequency === 'hourly') annualGross = amt * hrs * wks;
  else if (frequency === 'daily') annualGross = amt * 5 * wks;
  else if (frequency === 'weekly') annualGross = amt * wks;
  else if (frequency === 'biweekly') annualGross = amt * (wks / 2);
  else if (frequency === 'semimonthly') annualGross = amt * 24;
  else if (frequency === 'monthly') annualGross = amt * 12;

  const annualNet = annualGross * (1 - tax);
  const periods: Array<{ key: SalaryFrequency; label: string; divisor: number }> = [
    { key: 'hourly', label: 'Hourly', divisor: hrs * wks },
    { key: 'daily', label: 'Daily', divisor: 5 * wks },
    { key: 'weekly', label: 'Weekly', divisor: wks },
    { key: 'biweekly', label: 'Bi-Weekly', divisor: wks / 2 },
    { key: 'semimonthly', label: 'Semi-Monthly', divisor: 24 },
    { key: 'monthly', label: 'Monthly', divisor: 12 },
    { key: 'annual', label: 'Annual', divisor: 1 }
  ];
  const breakdown = periods.map((p) => {
    const gross = annualGross / p.divisor;
    const net = annualNet / p.divisor;
    return { key: p.key, label: p.label, gross, tax: gross - net, net };
  });
  return { annualGross, annualNet, annualTax: annualGross - annualNet, breakdown };
}

export function buildCsvString(headers: string[], rows: Array<Array<string | number>>): string {
  const escapeCell = (cell: string | number) => {
    const str = String(cell);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
}
