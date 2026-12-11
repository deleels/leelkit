import exifr from 'exifr';
import { strToU8, zipSync } from 'fflate';

export type ImageExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export interface PhotoCropRect {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  w: number; // 0..1 normalized
  h: number; // 0..1 normalized
}

export interface PhotoBrushStroke {
  id: string;
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>; // 0..1 normalized
}

export interface PhotoTextAnnotation {
  id: string;
  text: string;
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  size: number; // px relative to 800px base
  color: string;
  bgColor?: string;
}

export interface PhotoAdjustments {
  brightness: number; // 0..200 (100 = normal)
  contrast: number; // 0..200 (100 = normal)
  saturation: number; // 0..200 (100 = normal)
  blur: number; // 0..20 px
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  crop: PhotoCropRect;
}

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  crop: { x: 0, y: 0, w: 1, h: 1 }
};

export type RedactMode = 'solid' | 'blur' | 'pixelate';

export interface RedactionBox {
  id: string;
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  width: number; // 0..1 normalized
  height: number; // 0..1 normalized
  mode: RedactMode;
  color?: string;
  strength?: number;
}

export type MockupKind = 'studio' | 'browser' | 'laptop' | 'phone' | 'macos' | 'windows';

export interface MockupOptions {
  kind: MockupKind;
  padding: number;
  borderRadius: number;
  shadow: number;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number;
  theme: 'light' | 'dark';
  title: string;
  url: string;
  showWatermarkBadge?: boolean;
}

export interface StitchLayoutItem {
  width: number;
  height: number;
  name?: string;
}

export interface StitchLayoutOptions {
  direction: 'horizontal' | 'vertical' | 'grid';
  columns?: number;
  gap?: number;
  padding?: number;
  align?: 'start' | 'center' | 'end';
  matchScale?: boolean;
  labelHeight?: number;
}

export interface StitchPlacement {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  labelY?: number;
  name?: string;
}

export interface StitchLayoutResult {
  canvasWidth: number;
  canvasHeight: number;
  placements: StitchPlacement[];
}

export interface ParsedImageMetadata {
  fileName: string;
  mimeType: string;
  byteSize: number;
  format: string;
  width: number | null;
  height: number | null;
  aspectRatio: string | null;
  exif: Record<string, unknown>;
  gps: { latitude: number; longitude: number } | null;
  sections: Array<{ group: string; entries: Array<{ key: string; value: string }> }>;
  hasMetadata: boolean;
}

