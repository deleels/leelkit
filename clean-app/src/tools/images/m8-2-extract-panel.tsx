import { useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import {
  formatPaletteCss,
  formatPaletteJson,
  type PaletteColor
} from '../../engines/image-filters';
import { ColorField, SliderField, type M82Params } from './m8-2-shared';

export function M82ExtractPanel(props: {
  toolId: string;
  params: M82Params;
  palette: PaletteColor[];
  transparentPct: number;
  onChange: (patch: Partial<M82Params>) => void;
}) {
  const { toolId, params, palette, transparentPct, onChange } = props;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1400);
  };

  if (toolId === 'color-extractor' || toolId === 'image-palette') {
    const cssText = formatPaletteCss(palette);
    const jsonText = formatPaletteJson(palette);

    const downloadJson = () => {
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${toolId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <div className="text-xs font-bold">Clustering Algorithm</div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'kmeans', label: 'K-Means++' },
                { id: 'mediancut', label: 'Median-Cut' }
              ] as const
            ).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onChange({ paletteAlgo: a.id })}
                className={`px-2 py-1.5 text-xs font-bold jk-tactile-sm cursor-pointer ${
                  params.paletteAlgo === a.id
                    ? 'bg-[var(--accent-primary)] text-[#111111]'
                    : 'bg-[var(--surface)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>

        <SliderField
          label="Palette Size"
          value={params.paletteCount}
          min={2}
          max={16}
          suffix=" colors"
          onChange={(v) => onChange({ paletteCount: v })}
        />

        <div className="space-y-2" data-testid="palette-swatches">
          <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)] font-mono-jk">
            Extracted Swatches ({palette.length})
          </div>
          {palette.map((c) => (
            <button
              key={c.hex}
              type="button"
              onClick={() => copyText(c.hex, c.hex)}
              className="w-full flex items-center gap-2.5 p-2 bg-[var(--surface)] jk-tactile-sm cursor-pointer text-start"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <span
                className="w-8 h-8 shrink-0 border border-[var(--line-strong)] rounded"
                style={{ backgroundColor: c.hex }}
              />
              <span className="min-w-0 flex-1">
                <span className="block font-mono-jk text-xs font-extrabold">{c.hex}</span>
                <span className="block font-mono-jk text-[10px] text-[var(--ink-muted)]">
                  rgb({c.rgb.join(', ')}) · hsl({c.hsl[0]}°, {c.hsl[1]}%, {c.hsl[2]}%)
                </span>
              </span>
              <span className="font-mono-jk text-[11px] font-bold px-1.5 py-0.5 bg-[var(--bg-subtle)] rounded">
                {copiedKey === c.hex ? 'Copied' : `${c.percentage}%`}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => copyText('css', cssText)}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copiedKey === 'css' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            Copy CSS
          </button>
          <button
            type="button"
            onClick={() => copyText('json', jsonText)}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copiedKey === 'json' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            Copy JSON
          </button>
          <button
            type="button"
            onClick={downloadJson}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
        </div>
      </div>
    );
  }

  if (toolId === 'green-screen-remover') {
    return (
      <div className="space-y-3">
        <ColorField
          label="Key Color (or click preview)"
          value={params.greenKeyHex}
          onChange={(v) => onChange({ greenKeyHex: v })}
        />
        <SliderField
          label="Chroma Tolerance"
          value={params.greenTolerance}
          min={5}
          max={140}
          onChange={(v) => onChange({ greenTolerance: v })}
        />
        <SliderField
          label="Edge Smoothness"
          value={params.greenSmoothness}
          min={1}
          max={80}
          onChange={(v) => onChange({ greenSmoothness: v })}
        />
        <SliderField
          label="Spill Suppression"
          value={params.greenSpill}
          min={0}
          max={100}
          suffix="%"
          onChange={(v) => onChange({ greenSpill: v })}
        />
        <div
          data-testid="alpha-stats"
          className="font-mono-jk text-xs p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]"
        >
          Transparent pixels: <strong>{transparentPct}%</strong> (PNG alpha)
        </div>
      </div>
    );
  }

  if (toolId === 'remove-white-background') {
    return (
      <div className="space-y-3">
        <SliderField
          label="White Threshold"
          value={params.whiteThreshold}
          min={120}
          max={252}
          onChange={(v) => onChange({ whiteThreshold: v })}
        />
        <SliderField
          label="Edge Softness"
          value={params.whiteSoftness}
          min={0}
          max={50}
          onChange={(v) => onChange({ whiteSoftness: v })}
        />
        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={params.whiteContiguous}
            onChange={(e) => onChange({ whiteContiguous: e.target.checked })}
          />
          Contiguous flood-fill from edges (keep enclosed whites)
        </label>
        <div
          data-testid="alpha-stats"
          className="font-mono-jk text-xs p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]"
        >
          Transparent pixels: <strong>{transparentPct}%</strong> (PNG alpha)
        </div>
      </div>
    );
  }

  if (toolId === 'remove-background') {
    return (
      <div className="space-y-3">
        <p className="text-xs text-[var(--ink-muted)]">
          Automatically samples outer corners, or click anywhere on the preview canvas to target a specific background color.
        </p>
        <SliderField
          label="Color Tolerance"
          value={params.bgTolerance}
          min={5}
          max={140}
          onChange={(v) => onChange({ bgTolerance: v })}
        />
        <SliderField
          label="Edge Feathering"
          value={params.bgFeather}
          min={0}
          max={60}
          onChange={(v) => onChange({ bgFeather: v })}
        />
        {params.bgSeed && (
          <button
            type="button"
            onClick={() => onChange({ bgSeed: null })}
            className="w-full px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Reset to Auto-Corner Seed ({params.bgSeed.x}, {params.bgSeed.y})
          </button>
        )}
        <div
          data-testid="alpha-stats"
          className="font-mono-jk text-xs p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]"
        >
          Transparent pixels: <strong>{transparentPct}%</strong> (PNG alpha)
        </div>
      </div>
    );
  }

  // signature-extractor
  return (
    <div className="space-y-3">
      <SliderField
        label="Paper Cleanup Threshold"
        value={params.sigThreshold}
        min={70}
        max={240}
        onChange={(v) => onChange({ sigThreshold: v })}
      />
      <SliderField
        label="Ink Contrast"
        value={params.sigContrast}
        min={0.6}
        max={3.5}
        step={0.1}
        onChange={(v) => onChange({ sigContrast: v })}
      />
      <div className="space-y-1">
        <div className="text-xs font-bold">Ink Output Color</div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: 'Black', val: '#111111' },
            { label: 'Blue Ink', val: '#1E3A8A' },
            { label: 'Original', val: 'original' }
          ].map((opt) => (
            <button
              key={opt.val}
              type="button"
              onClick={() => onChange({ sigInkHex: opt.val })}
              className={`px-2 py-1.5 text-xs font-bold jk-tactile-sm cursor-pointer ${
                params.sigInkHex === opt.val
                  ? 'bg-[var(--accent-primary)] text-[#111111]'
                  : 'bg-[var(--surface)]'
              }`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      <div
        data-testid="alpha-stats"
        className="font-mono-jk text-xs p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]"
      >
        Transparent background: <strong>{transparentPct}%</strong> (PNG alpha)
      </div>
    </div>
  );
}
