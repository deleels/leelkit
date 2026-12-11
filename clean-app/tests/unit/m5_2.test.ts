import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import m52Tools from '../../src/tools/utilities/batch-m5-2';
import m52I18n from '../../src/i18n/tools/m5_2.json';

const mockSetStatusText = vi.fn();
const mockSetHeaderActions = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: mockSetHeaderActions
  })
}));

import BatchM52UiA from '../../src/tools/utilities/batch-m5-2-ui-a';
import BatchM52UiB from '../../src/tools/utilities/batch-m5-2-ui-b';
import {
  arabicToRoman,
  calculateAspectRatio,
  calculateAverageStats,
  calculateBmi,
  calculateCalories,
  calculateExponent,
  calculateFactorial,
  calculateFractions,
  calculateGcdLcm,
  calculateLogarithm,
  calculateModulo,
  calculatePace,
  calculatePercentage,
  calculatePercentageChange,
  calculateRatio,
  calculateWeightedAverage,
  checkPrimeNumber,
  convertNumberToWords,
  evaluateExpression,
  romanToArabic,
  solveProportion,
  solveQuadratic
} from '../../src/engines/math-calculators';

const EXPECTED_SLUGS = [
  'aspect-ratio',
  'average-calculator',
  'bmi-calculator',
  'calorie-calculator',
  'exponent-calculator',
  'factorial-calculator',
  'fraction-calculator',
  'gcd-lcm',
  'logarithm-calculator',
  'modulo-calculator',
  'number-to-words',
  'pace-calculator',
  'percentage-calculator',
  'percentage-change',
  'prime-checker',
  'proportion-calculator',
  'quadratic-solver',
  'ratio-calculator',
  'roman-numerals',
  'scientific-calculator',
  'scientific-calculator-pro',
  'weighted-average'
] as const;

