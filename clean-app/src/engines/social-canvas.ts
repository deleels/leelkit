import { zipSync } from 'fflate';

export type SocialCanvasSlug =
  | 'instagram-post-image'
  | 'instagram-story-image'
  | 'linkedin-banner-image'
  | 'linkedin-post-image'
  | 'og-image-maker'
  | 'profile-picture-maker'
  | 'social-image-maker'
  | 'x-header-image'
  | 'x-post-image'
  | 'youtube-banner-image'
  | 'youtube-thumbnail-image';

export type SocialPresetId =
  | 'instagram-post'
  | 'instagram-story'
  | 'linkedin-banner'
  | 'linkedin-post'
  | 'og-image'
  | 'profile-picture'
  | 'x-header'
  | 'x-post'
  | 'youtube-banner'
  | 'youtube-thumbnail';

export interface SafeZoneBox {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  shape?: 'rect' | 'circle';
}

export interface SocialCanvasPreset {
  id: SocialPresetId;
  slug: SocialCanvasSlug;
  platform: string;
  label: string;
  width: number;
  height: number;
  aspectLabel: string;
  defaultHeadline: string;
  defaultSubhead: string;
  defaultBadge: string;
  safeZones: SafeZoneBox[];
}

export const SOCIAL_CANVAS_PRESETS: readonly SocialCanvasPreset[] = [
  {
    id: 'instagram-post',
    slug: 'instagram-post-image',
    platform: 'Instagram',
    label: 'Instagram Post (Square)',
    width: 1080,
    height: 1080,
    aspectLabel: '1:1',
    defaultHeadline: 'Ship Fast. Own Your Stack.',
    defaultSubhead: 'Everything processed 100% locally inside your browser.',
    defaultBadge: 'CAROUSEL · 01',
    safeZones: [
      { label: 'Safe Text Margin', x: 90, y: 90, width: 900, height: 900, color: '#6ee7b7' }
    ]
  },
  {
    id: 'instagram-story',
    slug: 'instagram-story-image',
    platform: 'Instagram',
    label: 'Instagram Story / Reel',
    width: 1080,
    height: 1920,
    aspectLabel: '9:16',
    defaultHeadline: 'New Local Tool Drop',
    defaultSubhead: 'Swipe up or tap the link sticker to try it offline.',
    defaultBadge: 'STORY',
    safeZones: [
      { label: 'Story Safe Area (No UI Overlap)', x: 80, y: 250, width: 920, height: 1370, color: '#6ee7b7' }
    ]
  },
  {
    id: 'linkedin-banner',
    slug: 'linkedin-banner-image',
    platform: 'LinkedIn',
    label: 'LinkedIn Profile Banner',
    width: 1584,
    height: 396,
    aspectLabel: '4:1',
    defaultHeadline: 'Building Privacy-First Developer Tools',
    defaultSubhead: 'Open source · Local-first · Zero server uploads',
    defaultBadge: '@ARORABUILDS',
    safeZones: [
      { label: 'Text Safe Area (Right of Avatar)', x: 460, y: 40, width: 1060, height: 316, color: '#6ee7b7' },
      { label: 'Avatar Overlap Zone', x: 48, y: 180, width: 280, height: 216, color: '#ff6b5e', shape: 'circle' }
    ]
  },
  {
    id: 'linkedin-post',
    slug: 'linkedin-post-image',
    platform: 'LinkedIn',
    label: 'LinkedIn Feed Image',
    width: 1200,
    height: 627,
    aspectLabel: '1.91:1',
    defaultHeadline: '5 Browser APIs That Replace Backend Servers',
    defaultSubhead: 'Canvas, Web Crypto, IndexedDB, WebAssembly & Workers.',
    defaultBadge: 'ENGINEERING',
    safeZones: [
      { label: 'Feed Safe Margin', x: 72, y: 64, width: 1056, height: 499, color: '#6ee7b7' }
    ]
  },
  {
    id: 'og-image',
    slug: 'og-image-maker',
    platform: 'Open Graph',
    label: 'Open Graph / Social Link Card',
    width: 1200,
    height: 630,
    aspectLabel: '1.91:1',
    defaultHeadline: 'Jellykit Site — 548+ Local Browser Tools',
    defaultSubhead: 'Images, PDFs, Data, Code & Social graphics with zero uploads.',
    defaultBadge: 'JELLYKITSITE.GITHUB.IO',
    safeZones: [
      { label: 'OG Card Safe Area', x: 72, y: 64, width: 1056, height: 502, color: '#6ee7b7' }
    ]
  },
  {
    id: 'profile-picture',
    slug: 'profile-picture-maker',
    platform: 'Avatar',
    label: 'Profile Picture / Avatar',
    width: 800,
    height: 800,
    aspectLabel: '1:1',
    defaultHeadline: 'JK',
    defaultSubhead: '',
    defaultBadge: '',
    safeZones: [
      { label: 'Circular Avatar Crop', x: 40, y: 40, width: 720, height: 720, color: '#ffd84d', shape: 'circle' }
    ]
  },
  {
    id: 'x-header',
    slug: 'x-header-image',
    platform: 'X (Twitter)',
    label: 'X Profile Header',
    width: 1500,
    height: 500,
    aspectLabel: '3:1',
    defaultHeadline: 'Crafting Fast Local-First Software',
    defaultSubhead: 'Follow @arorabuilds for weekly browser tool releases',
    defaultBadge: 'BUILDER',
    safeZones: [
      { label: 'Header Safe Area', x: 80, y: 60, width: 1340, height: 360, color: '#6ee7b7' },
      { label: 'Avatar Overlap Zone', x: 60, y: 260, width: 280, height: 240, color: '#ff6b5e', shape: 'circle' }
    ]
  },
  {
    id: 'x-post',
    slug: 'x-post-image',
    platform: 'X (Twitter)',
    label: 'X Post Image (16:9)',
    width: 1200,
    height: 675,
    aspectLabel: '16:9',
    defaultHeadline: 'Zero Server Costs. 100% Client-Side.',
    defaultSubhead: 'Export crisp 16:9 visuals in PNG, JPG, or WebP right here.',
    defaultBadge: 'THREAD',
    safeZones: [
      { label: 'Timeline Safe Area', x: 72, y: 64, width: 1056, height: 547, color: '#6ee7b7' }
    ]
  },
  {
    id: 'youtube-banner',
    slug: 'youtube-banner-image',
    platform: 'YouTube',
    label: 'YouTube Channel Banner',
    width: 2560,
    height: 1440,
    aspectLabel: '16:9',
    defaultHeadline: 'DEEP DIVE TUTORIALS',
    defaultSubhead: 'New browser engineering & design videos every week',
    defaultBadge: 'SUBSCRIBE',
    safeZones: [
      { label: 'Desktop Max (2560×423)', x: 0, y: 508, width: 2560, height: 423, color: '#7fd8ff' },
      { label: 'Tablet Safe (1855×423)', x: 352, y: 508, width: 1855, height: 423, color: '#ffd84d' },
      { label: 'All-Device Safe Zone (1546×423)', x: 507, y: 508, width: 1546, height: 423, color: '#6ee7b7' }
    ]
  },
  {
    id: 'youtube-thumbnail',
    slug: 'youtube-thumbnail-image',
    platform: 'YouTube',
    label: 'YouTube Video Thumbnail',
    width: 1280,
    height: 720,
    aspectLabel: '16:9',
    defaultHeadline: '548 TOOLS IN ONE BROWSER APP',
    defaultSubhead: 'No backend. No tracking. Pure speed.',
    defaultBadge: 'LOCAL-FIRST',
    safeZones: [
      { label: 'Title Safe Area', x: 64, y: 56, width: 1152, height: 608, color: '#6ee7b7' },
      { label: 'Timestamp Badge Zone', x: 1080, y: 616, width: 168, height: 72, color: '#ff6b5e' }
    ]
  }
] as const;

