import { useCallback, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText } from 'lucide-react';
import { extractPdfTextAndHtml, type PdfTextHtmlExtraction } from '../../engines/pdf-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import { deriveOutputName, downloadPdfBytes } from './m9-1-shared';
import {
  EmptyDropPrompt,
  FromPdfToolbar,
  usePdfBytesSource,
  type LoadedPdfDoc
} from './m9-2-shared';

function PdfTextHtmlTool({
  mode,
  initialFile,
  onClearInitialFile
}: {
  mode: 'text' | 'html';
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [pageRange, setPageRange] = useState('');
  const [includePageMarkers, setIncludePageMarkers] = useState(true);
  const [docTitle, setDocTitle] = useState('Converted PDF Document');
  const [viewMode, setViewMode] = useState<'primary' | 'secondary'>('primary');
  const [result, setResult] = useState<PdfTextHtmlExtraction | null>(null);
  const [copied, setCopied] = useState(false);

  const runExtract = useCallback(
    async (targetDoc: LoadedPdfDoc, range: string, markers: boolean, title: string) => {
      const extracted = await extractPdfTextAndHtml(targetDoc.bytes, {
        pageRange: range,
        includePageMarkers: markers,
        title: title.trim() || targetDoc.fileName.replace(/\.pdf$/i, '')
      });
      setResult(extracted);
      setStatusText(
        mode === 'html'
          ? `Reconstructed semantic HTML (${extracted.pages.length} page(s))`
          : `Extracted ${extracted.totalWords} words across ${extracted.pages.length} page(s)`
      );
    },
    [mode, setStatusText]
  );

  const source = usePdfBytesSource({
    initialFile,
    onClearInitialFile,
    onLoaded: async (loaded) => {
      const nextTitle = loaded.fileName.replace(/\.pdf$/i, '') || 'Converted PDF Document';
      setDocTitle(nextTitle);
      await runExtract(loaded, pageRange, includePageMarkers, nextTitle);
    }
  });

  const handleRerun = async () => {
    if (!source.doc) return;
    source.setLoading(true);
    source.setError(null);
    try {
      await runExtract(source.doc, pageRange, includePageMarkers, docTitle);
    } catch (err) {
      source.setError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      source.setLoading(false);
    }
  };

  const payload = result ? (mode === 'html' ? result.fullHtmlDocument : result.plainText) : '';

  const handleCopy = async () => {
    if (!payload) return;
    await navigator.clipboard.writeText(payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    setStatusText(`Copied ${mode === 'html' ? 'HTML' : 'text'} to clipboard`);
  };

  const handleDownload = () => {
    if (!source.doc || !payload) return;
    downloadPdfBytes(
      deriveOutputName(source.doc.fileName, mode === 'html' ? 'converted' : 'extracted', mode === 'html' ? 'html' : 'txt'),
      new TextEncoder().encode(payload),
      mode === 'html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8'
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <FromPdfToolbar
        doc={source.doc}
        loading={source.loading}
        error={source.error}
        onPickFile={(f) => void source.loadFile(f)}
        onLoadSample={() => void source.loadSample()}
        extraActions={
          result && (
            <>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : mode === 'html' ? 'Copy HTML' : 'Copy Text'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>{mode === 'html' ? 'Download .html' : 'Download .txt'}</span>
              </button>
            </>
          )
        }
      />

      {!source.doc ? (
        <EmptyDropPrompt
          title={
            mode === 'html'
              ? 'Drop a PDF to reconstruct semantic headings, paragraphs, and lists as HTML'
              : 'Drop a PDF to extract clean reading-order plain text'
          }
          subtitle="Runs 100% locally in your browser with DOMPurify sanitization."
          sampleLabel="Load Sample PDF"
          onPickFile={(f) => void source.loadFile(f)}
          onLoadSample={() => void source.loadSample()}
        />
      ) : (
        <>
          <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
            {mode === 'html' && (
              <label className="space-y-1 text-xs font-bold flex-1 min-w-[180px]">
                <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">HTML Document Title</span>
                <input type="text" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} className="jk-input text-xs" />
              </label>
            )}

            <label className="space-y-1 text-xs font-bold flex-1 min-w-[140px]">
              <span className="block font-mono-jk uppercase text-[11px] text-[var(--ink-muted)]">Pages (blank = all)</span>
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="e.g. 1-3"
                className="jk-input font-mono-jk text-xs"
              />
            </label>

            {mode === 'text' && (
              <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-bold bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePageMarkers}
                  onChange={(e) => setIncludePageMarkers(e.target.checked)}
                />
                <span>Include page markers</span>
              </label>
            )}

            <button
              type="button"
              onClick={() => void handleRerun()}
              disabled={source.loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {mode === 'html' ? <FileCode2 className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
              <span>{mode === 'html' ? 'Rebuild HTML' : 'Extract Text'}</span>
            </button>
          </div>

          {result && (
            <div className="p-4 jk-surface space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span data-testid={mode === 'html' ? 'pdf-html-stats' : 'pdf-text-stats'} className="jk-pill bg-[var(--bg-subtle)]">
                  {result.pages.length} page(s) · {result.totalWords} words · {payload.length} chars
                </span>
                <div className="inline-flex border border-[var(--line-strong)] rounded overflow-hidden">
                  {(['primary', 'secondary'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setViewMode(m)}
                      className={`px-3 py-1 text-xs font-extrabold cursor-pointer ${
                        viewMode === m ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                      }`}
                    >
                      {mode === 'html'
                        ? m === 'primary'
                          ? 'Rendered Preview'
                          : 'HTML Source'
                        : m === 'primary'
                          ? 'Combined Text'
                          : 'By Page'}
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'html' && viewMode === 'primary' ? (
                <div
                  data-testid="pdf-html-preview"
                  className="p-5 bg-white text-[#111111] border border-[var(--line-strong)] rounded prose max-w-none text-sm leading-relaxed space-y-3"
                  dangerouslySetInnerHTML={{ __html: result.bodyHtml }}
                />
              ) : mode === 'text' && viewMode === 'secondary' ? (
                <div className="space-y-3">
                  {result.pages.map((pg) => (
                    <div key={pg.pageNumber} className="p-3 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded space-y-1.5">
                      <div className="flex items-center justify-between font-mono-jk text-xs font-bold">
                        <span>Page {pg.pageNumber}</span>
                        <span className="text-[var(--ink-muted)]">{pg.wordCount} words</span>
                      </div>
                      <pre className="whitespace-pre-wrap font-mono-jk text-xs leading-relaxed m-0">
                        {pg.text || '(No selectable text found on this page)'}
                      </pre>
                    </div>
                  ))}
                </div>
              ) : (
                <textarea
                  readOnly
                  value={payload}
                  rows={16}
                  aria-label={mode === 'html' ? 'Generated HTML source' : 'Extracted plain text'}
                  className="jk-input font-mono-jk text-xs leading-relaxed"
                />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function PdfToTextTool(props: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  return <PdfTextHtmlTool mode="text" {...props} />;
}

export function PdfToHtmlTool(props: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  return <PdfTextHtmlTool mode="html" {...props} />;
}
