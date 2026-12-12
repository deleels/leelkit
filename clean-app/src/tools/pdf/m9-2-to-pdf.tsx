import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, FilePlus2, FileUp, Play, RefreshCw, Trash2 } from 'lucide-react';
import {
  convertHtmlToPdf,
  convertImagesToPdf,
  convertMarkdownToPdf,
  convertTextToPdf,
  createSolidSamplePngBytes,
  formatFileBytes,
  M92_DEFAULT_SAMPLES,
  type DocumentPdfOptions,
  type ImagesToPdfOptions
} from '../../engines/pdf-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import { deriveOutputName, readFileBytes } from './m9-1-shared';
import {
  buildPreviewFromPdfBytes,
  EmptyDropPrompt,
  ErrorAlertBanner,
  PdfOutputSection,
  revokeThumbs,
  type BuiltPdfPreview
} from './m9-2-shared';

export { DocxToPdfTool, PptxToPdfTool } from './m9-2-office-to-pdf';

interface QueuedImage {
  id: string;
  name: string;
  bytes: Uint8Array;
  mime: string;
  previewUrl: string;
}

export function ImagesToPdfTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const inputRef = useRef<HTMLInputElement>(null);
  const handledInitialRef = useRef<File | null>(null);
  const [items, setItems] = useState<QueuedImage[]>([]);
  const [opts, setOpts] = useState<ImagesToPdfOptions>({ pageSize: 'a4', orientation: 'auto', marginPt: 24 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BuiltPdfPreview | null>(null);
  const itemsRef = useRef<QueuedImage[]>([]);
  itemsRef.current = items;
  const previewRef = useRef<BuiltPdfPreview | null>(null);
  previewRef.current = preview;

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
      if (previewRef.current) revokeThumbs(previewRef.current.thumbs);
    };
  }, []);

  const buildPdf = useCallback(
    async (list: QueuedImage[], currentOpts: ImagesToPdfOptions) => {
      if (list.length === 0) return;
      setBusy(true);
      setError(null);
      try {
        const res = await convertImagesToPdf(
          list.map((it) => ({ name: it.name, bytes: it.bytes, mime: it.mime })),
          currentOpts
        );
        const nextPreview = await buildPreviewFromPdfBytes(
          'images-bundle.pdf',
          res.pdfBytes,
          res.pageCount,
          `${list.length} image(s) combined`
        );
        setPreview((prev) => {
          if (prev) revokeThumbs(prev.thumbs);
          return nextPreview;
        });
        setStatusText(`Built ${res.pageCount}-page PDF (${formatFileBytes(res.pdfBytes.byteLength)})`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to convert images to PDF.');
      } finally {
        setBusy(false);
      }
    },
    [setStatusText]
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      setError(null);
      const next: QueuedImage[] = [];
      for (const f of files) {
        const bytes = await readFileBytes(f);
        const mime = f.type || 'image/png';
        next.push({
          id: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: f.name || 'image.png',
          bytes,
          mime,
          previewUrl: URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }))
        });
      }
      const merged = [...itemsRef.current, ...next];
      setItems(merged);
      await buildPdf(merged, opts);
    },
    [buildPdf, opts]
  );

  useEffect(() => {
    if (initialFile && initialFile !== handledInitialRef.current) {
      handledInitialRef.current = initialFile;
      void addFiles([initialFile]).finally(() => onClearInitialFile?.());
    }
  }, [initialFile, addFiles, onClearInitialFile]);

  const loadSampleImages = async () => {
    const samples: Array<{ name: string; color: [number, number, number] }> = [
      { name: 'sample-yellow.png', color: [255, 216, 77] },
      { name: 'sample-mint.png', color: [110, 231, 183] },
      { name: 'sample-coral.png', color: [255, 107, 94] }
    ];
    const next: QueuedImage[] = samples.map((s, idx) => {
      const bytes = createSolidSamplePngBytes(240, 160, s.color);
      return {
        id: `sample-${idx}`,
        name: s.name,
        bytes,
        mime: 'image/png',
        previewUrl: URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      };
    });
    setItems((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return next;
    });
    await buildPdf(next, opts);
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setItems(copy);
  };

  const removeItem = (index: number) => {
    const target = items[index];
    if (target) URL.revokeObjectURL(target.previewUrl);
    setItems(items.filter((_, i) => i !== index));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,image/*"
        aria-label="Choose image files"
        className="sr-only"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length > 0) void addFiles(list);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Images</span>
        </button>

        <button
          type="button"
          onClick={() => void loadSampleImages()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample Images</span>
        </button>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => void buildPdf(items, opts)}
            disabled={busy}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Build PDF ({items.length})</span>
          </button>
        )}
      </div>

      <ErrorAlertBanner error={error} />

      <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs font-bold">
          <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Page Size</span>
          <select
            value={opts.pageSize}
            onChange={(e) => setOpts((p) => ({ ...p, pageSize: e.target.value as ImagesToPdfOptions['pageSize'] }))}
            className="jk-select"
          >
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
            <option value="fit">Fit to Image</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-bold">
          <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Orientation</span>
          <select
            value={opts.orientation}
            onChange={(e) => setOpts((p) => ({ ...p, orientation: e.target.value as ImagesToPdfOptions['orientation'] }))}
            disabled={opts.pageSize === 'fit'}
            className="jk-select disabled:opacity-60"
          >
            <option value="auto">Auto per Image</option>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-bold min-w-[140px]">
          <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">
            Margin ({opts.marginPt} pt)
          </span>
          <input
            type="range"
            min={0}
            max={72}
            step={6}
            value={opts.marginPt}
            onChange={(e) => setOpts((p) => ({ ...p, marginPt: Number(e.target.value) }))}
            className="w-full accent-[#111111]"
          />
        </label>
      </div>

      {items.length === 0 ? (
        <EmptyDropPrompt
          title="Add PNG, JPG, WebP, GIF, or BMP images to combine into a PDF"
          subtitle="All image decoding and PDF embedding runs locally in your browser."
          sampleLabel="Load Sample Images"
          onLoadSample={() => void loadSampleImages()}
        />
      ) : (
        <div className="p-4 jk-surface space-y-2">
          <div className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">
            Image Queue ({items.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {items.map((it, idx) => (
              <div key={it.id} className="p-2.5 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded flex items-center gap-2.5">
                <img src={it.previewUrl} alt={it.name} className="w-12 h-12 object-cover border border-[var(--line-strong)] bg-white shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate">{it.name}</div>
                  <div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
                    #{idx + 1} · {formatFileBytes(it.bytes.byteLength)}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Move ${it.name} up`}
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 bg-white border border-[var(--line-strong)] rounded disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${it.name} down`}
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    className="p-1 bg-white border border-[var(--line-strong)] rounded disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${it.name}`}
                    onClick={() => removeItem(idx)}
                    className="p-1 bg-[var(--accent-danger)] border border-[var(--line-strong)] rounded cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <PdfOutputSection preview={preview} />
    </div>
  );
}

export function MarkupTextToPdfTool({
  mode,
  initialFile,
  onClearInitialFile
}: {
  mode: 'text' | 'markdown' | 'html';
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const inputRef = useRef<HTMLInputElement>(null);
  const handledInitialRef = useRef<File | null>(null);
  const [sourceText, setSourceText] = useState<string>(M92_DEFAULT_SAMPLES[mode]);
  const [fileName, setFileName] = useState<string>(`sample.${mode === 'markdown' ? 'md' : mode === 'html' ? 'html' : 'txt'}`);
  const [opts, setOpts] = useState<DocumentPdfOptions>({
    pageSize: 'a4',
    fontFamily: 'helvetica',
    fontSize: 11,
    marginPt: 54,
    lineHeight: 1.45,
    showPageNumbers: true
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BuiltPdfPreview | null>(null);
  const [renderedHtml, setRenderedHtml] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const previewRef = useRef<BuiltPdfPreview | null>(null);
  previewRef.current = preview;

  useEffect(() => {
    return () => {
      if (previewRef.current) revokeThumbs(previewRef.current.thumbs);
    };
  }, []);

  const convertNow = useCallback(
    async (content: string, name: string, currentOpts: DocumentPdfOptions) => {
      setBusy(true);
      setError(null);
      try {
        let pdfBytes: Uint8Array;
        let pageCount: number;
        let htmlPreview = '';
        if (mode === 'markdown') {
          const res = await convertMarkdownToPdf(content, currentOpts);
          pdfBytes = res.pdfBytes;
          pageCount = res.pageCount;
          htmlPreview = res.html;
        } else if (mode === 'html') {
          const res = await convertHtmlToPdf(content, currentOpts);
          pdfBytes = res.pdfBytes;
          pageCount = res.pageCount;
          htmlPreview = res.cleanHtml;
        } else {
          const res = await convertTextToPdf(content, currentOpts);
          pdfBytes = res.pdfBytes;
          pageCount = res.pageCount;
        }
        const outName = deriveOutputName(name.replace(/\.[^.]+$/, ''), mode);
        const nextPreview = await buildPreviewFromPdfBytes(outName, pdfBytes, pageCount, `${mode.toUpperCase()} typeset`);
        setPreview((prev) => {
          if (prev) revokeThumbs(prev.thumbs);
          return nextPreview;
        });
        setRenderedHtml(htmlPreview);
        setStatusText(`Generated ${pageCount}-page PDF (${formatFileBytes(pdfBytes.byteLength)})`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'PDF conversion failed.');
      } finally {
        setBusy(false);
      }
    },
    [mode, setStatusText]
  );

  useEffect(() => {
    const sample = M92_DEFAULT_SAMPLES[mode];
    const defaultName = `sample.${mode === 'markdown' ? 'md' : mode === 'html' ? 'html' : 'txt'}`;
    setSourceText(sample);
    setFileName(defaultName);
    void convertNow(sample, defaultName, opts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (initialFile && initialFile !== handledInitialRef.current) {
      handledInitialRef.current = initialFile;
      void initialFile
        .text()
        .then((txt) => {
          setSourceText(txt);
          setFileName(initialFile.name);
          return convertNow(txt, initialFile.name, opts);
        })
        .finally(() => onClearInitialFile?.());
    }
  }, [initialFile, convertNow, onClearInitialFile, opts]);

  const handleLoadSample = () => {
    const sample = M92_DEFAULT_SAMPLES[mode];
    const defaultName = `sample.${mode === 'markdown' ? 'md' : mode === 'html' ? 'html' : 'txt'}`;
    setSourceText(sample);
    setFileName(defaultName);
    void convertNow(sample, defaultName, opts);
  };

  const acceptAttr =
    mode === 'markdown' ? '.md,.markdown,text/markdown,text/plain' : mode === 'html' ? '.html,.htm,text/html' : '.txt,.log,.text,text/plain';

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept={acceptAttr}
        aria-label={`Upload ${mode} file`}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void f.text().then((txt) => {
              setSourceText(txt);
              setFileName(f.name);
              void convertNow(txt, f.name, opts);
            });
          }
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Upload File</span>
        </button>

        <button
          type="button"
          onClick={handleLoadSample}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample</span>
        </button>

        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(sourceText);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--surface-raised)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy Source'}</span>
        </button>

        <button
          type="button"
          onClick={() => void convertNow(sourceText, fileName, opts)}
          disabled={busy}
          className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-60"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Generating...' : 'Generate PDF'}</span>
        </button>
      </div>

      <ErrorAlertBanner error={error} />

      <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs font-bold">
          <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Page Size</span>
          <select value={opts.pageSize} onChange={(e) => setOpts((p) => ({ ...p, pageSize: e.target.value as 'a4' | 'letter' }))} className="jk-select">
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-bold">
          <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Font</span>
          <select
            value={opts.fontFamily}
            onChange={(e) => setOpts((p) => ({ ...p, fontFamily: e.target.value as 'helvetica' | 'times' | 'courier' }))}
            className="jk-select"
          >
            <option value="helvetica">Helvetica</option>
            <option value="times">Times Roman</option>
            <option value="courier">Courier</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-bold w-24">
          <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Size (pt)</span>
          <input
            type="number"
            min={8}
            max={20}
            value={opts.fontSize}
            onChange={(e) => setOpts((p) => ({ ...p, fontSize: Number(e.target.value) || 11 }))}
            className="jk-input font-mono-jk text-xs"
          />
        </label>

        <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-bold bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer">
          <input
            type="checkbox"
            checked={opts.showPageNumbers !== false}
            onChange={(e) => setOpts((p) => ({ ...p, showPageNumbers: e.target.checked }))}
          />
          <span>Page Numbers</span>
        </label>
      </div>

      <div className={renderedHtml ? 'grid grid-cols-1 lg:grid-cols-2 gap-4' : 'space-y-4'}>
        <div className="p-4 jk-surface space-y-2">
          <div className="flex items-center justify-between font-mono-jk text-xs font-bold">
            <span className="uppercase">{mode} Input</span>
            <span className="text-[var(--ink-muted)]">{sourceText.length} chars</span>
          </div>
          <textarea
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            rows={13}
            aria-label={`${mode} source input`}
            className="jk-input font-mono-jk text-xs leading-relaxed"
          />
        </div>

        {renderedHtml && (
          <div className="p-4 jk-surface space-y-2">
            <div className="font-mono-jk text-xs font-bold uppercase">Sanitized HTML Preview</div>
            <div
              data-testid="markup-html-preview"
              className="p-4 bg-white text-[#111111] border border-[var(--line-strong)] rounded max-h-[320px] overflow-auto text-sm space-y-2"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          </div>
        )}
      </div>

      <PdfOutputSection preview={preview} />
    </div>
  );
}