export function getPresetForSlug(slug: string): SocialCanvasPreset {
  if (slug === 'social-image-maker') {
    return SOCIAL_CANVAS_PRESETS.find((p) => p.id === 'og-image') ?? SOCIAL_CANVAS_PRESETS[0];
  }
  return SOCIAL_CANVAS_PRESETS.find((p) => p.slug === slug) ?? SOCIAL_CANVAS_PRESETS[0];
}

export function getPresetById(id: SocialPresetId): SocialCanvasPreset {
  return SOCIAL_CANVAS_PRESETS.find((p) => p.id === id) ?? SOCIAL_CANVAS_PRESETS[0];
}

export type BackgroundMode = 'solid' | 'linear-gradient' | 'radial-gradient';
export type ImageFitMode = 'cover' | 'contain' | 'fill';
export type TextAlignMode = 'left' | 'center' | 'right';
export type ExportImageFormat = 'png' | 'jpeg' | 'webp';

export interface GradientSwatch {
  id: string;
  label: string;
  colorA: string;
  colorB: string;
  textColor: string;
  accentColor: string;
}

export const SOCIAL_GRADIENT_SWATCHES: readonly GradientSwatch[] = [
  { id: 'neo-sun', label: 'Neo Sun', colorA: '#ffd84d', colorB: '#ffa94d', textColor: '#111111', accentColor: '#111111' },
  { id: 'mint-sky', label: 'Mint Sky', colorA: '#6ee7b7', colorB: '#7fd8ff', textColor: '#111111', accentColor: '#111111' },
  { id: 'obsidian', label: 'Obsidian Ink', colorA: '#141413', colorB: '#2a2a27', textColor: '#f4f0e8', accentColor: '#ffd84d' },
  { id: 'coral-pink', label: 'Coral Pop', colorA: '#ff6b5e', colorB: '#ff5c8a', textColor: '#ffffff', accentColor: '#ffd84d' },
  { id: 'electric', label: 'Electric Blue', colorA: '#5b7cfa', colorB: '#7fd8ff', textColor: '#ffffff', accentColor: '#ffd84d' },
  { id: 'lavender', label: 'Lavender Mint', colorA: '#c4b5fd', colorB: '#6ee7b7', textColor: '#111111', accentColor: '#111111' },
  { id: 'paper', label: 'Warm Paper', colorA: '#f4f0e8', colorB: '#eae4d7', textColor: '#111111', accentColor: '#5b7cfa' }
] as const;

