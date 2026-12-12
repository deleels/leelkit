import { useEffect, useMemo, useState } from 'react';
import {
  generateBlobSvg,
  generateBorderRadiusCss,
  generateBoxShadowCss,
  generateCssButtonCode,
  generateGlassmorphismCss,
  generateNeoBrutalismCss,
  generateNeumorphismCss,
  generateTextShadowCss,
  sanitizeSvg,
  type BorderRadiusConfig,
  type ShadowLayer,
  type TextShadowLayer
} from '../../engines/color-css-svg';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  ActionButton,
  CodeOutputPanel,
  ColorPickerField,
  SliderField,
  downloadBlob,
  downloadTextFile,
  rasterizeSvgToPngBlob
} from './m7-1-shared';

function BorderRadiusPanel() {
  const { setStatusText } = useToolShell();
  const [cfg, setCfg] = useState<BorderRadiusConfig>({
    mode: 'fancy-8',
    tlx: 36,
    trx: 64,
    brx: 48,
    blx: 52,
    tly: 58,
    try: 34,
    bry: 66,
    bly: 42,
    unit: 'px'
  });

  const result = useMemo(() => generateBorderRadiusCss(cfg), [cfg]);

  useEffect(() => {
    setStatusText(`border-radius: ${result.value}`);
  }, [result.value, setStatusText]);

  const setNum = (key: keyof BorderRadiusConfig, val: number) =>
    setCfg((prev) => ({ ...prev, [key]: val }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              aria-label="Border radius mode"
              value={cfg.mode}
              onChange={(e) => setCfg((p) => ({ ...p, mode: e.target.value as 'fancy-8' | 'corners-4' }))}
              className="jk-select text-xs"
            >
              <option value="fancy-8">8-Point Fancy Corners (%)</option>
              <option value="corners-4">4-Corner Standard</option>
            </select>
            {cfg.mode === 'corners-4' && (
              <select
                aria-label="Unit"
                value={cfg.unit}
                onChange={(e) => setCfg((p) => ({ ...p, unit: e.target.value as '%' | 'px' | 'rem' }))}
                className="jk-select text-xs"
              >
                <option value="px">px</option>
                <option value="rem">rem</option>
                <option value="%">%</option>
              </select>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SliderField label="Top Left X" value={cfg.tlx} min={0} max={100} onChange={(v) => setNum('tlx', v)} />
            <SliderField label="Top Right X" value={cfg.trx} min={0} max={100} onChange={(v) => setNum('trx', v)} />
            <SliderField label="Bottom Right X" value={cfg.brx} min={0} max={100} onChange={(v) => setNum('brx', v)} />
            <SliderField label="Bottom Left X" value={cfg.blx} min={0} max={100} onChange={(v) => setNum('blx', v)} />
            {cfg.mode === 'fancy-8' && (
              <>
                <SliderField label="Top Left Y" value={cfg.tly} min={0} max={100} onChange={(v) => setNum('tly', v)} />
                <SliderField label="Top Right Y" value={cfg.try} min={0} max={100} onChange={(v) => setNum('try', v)} />
                <SliderField label="Bottom Right Y" value={cfg.bry} min={0} max={100} onChange={(v) => setNum('bry', v)} />
                <SliderField label="Bottom Left Y" value={cfg.bly} min={0} max={100} onChange={(v) => setNum('bly', v)} />
              </>
            )}
          </div>
        </div>

        <div className="jk-surface p-6 grid place-items-center min-h-[260px]">
          <div
            data-testid="border-radius-preview"
            className="w-48 h-48 grid place-items-center font-extrabold text-sm text-[#111111]"
            style={{
              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-pink))',
              border: '3px solid #111111',
              borderRadius: result.value
            }}
          >
            Preview
          </div>
        </div>
      </div>

      <CodeOutputPanel title="Border Radius CSS" code={result.css} />
    </div>
  );
}

function BoxShadowPanel() {
  const { setStatusText } = useToolShell();
  const [layers, setLayers] = useState<ShadowLayer[]>([
    { x: 0, y: 10, blur: 24, spread: -4, color: '#111111', opacity: 0.2, inset: false },
    { x: 4, y: 4, blur: 0, spread: 0, color: '#5b7cfa', opacity: 0.9, inset: false }
  ]);
  const [boxHex, setBoxHex] = useState('#ffffff');

  const out = useMemo(() => generateBoxShadowCss(layers), [layers]);

  useEffect(() => {
    setStatusText(`Box shadow with ${layers.length} layer(s)`);
  }, [layers.length, setStatusText]);

  const updateLayer = (idx: number, patch: Partial<ShadowLayer>) => {
    setLayers((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ColorPickerField label="Card Surface" value={boxHex} onChange={setBoxHex} />
            <button
              type="button"
              onClick={() =>
                setLayers((prev) => [
                  ...prev,
                  { x: 0, y: 8, blur: 16, spread: 0, color: '#111111', opacity: 0.15, inset: false }
                ])
              }
              className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              + Add Layer
            </button>
          </div>
          {layers.map((layer, idx) => (
            <div key={idx} className="p-3 bg-[var(--bg-subtle)] space-y-2" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="flex items-center justify-between">
                <span className="font-mono-jk text-xs font-extrabold">Layer {idx + 1}</span>
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={layer.inset} onChange={(e) => updateLayer(idx, { inset: e.target.checked })} />
                    Inset
                  </label>
                  {layers.length > 1 && (
                    <button type="button" onClick={() => setLayers((p) => p.filter((_, i) => i !== idx))} className="text-xs font-bold text-[var(--danger-text)] cursor-pointer">
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <SliderField label="Offset X" value={layer.x} min={-60} max={60} unit="px" onChange={(v) => updateLayer(idx, { x: v })} />
                <SliderField label="Offset Y" value={layer.y} min={-60} max={60} unit="px" onChange={(v) => updateLayer(idx, { y: v })} />
                <SliderField label="Blur" value={layer.blur} min={0} max={100} unit="px" onChange={(v) => updateLayer(idx, { blur: v })} />
                <SliderField label="Spread" value={layer.spread} min={-40} max={60} unit="px" onChange={(v) => updateLayer(idx, { spread: v })} />
                <ColorPickerField label="Shadow Color" value={layer.color} onChange={(v) => updateLayer(idx, { color: v })} />
                <SliderField label="Opacity" value={layer.opacity} min={0} max={1} step={0.05} onChange={(v) => updateLayer(idx, { opacity: v })} />
              </div>
            </div>
          ))}
        </div>

        <div className="jk-surface p-8 grid place-items-center min-h-[260px] bg-[var(--bg-subtle)]">
          <div
            className="w-52 h-36 grid place-items-center font-extrabold text-sm text-[#111111]"
            style={{ backgroundColor: boxHex, boxShadow: out.value, borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)' }}
          >
            Shadow Card
          </div>
        </div>
      </div>

      <CodeOutputPanel title="Box Shadow CSS" code={out.css} />
    </div>
  );
}

function TextShadowPanel() {
  const { setStatusText } = useToolShell();
  const [text, setText] = useState('LEELKIT');
  const [textColor, setTextColor] = useState('#111111');
  const [layers, setLayers] = useState<TextShadowLayer[]>([
    { x: 3, y: 3, blur: 0, color: '#ffd84d', opacity: 1 },
    { x: 6, y: 6, blur: 0, color: '#ff5c8a', opacity: 0.9 }
  ]);

  const out = useMemo(() => generateTextShadowCss(layers), [layers]);

  useEffect(() => {
    setStatusText(`text-shadow with ${layers.length} layer(s)`);
  }, [layers.length, setStatusText]);

  const updateLayer = (idx: number, patch: Partial<TextShadowLayer>) => {
    setLayers((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3 items-end">
            <label className="block space-y-1">
              <span className="block text-xs font-bold">Preview Text</span>
              <input type="text" value={text} onChange={(e) => setText(e.target.value)} className="jk-input" />
            </label>
            <ColorPickerField label="Text Color" value={textColor} onChange={setTextColor} />
          </div>
          {layers.map((layer, idx) => (
            <div key={idx} className="p-3 bg-[var(--bg-subtle)] grid grid-cols-2 gap-2" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <SliderField label={`L${idx + 1} X`} value={layer.x} min={-30} max={30} unit="px" onChange={(v) => updateLayer(idx, { x: v })} />
              <SliderField label={`L${idx + 1} Y`} value={layer.y} min={-30} max={30} unit="px" onChange={(v) => updateLayer(idx, { y: v })} />
              <SliderField label="Blur" value={layer.blur} min={0} max={40} unit="px" onChange={(v) => updateLayer(idx, { blur: v })} />
              <ColorPickerField label="Color" value={layer.color} onChange={(v) => updateLayer(idx, { color: v })} />
            </div>
          ))}
        </div>

        <div className="jk-surface p-8 grid place-items-center min-h-[240px]">
          <div className="text-4xl sm:text-5xl font-extrabold tracking-tight" style={{ color: textColor, textShadow: out.value }}>
            {text || 'TEXT'}
          </div>
        </div>
      </div>

      <CodeOutputPanel title="Text Shadow CSS" code={out.css} />
    </div>
  );
}

function GlassmorphismPanel() {
  const { setStatusText } = useToolShell();
  const [tintHex, setTintHex] = useState('#ffffff');
  const [opacity, setOpacity] = useState(0.28);
  const [blur, setBlur] = useState(14);
  const [saturation, setSaturation] = useState(160);
  const [borderOpacity, setBorderOpacity] = useState(0.45);
  const [radius, setRadius] = useState(16);

  const css = useMemo(
    () => generateGlassmorphismCss({ tintHex, opacity, blur, saturation, borderOpacity, radius }),
    [tintHex, opacity, blur, saturation, borderOpacity, radius]
  );

  useEffect(() => {
    setStatusText(`Frosted glass · blur(${blur}px) saturate(${saturation}%)`);
  }, [blur, saturation, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <ColorPickerField label="Glass Tint" value={tintHex} onChange={setTintHex} />
          <SliderField label="Tint Opacity" value={opacity} min={0.05} max={0.9} step={0.02} onChange={setOpacity} />
          <SliderField label="Backdrop Blur" value={blur} min={0} max={40} unit="px" onChange={setBlur} />
          <SliderField label="Backdrop Saturation" value={saturation} min={100} max={250} unit="%" onChange={setSaturation} />
          <SliderField label="Border Opacity" value={borderOpacity} min={0} max={1} step={0.05} onChange={setBorderOpacity} />
          <SliderField label="Corner Radius" value={radius} min={0} max={40} unit="px" onChange={setRadius} />
        </div>

        <div
          className="p-8 grid place-items-center min-h-[260px]"
          style={{
            background: 'linear-gradient(135deg, #5b7cfa 0%, #ff5c8a 50%, #ffd84d 100%)',
            border: 'var(--border)',
            borderRadius: 'var(--radius-md)'
          }}
        >
          <div
            className="w-64 p-5 text-[#111111]"
            style={{
              background: `rgba(255, 255, 255, ${opacity})`,
              backdropFilter: `blur(${blur}px) saturate(${saturation}%)`,
              border: `1px solid rgba(255, 255, 255, ${borderOpacity})`,
              borderRadius: `${radius}px`,
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.16)'
            }}
          >
            <div className="text-base font-extrabold">Frosted Card</div>
            <p className="text-xs font-semibold mt-1 mb-0">Pure CSS backdrop-filter glassmorphism.</p>
          </div>
        </div>
      </div>

      <CodeOutputPanel title="Glassmorphism CSS" code={css} />
    </div>
  );
}

function NeumorphismPanel() {
  const { setStatusText } = useToolShell();
  const [bgHex, setBgHex] = useState('#e0e5ec');
  const [distance, setDistance] = useState(10);
  const [blur, setBlur] = useState(20);
  const [intensity, setIntensity] = useState(0.15);
  const [radius, setRadius] = useState(20);
  const [shape, setShape] = useState<'flat' | 'concave' | 'convex' | 'pressed'>('flat');

  const out = useMemo(
    () => generateNeumorphismCss({ bgHex, distance, blur, intensity, radius, shape }),
    [bgHex, distance, blur, intensity, radius, shape]
  );

  useEffect(() => {
    setStatusText(`Neumorphism ${shape} surface (${bgHex})`);
  }, [shape, bgHex, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <ColorPickerField label="Surface Base Color" value={bgHex} onChange={setBgHex} />
          <label className="block space-y-1">
            <span className="block text-xs font-bold">Surface Shape</span>
            <select aria-label="Neumorphism shape" value={shape} onChange={(e) => setShape(e.target.value as typeof shape)} className="jk-select w-full">
              <option value="flat">Flat</option>
              <option value="concave">Concave</option>
              <option value="convex">Convex</option>
              <option value="pressed">Pressed (Inset)</option>
            </select>
          </label>
          <SliderField label="Distance" value={distance} min={2} max={36} unit="px" onChange={setDistance} />
          <SliderField label="Blur" value={blur} min={4} max={72} unit="px" onChange={setBlur} />
          <SliderField label="Intensity" value={intensity} min={0.05} max={0.35} step={0.01} onChange={setIntensity} />
          <SliderField label="Radius" value={radius} min={0} max={60} unit="px" onChange={setRadius} />
        </div>

        <div className="p-8 grid place-items-center min-h-[260px]" style={{ backgroundColor: bgHex, border: 'var(--border)', borderRadius: 'var(--radius-md)' }}>
          <div className="w-44 h-44 grid place-items-center font-extrabold text-sm text-[#111111]" style={{ background: out.background, boxShadow: out.boxShadow, borderRadius: `${radius}px` }}>
            Soft UI
          </div>
        </div>
      </div>

      <CodeOutputPanel title="Neumorphism CSS" code={out.css} />
    </div>
  );
}

function NeoBrutalismPanel() {
  const { setStatusText } = useToolShell();
  const [bgHex, setBgHex] = useState('#ffd84d');
  const [inkHex, setInkHex] = useState('#111111');
  const [borderWidth, setBorderWidth] = useState(3);
  const [offsetX, setOffsetX] = useState(6);
  const [offsetY, setOffsetY] = useState(6);
  const [radius, setRadius] = useState(8);
  const [hoverLift, setHoverLift] = useState(true);

  const css = useMemo(
    () => generateNeoBrutalismCss({ bgHex, inkHex, borderWidth, offsetX, offsetY, radius, hoverLift }),
    [bgHex, inkHex, borderWidth, offsetX, offsetY, radius, hoverLift]
  );

  useEffect(() => {
    setStatusText(`Neo-Brutalism ${borderWidth}px border · ${offsetX}x${offsetY}px shadow`);
  }, [borderWidth, offsetX, offsetY, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <ColorPickerField label="Fill Color" value={bgHex} onChange={setBgHex} />
            <ColorPickerField label="Ink / Border" value={inkHex} onChange={setInkHex} />
          </div>
          <SliderField label="Border Width" value={borderWidth} min={1} max={8} unit="px" onChange={setBorderWidth} />
          <SliderField label="Shadow Offset X" value={offsetX} min={0} max={20} unit="px" onChange={setOffsetX} />
          <SliderField label="Shadow Offset Y" value={offsetY} min={0} max={20} unit="px" onChange={setOffsetY} />
          <SliderField label="Corner Radius" value={radius} min={0} max={24} unit="px" onChange={setRadius} />
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={hoverLift} onChange={(e) => setHoverLift(e.target.checked)} />
            Include tactile hover & press states
          </label>
        </div>

        <div className="jk-surface p-8 grid place-items-center min-h-[240px] bg-[var(--bg-subtle)]">
          <div
            className="p-5 w-64"
            style={{
              backgroundColor: bgHex,
              color: inkHex,
              border: `${borderWidth}px solid ${inkHex}`,
              borderRadius: `${radius}px`,
              boxShadow: `${offsetX}px ${offsetY}px 0 ${inkHex}`
            }}
          >
            <div className="text-base font-extrabold uppercase">Hard Offset Card</div>
            <p className="text-xs font-bold mt-1 mb-0">Crisp ink stroke and zero blur.</p>
          </div>
        </div>
      </div>

      <CodeOutputPanel title="Neo-Brutalism CSS" code={css} />
    </div>
  );
}

function CssButtonPanel() {
  const { setStatusText } = useToolShell();
  const [label, setLabel] = useState('Launch Tool');
  const [bgHex, setBgHex] = useState('#ffd84d');
  const [bgEndHex, setBgEndHex] = useState('#ff5c8a');
  const [useGradient, setUseGradient] = useState(false);
  const [textHex, setTextHex] = useState('#111111');
  const [borderHex, setBorderHex] = useState('#111111');
  const [radius, setRadius] = useState(8);
  const [paddingX, setPaddingX] = useState(20);
  const [paddingY, setPaddingY] = useState(12);

  const code = useMemo(
    () =>
      generateCssButtonCode({
        label,
        bgHex,
        bgEndHex,
        useGradient,
        textHex,
        borderHex,
        borderWidth: 2,
        radius,
        paddingX,
        paddingY,
        fontSize: 15,
        fontWeight: 800,
        shadowX: 4,
        shadowY: 4,
        shadowBlur: 0
      }),
    [label, bgHex, bgEndHex, useGradient, textHex, borderHex, radius, paddingX, paddingY]
  );

  useEffect(() => {
    setStatusText(`Button "${label}" · ${paddingY}px ${paddingX}px`);
  }, [label, paddingX, paddingY, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <label className="block space-y-1">
            <span className="block text-xs font-bold">Button Label</span>
            <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} className="jk-input" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <ColorPickerField label="Background" value={bgHex} onChange={setBgHex} />
            <ColorPickerField label="Text Color" value={textHex} onChange={setTextHex} />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={useGradient} onChange={(e) => setUseGradient(e.target.checked)} />
            Gradient fill
          </label>
          {useGradient && <ColorPickerField label="Gradient End" value={bgEndHex} onChange={setBgEndHex} />}
          <ColorPickerField label="Border / Shadow Color" value={borderHex} onChange={setBorderHex} />
          <SliderField label="Padding X" value={paddingX} min={8} max={48} unit="px" onChange={setPaddingX} />
          <SliderField label="Padding Y" value={paddingY} min={4} max={28} unit="px" onChange={setPaddingY} />
          <SliderField label="Radius" value={radius} min={0} max={32} unit="px" onChange={setRadius} />
        </div>

        <div className="jk-surface p-8 grid place-items-center min-h-[240px]">
          <button
            type="button"
            style={{
              padding: `${paddingY}px ${paddingX}px`,
              fontSize: '15px',
              fontWeight: 800,
              color: textHex,
              background: useGradient ? `linear-gradient(135deg, ${bgHex}, ${bgEndHex})` : bgHex,
              border: `2px solid ${borderHex}`,
              borderRadius: `${radius}px`,
              boxShadow: `4px 4px 0 ${borderHex}`,
              cursor: 'pointer'
            }}
          >
            {label}
          </button>
        </div>
      </div>

      <CodeOutputPanel title="Button HTML + CSS" code={`${code.html}\n\n${code.css}`} />
    </div>
  );
}

function BlobGeneratorPanel() {
  const { setStatusText } = useToolShell();
  const [points, setPoints] = useState(7);
  const [contrast, setContrast] = useState(0.45);
  const [seed, setSeed] = useState(42);
  const [fillHex, setFillHex] = useState('#5b7cfa');
  const [endHex, setEndHex] = useState('#ff5c8a');
  const [useGradient, setUseGradient] = useState(true);

  const blob = useMemo(
    () => generateBlobSvg({ points, contrast, seed, fillHex, endHex, useGradient, size: 320 }),
    [points, contrast, seed, fillHex, endHex, useGradient]
  );

  const safeSvg = useMemo(() => sanitizeSvg(blob.svg), [blob.svg]);

  useEffect(() => {
    setStatusText(`Blob seed #${seed} · ${points} control vertices`);
  }, [seed, points, setStatusText]);

  const handlePng = async () => {
    const png = await rasterizeSvgToPngBlob(safeSvg, 640, 640);
    downloadBlob(`blob-${seed}.png`, png);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <SliderField label="Vertices" value={points} min={3} max={16} onChange={setPoints} />
          <SliderField label="Organic Contrast" value={contrast} min={0.05} max={0.85} step={0.05} onChange={setContrast} />
          <div className="grid grid-cols-2 gap-2">
            <ColorPickerField label="Start Color" value={fillHex} onChange={setFillHex} />
            <ColorPickerField label="End Color" value={endHex} onChange={setEndHex} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={useGradient} onChange={(e) => setUseGradient(e.target.checked)} />
              Gradient fill
            </label>
            <button
              type="button"
              onClick={() => setSeed((s) => s + 17)}
              className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Randomize Shape
            </button>
          </div>
        </div>

        <div className="jk-surface p-6 grid place-items-center min-h-[260px]">
          <div className="w-56 h-56" dangerouslySetInnerHTML={{ __html: safeSvg }} />
        </div>
      </div>

      <CodeOutputPanel
        title="SVG + CSS Clip-Path"
        code={`${blob.svg}\n\n/* CSS */\n${blob.cssClipPath}`}
        extraActions={
          <>
            <ActionButton label="Download SVG" onClick={() => downloadTextFile(`blob-${seed}.svg`, safeSvg, 'image/svg+xml')} />
            <ActionButton label="Export PNG" accent="var(--accent-success)" onClick={() => void handlePng()} />
          </>
        }
      />
    </div>
  );
}

export function CssGeneratorsSuite({ currentTool }: { currentTool: string }) {
  switch (currentTool) {
    case 'border-radius':
      return <BorderRadiusPanel />;
    case 'css-shadow':
      return <BoxShadowPanel />;
    case 'text-shadow-generator':
      return <TextShadowPanel />;
    case 'glassmorphism-generator':
      return <GlassmorphismPanel />;
    case 'neumorphism-generator':
      return <NeumorphismPanel />;
    case 'neo-brutalism-generator':
      return <NeoBrutalismPanel />;
    case 'css-button-generator':
      return <CssButtonPanel />;
    default:
      return <BlobGeneratorPanel />;
  }
}
