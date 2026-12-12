import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Dices, RefreshCw, Shuffle } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import {
  cryptoShuffle,
  generateRandomColors,
  generateRandomNames,
  generateRandomNumbers,
  pickRandomItems,
  rollDiceExpression,
  type ColorHarmonyMode,
  type DiceRollResult,
  type M54Mode,
  type NameStyle,
  type RandomColorItem
} from '../../engines/datetime-qr-random';
import { readFileText, useM54ShellSync, type ExportSpec } from './m5-4-shared';

const DICE_PRESETS = ['1d4', '1d6', '2d6', '1d8', '1d10', '1d12', '1d20', '1d100', '3d6+2'] as const;

export function M54RandomUi({
  mode,
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps & { mode: M54Mode }) {
  // Dice roller
  const [diceExpr, setDiceExpr] = useState('2d6');
  const [diceResult, setDiceResult] = useState<DiceRollResult>(() => rollDiceExpression('2d6'));
  const [diceError, setDiceError] = useState<string | null>(null);

  // Random number
  const [numMin, setNumMin] = useState('1');
  const [numMax, setNumMax] = useState('100');
  const [numCount, setNumCount] = useState('5');
  const [numDecimals, setNumDecimals] = useState('0');
  const [numUnique, setNumUnique] = useState(true);
  const [numSort, setNumSort] = useState<'none' | 'asc' | 'desc'>('none');
  const [numResults, setNumResults] = useState<number[]>(() =>
    generateRandomNumbers({ min: 1, max: 100, count: 5, allowDuplicates: false, decimals: 0 })
  );
  const [numError, setNumError] = useState<string | null>(null);

  // Random picker
  const [pickerText, setPickerText] = useState('Alice\nBob\nCharlie\nDiana\nEthan\nFiona');
  const [pickerCount, setPickerCount] = useState('1');
  const [pickerAllowDupes, setPickerAllowDupes] = useState(false);
  const [pickedItems, setPickedItems] = useState<string[]>(() =>
    pickRandomItems(['Alice', 'Bob', 'Charlie', 'Diana', 'Ethan', 'Fiona'], 1, false)
  );
  const [pickerError, setPickerError] = useState<string | null>(null);

  // Random name
  const [nameCount, setNameCount] = useState('8');
  const [nameStyle, setNameStyle] = useState<NameStyle>('any');
  const [nameIncludeLast, setNameIncludeLast] = useState(true);
  const [nameIncludeHandle, setNameIncludeHandle] = useState(true);
  const [nameResults, setNameResults] = useState(() =>
    generateRandomNames({ count: 8, style: 'any', includeLastName: true, includeHandle: true })
  );

  // Random color
  const [colorCount, setColorCount] = useState('5');
  const [colorMode, setColorMode] = useState<ColorHarmonyMode>('random');
  const [colorResults, setColorResults] = useState<RandomColorItem[]>(() =>
    generateRandomColors(5, 'random')
  );

  useEffect(() => {
    setDiceError(null);
    setNumError(null);
    setPickerError(null);
  }, [tool.slug]);

  useEffect(() => {
    if (!initialFile || mode !== 'random-picker') return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      const lines = txt.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean);
      if (lines.length > 0) {
        setPickerText(lines.join('\n'));
        setPickedItems(pickRandomItems(lines, 1, false));
      }
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile, mode]);

  const handleRollDice = useCallback((expr = diceExpr) => {
    try {
      setDiceResult(rollDiceExpression(expr));
      setDiceError(null);
    } catch (err) {
      setDiceError(err instanceof Error ? err.message : 'Invalid dice expression.');
    }
  }, [diceExpr]);

  const handleGenerateNumbers = useCallback(() => {
    try {
      const res = generateRandomNumbers({
        min: Number(numMin),
        max: Number(numMax),
        count: Number(numCount),
        allowDuplicates: !numUnique,
        decimals: Number(numDecimals),
        sortOrder: numSort
      });
      setNumResults(res);
      setNumError(null);
    } catch (err) {
      setNumError(err instanceof Error ? err.message : 'Invalid number range.');
    }
  }, [numMin, numMax, numCount, numUnique, numDecimals, numSort]);

  const handlePickItems = useCallback((shuffleAll = false) => {
    try {
      const items = pickerText.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean);
      const picked = shuffleAll ? cryptoShuffle(items) : pickRandomItems(items, Number(pickerCount), pickerAllowDupes);
      setPickedItems(picked);
      setPickerError(null);
    } catch (err) {
      setPickerError(err instanceof Error ? err.message : 'Unable to pick items.');
    }
  }, [pickerText, pickerCount, pickerAllowDupes]);

  const handleGenerateNames = useCallback(() => {
    const count = Math.max(1, Math.min(100, Number(nameCount || 8)));
    setNameResults(
      generateRandomNames({
        count,
        style: nameStyle,
        includeLastName: nameIncludeLast,
        includeHandle: nameIncludeHandle
      })
    );
  }, [nameCount, nameStyle, nameIncludeLast, nameIncludeHandle]);

  const handleGenerateColors = useCallback(() => {
    setColorResults(generateRandomColors(Number(colorCount || 5), colorMode));
  }, [colorCount, colorMode]);

  const { statusText, copyPayload, exportSpec } = useMemo(() => {
    let status = 'CSPRNG ready (crypto.getRandomValues)';
    let copy = '';
    let exp: ExportSpec | null = null;
    if (mode === 'dice') {
      status = `${diceResult.expression} → Total ${diceResult.total} [${diceResult.rolls.join(', ')}]`;
      copy = String(diceResult.total);
      exp = { content: JSON.stringify(diceResult, null, 2), filename: 'dice-roll.json', mime: 'application/json;charset=utf-8' };
    } else if (mode === 'random-number') {
      status = `Generated ${numResults.length} random value(s)`;
      copy = numResults.join(', ');
      exp = { content: JSON.stringify(numResults, null, 2), filename: 'random-numbers.json', mime: 'application/json;charset=utf-8' };
    } else if (mode === 'random-picker') {
      status = `Picked ${pickedItems.length} item(s)`;
      copy = pickedItems.join('\n');
      exp = { content: pickedItems.join('\n'), filename: 'picked-items.txt', mime: 'text/plain;charset=utf-8' };
    } else if (mode === 'random-name') {
      status = `Generated ${nameResults.length} name(s)`;
      copy = nameResults.map((n) => (n.handle ? `${n.fullName} (${n.handle})` : n.fullName)).join('\n');
      exp = { content: JSON.stringify(nameResults, null, 2), filename: 'random-names.json', mime: 'application/json;charset=utf-8' };
    } else if (mode === 'random-color') {
      status = `Generated ${colorResults.length} color swatch(es)`;
      copy = colorResults.map((c) => c.hex).join(', ');
      exp = { content: JSON.stringify(colorResults, null, 2), filename: 'random-colors.json', mime: 'application/json;charset=utf-8' };
    }
    return { statusText: status, copyPayload: copy, exportSpec: exp };
  }, [mode, diceResult, numResults, pickedItems, nameResults, colorResults]);

  const { copiedKey, copyText } = useM54ShellSync(statusText, copyPayload, exportSpec);
  const activeError = diceError || numError || pickerError;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {mode === 'dice' && (
        <>
          <div className="p-4 sm:p-5 jk-surface space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {DICE_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setDiceExpr(p);
                    handleRollDice(p);
                  }}
                  className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[200px] space-y-1">
                <label htmlFor="m54-dice-expr" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Dice Notation (e.g. 2d6, d20, 4d8+3)
                </label>
                <input
                  id="m54-dice-expr"
                  type="text"
                  value={diceExpr}
                  onChange={(e) => setDiceExpr(e.target.value)}
                  className="jk-input font-mono-jk font-bold"
                />
              </div>
              <button
                type="button"
                onClick={() => handleRollDice()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Dices className="w-4 h-4" aria-hidden="true" />
                <span>Roll Dice</span>
              </button>
            </div>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111] space-y-3">
            <div className="font-mono-jk text-xs font-extrabold uppercase">
              Total ({diceResult.expression})
            </div>
            <div className="font-mono-jk text-5xl font-extrabold">{diceResult.total}</div>
            <div className="flex flex-wrap gap-2">
              {diceResult.rolls.map((r, idx) => (
                <span
                  key={`${idx}-${r}`}
                  className="w-10 h-10 inline-flex items-center justify-center font-mono-jk font-extrabold text-base bg-[var(--surface)] text-[var(--ink)] border border-[var(--line-strong)] rounded"
                >
                  {r}
                </span>
              ))}
              {diceResult.modifier !== 0 && (
                <span className="px-2.5 h-10 inline-flex items-center font-mono-jk font-extrabold text-sm bg-[var(--accent-success)] border border-[var(--line-strong)] rounded">
                  {diceResult.modifier > 0 ? `+${diceResult.modifier}` : diceResult.modifier}
                </span>
              )}
            </div>
          </div>
        </>
      )}

      {mode === 'random-number' && (
        <>
          <div className="p-4 sm:p-5 jk-surface space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { id: 'm54-rn-min', label: 'Min', val: numMin, set: setNumMin },
                { id: 'm54-rn-max', label: 'Max', val: numMax, set: setNumMax },
                { id: 'm54-rn-count', label: 'Count', val: numCount, set: setNumCount },
                { id: 'm54-rn-dec', label: 'Decimals', val: numDecimals, set: setNumDecimals }
              ].map((f) => (
                <div key={f.id} className="space-y-1">
                  <label htmlFor={f.id} className="block font-mono-jk text-xs font-extrabold uppercase">
                    {f.label}
                  </label>
                  <input
                    id={f.id}
                    type="number"
                    value={f.val}
                    onChange={(e) => f.set(e.target.value)}
                    className="jk-input font-mono-jk font-bold"
                  />
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input type="checkbox" checked={numUnique} onChange={(e) => setNumUnique(e.target.checked)} />
                  <span>Unique values</span>
                </label>
                <select
                  aria-label="Sort order"
                  value={numSort}
                  onChange={(e) => setNumSort(e.target.value as 'none' | 'asc' | 'desc')}
                  className="jk-select text-xs"
                >
                  <option value="none">Unsorted</option>
                  <option value="asc">Ascending</option>
                  <option value="desc">Descending</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleGenerateNumbers}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Generate</span>
              </button>
            </div>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            <div className="font-mono-jk text-xs font-extrabold uppercase mb-2">Generated Numbers</div>
            <div className="flex flex-wrap gap-2">
              {numResults.map((n, idx) => (
                <span
                  key={`${idx}-${n}`}
                  className="px-3 py-1.5 bg-[var(--surface)] text-[var(--ink)] font-mono-jk text-lg font-extrabold border border-[var(--line-strong)] rounded"
                >
                  {n}
                </span>
              ))}
            </div>
          </div>
        </>
      )}

      {mode === 'random-picker' && (
        <>
          <div className="p-4 sm:p-5 jk-surface space-y-3">
            <label htmlFor="m54-picker-list" className="block font-mono-jk text-xs font-extrabold uppercase">
              Options (one per line or comma-separated)
            </label>
            <textarea
              id="m54-picker-list"
              rows={5}
              value={pickerText}
              onChange={(e) => setPickerText(e.target.value)}
              className="jk-input font-mono-jk text-sm"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                  <span>Pick Count:</span>
                  <input
                    aria-label="Pick count"
                    type="number"
                    min="1"
                    max="100"
                    value={pickerCount}
                    onChange={(e) => setPickerCount(e.target.value)}
                    className="jk-input w-20 py-1 font-mono-jk text-xs"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pickerAllowDupes}
                    onChange={(e) => setPickerAllowDupes(e.target.checked)}
                  />
                  <span>Allow duplicates</span>
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handlePickItems(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pick Random</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePickItems(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Shuffle All</span>
                </button>
              </div>
            </div>
          </div>

          <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
            <div className="font-mono-jk text-xs font-extrabold uppercase mb-2">Selected Result</div>
            <div className="flex flex-wrap gap-2">
              {pickedItems.map((item, idx) => (
                <span
                  key={`${idx}-${item}`}
                  className="px-3 py-2 bg-[var(--surface)] text-[var(--ink)] font-mono-jk text-base font-extrabold border border-[var(--line-strong)] rounded"
                >
                  {idx + 1}. {item}
                </span>
              ))}
            </div>
          </div>
        </>
      )}

      {mode === 'random-name' && (
        <>
          <div className="p-4 sm:p-5 jk-surface flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label htmlFor="m54-name-count" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Count
                </label>
                <input
                  id="m54-name-count"
                  type="number"
                  min="1"
                  max="100"
                  value={nameCount}
                  onChange={(e) => setNameCount(e.target.value)}
                  className="jk-input w-24 font-mono-jk font-bold"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="m54-name-style" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Style
                </label>
                <select
                  id="m54-name-style"
                  value={nameStyle}
                  onChange={(e) => setNameStyle(e.target.value as NameStyle)}
                  className="jk-select"
                >
                  <option value="any">All Styles</option>
                  <option value="neutral">Gender-Neutral</option>
                  <option value="feminine">Feminine</option>
                  <option value="masculine">Masculine</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold pb-2 cursor-pointer">
                <input type="checkbox" checked={nameIncludeLast} onChange={(e) => setNameIncludeLast(e.target.checked)} />
                <span>Last name</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold pb-2 cursor-pointer">
                <input type="checkbox" checked={nameIncludeHandle} onChange={(e) => setNameIncludeHandle(e.target.checked)} />
                <span>Handle</span>
              </label>
            </div>
            <button
              type="button"
              onClick={handleGenerateNames}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Generate Names</span>
            </button>
          </div>

          <div data-testid="m54-primary-output" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {nameResults.map((n, idx) => (
              <div key={`${idx}-${n.fullName}`} className="p-3 jk-surface flex items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-base">{n.fullName}</div>
                  {n.handle && <div className="font-mono-jk text-xs text-[var(--ink-muted)]">{n.handle}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(n.fullName, `name-${idx}`)}
                  aria-label={`Copy ${n.fullName}`}
                  className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {copiedKey === `name-${idx}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {mode === 'random-color' && (
        <>
          <div className="p-4 sm:p-5 jk-surface flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label htmlFor="m54-color-count" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Swatches
                </label>
                <input
                  id="m54-color-count"
                  type="number"
                  min="1"
                  max="24"
                  value={colorCount}
                  onChange={(e) => setColorCount(e.target.value)}
                  className="jk-input w-24 font-mono-jk font-bold"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="m54-color-mode" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Palette Mode
                </label>
                <select
                  id="m54-color-mode"
                  value={colorMode}
                  onChange={(e) => setColorMode(e.target.value as ColorHarmonyMode)}
                  className="jk-select"
                >
                  <option value="random">Full Spectrum</option>
                  <option value="vibrant">Vibrant</option>
                  <option value="pastel">Pastel</option>
                  <option value="dark">Dark / Moody</option>
                  <option value="monochrome">Monochrome Scale</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={handleGenerateColors}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Generate Colors</span>
            </button>
          </div>

          <div data-testid="m54-primary-output" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {colorResults.map((c, idx) => (
              <div key={`${idx}-${c.hex}`} className="jk-surface overflow-hidden">
                <div
                  className="h-24 p-3 flex items-end justify-between border-b-2 border-[var(--line)]"
                  style={{ backgroundColor: c.hex, color: c.contrastInk }}
                >
                  <span className="font-mono-jk text-lg font-extrabold">{c.hex}</span>
                  <button
                    type="button"
                    onClick={() => void copyText(c.hex, `color-${idx}`)}
                    aria-label={`Copy ${c.hex}`}
                    className="p-1.5 bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {copiedKey === `color-${idx}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="p-3 font-mono-jk text-xs space-y-0.5">
                  <div>{c.rgb}</div>
                  <div className="text-[var(--ink-muted)]">{c.hsl}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {activeError && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{activeError}</span>
        </div>
      )}
    </div>
  );
}
