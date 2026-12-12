import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, FileUp, RotateCcw } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  CODE_IMAGE_BACKGROUNDS,
  CODE_IMAGE_SAMPLE,
  CODE_IMAGE_THEMES,
  renderCodeToCanvas,
  type CodeImageBackgroundId,
  type CodeImageLanguage,
  type CodeImageThemeId,
  type CodeWindowStyle
} from '../../engines/playground-mock';
import { readFileText } from './m4-5-shared';

export function CodeToImageWorkspace({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [code, setCode] = useState(CODE_IMAGE_SAMPLE);
  const [language, setLanguage] = useState<CodeImageLanguage>('auto');
  const [themeId, setThemeId] = useState<CodeImageThemeId>('leelkit-dark');
  const [backgroundId, setBackgroundId] = useState<CodeImageBackgroundId>('sunset');
  const [title, setTitle] = useState('tool-result.ts');
  const [windowStyle, setWindowStyle] = useState<CodeWindowStyle>('macos');
  const [padding, setPadding] = useState(40);
  const [fontSize, setFontSize] = useState(14);
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [copiedImg, setCopiedImg] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!initialFile) return;
    let alive = true;
    void readFileText(initialFile).then((txt) => {
      if (!alive) return;
      setCode(txt);
      if (initialFile.name) setTitle(initialFile.name);
      onClearInitialFile?.();
    });
    return () => {
      alive = false;
    };
  }, [initialFile, onClearInitialFile]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const layout = renderCodeToCanvas(canvas, {
      code,
      language,
      themeId,
      backgroundId,
      title,
      windowStyle,
      padding,
      fontSize,
      showLineNumbers,
      borderRadius: 12,
      scale: 2
    });
    setDimensions({ width: layout.width, height: layout.height });
    setStatusText(`Canvas ${layout.width * 2}×${layout.height * 2}px (2x PNG) · ${layout.resolvedLang.toUpperCase()}`);
  }, [code, language, themeId, backgroundId, title, windowStyle, padding, fontSize, showLineNumbers, setStatusText]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const safeName = (title.trim() || 'code-snippet').replace(/[^A-Za-z0-9._-]+/g, '-');
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeName}.png`;
        a.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    } else {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${safeName}.png`;
      a.click();
    }
  };

  const handleCopyPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedImg(true);
        window.setTimeout(() => setCopiedImg(false), 1600);
      } catch {
        // Ignore clipboard denial
      }
    }, 'image/png');
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        aria-label="Upload code snippet"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          void readFileText(f).then((txt) => {
            setCode(txt);
            setTitle(f.name);
          });
          e.target.value = '';
        }}
      />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setCode(CODE_IMAGE_SAMPLE);
            setTitle('tool-result.ts');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-lavender)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Open File</span>
        </button>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Theme:</span>
          <select aria-label="Code theme" value={themeId} onChange={(e) => setThemeId(e.target.value as CodeImageThemeId)} className="jk-select py-1 text-xs">
            {Object.values(CODE_IMAGE_THEMES).map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Backdrop:</span>
          <select aria-label="Background style" value={backgroundId} onChange={(e) => setBackgroundId(e.target.value as CodeImageBackgroundId)} className="jk-select py-1 text-xs">
            {Object.values(CODE_IMAGE_BACKGROUNDS).map((b) => (
              <option key={b.id} value={b.id}>{b.label}</option>
            ))}
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Titlebar:</span>
          <select aria-label="Window style" value={windowStyle} onChange={(e) => setWindowStyle(e.target.value as CodeWindowStyle)} className="jk-select py-1 text-xs">
            <option value="macos">macOS Dots</option>
            <option value="windows">Windows</option>
            <option value="minimal">Minimal</option>
            <option value="none">None</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Language:</span>
          <select aria-label="Code language" value={language} onChange={(e) => setLanguage(e.target.value as CodeImageLanguage)} className="jk-select py-1 text-xs">
            <option value="auto">Auto</option>
            <option value="typescript">TypeScript</option>
            <option value="javascript">JavaScript</option>
            <option value="html">HTML</option>
            <option value="css">CSS</option>
            <option value="json">JSON</option>
            <option value="sql">SQL</option>
            <option value="python">Python</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Padding:</span>
          <select aria-label="Padding" value={padding} onChange={(e) => setPadding(Number(e.target.value))} className="jk-select py-1 text-xs">
            {[16, 24, 40, 56, 72].map((p) => (
              <option key={p} value={p}>{p}px</option>
            ))}
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Size:</span>
          <select aria-label="Font size" value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="jk-select py-1 text-xs">
            {[12, 14, 16, 18].map((sz) => (
              <option key={sz} value={sz}>{sz}px</option>
            ))}
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Title:</span>
          <input
            type="text"
            aria-label="Titlebar filename"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="jk-input py-1 px-2 text-xs w-36 font-mono-jk"
          />
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={showLineNumbers} onChange={(e) => setShowLineNumbers(e.target.checked)} />
          <span>Line #</span>
        </label>

        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyPng()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copiedImg ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copiedImg ? 'Copied PNG' : 'Copy PNG'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download PNG</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
            <label htmlFor="m45-code-input" className="font-mono-jk text-xs font-extrabold uppercase">Source Code</label>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{code.split(/\r?\n/).length} lines</span>
          </div>
          <textarea
            id="m45-code-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            className="w-full min-h-[340px] flex-1 p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-none focus:outline-none"
          />
        </div>

        <div className="lg:col-span-7 jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">Rendered Canvas Preview</span>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
              {dimensions.width} × {dimensions.height} pt (2x export)
            </span>
          </div>
          <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-[var(--bg-subtle)]/50 min-h-[340px]">
            <canvas
              ref={canvasRef}
              data-testid="m45-code-canvas"
              className="max-w-full h-auto block"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
