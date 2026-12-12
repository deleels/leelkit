import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { M52ErrorBox, readM52FileText, useM52HeaderActions } from './batch-m5-2-ui';
import {
  arabicToRoman,
  calculateAverageStats,
  calculateExponent,
  calculateFactorial,
  calculateFractions,
  calculateGcdLcm,
  calculateLogarithm,
  calculateModulo,
  calculateWeightedAverage,
  checkPrimeNumber,
  convertNumberToWords,
  formatCleanNumber,
  romanToArabic,
  solveQuadratic
} from '../../engines/math-calculators';

interface WeightRowState { id: number; label: string; value: string; weight: string; }

export default function BatchM52UiB({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const slug = tool.slug;

  const [avgText, setAvgText] = useState('12, 18, 24, 24, 30, 42');
  const [rows, setRows] = useState<WeightRowState[]>([
    { id: 1, label: 'Homework', value: '92', weight: '20' },
    { id: 2, label: 'Midterm', value: '85', weight: '35' },
    { id: 3, label: 'Final Exam', value: '90', weight: '45' }
  ]);
  const [nextRowId, setNextRowId] = useState(4);

  const [expBase, setExpBase] = useState('2');
  const [expPower, setExpPower] = useState('10');
  const [logVal, setLogVal] = useState('1024');
  const [logBase, setLogBase] = useState('2');
  const [factN, setFactN] = useState('20');
  const [fracLeft, setFracLeft] = useState('3/4');
  const [fracRight, setFracRight] = useState('2/5');
  const [fracOp, setFracOp] = useState<'+' | '-' | '*' | '/'>('+');
  const [gcdInput, setGcdInput] = useState('24, 36, 60');
  const [modA, setModA] = useState('107');
  const [modB, setModB] = useState('13');
  const [primeInput, setPrimeInput] = useState('2027');
  const [quadA, setQuadA] = useState('1');
  const [quadB, setQuadB] = useState('-5');
  const [quadC, setQuadC] = useState('6');
  const [wordsInput, setWordsInput] = useState('1234567');
  const [romanMode, setRomanMode] = useState<'toRoman' | 'toArabic'>('toRoman');
  const [romanInput, setRomanInput] = useState('2026');
  const [romanStrict, setRomanStrict] = useState(true);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readM52FileText(initialFile).then((txt) => {
      if (!active) return;
      const first = txt.trim();
      if (first) {
        if (slug === 'average-calculator') setAvgText(first);
        else if (slug === 'gcd-lcm') setGcdInput(first);
        else if (slug === 'factorial-calculator') setFactN(first.split(/\s+/)[0]);
        else if (slug === 'prime-checker') setPrimeInput(first.split(/\s+/)[0]);
        else if (slug === 'number-to-words') setWordsInput(first.split(/\s+/)[0]);
        else if (slug === 'roman-numerals') setRomanInput(first.split(/\s+/)[0]);
      }
      onClearInitialFile?.();
    });
    return () => { active = false; };
  }, [initialFile, onClearInitialFile, slug]);

  const avgState = useMemo(() => {
    if (slug !== 'average-calculator') return null;
    try { return { error: null, data: calculateAverageStats(avgText) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid number list.', data: null }; }
  }, [slug, avgText]);

  const weightedState = useMemo(() => {
    if (slug !== 'weighted-average') return null;
    try { return { error: null, data: calculateWeightedAverage(rows.map((r) => ({ label: r.label || 'Item', value: Number(r.value), weight: Number(r.weight) }))) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid rows.', data: null }; }
  }, [slug, rows]);

  const expState = useMemo(() => {
    if (slug !== 'exponent-calculator') return null;
    try { return { error: null, data: calculateExponent(Number(expBase), Number(expPower)) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid exponent.', data: null }; }
  }, [slug, expBase, expPower]);

  const factState = useMemo(() => {
    if (slug !== 'factorial-calculator') return null;
    const trimmed = factN.trim();
    if (!/^\d+$/.test(trimmed)) return { error: 'Enter a non-negative integer from 0 to 1000.', data: null };
    try { return { error: null, data: calculateFactorial(Number(trimmed)) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid integer.', data: null }; }
  }, [slug, factN]);

  const fracState = useMemo(() => {
    if (slug !== 'fraction-calculator') return null;
    try { return { error: null, data: calculateFractions(fracLeft, fracRight, fracOp) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid fraction.', data: null }; }
  }, [slug, fracLeft, fracRight, fracOp]);

  const gcdState = useMemo(() => {
    if (slug !== 'gcd-lcm') return null;
    try { return { error: null, data: calculateGcdLcm(gcdInput) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid integers.', data: null }; }
  }, [slug, gcdInput]);

  const logState = useMemo(() => {
    if (slug !== 'logarithm-calculator') return null;
    try { return { error: null, data: calculateLogarithm(Number(logVal), Number(logBase)) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid logarithm.', data: null }; }
  }, [slug, logVal, logBase]);

  const modState = useMemo(() => {
    if (slug !== 'modulo-calculator') return null;
    try { return { error: null, data: calculateModulo(modA, modB) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid modulo input.', data: null }; }
  }, [slug, modA, modB]);

  const primeState = useMemo(() => {
    if (slug !== 'prime-checker') return null;
    try { return { error: null, data: checkPrimeNumber(primeInput) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid integer.', data: null }; }
  }, [slug, primeInput]);

  const quadState = useMemo(() => {
    if (slug !== 'quadratic-solver') return null;
    try { return { error: null, data: solveQuadratic(Number(quadA), Number(quadB), Number(quadC)) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid coefficients.', data: null }; }
  }, [slug, quadA, quadB, quadC]);

  const wordsState = useMemo(() => {
    if (slug !== 'number-to-words') return null;
    try { return { error: null, data: convertNumberToWords(wordsInput) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid number.', data: null }; }
  }, [slug, wordsInput]);

  const romanState = useMemo(() => {
    if (slug !== 'roman-numerals') return null;
    try {
      if (romanMode === 'toRoman') {
        const t = romanInput.trim();
        if (!/^\d+$/.test(t)) throw new Error('Enter a positive integer (1 to 3,999,999).');
        return { error: null, data: arabicToRoman(Number(t)) };
      }
      return { error: null, data: romanToArabic(romanInput, { strict: romanStrict }) };
    } catch (e) { return { error: e instanceof Error ? e.message : 'Invalid Roman numeral.', data: null }; }
  }, [slug, romanMode, romanInput, romanStrict]);

  const { copyText, exportObj, status } = useMemo(() => {
    if (avgState?.data) return { copyText: formatCleanNumber(avgState.data.mean, 6), exportObj: avgState.data, status: `Mean ${formatCleanNumber(avgState.data.mean, 4)} · Median ${formatCleanNumber(avgState.data.median, 4)} · n=${avgState.data.count}` };
    if (weightedState?.data) return { copyText: formatCleanNumber(weightedState.data.weightedMean, 6), exportObj: weightedState.data, status: `Weighted Mean = ${formatCleanNumber(weightedState.data.weightedMean, 4)} (Σw = ${formatCleanNumber(weightedState.data.totalWeight, 4)})` };
    if (expState?.data) return { copyText: expState.data.formatted, exportObj: expState.data, status: `${expBase}^${expPower} = ${expState.data.formatted}` };
    if (factState?.data) return { copyText: factState.data.exact, exportObj: factState.data, status: `${factState.data.n}! has ${factState.data.digitCount} digits (${factState.data.trailingZeros} trailing zeros)` };
    if (fracState?.data) return { copyText: fracState.data.improper, exportObj: { ...fracState.data, left: undefined, right: undefined, result: fracState.data.improper }, status: `${fracLeft} ${fracOp} ${fracRight} = ${fracState.data.improper} (${fracState.data.decimal})` };
    if (gcdState?.data) return { copyText: `GCD: ${gcdState.data.gcd.toString()}, LCM: ${gcdState.data.lcm.toString()}`, exportObj: { gcd: gcdState.data.gcd.toString(), lcm: gcdState.data.lcm.toString(), factorizations: gcdState.data.factorizations }, status: `GCD = ${gcdState.data.gcd.toString()} · LCM = ${gcdState.data.lcm.toString()}` };
    if (logState?.data) return { copyText: formatCleanNumber(logState.data.result, 8), exportObj: logState.data, status: logState.data.changeOfBaseText };
    if (modState?.data) return { copyText: modState.data.euclideanMod, exportObj: modState.data, status: `${modA} mod ${modB} = ${modState.data.euclideanMod} (rem ${modState.data.remainderTrunc})` };
    if (primeState?.data) return { copyText: `${primeState.data.classification}: ${primeState.data.factorizationText}`, exportObj: { value: primeState.data.value.toString(), isPrime: primeState.data.isPrime, factorization: primeState.data.factorizationText, nextPrime: primeState.data.nextPrime, previousPrime: primeState.data.previousPrime }, status: `${primeState.data.value.toString()} · ${primeState.data.classification} · Next prime ${primeState.data.nextPrime}` };
    if (quadState?.data) return { copyText: `${quadState.data.root1Text}, ${quadState.data.root2Text}`, exportObj: quadState.data, status: `${quadState.data.nature}: ${quadState.data.root1Text}; ${quadState.data.root2Text}` };
    if (wordsState?.data) return { copyText: wordsState.data.cardinal, exportObj: wordsState.data, status: wordsState.data.cardinal };
    if (romanState?.data) return { copyText: romanMode === 'toRoman' ? romanState.data.romanAscii : String(romanState.data.arabic), exportObj: romanState.data, status: `${romanState.data.arabic} ↔ ${romanState.data.romanAscii}` };
    return { copyText: '', exportObj: null, status: 'Enter valid inputs to calculate' };
  }, [avgState, weightedState, expState, expBase, expPower, factState, fracState, fracLeft, fracOp, fracRight, gcdState, logState, modState, modA, modB, primeState, quadState, wordsState, romanState, romanMode]);

  useM52HeaderActions(slug, copyText, exportObj, status);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {slug === 'average-calculator' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="m52-avg-input" className="font-mono-jk text-xs font-extrabold uppercase">Numbers (comma, space, or newline separated)</label>
            <button type="button" onClick={() => setAvgText('12, 18, 24, 24, 30, 42')} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}><RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />Sample</button>
          </div>
          <textarea id="m52-avg-input" rows={3} value={avgText} onChange={(e) => setAvgText(e.target.value)} className="jk-input font-mono-jk font-bold" placeholder="e.g. 10, 20, 30, 40" />
          {avgState?.error && <M52ErrorBox message={avgState.error} />}
          {avgState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                { label: 'Arithmetic Mean', val: formatCleanNumber(avgState.data.mean, 6), accent: 'bg-[var(--accent-primary)] text-[#111111]' },
                { label: 'Median', val: formatCleanNumber(avgState.data.median, 6), accent: 'bg-[var(--accent-success)] text-[#111111]' },
                { label: 'Mode(s)', val: avgState.data.modes.length ? avgState.data.modes.map((m) => formatCleanNumber(m, 6)).join(', ') : 'None', accent: '' },
                { label: `Sum (n=${avgState.data.count})`, val: formatCleanNumber(avgState.data.sum, 6), accent: '' },
                { label: 'Min / Max', val: `${formatCleanNumber(avgState.data.min, 4)} / ${formatCleanNumber(avgState.data.max, 4)}`, accent: '' },
                { label: 'Range', val: formatCleanNumber(avgState.data.range, 6), accent: '' },
                { label: 'Geometric Mean', val: avgState.data.geometricMean !== null ? formatCleanNumber(avgState.data.geometricMean, 6) : 'N/A (<=0)', accent: '' },
                { label: 'Harmonic Mean', val: avgState.data.harmonicMean !== null ? formatCleanNumber(avgState.data.harmonicMean, 6) : 'N/A (<=0)', accent: '' },
                { label: 'Sample Std Dev', val: formatCleanNumber(avgState.data.sampleStdDev, 6), accent: '' },
                { label: 'Pop Std Dev', val: formatCleanNumber(avgState.data.popStdDev, 6), accent: '' }
              ].map((card) => (
                <div key={card.label} className={`p-3 jk-surface ${card.accent}`}>
                  <div className="font-mono-jk text-[10px] font-extrabold uppercase opacity-80">{card.label}</div>
                  <div className="font-mono-jk text-base font-extrabold mt-1 break-all">{card.val}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {slug === 'weighted-average' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="space-y-2">
            {rows.map((row) => (
              <div key={row.id} className="grid grid-cols-[1fr_110px_110px_auto] gap-2 items-center">
                <input type="text" aria-label="Item label" value={row.label} onChange={(e) => setRows((p) => p.map((r) => (r.id === row.id ? { ...r, label: e.target.value } : r)))} className="jk-input text-sm font-bold" placeholder="Label" />
                <input type="number" step="any" aria-label="Value" value={row.value} onChange={(e) => setRows((p) => p.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)))} className="jk-input font-mono-jk font-bold" placeholder="Value" />
                <input type="number" min={0} step="any" aria-label="Weight" value={row.weight} onChange={(e) => setRows((p) => p.map((r) => (r.id === row.id ? { ...r, weight: e.target.value } : r)))} className="jk-input font-mono-jk font-bold" placeholder="Weight" />
                <button type="button" onClick={() => setRows((p) => p.filter((r) => r.id !== row.id))} disabled={rows.length <= 1} aria-label="Remove row" className="p-2 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer disabled:opacity-40" style={{ borderRadius: 'var(--radius-sm)' }}><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => { setRows((p) => [...p, { id: nextRowId, label: `Item ${nextRowId}`, value: '80', weight: '10' }]); setNextRowId((n) => n + 1); }} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}><Plus className="w-4 h-4" aria-hidden="true" />Add Row</button>
          {weightedState?.error && <M52ErrorBox message={weightedState.error} />}
          {weightedState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Weighted Mean</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(weightedState.data.weightedMean, 6)}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Unweighted Mean</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(weightedState.data.unweightedMean, 6)}</div></div>
              <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Total Weight</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(weightedState.data.totalWeight, 6)}</div></div>
            </div>
          )}
        </div>
      )}

      {slug === 'exponent-calculator' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Base (x)</span><input id="m52-exp-base" type="number" step="any" value={expBase} onChange={(e) => setExpBase(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Exponent (n)</span><input id="m52-exp-power" type="number" step="any" value={expPower} onChange={(e) => setExpPower(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
          </div>
          {expState?.error && <M52ErrorBox message={expState.error} />}
          {expState?.data && (
            <>
              <div data-testid="m52-primary-output" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">{expBase}^{expPower}</div><div className="text-2xl font-extrabold font-mono-jk mt-1 break-all">{expState.data.formatted}</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Scientific Notation</div><div className="text-lg font-extrabold font-mono-jk mt-1">{expState.data.scientific}</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Reciprocal (x^−n)</div><div className="text-lg font-extrabold font-mono-jk mt-1">{expState.data.reciprocal !== null ? formatCleanNumber(expState.data.reciprocal, 8) : 'Undefined'}</div></div>
              </div>
              <div className="flex flex-wrap gap-2">{expState.data.table.map((row) => <span key={row.exp} className="jk-pill bg-[var(--bg-subtle)]">{expBase}^{row.exp} = {row.value}</span>)}</div>
            </>
          )}
        </div>
      )}

      {slug === 'factorial-calculator' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="m52-fact-n" className="font-mono-jk text-xs font-extrabold uppercase">Non-negative Integer n (0 to 1000)</label>
            <div className="flex flex-wrap gap-1.5">
              {['0', '5', '10', '20', '50', '100', '500', '1000'].map((n) => <button key={n} type="button" onClick={() => setFactN(n)} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{n}!</button>)}
            </div>
          </div>
          <input id="m52-fact-n" type="number" min={0} max={1000} value={factN} onChange={(e) => setFactN(e.target.value)} className="jk-input font-mono-jk font-bold text-base" />
          {factState?.error && <M52ErrorBox message={factState.error} />}
          {factState?.data && (
            <div data-testid="m52-primary-output" className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[10px] font-extrabold uppercase">Scientific Approximation</div><div className="font-mono-jk text-base font-extrabold mt-1">{factState.data.scientific}</div></div>
                <div className="p-3 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[10px] font-extrabold uppercase">Exact Digits</div><div className="font-mono-jk text-base font-extrabold mt-1">{factState.data.digitCount.toLocaleString()} digits</div></div>
                <div className="p-3 jk-surface"><div className="font-mono-jk text-[10px] font-extrabold uppercase text-[var(--ink-muted)]">Trailing Zeros</div><div className="font-mono-jk text-base font-extrabold mt-1">{factState.data.trailingZeros}</div></div>
              </div>
              <div className="p-4 jk-surface bg-[var(--bg-subtle)]">
                <div className="font-mono-jk text-[11px] font-extrabold uppercase mb-1">Exact BigInt Value ({factState.data.n}!)</div>
                <div className="font-mono-jk text-sm font-bold break-all max-h-[240px] overflow-y-auto jk-scroll-area">{factState.data.exact}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {slug === 'fraction-calculator' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Fraction 1 (a/b or w a/b)</span><input id="m52-frac-left" type="text" value={fracLeft} onChange={(e) => setFracLeft(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
            <div className="flex gap-1.5 justify-center">
              {(['+', '-', '*', '/'] as const).map((op) => <button key={op} type="button" onClick={() => setFracOp(op)} className={`w-10 h-10 font-mono-jk text-base font-extrabold jk-tactile-sm cursor-pointer ${fracOp === op ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>{op}</button>)}
            </div>
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Fraction 2 (a/b or w a/b)</span><input id="m52-frac-right" type="text" value={fracRight} onChange={(e) => setFracRight(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
          </div>
          {fracState?.error && <M52ErrorBox message={fracState.error} />}
          {fracState?.data && (
            <div data-testid="m52-primary-output" className="space-y-3">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Reduced Fraction</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{fracState.data.improper}</div></div>
                <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Mixed Number</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{fracState.data.mixed}</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Decimal</div><div className="text-xl font-extrabold font-mono-jk mt-1">{fracState.data.decimal}</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Percentage</div><div className="text-xl font-extrabold font-mono-jk mt-1">{fracState.data.percent}</div></div>
              </div>
              <div className="p-3 jk-surface bg-[var(--bg-subtle)] font-mono-jk text-xs font-bold">{fracState.data.steps}</div>
            </div>
          )}
        </div>
      )}

      {slug === 'gcd-lcm' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Integers (comma or space separated)</span><input id="m52-gcd-input" type="text" value={gcdInput} onChange={(e) => setGcdInput(e.target.value)} className="jk-input font-mono-jk font-bold" placeholder="e.g. 24, 36, 60" /></label>
          {gcdState?.error && <M52ErrorBox message={gcdState.error} />}
          {gcdState?.data && (
            <div data-testid="m52-primary-output" className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">GCD</div><div className="text-2xl font-extrabold font-mono-jk mt-1 break-all">{gcdState.data.gcd.toString()}</div></div>
                <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">LCM</div><div className="text-2xl font-extrabold font-mono-jk mt-1 break-all">{gcdState.data.lcm.toString()}</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Coprime?</div><div className="text-xl font-extrabold font-mono-jk mt-1">{gcdState.data.areCoprime ? 'Yes (GCD = 1)' : 'No'}</div></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 jk-surface bg-[var(--bg-subtle)] space-y-1"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Prime Factorizations</div>{gcdState.data.factorizations.map((f, i) => <div key={`${f.value}-${i}`} className="font-mono-jk text-xs font-bold">{f.value} = {f.factors}</div>)}</div>
                <div className="p-3 jk-surface bg-[var(--bg-subtle)] space-y-1"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Euclidean Steps (first pair)</div>{gcdState.data.euclideanSteps.map((s, i) => <div key={i} className="font-mono-jk text-xs font-bold">{s}</div>)}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {slug === 'logarithm-calculator' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[{ l: 'Base 2', b: '2' }, { l: 'Base 10', b: '10' }, { l: 'Natural (e)', b: String(Math.E) }].map((p) => <button key={p.l} type="button" onClick={() => setLogBase(p.b)} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{p.l}</button>)}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Argument (x &gt; 0)</span><input id="m52-log-val" type="number" step="any" value={logVal} onChange={(e) => setLogVal(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Base (b &gt; 0, b ≠ 1)</span><input id="m52-log-base" type="number" step="any" value={logBase} onChange={(e) => setLogBase(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
          </div>
          {logState?.error && <M52ErrorBox message={logState.error} />}
          {logState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">log_b(x)</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(logState.data.result, 8)}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Natural Log ln(x)</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(logState.data.lnValue, 8)}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Common log10(x)</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(logState.data.log10Value, 8)}</div></div>
              <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Binary log2(x)</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(logState.data.log2Value, 8)}</div></div>
            </div>
          )}
        </div>
      )}

      {slug === 'modulo-calculator' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Dividend (a)</span><input id="m52-mod-a" type="text" value={modA} onChange={(e) => setModA(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Divisor (b ≠ 0)</span><input id="m52-mod-b" type="text" value={modB} onChange={(e) => setModB(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
          </div>
          {modState?.error && <M52ErrorBox message={modState.error} />}
          {modState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Euclidean Mod (&gt;= 0)</div><div className="text-2xl font-extrabold font-mono-jk mt-1 break-all">{modState.data.euclideanMod}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Truncated Remainder</div><div className="text-xl font-extrabold font-mono-jk mt-1 break-all">{modState.data.remainderTrunc}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Quotient (Trunc / Floor)</div><div className="text-lg font-extrabold font-mono-jk mt-1">{modState.data.quotientTrunc} / {modState.data.quotientFloor}</div></div>
              <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Modular Inverse a⁻¹</div><div className="text-xl font-extrabold font-mono-jk mt-1">{modState.data.modularInverse ?? 'None (not coprime)'}</div></div>
            </div>
          )}
        </div>
      )}

      {slug === 'prime-checker' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="m52-prime-input" className="font-mono-jk text-xs font-extrabold uppercase">Integer to Check</label>
            <div className="flex flex-wrap gap-1.5">{['2', '97', '360', '2027', '65537', '999999937'].map((p) => <button key={p} type="button" onClick={() => setPrimeInput(p)} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{p}</button>)}</div>
          </div>
          <input id="m52-prime-input" type="text" value={primeInput} onChange={(e) => setPrimeInput(e.target.value)} className="jk-input font-mono-jk font-bold text-base" />
          {primeState?.error && <M52ErrorBox message={primeState.error} />}
          {primeState?.data && (
            <div data-testid="m52-primary-output" className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className={`p-4 jk-surface ${primeState.data.isPrime ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--accent-primary)] text-[#111111]'}`}><div className="font-mono-jk text-[11px] font-extrabold uppercase">Status</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{primeState.data.classification}</div></div>
                <div className="p-4 jk-surface sm:col-span-2"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Prime Factorization</div><div className="text-lg font-extrabold font-mono-jk mt-1 break-all">{primeState.data.factorizationText}</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Neighbor Primes</div><div className="font-mono-jk text-xs font-extrabold mt-1">Prev: {primeState.data.previousPrime ?? '—'}<br />Next: {primeState.data.nextPrime}</div></div>
              </div>
              {primeState.data.divisorsSample.length > 0 && <div className="p-3 jk-surface bg-[var(--bg-subtle)] font-mono-jk text-xs"><span className="font-extrabold">Divisors ({primeState.data.divisorCount}): </span>{primeState.data.divisorsSample.join(', ')}</div>}
            </div>
          )}
        </div>
      )}

      {slug === 'quadratic-solver' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[{ l: 'Real (1, -5, 6)', a: '1', b: '-5', c: '6' }, { l: 'Repeated (1, -4, 4)', a: '1', b: '-4', c: '4' }, { l: 'Complex (1, 2, 5)', a: '1', b: '2', c: '5' }].map((p) => <button key={p.l} type="button" onClick={() => { setQuadA(p.a); setQuadB(p.b); setQuadC(p.c); }} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{p.l}</button>)}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">a (x² coefficient)</span><input id="m52-quad-a" type="number" step="any" value={quadA} onChange={(e) => setQuadA(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">b (x coefficient)</span><input id="m52-quad-b" type="number" step="any" value={quadB} onChange={(e) => setQuadB(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">c (constant)</span><input id="m52-quad-c" type="number" step="any" value={quadC} onChange={(e) => setQuadC(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
          </div>
          {quadState?.error && <M52ErrorBox message={quadState.error} />}
          {quadState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Root x₁</div><div className="text-xl font-extrabold font-mono-jk mt-1">{quadState.data.root1Text}</div></div>
              <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Root x₂</div><div className="text-xl font-extrabold font-mono-jk mt-1">{quadState.data.root2Text}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Discriminant Δ</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(quadState.data.discriminant, 6)}</div><div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{quadState.data.nature}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Vertex & y-Int</div><div className="font-mono-jk text-xs font-extrabold mt-1">{quadState.data.vertex ? `(${formatCleanNumber(quadState.data.vertex.x, 4)}, ${formatCleanNumber(quadState.data.vertex.y, 4)})` : 'Linear'}<br />y(0) = {formatCleanNumber(quadState.data.yIntercept, 4)}</div></div>
            </div>
          )}
        </div>
      )}

      {slug === 'number-to-words' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap gap-1.5">{['42', '2026', '1234567', '-908.05', '1000000000000'].map((n) => <button key={n} type="button" onClick={() => setWordsInput(n)} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{n}</button>)}</div>
          <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Number (integer or decimal)</span><input id="m52-words-input" type="text" value={wordsInput} onChange={(e) => setWordsInput(e.target.value)} className="jk-input font-mono-jk font-bold text-base" /></label>
          {wordsState?.error && <M52ErrorBox message={wordsState.error} />}
          {wordsState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">English Cardinal</div><div className="text-lg font-extrabold mt-1">{wordsState.data.cardinal}</div></div>
              <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">English Ordinal</div><div className="text-lg font-extrabold mt-1">{wordsState.data.ordinal ?? 'Ordinals apply to non-negative integers'}</div></div>
              <div className="p-4 jk-surface md:col-span-2"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Title Case</div><div className="text-base font-bold mt-1">{wordsState.data.titleCase}</div></div>
            </div>
          )}
        </div>
      )}

      {slug === 'roman-numerals' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => { setRomanMode((m) => (m === 'toRoman' ? 'toArabic' : 'toRoman')); if (romanState?.data) setRomanInput(romanMode === 'toRoman' ? romanState.data.romanAscii : String(romanState.data.arabic)); }} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}><ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" /><span>{romanMode === 'toRoman' ? 'Arabic → Roman' : 'Roman → Arabic'}</span></button>
              {romanMode === 'toArabic' && <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={romanStrict} onChange={(e) => setRomanStrict(e.target.checked)} /><span>Strict canonical</span></label>}
            </div>
            <div className="flex flex-wrap gap-1.5">{(romanMode === 'toRoman' ? ['42', '1994', '2026', '3999', '15000'] : ['XLII', 'MCMXCIV', 'MMXXVI', 'MMMCMXCIX', '(XV)']).map((p) => <button key={p} type="button" onClick={() => setRomanInput(p)} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{p}</button>)}</div>
          </div>
          <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">{romanMode === 'toRoman' ? 'Arabic Integer (1 – 3,999,999)' : 'Roman Numeral (I–M, (X) for ×1000)'}</span><input id="m52-roman-input" type="text" value={romanInput} onChange={(e) => setRomanInput(e.target.value)} className="jk-input font-mono-jk font-bold text-base" /></label>
          {romanState?.error && <M52ErrorBox message={romanState.error} />}
          {romanState?.data && (
            <div data-testid="m52-primary-output" className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">{romanMode === 'toRoman' ? 'Roman Numeral' : 'Arabic Value'}</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{romanMode === 'toRoman' ? romanState.data.roman : romanState.data.arabic.toLocaleString()}</div></div>
                <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">ASCII / Canonical</div><div className="text-xl font-extrabold font-mono-jk mt-1">{romanState.data.romanAscii}</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Notation Tier</div><div className="text-base font-extrabold font-mono-jk mt-1">{romanState.data.extendedUsed ? 'Extended (≥ 4,000)' : 'Standard (1–3,999)'}</div></div>
              </div>
              <div className="flex flex-wrap gap-2">{romanState.data.breakdown.map((b, i) => <span key={`${b.symbol}-${i}`} className="jk-pill bg-[var(--bg-subtle)]">{b.symbol} = {b.value.toLocaleString()}</span>)}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
