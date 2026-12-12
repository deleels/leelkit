import { useCallback, useEffect, useMemo, useState } from 'react';
import { Delete, Trash2 } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { M52ErrorBox, readM52FileText, useM52HeaderActions } from './batch-m5-2-ui';
import {
  ACTIVITY_LEVELS,
  calculateAspectRatio,
  calculateBmi,
  calculateCalories,
  calculatePace,
  calculatePercentage,
  calculatePercentageChange,
  calculateRatio,
  evaluateExpression,
  formatCleanNumber,
  formatDurationSeconds,
  solveProportion,
  type ActivityLevelId,
  type AngleMode,
  type BiologicalSex
} from '../../engines/math-calculators';

interface HistoryEntry { expr: string; result: string; angleMode: AngleMode; }

export default function BatchM52UiA({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const slug = tool.slug;
  const isPro = slug === 'scientific-calculator-pro';

  const [expr, setExpr] = useState('sin(30) + 2^4 * sqrt(9)');
  const [angleMode, setAngleMode] = useState<AngleMode>('DEG');
  const [ans, setAns] = useState<number>(0);
  const [memory, setMemory] = useState<number>(0);
  const [tape, setTape] = useState<HistoryEntry[]>([]);

  const [unitSys, setUnitSys] = useState<'metric' | 'imperial'>('metric');
  const [weightVal, setWeightVal] = useState('70');
  const [heightCm, setHeightCm] = useState('175');
  const [heightFt, setHeightFt] = useState('5');
  const [heightIn, setHeightIn] = useState('9');
  const [sex, setSex] = useState<BiologicalSex>('male');
  const [age, setAge] = useState('28');
  const [activity, setActivity] = useState<ActivityLevelId>('moderate');

  const [paceMode, setPaceMode] = useState<'pace' | 'time' | 'distance'>('pace');
  const [distVal, setDistVal] = useState('10');
  const [distUnit, setDistUnit] = useState<'km' | 'mi'>('km');
  const [timeH, setTimeH] = useState('0');
  const [timeM, setTimeM] = useState('50');
  const [timeS, setTimeS] = useState('0');
  const [paceM, setPaceM] = useState('5');
  const [paceS, setPaceS] = useState('0');

  const [pctMode, setPctMode] = useState<'percentOf' | 'whatPercent' | 'percentBase'>('percentOf');
  const [numA, setNumA] = useState('25');
  const [numB, setNumB] = useState('200');
  const [numC, setNumC] = useState('12');
  const [numD, setNumD] = useState('48');
  const [propTarget, setPropTarget] = useState<'A' | 'B' | 'C' | 'D'>('D');
  const [scaleW, setScaleW] = useState('1280');
  const [scaleH, setScaleH] = useState('');
  const [ratioSplit, setRatioSplit] = useState('1000');

  useEffect(() => {
    if (slug === 'aspect-ratio') { setNumA('1920'); setNumB('1080'); setScaleW('1280'); setScaleH(''); }
    else if (slug === 'ratio-calculator') { setNumA('16'); setNumB('9'); setRatioSplit('1000'); }
    else if (slug === 'proportion-calculator') { setNumA('3'); setNumB('4'); setNumC('15'); setNumD('20'); setPropTarget('D'); }
    else if (slug === 'percentage-change') { setNumA('80'); setNumB('100'); }
    else if (slug === 'percentage-calculator') { setNumA('25'); setNumB('200'); }
  }, [slug]);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readM52FileText(initialFile).then((txt) => {
      if (!active) return;
      const clean = txt.trim();
      if (clean && slug.startsWith('scientific-calculator')) setExpr(clean.split('\n')[0].trim());
      onClearInitialFile?.();
    });
    return () => { active = false; };
  }, [initialFile, onClearInitialFile, slug]);

  const weightKg = unitSys === 'metric' ? Number(weightVal) : Number(weightVal) * 0.45359237;
  const resolvedHeightCm = unitSys === 'metric' ? Number(heightCm) : (Number(heightFt) * 12 + Number(heightIn)) * 2.54;

  const sciState = useMemo(() => {
    if (!slug.startsWith('scientific-calculator')) return null;
    try { return { error: null, data: evaluateExpression(expr, { angleMode, ans }) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid expression.', data: null }; }
  }, [slug, expr, angleMode, ans]);

  const bmiState = useMemo(() => {
    if (slug !== 'bmi-calculator') return null;
    try { return { error: null, data: calculateBmi(weightKg, resolvedHeightCm) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid measurements.', data: null }; }
  }, [slug, weightKg, resolvedHeightCm]);

  const calState = useMemo(() => {
    if (slug !== 'calorie-calculator') return null;
    try { return { error: null, data: calculateCalories({ sex, age: Number(age), weightKg, heightCm: resolvedHeightCm, activity }) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid calorie inputs.', data: null }; }
  }, [slug, sex, age, weightKg, resolvedHeightCm, activity]);

  const paceState = useMemo(() => {
    if (slug !== 'pace-calculator') return null;
    try {
      const distKm = distUnit === 'km' ? Number(distVal) : Number(distVal) * 1.609344;
      const totalSeconds = Number(timeH) * 3600 + Number(timeM) * 60 + Number(timeS);
      const rawPaceSec = Number(paceM) * 60 + Number(paceS);
      const paceSecPerKm = distUnit === 'km' ? rawPaceSec : rawPaceSec / 1.609344;
      return { error: null, data: calculatePace({ mode: paceMode, distanceKm: distKm, totalSeconds, paceSecPerKm }) };
    } catch (e) { return { error: e instanceof Error ? e.message : 'Invalid pace inputs.', data: null }; }
  }, [slug, paceMode, distVal, distUnit, timeH, timeM, timeS, paceM, paceS]);

  const pctState = useMemo(() => {
    if (slug !== 'percentage-calculator') return null;
    try { return { error: null, data: calculatePercentage(pctMode, Number(numA), Number(numB)) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid numbers.', data: null }; }
  }, [slug, pctMode, numA, numB]);

  const pctChangeState = useMemo(() => {
    if (slug !== 'percentage-change') return null;
    try { return { error: null, data: calculatePercentageChange(Number(numA), Number(numB)) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid numbers.', data: null }; }
  }, [slug, numA, numB]);

  const aspectState = useMemo(() => {
    if (slug !== 'aspect-ratio') return null;
    try {
      return {
        error: null,
        data: calculateAspectRatio(Number(numA), Number(numB), {
          targetWidth: scaleW.trim() ? Number(scaleW) : null,
          targetHeight: !scaleW.trim() && scaleH.trim() ? Number(scaleH) : null
        })
      };
    } catch (e) { return { error: e instanceof Error ? e.message : 'Invalid dimensions.', data: null }; }
  }, [slug, numA, numB, scaleW, scaleH]);

  const ratioState = useMemo(() => {
    if (slug !== 'ratio-calculator') return null;
    try { return { error: null, data: calculateRatio(Number(numA), Number(numB), ratioSplit.trim() ? Number(ratioSplit) : null) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid ratio.', data: null }; }
  }, [slug, numA, numB, ratioSplit]);

  const propState = useMemo(() => {
    if (slug !== 'proportion-calculator') return null;
    try { return { error: null, data: solveProportion(propTarget, { a: Number(numA), b: Number(numB), c: Number(numC), d: Number(numD) }) }; }
    catch (e) { return { error: e instanceof Error ? e.message : 'Invalid proportion.', data: null }; }
  }, [slug, propTarget, numA, numB, numC, numD]);

  const { copyText, exportObj, status } = useMemo(() => {
    if (sciState?.data) return { copyText: sciState.data.formatted, exportObj: { ...sciState.data, memory, tape }, status: `${angleMode} · = ${sciState.data.formatted}` };
    if (bmiState?.data) return { copyText: `${formatCleanNumber(bmiState.data.bmi, 1)} (${bmiState.data.category})`, exportObj: bmiState.data, status: `BMI ${formatCleanNumber(bmiState.data.bmi, 1)} · ${bmiState.data.category}` };
    if (calState?.data) return { copyText: `${Math.round(calState.data.tdee)} kcal/day (BMR ${Math.round(calState.data.bmr)})`, exportObj: calState.data, status: `TDEE ${Math.round(calState.data.tdee)} kcal/day · BMR ${Math.round(calState.data.bmr)} kcal` };
    if (paceState?.data) return { copyText: `${formatDurationSeconds(paceState.data.paceSecPerKm)} /km (${formatCleanNumber(paceState.data.speedKph, 2)} km/h)`, exportObj: paceState.data, status: `${formatDurationSeconds(paceState.data.paceSecPerKm)} /km · ${formatDurationSeconds(paceState.data.paceSecPerMile)} /mi` };
    if (pctState?.data) return { copyText: formatCleanNumber(pctState.data.primaryValue, 6), exportObj: pctState.data, status: pctState.data.summary };
    if (pctChangeState?.data) return { copyText: `${formatCleanNumber(pctChangeState.data.percentChange, 4)}%`, exportObj: pctChangeState.data, status: `${formatCleanNumber(pctChangeState.data.percentChange, 2)}% ${pctChangeState.data.direction}` };
    if (aspectState?.data) return { copyText: aspectState.data.simplified, exportObj: aspectState.data, status: `${aspectState.data.simplified} · ${aspectState.data.commonMatch}` };
    if (ratioState?.data) return { copyText: ratioState.data.simplifiedLabel, exportObj: ratioState.data, status: `Simplified ${ratioState.data.simplifiedLabel}` };
    if (propState?.data) return { copyText: formatCleanNumber(propState.data.solvedValue, 6), exportObj: propState.data, status: propState.data.steps };
    return { copyText: '', exportObj: null, status: 'Enter valid values to calculate' };
  }, [sciState, bmiState, calState, paceState, pctState, pctChangeState, aspectState, ratioState, propState, angleMode, memory, tape]);

  useM52HeaderActions(slug, copyText, exportObj, status);

  const commitSciEval = useCallback(() => {
    if (!sciState?.data) return;
    setAns(sciState.data.value);
    setTape((prev) => [{ expr, result: sciState.data!.formatted, angleMode }, ...prev].slice(0, 30));
  }, [sciState, expr, angleMode]);

  const appendToken = (tok: string) => setExpr((prev) => (prev === '0' && /^\d$/.test(tok) ? tok : `${prev}${tok}`));
  const keypadBasic = [
    ['sin(', 'cos(', 'tan(', 'sqrt(', '^'],
    ['ln(', 'log(', '(', ')', '!'],
    ['7', '8', '9', '/', 'pi'],
    ['4', '5', '6', '*', 'e'],
    ['1', '2', '3', '-', '%'],
    ['0', '.', 'Ans', '+', '=']
  ];
  const keypadProExtra = ['asin(', 'acos(', 'atan(', 'sinh(', 'cosh(', 'tanh(', 'log2(', 'cbrt(', 'ncr(', 'npr(', 'abs(', ','];

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {slug.startsWith('scientific-calculator') && (
        <div className={`grid gap-4 ${isPro ? 'grid-cols-1 lg:grid-cols-[1fr_280px]' : 'grid-cols-1'}`}>
          <div className="p-4 sm:p-5 jk-surface space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5" role="group" aria-label="Angle unit">
                {(['DEG', 'RAD'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setAngleMode(m)} className={`px-2.5 py-1 text-xs font-mono-jk font-extrabold jk-tactile-sm cursor-pointer ${angleMode === m ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>{m}</button>
                ))}
                <span className="jk-pill bg-[var(--bg-subtle)] ms-1">M = {formatCleanNumber(memory, 6)}</span>
                <span className="jk-pill bg-[var(--bg-subtle)]">Ans = {formatCleanNumber(ans, 6)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" onClick={() => setMemory(0)} className="px-2 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>MC</button>
                <button type="button" onClick={() => appendToken(formatCleanNumber(memory, 10))} className="px-2 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>MR</button>
                <button type="button" onClick={() => { if (sciState?.data) setMemory((m) => m + sciState.data!.value); }} className="px-2 py-1 text-xs font-mono-jk font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>M+</button>
                <button type="button" onClick={() => { if (sciState?.data) setMemory((m) => m - sciState.data!.value); }} className="px-2 py-1 text-xs font-mono-jk font-bold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>M-</button>
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="m52-expr-input" className="block font-mono-jk text-xs font-extrabold uppercase">Expression</label>
              <div className="flex gap-2">
                <input id="m52-expr-input" type="text" value={expr} onChange={(e) => setExpr(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') commitSciEval(); }} placeholder="e.g. 2*pi*sqrt(16) + sin(45)" className="jk-input font-mono-jk font-bold text-base" spellCheck={false} />
                <button type="button" onClick={() => setExpr((p) => p.slice(0, -1))} aria-label="Backspace" className="px-3 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}><Delete className="w-4 h-4" aria-hidden="true" /></button>
                <button type="button" onClick={() => setExpr('')} aria-label="Clear expression" className="px-3 font-mono-jk text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>CE</button>
              </div>
            </div>
            <div data-testid="m52-primary-output" className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono-jk text-[11px] font-extrabold uppercase">Result ({angleMode})</div>
                <div className="font-mono-jk text-2xl sm:text-3xl font-extrabold break-all">{sciState?.data ? sciState.data.formatted : '—'}</div>
              </div>
              {sciState?.data && <span className="font-mono-jk text-xs font-bold bg-[var(--surface)] text-[var(--ink)] px-2 py-1 border border-[var(--line-strong)] rounded">Sci: {sciState.data.scientific}</span>}
            </div>
            {sciState?.error && <M52ErrorBox message={sciState.error} />}
            {isPro && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                {keypadProExtra.map((k) => <button key={k} type="button" onClick={() => appendToken(k)} className="py-1.5 px-2 text-xs font-mono-jk font-bold bg-[var(--accent-lavender)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{k}</button>)}
              </div>
            )}
            <div className="grid grid-cols-5 gap-2">
              {keypadBasic.flat().map((keyLabel) => {
                const isEq = keyLabel === '=';
                return (
                  <button key={keyLabel} type="button" onClick={() => (isEq ? commitSciEval() : appendToken(keyLabel))} className={`py-2.5 px-2 text-sm font-mono-jk font-extrabold jk-tactile-sm cursor-pointer ${isEq ? 'bg-[var(--accent-success)] text-[#111111]' : /^\d|\.$/.test(keyLabel) ? 'bg-[var(--surface)]' : 'bg-[var(--bg-subtle)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>{keyLabel}</button>
                );
              })}
            </div>
          </div>
          {isPro && (
            <aside className="p-4 jk-surface space-y-3" aria-label="History tape">
              <div className="flex items-center justify-between">
                <h2 className="font-mono-jk text-xs font-extrabold uppercase">History Tape ({tape.length})</h2>
                <button type="button" onClick={() => setTape([])} disabled={tape.length === 0} className="p-1 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer disabled:opacity-40" aria-label="Clear history" style={{ borderRadius: 'var(--radius-sm)' }}><Trash2 className="w-3.5 h-3.5" aria-hidden="true" /></button>
              </div>
              {tape.length === 0 ? <p className="text-xs text-[var(--ink-muted)] font-mono-jk">Press = or Enter to record expressions onto the tape.</p> : (
                <ul className="space-y-2 max-h-[380px] overflow-y-auto jk-scroll-area">
                  {tape.map((item, idx) => (
                    <li key={`${item.expr}-${idx}`}>
                      <button type="button" onClick={() => setExpr(item.expr)} className="w-full text-start p-2 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
                        <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] truncate">{item.expr} ({item.angleMode})</div>
                        <div className="font-mono-jk text-sm font-extrabold truncate">= {item.result}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          )}
        </div>
      )}

      {(slug === 'bmi-calculator' || slug === 'calorie-calculator') && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex gap-1.5" role="group" aria-label="Measurement system">
              {(['metric', 'imperial'] as const).map((sys) => (
                <button key={sys} type="button" onClick={() => { setUnitSys(sys); setWeightVal(sys === 'imperial' ? '154' : '70'); }} className={`px-3 py-1 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${unitSys === sys ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>{sys === 'metric' ? 'Metric (kg / cm)' : 'Imperial (lb / ft·in)'}</button>
              ))}
            </div>
            {slug === 'calorie-calculator' && (
              <div className="inline-flex gap-1.5" role="group" aria-label="Sex">
                {(['male', 'female'] as const).map((s) => <button key={s} type="button" onClick={() => setSex(s)} className={`px-3 py-1 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${sex === s ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>{s}</button>)}
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Weight ({unitSys === 'metric' ? 'kg' : 'lb'})</span><input id="m52-weight" type="number" min={1} step="0.1" value={weightVal} onChange={(e) => setWeightVal(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
            {unitSys === 'metric' ? (
              <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Height (cm)</span><input id="m52-height-cm" type="number" min={30} step="0.5" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
            ) : (
              <>
                <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Height (ft)</span><input type="number" min={1} max={8} value={heightFt} onChange={(e) => setHeightFt(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
                <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Height (in)</span><input type="number" min={0} max={11.9} step="0.5" value={heightIn} onChange={(e) => setHeightIn(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
              </>
            )}
            {slug === 'calorie-calculator' && (
              <>
                <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Age (years)</span><input id="m52-age" type="number" min={10} max={120} value={age} onChange={(e) => setAge(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>
                <label className="space-y-1 block sm:col-span-2"><span className="font-mono-jk text-xs font-extrabold uppercase">Activity Level</span><select value={activity} onChange={(e) => setActivity(e.target.value as ActivityLevelId)} className="jk-select w-full">{ACTIVITY_LEVELS.map((a) => <option key={a.id} value={a.id}>{a.label} (×{a.factor}) — {a.desc}</option>)}</select></label>
              </>
            )}
          </div>
          {bmiState?.error && <M52ErrorBox message={bmiState.error} />}
          {calState?.error && <M52ErrorBox message={calState.error} />}
          {bmiState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Body Mass Index</div><div className="text-3xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(bmiState.data.bmi, 1)}</div><div className="font-mono-jk text-xs font-bold mt-1">{bmiState.data.category}</div></div>
              <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Healthy Weight Range</div><div className="text-lg font-extrabold font-mono-jk mt-1">{formatCleanNumber(bmiState.data.healthyMinKg, 1)}–{formatCleanNumber(bmiState.data.healthyMaxKg, 1)} kg</div><div className="font-mono-jk text-xs mt-1">{formatCleanNumber(bmiState.data.healthyMinLb, 1)}–{formatCleanNumber(bmiState.data.healthyMaxLb, 1)} lb</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">BMI Prime</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(bmiState.data.bmiPrime, 2)}</div><div className="font-mono-jk text-xs text-[var(--ink-muted)] mt-1">Ratio to 25.0 upper normal</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Ponderal Index</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(bmiState.data.ponderalIndex, 2)}</div><div className="font-mono-jk text-xs text-[var(--ink-muted)] mt-1">kg / m³</div></div>
            </div>
          )}
          {calState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Maintenance (TDEE)</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{Math.round(calState.data.tdee)} kcal/day</div><div className="font-mono-jk text-xs mt-1">BMR: {Math.round(calState.data.bmr)} kcal</div></div>
              <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Fat Loss Targets</div><div className="font-mono-jk text-sm font-extrabold mt-1">Mild (−0.25kg/wk): {Math.round(calState.data.mildLoss)}</div><div className="font-mono-jk text-sm font-extrabold">Standard (−0.5kg/wk): {Math.round(calState.data.standardLoss)}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Weight Gain Targets</div><div className="font-mono-jk text-sm font-extrabold mt-1">Mild (+0.25kg/wk): {Math.round(calState.data.mildGain)}</div><div className="font-mono-jk text-sm font-extrabold">Lean (+0.5kg/wk): {Math.round(calState.data.standardGain)}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Balanced Macros (30/40/30)</div><div className="font-mono-jk text-xs font-bold mt-1 space-y-0.5"><div>Protein: {calState.data.macrosBalanced.proteinG}g</div><div>Carbs: {calState.data.macrosBalanced.carbsG}g</div><div>Fat: {calState.data.macrosBalanced.fatG}g</div></div></div>
            </div>
          )}
        </div>
      )}

      {slug === 'pace-calculator' && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(['pace', 'time', 'distance'] as const).map((m) => <button key={m} type="button" onClick={() => setPaceMode(m)} className={`px-3 py-1 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${paceMode === m ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>Solve {m}</button>)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[{ l: '5K', d: '5' }, { l: '10K', d: '10' }, { l: 'Half', d: '21.0975' }, { l: 'Marathon', d: '42.195' }].map((r) => <button key={r.l} type="button" onClick={() => { setDistUnit('km'); setDistVal(r.d); }} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{r.l}</button>)}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <span className="font-mono-jk text-xs font-extrabold uppercase">Distance</span>
              <div className="flex gap-2">
                <input id="m52-pace-dist" type="number" step="0.01" min={0} disabled={paceMode === 'distance'} value={distVal} onChange={(e) => setDistVal(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" />
                <select value={distUnit} onChange={(e) => setDistUnit(e.target.value as 'km' | 'mi')} className="jk-select"><option value="km">km</option><option value="mi">mi</option></select>
              </div>
            </div>
            <div className="space-y-1">
              <span className="font-mono-jk text-xs font-extrabold uppercase">Duration (H : M : S)</span>
              <div className="grid grid-cols-3 gap-1.5">
                <input type="number" min={0} disabled={paceMode === 'time'} aria-label="Hours" value={timeH} onChange={(e) => setTimeH(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" />
                <input type="number" min={0} max={59} disabled={paceMode === 'time'} aria-label="Minutes" value={timeM} onChange={(e) => setTimeM(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" />
                <input type="number" min={0} max={59} disabled={paceMode === 'time'} aria-label="Seconds" value={timeS} onChange={(e) => setTimeS(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" />
              </div>
            </div>
            <div className="space-y-1">
              <span className="font-mono-jk text-xs font-extrabold uppercase">Pace (MM : SS per {distUnit})</span>
              <div className="grid grid-cols-2 gap-1.5">
                <input type="number" min={0} disabled={paceMode === 'pace'} aria-label="Pace minutes" value={paceM} onChange={(e) => setPaceM(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" />
                <input type="number" min={0} max={59} disabled={paceMode === 'pace'} aria-label="Pace seconds" value={paceS} onChange={(e) => setPaceS(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" />
              </div>
            </div>
          </div>
          {paceState?.error && <M52ErrorBox message={paceState.error} />}
          {paceState?.data && (
            <>
              <div data-testid="m52-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Pace / km</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{formatDurationSeconds(paceState.data.paceSecPerKm)}</div></div>
                <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Pace / mile</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{formatDurationSeconds(paceState.data.paceSecPerMile)}</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Speed</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(paceState.data.speedKph, 2)} km/h</div><div className="font-mono-jk text-xs text-[var(--ink-muted)]">{formatCleanNumber(paceState.data.speedMph, 2)} mph</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Finish Time</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatDurationSeconds(paceState.data.totalSeconds)}</div><div className="font-mono-jk text-xs text-[var(--ink-muted)]">{formatCleanNumber(paceState.data.distanceKm, 2)} km</div></div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {paceState.data.splits.map((s) => <div key={s.label} className="p-2.5 jk-surface bg-[var(--bg-subtle)]"><div className="font-mono-jk text-[11px] font-extrabold">{s.label}</div><div className="font-mono-jk text-sm font-extrabold mt-0.5">{s.timeFormatted}</div></div>)}
              </div>
            </>
          )}
        </div>
      )}

      {(slug === 'percentage-calculator' || slug === 'percentage-change' || slug === 'aspect-ratio' || slug === 'ratio-calculator' || slug === 'proportion-calculator') && (
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          {slug === 'percentage-calculator' && (
            <div className="flex flex-wrap gap-1.5">
              {([['percentOf', 'What is X% of Y?'], ['whatPercent', 'X is what % of Y?'], ['percentBase', 'X is Y% of what?']] as const).map(([id, label]) => <button key={id} type="button" onClick={() => setPctMode(id)} className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${pctMode === id ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>{label}</button>)}
            </div>
          )}
          {slug === 'aspect-ratio' && (
            <div className="flex flex-wrap gap-1.5">
              {[{ l: '1920×1080', w: '1920', h: '1080' }, { l: '3840×2160', w: '3840', h: '2160' }, { l: '1080×1920', w: '1080', h: '1920' }, { l: '1080×1350', w: '1080', h: '1350' }, { l: '1024×1024', w: '1024', h: '1024' }].map((p) => <button key={p.l} type="button" onClick={() => { setNumA(p.w); setNumB(p.h); }} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{p.l}</button>)}
            </div>
          )}
          {slug === 'proportion-calculator' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-jk text-xs font-extrabold uppercase me-1">Solve for:</span>
              {(['A', 'B', 'C', 'D'] as const).map((t) => <button key={t} type="button" onClick={() => setPropTarget(t)} className={`px-3 py-1 text-xs font-mono-jk font-extrabold jk-tactile-sm cursor-pointer ${propTarget === t ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>{t}</button>)}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">{slug === 'percentage-change' ? 'Initial Value' : slug === 'aspect-ratio' ? 'Width' : slug === 'proportion-calculator' ? 'A' : slug === 'ratio-calculator' ? 'Part A' : 'Value X'}</span><input id="m52-num-a" type="number" step="any" disabled={slug === 'proportion-calculator' && propTarget === 'A'} value={numA} onChange={(e) => setNumA(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" /></label>
            <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">{slug === 'percentage-change' ? 'Final Value' : slug === 'aspect-ratio' ? 'Height' : slug === 'proportion-calculator' ? 'B' : slug === 'ratio-calculator' ? 'Part B' : 'Value Y'}</span><input id="m52-num-b" type="number" step="any" disabled={slug === 'proportion-calculator' && propTarget === 'B'} value={numB} onChange={(e) => setNumB(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" /></label>
            {slug === 'proportion-calculator' && (
              <>
                <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">C</span><input id="m52-num-c" type="number" step="any" disabled={propTarget === 'C'} value={numC} onChange={(e) => setNumC(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" /></label>
                <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">D</span><input id="m52-num-d" type="number" step="any" disabled={propTarget === 'D'} value={numD} onChange={(e) => setNumD(e.target.value)} className="jk-input font-mono-jk font-bold disabled:opacity-50" /></label>
              </>
            )}
            {slug === 'aspect-ratio' && (
              <>
                <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Target Width (lock)</span><input type="number" min={1} value={scaleW} onChange={(e) => { setScaleW(e.target.value); if (e.target.value) setScaleH(''); }} className="jk-input font-mono-jk font-bold" /></label>
                <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Target Height (lock)</span><input type="number" min={1} value={scaleH} onChange={(e) => { setScaleH(e.target.value); if (e.target.value) setScaleW(''); }} className="jk-input font-mono-jk font-bold" /></label>
              </>
            )}
            {slug === 'ratio-calculator' && <label className="space-y-1 block"><span className="font-mono-jk text-xs font-extrabold uppercase">Total to Split (optional)</span><input type="number" step="any" value={ratioSplit} onChange={(e) => setRatioSplit(e.target.value)} className="jk-input font-mono-jk font-bold" /></label>}
          </div>
          {(pctState?.error || pctChangeState?.error || aspectState?.error || ratioState?.error || propState?.error) && <M52ErrorBox message={(pctState?.error || pctChangeState?.error || aspectState?.error || ratioState?.error || propState?.error)!} />}
          {pctState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Result</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(pctState.data.primaryValue, 6)}{pctMode === 'whatPercent' ? '%' : ''}</div><div className="font-mono-jk text-xs mt-1">{pctState.data.summary}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Added (+%)</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(pctState.data.addedValue, 6)}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Subtracted (−%)</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(pctState.data.subtractedValue, 6)}</div></div>
            </div>
          )}
          {pctChangeState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Percentage Change</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{pctChangeState.data.percentChange > 0 ? '+' : ''}{formatCleanNumber(pctChangeState.data.percentChange, 4)}%</div><div className="font-mono-jk text-xs mt-1 capitalize">{pctChangeState.data.direction}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Absolute Delta</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(pctChangeState.data.absoluteChange, 6)}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Multiplier</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(pctChangeState.data.multiplier, 6)}×</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Symmetric Diff</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(pctChangeState.data.symmetricDifference, 4)}%</div></div>
            </div>
          )}
          {aspectState?.data && (
            <div data-testid="m52-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Simplified Ratio</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{aspectState.data.simplified}</div><div className="font-mono-jk text-xs mt-1">{aspectState.data.commonMatch}</div></div>
              <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Decimal & Orientation</div><div className="text-xl font-extrabold font-mono-jk mt-1">{formatCleanNumber(aspectState.data.decimalRatio, 4)}:1</div><div className="font-mono-jk text-xs text-[var(--ink-muted)]">{aspectState.data.orientation}</div></div>
              <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111] sm:col-span-2"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Locked Scaled Size</div><div className="text-xl font-extrabold font-mono-jk mt-1">{aspectState.data.scaledWidth && aspectState.data.scaledHeight ? `${formatCleanNumber(aspectState.data.scaledWidth, 2)} × ${formatCleanNumber(aspectState.data.scaledHeight, 2)}` : 'Enter target width or height'}</div></div>
            </div>
          )}
          {ratioState?.data && (
            <div data-testid="m52-primary-output" className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Simplified Ratio</div><div className="text-2xl font-extrabold font-mono-jk mt-1">{ratioState.data.simplifiedLabel}</div><div className="font-mono-jk text-xs mt-1">A/B = {formatCleanNumber(ratioState.data.decimalValue, 6)}</div></div>
                <div className="p-4 jk-surface"><div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Share Percentages</div><div className="font-mono-jk text-sm font-extrabold mt-1">A: {formatCleanNumber(ratioState.data.percentA, 2)}% · B: {formatCleanNumber(ratioState.data.percentB, 2)}%</div></div>
                <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]"><div className="font-mono-jk text-[11px] font-extrabold uppercase">Proportional Split</div><div className="font-mono-jk text-sm font-extrabold mt-1">{ratioState.data.shareA !== null ? `A = ${formatCleanNumber(ratioState.data.shareA, 4)} · B = ${formatCleanNumber(ratioState.data.shareB!, 4)}` : 'Enter total above'}</div></div>
              </div>
              <div className="flex flex-wrap gap-2">{ratioState.data.equivalents.map((eq) => <span key={eq.factor} className="jk-pill bg-[var(--bg-subtle)]">×{eq.factor}: {eq.a} : {eq.b}</span>)}</div>
            </div>
          )}
          {propState?.data && (
            <div data-testid="m52-primary-output" className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111] space-y-1">
              <div className="font-mono-jk text-xs font-extrabold uppercase">Solved {propState.data.target} ({formatCleanNumber(propState.data.a, 4)} / {formatCleanNumber(propState.data.b, 4)} = {formatCleanNumber(propState.data.c, 4)} / {formatCleanNumber(propState.data.d, 4)})</div>
              <div className="text-3xl font-extrabold font-mono-jk">{propState.data.target} = {formatCleanNumber(propState.data.solvedValue, 8)}</div>
              <div className="font-mono-jk text-xs font-bold">{propState.data.steps}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
