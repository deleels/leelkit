import {
  SOCIAL_GRADIENT_SWATCHES,
  type BackgroundMode,
  type ImageFitMode,
  type TextAlignMode
} from '../../engines/social-canvas';
import type { LoadedImageAsset } from './m7-2-shared';

export interface SocialCanvasControlsProps {
  isAvatar: boolean;
  isGeneralMaker: boolean;
  width: number;
  height: number;
  onWidthChange: (val: number) => void;
  onHeightChange: (val: number) => void;
  headline: string;
  onHeadlineChange: (val: string) => void;
  subhead: string;
  onSubheadChange: (val: string) => void;
  badge: string;
  onBadgeChange: (val: string) => void;
  textAlign: TextAlignMode;
  onTextAlignChange: (val: TextAlignMode) => void;
  headlineSize: number;
  onHeadlineSizeChange: (val: number) => void;
  subheadSize: number;
  onSubheadSizeChange: (val: number) => void;
  fontFamily: string;
  onFontFamilyChange: (val: string) => void;
  bgMode: BackgroundMode;
  onBgModeChange: (val: BackgroundMode) => void;
  colorA: string;
  onColorAChange: (val: string) => void;
  colorB: string;
  onColorBChange: (val: string) => void;
  textColor: string;
  onTextColorChange: (val: string) => void;
  onApplySwatch: (swatch: (typeof SOCIAL_GRADIENT_SWATCHES)[number]) => void;
  gradientAngle: number;
  onGradientAngleChange: (val: number) => void;
  patternDots: boolean;
  onPatternDotsChange: (val: boolean) => void;
  borderFrame: boolean;
  onBorderFrameChange: (val: boolean) => void;
  ringWidth: number;
  onRingWidthChange: (val: number) => void;
  ringColor: string;
  onRingColorChange: (val: string) => void;
  imageAsset: LoadedImageAsset | null;
  imageFit: ImageFitMode;
  onImageFitChange: (val: ImageFitMode) => void;
  imageOpacity: number;
  onImageOpacityChange: (val: number) => void;
  imageZoom: number;
  onImageZoomChange: (val: number) => void;
  scrimOpacity: number;
  onScrimOpacityChange: (val: number) => void;
  imageOffsetX: number;
  onImageOffsetXChange: (val: number) => void;
  imageOffsetY: number;
  onImageOffsetYChange: (val: number) => void;
}