export interface StripMetadataResult {
  cleaned: Uint8Array;
  format: 'png' | 'jpeg' | 'unknown';
  removedChunks: string[];
  originalBytes: number;
  cleanedBytes: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createSampleSvgDataUrl(
  variant: 'dashboard' | 'photo' | 'after' | 'portrait' = 'dashboard',
  width = 960,
  height = 600
): string {
  let body = '';
  if (variant === 'photo') {
    body = `
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5b7cfa"/>
          <stop offset="55%" stop-color="#7fd8ff"/>
          <stop offset="100%" stop-color="#ffd84d"/>
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#sky)"/>
      <circle cx="${width * 0.76}" cy="${height * 0.28}" r="${height * 0.13}" fill="#ffd84d" stroke="#111111" stroke-width="5"/>
      <polygon points="0,${height} ${width * 0.34},${height * 0.42} ${width * 0.68},${height}" fill="#6ee7b7" stroke="#111111" stroke-width="5"/>
      <polygon points="${width * 0.36},${height} ${width * 0.68},${height * 0.36} ${width},${height}" fill="#ff6b5e" stroke="#111111" stroke-width="5"/>
      <rect x="44" y="40" width="290" height="58" rx="10" fill="#ffffff" stroke="#111111" stroke-width="4"/>
      <text x="64" y="77" font-family="sans-serif" font-weight="800" font-size="24" fill="#111111">JELLYKIT SAMPLE</text>
    `;
  } else if (variant === 'after') {
    body = `
      <defs>
        <linearGradient id="sky2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ff5c8a"/>
          <stop offset="55%" stop-color="#c4b5fd"/>
          <stop offset="100%" stop-color="#6ee7b7"/>
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#sky2)"/>
      <circle cx="${width * 0.76}" cy="${height * 0.28}" r="${height * 0.13}" fill="#ffffff" stroke="#111111" stroke-width="5"/>
      <polygon points="0,${height} ${width * 0.34},${height * 0.42} ${width * 0.68},${height}" fill="#ffd84d" stroke="#111111" stroke-width="5"/>
      <polygon points="${width * 0.36},${height} ${width * 0.68},${height * 0.36} ${width},${height}" fill="#5b7cfa" stroke="#111111" stroke-width="5"/>
      <rect x="44" y="40" width="290" height="58" rx="10" fill="#111111" stroke="#ffffff" stroke-width="4"/>
      <text x="64" y="77" font-family="sans-serif" font-weight="800" font-size="24" fill="#ffd84d">AFTER EDITING</text>
    `;
  } else if (variant === 'portrait') {
    body = `
      <rect width="${width}" height="${height}" fill="#f4f0e8"/>
      <rect x="28" y="28" width="${width - 56}" height="${height - 56}" rx="18" fill="#ffd84d" stroke="#111111" stroke-width="6"/>
      <circle cx="${width / 2}" cy="${height * 0.38}" r="${Math.min(width, height) * 0.16}" fill="#ffffff" stroke="#111111" stroke-width="6"/>
      <path d="M ${width * 0.28} ${height * 0.84} C ${width * 0.28} ${height * 0.58}, ${width * 0.72} ${height * 0.58}, ${width * 0.72} ${height * 0.84} Z" fill="#6ee7b7" stroke="#111111" stroke-width="6"/>
    `;
  } else {
    body = `
      <rect width="${width}" height="${height}" fill="#f4f0e8"/>
      <rect x="36" y="32" width="${width - 72}" height="74" rx="12" fill="#ffd84d" stroke="#111111" stroke-width="4"/>
      <text x="64" y="78" font-family="sans-serif" font-weight="800" font-size="28" fill="#111111">JELLYKIT STUDIO · LOCAL WORKSPACE</text>
      <rect x="36" y="128" width="${(width - 96) * 0.38}" height="${height - 172}" rx="12" fill="#ffffff" stroke="#111111" stroke-width="4"/>
      <rect x="60" y="156" width="180" height="24" rx="6" fill="#6ee7b7" stroke="#111111" stroke-width="3"/>
      <rect x="60" y="200" width="240" height="18" rx="4" fill="#eae4d7"/>
      <rect x="60" y="232" width="200" height="18" rx="4" fill="#eae4d7"/>
      <rect x="60" y="276" width="240" height="140" rx="10" fill="#c4b5fd" stroke="#111111" stroke-width="3"/>
      <rect x="${60 + (width - 96) * 0.38}" y="128" width="${(width - 96) * 0.62}" height="${height - 172}" rx="12" fill="#ffffff" stroke="#111111" stroke-width="4"/>
      <rect x="${88 + (width - 96) * 0.38}" y="160" width="420" height="220" rx="10" fill="#7fd8ff" stroke="#111111" stroke-width="3"/>
      <text x="${112 + (width - 96) * 0.38}" y="220" font-family="monospace" font-weight="700" font-size="22" fill="#111111">API_KEY=jk_demo_secret_9821</text>
      <text x="${112 + (width - 96) * 0.38}" y="264" font-family="monospace" font-weight="700" font-size="20" fill="#111111">Email: user@example.local</text>
      <rect x="${88 + (width - 96) * 0.38}" y="406" width="180" height="48" rx="8" fill="#ff6b5e" stroke="#111111" stroke-width="3"/>
      <text x="${118 + (width - 96) * 0.38}" y="438" font-family="sans-serif" font-weight="800" font-size="18" fill="#111111">100% OFFLINE</text>
    `;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as Data URL'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image'));
    img.src = src;
  });
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: ImageExportFormat = 'image/png',
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas export failed'));
      },
      mime,
      quality
    );
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(text: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export function buildCssFilterString(adj: Pick<PhotoAdjustments, 'brightness' | 'contrast' | 'saturation' | 'blur'>): string {
  const parts: string[] = [];
  if (adj.brightness !== 100) parts.push(`brightness(${adj.brightness}%)`);
  if (adj.contrast !== 100) parts.push(`contrast(${adj.contrast}%)`);
  if (adj.saturation !== 100) parts.push(`saturate(${adj.saturation}%)`);
  if (adj.blur > 0) parts.push(`blur(${adj.blur}px)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function applyPixelAdjustments(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  adj: Pick<PhotoAdjustments, 'brightness' | 'contrast' | 'saturation' | 'blur'>
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  const bScale = adj.brightness / 100;
  const cFactor = adj.contrast / 100;
  const sFactor = adj.saturation / 100;

  for (let i = 0; i < rgba.length; i += 4) {
    let r = rgba[i] * bScale;
    let g = rgba[i + 1] * bScale;
    let b = rgba[i + 2] * bScale;

    r = (r - 128) * cFactor + 128;
    g = (g - 128) * cFactor + 128;
    b = (b - 128) * cFactor + 128;

    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = luma + (r - luma) * sFactor;
    g = luma + (g - luma) * sFactor;
    b = luma + (b - luma) * sFactor;

    out[i] = clamp(Math.round(r), 0, 255);
    out[i + 1] = clamp(Math.round(g), 0, 255);
    out[i + 2] = clamp(Math.round(b), 0, 255);
    out[i + 3] = rgba[i + 3];
  }

  const radius = Math.round(clamp(adj.blur, 0, 12));
  if (radius > 0 && width > 0 && height > 0) {
    const blurred = new Uint8ClampedArray(out.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sa = 0;
        let count = 0;
        const y0 = Math.max(0, y - radius);
        const y1 = Math.min(height - 1, y + radius);
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(width - 1, x + radius);
        for (let ny = y0; ny <= y1; ny++) {
          for (let nx = x0; nx <= x1; nx++) {
            const idx = (ny * width + nx) * 4;
            sr += out[idx];
            sg += out[idx + 1];
            sb += out[idx + 2];
            sa += out[idx + 3];
            count++;
          }
        }
        const dst = (y * width + x) * 4;
        blurred[dst] = Math.round(sr / count);
        blurred[dst + 1] = Math.round(sg / count);
        blurred[dst + 2] = Math.round(sb / count);
        blurred[dst + 3] = Math.round(sa / count);
      }
    }
    return blurred;
  }

  return out;
}

export function renderPhotoStudioToCanvas(
  img: HTMLImageElement,
  adj: PhotoAdjustments,
  strokes: readonly PhotoBrushStroke[],
  texts: readonly PhotoTextAnnotation[]
): HTMLCanvasElement {
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const sx = clamp(adj.crop.x, 0, 0.95) * srcW;
  const sy = clamp(adj.crop.y, 0, 0.95) * srcH;
  const sw = Math.max(8, clamp(adj.crop.w, 0.05, 1 - adj.crop.x) * srcW);
  const sh = Math.max(8, clamp(adj.crop.h, 0.05, 1 - adj.crop.y) * srcH);

  const quarterTurns = adj.rotation === 90 || adj.rotation === 270;
  const outW = Math.round(quarterTurns ? sh : sw);
  const outH = Math.round(quarterTurns ? sw : sh);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.save();
  ctx.filter = buildCssFilterString(adj);
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((adj.rotation * Math.PI) / 180);
  ctx.scale(adj.flipH ? -1 : 1, adj.flipV ? -1 : 1);
  ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  ctx.restore();

  const scaleFactor = Math.max(0.5, outW / 800);
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size * scaleFactor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    stroke.points.forEach((pt, idx) => {
      const px = pt.x * outW;
      const py = pt.y * outH;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    if (stroke.points.length === 1) {
      const pt = stroke.points[0];
      ctx.lineTo(pt.x * outW + 0.1, pt.y * outH + 0.1);
    }
    ctx.stroke();
    ctx.restore();
  }

  for (const item of texts) {
    if (!item.text.trim()) continue;
    ctx.save();
    const fontSize = Math.round(item.size * scaleFactor);
    ctx.font = `800 ${fontSize}px sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const px = item.x * outW;
    const py = item.y * outH;
    if (item.bgColor) {
      const m = ctx.measureText(item.text);
      const padX = fontSize * 0.45;
      const padY = fontSize * 0.28;
      ctx.fillStyle = item.bgColor;
      ctx.fillRect(
        px - m.width / 2 - padX,
        py - fontSize / 2 - padY,
        m.width + padX * 2,
        fontSize + padY * 2
      );
    }
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, px, py);
    ctx.restore();
  }

  return canvas;
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0
    ];
  }
  return [17, 17, 17];
}