export interface SocialCanvasRenderOptions {
  width: number;
  height: number;
  backgroundMode: BackgroundMode;
  colorA: string;
  colorB: string;
  gradientAngle: number;
  patternDots: boolean;
  headline: string;
  subhead: string;
  badge: string;
  textColor: string;
  accentColor: string;
  textAlign: TextAlignMode;
  headlineSize: number;
  subheadSize: number;
  fontFamily: string;
  image?: CanvasImageSource | null;
  imageWidth?: number;
  imageHeight?: number;
  imageFit: ImageFitMode;
  imageOpacity: number;
  imageZoom: number;
  imageOffsetX: number;
  imageOffsetY: number;
  scrimOpacity: number;
  circularMask?: boolean;
  ringWidth?: number;
  ringColor?: string;
  showSafeZones?: boolean;
  safeZones?: readonly SafeZoneBox[];
  borderFrame?: boolean;
}

export interface DrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeImageFitRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  fit: ImageFitMode,
  zoom = 1,
  offsetX = 0,
  offsetY = 0
): DrawRect {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const safeDstW = Math.max(1, dstW);
  const safeDstH = Math.max(1, dstH);
  const safeZoom = Math.max(0.1, zoom);

  if (fit === 'fill') {
    const w = safeDstW * safeZoom;
    const h = safeDstH * safeZoom;
    return {
      x: (safeDstW - w) / 2 + offsetX * (safeDstW * 0.5),
      y: (safeDstH - h) / 2 + offsetY * (safeDstH * 0.5),
      width: w,
      height: h
    };
  }

  const scaleX = safeDstW / safeSrcW;
  const scaleY = safeDstH / safeSrcH;
  const baseScale = fit === 'cover' ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
  const finalScale = baseScale * safeZoom;
  const drawW = safeSrcW * finalScale;
  const drawH = safeSrcH * finalScale;

  return {
    x: (safeDstW - drawW) / 2 + offsetX * (safeDstW * 0.4),
    y: (safeDstH - drawH) / 2 + offsetY * (safeDstH * 0.4),
    width: drawW,
    height: drawH
  };
}

