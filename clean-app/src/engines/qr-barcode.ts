// QR code and barcode functions. They use the qrcode, jsqr and jsbarcode libraries, so they live
// apart from datetime-qr-random.ts: the date, timer and random tools load without those libraries.
import JsBarcode from 'jsbarcode';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  normalizeBarcodeInput,
  type BarcodeRenderResult,
  type QrDecodeResult,
  type QrRenderOptions,
  type QrRenderResult,
  type SupportedBarcodeFormat
} from './datetime-qr-random';

export async function generateQrOutputs(
  text: string,
  options?: QrRenderOptions
): Promise<QrRenderResult> {
  if (!text) {
    throw new Error('Enter content to encode in the QR code.');
  }
  const color = {
    dark: options?.darkColor ?? '#111111',
    light: options?.lightColor ?? '#ffffff'
  };
  const margin = options?.margin ?? 2;
  const errorCorrectionLevel = options?.errorCorrectionLevel ?? 'M';
  const width = options?.width ?? 320;

  const svg = await QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel,
    margin,
    width,
    color
  });

  const pngDataUrl = await QRCode.toDataURL(text, {
    type: 'image/png',
    errorCorrectionLevel,
    margin,
    width,
    color
  });

  return {
    svg,
    pngDataUrl,
    payloadLength: text.length
  };
}

export function decodeQrFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number
): QrDecodeResult | null {
  const decoded = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
  if (!decoded) return null;
  return {
    data: decoded.data,
    version: decoded.version,
    binaryLength: decoded.binaryData.length
  };
}

export function renderBarcodeSvg(
  value: string,
  format: SupportedBarcodeFormat,
  options?: {
    width?: number;
    height?: number;
    displayValue?: boolean;
    lineColor?: string;
    background?: string;
    margin?: number;
  }
): BarcodeRenderResult {
  const { normalizedValue, checkDigit } = normalizeBarcodeInput(value, format);
  if (typeof document === 'undefined') {
    throw new Error('DOM SVG rendering requires a browser or jsdom environment.');
  }
  const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  let valid = true;
  JsBarcode(svgEl, normalizedValue, {
    format,
    width: options?.width ?? 2,
    height: options?.height ?? 90,
    displayValue: options?.displayValue ?? true,
    lineColor: options?.lineColor ?? '#111111',
    background: options?.background ?? '#ffffff',
    margin: options?.margin ?? 10,
    valid: (isOk) => {
      valid = isOk;
    }
  });
  if (!valid) {
    throw new Error(`Invalid value "${normalizedValue}" for ${format} barcode.`);
  }
  if (!svgEl.getAttribute('xmlns')) {
    svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  const svg = new XMLSerializer().serializeToString(svgEl);
  return {
    svg,
    normalizedValue,
    checkDigit,
    format
  };
}
