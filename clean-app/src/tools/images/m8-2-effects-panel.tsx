import type {
  ColorBlindnessType,
  FilterPresetId,
  PaletteColor
} from '../../engines/image-filters';
import { ColorField, SliderField, type M82Params } from './m8-2-shared';

const PRESETS: Array<{ id: FilterPresetId; label: string }> = [
  { id: 'vivid', label: 'Vivid' },
  { id: 'noir', label: 'Noir' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'warm-film', label: 'Warm Film' },
  { id: 'cool-crisp', label: 'Cool Crisp' },
  { id: 'fade', label: 'Fade' },
  { id: 'drama', label: 'Drama' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'cyberpunk', label: 'Cyberpunk' },
  { id: 'blueprint', label: 'Blueprint' }
];

const CVD_MODES: Array<{ id: ColorBlindnessType; label: string }> = [
  { id: 'deuteranopia', label: 'Deuteranopia (Red-Green, M-cone)' },
  { id: 'protanopia', label: 'Protanopia (Red-Green, L-cone)' },
  { id: 'tritanopia', label: 'Tritanopia (Blue-Yellow, S-cone)' },
  { id: 'achromatopsia', label: 'Achromatopsia (Monochromacy)' },
  { id: 'deuteranomaly', label: 'Deuteranomaly (Mild M-cone)' },
  { id: 'protanomaly', label: 'Protanomaly (Mild L-cone)' },
  { id: 'tritanomaly', label: 'Tritanomaly (Mild S-cone)' }
];

