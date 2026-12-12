import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, FileUp, Play, RefreshCw } from 'lucide-react';
import {
  convertDocxToPdf,
  convertPptxToPdf,
  createSampleDocxBytes,
  createSamplePptxBytes,
  formatFileBytes,
  type DocumentPdfOptions,
  type PptxSlideData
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

export function DocxToPdfTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const inputRef = useRef<HTMLInputElement>(null);
  const handledInitialRef = useRef<File | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [docxBytes, setDocxBytes] = useState<Uint8Array | null>(null);
  const [opts, setOpts] = useState<DocumentPdfOptions>({
    pageSize: 'a4',
    fontFamily: 'helvetica',
    fontSize: 11,
    showPageNumbers: true
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [htmlPreview, setHtmlPreview] = useState<string>('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [preview, setPreview] = useState<BuiltPdfPreview | null>(null);
  const previewRef = useRef<BuiltPdfPreview | null>(null);
  previewRef.current = preview;

  useEffect(() => {
    return () => {
      if (previewRef.current) revokeThumbs(previewRef.current.thumbs);
    };
  }, []);

  const runDocx = useCallback(
    async (bytes: Uint8Array, name: string, currentOpts: DocumentPdfOptions) => {
      setBusy(true);
      setError(null);
      try {
        const res = await convertDocxToPdf(bytes, currentOpts);
        const outName = deriveOutputName(name.replace(/\.docx$/i, ''), 'converted');
        const nextPreview = await buildPreviewFromPdfBytes(outName, res.pdfBytes, res.pageCount, `${res.blockCount} blocks typeset`);
        setPreview((prev) => {
          if (prev) revokeThumbs(prev.thumbs);
          return nextPreview;
        });
        setHtmlPreview(res.html);
        setWarnings(res.warnings);
        setStatusText(`Converted ${name} to ${res.pageCount}-page PDF`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'DOCX conversion failed.');
      } finally {
        setBusy(false);
      }
    },
    [setStatusText]
  );

  const loadDocxFile = useCallback(
    async (file: File) => {
      const bytes = await readFileBytes(file);
      setDocxBytes(bytes);
      setFileName(file.name || 'document.docx');
      await runDocx(bytes, file.name || 'document.docx', opts);
    },
    [opts, runDocx]
  );

  useEffect(() => {
    if (initialFile && initialFile !== handledInitialRef.current) {
      handledInitialRef.current = initialFile;
      void loadDocxFile(initialFile).finally(() => onClearInitialFile?.());
    }
  }, [initialFile, loadDocxFile, onClearInitialFile]);

  const loadSample = () => {
    const bytes = createSampleDocxBytes();
    setDocxBytes(bytes);
    setFileName('sample-brief.docx');
    void runDocx(bytes, 'sample-brief.docx', opts);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        aria-label="Choose DOCX file"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadDocxFile(f);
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
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Choose DOCX</span>
        </button>

        <button
          type="button"
          onClick={loadSample}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample DOCX</span>
        </button>

        {docxBytes && (
          <>
            <span className="jk-pill bg-[var(--bg-subtle)]">
              {fileName} · {formatFileBytes(docxBytes.byteLength)}
            </span>
            {htmlPreview && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(htmlPreview);
                  setCopiedHtml(true);
                  setTimeout(() => setCopiedHtml(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {copiedHtml ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedHtml ? 'Copied HTML' : 'Copy HTML'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void runDocx(docxBytes, fileName, opts)}
              disabled={busy}
              className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Re-convert</span>
            </button>
          </>
        )}
      </div>

      <ErrorAlertBanner error={error} />

      {!docxBytes ? (
        <EmptyDropPrompt
          title="Drop a Word (.docx) file to convert to PDF locally"
          subtitle="Powered by Mammoth OOXML extraction + DOMPurify + pdf-lib."
          sampleLabel="Load Sample DOCX"
          onPickFile={(f) => void loadDocxFile(f)}
          onLoadSample={loadSample}
        />
      ) : (
        <>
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

            {warnings.length > 0 && (
              <span className="jk-pill bg-[var(--accent-primary)] text-[#111111]">
                {warnings.length} Mammoth warning(s)
              </span>
            )}
          </div>

          {htmlPreview && (
            <div className="p-4 jk-surface space-y-2">
              <div className="font-mono-jk text-xs font-bold uppercase">Extracted Document Structure</div>
              <div
                data-testid="docx-html-preview"
                className="p-4 bg-white text-[#111111] border border-[var(--line-strong)] rounded text-sm space-y-2 max-h-60 overflow-auto"
                dangerouslySetInnerHTML={{ __html: htmlPreview }}
              />
            </div>
          )}

          <PdfOutputSection preview={preview} />
        </>
      )}
    </div>
  );
}

export function PptxToPdfTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const inputRef = useRef<HTMLInputElement>(null);
  const handledInitialRef = useRef<File | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [pptxBytes, setPptxBytes] = useState<Uint8Array | null>(null);
  const [slideTheme, setSlideTheme] = useState<'light' | 'dark'>('light');
  const [accentHex, setAccentHex] = useState<string>('#ffd84d');
  const [includeNotes, setIncludeNotes] = useState<boolean>(true);
  const [slides, setSlides] = useState<PptxSlideData[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BuiltPdfPreview | null>(null);
  const previewRef = useRef<BuiltPdfPreview | null>(null);
  previewRef.current = preview;

  useEffect(() => {
    return () => {
      if (previewRef.current) revokeThumbs(previewRef.current.thumbs);
    };
  }, []);

  const runPptx = useCallback(
    async (bytes: Uint8Array, name: string, theme: 'light' | 'dark', accent: string, notes: boolean) => {
      setBusy(true);
      setError(null);
      try {
        const res = await convertPptxToPdf(bytes, { slideTheme: theme, accentHex: accent, includeNotes: notes });
        const outName = deriveOutputName(name.replace(/\.pptx$/i, ''), 'slides');
        const nextPreview = await buildPreviewFromPdfBytes(outName, res.pdfBytes, res.pageCount, `${res.slides.length} slide(s) exported`);
        setPreview((prev) => {
          if (prev) revokeThumbs(prev.thumbs);
          return nextPreview;
        });
        setSlides(res.slides);
        setStatusText(`Exported ${res.slides.length}-slide PDF deck (${formatFileBytes(res.pdfBytes.byteLength)})`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'PPTX conversion failed.');
      } finally {
        setBusy(false);
      }
    },
    [setStatusText]
  );

  const loadPptxFile = useCallback(
    async (file: File) => {
      const bytes = await readFileBytes(file);
      setPptxBytes(bytes);
      setFileName(file.name || 'presentation.pptx');
      await runPptx(bytes, file.name || 'presentation.pptx', slideTheme, accentHex, includeNotes);
    },
    [accentHex, includeNotes, runPptx, slideTheme]
  );

  useEffect(() => {
    if (initialFile && initialFile !== handledInitialRef.current) {
      handledInitialRef.current = initialFile;
      void loadPptxFile(initialFile).finally(() => onClearInitialFile?.());
    }
  }, [initialFile, loadPptxFile, onClearInitialFile]);

  const loadSample = () => {
    const bytes = createSamplePptxBytes();
    setPptxBytes(bytes);
    setFileName('sample-deck.pptx');
    void runPptx(bytes, 'sample-deck.pptx', slideTheme, accentHex, includeNotes);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        aria-label="Choose PPTX file"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadPptxFile(f);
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
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Choose PPTX</span>
        </button>

        <button
          type="button"
          onClick={loadSample}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample PPTX</span>
        </button>

        {pptxBytes && (
          <>
            <span className="jk-pill bg-[var(--bg-subtle)]">
              {fileName} · {slides.length} slides · {formatFileBytes(pptxBytes.byteLength)}
            </span>
            <button
              type="button"
              onClick={() => void runPptx(pptxBytes, fileName, slideTheme, accentHex, includeNotes)}
              disabled={busy}
              className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Re-render Deck</span>
            </button>
          </>
        )}
      </div>

      <ErrorAlertBanner error={error} />

      {!pptxBytes ? (
        <EmptyDropPrompt
          title="Drop a PowerPoint (.pptx) deck to export 16:9 PDF slides"
          subtitle="Unzips OOXML slides and speaker notes locally with fflate + pdf-lib."
          sampleLabel="Load Sample PPTX"
          onPickFile={(f) => void loadPptxFile(f)}
          onLoadSample={loadSample}
        />
      ) : (
        <>
          <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-xs font-bold">
              <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Slide Theme</span>
              <select value={slideTheme} onChange={(e) => setSlideTheme(e.target.value as 'light' | 'dark')} className="jk-select">
                <option value="light">Light Paper</option>
                <option value="dark">Dark Studio</option>
              </select>
            </label>

            <div className="space-y-1 text-xs font-bold">
              <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Accent Stripe</span>
              <div className="flex items-center gap-1.5">
                {['#ffd84d', '#6ee7b7', '#ff6b5e', '#7fd8ff'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select accent ${hex}`}
                    onClick={() => setAccentHex(hex)}
                    className={`w-7 h-7 border border-[var(--line-strong)] rounded cursor-pointer ${accentHex === hex ? 'ring-2 ring-[#5b7cfa]' : ''}`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-bold bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer">
              <input type="checkbox" checked={includeNotes} onChange={(e) => setIncludeNotes(e.target.checked)} />
              <span>Include Speaker Notes</span>
            </label>
          </div>

          <PdfOutputSection preview={preview} />
        </>
      )}
    </div>
  );
}