export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  const paragraphs = cleaned.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function paintBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: SocialCanvasRenderOptions
): void {
  if (opts.backgroundMode === 'solid') {
    ctx.fillStyle = opts.colorA;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (opts.backgroundMode === 'radial-gradient') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    grad.addColorStop(0, opts.colorA);
    grad.addColorStop(1, opts.colorB);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const rad = (opts.gradientAngle * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const halfDiag = Math.sqrt(w * w + h * h) / 2;
  const dx = Math.cos(rad) * halfDiag;
  const dy = Math.sin(rad) * halfDiag;
  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  grad.addColorStop(0, opts.colorA);
  grad.addColorStop(1, opts.colorB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

export function renderSocialCanvas(
  canvas: HTMLCanvasElement,
  opts: SocialCanvasRenderOptions
): { width: number; height: number } {
  const w = Math.max(64, Math.min(4096, Math.round(opts.width)));
  const h = Math.max(64, Math.min(4096, Math.round(opts.height)));
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: w, height: h };

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (opts.circularMask) {
    const cx = w / 2;
    const cy = h / 2;
    const ring = Math.max(0, Math.min(80, opts.ringWidth ?? 0));
    const outerRadius = Math.min(w, h) / 2 - 4;
    const innerRadius = Math.max(20, outerRadius - ring);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    paintBackground(ctx, w, h, opts);
    if (opts.image && opts.imageWidth && opts.imageHeight) {
      const rect = computeImageFitRect(
        opts.imageWidth,
        opts.imageHeight,
        w,
        h,
        opts.imageFit,
        opts.imageZoom,
        opts.imageOffsetX,
        opts.imageOffsetY
      );
      ctx.globalAlpha = Math.max(0, Math.min(1, opts.imageOpacity));
      ctx.drawImage(opts.image, rect.x, rect.y, rect.width, rect.height);
      ctx.globalAlpha = 1;
    }

    if (opts.headline.trim()) {
      ctx.fillStyle = opts.textColor;
      ctx.font = `800 ${Math.round(opts.headlineSize)}px ${opts.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.headline.trim(), cx, cy);
    }
    ctx.restore();

    if (ring > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius - ring / 2, 0, Math.PI * 2);
      ctx.lineWidth = ring;
      ctx.strokeStyle = opts.ringColor || opts.accentColor;
      ctx.stroke();
    }
  } else {
    paintBackground(ctx, w, h, opts);

    if (opts.patternDots) {
      ctx.save();
      ctx.fillStyle = opts.textColor;
      ctx.globalAlpha = 0.08;
      const step = Math.max(24, Math.round(Math.min(w, h) / 18));
      for (let py = step; py < h; py += step) {
        for (let px = step; px < w; px += step) {
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (opts.image && opts.imageWidth && opts.imageHeight) {
      const rect = computeImageFitRect(
        opts.imageWidth,
        opts.imageHeight,
        w,
        h,
        opts.imageFit,
        opts.imageZoom,
        opts.imageOffsetX,
        opts.imageOffsetY
      );
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, opts.imageOpacity));
      ctx.drawImage(opts.image, rect.x, rect.y, rect.width, rect.height);
      ctx.restore();
    }

    if (opts.scrimOpacity > 0) {
      ctx.save();
      ctx.fillStyle = '#111111';
      ctx.globalAlpha = Math.max(0, Math.min(0.85, opts.scrimOpacity));
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    const padX = Math.round(Math.max(48, w * 0.07));
    const maxTextW = Math.max(120, w - padX * 2);
    const scaleFactor = Math.min(w, h) / 630;
    const headFontPx = Math.max(20, Math.round(opts.headlineSize * Math.max(0.75, Math.min(1.65, scaleFactor))));
    const subFontPx = Math.max(14, Math.round(opts.subheadSize * Math.max(0.75, Math.min(1.5, scaleFactor))));

    ctx.textBaseline = 'top';
    ctx.textAlign = opts.textAlign;
    const anchorX =
      opts.textAlign === 'center' ? w / 2 : opts.textAlign === 'right' ? w - padX : padX;

    ctx.font = `800 ${headFontPx}px ${opts.fontFamily}`;
    const headLines = wrapCanvasText(ctx, opts.headline, maxTextW);

    ctx.font = `600 ${subFontPx}px ${opts.fontFamily}`;
    const subLines = wrapCanvasText(ctx, opts.subhead, maxTextW);

    const badgeText = opts.badge.trim();
    const badgeFontPx = Math.max(12, Math.round(subFontPx * 0.72));
    const badgeHeight = badgeText ? Math.round(badgeFontPx * 1.9) : 0;
    const headLineH = Math.round(headFontPx * 1.15);
    const subLineH = Math.round(subFontPx * 1.35);

    const totalBlockH =
      (badgeText ? badgeHeight + 20 : 0) +
      headLines.length * headLineH +
      (subLines.length > 0 ? 16 + subLines.length * subLineH : 0);

    let cursorY = Math.max(36, Math.round((h - totalBlockH) / 2));

    if (badgeText) {
      ctx.font = `700 ${badgeFontPx}px ${opts.fontFamily}`;
      const badgePadX = Math.round(badgeFontPx * 0.9);
      const badgeW = Math.min(maxTextW, ctx.measureText(badgeText).width + badgePadX * 2);
      const badgeX =
        opts.textAlign === 'center'
          ? w / 2 - badgeW / 2
          : opts.textAlign === 'right'
            ? w - padX - badgeW
            : padX;
      drawRoundedRectPath(ctx, badgeX, cursorY, badgeW, badgeHeight, 8);
      ctx.fillStyle = opts.accentColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#111111';
      ctx.stroke();

      ctx.fillStyle = opts.accentColor.toLowerCase() === '#111111' ? '#ffffff' : '#111111';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, badgeX + badgeW / 2, cursorY + badgeHeight / 2);
      ctx.textAlign = opts.textAlign;
      ctx.textBaseline = 'top';
      cursorY += badgeHeight + 20;
    }

    if (headLines.length > 0) {
      ctx.font = `800 ${headFontPx}px ${opts.fontFamily}`;
      ctx.fillStyle = opts.textColor;
      for (const line of headLines) {
        ctx.fillText(line, anchorX, cursorY);
        cursorY += headLineH;
      }
    }

    if (subLines.length > 0) {
      cursorY += 14;
      ctx.font = `600 ${subFontPx}px ${opts.fontFamily}`;
      ctx.fillStyle = opts.textColor;
      ctx.globalAlpha = 0.88;
      for (const line of subLines) {
        ctx.fillText(line, anchorX, cursorY);
        cursorY += subLineH;
      }
      ctx.globalAlpha = 1;
    }

    if (opts.borderFrame) {
      const inset = 18;
      ctx.lineWidth = 6;
      ctx.strokeStyle = opts.accentColor;
      ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    }
  }

  if (opts.showSafeZones && opts.safeZones && opts.safeZones.length > 0) {
    for (const zone of opts.safeZones) {
      ctx.save();
      ctx.strokeStyle = zone.color;
      ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) / 280));
      if (typeof ctx.setLineDash === 'function') {
        ctx.setLineDash([12, 8]);
      }
      if (zone.shape === 'circle') {
        const cx = zone.x + zone.width / 2;
        const cy = zone.y + zone.height / 2;
        const rx = Math.min(zone.width, zone.height) / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, rx, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);
      }

      if (typeof ctx.setLineDash === 'function') {
        ctx.setLineDash([]);
      }
      const tagFont = Math.max(14, Math.round(Math.min(w, h) / 36));
      ctx.font = `700 ${tagFont}px ${opts.fontFamily}`;
      const labelW = ctx.measureText(zone.label).width + 18;
      const labelH = tagFont + 12;
      const labelX = Math.max(8, Math.min(w - labelW - 8, zone.x + 8));
      const labelY = Math.max(8, Math.min(h - labelH - 8, zone.y + 8));
      ctx.fillStyle = 'rgba(17, 17, 17, 0.85)';
      ctx.fillRect(labelX, labelY, labelW, labelH);
      ctx.fillStyle = zone.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(zone.label, labelX + 9, labelY + labelH / 2);
      ctx.restore();
    }
  }

  ctx.restore();
  return { width: w, height: h };
}

export function renderResizedPresetCanvas(
  canvas: HTMLCanvasElement,
  preset: Pick<SocialCanvasPreset, 'width' | 'height' | 'label'>,
  sourceImage: CanvasImageSource | null,
  srcW: number,
  srcH: number,
  fit: ImageFitMode,
  bgColor: string
): { width: number; height: number } {
  canvas.width = preset.width;
  canvas.height = preset.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: preset.width, height: preset.height };

  ctx.save();
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, preset.width, preset.height);

  if (sourceImage && srcW > 0 && srcH > 0) {
    const rect = computeImageFitRect(srcW, srcH, preset.width, preset.height, fit, 1, 0, 0);
    ctx.drawImage(sourceImage, rect.x, rect.y, rect.width, rect.height);
  } else {
    ctx.fillStyle = '#111111';
    ctx.font = '800 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${preset.label} · ${preset.width}×${preset.height}`, preset.width / 2, preset.height / 2);
  }
  ctx.restore();
  return { width: preset.width, height: preset.height };
}

export function getExportMimeType(format: ExportImageFormat): string {
  if (format === 'jpeg') return 'image/jpeg';
  if (format === 'webp') return 'image/webp';
  return 'image/png';
}

export function exportCanvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportImageFormat,
  quality = 0.92
): Promise<Blob> {
  const mime = getExportMimeType(format);
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
            return;
          }
          try {
            const fallbackUrl = canvas.toDataURL(mime, quality);
            const base64 = fallbackUrl.split(',')[1] ?? '';
            const bin = atob(base64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            resolve(new Blob([bytes], { type: mime }));
          } catch (err) {
            reject(err);
          }
        },
        mime,
        quality
      );
      return;
    }

    try {
      const dataUrl = canvas.toDataURL(mime, quality);
      const base64 = dataUrl.split(',')[1] ?? '';
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      resolve(new Blob([bytes], { type: mime }));
    } catch (err) {
      reject(err);
    }
  });
}

