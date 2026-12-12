import { useEffect, useMemo, useRef, useState } from 'react';
import {
  generateCssNoise,
  generateCssPattern,
  generateGradientCss,
  generateLayeredBackgroundCss,
  generateMeshGradient,
  generateNoiseBitmap,
  generateSvgPattern,
  sanitizeSvg,
  type CssPatternKind,
  type GradientStop,
  type MeshNode,
  type SvgPatternKind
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

function exportCanvasToPng(drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, filename: string, w = 800, h = 600): void {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  drawFn(ctx, w, h);
  canvas.toBlob((blob) => {
    if (blob) downloadBlob(filename, blob);
  }, 'image/png');
}

function GradientPanel() {
  const { setStatusText } = useToolShell();
  const [type, setType] = useState<'linear' | 'radial' | 'conic'>('linear');
  const [angle, setAngle] = useState(135);
  const [repeating, setRepeating] = useState(false);
  const [stops, setStops] = useState<GradientStop[]>([
    { id: '1', color: '#5b7cfa', position: 0 },
    { id: '2', color: '#ff5c8a', position: 52 },
    { id: '3', color: '#ffd84d', position: 100 }
  ]);

  const out = useMemo(
    () => generateGradientCss({ type, angle, repeating, radialShape: 'circle', posX: 50, posY: 50, stops }),
    [type, angle, repeating, stops]
  );

  useEffect(() => {
    setStatusText(`${type} gradient · ${stops.length} stops`);
  }, [type, stops.length, setStatusText]);

  const handlePng = () => {
    exportCanvasToPng((ctx, w, h) => {
      const grad =
        type === 'radial'
          ? ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.max(w, h) / 2)
          : ctx.createLinearGradient(0, 0, w * Math.cos((angle * Math.PI) / 180), h * Math.sin((angle * Math.PI) / 180));
      const sorted = [...stops].sort((a, b) => a.position - b.position);
      for (const s of sorted) grad.addColorStop(s.position / 100, s.color);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }, 'gradient.png');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <select aria-label="Gradient type" value={type} onChange={(e) => setType(e.target.value as typeof type)} className="jk-select text-xs">
              <option value="linear">Linear</option>
              <option value="radial">Radial</option>
              <option value="conic">Conic</option>
            </select>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={repeating} onChange={(e) => setRepeating(e.target.checked)} />
              Repeating
            </label>
            <button
              type="button"
              onClick={() => setStops((p) => [...p, { id: String(Date.now()), color: '#6ee7b7', position: 75 }])}
              className="px-2.5 py-1 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              + Add Stop
            </button>
          </div>
          {type !== 'radial' && <SliderField label="Angle" value={angle} min={0} max={360} unit="°" onChange={setAngle} />}
          <div className="space-y-2">
            {stops.map((s, idx) => (
              <div key={s.id} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
                <ColorPickerField label={`Stop ${idx + 1}`} value={s.color} onChange={(c) => setStops((p) => p.map((x) => (x.id === s.id ? { ...x, color: c } : x)))} />
                <SliderField label="Position" value={s.position} min={0} max={100} unit="%" onChange={(pos) => setStops((p) => p.map((x) => (x.id === s.id ? { ...x, position: pos } : x)))} />
                {stops.length > 2 && (
                  <button type="button" onClick={() => setStops((p) => p.filter((x) => x.id !== s.id))} className="px-2 py-2 text-xs font-bold text-[var(--danger-text)] cursor-pointer">
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="jk-surface p-3 min-h-[260px]">
          <div className="w-full h-full min-h-[236px]" style={{ backgroundImage: out.value, border: 'var(--border)', borderRadius: 'var(--radius-sm)' }} />
        </div>
      </div>

      <CodeOutputPanel
        title="Gradient CSS"
        code={out.css}
        extraActions={<ActionButton label="Export PNG" accent="var(--accent-success)" onClick={handlePng} />}
      />
    </div>
  );
}

function MeshGradientPanel() {
  const { setStatusText } = useToolShell();
  const [baseHex, setBaseHex] = useState('#fffdf8');
  const [nodes, setNodes] = useState<MeshNode[]>([
    { id: 'n1', x: 18, y: 22, color: '#ffd84d', spread: 58 },
    { id: 'n2', x: 82, y: 20, color: '#ff5c8a', spread: 55 },
    { id: 'n3', x: 75, y: 80, color: '#5b7cfa', spread: 60 },
    { id: 'n4', x: 22, y: 78, color: '#6ee7b7', spread: 55 }
  ]);

  const out = useMemo(() => generateMeshGradient(baseHex, nodes), [baseHex, nodes]);

  useEffect(() => {
    setStatusText(`Mesh gradient · ${nodes.length} radial blend nodes`);
  }, [nodes.length, setStatusText]);

  const handlePng = async () => {
    const safe = sanitizeSvg(out.svg);
    const png = await rasterizeSvgToPngBlob(safe, 800, 600, baseHex);
    downloadBlob('mesh-gradient.png', png);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-3">
          <ColorPickerField label="Base Canvas" value={baseHex} onChange={setBaseHex} />
          {nodes.map((n, idx) => (
            <div key={n.id} className="p-2.5 bg-[var(--bg-subtle)] grid grid-cols-2 gap-2" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <ColorPickerField label={`Node ${idx + 1}`} value={n.color} onChange={(c) => setNodes((p) => p.map((x) => (x.id === n.id ? { ...x, color: c } : x)))} />
              <SliderField label="Spread" value={n.spread} min={20} max={85} unit="%" onChange={(sp) => setNodes((p) => p.map((x) => (x.id === n.id ? { ...x, spread: sp } : x)))} />
              <SliderField label="X %" value={n.x} min={0} max={100} unit="%" onChange={(x) => setNodes((p) => p.map((it) => (it.id === n.id ? { ...it, x } : it)))} />
              <SliderField label="Y %" value={n.y} min={0} max={100} unit="%" onChange={(y) => setNodes((p) => p.map((it) => (it.id === n.id ? { ...it, y } : it)))} />
            </div>
          ))}
        </div>

        <div className="jk-surface p-3 min-h-[280px]">
          <div
            className="w-full h-full min-h-[256px]"
            style={{
              backgroundColor: out.backgroundColor,
              backgroundImage: out.backgroundImage,
              border: 'var(--border)',
              borderRadius: 'var(--radius-sm)'
            }}
          />
        </div>
      </div>

      <CodeOutputPanel
        title="Mesh Gradient CSS"
        code={out.css}
        extraActions={
          <>
            <ActionButton label="Download SVG" onClick={() => downloadTextFile('mesh-gradient.svg', sanitizeSvg(out.svg), 'image/svg+xml')} />
            <ActionButton label="Export PNG" accent="var(--accent-success)" onClick={() => void handlePng()} />
          </>
        }
      />
    </div>
  );
}

function CssPatternPanel() {
  const { setStatusText } = useToolShell();
  const [kind, setKind] = useState<CssPatternKind>('grid');
  const [bgHex, setBgHex] = useState('#f4f0e8');
  const [fgHex, setFgHex] = useState('#111111');
  const [size, setSize] = useState(24);
  const [opacity, setOpacity] = useState(0.25);

  const out = useMemo(() => generateCssPattern({ kind, bgHex, fgHex, size, opacity }), [kind, bgHex, fgHex, size, opacity]);

  useEffect(() => {
    setStatusText(`CSS ${kind} pattern · ${size}px tile`);
  }, [kind, size, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <label className="block space-y-1">
            <span className="block text-xs font-bold">Pattern Type</span>
            <select aria-label="CSS pattern kind" value={kind} onChange={(e) => setKind(e.target.value as CssPatternKind)} className="jk-select w-full">
              <option value="dots">Polka Dots</option>
              <option value="grid">Graph Grid</option>
              <option value="diagonal-stripes">Diagonal Stripes</option>
              <option value="checkerboard">Checkerboard</option>
              <option value="isometric">Isometric Cubes</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <ColorPickerField label="Background" value={bgHex} onChange={setBgHex} />
            <ColorPickerField label="Pattern Ink" value={fgHex} onChange={setFgHex} />
          </div>
          <SliderField label="Tile Size" value={size} min={8} max={96} unit="px" onChange={setSize} />
          <SliderField label="Ink Opacity" value={opacity} min={0.05} max={1} step={0.05} onChange={setOpacity} />
        </div>

        <div className="jk-surface p-3 min-h-[240px]">
          <div
            className="w-full h-full min-h-[216px]"
            style={{
              backgroundColor: out.backgroundColor,
              backgroundImage: out.backgroundImage,
              backgroundSize: out.backgroundSize,
              backgroundPosition: out.backgroundPosition,
              border: 'var(--border)',
              borderRadius: 'var(--radius-sm)'
            }}
          />
        </div>
      </div>

      <CodeOutputPanel title="CSS Pattern" code={out.css} />
    </div>
  );
}

function SvgPatternPanel() {
  const { setStatusText } = useToolShell();
  const [kind, setKind] = useState<SvgPatternKind>('hexagons');
  const [bgHex, setBgHex] = useState('#fffdf8');
  const [fgHex, setFgHex] = useState('#5b7cfa');
  const [tileSize, setTileSize] = useState(40);
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [opacity, setOpacity] = useState(0.75);

  const out = useMemo(() => generateSvgPattern({ kind, bgHex, fgHex, tileSize, strokeWidth, opacity }), [kind, bgHex, fgHex, tileSize, strokeWidth, opacity]);

  useEffect(() => {
    setStatusText(`SVG ${kind} tile · ${tileSize}×${tileSize}px`);
  }, [kind, tileSize, setStatusText]);

  const handlePng = async () => {
    const safe = sanitizeSvg(out.svg);
    const png = await rasterizeSvgToPngBlob(safe, tileSize * 4, tileSize * 4, bgHex);
    downloadBlob(`pattern-${kind}.png`, png);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <label className="block space-y-1">
            <span className="block text-xs font-bold">Motif</span>
            <select aria-label="SVG pattern motif" value={kind} onChange={(e) => setKind(e.target.value as SvgPatternKind)} className="jk-select w-full">
              <option value="polka">Polka Circles</option>
              <option value="stripes">Horizontal Stripes</option>
              <option value="crosshatch">Crosshatch</option>
              <option value="waves">Sine Waves</option>
              <option value="triangles">Triangles</option>
              <option value="hexagons">Hexagons</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <ColorPickerField label="Background" value={bgHex} onChange={setBgHex} />
            <ColorPickerField label="Motif Color" value={fgHex} onChange={setFgHex} />
          </div>
          <SliderField label="Tile Size" value={tileSize} min={16} max={120} unit="px" onChange={setTileSize} />
          <SliderField label="Stroke Width" value={strokeWidth} min={1} max={12} unit="px" onChange={setStrokeWidth} />
          <SliderField label="Opacity" value={opacity} min={0.1} max={1} step={0.05} onChange={setOpacity} />
        </div>

        <div className="jk-surface p-3 min-h-[240px]">
          <div
            className="w-full h-full min-h-[216px]"
            style={{
              backgroundColor: bgHex,
              backgroundImage: `url("${out.dataUri}")`,
              backgroundRepeat: 'repeat',
              border: 'var(--border)',
              borderRadius: 'var(--radius-sm)'
            }}
          />
        </div>
      </div>

      <CodeOutputPanel
        title="Tile SVG + CSS Data URI"
        code={`${out.css}\n\n${out.svg}`}
        extraActions={
          <>
            <ActionButton label="Download SVG" onClick={() => downloadTextFile(`pattern-${kind}.svg`, sanitizeSvg(out.svg), 'image/svg+xml')} />
            <ActionButton label="Export PNG" accent="var(--accent-success)" onClick={() => void handlePng()} />
          </>
        }
      />
    </div>
  );
}

function CssNoisePanel() {
  const { setStatusText } = useToolShell();
  const [bgHex, setBgHex] = useState('#ffd84d');
  const [baseFrequency, setBaseFrequency] = useState(0.75);
  const [numOctaves, setNumOctaves] = useState(3);
  const [opacity, setOpacity] = useState(0.22);
  const [monochrome, setMonochrome] = useState(true);

  const out = useMemo(() => generateCssNoise({ bgHex, baseFrequency, numOctaves, opacity, monochrome }), [bgHex, baseFrequency, numOctaves, opacity, monochrome]);

  useEffect(() => {
    setStatusText(`SVG feTurbulence noise · freq ${baseFrequency}, octaves ${numOctaves}`);
  }, [baseFrequency, numOctaves, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <ColorPickerField label="Surface Color" value={bgHex} onChange={setBgHex} />
          <SliderField label="Base Frequency" value={baseFrequency} min={0.1} max={1.5} step={0.05} onChange={setBaseFrequency} />
          <SliderField label="Octaves" value={numOctaves} min={1} max={6} onChange={setNumOctaves} />
          <SliderField label="Grain Opacity" value={opacity} min={0.04} max={0.5} step={0.02} onChange={setOpacity} />
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={monochrome} onChange={(e) => setMonochrome(e.target.checked)} />
            Monochrome film grain
          </label>
        </div>

        <div className="jk-surface p-3 min-h-[240px]">
          <div className="w-full h-full min-h-[216px]" style={{ backgroundColor: bgHex, backgroundImage: `url("${out.dataUri}")`, border: 'var(--border)', borderRadius: 'var(--radius-sm)' }} />
        </div>
      </div>

      <CodeOutputPanel title="CSS Noise Overlay" code={out.css} />
    </div>
  );
}

function NoiseTexturePanel() {
  const { setStatusText } = useToolShell();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [bgHex, setBgHex] = useState('#f4f0e8');
  const [tintHex, setTintHex] = useState('#111111');
  const [intensity, setIntensity] = useState(0.25);
  const [scale, setScale] = useState(2);
  const [monochrome, setMonochrome] = useState(true);
  const [seed, setSeed] = useState(101);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const pixels = generateNoiseBitmap(w, h, { bgHex, tintHex, intensity, scale, monochrome, seed });
    const imgData = new ImageData(new Uint8ClampedArray(pixels), w, h);
    ctx.putImageData(imgData, 0, 0);
    setStatusText(`Procedural ${w}×${h}px grain texture · seed #${seed}`);
  }, [bgHex, tintHex, intensity, scale, monochrome, seed, setStatusText]);

  const handlePng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(`noise-texture-${seed}.png`, blob);
    }, 'image/png');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <ColorPickerField label="Base Color" value={bgHex} onChange={setBgHex} />
            <ColorPickerField label="Grain Tint" value={tintHex} onChange={setTintHex} />
          </div>
          <SliderField label="Intensity" value={intensity} min={0.05} max={1} step={0.05} onChange={setIntensity} />
          <SliderField label="Grain Scale" value={scale} min={1} max={8} unit="px" onChange={setScale} />
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={monochrome} onChange={(e) => setMonochrome(e.target.checked)} />
              Monochrome
            </label>
            <button type="button" onClick={() => setSeed((s) => s + 31)} className="px-3 py-1 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
              New Seed
            </button>
            <ActionButton label="Download PNG" accent="var(--accent-success)" onClick={handlePng} />
          </div>
        </div>

        <div className="jk-surface p-3 grid place-items-center">
          <canvas ref={canvasRef} width={360} height={240} className="w-full h-auto" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }} />
        </div>
      </div>
    </div>
  );
}

