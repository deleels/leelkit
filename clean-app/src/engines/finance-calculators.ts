export type M53Mode =
  | 'amount-in-words'
  | 'cagr'
  | 'compound-interest'
  | 'discount'
  | 'electricity-cost'
  | 'emi'
  | 'fuel-cost'
  | 'inflation'
  | 'loan'
  | 'mortgage'
  | 'rule-of-72'
  | 'savings-goal'
  | 'simple-interest'
  | 'sip'
  | 'split-bill'
  | 'tip'
  | 'unit-price'
  | 'vat';

export interface M53ToolSpec {
  slug: string;
  mode: M53Mode;
  hasSchedule: boolean;
}

export const M53_TOOL_SPECS: Record<string, M53ToolSpec> = {
  'amount-in-words': { slug: 'amount-in-words', mode: 'amount-in-words', hasSchedule: false },
  'cagr-calculator': { slug: 'cagr-calculator', mode: 'cagr', hasSchedule: true },
  'compound-interest': { slug: 'compound-interest', mode: 'compound-interest', hasSchedule: true },
  'discount-calculator': { slug: 'discount-calculator', mode: 'discount', hasSchedule: false },
  'electricity-cost-calculator': { slug: 'electricity-cost-calculator', mode: 'electricity-cost', hasSchedule: false },
  'emi-calculator': { slug: 'emi-calculator', mode: 'emi', hasSchedule: true },
  'fuel-cost-calculator': { slug: 'fuel-cost-calculator', mode: 'fuel-cost', hasSchedule: false },
  'inflation-calculator': { slug: 'inflation-calculator', mode: 'inflation', hasSchedule: true },
  'loan-calculator': { slug: 'loan-calculator', mode: 'loan', hasSchedule: true },
  'mortgage-calculator': { slug: 'mortgage-calculator', mode: 'mortgage', hasSchedule: true },
  'rule-of-72': { slug: 'rule-of-72', mode: 'rule-of-72', hasSchedule: true },
  'savings-goal': { slug: 'savings-goal', mode: 'savings-goal', hasSchedule: true },
  'simple-interest': { slug: 'simple-interest', mode: 'simple-interest', hasSchedule: true },
  'sip-calculator': { slug: 'sip-calculator', mode: 'sip', hasSchedule: true },
  'split-bill': { slug: 'split-bill', mode: 'split-bill', hasSchedule: false },
  'tip-calculator': { slug: 'tip-calculator', mode: 'tip', hasSchedule: false },
  'unit-price': { slug: 'unit-price', mode: 'unit-price', hasSchedule: false },
  'vat-calculator': { slug: 'vat-calculator', mode: 'vat', hasSchedule: false }
};

export interface ScheduleRow {
  period: number;
  label: string;
  openingBalance: number;
  contributionOrPayment: number;
  principalPart: number;
  interestPart: number;
  endingBalance: number;
  cumulativeInterest: number;
  cumulativePrincipal: number;
}

export function roundMoney(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatMoney(value: number, symbol = '$', decimals = 2): string {
  if (!Number.isFinite(value)) return `${symbol}0.00`;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const fixed = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  return `${sign}${symbol}${fixed}`;
}

export function formatIndianNumber(value: number, symbol = '₹', decimals = 2): string {
  if (!Number.isFinite(value)) return `${symbol}0.00`;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  return `${sign}${symbol}${formatted}`;
}

export function scheduleToCsv(rows: readonly ScheduleRow[], headers?: {
  period?: string;
  opening?: string;
  payment?: string;
  principal?: string;
  interest?: string;
  ending?: string;
}): string {
  const h = {
    period: headers?.period ?? 'Period',
    opening: headers?.opening ?? 'Opening Balance',
    payment: headers?.payment ?? 'Payment / Contribution',
    principal: headers?.principal ?? 'Principal',
    interest: headers?.interest ?? 'Interest / Gain',
    ending: headers?.ending ?? 'Ending Balance'
  };
  const lines = [
    [
      h.period,
      h.opening,
      h.payment,
      h.principal,
      h.interest,
      h.ending,
      'Cumulative Principal',
      'Cumulative Interest'
    ].join(',')
  ];
  for (const r of rows) {
    lines.push(
      [
        `"${r.label.replace(/"/g, '""')}"`,
        r.openingBalance.toFixed(2),
        r.contributionOrPayment.toFixed(2),
        r.principalPart.toFixed(2),
        r.interestPart.toFixed(2),
        r.endingBalance.toFixed(2),
        r.cumulativePrincipal.toFixed(2),
        r.cumulativeInterest.toFixed(2)
      ].join(',')
    );
  }
  return lines.join('\n');
}

// ============================================================================
// 1. AMOUNT IN WORDS (USD, EUR, GBP, INR lakh/crore, JPY)
// ============================================================================

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY';
export type WordsCasing = 'title' | 'sentence' | 'upper' | 'lower';

export interface CurrencySpec {
  code: CurrencyCode;
  symbol: string;
  label: string;
  majorSingular: string;
  majorPlural: string;
  minorSingular: string;
  minorPlural: string;
  decimals: number;
  grouping: 'international' | 'indian';
}

export const CURRENCY_SPECS: Record<CurrencyCode, CurrencySpec> = {
  USD: {
    code: 'USD',
    symbol: '$',
    label: 'US Dollar (USD)',
    majorSingular: 'dollar',
    majorPlural: 'dollars',
    minorSingular: 'cent',
    minorPlural: 'cents',
    decimals: 2,
    grouping: 'international'
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    label: 'Euro (EUR)',
    majorSingular: 'euro',
    majorPlural: 'euros',
    minorSingular: 'cent',
    minorPlural: 'cents',
    decimals: 2,
    grouping: 'international'
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    label: 'British Pound (GBP)',
    majorSingular: 'pound',
    majorPlural: 'pounds',
    minorSingular: 'penny',
    minorPlural: 'pence',
    decimals: 2,
    grouping: 'international'
  },
  INR: {
    code: 'INR',
    symbol: '₹',
    label: 'Indian Rupee (INR · Lakh/Crore)',
    majorSingular: 'rupee',
    majorPlural: 'rupees',
    minorSingular: 'paisa',
    minorPlural: 'paise',
    decimals: 2,
    grouping: 'indian'
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    label: 'Japanese Yen (JPY)',
    majorSingular: 'yen',
    majorPlural: 'yen',
    minorSingular: 'sen',
    minorPlural: 'sen',
    decimals: 0,
    grouping: 'international'
  }
};

const ONES = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen'
];

const TENS = [
  '',
  '',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety'
];

const INTL_SCALES = [
  '',
  'thousand',
  'million',
  'billion',
  'trillion',
  'quadrillion',
  'quintillion'
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one > 0 ? `${TENS[ten]}-${ONES[one]}` : TENS[ten];
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return '';
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ');
}

function integerToInternationalWords(value: bigint): string {
  if (value === 0n) return 'zero';
  const chunks: number[] = [];
  let remaining = value;
  while (remaining > 0n) {
    chunks.push(Number(remaining % 1000n));
    remaining /= 1000n;
  }
  if (chunks.length > INTL_SCALES.length) {
    throw new Error('Number exceeds supported range (quintillions).');
  }
  const parts: string[] = [];
  for (let i = chunks.length - 1; i >= 0; i--) {
    const chunk = chunks[i];
    if (chunk === 0) continue;
    const words = threeDigitsToWords(chunk);
    const scale = INTL_SCALES[i];
    parts.push(scale ? `${words} ${scale}` : words);
  }
  return parts.join(' ');
}

function integerBelowCroreToIndianWords(value: number): string {
  if (value === 0) return '';
  const parts: string[] = [];
  const lakhs = Math.floor(value / 100000);
  const remAfterLakh = value % 100000;
  const thousands = Math.floor(remAfterLakh / 1000);
  const remAfterThousand = remAfterLakh % 1000;

  if (lakhs > 0) parts.push(`${twoDigitsToWords(lakhs)} lakh`);
  if (thousands > 0) parts.push(`${twoDigitsToWords(thousands)} thousand`);
  if (remAfterThousand > 0) parts.push(threeDigitsToWords(remAfterThousand));
  return parts.join(' ');
}

