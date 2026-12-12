import type {
  GrayscaleMode,
  PaletteColor,
  ThresholdMode
} from '../../engines/image-filters';
import { M82EffectsPanel } from './m8-2-effects-panel';
import { ColorField, SliderField, type M82Params } from './m8-2-shared';

export function M82FiltersPanel(props: {
  toolId: string;
  params: M82Params;
  usedThreshold?: number;
  pixelArtPalette: PaletteColor[];
  onChange: (patch: Partial<M82Params>) => void;
}) {
  const { toolId, params, usedThreshold, pixelArtPalette, onChange } = props;

  switch (toolId) {
    case 'blur-image':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <div className="text-xs font-bold">Blur Algorithm</div>
            <div className="grid grid-cols-2 gap-2">
              {(['gaussian', 'box'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChange({ blurMethod: m })}
                  className={`px-2.5 py-1.5 text-xs font-bold uppercase jk-tactile-sm cursor-pointer ${
                    params.blurMethod === m ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                  }`}
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <SliderField
            label="Blur Radius"
            value={params.blurRadius}
            min={0}
            max={24}
            suffix=" px"
            testId="param-blur-radius"
            onChange={(v) => onChange({ blurRadius: v })}
          />
        </div>
      );

    case 'sharpen-image':
      return (
        <SliderField
          label="Sharpen Strength (3×3 Kernel)"
          value={params.sharpenStrength}
          min={0}
          max={3}
          step={0.1}
          testId="param-sharpen"
          onChange={(v) => onChange({ sharpenStrength: v })}
        />
      );

    case 'emboss-image':
      return (
        <div className="space-y-3">
          <SliderField
            label="Relief Strength"
            value={params.embossStrength}
            min={0.2}
            max={3.5}
            step={0.1}
            onChange={(v) => onChange({ embossStrength: v })}
          />
          <SliderField
            label="Light Angle"
            value={params.embossAngle}
            min={0}
            max={360}
            suffix="°"
            onChange={(v) => onChange({ embossAngle: v })}
          />
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={params.embossColor}
              onChange={(e) => onChange({ embossColor: e.target.checked })}
            />
            Preserve original colors
          </label>
        </div>
      );

    case 'edge-detection':
      return (
        <div className="space-y-3">
          <SliderField
            label="Sobel Binary Threshold (0 = Magnitude)"
            value={params.edgeThreshold}
            min={0}
            max={220}
            onChange={(v) => onChange({ edgeThreshold: v })}
          />
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={params.edgeInvert}
              onChange={(e) => onChange({ edgeInvert: e.target.checked })}
            />
            Invert edges (dark lines on white)
          </label>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={params.edgeColorize}
              onChange={(e) => onChange({ edgeColorize: e.target.checked })}
            />
            Color-code gradient direction
          </label>
        </div>
      );

    case 'photo-to-sketch':
      return (
        <div className="space-y-3">
          <SliderField
            label="Stroke Radius (Gaussian Dodge)"
            value={params.sketchRadius}
            min={1}
            max={20}
            suffix=" px"
            onChange={(v) => onChange({ sketchRadius: v })}
          />
          <SliderField
            label="Pencil Contrast"
            value={params.sketchContrast}
            min={0.6}
            max={2.2}
            step={0.05}
            onChange={(v) => onChange({ sketchContrast: v })}
          />
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={params.sketchWarm}
              onChange={(e) => onChange({ sketchWarm: e.target.checked })}
            />
            Warm paper tint
          </label>
        </div>
      );

    case 'grayscale-image':
      return (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-bold">Conversion Method</span>
            <select
              value={params.grayscaleMode}
              onChange={(e) => onChange({ grayscaleMode: e.target.value as GrayscaleMode })}
              className="jk-select w-full"
            >
              <option value="luminance">Rec.709 Luminance (Perceptual)</option>
              <option value="average">RGB Average</option>
              <option value="lightness">Lightness (Min+Max)/2</option>
              <option value="red">Red Channel</option>
              <option value="green">Green Channel</option>
              <option value="blue">Blue Channel</option>
            </select>
          </label>
          <SliderField
            label="Intensity"
            value={params.grayscaleIntensity}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ grayscaleIntensity: v })}
          />
        </div>
      );

    case 'sepia-filter':
      return (
        <SliderField
          label="Sepia Intensity"
          value={params.sepiaIntensity}
          min={0}
          max={100}
          suffix="%"
          onChange={(v) => onChange({ sepiaIntensity: v })}
        />
      );

    case 'invert-image':
      return (
        <div className="space-y-3">
          <SliderField
            label="Invert Mix"
            value={params.invertIntensity}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ invertIntensity: v })}
          />
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={params.invertAlpha}
              onChange={(e) => onChange({ invertAlpha: e.target.checked })}
            />
            Invert alpha channel too
          </label>
        </div>
      );

    case 'gamma-correction':
      return (
        <SliderField
          label="Gamma (LUT)"
          value={params.gamma}
          min={0.2}
          max={3.5}
          step={0.05}
          onChange={(v) => onChange({ gamma: v })}
        />
      );

    case 'hue-shift':
      return (
        <div className="space-y-3">
          <SliderField
            label="Hue Rotation"
            value={params.hueShift}
            min={-180}
            max={180}
            suffix="°"
            onChange={(v) => onChange({ hueShift: v })}
          />
          <SliderField
            label="Saturation"
            value={params.saturationDelta}
            min={-100}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ saturationDelta: v })}
          />
          <SliderField
            label="Lightness"
            value={params.lightnessDelta}
            min={-60}
            max={60}
            suffix="%"
            onChange={(v) => onChange({ lightnessDelta: v })}
          />
        </div>
      );

    case 'colorize-image':
      return (
        <div className="space-y-3">
          <SliderField
            label="Target Hue"
            value={params.colorizeHue}
            min={0}
            max={360}
            suffix="°"
            onChange={(v) => onChange({ colorizeHue: v })}
          />
          <SliderField
            label="Saturation"
            value={params.colorizeSat}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ colorizeSat: v })}
          />
          <SliderField
            label="Blend Intensity"
            value={params.colorizeIntensity}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => onChange({ colorizeIntensity: v })}
          />
        </div>
      );

    case 'duotone-generator':
      return (
        <div className="space-y-3">
          <ColorField
            label="Shadow Color"
            value={params.duotoneShadow}
            onChange={(v) => onChange({ duotoneShadow: v })}
          />
          <ColorField
            label="Highlight Color"
            value={params.duotoneHighlight}
            onChange={(v) => onChange({ duotoneHighlight: v })}
          />
          <SliderField
            label="Contrast"
            value={params.duotoneContrast}
            min={0.6}
            max={2.2}
            step={0.05}
            onChange={(v) => onChange({ duotoneContrast: v })}
          />
        </div>
      );

    case 'solarize-image':
      return (
        <div className="space-y-3">
          <SliderField
            label="Solarize Threshold"
            value={params.solarizeThreshold}
            min={10}
            max={245}
            onChange={(v) => onChange({ solarizeThreshold: v })}
          />
          <div className="grid grid-cols-2 gap-2">
            {(['above', 'below'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChange({ solarizeMode: mode })}
                className={`px-2 py-1.5 text-xs font-bold uppercase jk-tactile-sm cursor-pointer ${
                  params.solarizeMode === mode ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Invert {mode}
              </button>
            ))}
          </div>
        </div>
      );

    case 'posterize-image':
      return (
        <SliderField
          label="Color Levels per Channel"
          value={params.posterizeLevels}
          min={2}
          max={16}
          onChange={(v) => onChange({ posterizeLevels: v })}
        />
      );

    case 'threshold-image':
      return (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-bold">Threshold Mode</span>
            <select
              value={params.thresholdMode}
              onChange={(e) => onChange({ thresholdMode: e.target.value as ThresholdMode })}
              className="jk-select w-full"
            >
              <option value="otsu">Otsu Auto-Threshold</option>
              <option value="binary">Manual Binary</option>
              <option value="adaptive">Local Adaptive</option>
            </select>
          </label>
          {params.thresholdMode !== 'otsu' ? (
            <SliderField
              label={params.thresholdMode === 'adaptive' ? 'Bias Offset' : 'Threshold'}
              value={params.thresholdValue}
              min={0}
              max={255}
              onChange={(v) => onChange({ thresholdValue: v })}
            />
          ) : (
            <div className="font-mono-jk text-xs p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              Otsu optimal threshold: <strong>{usedThreshold ?? 128}</strong>
            </div>
          )}
          <ColorField
            label="Dark Tone"
            value={params.thresholdDark}
            onChange={(v) => onChange({ thresholdDark: v })}
          />
          <ColorField
            label="Light Tone"
            value={params.thresholdLight}
            onChange={(v) => onChange({ thresholdLight: v })}
          />
        </div>
      );

    default:
      return (
        <M82EffectsPanel
          toolId={toolId}
          params={params}
          pixelArtPalette={pixelArtPalette}
          onChange={onChange}
        />
      );
  }
}