export function applyRedactionsToPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  boxes: readonly RedactionBox[]
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  for (const box of boxes) {
    const x0 = clamp(Math.floor(box.x * width), 0, width);
    const y0 = clamp(Math.floor(box.y * height), 0, height);
    const x1 = clamp(Math.ceil((box.x + box.width) * width), x0, width);
    const y1 = clamp(Math.ceil((box.y + box.height) * height), y0, height);
    if (x1 <= x0 || y1 <= y0) continue;

    if (box.mode === 'solid') {
      const [cr, cg, cb] = parseHexToRgb(box.color ?? '#111111');
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = (y * width + x) * 4;
          out[idx] = cr;
          out[idx + 1] = cg;
          out[idx + 2] = cb;
          out[idx + 3] = 255;
        }
      }
    } else if (box.mode === 'pixelate') {
      const block = Math.max(4, Math.round(box.strength ?? 14));
      for (let by = y0; by < y1; by += block) {
        for (let bx = x0; bx < x1; bx += block) {
          const bw = Math.min(block, x1 - bx);
          const bh = Math.min(block, y1 - by);
          let sr = 0;
          let sg = 0;
          let sb = 0;
          let count = 0;
          for (let py = by; py < by + bh; py++) {
            for (let px = bx; px < bx + bw; px++) {
              const idx = (py * width + px) * 4;
              sr += out[idx];
              sg += out[idx + 1];
              sb += out[idx + 2];
              count++;
            }
          }
          const ar = Math.round(sr / count);
          const ag = Math.round(sg / count);
          const ab = Math.round(sb / count);
          for (let py = by; py < by + bh; py++) {
            for (let px = bx; px < bx + bw; px++) {
              const idx = (py * width + px) * 4;
              out[idx] = ar;
              out[idx + 1] = ag;
              out[idx + 2] = ab;
            }
          }
        }
      }
    } else {
      // Box blur pass inside redaction box
      const radius = Math.max(3, Math.round(box.strength ?? 8));
      const copy = new Uint8ClampedArray(out);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          let sr = 0;
          let sg = 0;
          let sb = 0;
          let count = 0;
          const ry0 = Math.max(y0, y - radius);
          const ry1 = Math.min(y1 - 1, y + radius);
          const rx0 = Math.max(x0, x - radius);
          const rx1 = Math.min(x1 - 1, x + radius);
          for (let ny = ry0; ny <= ry1; ny += 2) {
            for (let nx = rx0; nx <= rx1; nx += 2) {
              const idx = (ny * width + nx) * 4;
              sr += copy[idx];
              sg += copy[idx + 1];
              sb += copy[idx + 2];
              count++;
            }
          }
          const dst = (y * width + x) * 4;
          out[dst] = Math.round(sr / count);
          out[dst + 1] = Math.round(sg / count);
          out[dst + 2] = Math.round(sb / count);
        }
      }
    }
  }
  return out;
}

