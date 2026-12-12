import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  SAMPLE_SVG,
  inspectSvg,
  optimizeSvg,
  sanitizeSvg,
  svgToDataUri,
  svgToReactJsx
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

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
    r.onerror = () => reject(r.error ?? new Error('Failed to read SVG'));
    r.readAsText(file);
  });
}

function parseSvgDimensions(safeSvg: string): { width: number; height: number } {
  if (typeof DOMParser === 'undefined' || !safeSvg) return { width: 256, height: 256 };
  const doc = new DOMParser().parseFromString(safeSvg, 'image/svg+xml');
  const el = doc.querySelector('svg');
  if (!el) return { width: 256, height: 256 };
  const wAttr = parseFloat(el.getAttribute('width') ?? '');
  const hAttr = parseFloat(el.getAttribute('height') ?? '');
  if (Number.isFinite(wAttr) && Number.isFinite(hAttr) && wAttr > 0 && hAttr > 0) {
    return { width: wAttr, height: hAttr };
  }
  const vb = (el.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
    return { width: vb[2], height: vb[3] };
  }
  return { width: 256, height: 256 };
}

export function SvgSuite({
  currentTool,
  initialFile,
  onClearInitialFile
}: {
  currentTool: string;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);

  const [svgInput, setSvgInput] = useState(SAMPLE_SVG);
  const [precision, setPrecision] = useState(2);
  const [removeComments, setRemoveComments] = useState(true);
  const [removeMetadata, setRemoveMetadata] = useState(true);
  const [removeDimensions, setRemoveDimensions] = useState(false);
  const [collapseGroups, setCollapseGroups] = useState(true);
  const [pngScale, setPngScale] = useState(2);
  const [transparentBg, setTransparentBg] = useState(true);
  const [pngBgHex, setPngBgHex] = useState('#ffffff');
  const [studioTab, setStudioTab] = useState<'optimized' | 'datauri' | 'jsx'>('optimized');
  const [pngStatus, setPngStatus] = useState<string>('');

  useEffect(() => {
    if (!initialFile) return;
    void readFileAsText(initialFile).then((txt) => {
      setSvgInput(txt);
      onClearInitialFile?.();
    });
  }, [initialFile, onClearInitialFile]);

  const inspection = useMemo(() => inspectSvg(svgInput), [svgInput]);
  const optimized = useMemo(
    () =>
      optimizeSvg(svgInput, {
        precision,
        removeComments,
        removeMetadata,
        removeDimensions,
        collapseGroups,
        prettify: false
      }),
    [svgInput, precision, removeComments, removeMetadata, removeDimensions, collapseGroups]
  );

  const safePreviewSvg = useMemo(
    () => sanitizeSvg(currentTool === 'svg-optimizer' && optimized.optimized ? optimized.optimized : svgInput),
    [currentTool, optimized.optimized, svgInput]
  );

  const dims = useMemo(() => parseSvgDimensions(safePreviewSvg), [safePreviewSvg]);
  const dataUri = useMemo(() => svgToDataUri(svgInput, 'utf8'), [svgInput]);
  const jsxCode = useMemo(() => svgToReactJsx(svgInput, 'VectorGraphic'), [svgInput]);

  useEffect(() => {
    if (!inspection.valid) {
      setStatusText(inspection.error ?? 'Invalid SVG');
    } else if (currentTool === 'svg-optimizer') {
      setStatusText(`Optimized ${optimized.originalBytes} B → ${optimized.optimizedBytes} B (${optimized.savingsPercent}% saved)`);
    } else if (currentTool === 'svg-to-png') {
      setStatusText(`Ready to rasterize ${Math.round(dims.width * pngScale)}×${Math.round(dims.height * pngScale)}px PNG`);
    } else {
      setStatusText(`Valid SVG · ${inspection.elementCount} elements · ${inspection.pathCount} paths`);
    }
  }, [inspection, optimized, currentTool, dims, pngScale, setStatusText]);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    void readFileAsText(f).then(setSvgInput);
  };

  const handleExportPng = async () => {
    if (!safePreviewSvg) return;
    try {
      const w = Math.max(16, Math.round(dims.width * pngScale));
      const h = Math.max(16, Math.round(dims.height * pngScale));
      const blob = await rasterizeSvgToPngBlob(safePreviewSvg, w, h, transparentBg ? null : pngBgHex);
      downloadBlob(`graphic-${w}x${h}.png`, blob);
      setPngStatus(`Exported ${w}×${h}px PNG (${blob.size} B)`);
    } catch (err) {
      setPngStatus(err instanceof Error ? err.message : 'PNG export error');
    }
  };

  const activeCode =
    currentTool === 'svg-optimizer'
      ? optimized.optimized || optimized.error || ''
      : studioTab === 'datauri'
        ? `background-image: url("${dataUri}");`
        : studioTab === 'jsx'
          ? jsxCode
          : optimized.optimized || safePreviewSvg;

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".svg,image/svg+xml" onChange={handleUpload} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Open SVG File
          </button>
          <button
            type="button"
            onClick={() => setSvgInput(SAMPLE_SVG)}
            className="px-3 py-1.5 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Load Sample
          </button>
          <button
            type="button"
            onClick={() => setSvgInput('')}
            className="px-3 py-1.5 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Clear
          </button>
        </div>
        <span className="font-mono-jk text-[11px] font-bold text-[var(--ink-muted)]">
          Sanitized locally with DOMPurify SVG profile
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <label htmlFor="m71-svg-input" className="block text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
            SVG Markup Input
          </label>
          <textarea
            id="m71-svg-input"
            rows={10}
            value={svgInput}
            onChange={(e) => setSvgInput(e.target.value)}
            placeholder="Paste <svg> markup here..."
            className="jk-input font-mono-jk text-xs"
          />
        </div>

        <div className="jk-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">Sanitized Preview</span>
            <span className="font-mono-jk text-xs text-[var(--ink-muted)]">
              {dims.width} × {dims.height}
            </span>
          </div>
          <div
            data-testid="svg-preview"
            className="min-h-[200px] p-4 grid place-items-center overflow-hidden"
            style={{
              backgroundImage:
                'linear-gradient(45deg, rgba(0,0,0,0.06) 25%, transparent 25%), linear-gradient(-45deg, rgba(0,0,0,0.06) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(0,0,0,0.06) 75%), linear-gradient(-45deg, transparent 75%, rgba(0,0,0,0.06) 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
              border: 'var(--border)',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            {safePreviewSvg ? (
              <div className="max-w-full max-h-56 [&>svg]:max-w-full [&>svg]:max-h-52 [&>svg]:w-auto [&>svg]:h-auto" dangerouslySetInnerHTML={{ __html: safePreviewSvg }} />
            ) : (
              <span className="text-xs font-bold text-[var(--ink-muted)]">No valid SVG to preview</span>
            )}
          </div>
        </div>
      </div>

      {inspection.securityWarnings.length > 0 && (
        <div className="jk-surface p-3 bg-[var(--accent-primary)] text-[#111111] text-xs font-bold">
          Security notice: {inspection.securityWarnings.join(' ')}
        </div>
      )}

      {(currentTool === 'svg-inspector' || currentTool === 'svg-tools') && (
        <div className="jk-surface p-4 space-y-3" data-testid="svg-inspector-report">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-jk text-xs">
            <div className="p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">ViewBox</div>
              <div className="font-extrabold">{inspection.viewBox || 'none'}</div>
            </div>
            <div className="p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">Elements / Paths</div>
              <div className="font-extrabold">{inspection.elementCount} / {inspection.pathCount}</div>
            </div>
            <div className="p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">Path Commands</div>
              <div className="font-extrabold">{inspection.pathCommandCount}</div>
            </div>
            <div className="p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <div className="text-[var(--ink-muted)]">Byte Size</div>
              <div className="font-extrabold">{inspection.byteLength} B</div>
            </div>
          </div>
          {inspection.colors.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono-jk">
              <span className="font-bold text-[var(--ink-muted)]">Palette:</span>
              {inspection.colors.map((c) => (
                <span key={c} className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: '4px' }}>
                  <span className="w-3 h-3 inline-block border border-[var(--line-strong)]" style={{ backgroundColor: c }} />
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {(currentTool === 'svg-optimizer' || currentTool === 'svg-tools') && (
        <div className="jk-surface p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
            <SliderField label="Decimal Precision" value={precision} min={0} max={5} onChange={setPrecision} />
            <label className="text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={removeComments} onChange={(e) => setRemoveComments(e.target.checked)} />
              Strip comments
            </label>
            <label className="text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={removeMetadata} onChange={(e) => setRemoveMetadata(e.target.checked)} />
              Strip editor metadata
            </label>
            <label className="text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={collapseGroups} onChange={(e) => setCollapseGroups(e.target.checked)} />
              Drop empty groups
            </label>
            <label className="text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={removeDimensions} onChange={(e) => setRemoveDimensions(e.target.checked)} />
              Responsive (drop w/h)
            </label>
          </div>
          <div className="font-mono-jk text-xs font-bold">
            Original: {optimized.originalBytes} B → Optimized: {optimized.optimizedBytes} B ({optimized.savingsPercent}% saved)
          </div>
        </div>
      )}

      {(currentTool === 'svg-to-png' || currentTool === 'svg-tools') && (
        <div className="jk-surface p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <SliderField label="PNG Scale Multiplier" value={pngScale} min={1} max={4} step={0.5} unit="x" onChange={setPngScale} />
            <label className="text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer pb-2">
              <input type="checkbox" checked={transparentBg} onChange={(e) => setTransparentBg(e.target.checked)} />
              Transparent PNG background
            </label>
            {!transparentBg && <ColorPickerField label="PNG Background" value={pngBgHex} onChange={setPngBgHex} />}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ActionButton label={`Rasterize & Download PNG (${Math.round(dims.width * pngScale)}×${Math.round(dims.height * pngScale)})`} accent="var(--accent-success)" onClick={() => void handleExportPng()} />
            {pngStatus && <span className="font-mono-jk text-xs font-bold" data-testid="svg-png-status">{pngStatus}</span>}
          </div>
        </div>
      )}

      {currentTool !== 'svg-to-png' && (
        <div className="space-y-2">
          {currentTool === 'svg-tools' && (
            <div className="flex flex-wrap gap-2">
              {[
                ['optimized', 'Optimized SVG'],
                ['datauri', 'CSS Data URI'],
                ['jsx', 'React JSX']
              ].map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStudioTab(id as typeof studioTab)}
                  className="px-3 py-1 text-xs font-extrabold jk-tactile-sm cursor-pointer"
                  style={{
                    backgroundColor: studioTab === id ? 'var(--accent-primary)' : 'var(--surface)',
                    color: studioTab === id ? '#111111' : 'var(--ink)',
                    borderRadius: 'var(--radius-sm)'
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
          <CodeOutputPanel
            title={currentTool === 'svg-optimizer' ? 'Optimized SVG Markup' : 'SVG Output'}
            code={activeCode}
            extraActions={<ActionButton label="Download SVG" onClick={() => downloadTextFile('optimized.svg', safePreviewSvg, 'image/svg+xml')} />}
          />
        </div>
      )}
    </div>
  );
}
