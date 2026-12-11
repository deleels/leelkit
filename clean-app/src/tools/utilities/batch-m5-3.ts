import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m5-3-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'amount-in-words',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['amount', 'words', 'currency', 'cheque', 'usd', 'eur', 'gbp', 'inr', 'lakh', 'crore', 'jpy', 'cents', 'paise'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'cagr-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['cagr', 'compound annual growth rate', 'investment', 'return', 'portfolio', 'growth'],
    load: loadUi
  },
  {
    slug: 'compound-interest',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['compound interest', 'apy', 'savings', 'investment', 'compounding', 'growth schedule'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'discount-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['discount', 'sale', 'percent off', 'coupon', 'savings', 'price'],
    load: loadUi
  },
  {
    slug: 'electricity-cost-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['electricity', 'kwh', 'watts', 'power', 'energy', 'utility bill', 'appliance'],
    load: loadUi
  },
  {
    slug: 'emi-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['emi', 'equated monthly installment', 'loan', 'car loan', 'home loan', 'amortization'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'fuel-cost-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['fuel', 'gas', 'petrol', 'diesel', 'mpg', 'l/100km', 'trip cost', 'mileage'],
    load: loadUi
  },
  {
    slug: 'inflation-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['inflation', 'purchasing power', 'cpi', 'future value', 'cost of living'],
    load: loadUi
  },
  {
    slug: 'loan-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['loan', 'apr', 'amortization', 'monthly payment', 'interest', 'payoff'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'mortgage-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['mortgage', 'home loan', 'piti', 'down payment', 'pmi', 'hoa', 'amortization'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'rule-of-72',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['rule of 72', 'doubling time', 'compound', 'return', 'investment'],
    load: loadUi
  },
  {
    slug: 'savings-goal',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['savings', 'goal', 'target', 'monthly deposit', 'emergency fund', 'apy'],
    load: loadUi
  },
  {
    slug: 'simple-interest',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['simple interest', 'principal', 'rate', 'time', 'maturity'],
    load: loadUi
  },
  {
    slug: 'sip-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['sip', 'systematic investment plan', 'mutual fund', 'step up', 'wealth'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'split-bill',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['split bill', 'dinner', 'group', 'tax', 'tip', 'per person', 'expense'],
    load: loadUi
  },
  {
    slug: 'tip-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['tip', 'gratuity', 'restaurant', 'bill', 'split', 'service'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'unit-price',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['unit price', 'grocery', 'compare', 'price per oz', 'price per 100g', 'best value'],
    load: loadUi
  },
  {
    slug: 'vat-calculator',
    category: 'utilities',
    milestone: 'M5.3',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['vat', 'gst', 'sales tax', 'tax inclusive', 'tax exclusive', 'net', 'gross'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