export function renderRedactedCanvas(
  img: HTMLImageElement,
  boxes: readonly RedactionBox[]
): HTMLCanvasElement {
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.drawImage(img, 0, 0, w, h);
  if (boxes.length === 0) return canvas;
  const imgData = ctx.getImageData(0, 0, w, h);
  const redacted = applyRedactionsToPixels(imgData.data, w, h, boxes);
  imgData.data.set(redacted);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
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

export function renderMockupToCanvas(
  img: HTMLImageElement,
  opts: MockupOptions
): HTMLCanvasElement {
  const imgW = Math.max(160, Math.min(1400, img.naturalWidth || img.width));
  const scale = imgW / Math.max(1, img.naturalWidth || img.width);
  const imgH = Math.max(120, Math.round((img.naturalHeight || img.height) * scale));

  const pad = Math.max(16, opts.padding);
  const isDark = opts.theme === 'dark';
  const chromeBg = isDark ? '#1e1e22' : '#ffffff';
  const chromeSub = isDark ? '#2c2c32' : '#f1ede4';
  const chromeText = isDark ? '#f4f0e8' : '#111111';
  const chromeBorder = isDark ? '#44444d' : '#111111';

  let topBarH = 0;
  let extraBottom = 0;
  let bezelX = 0;
  let bezelTop = 0;
  let bezelBottom = 0;

  if (opts.kind === 'browser') topBarH = 68;
  else if (opts.kind === 'macos' || opts.kind === 'windows') topBarH = 42;
  else if (opts.kind === 'laptop') {
    bezelX = 24;
    bezelTop = 28;
    bezelBottom = 20;
    extraBottom = 38;
  } else if (opts.kind === 'phone') {
    bezelX = 18;
    bezelTop = 44;
    bezelBottom = 38;
  }

  const cardW = imgW + bezelX * 2;
  const cardH = imgH + topBarH + bezelTop + bezelBottom;
  const totalW = cardW + pad * 2 + (opts.kind === 'laptop' ? 80 : 0);
  const totalH = cardH + pad * 2 + extraBottom;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(totalW);
  canvas.height = Math.round(totalH);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Backdrop gradient
  const rad = (opts.gradientAngle * Math.PI) / 180;
  const cx = totalW / 2;
  const cy = totalH / 2;
  const rLen = Math.hypot(totalW, totalH) / 2;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * rLen,
    cy - Math.sin(rad) * rLen,
    cx + Math.cos(rad) * rLen,
    cy + Math.sin(rad) * rLen
  );
  grad.addColorStop(0, opts.gradientStart);
  grad.addColorStop(1, opts.gradientEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, totalW, totalH);

  const cardX = (totalW - cardW) / 2;
  const cardY = pad;

  // Drop shadow
  ctx.save();
  if (opts.shadow > 0) {
    ctx.shadowColor = 'rgba(0,0,0,0.34)';
    ctx.shadowBlur = opts.shadow * 1.4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(opts.shadow * 0.45);
  }
  const outerRadius = opts.kind === 'phone' ? Math.max(28, opts.borderRadius + 14) : opts.borderRadius;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, outerRadius);
  ctx.fillStyle = opts.kind === 'laptop' || opts.kind === 'phone' ? '#16161a' : chromeBg;
  ctx.fill();
  ctx.restore();

  // Clip inner card
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, outerRadius);
  ctx.clip();

  if (opts.kind === 'browser') {
    ctx.fillStyle = chromeSub;
    ctx.fillRect(cardX, cardY, cardW, topBarH);
    // Traffic dots
    const dotColors = ['#ff5f56', '#ffbd2e', '#27c93f'];
    dotColors.forEach((c, idx) => {
      ctx.beginPath();
      ctx.arc(cardX + 20 + idx * 18, cardY + 20, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    });
    // Tab
    drawRoundedRectPath(ctx, cardX + 86, cardY + 8, Math.min(220, cardW * 0.35), 26, 6);
    ctx.fillStyle = chromeBg;
    ctx.fill();
    ctx.fillStyle = chromeText;
    ctx.font = '700 12px sans-serif';
    ctx.fillText((opts.title || 'Jellykit Preview').slice(0, 26), cardX + 98, cardY + 25);
    // Address bar
    drawRoundedRectPath(ctx, cardX + 16, cardY + 38, cardW - 32, 22, 6);
    ctx.fillStyle = chromeBg;
    ctx.fill();
    ctx.fillStyle = isDark ? '#a1a1aa' : '#52525b';
    ctx.font = '600 12px monospace';
    ctx.fillText(opts.url || 'https://jellykitsite.github.io/', cardX + 26, cardY + 53);
    ctx.drawImage(img, cardX, cardY + topBarH, imgW, imgH);
  } else if (opts.kind === 'macos') {
    ctx.fillStyle = chromeSub;
    ctx.fillRect(cardX, cardY, cardW, topBarH);
    ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((c, idx) => {
      ctx.beginPath();
      ctx.arc(cardX + 22 + idx * 20, cardY + topBarH / 2, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    });
    ctx.fillStyle = chromeText;
    ctx.font = '700 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(opts.title || 'Untitled.png', cardX + cardW / 2, cardY + topBarH / 2 + 4);
    ctx.textAlign = 'start';
    ctx.drawImage(img, cardX, cardY + topBarH, imgW, imgH);
  } else if (opts.kind === 'windows') {
    ctx.fillStyle = chromeSub;
    ctx.fillRect(cardX, cardY, cardW, topBarH);
    // App square icon
    ctx.fillStyle = '#5b7cfa';
    ctx.fillRect(cardX + 14, cardY + 13, 16, 16);
    ctx.fillStyle = chromeText;
    ctx.font = '700 13px sans-serif';
    ctx.fillText(opts.title || 'Application Window', cardX + 38, cardY + 26);
    // Win caption buttons
    ctx.font = '700 14px monospace';
    ctx.fillText('—', cardX + cardW - 96, cardY + 26);
    ctx.strokeStyle = chromeText;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cardX + cardW - 62, cardY + 15, 11, 11);
    ctx.fillText('✕', cardX + cardW - 30, cardY + 26);
    ctx.drawImage(img, cardX, cardY + topBarH, imgW, imgH);
  } else if (opts.kind === 'laptop') {
    // Webcam dot
    ctx.beginPath();
    ctx.arc(cardX + cardW / 2, cardY + 14, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#3f3f46';
    ctx.fill();
    drawRoundedRectPath(ctx, cardX + bezelX, cardY + bezelTop, imgW, imgH, 6);
    ctx.clip();
    ctx.drawImage(img, cardX + bezelX, cardY + bezelTop, imgW, imgH);
  } else if (opts.kind === 'phone') {
    // Dynamic Island
    drawRoundedRectPath(ctx, cardX + cardW / 2 - 44, cardY + 14, 88, 16, 8);
    ctx.fillStyle = '#09090b';
    ctx.fill();
    // Screen
    ctx.save();
    drawRoundedRectPath(ctx, cardX + bezelX, cardY + bezelTop, imgW, imgH, 16);
    ctx.clip();
    ctx.drawImage(img, cardX + bezelX, cardY + bezelTop, imgW, imgH);
    ctx.restore();
    // Home indicator
    drawRoundedRectPath(ctx, cardX + cardW / 2 - 54, cardY + cardH - 18, 108, 5, 3);
    ctx.fillStyle = '#a1a1aa';
    ctx.fill();
  } else {
    // Neo-Brutalist Screenshot Studio
    ctx.drawImage(img, cardX, cardY, imgW, imgH);
  }
  ctx.restore();

  // Outer card crisp stroke
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, outerRadius);
  ctx.lineWidth = opts.kind === 'studio' ? 3 : 2;
  ctx.strokeStyle = opts.kind === 'laptop' || opts.kind === 'phone' ? '#27272a' : chromeBorder;
  ctx.stroke();
  ctx.restore();

  // Laptop lower chassis deck
  if (opts.kind === 'laptop') {
    const baseY = cardY + cardH - 2;
    const baseW = cardW + 80;
    const baseX = (totalW - baseW) / 2;
    drawRoundedRectPath(ctx, baseX, baseY, baseW, 24, 8);
    ctx.fillStyle = '#d4d4d8';
    ctx.fill();
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Notch indentation
    drawRoundedRectPath(ctx, totalW / 2 - 56, baseY, 112, 8, 4);
    ctx.fillStyle = '#a1a1aa';
    ctx.fill();
  }

  return canvas;
}

