import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Camera, CameraOff, Download, QrCode, Upload } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import {
  buildVcardPayload,
  buildWifiQrPayload,
  type M54Mode,
  type QrErrorLevel,
  type QrRenderResult
} from '../../engines/datetime-qr-random';
import { decodeQrFromImageData, generateQrOutputs } from '../../engines/qr-barcode';
import { readFileText, triggerDownload, useM54ShellSync, type ExportSpec } from './m5-4-shared';

export function M54QrUi({
  mode,
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps & { mode: M54Mode }) {
  const [qrText, setQrText] = useState('https://example.com/');
  const [qrLevel, setQrLevel] = useState<QrErrorLevel>('M');
  const [qrMargin, setQrMargin] = useState(2);
  const [qrDark, setQrDark] = useState('#111111');
  const [qrLight, setQrLight] = useState('#ffffff');

  const [wifiSsid, setWifiSsid] = useState('LeelKitGuest');
  const [wifiPass, setWifiPass] = useState('local-privacy-2026');
  const [wifiEnc, setWifiEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);

  const [vcFirst, setVcFirst] = useState('Jane');
  const [vcLast, setVcLast] = useState('Doe');
  const [vcOrg, setVcOrg] = useState('LeelKit');
  const [vcPhone, setVcPhone] = useState('+1-555-0199');
  const [vcEmail, setVcEmail] = useState('jane@example.com');
  const [vcUrl, setVcUrl] = useState('https://example.com/');

  const [qrOutput, setQrOutput] = useState<QrRenderResult | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);

  const [scanResult, setScanResult] = useState<string>('');
  const [scanMeta, setScanMeta] = useState<string>('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setScanError(null);
    setScanResult('');
    setScanMeta('');
    setQrError(null);
  }, [tool.slug]);

  const activeQrPayload = useMemo(() => {
    if (mode === 'qr') return qrText;
    if (mode === 'wifi-qr') {
      return buildWifiQrPayload({
        ssid: wifiSsid,
        password: wifiPass,
        encryption: wifiEnc,
        hidden: wifiHidden
      });
    }
    if (mode === 'vcard-qr') {
      return buildVcardPayload({
        firstName: vcFirst,
        lastName: vcLast,
        organization: vcOrg,
        phone: vcPhone,
        email: vcEmail,
        website: vcUrl
      });
    }
    return '';
  }, [mode, qrText, wifiSsid, wifiPass, wifiEnc, wifiHidden, vcFirst, vcLast, vcOrg, vcPhone, vcEmail, vcUrl]);

  useEffect(() => {
    if (mode === 'qr-scan') return;
    let active = true;
    void generateQrOutputs(activeQrPayload, {
      errorCorrectionLevel: qrLevel,
      margin: qrMargin,
      darkColor: qrDark,
      lightColor: qrLight
    })
      .then((res) => {
        if (active) {
          setQrOutput(res);
          setQrError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setQrOutput(null);
          setQrError(err instanceof Error ? err.message : 'Failed to generate QR code.');
        }
      });
    return () => {
      active = false;
    };
  }, [mode, activeQrPayload, qrLevel, qrMargin, qrDark, qrLight]);

  const decodeImageFile = useCallback(async (file: File) => {
    setScanError(null);
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode image file.'));
        el.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = decodeQrFromImageData(imageData.data, imageData.width, imageData.height);
      if (!decoded) {
        setScanResult('');
        setScanMeta('');
        setScanError('No QR code detected in this image.');
        return;
      }
      setScanResult(decoded.data);
      setScanMeta(`QR v${decoded.version} · ${canvas.width}×${canvas.height}px`);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'QR scan failed.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    if (mode === 'qr-scan') {
      void decodeImageFile(initialFile).finally(() => onClearInitialFile?.());
      return;
    }
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      const clean = txt.trim();
      if (clean && mode === 'qr') setQrText(clean);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile, mode, decodeImageFile]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => stopCamera, [stopCamera, tool.slug]);

  useEffect(() => {
    if (!cameraActive || mode !== 'qr-scan') return;
    const canvas = document.createElement('canvas');
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = decodeQrFromImageData(imgData.data, imgData.width, imgData.height);
      if (decoded) {
        setScanResult(decoded.data);
        setScanMeta(`Camera QR v${decoded.version}`);
        setScanError(null);
        stopCamera();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [cameraActive, mode, stopCamera]);

  const startCamera = useCallback(async () => {
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError('Camera capture is not available in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Camera permission denied.');
    }
  }, []);

  const { statusText, copyPayload, exportSpec } = useMemo(() => {
    if (mode === 'qr-scan') {
      const status = scanResult ? `Decoded (${scanResult.length} chars)` : 'Upload an image or start camera';
      const exp: ExportSpec | null = scanResult
        ? { content: scanResult, filename: 'qr-decoded.txt', mime: 'text/plain;charset=utf-8' }
        : null;
      return { statusText: status, copyPayload: scanResult, exportSpec: exp };
    }
    const status = qrOutput ? `QR ready (${qrOutput.payloadLength} chars, ECC ${qrLevel})` : qrError ?? 'Enter payload';
    const exp: ExportSpec | null = qrOutput
      ? { content: qrOutput.svg, filename: `${tool.slug}.svg`, mime: 'image/svg+xml;charset=utf-8' }
      : null;
    return { statusText: status, copyPayload: activeQrPayload, exportSpec: exp };
  }, [mode, qrOutput, qrError, qrLevel, activeQrPayload, tool.slug, scanResult]);

  useM54ShellSync(statusText, copyPayload, exportSpec);

  if (mode === 'qr-scan') {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="p-4 sm:p-5 jk-surface flex flex-wrap items-center gap-3">
          <label
            htmlFor="m54-qr-upload"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Upload QR Image</span>
            <input
              id="m54-qr-upload"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void decodeImageFile(file);
              }}
            />
          </label>

          <button
            type="button"
            onClick={() => (cameraActive ? stopCamera() : void startCamera())}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            <span>{cameraActive ? 'Stop Camera' : 'Scan with Camera'}</span>
          </button>
        </div>

        {cameraActive && (
          <div className="p-4 jk-surface">
            <video ref={videoRef} className="w-full max-h-72 object-contain bg-black rounded" muted playsInline />
          </div>
        )}

        <div data-testid="m54-primary-output" className="p-5 jk-surface bg-[var(--accent-primary)] text-[#111111]">
          <div className="font-mono-jk text-xs font-extrabold uppercase">Decoded QR Payload</div>
          <div className="font-mono-jk text-base font-extrabold break-all mt-1">
            {scanResult || 'No QR code scanned yet — upload a PNG/JPG/SVG QR image or start your camera.'}
          </div>
          {scanMeta && <div className="font-mono-jk text-xs font-bold mt-2">{scanMeta}</div>}
        </div>

        {scanError && (
          <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{scanError}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-4">
      <div className="p-4 sm:p-5 jk-surface space-y-4">
        {mode === 'qr' && (
          <div className="space-y-1.5">
            <label htmlFor="m54-qr-text" className="block font-mono-jk text-xs font-extrabold uppercase">
              URL or Text Content
            </label>
            <textarea
              id="m54-qr-text"
              rows={4}
              value={qrText}
              onChange={(e) => setQrText(e.target.value)}
              className="jk-input font-mono-jk text-sm"
            />
          </div>
        )}

        {mode === 'wifi-qr' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="m54-wifi-ssid" className="block font-mono-jk text-xs font-extrabold uppercase">
                Network Name (SSID)
              </label>
              <input
                id="m54-wifi-ssid"
                type="text"
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="m54-wifi-enc" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Security
                </label>
                <select
                  id="m54-wifi-enc"
                  value={wifiEnc}
                  onChange={(e) => setWifiEnc(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  className="jk-select w-full"
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open (No Password)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="m54-wifi-pass" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Password
                </label>
                <input
                  id="m54-wifi-pass"
                  type="text"
                  disabled={wifiEnc === 'nopass'}
                  value={wifiPass}
                  onChange={(e) => setWifiPass(e.target.value)}
                  className="jk-input font-mono-jk font-bold disabled:opacity-45"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={wifiHidden} onChange={(e) => setWifiHidden(e.target.checked)} />
              <span>Hidden network</span>
            </label>
          </div>
        )}

        {mode === 'vcard-qr' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { id: 'm54-vc-first', label: 'First Name', val: vcFirst, set: setVcFirst },
              { id: 'm54-vc-last', label: 'Last Name', val: vcLast, set: setVcLast },
              { id: 'm54-vc-org', label: 'Organization', val: vcOrg, set: setVcOrg },
              { id: 'm54-vc-phone', label: 'Phone', val: vcPhone, set: setVcPhone },
              { id: 'm54-vc-email', label: 'Email', val: vcEmail, set: setVcEmail },
              { id: 'm54-vc-url', label: 'Website', val: vcUrl, set: setVcUrl }
            ].map((f) => (
              <div key={f.id} className="space-y-1">
                <label htmlFor={f.id} className="block font-mono-jk text-[11px] font-extrabold uppercase">
                  {f.label}
                </label>
                <input
                  id={f.id}
                  type="text"
                  value={f.val}
                  onChange={(e) => f.set(e.target.value)}
                  className="jk-input font-mono-jk text-sm"
                />
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[var(--line)]">
          <div className="space-y-1">
            <label htmlFor="m54-qr-ecc" className="block font-mono-jk text-[10px] font-bold uppercase">
              Error Correction
            </label>
            <select
              id="m54-qr-ecc"
              value={qrLevel}
              onChange={(e) => setQrLevel(e.target.value as QrErrorLevel)}
              className="jk-select w-full text-xs"
            >
              <option value="L">L (7%)</option>
              <option value="M">M (15%)</option>
              <option value="Q">Q (25%)</option>
              <option value="H">H (30%)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="m54-qr-margin" className="block font-mono-jk text-[10px] font-bold uppercase">
              Quiet Margin
            </label>
            <input
              id="m54-qr-margin"
              type="number"
              min="0"
              max="10"
              value={qrMargin}
              onChange={(e) => setQrMargin(Math.max(0, Math.min(10, Number(e.target.value || 0))))}
              className="jk-input text-xs font-mono-jk"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="m54-qr-dark" className="block font-mono-jk text-[10px] font-bold uppercase">
              Foreground
            </label>
            <input
              id="m54-qr-dark"
              type="color"
              value={qrDark}
              onChange={(e) => setQrDark(e.target.value)}
              className="w-full h-9 border border-[var(--line-strong)] rounded cursor-pointer"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="m54-qr-light" className="block font-mono-jk text-[10px] font-bold uppercase">
              Background
            </label>
            <input
              id="m54-qr-light"
              type="color"
              value={qrLight}
              onChange={(e) => setQrLight(e.target.value)}
              className="w-full h-9 border border-[var(--line-strong)] rounded cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div data-testid="m54-primary-output" className="p-5 jk-surface flex flex-col items-center justify-center gap-4">
        {qrOutput ? (
          <>
            <img
              src={qrOutput.pngDataUrl}
              alt="Generated QR Code"
              className="w-56 h-56 border border-[var(--line-strong)] bg-white p-2"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerDownload({
                    content: qrOutput.svg,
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
                onClick={() =>
                  triggerDownload({
                    content: qrOutput.pngDataUrl,
                    filename: `${tool.slug}.png`,
                    mime: 'image/png',
                    isDataUrl: true
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PNG</span>
              </button>
            </div>
          </>
        ) : (
          <div className="text-xs font-mono-jk text-[var(--ink-muted)] flex items-center gap-2">
            <QrCode className="w-4 h-4" />
            <span>{qrError ?? 'Generating QR...'}</span>
          </div>
        )}
      </div>
    </div>
  );
}