function integerToIndianWords(value: bigint): string {
  if (value === 0n) return 'zero';
  const croreDiv = 10000000n;
  if (value < croreDiv) {
    return integerBelowCroreToIndianWords(Number(value));
  }
  // Support arbitrary crores recursively (e.g. 1,234 crore, 1,00,000 crore)
  const crores = value / croreDiv;
  const rest = Number(value % croreDiv);
  const parts: string[] = [`${integerToIndianWords(crores)} crore`];
  if (rest > 0) {
    parts.push(integerBelowCroreToIndianWords(rest));
  }
  return parts.join(' ');
}

function applyWordsCasing(text: string, casing: WordsCasing): string {
  if (casing === 'upper') return text.toUpperCase();
  if (casing === 'lower') return text.toLowerCase();
  if (casing === 'sentence') {
    return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  }
  // Title case (preserve hyphenated words like Twenty-Three)
  return text.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export function formatNumberWithGrouping(intStr: string, grouping: 'international' | 'indian'): string {
  const clean = intStr.replace(/^0+(?=\d)/, '') || '0';
  if (clean.length <= 3) return clean;
  if (grouping === 'international') {
    return clean.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  const lastThree = clean.slice(-3);
  const rest = clean.slice(0, -3);
  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`;
}

export interface AmountInWordsOptions {
  currency: CurrencyCode;
  casing?: WordsCasing;
  appendOnly?: boolean;
}

export interface AmountInWordsResult {
  words: string;
  majorWords: string;
  minorWords: string;
  formattedNumeric: string;
  currency: CurrencySpec;
  majorValue: string;
  minorValue: number;
  isNegative: boolean;
}

export function convertAmountToWords(
  rawInput: string,
  options: AmountInWordsOptions
): AmountInWordsResult {
  const spec = CURRENCY_SPECS[options.currency];
  const cleaned = rawInput.trim().replace(/[\s,$€£₹¥]/g, '');
  if (!cleaned) {
    throw new Error('Enter an amount to convert.');
  }
  const match = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(cleaned);
  if (!match) {
    throw new Error('Enter a valid numeric amount (e.g., 125430.75).');
  }

  const isNegative = match[1] === '-';
  const intRaw = match[2] ?? '0';
  const fracRaw = match[3] ?? match[4] ?? '';

  let majorBig = BigInt(intRaw);
  let minorNum = 0;

  if (spec.decimals === 0) {
    // Round half-up to nearest integer yen
    if (fracRaw.length > 0 && Number(fracRaw[0]) >= 5) {
      majorBig += 1n;
    }
  } else {
    const padded = fracRaw.padEnd(spec.decimals + 1, '0');
    const kept = Number(padded.slice(0, spec.decimals));
    const roundDigit = Number(padded[spec.decimals] ?? '0');
    minorNum = roundDigit >= 5 ? kept + 1 : kept;
    if (minorNum >= 10 ** spec.decimals) {
      majorBig += 1n;
      minorNum = 0;
    }
  }

  if (majorBig.toString().length > 21) {
    throw new Error('Amount exceeds 21 integer digits.');
  }

  const majorNumberWords =
    spec.grouping === 'indian'
      ? integerToIndianWords(majorBig)
      : integerToInternationalWords(majorBig);

  const majorUnit = majorBig === 1n ? spec.majorSingular : spec.majorPlural;
  const majorWords = `${majorNumberWords} ${majorUnit}`;

  let minorWords = '';
  if (spec.decimals > 0 && minorNum > 0) {
    const minorUnit = minorNum === 1 ? spec.minorSingular : spec.minorPlural;
    minorWords = `${twoDigitsToWords(minorNum)} ${minorUnit}`;
  }

  const parts: string[] = [];
  if (isNegative && (majorBig > 0n || minorNum > 0)) {
    parts.push('minus');
  }
  if (majorBig > 0n || minorNum === 0) {
    parts.push(majorWords);
  }
  if (minorWords) {
    if (majorBig > 0n) {
      parts.push(`and ${minorWords}`);
    } else {
      parts.push(minorWords);
    }
  }
  if (options.appendOnly) {
    parts.push('only');
  }

  const rawPhrase = parts.join(' ');
  const words = applyWordsCasing(rawPhrase, options.casing ?? 'title');

  const groupedInt = formatNumberWithGrouping(majorBig.toString(), spec.grouping);
  const decimalPart =
    spec.decimals > 0 ? `.${String(minorNum).padStart(spec.decimals, '0')}` : '';
  const signPrefix = isNegative && (majorBig > 0n || minorNum > 0) ? '-' : '';
  const formattedNumeric = `${signPrefix}${spec.symbol}${groupedInt}${decimalPart}`;

  return {
    words,
    majorWords: applyWordsCasing(majorWords, options.casing ?? 'title'),
    minorWords: minorWords ? applyWordsCasing(minorWords, options.casing ?? 'title') : '',
    formattedNumeric,
    currency: spec,
    majorValue: majorBig.toString(),
    minorValue: minorNum,
    isNegative
  };
}

// ============================================================================
// 2. LOAN, MORTGAGE & EMI CALCULATORS (WITH AMORTIZATION SCHEDULES)
// ============================================================================

export type PaymentFrequency = 'monthly' | 'biweekly' | 'weekly';

export interface LoanInput {
  principal: number;
  annualRatePercent: number;
  termMonths: number;
  extraPayment?: number;
  frequency?: PaymentFrequency;
  originationFee?: number;
}

export interface LoanResult {
  periodicPayment: number;
  basePeriodicPayment: number;
  totalInterest: number;
  totalPrincipal: number;
  totalCost: number;
  originationFee: number;
  actualPeriods: number;
  scheduledPeriods: number;
  periodsSaved: number;
  interestSaved: number;
  periodsPerYear: number;
  monthlySchedule: ScheduleRow[];
  yearlySchedule: ScheduleRow[];
}

function getPeriodsPerYear(freq: PaymentFrequency = 'monthly'): number {
  if (freq === 'biweekly') return 26;
  if (freq === 'weekly') return 52;
  return 12;
}

export function calculateLoan(input: LoanInput): LoanResult {
  const { principal, annualRatePercent, termMonths } = input;
  const extraPayment = input.extraPayment ?? 0;
  const freq = input.frequency ?? 'monthly';
  const originationFee = input.originationFee ?? 0;

  if (!Number.isFinite(principal) || principal <= 0) {
    throw new Error('Loan principal must be greater than 0.');
  }
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0 || annualRatePercent > 200) {
    throw new Error('Annual interest rate must be between 0% and 200%.');
  }
  if (!Number.isFinite(termMonths) || termMonths <= 0 || termMonths > 1200) {
    throw new Error('Loan term must be between 1 and 1,200 months.');
  }
  if (!Number.isFinite(extraPayment) || extraPayment < 0) {
    throw new Error('Extra payment cannot be negative.');
  }
  if (!Number.isFinite(originationFee) || originationFee < 0) {
    throw new Error('Origination fee cannot be negative.');
  }

  const periodsPerYear = getPeriodsPerYear(freq);
  const scheduledPeriods = Math.max(1, Math.round((termMonths / 12) * periodsPerYear));
  const periodRate = annualRatePercent / 100 / periodsPerYear;

  const basePayment =
    periodRate === 0
      ? principal / scheduledPeriods
      : (principal * (periodRate * Math.pow(1 + periodRate, scheduledPeriods))) /
        (Math.pow(1 + periodRate, scheduledPeriods) - 1);

  // Baseline interest without extra payment
  const baselineTotalCost = basePayment * scheduledPeriods;
  const baselineTotalInterest = Math.max(0, baselineTotalCost - principal);

  const schedule: ScheduleRow[] = [];
  let balance = principal;
  let cumulativeInterest = 0;
  let cumulativePrincipal = 0;
  const periodPrefix = freq === 'monthly' ? 'Month' : freq === 'biweekly' ? 'Biweek' : 'Week';

  for (let p = 1; p <= scheduledPeriods + 600 && balance > 1e-6; p++) {
    const opening = balance;
    const interest = opening * periodRate;
    const scheduledPrincipal = Math.max(0, basePayment - interest);
    const principalPaid = Math.min(opening, scheduledPrincipal + extraPayment);
    const payment = principalPaid + interest;
    balance = Math.max(0, opening - principalPaid);
    cumulativeInterest += interest;
    cumulativePrincipal += principalPaid;

    schedule.push({
      period: p,
      label: `${periodPrefix} ${p}`,
      openingBalance: roundMoney(opening),
      contributionOrPayment: roundMoney(payment),
      principalPart: roundMoney(principalPaid),
      interestPart: roundMoney(interest),
      endingBalance: roundMoney(balance),
      cumulativeInterest: roundMoney(cumulativeInterest),
      cumulativePrincipal: roundMoney(cumulativePrincipal)
    });
  }

  const yearlySchedule: ScheduleRow[] = [];
  for (let i = 0; i < schedule.length; i += periodsPerYear) {
    const slice = schedule.slice(i, i + periodsPerYear);
    const yearNum = Math.floor(i / periodsPerYear) + 1;
    const first = slice[0];
    const last = slice[slice.length - 1];
    yearlySchedule.push({
      period: yearNum,
      label: `Year ${yearNum}`,
      openingBalance: first.openingBalance,
      contributionOrPayment: roundMoney(slice.reduce((s, r) => s + r.contributionOrPayment, 0)),
      principalPart: roundMoney(slice.reduce((s, r) => s + r.principalPart, 0)),
      interestPart: roundMoney(slice.reduce((s, r) => s + r.interestPart, 0)),
      endingBalance: last.endingBalance,
      cumulativeInterest: last.cumulativeInterest,
      cumulativePrincipal: last.cumulativePrincipal
    });
  }

  const totalInterest = roundMoney(cumulativeInterest);
  const totalCost = roundMoney(principal + totalInterest + originationFee);
  const actualPeriods = schedule.length;

  return {
    periodicPayment: roundMoney(basePayment + extraPayment),
    basePeriodicPayment: roundMoney(basePayment),
    totalInterest,
    totalPrincipal: roundMoney(principal),
    totalCost,
    originationFee: roundMoney(originationFee),
    actualPeriods,
    scheduledPeriods,
    periodsSaved: Math.max(0, scheduledPeriods - actualPeriods),
    interestSaved: roundMoney(Math.max(0, baselineTotalInterest - cumulativeInterest)),
    periodsPerYear,
    monthlySchedule: schedule,
    yearlySchedule
  };
}

export interface MortgageInput {
  homePrice: number;
  downPayment: number;
  annualRatePercent: number;
  termYears: number;
  annualPropertyTax?: number;
  annualInsurance?: number;
  monthlyHoa?: number;
  pmiRatePercent?: number;
  extraMonthlyPayment?: number;
}

export interface MortgageResult {
  loanAmount: number;
  downPaymentPercent: number;
  ltvPercent: number;
  monthlyPrincipalAndInterest: number;
  monthlyPropertyTax: number;
  monthlyInsurance: number;
  monthlyPmi: number;
  monthlyHoa: number;
  totalMonthlyPayment: number;
  totalInterest: number;
  totalLoanCost: number;
  totalWithEscrow: number;
  monthsToPayoff: number;
  monthlySchedule: ScheduleRow[];
  yearlySchedule: ScheduleRow[];
}

export function calculateMortgage(input: MortgageInput): MortgageResult {
  const {
    homePrice,
    downPayment,
    annualRatePercent,
    termYears,
    annualPropertyTax = 0,
    annualInsurance = 0,
    monthlyHoa = 0,
    pmiRatePercent = 0.5,
    extraMonthlyPayment = 0
  } = input;

  if (!Number.isFinite(homePrice) || homePrice <= 0) {
    throw new Error('Home price must be greater than 0.');
  }
  if (!Number.isFinite(downPayment) || downPayment < 0 || downPayment >= homePrice) {
    throw new Error('Down payment must be at least 0 and less than the home price.');
  }
  if (!Number.isFinite(termYears) || termYears <= 0 || termYears > 50) {
    throw new Error('Mortgage term must be between 1 and 50 years.');
  }

  const loanAmount = homePrice - downPayment;
  const downPaymentPercent = (downPayment / homePrice) * 100;
  const ltvPercent = (loanAmount / homePrice) * 100;

  const loan = calculateLoan({
    principal: loanAmount,
    annualRatePercent,
    termMonths: Math.round(termYears * 12),
    extraPayment: extraMonthlyPayment,
    frequency: 'monthly'
  });

  const monthlyPropertyTax = Math.max(0, annualPropertyTax) / 12;
  const monthlyInsurance = Math.max(0, annualInsurance) / 12;
  const monthlyPmi = ltvPercent > 80 && pmiRatePercent > 0 ? (loanAmount * (pmiRatePercent / 100)) / 12 : 0;
  const cleanHoa = Math.max(0, monthlyHoa);
  const totalMonthlyPayment =
    loan.basePeriodicPayment +
    extraMonthlyPayment +
    monthlyPropertyTax +
    monthlyInsurance +
    monthlyPmi +
    cleanHoa;

  const escrowOverTerm =
    (monthlyPropertyTax + monthlyInsurance + cleanHoa) * loan.actualPeriods +
    monthlyPmi * Math.min(loan.actualPeriods, Math.ceil(loan.actualPeriods * 0.5));

  return {
    loanAmount: roundMoney(loanAmount),
    downPaymentPercent: roundMoney(downPaymentPercent),
    ltvPercent: roundMoney(ltvPercent),
    monthlyPrincipalAndInterest: roundMoney(loan.basePeriodicPayment),
    monthlyPropertyTax: roundMoney(monthlyPropertyTax),
    monthlyInsurance: roundMoney(monthlyInsurance),
    monthlyPmi: roundMoney(monthlyPmi),
    monthlyHoa: roundMoney(cleanHoa),
    totalMonthlyPayment: roundMoney(totalMonthlyPayment),
    totalInterest: loan.totalInterest,
    totalLoanCost: loan.totalCost,
    totalWithEscrow: roundMoney(loan.totalCost + escrowOverTerm),
    monthsToPayoff: loan.actualPeriods,
    monthlySchedule: loan.monthlySchedule,
    yearlySchedule: loan.yearlySchedule
  };
}

// ============================================================================
// 3. COMPOUND INTEREST, SIMPLE INTEREST, SIP, SAVINGS GOAL, CAGR, INFLATION, RULE OF 72
// ============================================================================

export type CompoundingFrequency =
  | 'annually'
  | 'semi-annually'
  | 'quarterly'
  | 'monthly'
  | 'daily'
  | 'continuous';

export interface CompoundInterestInput {
  principal: number;
  annualRatePercent: number;
  years: number;
  frequency: CompoundingFrequency;
  monthlyContribution?: number;
}

export interface CompoundInterestResult {
  finalBalance: number;
  totalContributions: number;
  totalInterest: number;
  effectiveAnnualRatePercent: number;
  yearlySchedule: ScheduleRow[];
  monthlySchedule: ScheduleRow[];
}

function getCompoundingPeriods(freq: CompoundingFrequency): number {
  switch (freq) {
    case 'annually':
      return 1;
    case 'semi-annually':
      return 2;
    case 'quarterly':
      return 4;
    case 'monthly':
      return 12;
    case 'daily':
      return 365;
    case 'continuous':
      return Infinity;
  }
}

export function calculateCompoundInterest(input: CompoundInterestInput): CompoundInterestResult {
  const { principal, annualRatePercent, years, frequency, monthlyContribution = 0 } = input;
  if (!Number.isFinite(principal) || principal < 0) {
    throw new Error('Principal must be 0 or greater.');
  }
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0 || annualRatePercent > 200) {
    throw new Error('Annual interest rate must be between 0% and 200%.');
  }
  if (!Number.isFinite(years) || years <= 0 || years > 100) {
    throw new Error('Time period must be between 0.1 and 100 years.');
  }
  if (!Number.isFinite(monthlyContribution) || monthlyContribution < 0) {
    throw new Error('Monthly contribution cannot be negative.');
  }
  if (principal === 0 && monthlyContribution === 0) {
    throw new Error('Enter a starting principal or monthly contribution.');
  }

  const r = annualRatePercent / 100;
  const n = getCompoundingPeriods(frequency);
  const effectiveMonthlyRate =
    n === Infinity ? Math.exp(r / 12) - 1 : Math.pow(1 + r / n, n / 12) - 1;
  const effectiveAnnualRate =
    n === Infinity ? (Math.exp(r) - 1) * 100 : (Math.pow(1 + r / n, n) - 1) * 100;

  const totalMonths = Math.max(1, Math.round(years * 12));
  const monthlySchedule: ScheduleRow[] = [];
  let balance = principal;
  let cumulativePrincipal = principal;
  let cumulativeInterest = 0;

  for (let m = 1; m <= totalMonths; m++) {
    const opening = balance;
    const interest = opening * effectiveMonthlyRate;
    balance = opening + interest + monthlyContribution;
    cumulativePrincipal += monthlyContribution;
    cumulativeInterest += interest;

    monthlySchedule.push({
      period: m,
      label: `Month ${m}`,
      openingBalance: roundMoney(opening),
      contributionOrPayment: roundMoney(monthlyContribution),
      principalPart: roundMoney(monthlyContribution),
      interestPart: roundMoney(interest),
      endingBalance: roundMoney(balance),
      cumulativeInterest: roundMoney(cumulativeInterest),
      cumulativePrincipal: roundMoney(cumulativePrincipal)
    });
  }

  const yearlySchedule: ScheduleRow[] = [];
  for (let i = 0; i < monthlySchedule.length; i += 12) {
    const slice = monthlySchedule.slice(i, i + 12);
    const yearNum = Math.floor(i / 12) + 1;
    const first = slice[0];
    const last = slice[slice.length - 1];
    yearlySchedule.push({
      period: yearNum,
      label: `Year ${yearNum}`,
      openingBalance: first.openingBalance,
      contributionOrPayment: roundMoney(slice.reduce((s, row) => s + row.contributionOrPayment, 0)),
      principalPart: roundMoney(slice.reduce((s, row) => s + row.principalPart, 0)),
      interestPart: roundMoney(slice.reduce((s, row) => s + row.interestPart, 0)),
      endingBalance: last.endingBalance,
      cumulativeInterest: last.cumulativeInterest,
      cumulativePrincipal: last.cumulativePrincipal
    });
  }

  return {
    finalBalance: roundMoney(balance),
    totalContributions: roundMoney(cumulativePrincipal),
    totalInterest: roundMoney(cumulativeInterest),
    effectiveAnnualRatePercent: roundMoney(effectiveAnnualRate, 3),
    yearlySchedule,
    monthlySchedule
  };
}

export interface SimpleInterestInput {
  principal: number;
  annualRatePercent: number;
  years: number;
}

export interface SimpleInterestResult {
  totalInterest: number;
  totalAmount: number;
  annualInterest: number;
  monthlyInterest: number;
  dailyInterest: number;
  yearlySchedule: ScheduleRow[];
}

export function calculateSimpleInterest(input: SimpleInterestInput): SimpleInterestResult {
  const { principal, annualRatePercent, years } = input;
  if (!Number.isFinite(principal) || principal <= 0) {
    throw new Error('Principal must be greater than 0.');
  }
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0 || annualRatePercent > 500) {
    throw new Error('Annual rate must be between 0% and 500%.');
  }
  if (!Number.isFinite(years) || years <= 0 || years > 100) {
    throw new Error('Time period must be between 0.01 and 100 years.');
  }

  const annualInterest = principal * (annualRatePercent / 100);
  const totalInterest = annualInterest * years;
  const totalAmount = principal + totalInterest;

  const fullYears = Math.ceil(years);
  const yearlySchedule: ScheduleRow[] = [];
  let cumulativeInterest = 0;

  for (let y = 1; y <= fullYears; y++) {
    const fraction = y <= years ? 1 : Math.max(0, years - (y - 1));
    const opening = principal + cumulativeInterest;
    const interest = annualInterest * fraction;
    cumulativeInterest += interest;
    yearlySchedule.push({
      period: y,
      label: fraction < 1 ? `Year ${y} (${roundMoney(fraction, 2)} yr)` : `Year ${y}`,
      openingBalance: roundMoney(opening),
      contributionOrPayment: 0,
      principalPart: 0,
      interestPart: roundMoney(interest),
      endingBalance: roundMoney(principal + cumulativeInterest),
      cumulativeInterest: roundMoney(cumulativeInterest),
      cumulativePrincipal: roundMoney(principal)
    });
  }

  return {
    totalInterest: roundMoney(totalInterest),
    totalAmount: roundMoney(totalAmount),
    annualInterest: roundMoney(annualInterest),
    monthlyInterest: roundMoney(annualInterest / 12),
    dailyInterest: roundMoney(annualInterest / 365),
    yearlySchedule
  };
}

export interface SipInput {
  monthlyInvestment: number;
  annualReturnPercent: number;
  years: number;
  annualStepUpPercent?: number;
}

export interface SipResult {
  maturityValue: number;
  totalInvested: number;
  estimatedGain: number;
  absoluteReturnPercent: number;
  finalMonthlySip: number;
  yearlySchedule: ScheduleRow[];
  monthlySchedule: ScheduleRow[];
}

export function calculateSip(input: SipInput): SipResult {
  const { monthlyInvestment, annualReturnPercent, years, annualStepUpPercent = 0 } = input;
  if (!Number.isFinite(monthlyInvestment) || monthlyInvestment <= 0) {
    throw new Error('Monthly SIP investment must be greater than 0.');
  }
  if (!Number.isFinite(annualReturnPercent) || annualReturnPercent < 0 || annualReturnPercent > 100) {
    throw new Error('Expected annual return must be between 0% and 100%.');
  }
  if (!Number.isFinite(years) || years <= 0 || years > 60) {
    throw new Error('Investment duration must be between 1 and 60 years.');
  }
  if (!Number.isFinite(annualStepUpPercent) || annualStepUpPercent < 0 || annualStepUpPercent > 100) {
    throw new Error('Annual step-up must be between 0% and 100%.');
  }

  const monthlyRate = annualReturnPercent / 100 / 12;
  const totalMonths = Math.max(1, Math.round(years * 12));
  const monthlySchedule: ScheduleRow[] = [];

  let balance = 0;
  let totalInvested = 0;
  let totalGain = 0;
  let currentMonthlySip = monthlyInvestment;

  for (let m = 1; m <= totalMonths; m++) {
    if (m > 1 && (m - 1) % 12 === 0 && annualStepUpPercent > 0) {
      currentMonthlySip = currentMonthlySip * (1 + annualStepUpPercent / 100);
    }
    const opening = balance;
    const afterDeposit = opening + currentMonthlySip;
    const gain = afterDeposit * monthlyRate;
    balance = afterDeposit + gain;
    totalInvested += currentMonthlySip;
    totalGain += gain;

    monthlySchedule.push({
      period: m,
      label: `Month ${m}`,
      openingBalance: roundMoney(opening),
      contributionOrPayment: roundMoney(currentMonthlySip),
      principalPart: roundMoney(currentMonthlySip),
      interestPart: roundMoney(gain),
      endingBalance: roundMoney(balance),
      cumulativeInterest: roundMoney(totalGain),
      cumulativePrincipal: roundMoney(totalInvested)
    });
  }

  const yearlySchedule: ScheduleRow[] = [];
  for (let i = 0; i < monthlySchedule.length; i += 12) {
    const slice = monthlySchedule.slice(i, i + 12);
    const yearNum = Math.floor(i / 12) + 1;
    const first = slice[0];
    const last = slice[slice.length - 1];
    yearlySchedule.push({
      period: yearNum,
      label: `Year ${yearNum}`,
      openingBalance: first.openingBalance,
      contributionOrPayment: roundMoney(slice.reduce((s, r) => s + r.contributionOrPayment, 0)),
      principalPart: roundMoney(slice.reduce((s, r) => s + r.principalPart, 0)),
      interestPart: roundMoney(slice.reduce((s, r) => s + r.interestPart, 0)),
      endingBalance: last.endingBalance,
      cumulativeInterest: last.cumulativeInterest,
      cumulativePrincipal: last.cumulativePrincipal
    });
  }

  return {
    maturityValue: roundMoney(balance),
    totalInvested: roundMoney(totalInvested),
    estimatedGain: roundMoney(totalGain),
    absoluteReturnPercent: totalInvested > 0 ? roundMoney((totalGain / totalInvested) * 100) : 0,
    finalMonthlySip: roundMoney(currentMonthlySip),
    yearlySchedule,
    monthlySchedule
  };
}

export interface SavingsGoalInput {
  targetAmount: number;
  currentSavings: number;
  annualReturnPercent: number;
  months: number;
}

export interface SavingsGoalResult {
  requiredMonthlyDeposit: number;
  requiredWeeklyDeposit: number;
  totalPrincipalContributed: number;
  totalInterestEarned: number;
  finalBalance: number;
  alreadyFunded: boolean;
  monthlySchedule: ScheduleRow[];
  yearlySchedule: ScheduleRow[];
}

export function calculateSavingsGoal(input: SavingsGoalInput): SavingsGoalResult {
  const { targetAmount, currentSavings, annualReturnPercent, months } = input;
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    throw new Error('Target savings goal must be greater than 0.');
  }
  if (!Number.isFinite(currentSavings) || currentSavings < 0) {
    throw new Error('Current savings cannot be negative.');
  }
  if (!Number.isFinite(annualReturnPercent) || annualReturnPercent < 0 || annualReturnPercent > 100) {
    throw new Error('Annual APY must be between 0% and 100%.');
  }
  if (!Number.isFinite(months) || months <= 0 || months > 1200) {
    throw new Error('Timeframe must be between 1 and 1,200 months.');
  }

  const r = annualReturnPercent / 100 / 12;
  const n = Math.round(months);
  const futureOfCurrent = currentSavings * Math.pow(1 + r, n);
  const shortfall = Math.max(0, targetAmount - futureOfCurrent);
  const alreadyFunded = shortfall <= 1e-6;

  let monthlyDeposit = 0;
  if (!alreadyFunded) {
    if (r === 0) {
      monthlyDeposit = shortfall / n;
    } else {
      monthlyDeposit = (shortfall * r) / (Math.pow(1 + r, n) - 1);
    }
  }

  const monthlySchedule: ScheduleRow[] = [];
  let balance = currentSavings;
  let cumulativePrincipal = currentSavings;
  let cumulativeInterest = 0;

  for (let m = 1; m <= n; m++) {
    const opening = balance;
    const interest = opening * r;
    balance = opening + interest + monthlyDeposit;
    cumulativePrincipal += monthlyDeposit;
    cumulativeInterest += interest;

    monthlySchedule.push({
      period: m,
      label: `Month ${m}`,
      openingBalance: roundMoney(opening),
      contributionOrPayment: roundMoney(monthlyDeposit),
      principalPart: roundMoney(monthlyDeposit),
      interestPart: roundMoney(interest),
      endingBalance: roundMoney(balance),
      cumulativeInterest: roundMoney(cumulativeInterest),
      cumulativePrincipal: roundMoney(cumulativePrincipal)
    });
  }

  const yearlySchedule: ScheduleRow[] = [];
  for (let i = 0; i < monthlySchedule.length; i += 12) {
    const slice = monthlySchedule.slice(i, i + 12);
    const yearNum = Math.floor(i / 12) + 1;
    const first = slice[0];
    const last = slice[slice.length - 1];
    yearlySchedule.push({
      period: yearNum,
      label: `Year ${yearNum}`,
      openingBalance: first.openingBalance,
      contributionOrPayment: roundMoney(slice.reduce((s, row) => s + row.contributionOrPayment, 0)),
      principalPart: roundMoney(slice.reduce((s, row) => s + row.principalPart, 0)),
      interestPart: roundMoney(slice.reduce((s, row) => s + row.interestPart, 0)),
      endingBalance: last.endingBalance,
      cumulativeInterest: last.cumulativeInterest,
      cumulativePrincipal: last.cumulativePrincipal
    });
  }

  return {
    requiredMonthlyDeposit: roundMoney(monthlyDeposit),
    requiredWeeklyDeposit: roundMoney((monthlyDeposit * 12) / 52),
    totalPrincipalContributed: roundMoney(cumulativePrincipal),
    totalInterestEarned: roundMoney(cumulativeInterest),
    finalBalance: roundMoney(balance),
    alreadyFunded,
    monthlySchedule,
    yearlySchedule
  };
}

export interface CagrInput {
  startValue: number;
  endValue: number;
  years: number;
}

export interface CagrResult {
  cagrPercent: number;
  totalGrowthPercent: number;
  absoluteGain: number;
  doublingYears: number | null;
  yearlySchedule: ScheduleRow[];
}

export function calculateCagr(input: CagrInput): CagrResult {
  const { startValue, endValue, years } = input;
  if (!Number.isFinite(startValue) || startValue <= 0) {
    throw new Error('Beginning value must be greater than 0.');
  }
  if (!Number.isFinite(endValue) || endValue <= 0) {
    throw new Error('Ending value must be greater than 0.');
  }
  if (!Number.isFinite(years) || years <= 0 || years > 200) {
    throw new Error('Number of years must be greater than 0 and at most 200.');
  }

  const cagr = Math.pow(endValue / startValue, 1 / years) - 1;
  const totalGrowthPercent = ((endValue - startValue) / startValue) * 100;
  const absoluteGain = endValue - startValue;
  const doublingYears = cagr > 0 ? Math.log(2) / Math.log(1 + cagr) : null;

  const fullYears = Math.ceil(years);
  const yearlySchedule: ScheduleRow[] = [];
  let prev = startValue;
  let cumInterest = 0;

  for (let y = 1; y <= fullYears; y++) {
    const t = Math.min(y, years);
    const end = startValue * Math.pow(1 + cagr, t);
    const delta = end - prev;
    cumInterest += delta;
    yearlySchedule.push({
      period: y,
      label: t < y ? `Year ${roundMoney(t, 2)}` : `Year ${y}`,
      openingBalance: roundMoney(prev),
      contributionOrPayment: 0,
      principalPart: 0,
      interestPart: roundMoney(delta),
      endingBalance: roundMoney(end),
      cumulativeInterest: roundMoney(cumInterest),
      cumulativePrincipal: roundMoney(startValue)
    });
    prev = end;
  }

  return {
    cagrPercent: roundMoney(cagr * 100, 3),
    totalGrowthPercent: roundMoney(totalGrowthPercent, 2),
    absoluteGain: roundMoney(absoluteGain),
    doublingYears: doublingYears !== null ? roundMoney(doublingYears, 2) : null,
    yearlySchedule
  };
}

export interface InflationInput {
  amount: number;
  annualInflationPercent: number;
  years: number;
  direction: 'future-cost' | 'purchasing-power';
}

export interface InflationResult {
  adjustedAmount: number;
  purchasingPowerOfOriginal: number;
  futureCostEquivalent: number;
  cumulativeInflationPercent: number;
  valueLost: number;
  yearlySchedule: ScheduleRow[];
}

export function calculateInflation(input: InflationInput): InflationResult {
  const { amount, annualInflationPercent, years, direction } = input;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Amount must be greater than 0.');
  }
  if (!Number.isFinite(annualInflationPercent) || annualInflationPercent < -50 || annualInflationPercent > 200) {
    throw new Error('Inflation rate must be between -50% and 200%.');
  }
  if (!Number.isFinite(years) || years <= 0 || years > 150) {
    throw new Error('Years must be between 0.1 and 150.');
  }

  const r = annualInflationPercent / 100;
  const factor = Math.pow(1 + r, years);
  const futureCostEquivalent = amount * factor;
  const purchasingPowerOfOriginal = factor === 0 ? amount : amount / factor;
  const cumulativeInflationPercent = (factor - 1) * 100;

  const fullYears = Math.ceil(years);
  const yearlySchedule: ScheduleRow[] = [];
  let prev = amount;

  for (let y = 1; y <= fullYears; y++) {
    const t = Math.min(y, years);
    const f = Math.pow(1 + r, t);
    const current = direction === 'future-cost' ? amount * f : amount / f;
    const change = current - prev;
    yearlySchedule.push({
      period: y,
      label: t < y ? `Year ${roundMoney(t, 2)}` : `Year ${y}`,
      openingBalance: roundMoney(prev),
      contributionOrPayment: 0,
      principalPart: 0,
      interestPart: roundMoney(change),
      endingBalance: roundMoney(current),
      cumulativeInterest: roundMoney(current - amount),
      cumulativePrincipal: roundMoney(amount)
    });
    prev = current;
  }

  return {
    adjustedAmount: roundMoney(
      direction === 'future-cost' ? futureCostEquivalent : purchasingPowerOfOriginal
    ),
    purchasingPowerOfOriginal: roundMoney(purchasingPowerOfOriginal),
    futureCostEquivalent: roundMoney(futureCostEquivalent),
    cumulativeInflationPercent: roundMoney(cumulativeInflationPercent, 2),
    valueLost: roundMoney(amount - purchasingPowerOfOriginal),
    yearlySchedule
  };
}

export interface RuleOf72Input {
  annualRatePercent: number;
  principal?: number;
  solveFor?: 'years' | 'rate';
  targetYears?: number;
}

export interface RuleOf72Result {
  rule72Years: number;
  rule70Years: number;
  rule693Years: number;
  exactDoublingYears: number;
  exactTriplingYears: number;
  requiredRateExact: number | null;
  requiredRateRule72: number | null;
  differenceYears: number;
  yearlySchedule: ScheduleRow[];
}

export function calculateRuleOf72(input: RuleOf72Input): RuleOf72Result {
  const { annualRatePercent, principal = 10000, solveFor = 'years', targetYears = 10 } = input;
  const cleanPrincipal = Number.isFinite(principal) && principal > 0 ? principal : 10000;

  if (solveFor === 'rate') {
    if (!Number.isFinite(targetYears) || targetYears <= 0 || targetYears > 200) {
      throw new Error('Target doubling years must be between 0.1 and 200.');
    }
    const requiredRateExact = (Math.pow(2, 1 / targetYears) - 1) * 100;
    const requiredRateRule72 = 72 / targetYears;
    const r = requiredRateExact / 100;
    const schedule: ScheduleRow[] = [];
    let prev = cleanPrincipal;
    const steps = Math.min(40, Math.ceil(targetYears));
    for (let y = 1; y <= steps; y++) {
      const end = cleanPrincipal * Math.pow(1 + r, y);
      schedule.push({
        period: y,
        label: `Year ${y}`,
        openingBalance: roundMoney(prev),
        contributionOrPayment: 0,
        principalPart: 0,
        interestPart: roundMoney(end - prev),
        endingBalance: roundMoney(end),
        cumulativeInterest: roundMoney(end - cleanPrincipal),
        cumulativePrincipal: roundMoney(cleanPrincipal)
      });
      prev = end;
    }

    return {
      rule72Years: roundMoney(targetYears, 2),
      rule70Years: roundMoney(70 / requiredRateExact, 2),
      rule693Years: roundMoney(69.3 / requiredRateExact, 2),
      exactDoublingYears: roundMoney(targetYears, 2),
      exactTriplingYears: roundMoney(Math.log(3) / Math.log(1 + r), 2),
      requiredRateExact: roundMoney(requiredRateExact, 3),
      requiredRateRule72: roundMoney(requiredRateRule72, 3),
      differenceYears: 0,
      yearlySchedule: schedule
    };
  }

  if (!Number.isFinite(annualRatePercent) || annualRatePercent <= 0 || annualRatePercent > 200) {
    throw new Error('Annual return rate must be greater than 0% and at most 200%.');
  }

  const r = annualRatePercent / 100;
  const rule72Years = 72 / annualRatePercent;
  const rule70Years = 70 / annualRatePercent;
  const rule693Years = 69.3 / annualRatePercent;
  const exactDoublingYears = Math.log(2) / Math.log(1 + r);
  const exactTriplingYears = Math.log(3) / Math.log(1 + r);

  const schedule: ScheduleRow[] = [];
  let prev = cleanPrincipal;
  const yearsHorizon = Math.min(50, Math.max(5, Math.ceil(exactDoublingYears * 2)));
  for (let y = 1; y <= yearsHorizon; y++) {
    const end = cleanPrincipal * Math.pow(1 + r, y);
    schedule.push({
      period: y,
      label: `Year ${y}`,
      openingBalance: roundMoney(prev),
      contributionOrPayment: 0,
      principalPart: 0,
      interestPart: roundMoney(end - prev),
      endingBalance: roundMoney(end),
      cumulativeInterest: roundMoney(end - cleanPrincipal),
      cumulativePrincipal: roundMoney(cleanPrincipal)
    });
    prev = end;
  }

  return {
    rule72Years: roundMoney(rule72Years, 2),
    rule70Years: roundMoney(rule70Years, 2),
    rule693Years: roundMoney(rule693Years, 2),
    exactDoublingYears: roundMoney(exactDoublingYears, 2),
    exactTriplingYears: roundMoney(exactTriplingYears, 2),
    requiredRateExact: null,
    requiredRateRule72: null,
    differenceYears: roundMoney(Math.abs(rule72Years - exactDoublingYears), 2),
    yearlySchedule: schedule
  };
}

// ============================================================================
// 4. EVERYDAY MONEY: DISCOUNT, VAT, TIP, SPLIT BILL, UNIT PRICE, ELECTRICITY, FUEL
// ============================================================================

export interface DiscountInput {
  originalPrice: number;
  discountPercent: number;
  extraDiscountPercent?: number;
  taxPercent?: number;
}

export interface DiscountResult {
  firstDiscountAmount: number;
  priceAfterFirst: number;
  extraDiscountAmount: number;
  subtotalAfterDiscounts: number;
  totalSavings: number;
  effectiveDiscountPercent: number;
  taxAmount: number;
  finalPrice: number;
}

export function calculateDiscount(input: DiscountInput): DiscountResult {
  const {
    originalPrice,
    discountPercent,
    extraDiscountPercent = 0,
    taxPercent = 0
  } = input;

  if (!Number.isFinite(originalPrice) || originalPrice < 0) {
    throw new Error('Original price must be 0 or greater.');
  }
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new Error('Discount percentage must be between 0% and 100%.');
  }
  if (!Number.isFinite(extraDiscountPercent) || extraDiscountPercent < 0 || extraDiscountPercent > 100) {
    throw new Error('Extra discount percentage must be between 0% and 100%.');
  }
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
    throw new Error('Tax percentage must be between 0% and 100%.');
  }

  const firstDiscountAmount = originalPrice * (discountPercent / 100);
  const priceAfterFirst = originalPrice - firstDiscountAmount;
  const extraDiscountAmount = priceAfterFirst * (extraDiscountPercent / 100);
  const subtotalAfterDiscounts = priceAfterFirst - extraDiscountAmount;
  const totalSavings = firstDiscountAmount + extraDiscountAmount;
  const effectiveDiscountPercent = originalPrice > 0 ? (totalSavings / originalPrice) * 100 : 0;
  const taxAmount = subtotalAfterDiscounts * (taxPercent / 100);
  const finalPrice = subtotalAfterDiscounts + taxAmount;

  return {
    firstDiscountAmount: roundMoney(firstDiscountAmount),
    priceAfterFirst: roundMoney(priceAfterFirst),
    extraDiscountAmount: roundMoney(extraDiscountAmount),
    subtotalAfterDiscounts: roundMoney(subtotalAfterDiscounts),
    totalSavings: roundMoney(totalSavings),
    effectiveDiscountPercent: roundMoney(effectiveDiscountPercent, 2),
    taxAmount: roundMoney(taxAmount),
    finalPrice: roundMoney(finalPrice)
  };
}

export interface VatInput {
  amount: number;
  vatRatePercent: number;
  mode: 'add' | 'remove';
}

export interface VatResult {
  netAmount: number;
  vatAmount: number;
  grossAmount: number;
  effectiveVatPercent: number;
}

export function calculateVat(input: VatInput): VatResult {
  const { amount, vatRatePercent, mode } = input;
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error('Amount must be 0 or greater.');
  }
  if (!Number.isFinite(vatRatePercent) || vatRatePercent < 0 || vatRatePercent > 100) {
    throw new Error('VAT / GST rate must be between 0% and 100%.');
  }

  const rate = vatRatePercent / 100;
  let netAmount = 0;
  let vatAmount = 0;
  let grossAmount = 0;

  if (mode === 'add') {
    netAmount = amount;
    vatAmount = amount * rate;
    grossAmount = amount + vatAmount;
  } else {
    grossAmount = amount;
    netAmount = amount / (1 + rate);
    vatAmount = grossAmount - netAmount;
  }

  return {
    netAmount: roundMoney(netAmount),
    vatAmount: roundMoney(vatAmount),
    grossAmount: roundMoney(grossAmount),
    effectiveVatPercent: vatRatePercent
  };
}

export interface TipInput {
  billAmount: number;
  tipPercent: number;
  splitCount: number;
  taxPercent?: number;
  tipOnPreTax?: boolean;
  roundPerPerson?: 'none' | 'up' | 'nearest';
}

export interface TipResult {
  subtotal: number;
  taxAmount: number;
  tipAmount: number;
  totalBill: number;
  perPersonTotal: number;
  perPersonTip: number;
  effectiveTipPercent: number;
}

export function calculateTip(input: TipInput): TipResult {
  const {
    billAmount,
    tipPercent,
    splitCount,
    taxPercent = 0,
    tipOnPreTax = true,
    roundPerPerson = 'none'
  } = input;

  if (!Number.isFinite(billAmount) || billAmount < 0) {
    throw new Error('Bill amount must be 0 or greater.');
  }
  if (!Number.isFinite(tipPercent) || tipPercent < 0 || tipPercent > 200) {
    throw new Error('Tip percentage must be between 0% and 200%.');
  }
  if (!Number.isFinite(splitCount) || splitCount < 1 || splitCount > 200) {
    throw new Error('Split count must be between 1 and 200 people.');
  }
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
    throw new Error('Tax percentage must be between 0% and 100%.');
  }

  const people = Math.round(splitCount);
  const taxAmount = billAmount * (taxPercent / 100);
  const tipBase = tipOnPreTax ? billAmount : billAmount + taxAmount;
  let tipAmount = tipBase * (tipPercent / 100);
  let totalBill = billAmount + taxAmount + tipAmount;
  let perPersonTotal = totalBill / people;

  if (roundPerPerson === 'up') {
    perPersonTotal = Math.ceil(perPersonTotal);
    totalBill = perPersonTotal * people;
    tipAmount = Math.max(0, totalBill - billAmount - taxAmount);
  } else if (roundPerPerson === 'nearest') {
    perPersonTotal = Math.round(perPersonTotal);
    totalBill = perPersonTotal * people;
    tipAmount = Math.max(0, totalBill - billAmount - taxAmount);
  }

  return {
    subtotal: roundMoney(billAmount),
    taxAmount: roundMoney(taxAmount),
    tipAmount: roundMoney(tipAmount),
    totalBill: roundMoney(totalBill),
    perPersonTotal: roundMoney(perPersonTotal),
    perPersonTip: roundMoney(tipAmount / people),
    effectiveTipPercent: tipBase > 0 ? roundMoney((tipAmount / tipBase) * 100, 1) : 0
  };
}

export interface SplitBillInput {
  subtotal: number;
  taxPercent: number;
  tipPercent: number;
  people: number;
  extraFee?: number;
  rounding?: 'none' | 'up-dollar' | 'up-half';
}

export interface SplitBillResult {
  subtotal: number;
  taxAmount: number;
  tipAmount: number;
  extraFee: number;
  grandTotal: number;
  perPersonBase: number;
  perPersonTax: number;
  perPersonTip: number;
  perPersonTotal: number;
}

export function calculateSplitBill(input: SplitBillInput): SplitBillResult {
  const {
    subtotal,
    taxPercent,
    tipPercent,
    people,
    extraFee = 0,
    rounding = 'none'
  } = input;

  if (!Number.isFinite(subtotal) || subtotal < 0) {
    throw new Error('Subtotal must be 0 or greater.');
  }
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
    throw new Error('Tax percentage must be between 0% and 100%.');
  }
  if (!Number.isFinite(tipPercent) || tipPercent < 0 || tipPercent > 200) {
    throw new Error('Tip percentage must be between 0% and 200%.');
  }
  if (!Number.isFinite(people) || people < 1 || people > 200) {
    throw new Error('Number of people must be between 1 and 200.');
  }
  if (!Number.isFinite(extraFee) || extraFee < 0) {
    throw new Error('Extra fee cannot be negative.');
  }

  const count = Math.round(people);
  const taxAmount = subtotal * (taxPercent / 100);
  const tipAmount = subtotal * (tipPercent / 100);
  let grandTotal = subtotal + taxAmount + tipAmount + extraFee;
  let perPersonTotal = grandTotal / count;

  if (rounding === 'up-dollar') {
    perPersonTotal = Math.ceil(perPersonTotal);
    grandTotal = perPersonTotal * count;
  } else if (rounding === 'up-half') {
    perPersonTotal = Math.ceil(perPersonTotal * 2) / 2;
    grandTotal = perPersonTotal * count;
  }

  return {
    subtotal: roundMoney(subtotal),
    taxAmount: roundMoney(taxAmount),
    tipAmount: roundMoney(tipAmount),
    extraFee: roundMoney(extraFee),
    grandTotal: roundMoney(grandTotal),
    perPersonBase: roundMoney((subtotal + extraFee) / count),
    perPersonTax: roundMoney(taxAmount / count),
    perPersonTip: roundMoney(tipAmount / count),
    perPersonTotal: roundMoney(perPersonTotal)
  };
}

export type UnitPriceFamily = 'weight' | 'volume' | 'count' | 'length';

export interface UnitPriceUnitSpec {
  id: string;
  label: string;
  family: UnitPriceFamily;
  toBase: number;
}

export const UNIT_PRICE_UNITS: Record<string, UnitPriceUnitSpec> = {
  mg: { id: 'mg', label: 'mg', family: 'weight', toBase: 0.001 },
  g: { id: 'g', label: 'g', family: 'weight', toBase: 1 },
  kg: { id: 'kg', label: 'kg', family: 'weight', toBase: 1000 },
  oz: { id: 'oz', label: 'oz', family: 'weight', toBase: 28.349523125 },
  lb: { id: 'lb', label: 'lb', family: 'weight', toBase: 453.59237 },
  ml: { id: 'ml', label: 'mL', family: 'volume', toBase: 1 },
  l: { id: 'l', label: 'L', family: 'volume', toBase: 1000 },
  fl_oz: { id: 'fl_oz', label: 'fl oz', family: 'volume', toBase: 29.5735295625 },
  gal: { id: 'gal', label: 'gal (US)', family: 'volume', toBase: 3785.411784 },
  pcs: { id: 'pcs', label: 'items', family: 'count', toBase: 1 },
  dozen: { id: 'dozen', label: 'dozen (12)', family: 'count', toBase: 12 },
  cm: { id: 'cm', label: 'cm', family: 'length', toBase: 0.01 },
  m: { id: 'm', label: 'm', family: 'length', toBase: 1 },
  ft: { id: 'ft', label: 'ft', family: 'length', toBase: 0.3048 }
};

export interface UnitPriceOptionInput {
  id: string;
  name: string;
  price: number;
  quantity: number;
  unit: string;
}

export interface UnitPriceEvaluatedOption extends UnitPriceOptionInput {
  pricePerDisplayUnit: number;
  displayUnitLabel: string;
  isBest: boolean;
  percentMoreThanBest: number;
  savingsVsWorstPercent: number;
}

export interface UnitPriceComparisonResult {
  family: UnitPriceFamily;
  displayUnitLabel: string;
  bestId: string;
  options: UnitPriceEvaluatedOption[];
}

function getDisplayScale(family: UnitPriceFamily): { factor: number; label: string } {
  switch (family) {
    case 'weight':
      return { factor: 100, label: '100 g' };
    case 'volume':
      return { factor: 1000, label: '1 L' };
    case 'count':
      return { factor: 1, label: '1 item' };
    case 'length':
      return { factor: 1, label: '1 m' };
  }
}

export function compareUnitPrices(options: readonly UnitPriceOptionInput[]): UnitPriceComparisonResult {
  if (options.length < 2) {
    throw new Error('Provide at least 2 options to compare.');
  }
  const firstUnit = UNIT_PRICE_UNITS[options[0].unit];
  if (!firstUnit) {
    throw new Error(`Unsupported unit: ${options[0].unit}`);
  }
  const family = firstUnit.family;
  const display = getDisplayScale(family);

  const computed = options.map((opt) => {
    const u = UNIT_PRICE_UNITS[opt.unit];
    if (!u) throw new Error(`Unsupported unit: ${opt.unit}`);
    if (u.family !== family) {
      throw new Error(`All options must use the same unit family (${family}).`);
    }
    if (!Number.isFinite(opt.price) || opt.price < 0) {
      throw new Error(`Price for "${opt.name}" must be 0 or greater.`);
    }
    if (!Number.isFinite(opt.quantity) || opt.quantity <= 0) {
      throw new Error(`Quantity for "${opt.name}" must be greater than 0.`);
    }
    const baseQty = opt.quantity * u.toBase;
    const pricePerBase = opt.price / baseQty;
    const pricePerDisplayUnit = pricePerBase * display.factor;
    return {
      ...opt,
      pricePerDisplayUnit
    };
  });

  const minPrice = Math.min(...computed.map((o) => o.pricePerDisplayUnit));
  const maxPrice = Math.max(...computed.map((o) => o.pricePerDisplayUnit));
  const bestOption = computed.find((o) => o.pricePerDisplayUnit === minPrice) ?? computed[0];

  return {
    family,
    displayUnitLabel: display.label,
    bestId: bestOption.id,
    options: computed.map((o) => ({
      ...o,
      pricePerDisplayUnit: roundMoney(o.pricePerDisplayUnit, 4),
      displayUnitLabel: display.label,
      isBest: o.id === bestOption.id,
      percentMoreThanBest:
        minPrice > 0 ? roundMoney(((o.pricePerDisplayUnit - minPrice) / minPrice) * 100, 1) : 0,
      savingsVsWorstPercent:
        maxPrice > 0 ? roundMoney(((maxPrice - o.pricePerDisplayUnit) / maxPrice) * 100, 1) : 0
    }))
  };
}

export interface ElectricityCostInput {
  watts: number;
  hoursPerDay: number;
  daysPerMonth: number;
  ratePerKwh: number;
}

export interface ElectricityCostResult {
  kwhPerHour: number;
  kwhPerDay: number;
  kwhPerMonth: number;
  kwhPerYear: number;
  costPerHour: number;
  costPerDay: number;
  costPerWeek: number;
  costPerMonth: number;
  costPerYear: number;
  estimatedCo2KgPerYear: number;
}

export function calculateElectricityCost(input: ElectricityCostInput): ElectricityCostResult {
  const { watts, hoursPerDay, daysPerMonth, ratePerKwh } = input;
  if (!Number.isFinite(watts) || watts <= 0) {
    throw new Error('Power consumption (Watts) must be greater than 0.');
  }
  if (!Number.isFinite(hoursPerDay) || hoursPerDay <= 0 || hoursPerDay > 24) {
    throw new Error('Hours per day must be between 0.1 and 24.');
  }
  if (!Number.isFinite(daysPerMonth) || daysPerMonth <= 0 || daysPerMonth > 31) {
    throw new Error('Days per month must be between 1 and 31.');
  }
  if (!Number.isFinite(ratePerKwh) || ratePerKwh < 0) {
    throw new Error('Electricity rate per kWh cannot be negative.');
  }

  const kw = watts / 1000;
  const kwhPerDay = kw * hoursPerDay;
  const kwhPerMonth = kwhPerDay * daysPerMonth;
  const kwhPerYear = kwhPerDay * 365;
  const costPerHour = kw * ratePerKwh;
  const costPerDay = kwhPerDay * ratePerKwh;
  const costPerWeek = costPerDay * 7;
  const costPerMonth = kwhPerMonth * ratePerKwh;
  const costPerYear = kwhPerYear * ratePerKwh;

  return {
    kwhPerHour: roundMoney(kw, 4),
    kwhPerDay: roundMoney(kwhPerDay, 3),
    kwhPerMonth: roundMoney(kwhPerMonth, 2),
    kwhPerYear: roundMoney(kwhPerYear, 2),
    costPerHour: roundMoney(costPerHour, 4),
    costPerDay: roundMoney(costPerDay, 2),
    costPerWeek: roundMoney(costPerWeek, 2),
    costPerMonth: roundMoney(costPerMonth, 2),
    costPerYear: roundMoney(costPerYear, 2),
    estimatedCo2KgPerYear: roundMoney(kwhPerYear * 0.4, 1)
  };
}

export type DistanceUnit = 'km' | 'mi';
export type EfficiencyUnit = 'l_per_100km' | 'km_per_l' | 'mpg_us' | 'mpg_uk';
export type FuelPriceUnit = 'per_liter' | 'per_gallon_us';

export interface FuelCostInput {
  distance: number;
  distanceUnit: DistanceUnit;
  efficiency: number;
  efficiencyUnit: EfficiencyUnit;
  fuelPrice: number;
  fuelPriceUnit: FuelPriceUnit;
  roundTrip?: boolean;
}

export interface FuelCostResult {
  totalDistanceKm: number;
  totalDistanceMiles: number;
  litersNeeded: number;
  gallonsUsNeeded: number;
  totalCost: number;
  costPerKm: number;
  costPerMile: number;
}

const KM_PER_MILE = 1.609344;
const LITERS_PER_GALLON_US = 3.785411784;
const LITERS_PER_GALLON_UK = 4.54609;

export function calculateFuelCost(input: FuelCostInput): FuelCostResult {
  const {
    distance,
    distanceUnit,
    efficiency,
    efficiencyUnit,
    fuelPrice,
    fuelPriceUnit,
    roundTrip = false
  } = input;

  if (!Number.isFinite(distance) || distance <= 0) {
    throw new Error('Trip distance must be greater than 0.');
  }
  if (!Number.isFinite(efficiency) || efficiency <= 0) {
    throw new Error('Fuel efficiency must be greater than 0.');
  }
  if (!Number.isFinite(fuelPrice) || fuelPrice < 0) {
    throw new Error('Fuel price cannot be negative.');
  }

  const multiplier = roundTrip ? 2 : 1;
  const distKm = (distanceUnit === 'mi' ? distance * KM_PER_MILE : distance) * multiplier;
  const distMiles = distKm / KM_PER_MILE;

  let litersNeeded = 0;
  switch (efficiencyUnit) {
    case 'l_per_100km':
      litersNeeded = (distKm / 100) * efficiency;
      break;
    case 'km_per_l':
      litersNeeded = distKm / efficiency;
      break;
    case 'mpg_us':
      litersNeeded = (distMiles / efficiency) * LITERS_PER_GALLON_US;
      break;
    case 'mpg_uk':
      litersNeeded = (distMiles / efficiency) * LITERS_PER_GALLON_UK;
      break;
  }

  const gallonsUsNeeded = litersNeeded / LITERS_PER_GALLON_US;
  const pricePerLiter =
    fuelPriceUnit === 'per_gallon_us' ? fuelPrice / LITERS_PER_GALLON_US : fuelPrice;
  const totalCost = litersNeeded * pricePerLiter;

  return {
    totalDistanceKm: roundMoney(distKm, 2),
    totalDistanceMiles: roundMoney(distMiles, 2),
    litersNeeded: roundMoney(litersNeeded, 2),
    gallonsUsNeeded: roundMoney(gallonsUsNeeded, 2),
    totalCost: roundMoney(totalCost, 2),
    costPerKm: roundMoney(totalCost / distKm, 4),
    costPerMile: roundMoney(totalCost / distMiles, 4)
  };
}
