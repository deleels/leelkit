import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m5-5-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'bill-generator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['bill', 'statement', 'account bill', 'invoice', 'pdf', 'printable', 'charges'],
    load: loadUi
  },
  {
    slug: 'break-even-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['break even', 'fixed cost', 'variable cost', 'contribution margin', 'units', 'target profit'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'commission-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['commission', 'sales', 'tiered commission', 'ote', 'bonus', 'payout'],
    load: loadUi
  },
  {
    slug: 'conversion-rate',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['conversion rate', 'cvr', 'cro', 'visitors', 'leads', 'funnel', 'aov'],
    load: loadUi
  },
  {
    slug: 'cpc-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['cpc', 'cost per click', 'ppc', 'ad spend', 'cpa', 'search ads'],
    load: loadUi
  },
  {
    slug: 'cpm-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['cpm', 'cost per mille', 'impressions', 'ad budget', 'display ads', 'media buying'],
    load: loadUi
  },
  {
    slug: 'credit-note',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['credit note', 'credit memo', 'refund', 'invoice adjustment', 'return', 'pdf'],
    load: loadUi
  },
  {
    slug: 'ctr-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['ctr', 'click through rate', 'impressions', 'clicks', 'ad performance'],
    load: loadUi
  },
  {
    slug: 'expense-report',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['expense report', 'reimbursement', 'travel expense', 'claim', 'receipts', 'pdf'],
    load: loadUi
  },
  {
    slug: 'freelance-rate-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['freelance', 'hourly rate', 'day rate', 'consultant', 'retainer', 'billable hours'],
    load: loadUi
  },
  {
    slug: 'invoice-generator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['invoice', 'billing', 'pdf invoice', 'tax', 'line items', 'a4', 'client'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'invoice-hours',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['hourly invoice', 'timesheet', 'billable hours', 'contractor', 'time billing', 'pdf'],
    load: loadUi
  },
  {
    slug: 'markup-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['markup', 'cost plus', 'selling price', 'retail pricing', 'margin vs markup'],
    load: loadUi
  },
  {
    slug: 'packing-slip',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['packing slip', 'shipping manifest', 'warehouse', 'fulfillment', 'cartons', 'pdf'],
    load: loadUi
  },
  {
    slug: 'profit-margin',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['profit margin', 'gross margin', 'net margin', 'cogs', 'operating expense', 'pricing'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'proforma-invoice',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['proforma', 'customs invoice', 'incoterms', 'export', 'pre-shipment', 'pdf'],
    load: loadUi
  },
  {
    slug: 'purchase-order',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['purchase order', 'po', 'procurement', 'vendor', 'supplier', 'pdf'],
    load: loadUi
  },
  {
    slug: 'quote-generator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['quote', 'estimate', 'proposal', 'bid', 'client quote', 'pdf'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'receipt-generator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.json', '.txt'], kinds: ['json', 'text'], mimes: ['application/json', 'text/plain'] },
    keywords: ['receipt', 'payment receipt', 'paid in full', 'proof of payment', 'pdf'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'revenue-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['revenue', 'arr', 'mrr', 'sales volume', 'unit price', 'run rate'],
    load: loadUi
  },
  {
    slug: 'roas-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['roas', 'return on ad spend', 'acos', 'break even roas', 'paid media'],
    load: loadUi
  },
  {
    slug: 'roi-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['roi', 'return on investment', 'annualized roi', 'payback', 'net gain'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'salary-calculator',
    category: 'business',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['salary', 'hourly to annual', 'paycheck', 'biweekly', 'monthly', 'take home pay'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
