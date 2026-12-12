import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import {
  type M54Mode,
  type SupportedBarcodeFormat
} from '../../engines/datetime-qr-random';
import { renderBarcodeSvg } from '../../engines/qr-barcode';
import { downloadSvgAsPng, readFileText, triggerDownload, useM54ShellSync, type ExportSpec } from './m5-4-shared';

const BARCODE_FORMATS: Array<{ id: SupportedBarcodeFormat; label: string; sample: string }> = [
  { id: 'CODE128', label: 'CODE 128', sample: 'LEELKIT-2026' },
  { id: 'CODE39', label: 'CODE 39', sample: 'HELLO-WORLD' },
  { id: 'ITF', label: 'ITF (Interleaved 2 of 5)', sample: '1234567890' },
  { id: 'MSI', label: 'MSI Plessey', sample: '987654321' }
];

export function M54BarcodeUi({
  mode,
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps & { mode: M54Mode }) {
  const [barcodeFormat, setBarcodeFormat] = useState<SupportedBarcodeFormat>('CODE128');
  const [barcodeValue, setBarcodeValue] = useState('LEELKIT-2026');
  const [eanVariant, setEanVariant] = useState<'EAN13' | 'EAN8'>('EAN13');
  const [eanValue, setEanValue] = useState('590123412345');
  const [upcValue, setUpcValue] = useState('03600029145');
  const [showBarcodeText, setShowBarcodeText] = useState(true);

  useEffect(() => {
    if (!initialFile || mode !== 'barcode') return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      const line = txt.trim().split(/\r?\n/)[0] ?? '';
      if (line) setBarcodeValue(line);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile, mode]);

  const barcodeState = useMemo(() => {
    const fmt: SupportedBarcodeFormat =
      mode === 'barcode' ? barcodeFormat : mode === 'ean' ? eanVariant : 'UPC';
    const val = mode === 'barcode' ? barcodeValue : mode === 'ean' ? eanValue : upcValue;
    try {
      return { error: null, res: renderBarcodeSvg(val, fmt, { displayValue: showBarcodeText }) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid barcode input.', res: null };
    }
  }, [mode, barcodeFormat, barcodeValue, eanVariant, eanValue, upcValue, showBarcodeText]);

  const { statusText, copyPayload, exportSpec } = useMemo(() => {
    if (barcodeState.res) {
      const r = barcodeState.res;
      const status = `${r.format}: ${r.normalizedValue}${r.checkDigit !== null ? ` (check digit: ${r.checkDigit})` : ''}`;
      const exp: ExportSpec = {
        content: r.svg,
        filename: `${tool.slug}.svg`,
        mime: 'image/svg+xml;charset=utf-8'
      };
      return { statusText: status, copyPayload: r.normalizedValue, exportSpec: exp };
    }
    return { statusText: barcodeState.error ?? 'Ready', copyPayload: '', exportSpec: null };
  }, [barcodeState, tool.slug]);

  useM54ShellSync(statusText, copyPayload, exportSpec);

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="p-4 sm:p-5 jk-surface space-y-4">
        {mode === 'barcode' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="m54-bc-format" className="block font-mono-jk text-xs font-extrabold uppercase">
                Symbology
              </label>
              <select
                id="m54-bc-format"
                value={barcodeFormat}
                onChange={(e) => {
                  const fmt = e.target.value as SupportedBarcodeFormat;
                  setBarcodeFormat(fmt);
                  const sample = BARCODE_FORMATS.find((b) => b.id === fmt)?.sample;
                  if (sample) setBarcodeValue(sample);
                }}
                className="jk-select w-full"
              >
                {BARCODE_FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="m54-bc-input" className="block font-mono-jk text-xs font-extrabold uppercase">
                Barcode Value
              </label>
              <input
                id="m54-bc-input"
                type="text"
                value={barcodeValue}
                onChange={(e) => setBarcodeValue(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
          </div>
        )}

        {mode === 'ean' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="m54-ean-variant" className="block font-mono-jk text-xs font-extrabold uppercase">
                EAN Variant
              </label>
              <select
                id="m54-ean-variant"
                value={eanVariant}
                onChange={(e) => {
                  const next = e.target.value as 'EAN13' | 'EAN8';
                  setEanVariant(next);
                  setEanValue(next === 'EAN13' ? '590123412345' : '9638507');
                }}
                className="jk-select w-full"
              >
                <option value="EAN13">EAN-13 (12 or 13 digits)</option>
                <option value="EAN8">EAN-8 (7 or 8 digits)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="m54-ean-input" className="block font-mono-jk text-xs font-extrabold uppercase">
                Digits (check digit auto-computed)
              </label>
              <input
                id="m54-ean-input"
                type="text"
                value={eanValue}
                onChange={(e) => setEanValue(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
          </div>
        )}

        {mode === 'upc' && (
          <div className="space-y-1">
            <label htmlFor="m54-upc-input" className="block font-mono-jk text-xs font-extrabold uppercase">
              UPC-A Digits (11 or 12 digits — check digit auto-computed)
            </label>
            <input
              id="m54-upc-input"
              type="text"
              value={upcValue}
              onChange={(e) => setUpcValue(e.target.value)}
              className="jk-input font-mono-jk font-bold"
            />
          </div>
        )}

        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={showBarcodeText}
            onChange={(e) => setShowBarcodeText(e.target.checked)}
          />
          <span>Show human-readable digits below bars</span>
        </label>
      </div>

      {barcodeState.error && (
        <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{barcodeState.error}</span>
        </div>
      )}

      <div data-testid="m54-primary-output" className="p-5 jk-surface flex flex-col items-center gap-4">
        {barcodeState.res ? (
          <>
            <img
              src={`data:image/svg+xml;utf8,${encodeURIComponent(barcodeState.res.svg)}`}
              alt={`${barcodeState.res.format} barcode for ${barcodeState.res.normalizedValue}`}
              className="max-w-full bg-white border border-[var(--line-strong)] p-3"
            />
            <div className="font-mono-jk text-xs font-extrabold flex flex-wrap items-center gap-3">
              <span>Normalized: {barcodeState.res.normalizedValue}</span>
              {barcodeState.res.checkDigit !== null && (
                <span className="jk-pill jk-pill-mint">Check Digit: {barcodeState.res.checkDigit}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerDownload({
                    content: barcodeState.res!.svg,
                    filename: `${tool.slug}.svg`,
                    mime: 'image/svg+xml;charset=utf-8'
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download SVG</span>
              </button>
              <button
                type="button"
                onClick={() => void downloadSvgAsPng(barcodeState.res!.svg, `${tool.slug}.png`)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PNG</span>
              </button>
            </div>
          </>
        ) : (
          <div className="font-mono-jk text-xs text-[var(--ink-muted)]">Enter a valid barcode value to render.</div>
        )}
      </div>
    </div>
  );
}