export function M82EffectsPanel(props: {
  toolId: string;
  params: M82Params;
  pixelArtPalette: PaletteColor[];
  onChange: (patch: Partial<M82Params>) => void;
}) {
  const { toolId, params, pixelArtPalette, onChange } = props;

  switch (toolId) {
    case 'film-grain':
      return (
        <div className="space-y-3">
          <SliderField
            label="Grain Amount"
            value={params.grainAmount}
            min={0}
            max={100}
            onChange={(v) => onChange({ grainAmount: v })}
          />
          <SliderField
            label="Grain Size"
            value={params.grainSize}
            min={1}
            max={5}
            suffix=" px"
            onChange={(v) => onChange({ grainSize: v })}
          />
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={params.grainMono}
              onChange={(e) => onChange({ grainMono: e.target.checked })}
            />
            Monochrome silver-halide grain
          </label>
        </div>
      );

    case 'vignette-effect':
      return (
        <div className="space-y-3">
          <SliderField
            label="Intensity"
            value={params.vignetteIntensity}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ vignetteIntensity: v })}
          />
          <SliderField
            label="Inner Radius"
            value={params.vignetteRadius}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ vignetteRadius: v })}
          />
          <SliderField
            label="Falloff Softness"
            value={params.vignetteSoftness}
            min={5}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ vignetteSoftness: v })}
          />
          <ColorField
            label="Vignette Color"
            value={params.vignetteColor}
            onChange={(v) => onChange({ vignetteColor: v })}
          />
        </div>
      );

    case 'halftone-generator':
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(['mono', 'cmyk'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChange({ halftoneMode: m })}
                className={`px-2 py-1.5 text-xs font-bold uppercase jk-tactile-sm cursor-pointer ${
                  params.halftoneMode === m
                    ? 'bg-[var(--accent-primary)] text-[#111111]'
                    : 'bg-[var(--surface)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {m}
              </button>
            ))}
          </div>
          <SliderField
            label="Dot Screen Cell Size"
            value={params.halftoneDotSize}
            min={4}
            max={24}
            suffix=" px"
            onChange={(v) => onChange({ halftoneDotSize: v })}
          />
          <SliderField
            label="Screen Angle"
            value={params.halftoneAngle}
            min={0}
            max={90}
            suffix="°"
            onChange={(v) => onChange({ halftoneAngle: v })}
          />
        </div>
      );

    case 'image-pixelate':
      return (
        <div className="space-y-3">
          <SliderField
            label="Block Size"
            value={params.pixelateSize}
            min={2}
            max={48}
            suffix=" px"
            onChange={(v) => onChange({ pixelateSize: v })}
          />
          <div className="grid grid-cols-2 gap-2">
            {(['square', 'circle'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChange({ pixelateShape: s })}
                className={`px-2 py-1.5 text-xs font-bold uppercase jk-tactile-sm cursor-pointer ${
                  params.pixelateShape === s
                    ? 'bg-[var(--accent-primary)] text-[#111111]'
                    : 'bg-[var(--surface)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      );

    case 'pixel-art-maker':
      return (
        <div className="space-y-3">
          <SliderField
            label="Pixel Grid Size"
            value={params.pixelArtSize}
            min={2}
            max={32}
            suffix=" px"
            onChange={(v) => onChange({ pixelArtSize: v })}
          />
          <SliderField
            label="Quantized Palette Colors"
            value={params.pixelArtColors}
            min={2}
            max={24}
            onChange={(v) => onChange({ pixelArtColors: v })}
          />
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={params.pixelArtDither}
              onChange={(e) => onChange({ pixelArtDither: e.target.checked })}
            />
            Floyd-Steinberg dithering
          </label>
          {pixelArtPalette.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-mono-jk font-bold text-[var(--ink-muted)]">
                ACTIVE PALETTE ({pixelArtPalette.length} COLORS)
              </div>
              <div className="flex flex-wrap gap-1">
                {pixelArtPalette.map((c) => (
                  <span
                    key={c.hex}
                    title={c.hex}
                    className="w-5 h-5 border border-[var(--line)] rounded-sm"
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      );

    case 'image-color-blindness':
      return (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-bold">Vision Simulation</span>
            <select
              value={params.cvdType}
              onChange={(e) => onChange({ cvdType: e.target.value as ColorBlindnessType })}
              className="jk-select w-full"
            >
              {CVD_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <SliderField
            label="Severity"
            value={params.cvdSeverity}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ cvdSeverity: v })}
          />
        </div>
      );

    case 'image-filters':
      return (
        <div className="space-y-3">
          <div className="text-xs font-bold">Preset Filter</div>
          <div className="grid grid-cols-2 gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange({ filterPreset: p.id })}
                className={`px-2 py-1.5 text-xs font-bold jk-tactile-sm cursor-pointer ${
                  params.filterPreset === p.id
                    ? 'bg-[var(--accent-primary)] text-[#111111]'
                    : 'bg-[var(--surface)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <SliderField
            label="Preset Intensity"
            value={params.filterIntensity}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ filterIntensity: v })}
          />
        </div>
      );

    case 'image-effects':
    default: {
      const fx = params.effects;
      const updateFx = (patch: Partial<typeof fx>) => onChange({ effects: { ...fx, ...patch } });
      return (
        <div className="space-y-2.5">
          <SliderField label="Brightness" value={fx.brightness} min={-100} max={100} onChange={(v) => updateFx({ brightness: v })} />
          <SliderField label="Contrast" value={fx.contrast} min={-100} max={100} onChange={(v) => updateFx({ contrast: v })} />
          <SliderField label="Saturation" value={fx.saturation} min={-100} max={100} onChange={(v) => updateFx({ saturation: v })} />
          <SliderField label="Hue" value={fx.hue} min={-180} max={180} suffix="°" onChange={(v) => updateFx({ hue: v })} />
          <SliderField label="Blur" value={fx.blur} min={0} max={16} suffix=" px" onChange={(v) => updateFx({ blur: v })} />
          <SliderField label="Sharpen" value={fx.sharpen} min={0} max={100} onChange={(v) => updateFx({ sharpen: v })} />
          <SliderField label="Sepia" value={fx.sepia} min={0} max={100} suffix="%" onChange={(v) => updateFx({ sepia: v })} />
          <SliderField label="Vignette" value={fx.vignette} min={0} max={100} suffix="%" onChange={(v) => updateFx({ vignette: v })} />
          <SliderField label="Film Grain" value={fx.grain} min={0} max={100} onChange={(v) => updateFx({ grain: v })} />
        </div>
      );
    }
  }
}
