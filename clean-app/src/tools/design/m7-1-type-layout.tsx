import { useEffect, useMemo, useState } from 'react';
import {
  TYPE_SCALE_RATIOS,
  calculateClamp,
  calculateGoldenRatio,
  calculateGridLayout,
  calculateResponsiveFontScale,
  calculateSpacingScale,
  calculateTypeScale,
  calculateViewportUnits,
  convertCssPxValuesToRem,
  convertPxRem
} from '../../engines/color-css-svg';
import { useToolShell } from '../../components/shell/ToolShell';
import { CodeOutputPanel, CopyButton } from './m7-1-shared';

function NumInput({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="block space-y-1">
      <span className="block text-xs font-bold">{label}</span>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        className="jk-input font-mono-jk text-xs"
      />
    </label>
  );
}

function ClampPanel() {
  const { setStatusText } = useToolShell();
  const [minSizePx, setMinSizePx] = useState(16);
  const [maxSizePx, setMaxSizePx] = useState(40);
  const [minViewportPx, setMinViewportPx] = useState(375);
  const [maxViewportPx, setMaxViewportPx] = useState(1440);
  const [rootFontSizePx, setRootFontSizePx] = useState(16);
  const [unit, setUnit] = useState<'rem' | 'px'>('rem');

  const res = useMemo(
    () => calculateClamp({ minSizePx, maxSizePx, minViewportPx, maxViewportPx, rootFontSizePx, unit }),
    [minSizePx, maxSizePx, minViewportPx, maxViewportPx, rootFontSizePx, unit]
  );

  useEffect(() => {
    setStatusText(res.error ?? res.expression);
  }, [res, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
        <NumInput label="Min Size (px)" value={minSizePx} onChange={setMinSizePx} />
        <NumInput label="Max Size (px)" value={maxSizePx} onChange={setMaxSizePx} />
        <NumInput label="Min Viewport (px)" value={minViewportPx} onChange={setMinViewportPx} />
        <NumInput label="Max Viewport (px)" value={maxViewportPx} onChange={setMaxViewportPx} />
        <NumInput label="Root Font (px)" value={rootFontSizePx} onChange={setRootFontSizePx} />
        <label className="block space-y-1">
          <span className="block text-xs font-bold">Output Unit</span>
          <select aria-label="Clamp output unit" value={unit} onChange={(e) => setUnit(e.target.value as 'rem' | 'px')} className="jk-select w-full">
            <option value="rem">rem</option>
            <option value="px">px</option>
          </select>
        </label>
      </div>

      <CodeOutputPanel title="Fluid CSS clamp()" code={res.error ? res.error : res.cssProperty} />

      <div className="jk-surface p-4">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)] mb-2">Interpolated Viewport Sizes</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 font-mono-jk text-xs">
          {res.samples.map((s) => (
            <div key={s.viewportPx} className="p-2 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">{s.viewportPx}px</div>
              <div className="font-extrabold">{s.computedPx}px</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PxToRemPanel() {
  const { setStatusText } = useToolShell();
  const [val, setVal] = useState(24);
  const [unit, setUnit] = useState<'px' | 'rem' | 'em' | 'pt' | '%'>('px');
  const [rootPx, setRootPx] = useState(16);
  const [cssSnippet, setCssSnippet] = useState('padding: 24px 32px;\nfont-size: 18px;\nmargin-bottom: 40px;');

  const conv = useMemo(() => convertPxRem(val, unit, rootPx), [val, unit, rootPx]);
  const convertedCss = useMemo(() => convertCssPxValuesToRem(cssSnippet, rootPx), [cssSnippet, rootPx]);

  useEffect(() => {
    setStatusText(`${conv.px}px = ${conv.rem}rem (root ${rootPx}px)`);
  }, [conv, rootPx, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <NumInput label="Value" value={val} onChange={setVal} step={0.25} />
        <label className="block space-y-1">
          <span className="block text-xs font-bold">From Unit</span>
          <select aria-label="From unit" value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)} className="jk-select w-full">
            <option value="px">px</option>
            <option value="rem">rem</option>
            <option value="em">em</option>
            <option value="pt">pt</option>
            <option value="%">%</option>
          </select>
        </label>
        <NumInput label="Root Base (px)" value={rootPx} onChange={setRootPx} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" data-testid="m71-output">
        {[
          ['PX', `${conv.px}px`],
          ['REM', `${conv.rem}rem`],
          ['EM', `${conv.em}em`],
          ['PT', `${conv.pt}pt`],
          ['%', `${conv.percent}%`]
        ].map(([lbl, out]) => (
          <div key={lbl} className="jk-surface p-3 space-y-1">
            <div className="font-mono-jk text-[10px] font-bold text-[var(--ink-muted)]">{lbl}</div>
            <div className="font-mono-jk text-base font-extrabold">{out}</div>
            <CopyButton text={out} label="Copy" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <label htmlFor="px-rem-batch" className="block text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
            Batch CSS px → rem Converter
          </label>
          <textarea id="px-rem-batch" rows={5} value={cssSnippet} onChange={(e) => setCssSnippet(e.target.value)} className="jk-input font-mono-jk text-xs" />
        </div>
        <CodeOutputPanel title="Converted CSS (rem)" code={convertedCss} testId="px-rem-batch-out" />
      </div>
    </div>
  );
}

function ResponsiveFontPanel() {
  const { setStatusText } = useToolShell();
  const [mobileBase, setMobileBase] = useState(15);
  const [desktopBase, setDesktopBase] = useState(18);
  const [ratio, setRatio] = useState(1.25);

  const out = useMemo(() => calculateResponsiveFontScale(mobileBase, desktopBase, ratio), [mobileBase, desktopBase, ratio]);

  useEffect(() => {
    setStatusText(`Responsive scale (${mobileBase}px → ${desktopBase}px · ratio ${ratio})`);
  }, [mobileBase, desktopBase, ratio, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <NumInput label="Mobile Base (px)" value={mobileBase} onChange={setMobileBase} />
        <NumInput label="Desktop Base (px)" value={desktopBase} onChange={setDesktopBase} />
        <label className="block space-y-1">
          <span className="block text-xs font-bold">Scale Ratio</span>
          <select aria-label="Scale ratio" value={ratio} onChange={(e) => setRatio(parseFloat(e.target.value))} className="jk-select w-full">
            {TYPE_SCALE_RATIOS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="jk-surface p-4 overflow-x-auto">
        <table className="w-full text-left font-mono-jk text-xs border-collapse">
          <thead>
            <tr className="border-b-2 border-[var(--line)]">
              <th className="py-2 pr-3">Level</th>
              <th className="py-2 pr-3">Mobile</th>
              <th className="py-2 pr-3">Tablet</th>
              <th className="py-2 pr-3">Desktop</th>
              <th className="py-2 pr-3">Line Height</th>
            </tr>
          </thead>
          <tbody>
            {out.steps.map((s) => (
              <tr key={s.name} className="border-b border-[var(--bg-subtle)]">
                <td className="py-2 pr-3 font-extrabold uppercase">{s.name}</td>
                <td className="py-2 pr-3">{s.mobilePx}px</td>
                <td className="py-2 pr-3">{s.tabletPx}px</td>
                <td className="py-2 pr-3">{s.desktopPx}px</td>
                <td className="py-2 pr-3">{s.lineHeight}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <CodeOutputPanel title="Fluid CSS Variables" code={out.css} />
    </div>
  );
}

function TypeScalePanel() {
  const { setStatusText } = useToolShell();
  const [basePx, setBasePx] = useState(16);
  const [ratio, setRatio] = useState(1.25);
  const [stepsUp, setStepsUp] = useState(5);
  const [sample, setSample] = useState('The quick brown fox jumps over the lazy dog');

  const out = useMemo(() => calculateTypeScale(basePx, ratio, stepsUp, 2, 16), [basePx, ratio, stepsUp]);

  useEffect(() => {
    setStatusText(`Modular scale ${basePx}px × ${ratio}`);
  }, [basePx, ratio, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <NumInput label="Base Size (px)" value={basePx} onChange={setBasePx} />
        <label className="block space-y-1">
          <span className="block text-xs font-bold">Scale Ratio</span>
          <select aria-label="Type scale ratio" value={ratio} onChange={(e) => setRatio(parseFloat(e.target.value))} className="jk-select w-full">
            {TYPE_SCALE_RATIOS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </label>
        <NumInput label="Steps Above Base" value={stepsUp} onChange={setStepsUp} />
        <label className="block space-y-1">
          <span className="block text-xs font-bold">Specimen Copy</span>
          <input type="text" value={sample} onChange={(e) => setSample(e.target.value)} className="jk-input text-xs" />
        </label>
      </div>

      <div className="jk-surface p-4 space-y-2.5 overflow-hidden">
        {out.items.map((it) => (
          <div key={it.token} className="flex flex-wrap items-baseline gap-3 pb-2 border-b border-[var(--bg-subtle)]">
            <span className="font-mono-jk text-[11px] font-bold text-[var(--ink-muted)] w-32 shrink-0">
              {it.token} · {it.px}px
            </span>
            <span className="font-extrabold truncate" style={{ fontSize: `${Math.min(it.px, 64)}px`, lineHeight: 1.15 }}>
              {sample}
            </span>
          </div>
        ))}
      </div>

      <CodeOutputPanel title="Type Scale CSS Variables" code={out.css} />
    </div>
  );
}

function GoldenRatioPanel() {
  const { setStatusText } = useToolShell();
  const [value, setValue] = useState(1000);
  const [mode, setMode] = useState<'total' | 'major' | 'minor'>('total');

  const res = useMemo(() => calculateGoldenRatio(value, mode), [value, mode]);

  useEffect(() => {
    setStatusText(`φ = 1.618 · Major ${res.major} / Minor ${res.minor}`);
  }, [res, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <NumInput label="Input Dimension (px / unit)" value={value} onChange={setValue} />
        <label className="block space-y-1">
          <span className="block text-xs font-bold">Given Segment</span>
          <select aria-label="Golden ratio input mode" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="jk-select w-full">
            <option value="total">Total (A + B)</option>
            <option value="major">Major (A)</option>
            <option value="minor">Minor (B)</option>
          </select>
        </label>
      </div>

      <div className="jk-surface p-4 space-y-3" data-testid="m71-output">
        <div className="flex h-20 overflow-hidden" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
          <div className="bg-[var(--accent-primary)] text-[#111111] p-3 flex flex-col justify-center font-extrabold" style={{ width: `${res.majorPercent}%`, borderInlineEnd: '1px solid var(--line-strong)' }}>
            <span className="text-xs">Major A ({res.majorPercent}%)</span>
            <span className="font-mono-jk text-lg">{res.major}</span>
          </div>
          <div className="bg-[var(--accent-info)] text-[#111111] p-3 flex flex-col justify-center font-extrabold" style={{ width: `${res.minorPercent}%` }}>
            <span className="text-xs">Minor B ({res.minorPercent}%)</span>
            <span className="font-mono-jk text-lg">{res.minor}</span>
          </div>
        </div>
        <div className="font-mono-jk text-xs">
          Total: <strong>{res.total}</strong> · Harmonic Up: {res.sequenceUp.join(' → ')}
        </div>
      </div>
    </div>
  );
}

function GridCalculatorPanel() {
  const { setStatusText } = useToolShell();
  const [containerWidth, setContainerWidth] = useState(1200);
  const [columns, setColumns] = useState(12);
  const [gutter, setGutter] = useState(24);
  const [margin, setMargin] = useState(32);

  const res = useMemo(() => calculateGridLayout({ containerWidth, columns, gutter, margin }), [containerWidth, columns, gutter, margin]);

  useEffect(() => {
    setStatusText(`${columns} cols × ${res.columnWidth}px (${gutter}px gutter)`);
  }, [columns, res.columnWidth, gutter, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <NumInput label="Container Width (px)" value={containerWidth} onChange={setContainerWidth} />
        <NumInput label="Columns" value={columns} onChange={setColumns} />
        <NumInput label="Gutter (px)" value={gutter} onChange={setGutter} />
        <NumInput label="Outer Margin (px)" value={margin} onChange={setMargin} />
      </div>

      <div className="jk-surface p-4 space-y-3">
        <div className="font-mono-jk text-xs font-bold">
          Column Width: <strong>{res.columnWidth}px</strong> · Content Area: <strong>{res.contentWidth}px</strong>
        </div>
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(24, Math.max(1, columns))}, minmax(0, 1fr))` }}>
          {res.spans.map((s) => (
            <div key={s.cols} className="h-12 bg-[var(--accent-pink)] text-[#111111] grid place-items-center font-mono-jk text-[10px] font-extrabold" style={{ border: '1px solid var(--line-strong)', borderRadius: '4px' }}>
              {s.cols}
            </div>
          ))}
        </div>
      </div>

      <CodeOutputPanel title="CSS Grid Layout" code={res.css} />
    </div>
  );
}

function SpacingCalculatorPanel() {
  const { setStatusText } = useToolShell();
  const [baseUnit, setBaseUnit] = useState(4);
  const [progression, setProgression] = useState<'linear' | 'geometric' | 'fibonacci' | 'tailwind'>('tailwind');
  const [steps, setSteps] = useState(10);

  const out = useMemo(() => calculateSpacingScale(baseUnit, progression, steps, 16), [baseUnit, progression, steps]);

  useEffect(() => {
    setStatusText(`${out.items.length} spacing tokens (${baseUnit}px ${progression})`);
  }, [out.items.length, baseUnit, progression, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <NumInput label="Base Unit (px)" value={baseUnit} onChange={setBaseUnit} />
        <label className="block space-y-1">
          <span className="block text-xs font-bold">Progression</span>
          <select aria-label="Spacing progression" value={progression} onChange={(e) => setProgression(e.target.value as typeof progression)} className="jk-select w-full">
            <option value="tailwind">Utility Multipliers</option>
            <option value="linear">Linear</option>
            <option value="geometric">Geometric</option>
            <option value="fibonacci">Fibonacci</option>
          </select>
        </label>
        <NumInput label="Step Count" value={steps} onChange={setSteps} />
      </div>

      <div className="jk-surface p-4 space-y-2">
        {out.items.map((it) => (
          <div key={it.token} className="flex items-center gap-3 font-mono-jk text-xs">
            <span className="w-24 font-bold">--space-{it.token}</span>
            <span className="w-28 text-[var(--ink-muted)]">{it.px}px / {it.rem}rem</span>
            <div className="h-4 bg-[var(--accent-success)]" style={{ width: `${Math.min(it.px * 2, 320)}px`, border: '1px solid var(--line-strong)' }} />
          </div>
        ))}
      </div>

      <CodeOutputPanel title="Spacing CSS Custom Properties" code={out.css} />
    </div>
  );
}

function ViewportCalculatorPanel() {
  const { setStatusText } = useToolShell();
  const [vwWidth, setVwWidth] = useState(1440);
  const [vhHeight, setVhHeight] = useState(900);
  const [unitVal, setUnitVal] = useState(50);
  const [pxInput, setPxInput] = useState(320);

  const out = useMemo(() => calculateViewportUnits(vwWidth, vhHeight, unitVal, pxInput), [vwWidth, vhHeight, unitVal, pxInput]);

  useEffect(() => {
    setStatusText(`${unitVal}vw = ${out.vwToPx}px · ${pxInput}px = ${out.pxToVw}vw`);
  }, [unitVal, out.vwToPx, pxInput, out.pxToVw, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {[
            ['Mobile 375×812', 375, 812],
            ['Tablet 768×1024', 768, 1024],
            ['Laptop 1440×900', 1440, 900],
            ['Desktop 1920×1080', 1920, 1080]
          ].map(([lbl, w, h]) => (
            <button
              key={String(lbl)}
              type="button"
              onClick={() => {
                setVwWidth(Number(w));
                setVhHeight(Number(h));
              }}
              className="px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <NumInput label="Viewport Width (px)" value={vwWidth} onChange={setVwWidth} />
          <NumInput label="Viewport Height (px)" value={vhHeight} onChange={setVhHeight} />
          <NumInput label="Viewport Unit (vw/vh)" value={unitVal} onChange={setUnitVal} />
          <NumInput label="Pixel Value (px)" value={pxInput} onChange={setPxInput} />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono-jk text-xs" data-testid="m71-output">
        {[
          [`${unitVal}vw`, `${out.vwToPx}px`],
          [`${unitVal}vh`, `${out.vhToPx}px`],
          [`${unitVal}vmin / vmax`, `${out.vminToPx}px / ${out.vmaxToPx}px`],
          [`${pxInput}px in vw`, `${out.pxToVw}vw`],
          [`${pxInput}px in vh`, `${out.pxToVh}vh`]
        ].map(([k, v]) => (
          <div key={k} className="jk-surface p-3">
            <div className="text-[var(--ink-muted)] font-bold">{k}</div>
            <div className="text-base font-extrabold mt-0.5">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TypeLayoutSuite({ currentTool }: { currentTool: string }) {
  switch (currentTool) {
    case 'clamp-generator':
      return <ClampPanel />;
    case 'px-to-rem':
      return <PxToRemPanel />;
    case 'responsive-font-calculator':
      return <ResponsiveFontPanel />;
    case 'type-scale':
      return <TypeScalePanel />;
    case 'golden-ratio':
      return <GoldenRatioPanel />;
    case 'grid-calculator':
      return <GridCalculatorPanel />;
    case 'spacing-calculator':
      return <SpacingCalculatorPanel />;
    default:
      return <ViewportCalculatorPanel />;
  }
}