export function SocialCanvasControls(props: SocialCanvasControlsProps) {
  const {
    isAvatar,
    isGeneralMaker,
    width,
    height,
    onWidthChange,
    onHeightChange,
    headline,
    onHeadlineChange,
    subhead,
    onSubheadChange,
    badge,
    onBadgeChange,
    textAlign,
    onTextAlignChange,
    headlineSize,
    onHeadlineSizeChange,
    subheadSize,
    onSubheadSizeChange,
    fontFamily,
    onFontFamilyChange,
    bgMode,
    onBgModeChange,
    colorA,
    onColorAChange,
    colorB,
    onColorBChange,
    textColor,
    onTextColorChange,
    onApplySwatch,
    gradientAngle,
    onGradientAngleChange,
    patternDots,
    onPatternDotsChange,
    borderFrame,
    onBorderFrameChange,
    ringWidth,
    onRingWidthChange,
    ringColor,
    onRingColorChange,
    imageAsset,
    imageFit,
    onImageFitChange,
    imageOpacity,
    onImageOpacityChange,
    imageZoom,
    onImageZoomChange,
    scrimOpacity,
    onScrimOpacityChange,
    imageOffsetX,
    onImageOffsetXChange,
    imageOffsetY,
    onImageOffsetYChange
  } = props;

  return (
    <div className="lg:col-span-5 jk-surface p-4 space-y-4">
      <div className="space-y-2.5">
        <div className="font-mono-jk text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
          Text &amp; Typography
        </div>
        <label className="block space-y-1">
          <span className="text-xs font-bold">Headline</span>
          <input
            id="m72-headline-input"
            type="text"
            value={headline}
            onChange={(e) => onHeadlineChange(e.target.value)}
            className="jk-input py-1.5 text-sm font-bold"
            placeholder="Enter headline..."
          />
        </label>
        {!isAvatar && (
          <>
            <label className="block space-y-1">
              <span className="text-xs font-bold">Subheadline</span>
              <textarea
                id="m72-subhead-input"
                rows={2}
                value={subhead}
                onChange={(e) => onSubheadChange(e.target.value)}
                className="jk-input py-1.5 text-xs resize-y"
                placeholder="Supporting description..."
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-xs font-bold">Badge / Eyebrow</span>
                <input
                  type="text"
                  value={badge}
                  onChange={(e) => onBadgeChange(e.target.value)}
                  className="jk-input py-1 text-xs font-mono-jk"
                  placeholder="NEW"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold">Alignment</span>
                <select
                  aria-label="Text alignment"
                  value={textAlign}
                  onChange={(e) => onTextAlignChange(e.target.value as TextAlignMode)}
                  className="jk-select w-full py-1 text-xs"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </label>
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-xs font-bold">Headline Size ({headlineSize}px)</span>
            <input
              type="range"
              min={24}
              max={isAvatar ? 320 : 128}
              value={headlineSize}
              onChange={(e) => onHeadlineSizeChange(Number(e.target.value))}
              className="w-full"
            />
          </label>
          {!isAvatar ? (
            <label className="block space-y-1">
              <span className="text-xs font-bold">Subhead Size ({subheadSize}px)</span>
              <input
                type="range"
                min={14}
                max={64}
                value={subheadSize}
                onChange={(e) => onSubheadSizeChange(Number(e.target.value))}
                className="w-full"
              />
            </label>
          ) : (
            <label className="block space-y-1">
              <span className="text-xs font-bold">Font Family</span>
              <select
                aria-label="Font family"
                value={fontFamily}
                onChange={(e) => onFontFamilyChange(e.target.value)}
                className="jk-select w-full py-1 text-xs"
              >
                <option value="'Space Grotesk Variable', system-ui, sans-serif">Space Grotesk</option>
                <option value="'JetBrains Mono Variable', monospace">JetBrains Mono</option>
                <option value="'Noto Sans Variable', system-ui, sans-serif">Noto Sans</option>
                <option value="Georgia, serif">Editorial Serif</option>
              </select>
            </label>
          )}
        </div>

        {!isAvatar && (
          <label className="block space-y-1">
            <span className="text-xs font-bold">Font Family</span>
            <select
              aria-label="Font family"
              value={fontFamily}
              onChange={(e) => onFontFamilyChange(e.target.value)}
              className="jk-select w-full py-1 text-xs"
            >
              <option value="'Space Grotesk Variable', system-ui, sans-serif">Space Grotesk</option>
              <option value="'JetBrains Mono Variable', monospace">JetBrains Mono</option>
              <option value="'Noto Sans Variable', system-ui, sans-serif">Noto Sans</option>
              <option value="Georgia, serif">Editorial Serif</option>
            </select>
          </label>
        )}
      </div>

      {/* Background Swatches & Colors */}
      <div className="pt-3 space-y-2.5" style={{ borderBlockStart: 'var(--border)' }}>
        <div className="font-mono-jk text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
          Background &amp; Theme
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SOCIAL_GRADIENT_SWATCHES.map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              onClick={() => onApplySwatch(swatch)}
              className="px-2 py-1 text-[11px] font-bold jk-tactile-sm cursor-pointer"
              style={{
                background: `linear-gradient(135deg, ${swatch.colorA}, ${swatch.colorB})`,
                color: swatch.textColor,
                borderRadius: 'var(--radius-sm)'
              }}
            >
              {swatch.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold">Mode</span>
            <select
              aria-label="Background mode"
              value={bgMode}
              onChange={(e) => onBgModeChange(e.target.value as BackgroundMode)}
              className="jk-select w-full py-1 text-xs"
            >
              <option value="linear-gradient">Linear</option>
              <option value="radial-gradient">Radial</option>
              <option value="solid">Solid</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold">Color A</span>
            <input
              type="color"
              aria-label="Background color A"
              value={colorA}
              onChange={(e) => onColorAChange(e.target.value)}
              className="w-full h-8 cursor-pointer border border-[var(--line)] rounded"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold">Color B</span>
            <input
              type="color"
              aria-label="Background color B"
              value={colorB}
              onChange={(e) => onColorBChange(e.target.value)}
              className="w-full h-8 cursor-pointer border border-[var(--line)] rounded"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold">Text Color</span>
            <input
              type="color"
              aria-label="Text color"
              value={textColor}
              onChange={(e) => onTextColorChange(e.target.value)}
              className="w-full h-8 cursor-pointer border border-[var(--line)] rounded"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
          {bgMode === 'linear-gradient' && (
            <label className="inline-flex items-center gap-1.5">
              <span>Angle {gradientAngle}°</span>
              <input
                type="range"
                min={0}
                max={360}
                value={gradientAngle}
                onChange={(e) => onGradientAngleChange(Number(e.target.value))}
                className="w-24"
              />
            </label>
          )}
          {!isAvatar && (
            <>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={patternDots}
                  onChange={(e) => onPatternDotsChange(e.target.checked)}
                />
                <span>Dot Grid</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={borderFrame}
                  onChange={(e) => onBorderFrameChange(e.target.checked)}
                />
                <span>Accent Frame</span>
              </label>
            </>
          )}
        </div>
      </div>

      {/* Avatar Ring Controls, Custom Size, or Image Overlay Controls */}
      {(isAvatar || imageAsset || isGeneralMaker) && (
        <div className="pt-3 space-y-2.5" style={{ borderBlockStart: 'var(--border)' }}>
          {isGeneralMaker && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold">Custom Width</span>
                <input
                  type="number"
                  min={64}
                  max={4096}
                  value={width}
                  onChange={(e) => onWidthChange(Math.max(64, Math.min(4096, Number(e.target.value) || 64)))}
                  className="jk-input py-1 text-xs font-mono-jk"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold">Custom Height</span>
                <input
                  type="number"
                  min={64}
                  max={4096}
                  value={height}
                  onChange={(e) => onHeightChange(Math.max(64, Math.min(4096, Number(e.target.value) || 64)))}
                  className="jk-input py-1 text-xs font-mono-jk"
                />
              </label>
            </div>
          )}

          {isAvatar && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold">Ring Thickness ({ringWidth}px)</span>
                <input
                  type="range"
                  min={0}
                  max={64}
                  value={ringWidth}
                  onChange={(e) => onRingWidthChange(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold">Ring Color</span>
                <input
                  type="color"
                  aria-label="Avatar ring color"
                  value={ringColor}
                  onChange={(e) => onRingColorChange(e.target.value)}
                  className="w-full h-8 cursor-pointer border border-[var(--line)] rounded"
                />
              </label>
            </div>
          )}

          {imageAsset && (
            <div className="space-y-2">
              <div className="font-mono-jk text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
                Overlay Image ({imageAsset.width}×{imageAsset.height})
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">Fit Mode</span>
                  <select
                    aria-label="Image fit mode"
                    value={imageFit}
                    onChange={(e) => onImageFitChange(e.target.value as ImageFitMode)}
                    className="jk-select w-full py-1 text-xs"
                  >
                    <option value="cover">Cover</option>
                    <option value="contain">Contain</option>
                    <option value="fill">Stretch Fill</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">Opacity ({Math.round(imageOpacity * 100)}%)</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={imageOpacity}
                    onChange={(e) => onImageOpacityChange(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">Zoom ({imageZoom.toFixed(2)}×)</span>
                  <input
                    type="range"
                    min={0.4}
                    max={2.5}
                    step={0.05}
                    value={imageZoom}
                    onChange={(e) => onImageZoomChange(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">Dark Scrim ({Math.round(scrimOpacity * 100)}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={0.8}
                    step={0.05}
                    value={scrimOpacity}
                    onChange={(e) => onScrimOpacityChange(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">Pan X</span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={imageOffsetX}
                    onChange={(e) => onImageOffsetXChange(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">Pan Y</span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={imageOffsetY}
                    onChange={(e) => onImageOffsetYChange(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