export function buildIcoFromPngs(entries: Array<{ size: number; pngBytes: Uint8Array }>): Uint8Array {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  const totalBytes = headerSize + entries.reduce((sum, e) => sum + e.pngBytes.length, 0);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  // ICONDIR header
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, count, true);

  let offset = headerSize;
  entries.forEach((entry, idx) => {
    const base = 6 + idx * 16;
    const dimByte = entry.size >= 256 ? 0 : entry.size;
    out[base] = dimByte; // width
    out[base + 1] = dimByte; // height
    out[base + 2] = 0; // palette count
    out[base + 3] = 0; // reserved
    view.setUint16(base + 4, 1, true); // color planes
    view.setUint16(base + 6, 32, true); // bpp
    view.setUint32(base + 8, entry.pngBytes.length, true); // image size
    view.setUint32(base + 12, offset, true); // offset
    out.set(entry.pngBytes, offset);
    offset += entry.pngBytes.length;
  });

  return out;
}

export function buildWebManifestJson(
  appName: string,
  shortName: string,
  themeColor: string,
  backgroundColor: string,
  sizes: readonly number[]
): string {
  const icons = sizes.map((size) => ({
    src: `/icons/icon-${size}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose: size >= 192 ? 'any maskable' : 'any'
  }));
  return JSON.stringify(
    {
      name: appName || 'Jellykit App',
      short_name: shortName || appName || 'Jellykit',
      start_url: '/',
      display: 'standalone',
      theme_color: themeColor,
      background_color: backgroundColor,
      icons
    },
    null,
    2
  );
}

export function buildFaviconHtmlSnippets(themeColor = '#ffd84d'): string {
  return [
    `<link rel="icon" type="image/x-icon" href="/favicon.ico" />`,
    `<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />`,
    `<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />`,
    `<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />`,
    `<link rel="manifest" href="/manifest.webmanifest" />`,
    `<meta name="theme-color" content="${escapeXml(themeColor)}" />`
  ].join('\n');
}

export function bundleZipWithFflate(files: Record<string, Uint8Array | string>): Uint8Array {
  const prepared: Record<string, Uint8Array> = {};
  for (const [path, content] of Object.entries(files)) {
    prepared[path] = typeof content === 'string' ? strToU8(content) : content;
  }
  return zipSync(prepared, { level: 6 });
}

export interface TextFaviconOptions {
  text: string;
  bgColor: string;
  textColor: string;
  shape: 'square' | 'rounded' | 'circle';
  fontSizeRatio: number; // 0.3..0.85
  borderColor?: string;
  borderWidth?: number;
  bold?: boolean;
}

export function renderTextFaviconSvg(opts: TextFaviconOptions, size = 256): string {
  const rx =
    opts.shape === 'circle'
      ? size / 2
      : opts.shape === 'rounded'
      ? Math.round(size * 0.22)
      : 0;
  const bw = opts.borderWidth ?? 0;
  const inset = bw / 2;
  const fontSize = Math.round(size * clamp(opts.fontSizeRatio, 0.25, 0.9));
  const strokeAttr =
    bw > 0 ? ` stroke="${escapeXml(opts.borderColor || '#111111')}" stroke-width="${bw}"` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect x="${inset}" y="${inset}" width="${size - bw}" height="${size - bw}" rx="${rx}" fill="${escapeXml(opts.bgColor)}"${strokeAttr}/>
  <text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="${opts.bold === false ? '500' : '800'}" font-size="${fontSize}" fill="${escapeXml(opts.textColor)}">${escapeXml(opts.text.slice(0, 4))}</text>
</svg>`;
}

export interface PlaceholderOptions {
  width: number;
  height: number;
  bgColor: string;
  textColor: string;
  label?: string;
  pattern: 'solid' | 'grid' | 'diagonal' | 'checker';
  borderWidth?: number;
}

export function renderPlaceholderSvg(opts: PlaceholderOptions): string {
  const w = clamp(Math.round(opts.width), 16, 4096);
  const h = clamp(Math.round(opts.height), 16, 4096);
  const label = opts.label?.trim() || `${w} × ${h}`;
  const fontSize = Math.max(14, Math.round(Math.min(w, h) * 0.13));

  let defs = '';
  let patternOverlay = '';
  if (opts.pattern === 'grid') {
    defs = `<defs><pattern id="p-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M 32 0 L 0 0 0 32" fill="none" stroke="${escapeXml(opts.textColor)}" stroke-opacity="0.14" stroke-width="1.5"/></pattern></defs>`;
    patternOverlay = `<rect width="${w}" height="${h}" fill="url(#p-grid)"/>`;
  } else if (opts.pattern === 'diagonal') {
    defs = `<defs><pattern id="p-diag" width="24" height="24" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="24" stroke="${escapeXml(opts.textColor)}" stroke-opacity="0.14" stroke-width="6"/></pattern></defs>`;
    patternOverlay = `<rect width="${w}" height="${h}" fill="url(#p-diag)"/>`;
  } else if (opts.pattern === 'checker') {
    defs = `<defs><pattern id="p-chk" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="${escapeXml(opts.textColor)}" fill-opacity="0.08"/><rect x="20" y="20" width="20" height="20" fill="${escapeXml(opts.textColor)}" fill-opacity="0.08"/></pattern></defs>`;
    patternOverlay = `<rect width="${w}" height="${h}" fill="url(#p-chk)"/>`;
  }

  const bw = opts.borderWidth ?? 4;
  const borderRect =
    bw > 0
      ? `<rect x="${bw / 2}" y="${bw / 2}" width="${w - bw}" height="${h - bw}" fill="none" stroke="${escapeXml(opts.textColor)}" stroke-width="${bw}"/>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  ${defs}
  <rect width="${w}" height="${h}" fill="${escapeXml(opts.bgColor)}"/>
  ${patternOverlay}
  ${borderRect}
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="monospace" font-weight="700" font-size="${fontSize}" fill="${escapeXml(opts.textColor)}">${escapeXml(label)}</text>
</svg>`;
}

export function detectImageDimensionsFromBytes(bytes: Uint8Array): {
  format: string;
  width: number | null;
  height: number | null;
} {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { format: 'PNG', width: view.getUint32(16, false), height: view.getUint32(20, false) };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      const len = (bytes[offset + 2] << 8) | bytes[offset + 3];
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7)) {
        if (offset + 9 < bytes.length) {
          const h = (bytes[offset + 5] << 8) | bytes[offset + 6];
          const w = (bytes[offset + 7] << 8) | bytes[offset + 8];
          return { format: 'JPEG', width: w, height: h };
        }
      }
      offset += 2 + Math.max(2, len);
    }
    return { format: 'JPEG', width: null, height: null };
  }
  if (bytes.length >= 10 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { format: 'GIF', width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (
    bytes.length >= 30 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { format: 'WebP', width: null, height: null };
  }
  return { format: 'Image', width: null, height: null };
}

function formatMetaValue(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) return val.slice(0, 8).map((v) => String(v)).join(', ');
  if (val instanceof Uint8Array) return `<${val.length} bytes>`;
  if (typeof val === 'object' && val !== null) return JSON.stringify(val);
  return String(val);
}

