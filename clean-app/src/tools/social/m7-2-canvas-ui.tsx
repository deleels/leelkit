import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Eye, EyeOff, ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  exportCanvasToBlob,
  generateOgMetaTags,
  getPresetById,
  getPresetForSlug,
  renderSocialCanvas,
  SOCIAL_CANVAS_PRESETS,
  type BackgroundMode,
  type ExportImageFormat,
  type ImageFitMode,
  type SocialCanvasSlug,
  type SocialPresetId,
  type TextAlignMode
} from '../../engines/social-canvas';
import { SocialCanvasControls } from './m7-2-canvas-controls';
import { copyToClipboard, downloadBlob, loadImageFile, type LoadedImageAsset } from './m7-2-shared';

export function SocialCanvasWorkspace({
  toolKind,
  initialFile,
  onClearInitialFile
}: {
  toolKind: SocialCanvasSlug;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialPreset = useMemo(() => getPresetForSlug(toolKind), [toolKind]);
  const [presetId, setPresetId] = useState<SocialPresetId>(initialPreset.id);
  const activePreset = useMemo(() => getPresetById(presetId), [presetId]);

  const [width, setWidth] = useState(initialPreset.width);
  const [height, setHeight] = useState(initialPreset.height);
  const [bgMode, setBgMode] = useState<BackgroundMode>('linear-gradient');
  const [colorA, setColorA] = useState('#ffd84d');
  const [colorB, setColorB] = useState('#ffa94d');
  const [gradientAngle, setGradientAngle] = useState(135);
  const [patternDots, setPatternDots] = useState(true);
  const [borderFrame, setBorderFrame] = useState(false);

  const [headline, setHeadline] = useState(initialPreset.defaultHeadline);
  const [subhead, setSubhead] = useState(initialPreset.defaultSubhead);
  const [badge, setBadge] = useState(initialPreset.defaultBadge);
  const [textColor, setTextColor] = useState('#111111');
  const [accentColor, setAccentColor] = useState('#6ee7b7');
  const [textAlign, setTextAlign] = useState<TextAlignMode>('left');
  const [headlineSize, setHeadlineSize] = useState(64);
  const [subheadSize, setSubheadSize] = useState(28);
  const [fontFamily, setFontFamily] = useState("'Space Grotesk Variable', system-ui, sans-serif");

  const [imageAsset, setImageAsset] = useState<LoadedImageAsset | null>(null);
  const [imageFit, setImageFit] = useState<ImageFitMode>('cover');
  const [imageOpacity, setImageOpacity] = useState(1);
  const [imageZoom, setImageZoom] = useState(1);
  const [imageOffsetX, setImageOffsetX] = useState(0);
  const [imageOffsetY, setImageOffsetY] = useState(0);
  const [scrimOpacity, setScrimOpacity] = useState(0);
  const [imageError, setImageError] = useState('');

  const [ringWidth, setRingWidth] = useState(18);
  const [ringColor, setRingColor] = useState('#111111');
  const [showSafeZones, setShowSafeZones] = useState(true);

  const [ogUrl, setOgUrl] = useState('https://jellykitsite.github.io/');
  const [ogImageUrl, setOgImageUrl] = useState('https://jellykitsite.github.io/og.png');
  const [ogSiteName, setOgSiteName] = useState('Jellykit Site');
  const [ogTwitter, setOgTwitter] = useState('@arorabuilds');
  const [copiedOg, setCopiedOg] = useState(false);

  const isAvatar = toolKind === 'profile-picture-maker';
  const isOgMaker = toolKind === 'og-image-maker';
  const isGeneralMaker = toolKind === 'social-image-maker';
  const isYoutubeBanner = toolKind === 'youtube-banner-image';

  useEffect(() => {
    const nextPreset = getPresetForSlug(toolKind);
    setPresetId(nextPreset.id);
    setWidth(nextPreset.width);
    setHeight(nextPreset.height);
    setHeadline(nextPreset.defaultHeadline);
    setSubhead(nextPreset.defaultSubhead);
    setBadge(nextPreset.defaultBadge);
    setTextAlign(toolKind === 'profile-picture-maker' ? 'center' : 'left');
    setHeadlineSize(toolKind === 'profile-picture-maker' ? 220 : 64);
    setSubheadSize(28);
    setImageError('');
  }, [toolKind]);

  useEffect(() => {
    return () => {
      if (imageAsset?.objectUrl) {
        URL.revokeObjectURL(imageAsset.objectUrl);
      }
    };
  }, [imageAsset]);

  useEffect(() => {
    if (!initialFile) return;
    let alive = true;
    void loadImageFile(initialFile)
      .then((asset) => {
        if (!alive) {
          URL.revokeObjectURL(asset.objectUrl);
          return;
        }
        setImageAsset(asset);
        setImageError('');
        onClearInitialFile?.();
      })
      .catch((err: unknown) => {
        if (alive) {
          setImageError(err instanceof Error ? err.message : 'Unable to load image');
          onClearInitialFile?.();
        }
      });
    return () => {
      alive = false;
    };
  }, [initialFile, onClearInitialFile]);

  const buildRenderOptions = (withGuides: boolean) => ({
    width,
    height,
    backgroundMode: bgMode,
    colorA,
    colorB,
    gradientAngle,
    patternDots,
    headline,
    subhead,
    badge,
    textColor,
    accentColor,
    textAlign,
    headlineSize,
    subheadSize,
    fontFamily,
    image: imageAsset?.element ?? null,
    imageWidth: imageAsset?.width ?? 0,
    imageHeight: imageAsset?.height ?? 0,
    imageFit,
    imageOpacity,
    imageZoom,
    imageOffsetX,
    imageOffsetY,
    scrimOpacity,
    circularMask: isAvatar,
    ringWidth: isAvatar ? ringWidth : 0,
    ringColor,
    showSafeZones: withGuides,
    safeZones: activePreset.safeZones,
    borderFrame
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dims = renderSocialCanvas(canvas, buildRenderOptions(showSafeZones));
    setStatusText(
      `${activePreset.label} · ${dims.width}×${dims.height}px${showSafeZones ? ' · Safe guides visible' : ''}`
    );
  });

  const handlePresetChange = (nextId: SocialPresetId) => {
    const p = getPresetById(nextId);
    setPresetId(p.id);
    setWidth(p.width);
    setHeight(p.height);
  };

  const handleImagePick = (file: File | undefined) => {
    if (!file) return;
    void loadImageFile(file)
      .then((asset) => {
        setImageAsset(asset);
        setImageError('');
      })
      .catch((err: unknown) => {
        setImageError(err instanceof Error ? err.message : 'Unable to decode image');
      });
  };

  const handleDownload = async (format: ExportImageFormat) => {
    const exportCanvas = document.createElement('canvas');
    renderSocialCanvas(exportCanvas, buildRenderOptions(false));
    const blob = await exportCanvasToBlob(exportCanvas, format, 0.92);
    const ext = format === 'jpeg' ? 'jpg' : format;
    downloadBlob(blob, `${toolKind}-${width}x${height}.${ext}`);
  };

  const ogSnippet = useMemo(
    () =>
      generateOgMetaTags({
        title: headline,
        description: subhead,
        url: ogUrl,
        imageUrl: ogImageUrl,
        siteName: ogSiteName,
        twitterHandle: ogTwitter,
        width,
        height
      }),
    [headline, subhead, ogUrl, ogImageUrl, ogSiteName, ogTwitter, width, height]
  );

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="Upload overlay image"
        className="sr-only"
        onChange={(e) => {
          handleImagePick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        {isGeneralMaker && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Preset:</span>
            <select
              aria-label="Canvas preset"
              value={presetId}
              onChange={(e) => handlePresetChange(e.target.value as SocialPresetId)}
              className="jk-select py-1 text-xs"
            >
              {SOCIAL_CANVAS_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.width}×{p.height})
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="inline-flex items-center gap-1.5 text-xs font-bold font-mono-jk px-2.5 py-1 bg-[var(--bg-subtle)] rounded border border-[var(--ink)]">
          <span>{width}×{height}px</span>
          <span className="text-[var(--ink-muted)]">({activePreset.aspectLabel})</span>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-sky)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{imageAsset ? 'Replace Image' : 'Upload Image'}</span>
        </button>

        {imageAsset && (
          <button
            type="button"
            onClick={() => setImageAsset(null)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear Image</span>
          </button>
        )}

        <button
          type="button"
          data-testid="m72-safe-guide-toggle"
          onClick={() => setShowSafeZones((v) => !v)}
          aria-pressed={showSafeZones}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold jk-tactile-sm cursor-pointer ${
            showSafeZones ? 'bg-[var(--accent-yellow)] text-[#111111]' : 'bg-[var(--surface)]'
          }`}
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {showSafeZones ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>Safe Guides: {showSafeZones ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setWidth(activePreset.width);
            setHeight(activePreset.height);
            setHeadline(activePreset.defaultHeadline);
            setSubhead(activePreset.defaultSubhead);
            setBadge(activePreset.defaultBadge);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Text</span>
        </button>

        <div className="ms-auto flex flex-wrap items-center gap-2">
          {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              data-testid={`m72-export-${fmt}`}
              onClick={() => void handleDownload(fmt)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
                fmt === 'png' ? 'bg-[var(--accent-mint)] text-[#111111]' : 'bg-[var(--surface)]'
              }`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{fmt === 'jpeg' ? 'JPG' : fmt.toUpperCase()}</span>
            </button>
          ))}
        </div>
      </div>

      {imageError && (
        <div className="p-3 bg-[var(--accent-coral)] text-[#111111] text-xs font-bold jk-surface">
          {imageError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <SocialCanvasControls
          isAvatar={isAvatar}
          isGeneralMaker={isGeneralMaker}
          width={width}
          height={height}
          onWidthChange={setWidth}
          onHeightChange={setHeight}
          headline={headline}
          onHeadlineChange={setHeadline}
          subhead={subhead}
          onSubheadChange={setSubhead}
          badge={badge}
          onBadgeChange={setBadge}
          textAlign={textAlign}
          onTextAlignChange={setTextAlign}
          headlineSize={headlineSize}
          onHeadlineSizeChange={setHeadlineSize}
          subheadSize={subheadSize}
          onSubheadSizeChange={setSubheadSize}
          fontFamily={fontFamily}
          onFontFamilyChange={setFontFamily}
          bgMode={bgMode}
          onBgModeChange={setBgMode}
          colorA={colorA}
          onColorAChange={setColorA}
          colorB={colorB}
          onColorBChange={setColorB}
          textColor={textColor}
          onTextColorChange={setTextColor}
          onApplySwatch={(swatch) => {
            setColorA(swatch.colorA);
            setColorB(swatch.colorB);
            setTextColor(swatch.textColor);
            setAccentColor(swatch.accentColor);
          }}
          gradientAngle={gradientAngle}
          onGradientAngleChange={setGradientAngle}
          patternDots={patternDots}
          onPatternDotsChange={setPatternDots}
          borderFrame={borderFrame}
          onBorderFrameChange={setBorderFrame}
          ringWidth={ringWidth}
          onRingWidthChange={setRingWidth}
          ringColor={ringColor}
          onRingColorChange={setRingColor}
          imageAsset={imageAsset}
          imageFit={imageFit}
          onImageFitChange={setImageFit}
          imageOpacity={imageOpacity}
          onImageOpacityChange={setImageOpacity}
          imageZoom={imageZoom}
          onImageZoomChange={setImageZoom}
          scrimOpacity={scrimOpacity}
          onScrimOpacityChange={setScrimOpacity}
          imageOffsetX={imageOffsetX}
          onImageOffsetXChange={setImageOffsetX}
          imageOffsetY={imageOffsetY}
          onImageOffsetYChange={setImageOffsetY}
        />

        <div className="lg:col-span-7 space-y-4">
          <div className="jk-surface flex flex-col overflow-hidden">
            <div
              className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
              style={{ borderBlockEnd: 'var(--border)' }}
            >
              <span className="font-mono-jk text-xs font-extrabold uppercase">
                Live Canvas Preview · {activePreset.platform}
              </span>
              <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
                Guides are excluded from exported files
              </span>
            </div>
            <div className="p-4 flex items-center justify-center bg-[var(--bg-subtle)]/50 min-h-[340px] overflow-auto">
              <canvas
                ref={canvasRef}
                data-testid="m72-social-canvas"
                className="max-w-full max-h-[520px] w-auto h-auto block border-2 border-[#111111]"
              />
            </div>

            {isYoutubeBanner && (
              <div
                className="px-3 py-2 bg-[var(--surface)] text-xs flex flex-wrap gap-3 font-mono-jk"
                style={{ borderBlockStart: 'var(--border)' }}
              >
                <span className="font-bold">Safe Zones:</span>
                <span className="text-[#0f766e] font-bold">■ Mobile / All-Device (1546×423)</span>
                <span className="text-[#b45309] font-bold">■ Tablet (1855×423)</span>
                <span className="text-[#0369a1] font-bold">■ Desktop Max (2560×423)</span>
              </div>
            )}
          </div>

          {isOgMaker && (
            <div className="jk-surface p-4 space-y-3" data-testid="m72-og-meta-panel">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mono-jk text-xs font-extrabold uppercase">
                  Open Graph &amp; Twitter Card HTML Snippet
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    void copyToClipboard(ogSnippet).then((ok) => {
                      if (ok) {
                        setCopiedOg(true);
                        window.setTimeout(() => setCopiedOg(false), 1500);
                      }
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--accent-yellow)] text-[#111111] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {copiedOg ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{copiedOg ? 'Copied Tags' : 'Copy HTML Tags'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">Canonical Page URL</span>
                  <input
                    type="url"
                    value={ogUrl}
                    onChange={(e) => setOgUrl(e.target.value)}
                    className="jk-input py-1 text-xs font-mono-jk"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">Hosted OG Image URL</span>
                  <input
                    type="url"
                    value={ogImageUrl}
                    onChange={(e) => setOgImageUrl(e.target.value)}
                    className="jk-input py-1 text-xs font-mono-jk"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">Site Name</span>
                  <input
                    type="text"
                    value={ogSiteName}
                    onChange={(e) => setOgSiteName(e.target.value)}
                    className="jk-input py-1 text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold">X / Twitter Handle</span>
                  <input
                    type="text"
                    value={ogTwitter}
                    onChange={(e) => setOgTwitter(e.target.value)}
                    className="jk-input py-1 text-xs font-mono-jk"
                  />
                </label>
              </div>
              <pre
                data-testid="m72-og-meta-code"
                className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-[11px] overflow-x-auto rounded border border-[var(--ink)] select-all"
              >
                {ogSnippet}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
