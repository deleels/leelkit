/**
 * M5.2 Math, Health & Scientific Calculators Engine
 * 100% client-side, deterministic, recursive-descent expression engine (zero dynamic code execution).
 */

export type AngleMode = 'DEG' | 'RAD';

export interface ExpressionEvalResult {
  expression: string;
  angleMode: AngleMode;
  value: number;
  formatted: string;
  scientific: string;
  tokens: string[];
}

export interface BmiResult {
  bmi: number;
  category: 'Underweight' | 'Normal weight' | 'Overweight' | 'Obesity Class I' | 'Obesity Class II' | 'Obesity Class III';
  healthyMinKg: number;
  healthyMaxKg: number;
  healthyMinLb: number;
  healthyMaxLb: number;
  bmiPrime: number;
  ponderalIndex: number;
  heightMeters: number;
  weightKg: number;
}

export type BiologicalSex = 'male' | 'female';
export type ActivityLevelId = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export const ACTIVITY_LEVELS: readonly { id: ActivityLevelId; label: string; factor: number; desc: string }[] = [
  { id: 'sedentary', label: 'Sedentary', factor: 1.2, desc: 'Desk job, little or no formal exercise' },
  { id: 'light', label: 'Lightly Active', factor: 1.375, desc: 'Light exercise 1–3 days/week' },
  { id: 'moderate', label: 'Moderately Active', factor: 1.55, desc: 'Moderate exercise 3–5 days/week' },
  { id: 'active', label: 'Very Active', factor: 1.725, desc: 'Hard exercise 6–7 days/week' },
  { id: 'very_active', label: 'Extra Active', factor: 1.9, desc: 'Physical job or twice-daily training' }
] as const;

export interface CalorieResult {
  bmr: number;
  tdee: number;
  mildLoss: number;
  standardLoss: number;
  extremeLoss: number;
  mildGain: number;
  standardGain: number;
  macrosBalanced: { proteinG: number; carbsG: number; fatG: number };
}

export interface PaceResult {
  distanceKm: number;
  distanceMiles: number;
  totalSeconds: number;
  paceSecPerKm: number;
  paceSecPerMile: number;
  speedKph: number;
  speedMph: number;
  splits: Array<{ label: string; distanceKm: number; timeFormatted: string }>;
}

export interface PercentageResult {
  mode: 'percentOf' | 'whatPercent' | 'percentBase';
  primaryValue: number;
  summary: string;
  percentOfValue: number;
  addedValue: number;
  subtractedValue: number;
}

export interface PercentageChangeResult {
  from: number;
  to: number;
  absoluteChange: number;
  percentChange: number;
  symmetricDifference: number;
  multiplier: number;
  direction: 'increase' | 'decrease' | 'no change';
}

export interface AspectRatioResult {
  width: number;
  height: number;
  ratioW: number;
  ratioH: number;
  simplified: string;
  decimalRatio: number;
  orientation: 'Landscape' | 'Portrait' | 'Square';
  commonMatch: string;
  scaledWidth: number | null;
  scaledHeight: number | null;
}

export interface RatioResult {
  a: number;
  b: number;
  simplifiedA: number;
  simplifiedB: number;
  simplifiedLabel: string;
  decimalValue: number;
  percentA: number;
  percentB: number;
  equivalents: Array<{ factor: number; a: number; b: number }>;
  shareA: number | null;
  shareB: number | null;
}

export interface ProportionResult {
  target: 'A' | 'B' | 'C' | 'D';
  a: number;
  b: number;
  c: number;
  d: number;
  solvedValue: number;
  steps: string;
}

export interface ExponentResult {
  base: number;
  exponent: number;
  value: number;
  formatted: string;
  scientific: string;
  reciprocal: number | null;
  naturalExp: string;
  table: Array<{ exp: number; value: string }>;
}

export interface FactorialResult {
  n: number;
  exact: string;
  digitCount: number;
  trailingZeros: number;
  scientific: string;
  doubleFactorial: string;
}

export interface FractionValue {
  numerator: bigint;
  denominator: bigint;
}

export interface FractionCalcResult {
  op: '+' | '-' | '*' | '/';
  left: FractionValue;
  right: FractionValue;
  result: FractionValue;
  improper: string;
  mixed: string;
  decimal: string;
  percent: string;
  steps: string;
}

export interface GcdLcmResult {
  values: bigint[];
  gcd: bigint;
  lcm: bigint;
  areCoprime: boolean;
  euclideanSteps: string[];
  factorizations: Array<{ value: string; factors: string }>;
}

export interface LogarithmResult {
  value: number;
  base: number;
  result: number;
  antilog: number;
  lnValue: number;
  log10Value: number;
  log2Value: number;
  changeOfBaseText: string;
}

export interface ModuloResult {
  dividend: string;
  divisor: string;
  isBigInt: boolean;
  quotientTrunc: string;
  remainderTrunc: string;
  quotientFloor: string;
  euclideanMod: string;
  divisible: boolean;
  modularInverse: string | null;
}

export interface PrimeFactorTerm {
  prime: bigint;
  power: number;
}

export interface PrimeCheckResult {
  value: bigint;
  isPrime: boolean;
  classification: 'Prime' | 'Composite' | 'Unit (neither prime nor composite)' | 'Zero / Negative';
  factors: PrimeFactorTerm[];
  factorizationText: string;
  previousPrime: string | null;
  nextPrime: string;
  divisorCount: number | null;
  divisorsSample: string[];
}

export interface QuadraticResult {
  a: number;
  b: number;
  c: number;
  isLinear: boolean;
  discriminant: number;
  nature: 'Two distinct real roots' | 'One repeated real root' | 'Two complex conjugate roots' | 'Linear equation (a = 0)';
  root1Text: string;
  root2Text: string;
  realRoots: number[];
  complexParts: { real: number; imag: number } | null;
  vertex: { x: number; y: number } | null;
  yIntercept: number;
}

export interface AverageStatsResult {
  count: number;
  sum: number;
  mean: number;
  median: number;
  modes: number[];
  min: number;
  max: number;
  range: number;
  geometricMean: number | null;
  harmonicMean: number | null;
  popStdDev: number;
  sampleStdDev: number;
  popVariance: number;
  sampleVariance: number;
  sorted: number[];
}

export interface WeightedAverageRow {
  label: string;
  value: number;
  weight: number;
}

export interface WeightedAverageResult {
  weightedMean: number;
  unweightedMean: number;
  totalWeight: number;
  weightedSum: number;
  rowCount: number;
  contributions: Array<{ label: string; value: number; weight: number; weightPct: number; contribution: number }>;
}

export interface NumberToWordsResult {
  input: string;
  cardinal: string;
  titleCase: string;
  ordinal: string | null;
  digitCount: number;
}

export interface RomanNumeralResult {
  direction: 'toRoman' | 'toArabic';
  arabic: number;
  roman: string;
  romanAscii: string;
  extendedUsed: boolean;
  isCanonicalInput: boolean;
  canonicalRoman: string;
  breakdown: Array<{ symbol: string; value: number }>;
}

// ============================================================================
// GENERAL FORMATTING & MATH UTILITIES
// ============================================================================

export function formatCleanNumber(value: number, maxDecimals = 10): string {
  if (!Number.isFinite(value)) {
    if (Number.isNaN(value)) return 'NaN';
    return value > 0 ? 'Infinity' : '-Infinity';
  }
  const normalized = Object.is(value, -0) || Math.abs(value) < 1e-15 ? 0 : value;
  const abs = Math.abs(normalized);
  if (abs !== 0 && (abs >= 1e12 || abs < 1e-9)) {
    return normalized.toExponential(Math.min(8, maxDecimals)).replace(/(\.\d*?[1-9])0+e/, '$1e').replace(/\.0+e/, 'e');
  }
  const fixed = Number(normalized.toPrecision(12));
  if (Number.isInteger(fixed)) return String(fixed);
  const rounded = Number(fixed.toFixed(maxDecimals));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

export function formatDurationSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '00:00';
  const rounded = Math.round(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function gcdNumber(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

export function lcmBigInt(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  const absA = a < 0n ? -a : a;
  const absB = b < 0n ? -b : b;
  return (absA / gcdBigInt(absA, absB)) * absB;
}

function intFactorialNumber(n: number): number {
  if (!Number.isInteger(n) || n < 0) {
    throw new Error('Factorial requires a non-negative integer.');
  }
  if (n > 170) return Infinity;
  let acc = 1;
  for (let i = 2; i <= n; i++) acc *= i;
  return acc;
}

function nCr(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
    throw new Error('nCr requires integers with 0 <= r <= n.');
  }
  const k = Math.min(r, n - r);
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res = (res * (n - k + i)) / i;
  }
  return Math.round(res);
}

function nPr(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
    throw new Error('nPr requires integers with 0 <= r <= n.');
  }
  let res = 1;
  for (let i = 0; i < r; i++) res *= n - i;
  return res;
}