export async function parseImageMetadata(
  bytes: Uint8Array,
  fileName = 'image',
  mimeType = 'application/octet-stream'
): Promise<ParsedImageMetadata> {
  const headerInfo = detectImageDimensionsFromBytes(bytes);
  let raw: Record<string, unknown> = {};
  try {
    const parsed = await exifr.parse(bytes, {
      tiff: true,
      exif: true,
      gps: true,
      iptc: true,
      xmp: true,
      jfif: true,
      ihdr: true
    });
    if (parsed && typeof parsed === 'object') {
      raw = parsed as Record<string, unknown>;
    }
  } catch {
    raw = {};
  }

  const width =
    typeof raw.ImageWidth === 'number'
      ? raw.ImageWidth
      : typeof raw.ExifImageWidth === 'number'
      ? raw.ExifImageWidth
      : headerInfo.width;
  const height =
    typeof raw.ImageHeight === 'number'
      ? raw.ImageHeight
      : typeof raw.ExifImageHeight === 'number'
      ? raw.ExifImageHeight
      : headerInfo.height;

  const lat = typeof raw.latitude === 'number' ? raw.latitude : null;
  const lon = typeof raw.longitude === 'number' ? raw.longitude : null;
  const gps = lat !== null && lon !== null ? { latitude: lat, longitude: lon } : null;

  const cameraKeys = ['Make', 'Model', 'LensMake', 'LensModel', 'Software', 'Artist', 'Copyright'];
  const exposureKeys = [
    'ExposureTime',
    'FNumber',
    'ISO',
    'FocalLength',
    'Flash',
    'WhiteBalance',
    'DateTimeOriginal',
    'CreateDate'
  ];

  const cameraEntries: Array<{ key: string; value: string }> = [];
  const exposureEntries: Array<{ key: string; value: string }> = [];
  const otherEntries: Array<{ key: string; value: string }> = [];

  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined || v === null) continue;
    const entry = { key: k, value: formatMetaValue(v) };
    if (cameraKeys.includes(k)) cameraEntries.push(entry);
    else if (exposureKeys.includes(k)) exposureEntries.push(entry);
    else otherEntries.push(entry);
  }

  const sections: ParsedImageMetadata['sections'] = [];
  if (cameraEntries.length > 0) sections.push({ group: 'Camera & Author', entries: cameraEntries });
  if (exposureEntries.length > 0) sections.push({ group: 'Capture & Exposure', entries: exposureEntries });
  if (gps) {
    sections.push({
      group: 'GPS Location',
      entries: [
        { key: 'latitude', value: gps.latitude.toFixed(6) },
        { key: 'longitude', value: gps.longitude.toFixed(6) }
      ]
    });
  }
  if (otherEntries.length > 0) sections.push({ group: 'Additional Tags', entries: otherEntries });

  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  let aspectRatio: string | null = null;
  if (width && height && width > 0 && height > 0) {
    const g = gcd(width, height);
    aspectRatio = `${width / g}:${height / g}`;
  }

  return {
    fileName,
    mimeType,
    byteSize: bytes.length,
    format: headerInfo.format,
    width,
    height,
    aspectRatio,
    exif: raw,
    gps,
    sections,
    hasMetadata: Object.keys(raw).length > 0
  };
}

export function stripJpegMetadata(bytes: Uint8Array): StripMetadataResult {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return {
      cleaned: bytes,
      format: 'unknown',
      removedChunks: [],
      originalBytes: bytes.length,
      cleanedBytes: bytes.length
    };
  }
  const chunks: Uint8Array[] = [bytes.slice(0, 2)];
  const removedChunks: string[] = [];
  let offset = 2;

  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      chunks.push(bytes.slice(offset));
      break;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xda) {
      // Start of Scan: copy remaining entropy data verbatim
      chunks.push(bytes.slice(offset));
      break;
    }
    if (marker === 0xd9) {
      chunks.push(bytes.slice(offset, offset + 2));
      offset += 2;
      break;
    }
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
      chunks.push(bytes.slice(offset, offset + 2));
      offset += 2;
      continue;
    }
    if (offset + 3 >= bytes.length) {
      chunks.push(bytes.slice(offset));
      break;
    }
    const segLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const end = Math.min(bytes.length, offset + 2 + segLen);
    // Strip APP1..APP15 (0xE1..0xEF) and COM (0xFE); keep APP0 (0xE0 JFIF) and image tables
    if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) {
      removedChunks.push(marker === 0xfe ? 'COM' : `APP${marker - 0xe0}`);
    } else {
      chunks.push(bytes.slice(offset, end));
    }
    offset = end;
  }

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const cleaned = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    cleaned.set(c, pos);
    pos += c.length;
  }

  return {
    cleaned,
    format: 'jpeg',
    removedChunks,
    originalBytes: bytes.length,
    cleanedBytes: cleaned.length
  };
}