function BackgroundGeneratorPanel() {
  const { setStatusText } = useToolShell();
  const [baseHex, setBaseHex] = useState('#f4f0e8');
  const [enableGradient, setEnableGradient] = useState(true);
  const [gradStartHex, setGradStartHex] = useState('#ffd84d');
  const [gradEndHex, setGradEndHex] = useState('#7fd8ff');
  const [gradAngle, setGradAngle] = useState(125);
  const [enablePattern, setEnablePattern] = useState(true);
  const [patternKind, setPatternKind] = useState<CssPatternKind>('dots');
  const [patternHex, setPatternHex] = useState('#111111');
  const [patternSize, setPatternSize] = useState(20);
  const [enableNoise, setEnableNoise] = useState(false);

  const out = useMemo(
    () =>
      generateLayeredBackgroundCss({
        baseHex,
        enableGradient,
        gradStartHex,
        gradEndHex,
        gradAngle,
        enablePattern,
        patternKind,
        patternHex,
        patternSize,
        patternOpacity: 0.18,
        enableNoise,
        noiseOpacity: 0.14
      }),
    [baseHex, enableGradient, gradStartHex, gradEndHex, gradAngle, enablePattern, patternKind, patternHex, patternSize, enableNoise]
  );

  useEffect(() => {
    const active = [enableGradient && 'gradient', enablePattern && patternKind, enableNoise && 'noise'].filter(Boolean).join(' + ');
    setStatusText(`Layered background: ${active || 'solid'}`);
  }, [enableGradient, enablePattern, patternKind, enableNoise, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2.5">
          <ColorPickerField label="Base Color" value={baseHex} onChange={setBaseHex} />
          <div className="flex flex-wrap gap-3">
            <label className="text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={enableGradient} onChange={(e) => setEnableGradient(e.target.checked)} />
              Gradient
            </label>
            <label className="text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={enablePattern} onChange={(e) => setEnablePattern(e.target.checked)} />
              Pattern
            </label>
            <label className="text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={enableNoise} onChange={(e) => setEnableNoise(e.target.checked)} />
              Noise Overlay
            </label>
          </div>
          {enableGradient && (
            <div className="grid grid-cols-2 gap-2">
              <ColorPickerField label="Gradient Start" value={gradStartHex} onChange={setGradStartHex} />
              <ColorPickerField label="Gradient End" value={gradEndHex} onChange={setGradEndHex} />
              <div className="col-span-2">
                <SliderField label="Angle" value={gradAngle} min={0} max={360} unit="°" onChange={setGradAngle} />
              </div>
            </div>
          )}
          {enablePattern && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <label className="block space-y-1">
                <span className="block text-xs font-bold">Overlay Pattern</span>
                <select aria-label="Overlay pattern" value={patternKind} onChange={(e) => setPatternKind(e.target.value as CssPatternKind)} className="jk-select w-full text-xs">
                  <option value="dots">Dots</option>
                  <option value="grid">Grid</option>
                  <option value="diagonal-stripes">Stripes</option>
                  <option value="checkerboard">Checkerboard</option>
                </select>
              </label>
              <ColorPickerField label="Pattern Color" value={patternHex} onChange={setPatternHex} />
              <SliderField label="Size" value={patternSize} min={10} max={64} unit="px" onChange={setPatternSize} />
            </div>
          )}
        </div>

        <div className="jk-surface p-3 min-h-[240px]">
          <div
            className="w-full h-full min-h-[216px]"
            style={{
              backgroundColor: out.backgroundColor,
              backgroundImage: out.backgroundImage,
              backgroundSize: out.backgroundSize,
              border: 'var(--border)',
              borderRadius: 'var(--radius-sm)'
            }}
          />
        </div>
      </div>

      <CodeOutputPanel title="Layered Background CSS" code={out.css} />
    </div>
  );
}

export function BackgroundsSuite({ currentTool }: { currentTool: string }) {
  switch (currentTool) {
    case 'gradient-generator':
      return <GradientPanel />;
    case 'mesh-gradient-generator':
      return <MeshGradientPanel />;
    case 'css-pattern-generator':
      return <CssPatternPanel />;
    case 'pattern-generator':
      return <SvgPatternPanel />;
    case 'css-noise-generator':
      return <CssNoisePanel />;
    case 'noise-texture-generator':
      return <NoiseTexturePanel />;
    default:
      return <BackgroundGeneratorPanel />;
  }
}