// ============================================================================
// 1. SAFE RECURSIVE-DESCENT SCIENTIFIC EXPRESSION PARSER (NO eval / Function)
// ============================================================================

type ExprToken =
  | { type: 'num'; value: number; raw: string }
  | { type: 'ident'; name: string }
  | { type: 'op'; op: '+' | '-' | '*' | '/' | '%' | '^' | '!' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const EXPR_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2
};

export function tokenizeExpression(input: string): ExprToken[] {
  const cleaned = input
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .trim();

  if (!cleaned) throw new Error('Enter a mathematical expression.');
  if (cleaned.length > 500) throw new Error('Expression exceeds 500 character limit.');

  const tokens: ExprToken[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Numbers (including scientific notation like 1.5e-3)
    if (/\d/.test(ch) || (ch === '.' && i + 1 < cleaned.length && /\d/.test(cleaned[i + 1]))) {
      const start = i;
      let hasDot = false;
      while (i < cleaned.length) {
        const c = cleaned[i];
        if (/\d/.test(c)) {
          i++;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      if (i < cleaned.length && (cleaned[i] === 'e' || cleaned[i] === 'E')) {
        const next = cleaned[i + 1];
        const afterNext = cleaned[i + 2];
        if (
          (next && /\d/.test(next)) ||
          ((next === '+' || next === '-') && afterNext && /\d/.test(afterNext))
        ) {
          i++;
          if (cleaned[i] === '+' || cleaned[i] === '-') i++;
          while (i < cleaned.length && /\d/.test(cleaned[i])) i++;
        }
      }
      const raw = cleaned.slice(start, i);
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new Error(`Invalid number "${raw}".`);
      tokens.push({ type: 'num', value, raw });
      continue;
    }

    // Identifiers (functions or constants)
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < cleaned.length && /[a-zA-Z0-9_]/.test(cleaned[i])) i++;
      tokens.push({ type: 'ident', name: cleaned.slice(start, i).toLowerCase() });
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^' || ch === '!') {
      tokens.push({ type: 'op', op: ch });
      i++;
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i + 1}.`);
  }

  // Insert implicit multiplication tokens where mathematically standard:
  // e.g. 2pi, 2(3+4), (2)(3), pi(2), 5!2, 5!(2)
  const expanded: ExprToken[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const curr = tokens[idx];
    const prev = expanded[expanded.length - 1];
    if (prev) {
      const prevEndsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'op' && prev.op === '!') ||
        (prev.type === 'ident' && prev.name in EXPR_CONSTANTS) ||
        (prev.type === 'ident' && prev.name === 'ans');
      const currStartsValue =
        curr.type === 'num' || curr.type === 'lparen' || curr.type === 'ident';
      if (prevEndsValue && currStartsValue) {
        expanded.push({ type: 'op', op: '*' });
      }
    }
    expanded.push(curr);
  }

  return expanded;
}

export function evaluateExpression(
  expression: string,
  options: { angleMode?: AngleMode; ans?: number } = {}
): ExpressionEvalResult {
  const angleMode: AngleMode = options.angleMode ?? 'DEG';
  const ansValue = options.ans ?? 0;
  const tokens = tokenizeExpression(expression);

  let pos = 0;
  let depth = 0;
  const MAX_DEPTH = 64;

  const toRad = (x: number) => (angleMode === 'DEG' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angleMode === 'DEG' ? (x * 180) / Math.PI : x);

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function callFunction(name: string, args: number[]): number {
    const requireArgs = (count: number) => {
      if (args.length !== count) {
        throw new Error(`${name}() expects ${count} argument${count === 1 ? '' : 's'}, got ${args.length}.`);
      }
    };
    switch (name) {
      case 'sin':
        requireArgs(1);
        return Math.sin(toRad(args[0]));
      case 'cos':
        requireArgs(1);
        return Math.cos(toRad(args[0]));
      case 'tan': {
        requireArgs(1);
        const rad = toRad(args[0]);
        const c = Math.cos(rad);
        if (Math.abs(c) < 1e-15) throw new Error('tan() is undefined at odd multiples of 90°.');
        return Math.tan(rad);
      }
      case 'asin':
        requireArgs(1);
        if (args[0] < -1 || args[0] > 1) throw new Error('asin() domain is [-1, 1].');
        return fromRad(Math.asin(args[0]));
      case 'acos':
        requireArgs(1);
        if (args[0] < -1 || args[0] > 1) throw new Error('acos() domain is [-1, 1].');
        return fromRad(Math.acos(args[0]));
      case 'atan':
        requireArgs(1);
        return fromRad(Math.atan(args[0]));
      case 'sinh':
        requireArgs(1);
        return Math.sinh(args[0]);
      case 'cosh':
        requireArgs(1);
        return Math.cosh(args[0]);
      case 'tanh':
        requireArgs(1);
        return Math.tanh(args[0]);
      case 'asinh':
        requireArgs(1);
        return Math.asinh(args[0]);
      case 'acosh':
        requireArgs(1);
        if (args[0] < 1) throw new Error('acosh() requires x >= 1.');
        return Math.acosh(args[0]);
      case 'atanh':
        requireArgs(1);
        if (args[0] <= -1 || args[0] >= 1) throw new Error('atanh() requires -1 < x < 1.');
        return Math.atanh(args[0]);
      case 'sqrt':
        requireArgs(1);
        if (args[0] < 0) throw new Error('sqrt() requires a non-negative input.');
        return Math.sqrt(args[0]);
      case 'cbrt':
        requireArgs(1);
        return Math.cbrt(args[0]);
      case 'abs':
        requireArgs(1);
        return Math.abs(args[0]);
      case 'ln':
        requireArgs(1);
        if (args[0] <= 0) throw new Error('ln() requires x > 0.');
        return Math.log(args[0]);
      case 'log':
      case 'log10':
        requireArgs(1);
        if (args[0] <= 0) throw new Error(`${name}() requires x > 0.`);
        return Math.log10(args[0]);
      case 'log2':
        requireArgs(1);
        if (args[0] <= 0) throw new Error('log2() requires x > 0.');
        return Math.log2(args[0]);
      case 'exp':
        requireArgs(1);
        return Math.exp(args[0]);
      case 'floor':
        requireArgs(1);
        return Math.floor(args[0]);
      case 'ceil':
        requireArgs(1);
        return Math.ceil(args[0]);
      case 'round':
        requireArgs(1);
        return Math.round(args[0]);
      case 'sign':
        requireArgs(1);
        return Math.sign(args[0]);
      case 'fact':
        requireArgs(1);
        return intFactorialNumber(args[0]);
      case 'pow':
        requireArgs(2);
        return Math.pow(args[0], args[1]);
      case 'root':
        requireArgs(2);
        if (args[1] === 0) throw new Error('root() degree cannot be 0.');
        if (args[0] < 0 && Math.abs(args[1] % 2) === 1) {
          return -Math.pow(-args[0], 1 / args[1]);
        }
        if (args[0] < 0) throw new Error('Even root of a negative number is not real.');
        return Math.pow(args[0], 1 / args[1]);
      case 'ncr':
        requireArgs(2);
        return nCr(args[0], args[1]);
      case 'npr':
        requireArgs(2);
        return nPr(args[0], args[1]);
      case 'min':
        if (args.length === 0) throw new Error('min() requires at least 1 argument.');
        return Math.min(...args);
      case 'max':
        if (args.length === 0) throw new Error('max() requires at least 1 argument.');
        return Math.max(...args);
      default:
        throw new Error(`Unknown function "${name}".`);
    }
  }

  function parseExpression(): number {
    depth++;
    if (depth > MAX_DEPTH) throw new Error('Expression nesting is too deep.');
    try {
      let left = parseTerm();
      while (true) {
        const t = peek();
        if (t?.type === 'op' && (t.op === '+' || t.op === '-')) {
          consume();
          const right = parseTerm();
          left = t.op === '+' ? left + right : left - right;
        } else {
          break;
        }
      }
      return left;
    } finally {
      depth--;
    }
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (true) {
      const t = peek();
      if (t?.type === 'op' && (t.op === '*' || t.op === '/' || t.op === '%')) {
        consume();
        const right = parseUnary();
        if (t.op === '*') left *= right;
        else if (t.op === '/') {
          if (right === 0) throw new Error('Division by zero.');
          left /= right;
        } else {
          if (right === 0) throw new Error('Modulo by zero.');
          left %= right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const t = peek();
    if (t?.type === 'op' && (t.op === '+' || t.op === '-')) {
      consume();
      const val = parseUnary();
      return t.op === '-' ? -val : val;
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    const t = peek();
    if (t?.type === 'op' && t.op === '^') {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (true) {
      const t = peek();
      if (t?.type === 'op' && t.op === '!') {
        consume();
        val = intFactorialNumber(val);
      } else {
        break;
      }
    }
    return val;
  }

  function parsePrimary(): number {
    const t = peek();
    if (!t) throw new Error('Unexpected end of expression.');

    if (t.type === 'num') {
      consume();
      return t.value;
    }

    if (t.type === 'ident') {
      consume();
      const next = peek();
      if (next?.type === 'lparen') {
        consume();
        const args: number[] = [];
        if (peek()?.type !== 'rparen') {
          args.push(parseExpression());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpression());
          }
        }
        if (peek()?.type !== 'rparen') {
          throw new Error(`Missing closing ")" after ${t.name}(...).`);
        }
        consume();
        return callFunction(t.name, args);
      }
      if (t.name === 'ans') return ansValue;
      if (t.name in EXPR_CONSTANTS) return EXPR_CONSTANTS[t.name];
      throw new Error(`Unknown identifier "${t.name}".`);
    }

    if (t.type === 'lparen') {
      consume();
      const val = parseExpression();
      if (peek()?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis ")".');
      }
      consume();
      return val;
    }

    throw new Error('Unexpected token in expression.');
  }

  const rawValue = parseExpression();
  if (pos < tokens.length) {
    throw new Error('Unexpected trailing expression tokens.');
  }
  if (!Number.isFinite(rawValue)) {
    throw new Error('Expression evaluated to a non-finite number.');
  }

  const normalized = Math.abs(rawValue) < 1e-14 ? 0 : rawValue;
  return {
    expression,
    angleMode,
    value: normalized,
    formatted: formatCleanNumber(normalized, 10),
    scientific: normalized === 0 ? '0' : normalized.toExponential(6),
    tokens: tokens.map((tok) =>
      tok.type === 'num'
        ? tok.raw
        : tok.type === 'ident'
          ? tok.name
          : tok.type === 'op'
            ? tok.op
            : tok.type === 'lparen'
              ? '('
              : tok.type === 'rparen'
                ? ')'
                : ','
    )
  };
}

// ============================================================================
// 2. HEALTH & FITNESS CALCULATORS (BMI, CALORIE, PACE)
// ============================================================================

export function calculateBmi(weightKg: number, heightCm: number): BmiResult {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 700) {
    throw new Error('Weight must be between 0.1 and 700 kg.');
  }
  if (!Number.isFinite(heightCm) || heightCm <= 30 || heightCm > 300) {
    throw new Error('Height must be between 30 and 300 cm.');
  }
  const heightMeters = heightCm / 100;
  const bmi = weightKg / (heightMeters * heightMeters);
  let category: BmiResult['category'] = 'Normal weight';
  if (bmi < 18.5) category = 'Underweight';
  else if (bmi < 25) category = 'Normal weight';
  else if (bmi < 30) category = 'Overweight';
  else if (bmi < 35) category = 'Obesity Class I';
  else if (bmi < 40) category = 'Obesity Class II';
  else category = 'Obesity Class III';

  const healthyMinKg = 18.5 * heightMeters * heightMeters;
  const healthyMaxKg = 24.9 * heightMeters * heightMeters;
  return {
    bmi,
    category,
    healthyMinKg,
    healthyMaxKg,
    healthyMinLb: healthyMinKg * 2.20462262185,
    healthyMaxLb: healthyMaxKg * 2.20462262185,
    bmiPrime: bmi / 25,
    ponderalIndex: weightKg / Math.pow(heightMeters, 3),
    heightMeters,
    weightKg
  };
}

export function calculateCalories(params: {
  sex: BiologicalSex;
  age: number;
  weightKg: number;
  heightCm: number;
  activity: ActivityLevelId;
}): CalorieResult {
  const { sex, age, weightKg, heightCm, activity } = params;
  if (!Number.isFinite(age) || age < 10 || age > 120) {
    throw new Error('Age must be between 10 and 120 years.');
  }
  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 700) {
    throw new Error('Weight must be greater than 0.');
  }
  if (!Number.isFinite(heightCm) || heightCm <= 30 || heightCm > 300) {
    throw new Error('Height must be between 30 and 300 cm.');
  }
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  const bmr = sex === 'male' ? base + 5 : base - 161;
  const factor = ACTIVITY_LEVELS.find((a) => a.id === activity)?.factor ?? 1.55;
  const tdee = bmr * factor;

  const proteinCalories = tdee * 0.3;
  const carbsCalories = tdee * 0.4;
  const fatCalories = tdee * 0.3;

  return {
    bmr,
    tdee,
    mildLoss: Math.max(1200, tdee - 250),
    standardLoss: Math.max(1200, tdee - 500),
    extremeLoss: Math.max(1200, tdee - 1000),
    mildGain: tdee + 250,
    standardGain: tdee + 500,
    macrosBalanced: {
      proteinG: Math.round(proteinCalories / 4),
      carbsG: Math.round(carbsCalories / 4),
      fatG: Math.round(fatCalories / 9)
    }
  };
}

export function calculatePace(params: {
  mode: 'pace' | 'time' | 'distance';
  distanceKm?: number;
  totalSeconds?: number;
  paceSecPerKm?: number;
}): PaceResult {
  let distanceKm = params.distanceKm ?? 0;
  let totalSeconds = params.totalSeconds ?? 0;
  let paceSecPerKm = params.paceSecPerKm ?? 0;

  if (params.mode === 'pace') {
    if (!Number.isFinite(distanceKm) || distanceKm <= 0) throw new Error('Distance must be greater than 0.');
    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) throw new Error('Duration must be greater than 0.');
    paceSecPerKm = totalSeconds / distanceKm;
  } else if (params.mode === 'time') {
    if (!Number.isFinite(distanceKm) || distanceKm <= 0) throw new Error('Distance must be greater than 0.');
    if (!Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0) throw new Error('Pace must be greater than 0.');
    totalSeconds = distanceKm * paceSecPerKm;
  } else {
    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) throw new Error('Duration must be greater than 0.');
    if (!Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0) throw new Error('Pace must be greater than 0.');
    distanceKm = totalSeconds / paceSecPerKm;
  }

  const distanceMiles = distanceKm * 0.621371192237;
  const paceSecPerMile = paceSecPerKm * 1.609344;
  const speedKph = 3600 / paceSecPerKm;
  const speedMph = speedKph * 0.621371192237;

  const raceTargets = [
    { label: '1 km', distanceKm: 1 },
    { label: '1 mile', distanceKm: 1.609344 },
    { label: '5K', distanceKm: 5 },
    { label: '10K', distanceKm: 10 },
    { label: 'Half Marathon (21.1 km)', distanceKm: 21.0975 },
    { label: 'Marathon (42.2 km)', distanceKm: 42.195 }
  ];

  return {
    distanceKm,
    distanceMiles,
    totalSeconds,
    paceSecPerKm,
    paceSecPerMile,
    speedKph,
    speedMph,
    splits: raceTargets.map((r) => ({
      label: r.label,
      distanceKm: r.distanceKm,
      timeFormatted: formatDurationSeconds(r.distanceKm * paceSecPerKm)
    }))
  };
}

// ============================================================================
// 3. PERCENTAGE, RATIO, ASPECT RATIO & PROPORTION
// ============================================================================

export function calculatePercentage(
  mode: 'percentOf' | 'whatPercent' | 'percentBase',
  a: number,
  b: number
): PercentageResult {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    throw new Error('Both inputs must be valid numbers.');
  }
  if (mode === 'percentOf') {
    const val = (a / 100) * b;
    return {
      mode,
      primaryValue: val,
      summary: `${formatCleanNumber(a)}% of ${formatCleanNumber(b)} = ${formatCleanNumber(val)}`,
      percentOfValue: val,
      addedValue: b + val,
      subtractedValue: b - val
    };
  }
  if (mode === 'whatPercent') {
    if (b === 0) throw new Error('Total value cannot be 0.');
    const pct = (a / b) * 100;
    return {
      mode,
      primaryValue: pct,
      summary: `${formatCleanNumber(a)} is ${formatCleanNumber(pct)}% of ${formatCleanNumber(b)}`,
      percentOfValue: pct,
      addedValue: b + a,
      subtractedValue: b - a
    };
  }
  if (b === 0) throw new Error('Percentage cannot be 0.');
  const whole = (a * 100) / b;
  return {
    mode,
    primaryValue: whole,
    summary: `${formatCleanNumber(a)} is ${formatCleanNumber(b)}% of ${formatCleanNumber(whole)}`,
    percentOfValue: a,
    addedValue: whole + a,
    subtractedValue: whole - a
  };
}

export function calculatePercentageChange(from: number, to: number): PercentageChangeResult {
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    throw new Error('Both values must be finite numbers.');
  }
  if (from === 0) {
    throw new Error('Initial value cannot be 0 when computing percentage change.');
  }
  const absoluteChange = to - from;
  const percentChange = (absoluteChange / Math.abs(from)) * 100;
  const denom = (Math.abs(from) + Math.abs(to)) / 2;
  const symmetricDifference = denom === 0 ? 0 : (Math.abs(to - from) / denom) * 100;
  const direction = absoluteChange > 0 ? 'increase' : absoluteChange < 0 ? 'decrease' : 'no change';
  return {
    from,
    to,
    absoluteChange,
    percentChange,
    symmetricDifference,
    multiplier: to / from,
    direction
  };
}

export function calculateAspectRatio(
  width: number,
  height: number,
  scaleTarget?: { targetWidth?: number | null; targetHeight?: number | null }
): AspectRatioResult {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Width and height must be positive numbers.');
  }
  // Scale decimals safely so 1.5 x 1 works cleanly
  const scale = 1000;
  const wInt = Math.round(width * scale);
  const hInt = Math.round(height * scale);
  const d = gcdNumber(wInt, hInt);
  const ratioW = wInt / d;
  const ratioH = hInt / d;
  const simplified = `${ratioW}:${ratioH}`;
  const decimalRatio = width / height;

  const orientation: AspectRatioResult['orientation'] =
    Math.abs(width - height) < 1e-9 ? 'Square' : width > height ? 'Landscape' : 'Portrait';

  const known: Array<[number, string]> = [
    [16 / 9, '16:9 Widescreen'],
    [16 / 10, '16:10 Display'],
    [4 / 3, '4:3 Classic'],
    [3 / 2, '3:2 DSLR Photo'],
    [21 / 9, '21:9 Ultrawide'],
    [1, '1:1 Square'],
    [9 / 16, '9:16 Vertical Video'],
    [4 / 5, '4:5 Portrait Post']
  ];
  let commonMatch = 'Custom ratio';
  for (const [target, label] of known) {
    if (Math.abs(decimalRatio - target) < 0.015) {
      commonMatch = label;
      break;
    }
  }

  let scaledWidth: number | null = null;
  let scaledHeight: number | null = null;
  if (scaleTarget?.targetWidth && scaleTarget.targetWidth > 0) {
    scaledWidth = scaleTarget.targetWidth;
    scaledHeight = (scaleTarget.targetWidth * height) / width;
  } else if (scaleTarget?.targetHeight && scaleTarget.targetHeight > 0) {
    scaledHeight = scaleTarget.targetHeight;
    scaledWidth = (scaleTarget.targetHeight * width) / height;
  }

  return {
    width,
    height,
    ratioW,
    ratioH,
    simplified,
    decimalRatio,
    orientation,
    commonMatch,
    scaledWidth,
    scaledHeight
  };
}

export function calculateRatio(a: number, b: number, totalToSplit?: number | null): RatioResult {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) {
    throw new Error('Both ratio parts must be positive numbers.');
  }
  const scale = 10000;
  const aInt = Math.round(a * scale);
  const bInt = Math.round(b * scale);
  const g = gcdNumber(aInt, bInt);
  const simplifiedA = aInt / g;
  const simplifiedB = bInt / g;
  const sum = a + b;
  const hasSplit = totalToSplit !== undefined && totalToSplit !== null && Number.isFinite(totalToSplit);

  return {
    a,
    b,
    simplifiedA,
    simplifiedB,
    simplifiedLabel: `${simplifiedA} : ${simplifiedB}`,
    decimalValue: a / b,
    percentA: (a / sum) * 100,
    percentB: (b / sum) * 100,
    equivalents: [2, 3, 4, 5, 10].map((factor) => ({
      factor,
      a: simplifiedA * factor,
      b: simplifiedB * factor
    })),
    shareA: hasSplit ? (totalToSplit! * a) / sum : null,
    shareB: hasSplit ? (totalToSplit! * b) / sum : null
  };
}

export function solveProportion(
  target: 'A' | 'B' | 'C' | 'D',
  values: { a: number; b: number; c: number; d: number }
): ProportionResult {
  let { a, b, c, d } = values;
  let solvedValue = 0;
  let steps = '';

  if (target === 'A') {
    if (!Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d) || d === 0) {
      throw new Error('B, C, and non-zero D are required to solve for A.');
    }
    solvedValue = (b * c) / d;
    a = solvedValue;
    steps = `A = (B × C) / D = (${formatCleanNumber(b)} × ${formatCleanNumber(c)}) / ${formatCleanNumber(d)} = ${formatCleanNumber(a)}`;
  } else if (target === 'B') {
    if (!Number.isFinite(a) || !Number.isFinite(c) || !Number.isFinite(d) || c === 0) {
      throw new Error('A, D, and non-zero C are required to solve for B.');
    }
    solvedValue = (a * d) / c;
    b = solvedValue;
    steps = `B = (A × D) / C = (${formatCleanNumber(a)} × ${formatCleanNumber(d)}) / ${formatCleanNumber(c)} = ${formatCleanNumber(b)}`;
  } else if (target === 'C') {
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(d) || b === 0) {
      throw new Error('A, D, and non-zero B are required to solve for C.');
    }
    solvedValue = (a * d) / b;
    c = solvedValue;
    steps = `C = (A × D) / B = (${formatCleanNumber(a)} × ${formatCleanNumber(d)}) / ${formatCleanNumber(b)} = ${formatCleanNumber(c)}`;
  } else {
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || a === 0) {
      throw new Error('B, C, and non-zero A are required to solve for D.');
    }
    solvedValue = (b * c) / a;
    d = solvedValue;
    steps = `D = (B × C) / A = (${formatCleanNumber(b)} × ${formatCleanNumber(c)}) / ${formatCleanNumber(a)} = ${formatCleanNumber(d)}`;
  }

  return { target, a, b, c, d, solvedValue, steps };
}

// ============================================================================
// 4. NUMBER THEORY & ALGEBRA
// ============================================================================

export function calculateExponent(base: number, exponent: number): ExponentResult {
  if (!Number.isFinite(base) || !Number.isFinite(exponent)) {
    throw new Error('Base and exponent must be finite numbers.');
  }
  if (base === 0 && exponent < 0) {
    throw new Error('0 raised to a negative power is undefined.');
  }
  const value = Math.pow(base, exponent);
  if (!Number.isFinite(value)) {
    throw new Error('Result overflows IEEE-754 floating-point range.');
  }
  if (Number.isNaN(value)) {
    throw new Error('Fractional exponent of a negative base is complex.');
  }

  const table: Array<{ exp: number; value: string }> = [];
  for (let p = 0; p <= 8; p++) {
    const pv = Math.pow(base, p);
    table.push({ exp: p, value: Number.isFinite(pv) ? formatCleanNumber(pv, 8) : 'Overflow' });
  }

  return {
    base,
    exponent,
    value,
    formatted: formatCleanNumber(value, 10),
    scientific: value === 0 ? '0' : value.toExponential(6),
    reciprocal: value !== 0 ? 1 / value : null,
    naturalExp: base > 0 ? formatCleanNumber(exponent * Math.log(base), 6) : 'N/A',
    table
  };
}

export function calculateFactorial(n: number): FactorialResult {
  if (!Number.isInteger(n) || n < 0 || n > 1000) {
    throw new Error('Enter an integer from 0 to 1000.');
  }
  let exactVal = 1n;
  for (let i = 2n; i <= BigInt(n); i++) {
    exactVal *= i;
  }
  const exact = exactVal.toString();

  let trailingZeros = 0;
  for (let div = 5; div <= n; div *= 5) {
    trailingZeros += Math.floor(n / div);
  }

  // Scientific notation from string digits
  let scientific = exact;
  if (exact.length > 1) {
    const lead = exact[0];
    const frac = exact.slice(1, 7).replace(/0+$/, '');
    const exp = exact.length - 1;
    scientific = `${lead}${frac ? `.${frac}` : ''} × 10^${exp}`;
  }

  let doubleFact = 1n;
  for (let i = n; i > 0; i -= 2) {
    doubleFact *= BigInt(i);
  }

  return {
    n,
    exact,
    digitCount: exact.length,
    trailingZeros,
    scientific,
    doubleFactorial: doubleFact.toString()
  };
}

export function parseFractionString(raw: string): FractionValue {
  const s = raw.trim();
  if (!s) throw new Error('Enter a fraction (e.g. 3/4, 1 1/2, or 0.75).');

  // Mixed number: "-1 2/3"
  const mixedMatch = s.match(/^([+-]?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixedMatch) {
    const whole = BigInt(mixedMatch[1]);
    const num = BigInt(mixedMatch[2]);
    const den = BigInt(mixedMatch[3]);
    if (den === 0n) throw new Error('Denominator cannot be 0.');
    const sign = whole < 0n || mixedMatch[1].startsWith('-') ? -1n : 1n;
    const absWhole = whole < 0n ? -whole : whole;
    return simplifyFraction({ numerator: sign * (absWhole * den + num), denominator: den });
  }

  // Simple fraction: "a/b"
  const fracMatch = s.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);
  if (fracMatch) {
    const num = BigInt(fracMatch[1]);
    const den = BigInt(fracMatch[2]);
    if (den === 0n) throw new Error('Denominator cannot be 0.');
    return simplifyFraction({ numerator: num, denominator: den });
  }

  // Integer or decimal string
  const decMatch = s.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (decMatch) {
    const sign = decMatch[1] === '-' ? -1n : 1n;
    const intPart = decMatch[2];
    const fracPart = decMatch[3] ?? '';
    const den = 10n ** BigInt(fracPart.length);
    const num = BigInt(intPart + fracPart) * sign;
    return simplifyFraction({ numerator: num, denominator: den });
  }

  throw new Error(`Invalid fraction format "${s}". Use a/b, w a/b, or decimal.`);
}

export function simplifyFraction(frac: FractionValue): FractionValue {
  if (frac.denominator === 0n) throw new Error('Denominator cannot be 0.');
  let num = frac.numerator;
  let den = frac.denominator;
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  const g = gcdBigInt(num, den);
  return { numerator: num / g, denominator: den / g };
}

export function formatMixedFraction(frac: FractionValue): string {
  const s = simplifyFraction(frac);
  if (s.denominator === 1n) return s.numerator.toString();
  const absNum = s.numerator < 0n ? -s.numerator : s.numerator;
  if (absNum < s.denominator) return `${s.numerator}/${s.denominator}`;
  const whole = s.numerator / s.denominator;
  const rem = absNum % s.denominator;
  return rem === 0n ? whole.toString() : `${whole} ${rem}/${s.denominator}`;
}

export function calculateFractions(
  leftInput: string,
  rightInput: string,
  op: '+' | '-' | '*' | '/'
): FractionCalcResult {
  const left = parseFractionString(leftInput);
  const right = parseFractionString(rightInput);
  let raw: FractionValue;
  let steps = '';

  if (op === '+' || op === '-') {
    const commonDen = lcmBigInt(left.denominator, right.denominator);
    const leftScaled = left.numerator * (commonDen / left.denominator);
    const rightScaled = right.numerator * (commonDen / right.denominator);
    const num = op === '+' ? leftScaled + rightScaled : leftScaled - rightScaled;
    raw = { numerator: num, denominator: commonDen };
    steps = `Common denominator ${commonDen}: (${leftScaled} ${op} ${rightScaled}) / ${commonDen} = ${num}/${commonDen}`;
  } else if (op === '*') {
    raw = {
      numerator: left.numerator * right.numerator,
      denominator: left.denominator * right.denominator
    };
    steps = `Multiply numerators & denominators: (${left.numerator} × ${right.numerator}) / (${left.denominator} × ${right.denominator}) = ${raw.numerator}/${raw.denominator}`;
  } else {
    if (right.numerator === 0n) throw new Error('Cannot divide by a zero fraction.');
    raw = {
      numerator: left.numerator * right.denominator,
      denominator: left.denominator * right.numerator
    };
    steps = `Multiply by reciprocal: (${left.numerator}/${left.denominator}) × (${right.denominator}/${right.numerator}) = ${raw.numerator}/${raw.denominator}`;
  }

  const result = simplifyFraction(raw);
  const improper = result.denominator === 1n ? result.numerator.toString() : `${result.numerator}/${result.denominator}`;
  const mixed = formatMixedFraction(result);
  const decNum = Number(result.numerator) / Number(result.denominator);
  const decimal = Number.isFinite(decNum) ? formatCleanNumber(decNum, 10) : 'Precision overflow';
  const percent = Number.isFinite(decNum) ? `${formatCleanNumber(decNum * 100, 6)}%` : 'N/A';

  return { op, left, right, result, improper, mixed, decimal, percent, steps };
}

export function parseBigIntList(raw: string): bigint[] {
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) throw new Error('Enter at least two integers.');
  const values: bigint[] = [];
  for (const t of tokens) {
    if (!/^[+-]?\d+$/.test(t)) {
      throw new Error(`"${t}" is not a valid integer.`);
    }
    values.push(BigInt(t));
  }
  return values;
}

export function calculateGcdLcm(rawInput: string): GcdLcmResult {
  const values = parseBigIntList(rawInput);
  if (values.length < 2) throw new Error('Enter at least two integers separated by spaces or commas.');
  if (values.some((v) => v === 0n)) {
    // GCD is well-defined, LCM with 0 is 0
  }

  let g = values[0] < 0n ? -values[0] : values[0];
  let l = values[0] < 0n ? -values[0] : values[0];
  for (let i = 1; i < values.length; i++) {
    g = gcdBigInt(g, values[i]);
    l = lcmBigInt(l, values[i]);
  }

  // Euclidean steps for first pair
  const euclideanSteps: string[] = [];
  let x = values[0] < 0n ? -values[0] : values[0];
  let y = values[1] < 0n ? -values[1] : values[1];
  if (x < y) [x, y] = [y, x];
  while (y !== 0n && euclideanSteps.length < 25) {
    const q = x / y;
    const r = x % y;
    euclideanSteps.push(`${x} = ${q} × ${y} + ${r}`);
    x = y;
    y = r;
  }

  const factorizations = values.slice(0, 12).map((val) => {
    const abs = val < 0n ? -val : val;
    if (abs < 2n) return { value: val.toString(), factors: abs.toString() };
    if (abs > 10n ** 15n) return { value: val.toString(), factors: 'Large integer (>10^15)' };
    const terms = factorizeBigInt(abs);
    return {
      value: val.toString(),
      factors: terms.map((t) => (t.power > 1 ? `${t.prime}^${t.power}` : `${t.prime}`)).join(' × ')
    };
  });

  return {
    values,
    gcd: g,
    lcm: l,
    areCoprime: g === 1n,
    euclideanSteps,
    factorizations
  };
}

export function calculateLogarithm(value: number, base: number): LogarithmResult {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Argument x must be greater than 0.');
  }
  if (!Number.isFinite(base) || base <= 0 || base === 1) {
    throw new Error('Base b must be greater than 0 and not equal to 1.');
  }
  const lnValue = Math.log(value);
  const log10Value = Math.log10(value);
  const log2Value = Math.log2(value);
  const result = lnValue / Math.log(base);
  const antilog = Math.pow(base, result);

  return {
    value,
    base,
    result,
    antilog,
    lnValue,
    log10Value,
    log2Value,
    changeOfBaseText: `log_${formatCleanNumber(base)}(${formatCleanNumber(value)}) = ln(${formatCleanNumber(value)}) / ln(${formatCleanNumber(base)}) = ${formatCleanNumber(result, 8)}`
  };
}

function extendedGcdBigInt(a: bigint, b: bigint): { g: bigint; x: bigint; y: bigint } {
  let oldR = a;
  let r = b;
  let oldS = 1n;
  let s = 0n;
  let oldT = 0n;
  let t = 1n;
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
    [oldT, t] = [t, oldT - q * t];
  }
  return { g: oldR, x: oldS, y: oldT };
}

export function calculateModulo(dividendRaw: string, divisorRaw: string): ModuloResult {
  const aStr = dividendRaw.trim();
  const bStr = divisorRaw.trim();
  if (!aStr || !bStr) throw new Error('Enter both dividend and divisor.');

  if (/^[+-]?\d+$/.test(aStr) && /^[+-]?\d+$/.test(bStr)) {
    const a = BigInt(aStr);
    const b = BigInt(bStr);
    if (b === 0n) throw new Error('Divisor cannot be 0.');

    const qTrunc = a / b;
    const rTrunc = a % b;
    const absB = b < 0n ? -b : b;
    const eucMod = ((a % absB) + absB) % absB;
    const qFloor = (a - eucMod) / b;

    let modularInverse: string | null = null;
    if (absB > 1n) {
      const { g, x } = extendedGcdBigInt(((a % absB) + absB) % absB, absB);
      if (g === 1n) {
        modularInverse = (((x % absB) + absB) % absB).toString();
      }
    }

    return {
      dividend: a.toString(),
      divisor: b.toString(),
      isBigInt: true,
      quotientTrunc: qTrunc.toString(),
      remainderTrunc: rTrunc.toString(),
      quotientFloor: qFloor.toString(),
      euclideanMod: eucMod.toString(),
      divisible: rTrunc === 0n,
      modularInverse
    };
  }

  const a = Number(aStr);
  const b = Number(bStr);
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    throw new Error('Dividend and divisor must be valid numbers.');
  }
  if (b === 0) throw new Error('Divisor cannot be 0.');

  const qTrunc = Math.trunc(a / b);
  const rTrunc = a % b;
  const absB = Math.abs(b);
  const eucMod = ((a % absB) + absB) % absB;
  const qFloor = Math.floor(a / b);

  return {
    dividend: formatCleanNumber(a),
    divisor: formatCleanNumber(b),
    isBigInt: false,
    quotientTrunc: String(qTrunc),
    remainderTrunc: formatCleanNumber(rTrunc),
    quotientFloor: String(qFloor),
    euclideanMod: formatCleanNumber(eucMod),
    divisible: Math.abs(rTrunc) < 1e-12,
    modularInverse: null
  };
}

function modPowBigInt(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
}

export function isPrimeBigInt(n: bigint): boolean {
  if (n < 2n) return false;
  const smallPrimes = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];
  for (const p of smallPrimes) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }
  if (n < 1681n) return true; // 41^2 = 1681

  // Deterministic Miller-Rabin bases for 64-bit integers and strong probable test beyond
  let d = n - 1n;
  let s = 0n;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s++;
  }
  const bases = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];
  for (const a of bases) {
    if (a >= n) break;
    let x = modPowBigInt(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    let composite = true;
    for (let r = 1n; r < s; r++) {
      x = (x * x) % n;
      if (x === n - 1n) {
        composite = false;
        break;
      }
    }
    if (composite) return false;
  }
  return true;
}

export function factorizeBigInt(n: bigint): PrimeFactorTerm[] {
  if (n < 2n) return [];
  const terms: PrimeFactorTerm[] = [];
  let rem = n;

  const pushFactor = (p: bigint) => {
    let power = 0;
    while (rem % p === 0n) {
      rem /= p;
      power++;
    }
    if (power > 0) terms.push({ prime: p, power });
  };

  pushFactor(2n);
  pushFactor(3n);

  let i = 5n;
  // Guard loop for large inputs so UI never freezes
  let steps = 0;
  const MAX_TRIAL_STEPS = 250_000;
  while (i * i <= rem && steps < MAX_TRIAL_STEPS) {
    pushFactor(i);
    pushFactor(i + 2n);
    i += 6n;
    steps++;
    if (rem > 1n && isPrimeBigInt(rem)) {
      terms.push({ prime: rem, power: 1 });
      rem = 1n;
      break;
    }
  }

  if (rem > 1n) {
    terms.push({ prime: rem, power: 1 });
  }
  return terms;
}

export function checkPrimeNumber(raw: string): PrimeCheckResult {
  const s = raw.trim();
  if (!/^[+-]?\d+$/.test(s)) {
    throw new Error('Enter a valid integer.');
  }
  if (s.replace(/^[+-]/, '').length > 24) {
    throw new Error('Enter an integer up to 24 digits long.');
  }
  const value = BigInt(s);

  if (value <= 0n) {
    return {
      value,
      isPrime: false,
      classification: 'Zero / Negative',
      factors: [],
      factorizationText: 'Prime factorization applies to integers >= 2.',
      previousPrime: null,
      nextPrime: '2',
      divisorCount: null,
      divisorsSample: []
    };
  }
  if (value === 1n) {
    return {
      value,
      isPrime: false,
      classification: 'Unit (neither prime nor composite)',
      factors: [],
      factorizationText: '1 has no prime factors.',
      previousPrime: null,
      nextPrime: '2',
      divisorCount: 1,
      divisorsSample: ['1']
    };
  }

  const prime = isPrimeBigInt(value);
  const factors = prime ? [{ prime: value, power: 1 }] : factorizeBigInt(value);
  const factorizationText = factors
    .map((f) => (f.power > 1 ? `${f.prime}^${f.power}` : `${f.prime}`))
    .join(' × ');

  let prev: string | null = null;
  if (value > 2n) {
    let candidate = value - 1n;
    while (candidate >= 2n && !isPrimeBigInt(candidate)) candidate--;
    if (candidate >= 2n) prev = candidate.toString();
  }

  let nextCand = value + 1n;
  while (!isPrimeBigInt(nextCand)) nextCand++;

  // Compute divisor count and sample divisors when small enough
  let divisorCount: number | null = 1;
  for (const f of factors) {
    divisorCount *= f.power + 1;
  }

  let divisorsSample: string[] = [];
  if (divisorCount <= 128 && value <= 10_000_000n) {
    let divs: bigint[] = [1n];
    for (const f of factors) {
      const nextDivs: bigint[] = [];
      let pPow = 1n;
      for (let e = 0; e <= f.power; e++) {
        for (const d of divs) nextDivs.push(d * pPow);
        pPow *= f.prime;
      }
      divs = nextDivs;
    }
    divs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    divisorsSample = divs.map((d) => d.toString());
  }

  return {
    value,
    isPrime: prime,
    classification: prime ? 'Prime' : 'Composite',
    factors,
    factorizationText,
    previousPrime: prev,
    nextPrime: nextCand.toString(),
    divisorCount,
    divisorsSample
  };
}

export function solveQuadratic(a: number, b: number, c: number): QuadraticResult {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) {
    throw new Error('Coefficients a, b, and c must be finite numbers.');
  }

  if (a === 0) {
    if (b === 0) {
      throw new Error(c === 0 ? 'Infinite solutions (0 = 0).' : 'No solution (contradiction).');
    }
    const root = -c / b;
    const fmt = formatCleanNumber(root, 8);
    return {
      a,
      b,
      c,
      isLinear: true,
      discriminant: 0,
      nature: 'Linear equation (a = 0)',
      root1Text: `x = ${fmt}`,
      root2Text: 'N/A (linear)',
      realRoots: [root],
      complexParts: null,
      vertex: null,
      yIntercept: c
    };
  }

  const discriminant = b * b - 4 * a * c;
  const vx = -b / (2 * a);
  const vy = a * vx * vx + b * vx + c;

  if (Math.abs(discriminant) < 1e-12) {
    const r = -b / (2 * a);
    const fmt = formatCleanNumber(r, 8);
    return {
      a,
      b,
      c,
      isLinear: false,
      discriminant: 0,
      nature: 'One repeated real root',
      root1Text: fmt,
      root2Text: fmt,
      realRoots: [r],
      complexParts: null,
      vertex: { x: vx, y: vy },
      yIntercept: c
    };
  }

  if (discriminant > 0) {
    const sqrtD = Math.sqrt(discriminant);
    const r1 = (-b + sqrtD) / (2 * a);
    const r2 = (-b - sqrtD) / (2 * a);
    return {
      a,
      b,
      c,
      isLinear: false,
      discriminant,
      nature: 'Two distinct real roots',
      root1Text: formatCleanNumber(r1, 8),
      root2Text: formatCleanNumber(r2, 8),
      realRoots: [r1, r2],
      complexParts: null,
      vertex: { x: vx, y: vy },
      yIntercept: c
    };
  }

  const real = -b / (2 * a);
  const imag = Math.abs(Math.sqrt(-discriminant) / (2 * a));
  const realStr = formatCleanNumber(real, 6);
  const imagStr = formatCleanNumber(imag, 6);
  const root1Text = real === 0 ? `${imagStr}i` : `${realStr} + ${imagStr}i`;
  const root2Text = real === 0 ? `-${imagStr}i` : `${realStr} - ${imagStr}i`;

  return {
    a,
    b,
    c,
    isLinear: false,
    discriminant,
    nature: 'Two complex conjugate roots',
    root1Text,
    root2Text,
    realRoots: [],
    complexParts: { real, imag },
    vertex: { x: vx, y: vy },
    yIntercept: c
  };
}

// ============================================================================
// 5. STATISTICS: AVERAGE & WEIGHTED AVERAGE
// ============================================================================

export function parseNumberList(raw: string): number[] {
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) throw new Error('Enter at least one number.');
  const nums: number[] = [];
  for (const t of tokens) {
    const n = Number(t);
    if (!Number.isFinite(n)) throw new Error(`"${t}" is not a valid number.`);
    nums.push(n);
  }
  return nums;
}

export function calculateAverageStats(rawInput: string): AverageStatsResult {
  const nums = parseNumberList(rawInput);
  const sorted = [...nums].sort((a, b) => a - b);
  const count = nums.length;
  const sum = nums.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;

  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

  const freq = new Map<number, number>();
  let maxFreq = 0;
  for (const n of nums) {
    const next = (freq.get(n) ?? 0) + 1;
    freq.set(n, next);
    if (next > maxFreq) maxFreq = next;
  }
  const modes =
    maxFreq > 1
      ? Array.from(freq.entries())
          .filter(([, f]) => f === maxFreq)
          .map(([val]) => val)
          .sort((a, b) => a - b)
      : [];

  const min = sorted[0];
  const max = sorted[count - 1];
  const range = max - min;

  const geometricMean = nums.every((n) => n > 0)
    ? Math.exp(nums.reduce((acc, n) => acc + Math.log(n), 0) / count)
    : null;

  const harmonicMean = nums.every((n) => n > 0)
    ? count / nums.reduce((acc, n) => acc + 1 / n, 0)
    : null;

  const sqDiffSum = nums.reduce((acc, n) => acc + Math.pow(n - mean, 2), 0);
  const popVariance = sqDiffSum / count;
  const sampleVariance = count > 1 ? sqDiffSum / (count - 1) : 0;

  return {
    count,
    sum,
    mean,
    median,
    modes,
    min,
    max,
    range,
    geometricMean,
    harmonicMean,
    popStdDev: Math.sqrt(popVariance),
    sampleStdDev: Math.sqrt(sampleVariance),
    popVariance,
    sampleVariance,
    sorted
  };
}

export function calculateWeightedAverage(rows: WeightedAverageRow[]): WeightedAverageResult {
  if (rows.length === 0) throw new Error('Add at least one value and weight row.');
  let totalWeight = 0;
  let weightedSum = 0;
  let unweightedSum = 0;

  for (const row of rows) {
    if (!Number.isFinite(row.value) || !Number.isFinite(row.weight)) {
      throw new Error('All values and weights must be valid numbers.');
    }
    if (row.weight < 0) {
      throw new Error('Weights cannot be negative.');
    }
    totalWeight += row.weight;
    weightedSum += row.value * row.weight;
    unweightedSum += row.value;
  }

  if (totalWeight <= 0) {
    throw new Error('Total weight must be greater than 0.');
  }

  const weightedMean = weightedSum / totalWeight;
  const unweightedMean = unweightedSum / rows.length;

  return {
    weightedMean,
    unweightedMean,
    totalWeight,
    weightedSum,
    rowCount: rows.length,
    contributions: rows.map((r) => ({
      label: r.label,
      value: r.value,
      weight: r.weight,
      weightPct: (r.weight / totalWeight) * 100,
      contribution: (r.value * r.weight) / totalWeight
    }))
  };
}

// ============================================================================
// 6. NUMBER TO WORDS & ROMAN NUMERALS
// ============================================================================

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALE_WORDS = [
  '', 'thousand', 'million', 'billion', 'trillion', 'quadrillion',
  'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'
];

const ORDINAL_MAP: Record<string, string> = {
  zero: 'zeroth',
  one: 'first',
  two: 'second',
  three: 'third',
  four: 'fourth',
  five: 'fifth',
  six: 'sixth',
  seven: 'seventh',
  eight: 'eighth',
  nine: 'ninth',
  ten: 'tenth',
  eleven: 'eleventh',
  twelve: 'twelfth',
  twenty: 'twentieth',
  thirty: 'thirtieth',
  forty: 'fortieth',
  fifty: 'fiftieth',
  sixty: 'sixtieth',
  seventy: 'seventieth',
  eighty: 'eightieth',
  ninety: 'ninetieth'
};

function threeDigitsToWords(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} hundred`);
  }
  if (rem > 0) {
    if (rem < 20) {
      parts.push(ONES[rem]);
    } else {
      const ten = Math.floor(rem / 10);
      const unit = rem % 10;
      parts.push(unit > 0 ? `${TENS[ten]}-${ONES[unit]}` : TENS[ten]);
    }
  }
  return parts.join(' ');
}

