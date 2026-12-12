import { useEffect, useMemo, useState } from 'react';
import {
  evaluateWcagContrast,
  formatCmyk,
  formatHex,
  formatHsl,
  formatHsv,
  formatOklch,
  formatRgb,
  generateHarmonyPalette,
  mixColors,
  parseColor,
  simulateColorBlindness,
  type ColorBlindnessType,
  type HarmonyType
} from '../../engines/color-css-svg';
import { useToolShell } from '../../components/shell/ToolShell';
import { ActionButton, CodeOutputPanel, ColorPickerField, CopyButton, SliderField, downloadTextFile } from './m7-1-shared';

const CVD_TYPES: ReadonlyArray<{ id: ColorBlindnessType; label: string; desc: string }> = [
  { id: 'normal', label: 'Normal Vision', desc: 'Original trichromatic sRGB appearance' },
  { id: 'protanopia', label: 'Protanopia', desc: 'Red-blind (L-cone absent, Viénot 1999)' },
  { id: 'deuteranopia', label: 'Deuteranopia', desc: 'Green-blind (M-cone absent, Viénot 1999)' },
  { id: 'tritanopia', label: 'Tritanopia', desc: 'Blue-blind (S-cone absent, Brettel 1997)' },
  { id: 'achromatopsia', label: 'Achromatopsia', desc: 'Complete monochromacy (Rec. 709 luminance)' },
  { id: 'protanomaly', label: 'Protanomaly', desc: 'Reduced red sensitivity (60% severity)' },
  { id: 'deuteranomaly', label: 'Deuteranomaly', desc: 'Reduced green sensitivity (60% severity)' },
  { id: 'tritanomaly', label: 'Tritanomaly', desc: 'Reduced blue sensitivity (60% severity)' }
];

const HARMONY_OPTIONS: ReadonlyArray<{ id: HarmonyType; label: string }> = [
  { id: 'analogous', label: 'Analogous' },
  { id: 'complementary', label: 'Complementary' },
  { id: 'split-complementary', label: 'Split Complementary' },
  { id: 'triadic', label: 'Triadic' },
  { id: 'tetradic', label: 'Tetradic' },
  { id: 'square', label: 'Square' },
  { id: 'monochromatic', label: 'Monochromatic' },
  { id: 'shades-tints', label: 'Shades & Tints' }
];