export function stripPngMetadata(bytes: Uint8Array): StripMetadataResult {
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  if (!isPng) {
    return {
      cleaned: bytes,
      format: 'unknown',
      removedChunks: [],
      originalBytes: bytes.length,
      cleanedBytes: bytes.length
    };
  }

  const stripSet = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
  const kept: Uint8Array[] = [bytes.slice(0, 8)];
  const removedChunks: string[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const len = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    const end = Math.min(bytes.length, offset + 12 + len);
    if (stripSet.has(type)) {
      removedChunks.push(type);
    } else {
      kept.push(bytes.slice(offset, end));
    }
    offset = end;
    if (type === 'IEND') break;
  }

  const totalLen = kept.reduce((s, c) => s + c.length, 0);
  const cleaned = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of kept) {
    cleaned.set(c, pos);
    pos += c.length;
  }

  return {
    cleaned,
    format: 'png',
    removedChunks,
    originalBytes: bytes.length,
    cleanedBytes: cleaned.length
  };
}

export function stripBinaryMetadata(bytes: Uint8Array): StripMetadataResult {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return stripJpegMetadata(bytes);
  }
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return stripPngMetadata(bytes);
  }
  return {
    cleaned: bytes,
    format: 'unknown',
    removedChunks: [],
    originalBytes: bytes.length,
    cleanedBytes: bytes.length
  };
}

export function rgbaToAscii(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  opts: { cols?: number; charset?: string; invert?: boolean; aspectCorrection?: number } = {}
): { text: string; lines: string[]; cols: number; rows: number } {
  const charset = opts.charset || ' .:-=+*#%@';
  const cols = clamp(Math.round(opts.cols ?? 80), 10, 240);
  const aspectCorrection = opts.aspectCorrection ?? 0.52;
  const rows = Math.max(1, Math.round((height / Math.max(1, width)) * cols * aspectCorrection));

  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    const sy = Math.min(height - 1, Math.floor((r / rows) * height));
    for (let c = 0; c < cols; c++) {
      const sx = Math.min(width - 1, Math.floor((c / cols) * width));
      const idx = (sy * width + sx) * 4;
      const alpha = rgba[idx + 3] / 255;
      const luma = (0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2]) / 255;
      const effective = 1 - (1 - luma) * alpha;
      const norm = opts.invert ? effective : 1 - effective;
      const charIdx = clamp(Math.round(norm * (charset.length - 1)), 0, charset.length - 1);
      line += charset[charIdx];
    }
    lines.push(line);
  }

  return { text: lines.join('\n'), lines, cols, rows };
}

export function computeStitchLayout(
  items: readonly StitchLayoutItem[],
  opts: StitchLayoutOptions
): StitchLayoutResult {
  if (items.length === 0) {
    return { canvasWidth: 1, canvasHeight: 1, placements: [] };
  }
  const gap = Math.max(0, opts.gap ?? 12);
  const padding = Math.max(0, opts.padding ?? 16);
  const labelH = Math.max(0, opts.labelHeight ?? 0);
  const align = opts.align ?? 'center';

  if (opts.direction === 'grid') {
    const cols = Math.max(1, Math.min(items.length, opts.columns ?? 3));
    const cellW = Math.max(...items.map((it) => it.width));
    const cellH = Math.max(...items.map((it) => it.height));
    const rows = Math.ceil(items.length / cols);
    const canvasWidth = padding * 2 + cols * cellW + Math.max(0, cols - 1) * gap;
    const canvasHeight = padding * 2 + rows * (cellH + labelH) + Math.max(0, rows - 1) * gap;

    const placements: StitchPlacement[] = items.map((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const scale = Math.min(cellW / item.width, cellH / item.height, 1);
      const dw = Math.round(item.width * scale);
      const dh = Math.round(item.height * scale);
      const cellX = padding + col * (cellW + gap);
      const cellY = padding + row * (cellH + labelH + gap);
      return {
        index: idx,
        x: Math.round(cellX + (cellW - dw) / 2),
        y: Math.round(cellY + (cellH - dh) / 2),
        width: dw,
        height: dh,
        labelY: labelH > 0 ? cellY + cellH + Math.round(labelH * 0.65) : undefined,
        name: item.name
      };
    });
    return { canvasWidth, canvasHeight, placements };
  }

  if (opts.direction === 'horizontal') {
    const targetH = opts.matchScale
      ? Math.max(...items.map((i) => i.height))
      : Math.max(...items.map((i) => i.height));
    const scaled = items.map((it) => {
      const s = opts.matchScale ? targetH / it.height : 1;
      return { w: Math.round(it.width * s), h: Math.round(it.height * s), name: it.name };
    });
    const maxH = Math.max(...scaled.map((s) => s.h));
    const totalInnerW = scaled.reduce((acc, s) => acc + s.w, 0) + Math.max(0, scaled.length - 1) * gap;
    let cursorX = padding;
    const placements: StitchPlacement[] = scaled.map((s, idx) => {
      const yOffset =
        align === 'start' ? 0 : align === 'end' ? maxH - s.h : Math.round((maxH - s.h) / 2);
      const p: StitchPlacement = {
        index: idx,
        x: cursorX,
        y: padding + yOffset,
        width: s.w,
        height: s.h,
        name: s.name
      };
      cursorX += s.w + gap;
      return p;
    });
    return {
      canvasWidth: totalInnerW + padding * 2,
      canvasHeight: maxH + padding * 2,
      placements
    };
  }

  // Vertical
  const targetW = Math.max(...items.map((i) => i.width));
  const scaled = items.map((it) => {
    const s = opts.matchScale ? targetW / it.width : 1;
    return { w: Math.round(it.width * s), h: Math.round(it.height * s), name: it.name };
  });
  const maxW = Math.max(...scaled.map((s) => s.w));
  const totalInnerH = scaled.reduce((acc, s) => acc + s.h, 0) + Math.max(0, scaled.length - 1) * gap;
  let cursorY = padding;
  const placements: StitchPlacement[] = scaled.map((s, idx) => {
    const xOffset =
      align === 'start' ? 0 : align === 'end' ? maxW - s.w : Math.round((maxW - s.w) / 2);
    const p: StitchPlacement = {
      index: idx,
      x: padding + xOffset,
      y: cursorY,
      width: s.w,
      height: s.h,
      name: s.name
    };
    cursorY += s.h + gap;
    return p;
  });
  return {
    canvasWidth: maxW + padding * 2,
    canvasHeight: totalInnerH + padding * 2,
    placements
  };
}