export function buildResizedZipBytes(
  files: ReadonlyArray<{ filename: string; bytes: Uint8Array }>
): Uint8Array {
  const archive: Record<string, Uint8Array> = {};
  for (const entry of files) {
    archive[entry.filename] = entry.bytes;
  }
  return zipSync(archive, { level: 0 });
}

export interface OgMetaInput {
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  siteName?: string;
  twitterHandle?: string;
  width?: number;
  height?: number;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function generateOgMetaTags(input: OgMetaInput): string {
  const title = escapeHtmlAttr(input.title.trim() || 'Untitled Page');
  const desc = escapeHtmlAttr(input.description.trim() || 'Shared page preview');
  const url = escapeHtmlAttr(input.url.trim() || 'https://example.com/');
  const imageUrl = escapeHtmlAttr(input.imageUrl.trim() || 'https://example.com/og-image.png');
  const siteName = escapeHtmlAttr(input.siteName?.trim() || 'Jellykit Site');
  const width = Math.max(1, Math.round(input.width ?? 1200));
  const height = Math.max(1, Math.round(input.height ?? 630));
  const handle = input.twitterHandle?.trim();

  const lines = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${siteName}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${desc}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${imageUrl}" />`,
    `<meta property="og:image:width" content="${width}" />`,
    `<meta property="og:image:height" content="${height}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${desc}" />`,
    `<meta name="twitter:image" content="${imageUrl}" />`
  ];