function ColorToolsPanel() {
  const { setStatusText } = useToolShell();
  const [input, setInput] = useState('#5b7cfa');
  const [mixInput, setMixInput] = useState('#ffd84d');
  const [mixRatio, setMixRatio] = useState(50);
  const [mixSpace, setMixSpace] = useState<'oklch' | 'srgb'>('oklch');

  const parsed = useMemo(() => parseColor(input), [input]);
  const parsedMix = useMemo(() => parseColor(mixInput), [mixInput]);

  const formats = useMemo(() => {
    if (!parsed) return null;
    return {
      hex: formatHex(parsed, parsed.a < 0.999),
      rgb: formatRgb(parsed),
      hsl: formatHsl(parsed),
      hsv: formatHsv(parsed),
      oklch: formatOklch(parsed),
      cmyk: formatCmyk(parsed)
    };
  }, [parsed]);

  const mixed = useMemo(() => {
    if (!parsed || !parsedMix) return null;
    const out = mixColors(parsed, parsedMix, mixRatio / 100, mixSpace);
    return { hex: formatHex(out), oklch: formatOklch(out), rgb: formatRgb(out) };
  }, [parsed, parsedMix, mixRatio, mixSpace]);

  useEffect(() => {
    setStatusText(formats ? `Parsed ${formats.hex} · ${formats.oklch}` : 'Enter Hex, RGB, HSL, HSV, OKLCH, or CMYK');
  }, [formats, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-3">
          <ColorPickerField label="Color Input (Hex / RGB / HSL / OKLCH / CMYK)" value={input} onChange={setInput} />
          <div className="flex flex-wrap gap-2">
            {['#5b7cfa', 'oklch(72% 0.19 150)', 'hsl(340, 100%, 68%)', 'cmyk(0%, 20%, 80%, 0%)'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setInput(preset)}
                className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {preset}
              </button>
            ))}
          </div>
          <div
            className="h-24 flex items-end p-3 font-mono-jk text-xs font-extrabold"
            style={{
              backgroundColor: formats ? formats.rgb : 'transparent',
              border: 'var(--border)',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            <span className="px-2 py-0.5 bg-[var(--surface)] text-[var(--ink)]" style={{ border: 'var(--border)' }}>
              {formats ? formats.hex : 'Invalid color'}
            </span>
          </div>
        </div>

        <div className="jk-surface p-4 space-y-2.5" data-testid="m71-output">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">Converted Spaces</h2>
          {formats ? (
            <div className="space-y-2">
              {(Object.entries(formats) as Array<[string, string]>).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-2 p-2 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                  <div className="min-w-0">
                    <span className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)] mr-2">{k}</span>
                    <span className="font-mono-jk text-xs font-bold break-all">{v}</span>
                  </div>
                  <CopyButton text={v} label="Copy" />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--danger-text)] font-bold">Unrecognized color syntax.</p>
          )}
        </div>
      </div>

      <div className="jk-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">Color Mixer</h2>
          <select aria-label="Mix color space" value={mixSpace} onChange={(e) => setMixSpace(e.target.value as 'oklch' | 'srgb')} className="jk-select text-xs">
            <option value="oklch">Perceptual OKLCH</option>
            <option value="srgb">Linear / sRGB</option>
          </select>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <ColorPickerField label="Mix With Color" value={mixInput} onChange={setMixInput} />
          <SliderField label="Mix Ratio" value={mixRatio} min={0} max={100} unit="%" onChange={setMixRatio} />
          {mixed && (
            <div className="p-2.5 flex items-center justify-between gap-2" style={{ backgroundColor: mixed.hex, border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <span className="px-2 py-0.5 bg-[var(--surface)] text-[var(--ink)] font-mono-jk text-xs font-bold" style={{ border: 'var(--border)' }}>
                {mixed.hex}
              </span>
              <CopyButton text={mixed.hex} label="Copy" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ContrastCheckerPanel() {
  const { setStatusText } = useToolShell();
  const [fg, setFg] = useState('#111111');
  const [bg, setBg] = useState('#ffd84d');

  const fgColor = useMemo(() => parseColor(fg) ?? { r: 17, g: 17, b: 17, a: 1 }, [fg]);
  const bgColor = useMemo(() => parseColor(bg) ?? { r: 255, g: 216, b: 77, a: 1 }, [bg]);
  const report = useMemo(() => evaluateWcagContrast(fgColor, bgColor, 4.5), [fgColor, bgColor]);

  useEffect(() => {
    setStatusText(`Contrast ${report.ratio}:1 · Grade: ${report.grade}`);
  }, [report, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-3">
          <ColorPickerField label="Foreground (Text)" value={fg} onChange={setFg} />
          <ColorPickerField label="Background" value={bg} onChange={setBg} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setFg(bg);
                setBg(fg);
              }}
              className="px-3 py-1.5 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Swap Colors
            </button>
            {report.suggestedFgHex && !report.aaNormal && (
              <button
                type="button"
                onClick={() => setFg(report.suggestedFgHex!)}
                className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Auto-Fix Text ({report.suggestedFgHex})
              </button>
            )}
            {report.suggestedBgHex && !report.aaNormal && (
              <button
                type="button"
                onClick={() => setBg(report.suggestedBgHex!)}
                className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Auto-Fix Background ({report.suggestedBgHex})
              </button>
            )}
          </div>
        </div>

        <div className="jk-surface p-4 space-y-3" data-testid="m71-output">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono-jk text-xs text-[var(--ink-muted)] font-bold uppercase">WCAG 2.1 Ratio</div>
              <div className="text-3xl font-extrabold">{report.ratio}:1</div>
            </div>
            <span
              className="jk-pill"
              style={{
                backgroundColor: report.aaNormal ? 'var(--accent-success)' : report.aaLarge ? 'var(--accent-primary)' : 'var(--accent-danger)',
                color: '#111111'
              }}
            >
              {report.grade}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono-jk text-xs">
            {[
              ['AA Normal (4.5:1)', report.aaNormal],
              ['AAA Normal (7.0:1)', report.aaaNormal],
              ['AA Large (3.0:1)', report.aaLarge],
              ['UI / Icons (3.0:1)', report.aaUi]
            ].map(([label, pass]) => (
              <div
                key={String(label)}
                className="p-2 flex items-center justify-between"
                style={{
                  backgroundColor: pass ? 'rgba(110, 231, 183, 0.28)' : 'rgba(255, 107, 94, 0.25)',
                  border: 'var(--border)',
                  borderRadius: 'var(--radius-sm)'
                }}
              >
                <span className="font-bold">{label}</span>
                <span className="font-extrabold">{pass ? 'PASS' : 'FAIL'}</span>
              </div>
            ))}
          </div>

          <div
            className="p-4 space-y-1"
            style={{
              backgroundColor: formatRgb(bgColor),
              color: formatRgb(fgColor),
              border: 'var(--border)',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            <div className="text-lg font-extrabold">Large Heading Preview (18pt Bold)</div>
            <p className="text-sm m-0">Body copy specimen checking readability at normal font sizes against the chosen surface.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ColorBlindnessPanel() {
  const { setStatusText } = useToolShell();
  const [primary, setPrimary] = useState('#ff5c8a');
  const [secondary, setSecondary] = useState('#5b7cfa');
  const [accent, setAccent] = useState('#6ee7b7');
  const [selected, setSelected] = useState<ColorBlindnessType>('deuteranopia');

  const baseColors = useMemo(
    () => [
      parseColor(primary) ?? { r: 255, g: 92, b: 138, a: 1 },
      parseColor(secondary) ?? { r: 91, g: 124, b: 250, a: 1 },
      parseColor(accent) ?? { r: 110, g: 231, b: 183, a: 1 }
    ],
    [primary, secondary, accent]
  );

  useEffect(() => {
    setStatusText(`Simulating ${selected} via Brettel / Viénot linear sRGB model`);
  }, [selected, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <ColorPickerField label="Swatch 1" value={primary} onChange={setPrimary} />
        <ColorPickerField label="Swatch 2" value={secondary} onChange={setSecondary} />
        <ColorPickerField label="Swatch 3" value={accent} onChange={setAccent} />
        <label className="block space-y-1">
          <span className="block text-xs font-bold">Highlight Mode</span>
          <select aria-label="Simulation mode" value={selected} onChange={(e) => setSelected(e.target.value as ColorBlindnessType)} className="jk-select w-full">
            {CVD_TYPES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" data-testid="m71-output">
        {CVD_TYPES.map((t) => {
          const sims = baseColors.map((c) => formatHex(simulateColorBlindness(c, t.id)));
          return (
            <div
              key={t.id}
              className="jk-surface p-3 space-y-2"
              style={{ outline: t.id === selected ? '3px solid var(--accent-blue)' : 'none' }}
            >
              <div>
                <div className="text-sm font-extrabold">{t.label}</div>
                <div className="text-[11px] text-[var(--ink-muted)]">{t.desc}</div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {sims.map((hex, i) => (
                  <div key={`${t.id}-${i}`} className="space-y-1">
                    <div className="h-12" style={{ backgroundColor: hex, border: 'var(--border)', borderRadius: 'var(--radius-sm)' }} />
                    <div className="font-mono-jk text-[10px] font-bold text-center">{hex}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PaletteGeneratorPanel() {
  const { setStatusText } = useToolShell();
  const [baseHex, setBaseHex] = useState('#5b7cfa');
  const [harmony, setHarmony] = useState<HarmonyType>('triadic');

  const swatches = useMemo(() => generateHarmonyPalette(baseHex, harmony), [baseHex, harmony]);
  const cssVars = useMemo(
    () => [':root {', ...swatches.map((s, i) => `  --palette-${i + 1}: ${s.hex}; /* ${s.label} */`), '}'].join('\n'),
    [swatches]
  );

  const svgExport = useMemo(() => {
    const w = swatches.length * 140;
    const rects = swatches
      .map(
        (s, i) =>
          `<rect x="${i * 140}" y="0" width="140" height="160" fill="${s.hex}"/><text x="${i * 140 + 12}" y="142" fill="${s.textHex}" font-family="monospace" font-size="14" font-weight="bold">${s.hex}</text>`
      )
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 160" width="${w}" height="160">${rects}</svg>`;
  }, [swatches]);

  useEffect(() => {
    setStatusText(`Generated ${swatches.length} ${harmony} swatches from ${baseHex}`);
  }, [swatches.length, harmony, baseHex, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
        <ColorPickerField label="Base Color" value={baseHex} onChange={setBaseHex} />
        <label className="block space-y-1">
          <span className="block text-xs font-bold">Harmony Rule</span>
          <select aria-label="Harmony rule" value={harmony} onChange={(e) => setHarmony(e.target.value as HarmonyType)} className="jk-select w-full">
            {HARMONY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
        {swatches.map((s) => (
          <div key={`${s.label}-${s.hex}`} className="jk-surface overflow-hidden">
            <div className="h-24 p-2 flex items-end justify-between" style={{ backgroundColor: s.hex, color: s.textHex }}>
              <span className="text-xs font-extrabold">{s.label}</span>
              <span className="font-mono-jk text-xs font-bold">{s.hex}</span>
            </div>
            <div className="p-2 space-y-1 font-mono-jk text-[10px]">
              <div className="truncate">{s.oklch}</div>
              <CopyButton text={s.hex} label="Copy Hex" />
            </div>
          </div>
        ))}
      </div>

      <CodeOutputPanel
        title="CSS Custom Properties"
        code={cssVars}
        extraActions={<ActionButton label="Export SVG" onClick={() => downloadTextFile('palette.svg', svgExport, 'image/svg+xml')} />}
      />
    </div>
  );
}

export function ColorScienceSuite({ currentTool }: { currentTool: string }) {
  switch (currentTool) {
    case 'contrast-checker':
      return <ContrastCheckerPanel />;
    case 'color-blindness-simulator':
      return <ColorBlindnessPanel />;
    case 'palette-generator':
      return <PaletteGeneratorPanel />;
    default:
      return <ColorToolsPanel />;
  }
}
