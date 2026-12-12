import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Package } from 'lucide-react';
import {
  buildFaviconHtmlSnippets,
  buildIcoFromPngs,
  buildWebManifestJson,
  bundleZipWithFflate,
  canvasToBlob,
  downloadBlob,
  downloadTextFile,
  loadImageElement,
  renderTextFaviconSvg,
  type TextFaviconOptions
} from '../../engines/image-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyImageDropPrompt,
  ImageUploadBar,
  useImageInput
} from './m8-3-shared';

function renderSquareIconCanvas(img: HTMLImageElement, size: number, radiusPct = 0): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const r = Math.round((size * radiusPct) / 100);
  if (r > 0) {
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, r);
    ctx.clip();
  }
  ctx.drawImage(img, 0, 0, size, size);
  return canvas;
}

export function IconPackGeneratorTool({
  mode,
  initialFile,
  onClearInitialFile
}: {
  mode: 'app-icon' | 'favicon';
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(initialFile, onClearInitialFile, 'portrait');
  const [appName, setAppName] = useState('LeelKit App');
  const [shortName, setShortName] = useState('LeelKit');
  const [themeColor, setThemeColor] = useState('#ffd84d');
  const [bgColor, setBgColor] = useState('#f4f0e8');
  const [radiusPct, setRadiusPct] = useState(mode === 'app-icon' ? 18 : 10);
  const [busy, setBusy] = useState(false);

  const sizes = useMemo(
    () => [16, 32, 48, 64, 128, 180, 192, 512],
    []
  );

  const htmlTags = useMemo(() => buildFaviconHtmlSnippets(themeColor), [themeColor]);
  const manifestJson = useMemo(
    () => buildWebManifestJson(appName, shortName, themeColor, bgColor, sizes),
    [appName, shortName, themeColor, bgColor, sizes]
  );

  useEffect(() => {
    if (imgState.img) {
      setStatusText(`Ready to bundle ${sizes.length} PNG sizes + favicon.ico + manifest into ZIP`);
    }
  }, [imgState.img, sizes.length, setStatusText]);

  const handleDownloadZip = async () => {
    if (!imgState.img) return;
    setBusy(true);
    try {
      const files: Record<string, Uint8Array | string> = {};
      const icoEntries: Array<{ size: number; pngBytes: Uint8Array }> = [];

      for (const size of sizes) {
        const c = renderSquareIconCanvas(imgState.img, size, radiusPct);
        const blob = await canvasToBlob(c, 'image/png');
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const fileName =
          size === 180
            ? 'apple-touch-icon.png'
            : mode === 'favicon' && (size === 16 || size === 32)
            ? `favicon-${size}x${size}.png`
            : `icons/icon-${size}.png`;
        files[fileName] = bytes;
        if (size === 16 || size === 32 || size === 48) {
          icoEntries.push({ size, pngBytes: bytes });
        }
      }

      files['favicon.ico'] = buildIcoFromPngs(icoEntries);
      files['manifest.webmanifest'] = manifestJson;
      files['head-tags.html'] = htmlTags;

      const zipBytes = bundleZipWithFflate(files);
      downloadBlob(
        new Blob([zipBytes as BlobPart], { type: 'application/zip' }),
        mode === 'app-icon' ? 'app-icons-bundle.zip' : 'favicon-bundle.zip'
      );
      setStatusText(`Downloaded ${Object.keys(files).length}-file ZIP archive`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample('portrait')}
        sampleLabel="Load Sample Icon"
        hasImage={Boolean(imgState.img)}
        dimensionsLabel={imgState.img ? `${imgState.width}×${imgState.height}` : undefined}
        extraActions={
          <button
            type="button"
            disabled={!imgState.img || busy}
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Package className="w-4 h-4" aria-hidden="true" />
            <span>{busy ? 'Packaging...' : 'Download Icon Pack ZIP'}</span>
          </button>
        }
      />

      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample('portrait')}
          title="Upload a square logo or artwork to generate PNG icons, .ico, and manifest ZIP"
          sampleLabel="Load Sample Logo"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4">
          <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            <div className="font-mono-jk text-xs font-bold uppercase">Size Previews</div>
            <div data-testid="icon-pack-previews" className="flex flex-wrap items-end gap-4">
              {[16, 32, 48, 64, 128, 192].map((sz) => (
                <div key={sz} className="flex flex-col items-center gap-1.5">
                  <img
                    src={imgState.dataUrl}
                    alt={`${sz}x${sz} icon preview`}
                    style={{
                      width: Math.min(96, Math.max(20, sz)),
                      height: Math.min(96, Math.max(20, sz)),
                      borderRadius: `${radiusPct}%`,
                      border: '1px solid var(--line-strong)',
                      objectFit: 'cover'
                    }}
                  />
                  <span className="font-mono-jk text-[11px] font-bold">{sz}px</span>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-jk text-xs font-bold uppercase">HTML &lt;head&gt; Tags</span>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(htmlTags)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Copy className="w-3 h-3" aria-hidden="true" /> Copy HTML
                </button>
              </div>
              <pre
                data-testid="favicon-html-snippet"
                className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs overflow-x-auto border border-[var(--line-strong)]"
              >
                {htmlTags}
              </pre>
            </div>
          </div>

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-bold">App Name</span>
              <input
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="jk-input text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Short Name</span>
              <input
                type="text"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                className="jk-input text-xs"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between font-bold">
                <span>Theme</span>
                <input type="color" value={themeColor} onChange={(e) => setThemeColor(e.target.value)} />
              </label>
              <label className="flex items-center justify-between font-bold">
                <span>Background</span>
                <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-bold">Corner Rounding ({radiusPct}%)</span>
              <input
                type="range"
                min={0}
                max={50}
                value={radiusPct}
                onChange={(e) => setRadiusPct(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </aside>
        </div>
      )}
    </div>
  );
}

export function TextFaviconTool() {
  const { setStatusText } = useToolShell();
  const [opts, setOpts] = useState<TextFaviconOptions>({
    text: 'JK',
    bgColor: '#ffd84d',
    textColor: '#111111',
    shape: 'rounded',
    fontSizeRatio: 0.56,
    borderColor: '#111111',
    borderWidth: 16,
    bold: true
  });

  const svgString = useMemo(() => renderTextFaviconSvg(opts, 256), [opts]);

  useEffect(() => {
    setStatusText(`Text Favicon "${opts.text || ' '}" ready (SVG / PNG / ICO)`);
  }, [opts.text, setStatusText]);

  const exportPng = async (size: number) => {
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
    const img = await loadImageElement(svgUrl);
    const canvas = renderSquareIconCanvas(img, size, 0);
    const blob = await canvasToBlob(canvas, 'image/png');
    downloadBlob(blob, `favicon-${size}.png`);
  };

  const exportIco = async () => {
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
    const img = await loadImageElement(svgUrl);
    const entries: Array<{ size: number; pngBytes: Uint8Array }> = [];
    for (const sz of [16, 32, 48]) {
      const c = renderSquareIconCanvas(img, sz, 0);
      const b = await canvasToBlob(c, 'image/png');
      entries.push({ size: sz, pngBytes: new Uint8Array(await b.arrayBuffer()) });
    }
    const ico = buildIcoFromPngs(entries);
    downloadBlob(new Blob([ico as BlobPart], { type: 'image/x-icon' }), 'favicon.ico');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4">
      <div className="p-6 bg-[var(--surface)] jk-surface flex flex-col items-center justify-center gap-5">
        <div
          data-testid="text-favicon-preview"
          className="w-44 h-44 flex items-center justify-center p-2 bg-[var(--bg-subtle)] border border-[var(--line-strong)]"
        >
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`}
            alt="Generated text favicon preview"
            className="w-full h-full"
          />
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => downloadTextFile(svgString, 'favicon.svg', 'image/svg+xml')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download SVG
          </button>
          <button
            type="button"
            onClick={() => void exportPng(512)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download PNG (512px)
          </button>
          <button
            type="button"
            onClick={() => void exportIco()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download ICO
          </button>
        </div>
      </div>

      <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3 text-xs">
        <label className="block space-y-1">
          <span className="font-bold">Text or Emoji (up to 4 chars)</span>
          <input
            aria-label="Favicon text or emoji"
            type="text"
            maxLength={4}
            value={opts.text}
            onChange={(e) => setOpts({ ...opts, text: e.target.value })}
            className="jk-input text-sm font-bold"
          />
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {(['square', 'rounded', 'circle'] as const).map((shape) => (
            <button
              key={shape}
              type="button"
              onClick={() => setOpts({ ...opts, shape })}
              className={`py-1.5 font-bold uppercase cursor-pointer ${
                opts.shape === shape ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
              }`}
              style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
            >
              {shape}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between font-bold">
            <span>Fill</span>
            <input
              type="color"
              value={opts.bgColor}
              onChange={(e) => setOpts({ ...opts, bgColor: e.target.value })}
            />
          </label>
          <label className="flex items-center justify-between font-bold">
            <span>Text</span>
            <input
              type="color"
              value={opts.textColor}
              onChange={(e) => setOpts({ ...opts, textColor: e.target.value })}
            />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="font-bold">Font Scale ({Math.round(opts.fontSizeRatio * 100)}%)</span>
          <input
            type="range"
            min={30}
            max={85}
            value={Math.round(opts.fontSizeRatio * 100)}
            onChange={(e) => setOpts({ ...opts, fontSizeRatio: Number(e.target.value) / 100 })}
            className="w-full"
          />
        </label>
        <label className="block space-y-1">
          <span className="font-bold">Border Width ({opts.borderWidth ?? 0}px)</span>
          <input
            type="range"
            min={0}
            max={28}
            value={opts.borderWidth ?? 0}
            onChange={(e) => setOpts({ ...opts, borderWidth: Number(e.target.value) })}
            className="w-full"
          />
        </label>
      </aside>
    </div>
  );
}