function integerDigitsToWords(digits: string): string {
  const clean = digits.replace(/^0+/, '') || '0';
  if (clean === '0') return 'zero';

  const groups: string[] = [];
  for (let end = clean.length; end > 0; end -= 3) {
    const start = Math.max(0, end - 3);
    groups.push(clean.slice(start, end));
  }
  if (groups.length > SCALE_WORDS.length) {
    throw new Error(`Number exceeds supported scale (${SCALE_WORDS[SCALE_WORDS.length - 1]}).`);
  }

  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const num = Number(groups[i]);
    if (num === 0) continue;
    const chunk = threeDigitsToWords(num);
    const scale = SCALE_WORDS[i];
    parts.push(scale ? `${chunk} ${scale}` : chunk);
  }
  return parts.join(' ');
}

function toOrdinalWords(cardinal: string): string {
  const tokens = cardinal.split(' ');
  const last = tokens[tokens.length - 1];
  if (last.includes('-')) {
    const [prefix, unit] = last.split('-');
    tokens[tokens.length - 1] = `${prefix}-${ORDINAL_MAP[unit] ?? `${unit}th`}`;
    return tokens.join(' ');
  }
  if (ORDINAL_MAP[last]) {
    tokens[tokens.length - 1] = ORDINAL_MAP[last];
    return tokens.join(' ');
  }
  if (last.endsWith('y')) {
    tokens[tokens.length - 1] = `${last.slice(0, -1)}ieth`;
    return tokens.join(' ');
  }
  tokens[tokens.length - 1] = `${last}th`;
  return tokens.join(' ');
}