export function renderStitchToCanvas(
  images: Array<{ img: HTMLImageElement; name?: string }>,
  opts: StitchLayoutOptions & { bgColor: string; textColor?: string }
): HTMLCanvasElement {
  const layout = computeStitchLayout(
    images.map((item) => ({
      width: Math.max(1, item.img.naturalWidth || item.img.width),
      height: Math.max(1, item.img.naturalHeight || item.img.height),
      name: item.name
    })),
    opts
  );

  const canvas = document.createElement('canvas');
  canvas.width = layout.canvasWidth;
  canvas.height = layout.canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = opts.bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const p of layout.placements) {
    const entry = images[p.index];
    if (!entry) continue;
    ctx.drawImage(entry.img, p.x, p.y, p.width, p.height);
    if (p.labelY !== undefined && p.name) {
      ctx.fillStyle = opts.textColor || '#111111';
      ctx.font = '700 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.name.slice(0, 24), p.x + p.width / 2, p.labelY);
    }
  }
  return canvas;
}

export function renderCaptionToCanvas(
  img: HTMLImageElement,
  opts: {
    caption: string;
    position: 'bottom' | 'top';
    bgColor: string;
    textColor: string;
    fontSize: number;
    padding: number;
  }
): HTMLCanvasElement {
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  const barH = Math.max(40, opts.fontSize + opts.padding * 2);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h + barH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const imgY = opts.position === 'top' ? barH : 0;
  const barY = opts.position === 'top' ? 0 : h;
  ctx.drawImage(img, 0, imgY, w, h);

  ctx.fillStyle = opts.bgColor;
  ctx.fillRect(0, barY, w, barH);
  ctx.fillStyle = opts.textColor;
  ctx.font = `800 ${opts.fontSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(opts.caption, w / 2, barY + barH / 2, Math.max(40, w - 32));
  return canvas;
}

export function renderMemeToCanvas(
  img: HTMLImageElement,
  opts: {
    topText: string;
    bottomText: string;
    fontSize: number;
    textColor: string;
    strokeColor: string;
    uppercase: boolean;
  }
): HTMLCanvasElement {
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(img, 0, 0, w, h);
  const scaledFont = Math.max(18, Math.round(opts.fontSize * (w / 720)));
  ctx.font = `900 ${scaledFont}px Impact, "Space Grotesk Variable", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = opts.textColor;
  ctx.strokeStyle = opts.strokeColor;
  ctx.lineWidth = Math.max(3, Math.round(scaledFont * 0.14));
  ctx.lineJoin = 'round';

  const drawMemeLine = (raw: string, y: number, baseline: CanvasTextBaseline) => {
    const text = opts.uppercase ? raw.toUpperCase() : raw;
    if (!text.trim()) return;
    ctx.textBaseline = baseline;
    ctx.strokeText(text, w / 2, y, w - 36);
    ctx.fillText(text, w / 2, y, w - 36);
  };

  drawMemeLine(opts.topText, Math.round(h * 0.05), 'top');
  drawMemeLine(opts.bottomText, Math.round(h * 0.95), 'bottom');
  return canvas;
}

export function renderBorderToCanvas(
  img: HTMLImageElement,
  opts: {
    borderWidth: number;
    borderColor: string;
    radius: number;
    outerPad: number;
    outerBg: string;
    polaroidBottom: number;
    caption?: string;
  }
): HTMLCanvasElement {
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  const bw = Math.max(0, opts.borderWidth);
  const pad = Math.max(0, opts.outerPad);
  const extraB = Math.max(0, opts.polaroidBottom);

  const canvas = document.createElement('canvas');
  canvas.width = w + (bw + pad) * 2;
  canvas.height = h + (bw + pad) * 2 + extraB;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = opts.outerBg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const frameX = pad;
  const frameY = pad;
  const frameW = w + bw * 2;
  const frameH = h + bw * 2 + extraB;

  ctx.save();
  drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, opts.radius);
  ctx.fillStyle = opts.borderColor;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, pad + bw, pad + bw, w, h, Math.max(0, opts.radius - bw * 0.4));
  ctx.clip();
  ctx.drawImage(img, pad + bw, pad + bw, w, h);
  ctx.restore();

  if (extraB >= 30 && opts.caption?.trim()) {
    ctx.fillStyle = '#111111';
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.caption, canvas.width / 2, pad + bw + h + extraB / 2, w);
  }
  return canvas;
}

export function renderWatermarkToCanvas(
  img: HTMLImageElement,
  opts: {
    text: string;
    mode: 'tiled' | 'corner' | 'center';
    corner: 'br' | 'bl' | 'tr' | 'tl';
    opacity: number; // 0.05..1
    fontSize: number;
    color: string;
    angle: number;
    spacing: number;
  }
): HTMLCanvasElement {
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(img, 0, 0, w, h);
  const text = opts.text.trim();
  if (!text) return canvas;

  ctx.save();
  ctx.globalAlpha = clamp(opts.opacity, 0.05, 1);
  ctx.fillStyle = opts.color;
  const scaledSize = Math.max(12, Math.round(opts.fontSize * (w / 800)));
  ctx.font = `800 ${scaledSize}px sans-serif`;

  if (opts.mode === 'tiled') {
    const step = Math.max(scaledSize * 2.5, opts.spacing * (w / 800));
    const rad = (opts.angle * Math.PI) / 180;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = -h * 0.5; y < h * 1.5; y += step) {
      for (let x = -w * 0.5; x < w * 1.5; x += step * 1.4) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rad);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    }
  } else if (opts.mode === 'center') {
    ctx.translate(w / 2, h / 2);
    ctx.rotate((opts.angle * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
  } else {
    const margin = Math.round(scaledSize * 0.9);
    const isRight = opts.corner === 'br' || opts.corner === 'tr';
    const isBottom = opts.corner === 'br' || opts.corner === 'bl';
    ctx.textAlign = isRight ? 'right' : 'left';
    ctx.textBaseline = isBottom ? 'bottom' : 'top';
    ctx.fillText(text, isRight ? w - margin : margin, isBottom ? h - margin : margin);
  }
  ctx.restore();
  return canvas;
}