describe('M5.2 Batch Manifest, i18n Coverage & Clean Security', () => {
  it('registers all 22 M5.2 utilities tools with valid metadata and lazy UI loader', () => {
    expect(m52Tools).toHaveLength(22);
    const slugs = m52Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of m52Tools) {
      expect(tool.category).toBe('utilities');
      expect(tool.milestone).toBe('M5.2');
      expect(typeof tool.load).toBe('function');
      const meta = (m52I18n as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.length).toBeGreaterThan(2);
      expect(meta.shortDesc.length).toBeGreaterThan(15);
    }
  });

  it('never uses eval() or new Function() in math-calculators engine or UI', () => {
    const files = [
      '../../src/engines/math-calculators.ts',
      '../../src/tools/utilities/batch-m5-2-ui-a.tsx',
      '../../src/tools/utilities/batch-m5-2-ui-b.tsx'
    ];
    for (const rel of files) {
      const src = readFileSync(resolve(__dirname, rel), 'utf8');
      expect(src).not.toMatch(/\beval\s*\(/);
      expect(src).not.toMatch(/\bnew\s+Function\s*\(/);
    }
  });
});

describe('M5.2 Safe Recursive-Descent Expression Parser', () => {
  it('evaluates precedence, parentheses, right-associative powers, implicit multiplication, and factorial', () => {
    expect(evaluateExpression('2 + 3 * 4^2').value).toBe(50);
    expect(evaluateExpression('2^3^2').value).toBe(512);
    expect(evaluateExpression('2(3 + 4)').value).toBe(14);
    expect(evaluateExpression('2pi', { angleMode: 'RAD' }).value).toBeCloseTo(Math.PI * 2, 10);
    expect(evaluateExpression('5! + sqrt(81)').value).toBe(129);
    expect(evaluateExpression('ncr(10, 3) + npr(5, 2)').value).toBe(140);
    expect(evaluateExpression('ans * 3 + 1', { ans: 10 }).value).toBe(31);
  });

  it('handles DEG and RAD trigonometry and inverse trig accurately', () => {
    expect(evaluateExpression('sin(30) + cos(60)', { angleMode: 'DEG' }).value).toBeCloseTo(1, 10);
    expect(evaluateExpression('sin(pi / 6)', { angleMode: 'RAD' }).value).toBeCloseTo(0.5, 10);
    expect(evaluateExpression('asin(0.5)', { angleMode: 'DEG' }).value).toBeCloseTo(30, 10);
    expect(evaluateExpression('atan(1)', { angleMode: 'DEG' }).value).toBeCloseTo(45, 10);
  });

  it('rejects division by zero, unknown identifiers, and unbalanced parentheses', () => {
    expect(() => evaluateExpression('10 / (5 - 5)')).toThrow(/Division by zero/);
    expect(() => evaluateExpression('(2 + 3')).toThrow(/Missing closing/);
    expect(() => evaluateExpression('foo(10)')).toThrow(/Unknown function/);
    expect(() => evaluateExpression('alert(1)')).toThrow(/Unknown function/);
  });
});

describe('M5.2 BigInt Factorial, Prime Checker, Quadratic, Roman & Words', () => {
  it('computes exact BigInt factorials from 0! to 1000! with digit count and trailing zeros', () => {
    const f0 = calculateFactorial(0);
    expect(f0.exact).toBe('1');
    expect(f0.trailingZeros).toBe(0);

    const f20 = calculateFactorial(20);
    expect(f20.exact).toBe('2432902008176640000');
    expect(f20.trailingZeros).toBe(4);

    const f1000 = calculateFactorial(1000);
    expect(f1000.digitCount).toBe(2568);
    expect(f1000.trailingZeros).toBe(249);
    expect(() => calculateFactorial(1001)).toThrow();
    expect(() => calculateFactorial(-1)).toThrow();
  });

  it('checks primality, factorizes composites, and finds previous/next primes', () => {
    const p = checkPrimeNumber('2027');
    expect(p.isPrime).toBe(true);
    expect(p.previousPrime).toBe('2017');
    expect(p.nextPrime).toBe('2029');

    const comp = checkPrimeNumber('360');
    expect(comp.isPrime).toBe(false);
    expect(comp.factorizationText).toBe('2^3 × 3^2 × 5');
    expect(comp.divisorCount).toBe(24);
    expect(comp.previousPrime).toBe('359');
    expect(comp.nextPrime).toBe('367');

    const large = checkPrimeNumber('999999937');
    expect(large.isPrime).toBe(true);

    expect(checkPrimeNumber('1').classification).toContain('Unit');
  });

  it('solves quadratic equations with real, repeated, and complex conjugate roots', () => {
    const twoReal = solveQuadratic(1, -5, 6);
    expect(twoReal.realRoots.sort((a, b) => a - b)).toEqual([2, 3]);

    const repeated = solveQuadratic(1, -4, 4);
    expect(repeated.discriminant).toBe(0);
    expect(repeated.realRoots).toEqual([2]);

    const complex = solveQuadratic(1, 2, 5);
    expect(complex.discriminant).toBe(-16);
    expect(complex.root1Text).toBe('-1 + 2i');
    expect(complex.root2Text).toBe('-1 - 2i');
    expect(complex.complexParts).toEqual({ real: -1, imag: 2 });

    const linear = solveQuadratic(0, 2, -8);
    expect(linear.isLinear).toBe(true);
    expect(linear.realRoots).toEqual([4]);
  });

  it('converts Roman numerals bidirectionally (1..3999 and extended) with canonical validation', () => {
    expect(arabicToRoman(1994).romanAscii).toBe('MCMXCIV');
    expect(arabicToRoman(3999).romanAscii).toBe('MMMCMXCIX');
    expect(arabicToRoman(15000).romanAscii).toBe('(XV)');
    expect(arabicToRoman(15000).extendedUsed).toBe(true);

    expect(romanToArabic('MCMXCIV').arabic).toBe(1994);
    expect(romanToArabic('(XV)CC').arabic).toBe(15200);
    expect(() => romanToArabic('IIII', { strict: true })).toThrow(/Non-canonical/);
    expect(romanToArabic('IIII', { strict: false }).arabic).toBe(4);
  });

  it('converts integers, negatives, decimals, large scales, and ordinals to English words', () => {
    expect(convertNumberToWords('0').cardinal).toBe('zero');
    expect(convertNumberToWords('0').ordinal).toBe('zeroth');
    expect(convertNumberToWords('21').ordinal).toBe('twenty-first');
    expect(convertNumberToWords('1234567').cardinal).toBe(
      'one million two hundred thirty-four thousand five hundred sixty-seven'
    );
    expect(convertNumberToWords('-42.05').cardinal).toBe('negative forty-two point zero five');
    expect(convertNumberToWords('1000000000000').cardinal).toBe('one trillion');
  });
});

describe('M5.2 Health, Percentage, Ratio, Fraction, Number Theory & Stats', () => {
  it('computes BMI, Calories, and Pace metrics accurately', () => {
    const bmi = calculateBmi(70, 175);
    expect(bmi.bmi).toBeCloseTo(22.857, 2);
    expect(bmi.category).toBe('Normal weight');

    const cal = calculateCalories({ sex: 'male', age: 30, weightKg: 75, heightCm: 180, activity: 'moderate' });
    expect(cal.bmr).toBeCloseTo(1730, 1);
    expect(cal.tdee).toBeCloseTo(1730 * 1.55, 1);

    const pace = calculatePace({ mode: 'pace', distanceKm: 10, totalSeconds: 3000 });
    expect(pace.paceSecPerKm).toBeCloseTo(300, 6);
    expect(pace.speedKph).toBeCloseTo(12, 6);
  });

  it('computes percentages, percentage change, aspect ratio, ratio, and proportions', () => {
    expect(calculatePercentage('percentOf', 25, 200).primaryValue).toBe(50);
    expect(calculatePercentage('whatPercent', 50, 200).primaryValue).toBe(25);
    expect(calculatePercentage('percentBase', 50, 25).primaryValue).toBe(200);

    const chg = calculatePercentageChange(80, 100);
    expect(chg.percentChange).toBe(25);
    expect(chg.direction).toBe('increase');

    const ar = calculateAspectRatio(1920, 1080, { targetWidth: 1280 });
    expect(ar.simplified).toBe('16:9');
    expect(ar.scaledHeight).toBe(720);

    const ratio = calculateRatio(16, 8, 900);
    expect(ratio.simplifiedLabel).toBe('2 : 1');
    expect(ratio.shareA).toBe(600);
    expect(ratio.shareB).toBe(300);

    const prop = solveProportion('D', { a: 3, b: 4, c: 15, d: 0 });
    expect(prop.solvedValue).toBe(20);
  });

  it('computes fractions, GCD/LCM, exponents, logarithms, modulo, averages, and weighted averages', () => {
    const frac = calculateFractions('1 1/2', '3/4', '+');
    expect(frac.improper).toBe('9/4');
    expect(frac.mixed).toBe('2 1/4');

    const gl = calculateGcdLcm('24, 36, 60');
    expect(gl.gcd).toBe(12n);
    expect(gl.lcm).toBe(360n);

    expect(calculateExponent(2, 10).value).toBe(1024);
    expect(calculateLogarithm(1024, 2).result).toBeCloseTo(10, 10);

    const mod = calculateModulo('-5', '3');
    expect(mod.remainderTrunc).toBe('-2');
    expect(mod.euclideanMod).toBe('1');
    expect(mod.modularInverse).toBe('1');

    const avg = calculateAverageStats('10, 20, 20, 30');
    expect(avg.mean).toBe(20);
    expect(avg.median).toBe(20);
    expect(avg.modes).toEqual([20]);

    const wAvg = calculateWeightedAverage([
      { label: 'A', value: 100, weight: 3 },
      { label: 'B', value: 60, weight: 1 }
    ]);
    expect(wAvg.weightedMean).toBe(90);
  });
});

describe('M5.2 UI Components', () => {
  it('mounts Group A & Group B tools, processes initialFile, and renders primary output', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const sciTool = m52Tools.find((t) => t.slug === 'scientific-calculator-pro')!;
    const exprFile = new File(['sin(30) + 10'], 'expr.txt', { type: 'text/plain' });
    let cleared = false;

    await act(async () => {
      root.render(
        createElement(BatchM52UiA, {
          tool: sciTool,
          initialFile: exprFile,
          onClearInitialFile: () => {
            cleared = true;
          }
        })
      );
    });

    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 15));
      });
      expect(cleared).toBe(true);
    });

    expect(container.querySelector('[data-testid="m52-primary-output"]')?.textContent).toContain('10.5');

    const factTool = m52Tools.find((t) => t.slug === 'factorial-calculator')!;
    await act(async () => {
      root.render(createElement(BatchM52UiB, { tool: factTool }));
    });
    expect(container.querySelector('[data-testid="m52-primary-output"]')?.textContent).toContain('2432902008176640000');

    const quadTool = m52Tools.find((t) => t.slug === 'quadratic-solver')!;
    await act(async () => {
      root.render(createElement(BatchM52UiB, { tool: quadTool }));
    });
    expect(container.querySelector('[data-testid="m52-primary-output"]')?.textContent).toContain('3');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