export function convertNumberToWords(rawInput: string): NumberToWordsResult {
  const trimmed = rawInput.trim().replace(/,/g, '');
  if (!trimmed) throw new Error('Enter a number to convert to words.');
  const match = trimmed.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!match) {
    throw new Error('Enter a valid integer or decimal number (e.g. 1234 or -42.5).');
  }

  const isNegative = match[1] === '-';
  const intDigits = match[2];
  const decDigits = match[3] ?? '';

  const intWords = integerDigitsToWords(intDigits);
  const signPrefix = isNegative && (intWords !== 'zero' || decDigits.replace(/0/g, '') !== '') ? 'negative ' : '';

  let cardinal = `${signPrefix}${intWords}`;
  if (decDigits.length > 0) {
    const decWords = decDigits
      .split('')
      .map((d) => ONES[Number(d)])
      .join(' ');
    cardinal += ` point ${decWords}`;
  }

  const ordinal = decDigits.length === 0 && !isNegative ? toOrdinalWords(intWords) : null;
  const titleCase = cardinal.replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    input: trimmed,
    cardinal,
    titleCase,
    ordinal,
    digitCount: intDigits.length + decDigits.length
  };
}

const STANDARD_ROMAN_PAIRS: ReadonlyArray<[number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I']
];

const ROMAN_DIGIT_VALUES: Record<string, number> = {
  I: 1,
  V: 5,
  X: 10,
  L: 50,
  C: 100,
  D: 500,
  M: 1000
};

