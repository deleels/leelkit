import { describe, expect, it } from 'vitest';
import batchTools from '../../src/tools/utilities/batch-m5-3';
import m53Meta from '../../src/i18n/tools/m5_3.json';
import {
  calculateCagr,
  calculateCompoundInterest,
  calculateDiscount,
  calculateElectricityCost,
  calculateFuelCost,
  calculateInflation,
  calculateLoan,
  calculateMortgage,
  calculateRuleOf72,
  calculateSavingsGoal,
  calculateSimpleInterest,
  calculateSip,
  calculateSplitBill,
  calculateTip,
  calculateVat,
  compareUnitPrices,
  convertAmountToWords,
  scheduleToCsv
} from '../../src/engines/finance-calculators';

const EXPECTED_SLUGS = [
  'amount-in-words',
  'cagr-calculator',
  'compound-interest',
  'discount-calculator',
  'electricity-cost-calculator',
  'emi-calculator',
  'fuel-cost-calculator',
  'inflation-calculator',
  'loan-calculator',
  'mortgage-calculator',
  'rule-of-72',
  'savings-goal',
  'simple-interest',
  'sip-calculator',
  'split-bill',
  'tip-calculator',
  'unit-price',
  'vat-calculator'
] as const;

describe('M5.3 Personal Finance, Loans, Tax & Everyday Money Calculators', () => {
  it('registers all 18 slugs under utilities / M5.3 with complete i18n metadata', () => {
    const slugs = batchTools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());
    for (const tool of batchTools) {
      expect(tool.category).toBe('utilities');
      expect(tool.milestone).toBe('M5.3');
      const entry = (m53Meta as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc.trim().length).toBeGreaterThan(15);
    }
  });

  it('converts amounts to words across USD, EUR, GBP, INR (lakh/crore + paise), and JPY', () => {
    const usd = convertAmountToWords('1250.50', { currency: 'USD', appendOnly: true });
    expect(usd.words).toBe('One Thousand Two Hundred Fifty Dollars And Fifty Cents Only');
    expect(usd.formattedNumeric).toBe('$1,250.50');

    const inr = convertAmountToWords('12345678.05', { currency: 'INR', appendOnly: true });
    expect(inr.words).toBe(
      'One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight Rupees And Five Paise Only'
    );
    expect(inr.formattedNumeric).toBe('₹1,23,45,678.05');

    const inrSingular = convertAmountToWords('1.01', { currency: 'INR', appendOnly: false });
    expect(inrSingular.words).toBe('One Rupee And One Paisa');

    const gbp = convertAmountToWords('42.01', { currency: 'GBP', appendOnly: false });
    expect(gbp.words).toBe('Forty-Two Pounds And One Penny');

    const eur = convertAmountToWords('-99.999', { currency: 'EUR', appendOnly: false });
    expect(eur.words).toBe('Minus One Hundred Euros');

    const jpy = convertAmountToWords('150000.6', { currency: 'JPY', appendOnly: false });
    expect(jpy.words).toBe('One Hundred Fifty Thousand One Yen');
    expect(jpy.formattedNumeric).toBe('¥150,001');
  });

  it('calculates loan and EMI amortization schedules with 0% edge case and extra payments', () => {
    const zeroRate = calculateLoan({
      principal: 12000,
      annualRatePercent: 0,
      termMonths: 12
    });
    expect(zeroRate.periodicPayment).toBe(1000);
    expect(zeroRate.totalInterest).toBe(0);
    expect(zeroRate.monthlySchedule).toHaveLength(12);
    expect(zeroRate.monthlySchedule[11].endingBalance).toBe(0);

    const standard = calculateLoan({
      principal: 100000,
      annualRatePercent: 6,
      termMonths: 120
    });
    expect(standard.periodicPayment).toBeCloseTo(1110.21, 2);
    expect(standard.yearlySchedule).toHaveLength(10);
    expect(standard.monthlySchedule[standard.monthlySchedule.length - 1].endingBalance).toBe(0);

    const accelerated = calculateLoan({
      principal: 100000,
      annualRatePercent: 6,
      termMonths: 120,
      extraPayment: 250
    });
    expect(accelerated.actualPeriods).toBeLessThan(120);
    expect(accelerated.interestSaved).toBeGreaterThan(5000);

    const csv = scheduleToCsv(standard.yearlySchedule);
    expect(csv.split('\n')[0]).toContain('Period,Opening Balance');
    expect(csv.split('\n')).toHaveLength(11);
  });

  it('calculates mortgage PITI and applies PMI only when LTV > 80%', () => {
    const noPmi = calculateMortgage({
      homePrice: 400000,
      downPayment: 80000,
      annualRatePercent: 6,
      termYears: 30,
      annualPropertyTax: 4800,
      annualInsurance: 1200,
      monthlyHoa: 150,
      pmiRatePercent: 0.5
    });
    expect(noPmi.loanAmount).toBe(320000);
    expect(noPmi.ltvPercent).toBe(80);
    expect(noPmi.monthlyPmi).toBe(0);
    expect(noPmi.monthlyPrincipalAndInterest).toBeCloseTo(1918.56, 2);
    expect(noPmi.totalMonthlyPayment).toBeCloseTo(1918.56 + 400 + 100 + 150, 2);

    const withPmi = calculateMortgage({
      homePrice: 400000,
      downPayment: 40000,
      annualRatePercent: 6,
      termYears: 30,
      pmiRatePercent: 0.5
    });
    expect(withPmi.ltvPercent).toBe(90);
    expect(withPmi.monthlyPmi).toBe(150);
  });

  it('calculates compound interest across frequencies and continuous compounding', () => {
    const annual = calculateCompoundInterest({
      principal: 10000,
      annualRatePercent: 10,
      years: 2,
      frequency: 'annually',
      monthlyContribution: 0
    });
    expect(annual.finalBalance).toBe(12100);
    expect(annual.totalInterest).toBe(2100);

    const continuous = calculateCompoundInterest({
      principal: 10000,
      annualRatePercent: 10,
      years: 2,
      frequency: 'continuous',
      monthlyContribution: 0
    });
    expect(continuous.finalBalance).toBeCloseTo(10000 * Math.exp(0.2), 2);
  });

  it('calculates SIP, savings goal, simple interest, CAGR, inflation, and Rule of 72', () => {
    const sip = calculateSip({
      monthlyInvestment: 1000,
      annualReturnPercent: 12,
      years: 10,
      annualStepUpPercent: 0
    });
    expect(sip.totalInvested).toBe(120000);
    expect(sip.maturityValue).toBeCloseTo(232339.08, 1);

    const sipStep = calculateSip({
      monthlyInvestment: 1000,
      annualReturnPercent: 12,
      years: 10,
      annualStepUpPercent: 10
    });
    expect(sipStep.maturityValue).toBeGreaterThan(sip.maturityValue);

    const goal = calculateSavingsGoal({
      targetAmount: 20000,
      currentSavings: 5000,
      annualReturnPercent: 6,
      months: 24
    });
    expect(goal.finalBalance).toBeCloseTo(20000, 1);
    expect(goal.requiredMonthlyDeposit).toBeGreaterThan(500);

    const si = calculateSimpleInterest({ principal: 5000, annualRatePercent: 6, years: 3 });
    expect(si.totalInterest).toBe(900);
    expect(si.totalAmount).toBe(5900);

    const cagr = calculateCagr({ startValue: 10000, endValue: 25937.42, years: 10 });
    expect(cagr.cagrPercent).toBeCloseTo(10, 1);

    const inf = calculateInflation({
      amount: 1000,
      annualInflationPercent: 5,
      years: 10,
      direction: 'future-cost'
    });
    expect(inf.futureCostEquivalent).toBeCloseTo(1628.89, 2);

    const r72 = calculateRuleOf72({ annualRatePercent: 8 });
    expect(r72.rule72Years).toBe(9);
    expect(r72.exactDoublingYears).toBeCloseTo(9.01, 2);

    const r72Rate = calculateRuleOf72({ annualRatePercent: 8, solveFor: 'rate', targetYears: 6 });
    expect(r72Rate.requiredRateRule72).toBe(12);
  });

  it('calculates discount, VAT, tip, split-bill, unit-price, electricity, and fuel costs', () => {
    const disc = calculateDiscount({
      originalPrice: 200,
      discountPercent: 20,
      extraDiscountPercent: 10,
      taxPercent: 5
    });
    expect(disc.subtotalAfterDiscounts).toBe(144);
    expect(disc.totalSavings).toBe(56);
    expect(disc.finalPrice).toBe(151.2);

    const vatAdd = calculateVat({ amount: 100, vatRatePercent: 20, mode: 'add' });
    expect(vatAdd.grossAmount).toBe(120);
    const vatRem = calculateVat({ amount: 120, vatRatePercent: 20, mode: 'remove' });
    expect(vatRem.netAmount).toBe(100);
    expect(vatRem.vatAmount).toBe(20);

    const tip = calculateTip({
      billAmount: 100,
      tipPercent: 20,
      splitCount: 4,
      taxPercent: 10,
      tipOnPreTax: true
    });
    expect(tip.tipAmount).toBe(20);
    expect(tip.totalBill).toBe(130);
    expect(tip.perPersonTotal).toBe(32.5);

    const split = calculateSplitBill({
      subtotal: 100,
      taxPercent: 10,
      tipPercent: 15,
      people: 5,
      extraFee: 5
    });
    expect(split.grandTotal).toBe(130);
    expect(split.perPersonTotal).toBe(26);

    const unitComp = compareUnitPrices([
      { id: 'a', name: 'Small', price: 4.99, quantity: 500, unit: 'g' },
      { id: 'b', name: 'Bulk', price: 8.49, quantity: 1, unit: 'kg' }
    ]);
    expect(unitComp.bestId).toBe('b');
    expect(() =>
      compareUnitPrices([
        { id: 'a', name: 'A', price: 5, quantity: 500, unit: 'g' },
        { id: 'b', name: 'B', price: 5, quantity: 500, unit: 'ml' }
      ])
    ).toThrow();

    const elec = calculateElectricityCost({
      watts: 1000,
      hoursPerDay: 5,
      daysPerMonth: 30,
      ratePerKwh: 0.2
    });
    expect(elec.kwhPerMonth).toBe(150);
    expect(elec.costPerMonth).toBe(30);

    const fuel = calculateFuelCost({
      distance: 200,
      distanceUnit: 'km',
      efficiency: 8,
      efficiencyUnit: 'l_per_100km',
      fuelPrice: 1.5,
      fuelPriceUnit: 'per_liter',
      roundTrip: true
    });
    expect(fuel.totalDistanceKm).toBe(400);
    expect(fuel.litersNeeded).toBe(32);
    expect(fuel.totalCost).toBe(48);
  });
});