  if (handle) {
    const normalizedHandle = handle.startsWith('@') ? handle : `@${handle}`;
    lines.push(`<meta name="twitter:site" content="${escapeHtmlAttr(normalizedHandle)}" />`);
  }

  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* Social Copy Formatters & Analyzers                                         */
/* -------------------------------------------------------------------------- */

const BOLD_UPPER_START = 0x1d5d4; // Mathematical Sans-Serif Bold A
const BOLD_LOWER_START = 0x1d5ee;
const BOLD_DIGIT_START = 0x1d7ec;
const ITALIC_UPPER_START = 0x1d608; // Mathematical Sans-Serif Italic A
const ITALIC_LOWER_START = 0x1d622;

export function toUnicodeBold(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      out += String.fromCodePoint(BOLD_UPPER_START + (code - 65));
    } else if (code >= 97 && code <= 122) {
      out += String.fromCodePoint(BOLD_LOWER_START + (code - 97));
    } else if (code >= 48 && code <= 57) {
      out += String.fromCodePoint(BOLD_DIGIT_START + (code - 48));
    } else {
      out += ch;
    }
  }
  return out;
}

export function toUnicodeItalic(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      out += String.fromCodePoint(ITALIC_UPPER_START + (code - 65));
    } else if (code >= 97 && code <= 122) {
      out += String.fromCodePoint(ITALIC_LOWER_START + (code - 97));
    } else {
      out += ch;
    }
  }
  return out;
}

export interface CaptionFormatOptions {
  bulletStyle: 'none' | 'dot' | 'arrow' | 'check';
  preserveSpacing: boolean;
  boldFirstLine: boolean;
  convertMarkdownInline: boolean;
  ctaLine?: string;
  hashtagsLine?: string;
}

const BULLET_CHAR: Record<CaptionFormatOptions['bulletStyle'], string> = {
  none: '',
  dot: '• ',
  arrow: '→ ',
  check: '✓ '
};

export function formatSocialCaption(rawText: string, opts: CaptionFormatOptions): {
  formatted: string;
  charCount: number;
  lineCount: number;
} {
  const normalized = rawText.replace(/\r\n/g, '\n');
  let lines = normalized.split('\n').map((line) => line.replace(/[ \t]+$/g, ''));

  if (opts.convertMarkdownInline) {
    lines = lines.map((line) =>
      line
        .replace(/\*\*([^*\n]+)\*\*/g, (_, inner: string) => toUnicodeBold(inner))
        .replace(/\*([^*\n]+)\*/g, (_, inner: string) => toUnicodeItalic(inner))
    );
  }

  if (opts.bulletStyle !== 'none') {
    const prefix = BULLET_CHAR[opts.bulletStyle];
    lines = lines.map((line) => {
      if (/^\s*[-*•]\s+/.test(line)) {
        return line.replace(/^\s*[-*•]\s+/, prefix);
      }
      return line;
    });
  }

  if (opts.boldFirstLine) {
    const firstNonEmptyIdx = lines.findIndex((l) => l.trim().length > 0);
    if (firstNonEmptyIdx !== -1) {
      lines[firstNonEmptyIdx] = toUnicodeBold(lines[firstNonEmptyIdx]);
    }
  }

  const cta = opts.ctaLine?.trim();
  const tags = opts.hashtagsLine?.trim();
  if (cta) {
    if (lines.length > 0 && lines[lines.length - 1].trim() !== '') lines.push('');
    lines.push(cta);
  }
  if (tags) {
    if (lines.length > 0 && lines[lines.length - 1].trim() !== '') lines.push('');
    lines.push(tags);
  }

  if (opts.preserveSpacing) {
    lines = lines.map((line) => (line.trim() === '' ? '\u2063' : line));
  }

  const formatted = lines.join('\n').trim();
  return {
    formatted,
    charCount: Array.from(formatted).length,
    lineCount: formatted ? formatted.split('\n').length : 0
  };
}

export type HashtagCaseStyle = 'lower' | 'camel' | 'pascal';

export interface HashtagFormatOptions {
  caseStyle: HashtagCaseStyle;
  includeHash: boolean;
  deduplicate: boolean;
  sortAlphabetical: boolean;
  separator: 'space' | 'newline';
  maxCount?: number;
}

function splitTagWords(rawToken: string): string[] {
  const cleaned = rawToken.replace(/^#+/, '').replace(/[^\p{L}\p{N}_-]+/gu, ' ').trim();
  if (!cleaned) return [];
  return cleaned
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_-]+/)
    .filter(Boolean);
}