function encodeStandardRoman(n: number): string {
  let rem = n;
  let out = '';
  for (const [val, sym] of STANDARD_ROMAN_PAIRS) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function arabicToRoman(num: number): RomanNumeralResult {
  if (!Number.isInteger(num) || num < 1 || num > 3_999_999) {
    throw new Error('Enter an integer from 1 to 3,999,999 (standard 1–3,999; extended 4,000–3,999,999).');
  }

  let roman = '';
  let romanAscii = '';
  let extendedUsed = false;

  if (num <= 3999) {
    roman = encodeStandardRoman(num);
    romanAscii = roman;
  } else {
    extendedUsed = true;
    const thousands = Math.floor(num / 1000);
    const remainder = num % 1000;
    const high = encodeStandardRoman(thousands);
    const low = remainder > 0 ? encodeStandardRoman(remainder) : '';
    romanAscii = `(${high})${low}`;
    roman = high.split('').map((c) => `${c}\u0304`).join('') + low;
  }

  const breakdown = extractRomanBreakdown(romanAscii);

  return {
    direction: 'toRoman',
    arabic: num,
    roman,
    romanAscii,
    extendedUsed,
    isCanonicalInput: true,
    canonicalRoman: roman,
    breakdown
  };
}

function parseRomanSegment(seg: string): number {
  if (!seg) return 0;
  let total = 0;
  for (let i = 0; i < seg.length; i++) {
    const curr = ROMAN_DIGIT_VALUES[seg[i]];
    if (!curr) throw new Error(`Invalid Roman numeral symbol "${seg[i]}".`);
    const next = i + 1 < seg.length ? ROMAN_DIGIT_VALUES[seg[i + 1]] : 0;
    if (next > curr) {
      total -= curr;
    } else {
      total += curr;
    }
  }
  return total;
}

function extractRomanBreakdown(asciiRoman: string): Array<{ symbol: string; value: number }> {
  const result: Array<{ symbol: string; value: number }> = [];
  let idx = 0;
  while (idx < asciiRoman.length) {
    if (asciiRoman[idx] === '(') {
      const closeIdx = asciiRoman.indexOf(')', idx);
      const inner = asciiRoman.slice(idx + 1, closeIdx);
      const val = parseRomanSegment(inner) * 1000;
      result.push({ symbol: `(${inner})`, value: val });
      idx = closeIdx + 1;
      continue;
    }
    const two = asciiRoman.slice(idx, idx + 2);
    if (two in { CM: 1, CD: 1, XC: 1, XL: 1, IX: 1, IV: 1 }) {
      const val = ROMAN_DIGIT_VALUES[two[1]] - ROMAN_DIGIT_VALUES[two[0]];
      result.push({ symbol: two, value: val });
      idx += 2;
    } else {
      const one = asciiRoman[idx];
      result.push({ symbol: one, value: ROMAN_DIGIT_VALUES[one] ?? 0 });
      idx += 1;
    }
  }
  return result;
}

export function romanToArabic(rawInput: string, options: { strict?: boolean } = {}): RomanNumeralResult {
  const strict = options.strict ?? true;
  const trimmed = rawInput.trim().toUpperCase();
  if (!trimmed) throw new Error('Enter a Roman numeral (e.g. XIV, MCMXCIV, or (V)M).');

  // Normalize combining overline (\u0304) runs into parenthesized thousands groups
  let normalized = '';
  let overlineBuf = '';
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (i + 1 < trimmed.length && trimmed[i + 1] === '\u0304') {
      overlineBuf += ch;
      i++;
    } else {
      if (overlineBuf) {
        normalized += `(${overlineBuf})`;
        overlineBuf = '';
      }
      normalized += ch;
    }
  }
  if (overlineBuf) normalized += `(${overlineBuf})`;

  let total = 0;
  let extendedUsed = false;
  const parenMatch = normalized.match(/^\(([IVXLCDM]+)\)([IVXLCDM]*)$/);

  if (parenMatch) {
    extendedUsed = true;
    const high = parseRomanSegment(parenMatch[1]);
    const low = parseRomanSegment(parenMatch[2]);
    total = high * 1000 + low;
  } else if (/^[IVXLCDM]+$/.test(normalized)) {
    total = parseRomanSegment(normalized);
  } else {
    throw new Error('Invalid Roman numeral syntax. Use I, V, X, L, C, D, M or (X) for thousands.');
  }

  if (total < 1 || total > 3_999_999) {
    throw new Error('Roman numeral value must be between 1 and 3,999,999.');
  }

  const canonical = arabicToRoman(total);
  const isCanonicalInput =
    normalized === canonical.romanAscii || normalized === canonical.roman;

  if (strict && !isCanonicalInput) {
    throw new Error(
      `Non-canonical Roman numeral "${rawInput.trim()}". Canonical form for ${total} is "${canonical.romanAscii}".`
    );
  }

  return {
    direction: 'toArabic',
    arabic: total,
    roman: canonical.roman,
    romanAscii: canonical.romanAscii,
    extendedUsed,
    isCanonicalInput,
    canonicalRoman: canonical.roman,
    breakdown: canonical.breakdown
  };
}