export function formatHashtags(rawInput: string, opts: HashtagFormatOptions): {
  formatted: string;
  tags: string[];
  duplicatesRemoved: number;
} {
  const rawTokens = rawInput
    .split(/[\s,;|\n\r]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const built: string[] = [];
  const seen = new Set<string>();
  let duplicatesRemoved = 0;

  for (const token of rawTokens) {
    const words = splitTagWords(token);
    if (words.length === 0) continue;

    let body = '';
    if (opts.caseStyle === 'lower') {
      body = words.map((w) => w.toLowerCase()).join('');
    } else if (opts.caseStyle === 'pascal') {
      body = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    } else {
      body = words
        .map((w, idx) =>
          idx === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
        )
        .join('');
    }

    if (!body) continue;
    const dedupeKey = body.toLowerCase();
    if (opts.deduplicate && seen.has(dedupeKey)) {
      duplicatesRemoved++;
      continue;
    }
    seen.add(dedupeKey);
    built.push(opts.includeHash ? `#${body}` : body);
  }

  let finalTags = opts.sortAlphabetical
    ? [...built].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
    : built;

  if (opts.maxCount && opts.maxCount > 0) {
    finalTags = finalTags.slice(0, opts.maxCount);
  }

  const sep = opts.separator === 'newline' ? '\n' : ' ';
  return {
    formatted: finalTags.join(sep),
    tags: finalTags,
    duplicatesRemoved
  };
}

export interface LineBreakOptions {
  spacerMode: 'invisible' | 'dot' | 'dash' | 'clean-only';
  trimTrailingSpaces: boolean;
  collapseExcessiveBlanks: boolean;
}

export function formatLineBreaks(rawInput: string, opts: LineBreakOptions): {
  formatted: string;
  blankLinesPreserved: number;
  lineCount: number;
} {
  const lines = rawInput.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let consecutiveBlanks = 0;
  let blankLinesPreserved = 0;

  const spacerChar =
    opts.spacerMode === 'invisible'
      ? '\u2063'
      : opts.spacerMode === 'dot'
        ? '.'
        : opts.spacerMode === 'dash'
          ? '—'
          : '';

  for (const rawLine of lines) {
    const line = opts.trimTrailingSpaces ? rawLine.replace(/[ \t]+$/g, '') : rawLine;
    if (line.trim() === '') {
      consecutiveBlanks++;
      if (opts.collapseExcessiveBlanks && consecutiveBlanks > 2) {
        continue;
      }
      if (opts.spacerMode === 'clean-only') {
        out.push('');
      } else {
        out.push(spacerChar);
        blankLinesPreserved++;
      }
    } else {
      consecutiveBlanks = 0;
      out.push(line);
    }
  }

  const formatted = out.join('\n');
  return {
    formatted,
    blankLinesPreserved,
    lineCount: formatted ? formatted.split('\n').length : 0
  };
}

export interface PlatformLimitResult {
  id: string;
  platform: string;
  surface: string;
  limit: number;
  used: number;
  remaining: number;
  percent: number;
  overLimit: boolean;
}

export interface SocialCharacterAnalysis {
  chars: number;
  charsNoSpaces: number;
  words: number;
  lines: number;
  hashtags: number;
  mentions: number;
  urls: number;
  xWeightedChars: number;
  platforms: PlatformLimitResult[];
}

const PLATFORM_LIMIT_SPECS: ReadonlyArray<{
  id: string;
  platform: string;
  surface: string;
  limit: number;
  useXWeighted?: boolean;
}> = [
  { id: 'x-post', platform: 'X (Twitter)', surface: 'Standard Post', limit: 280, useXWeighted: true },
  { id: 'x-premium', platform: 'X (Twitter)', surface: 'Premium Post', limit: 25000, useXWeighted: true },
  { id: 'instagram-caption', platform: 'Instagram', surface: 'Caption', limit: 2200 },
  { id: 'instagram-bio', platform: 'Instagram', surface: 'Bio', limit: 150 },
  { id: 'linkedin-post', platform: 'LinkedIn', surface: 'Feed Post', limit: 3000 },
  { id: 'tiktok-caption', platform: 'TikTok', surface: 'Caption', limit: 4000 },
  { id: 'youtube-title', platform: 'YouTube', surface: 'Video Title', limit: 100 },
  { id: 'youtube-desc', platform: 'YouTube', surface: 'Description', limit: 5000 },
  { id: 'threads-post', platform: 'Threads', surface: 'Post', limit: 500 }
];

export function analyzeSocialCharacterCounts(text: string): SocialCharacterAnalysis {
  const chars = Array.from(text).length;
  const charsNoSpaces = Array.from(text.replace(/\s/g, '')).length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const lines = text ? text.split(/\r?\n/).length : 0;
  const hashtags = (text.match(/(?:^|\s)#[\p{L}\p{N}_]+/gu) ?? []).length;
  const mentions = (text.match(/(?:^|\s)@[\p{L}\p{N}_.]+/gu) ?? []).length;
  const urlMatches = text.match(/https?:\/\/[^\s]+/gi) ?? [];
  const urls = urlMatches.length;

  // X shortens every t.co URL to 23 weighted characters
  let xWeightedChars = chars;
  for (const u of urlMatches) {
    xWeightedChars = xWeightedChars - Array.from(u).length + 23;
  }
  xWeightedChars = Math.max(0, xWeightedChars);

  const platforms: PlatformLimitResult[] = PLATFORM_LIMIT_SPECS.map((spec) => {
    const used = spec.useXWeighted ? xWeightedChars : chars;
    const remaining = spec.limit - used;
    const percent = Math.min(100, Math.round((used / spec.limit) * 100));
    return {
      id: spec.id,
      platform: spec.platform,
      surface: spec.surface,
      limit: spec.limit,
      used,
      remaining,
      percent,
      overLimit: used > spec.limit
    };
  });

  return {
    chars,
    charsNoSpaces,
    words,
    lines,
    hashtags,
    mentions,
    urls,
    xWeightedChars,
    platforms
  };
}

export type ThreadNumberingStyle = '1/N' | '(1)' | '1.' | 'none';
export type ThreadNumberPosition = 'end' | 'start';

export interface ThreadSplitOptions {
  maxLength: number;
  numberingStyle: ThreadNumberingStyle;
  numberPosition: ThreadNumberPosition;
  respectManualBreaks: boolean;
}

export interface ThreadPostItem {
  index: number;
  text: string;
  charCount: number;
}

function formatThreadMarker(index: number, total: number, style: ThreadNumberingStyle): string {
  if (style === 'none') return '';
  if (style === '1/N') return `${index}/${total}`;
  if (style === '(1)') return `(${index})`;
  return `${index}.`;
}

function chunkTextByWords(text: string, maxChunkLen: number): string[] {
  const safeMax = Math.max(20, maxChunkLen);
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      if (word.length <= safeMax) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += safeMax) {
          const slice = word.slice(i, i + safeMax);
          if (slice.length === safeMax && i + safeMax < word.length) {
            chunks.push(slice);
          } else {
            current = slice;
          }
        }
      }
      continue;
    }

    const candidate = `${current} ${word}`;
    if (candidate.length <= safeMax) {
      current = candidate;
    } else {
      chunks.push(current);
      if (word.length <= safeMax) {
        current = word;
      } else {
        current = '';
        for (let i = 0; i < word.length; i += safeMax) {
          const slice = word.slice(i, i + safeMax);
          if (i + safeMax < word.length) {
            chunks.push(slice);
          } else {
            current = slice;
          }
        }
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function splitIntoThread(rawText: string, opts: ThreadSplitOptions): ThreadPostItem[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const maxLength = Math.max(40, Math.min(5000, Math.round(opts.maxLength)));
  const sections = opts.respectManualBreaks
    ? normalized.split(/\n\s*---\s*\n/).map((s) => s.trim()).filter(Boolean)
    : [normalized];

  // Iteratively converge on marker reserve (e.g. " 10/12" is 6 chars)
  let markerReserve = opts.numberingStyle === 'none' ? 0 : 8;
  let rawChunks: string[] = [];

  for (let pass = 0; pass < 3; pass++) {
    const budget = Math.max(20, maxLength - markerReserve);
    rawChunks = [];
    for (const section of sections) {
      const paragraphs = section.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      let currentBlock = '';
      for (const para of paragraphs) {
        const paraCandidate = currentBlock ? `${currentBlock}\n\n${para}` : para;
        if (paraCandidate.length <= budget) {
          currentBlock = paraCandidate;
        } else {
          if (currentBlock) {
            rawChunks.push(currentBlock);
            currentBlock = '';
          }
          if (para.length <= budget) {
            currentBlock = para;
          } else {
            rawChunks.push(...chunkTextByWords(para, budget));
          }
        }
      }
      if (currentBlock) rawChunks.push(currentBlock);
    }

    const total = rawChunks.length;
    const maxMarkerLen =
      opts.numberingStyle === 'none'
        ? 0
        : formatThreadMarker(total, total, opts.numberingStyle).length + 1;
    if (maxMarkerLen === markerReserve) break;
    markerReserve = maxMarkerLen;
  }

  const total = rawChunks.length;
  return rawChunks.map((body, idx) => {
    const marker = formatThreadMarker(idx + 1, total, opts.numberingStyle);
    const fullText = !marker
      ? body
      : opts.numberPosition === 'start'
        ? `${marker} ${body}`
        : `${body} ${marker}`;
    return {
      index: idx + 1,
      text: fullText,
      charCount: Array.from(fullText).length
    };
  });
}
