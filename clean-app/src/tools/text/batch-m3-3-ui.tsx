import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileUp, RefreshCw, Shuffle, Trash2 } from 'lucide-react';
import 'katex/dist/katex.min.css';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  addLineNumbers, cleanText, computeMarkdownDiff, computeTextDiff,
  convertHtmlToMarkdown, convertSmartQuotes, downloadTextOrBytes,
  extractMarkdownLinks, findAndReplace, formatMarkdown, generateLoremIpsum,
  generateMarkdownToc, M33_TOOL_SAMPLES, removeDuplicateLines, removeEmptyLines,
  removeExtraSpaces, renderMarkdownToSanitizedHtml, isKatexReady, preloadKatex, reverseLines, shuffleLines,
  sortLines, stripHtmlTags, trimWhitespace,
  type DiffMode, type LoremUnit, type MarkdownDiffResult, type SortLinesMode, type TrimMode
} from '../../engines/markdown-latex';

const LatexEditorTool = lazy(() => import('./LatexEditorTool'));

function useCopyButton() {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore clipboard failure */ }
  }, []);
  return { copied, copy };
}

function ActionBar({ onCopy, copied, onDownload, onSample, onClear, onUpload }: {
  onCopy?: () => void; copied?: boolean; onDownload?: () => void;
  onSample?: () => void; onClear?: () => void; onUpload?: (file: File) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {onUpload && (
        <label className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded">
          <FileUp className="w-3.5 h-3.5" /><span>Load</span>
          <input type="file" accept=".txt,.md,.html,.htm,.tex,.csv,.log" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ''; }} />
        </label>
      )}
      {onSample && <button type="button" onClick={onSample} className="px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded">Sample</button>}
      {onClear && <button type="button" onClick={onClear} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded"><Trash2 className="w-3.5 h-3.5" /> Clear</button>}
      {onCopy && (
        <button type="button" onClick={onCopy} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer rounded">
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}<span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      )}
      {onDownload && <button type="button" onClick={onDownload} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer rounded"><Download className="w-3.5 h-3.5" /> Download</button>}
    </div>
  );
}

function LoremTool() {
  const { setStatusText } = useToolShell();
  const { copied, copy } = useCopyButton();
  const [unit, setUnit] = useState<LoremUnit>('paragraphs');
  const [count, setCount] = useState(3);
  const [classic, setClassic] = useState(true);
  const [nonce, setNonce] = useState(0);

  const output = useMemo(() => { void nonce; return generateLoremIpsum({ unit, count, startWithClassic: classic }); }, [unit, count, classic, nonce]);

  useEffect(() => {
    const words = output.trim() ? output.trim().split(/\s+/).length : 0;
    setStatusText(`Generated ${words} words (${output.length} chars) locally`);
  }, [output, setStatusText]);

  return (
    <div className="jk-surface p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select value={unit} onChange={(e) => setUnit(e.target.value as LoremUnit)} className="jk-select" aria-label="Unit">
            <option value="paragraphs">Paragraphs</option>
            <option value="sentences">Sentences</option>
            <option value="words">Words</option>
          </select>
          <input type="number" min={1} max={200} value={count} onChange={(e) => setCount(Math.max(1, Math.min(200, Number(e.target.value) || 1)))} className="jk-input w-24 font-mono-jk" aria-label="Count" />
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={classic} onChange={(e) => setClassic(e.target.checked)} /><span>Start with "Lorem ipsum"</span></label>
          <button type="button" onClick={() => setNonce((n) => n + 1)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded"><RefreshCw className="w-3.5 h-3.5" /> Regenerate</button>
        </div>
        <ActionBar copied={copied} onCopy={() => void copy(output)} onDownload={() => downloadTextOrBytes('lorem-ipsum.txt', output)} />
      </div>
      <textarea readOnly value={output} rows={12} aria-label="Generated Lorem Ipsum" className="jk-input font-mono-jk text-sm leading-relaxed" />
    </div>
  );
}

function DiffTool({ slug, initialFile, onClearInitialFile }: { slug: string; initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const { copied, copy } = useCopyButton();
  const isMd = slug === 'markdown-diff';
  const [before, setBefore] = useState(isMd ? '# Release v1\n\n- Fast local diff\n- Zero uploads' : 'line one\nline two\nline three');
  const [after, setAfter] = useState(isMd ? '# Release v2\n\n- Fast local diff\n- Word & line modes\n- Zero uploads' : 'line one\nline two updated\nline three\nline four');
  const [mode, setMode] = useState<DiffMode>('lines');
  const [view, setView] = useState<'diff' | 'preview'>('diff');

  useEffect(() => {
    if (!initialFile) return;
    void initialFile.text().then((txt) => { setBefore(txt); onClearInitialFile?.(); });
  }, [initialFile, onClearInitialFile]);

  const diffRes = useMemo(() => (isMd ? computeMarkdownDiff(before, after, mode) : computeTextDiff(before, after, mode)), [before, after, isMd, mode]);

  useEffect(() => { setStatusText(`+${diffRes.addedCount} added · -${diffRes.removedCount} removed`); }, [diffRes, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select value={mode} onChange={(e) => setMode(e.target.value as DiffMode)} className="jk-select" aria-label="Diff granularity">
            <option value="lines">Line Diff</option>
            <option value="words">Word Diff</option>
            <option value="chars">Char Diff</option>
          </select>
          {isMd && (
            <div className="inline-flex border border-[var(--line-strong)] rounded overflow-hidden">
              <button type="button" onClick={() => setView('diff')} className={`px-2.5 py-1 text-xs font-extrabold cursor-pointer ${view === 'diff' ? 'bg-[var(--ink)] text-[var(--surface)]' : ''}`}>Source Diff</button>
              <button type="button" onClick={() => setView('preview')} className={`px-2.5 py-1 text-xs font-extrabold cursor-pointer ${view === 'preview' ? 'bg-[var(--ink)] text-[var(--surface)]' : ''}`}>Rendered HTML</button>
            </div>
          )}
          <span className="jk-pill jk-pill-mint">+{diffRes.addedCount}</span>
          <span className="jk-pill bg-[var(--accent-danger)] text-[#111111]">-{diffRes.removedCount}</span>
        </div>
        <ActionBar copied={copied} onCopy={() => void copy(diffRes.patch)} onDownload={() => downloadTextOrBytes('changes.patch', diffRes.patch)} onClear={() => { setBefore(''); setAfter(''); }} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="jk-surface p-3 space-y-1.5">
          <div className="font-mono-jk text-xs font-extrabold uppercase">Before (Original)</div>
          <textarea value={before} onChange={(e) => setBefore(e.target.value)} rows={10} aria-label="Before text" className="jk-input font-mono-jk text-xs" />
        </div>
        <div className="jk-surface p-3 space-y-1.5">
          <div className="font-mono-jk text-xs font-extrabold uppercase">After (Modified)</div>
          <textarea value={after} onChange={(e) => setAfter(e.target.value)} rows={10} aria-label="After text" className="jk-input font-mono-jk text-xs" />
        </div>
      </div>

      {isMd && view === 'preview' && 'beforeHtml' in diffRes ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="jk-surface p-4 prose max-w-none text-sm" dangerouslySetInnerHTML={{ __html: (diffRes as MarkdownDiffResult).beforeHtml }} />
          <div className="jk-surface p-4 prose max-w-none text-sm" dangerouslySetInnerHTML={{ __html: (diffRes as MarkdownDiffResult).afterHtml }} />
        </div>
      ) : (
        <div className="jk-surface p-4 font-mono-jk text-xs whitespace-pre-wrap leading-relaxed" data-testid="diff-output">
          {diffRes.parts.map((p, idx) => (
            <span key={idx} className={p.added ? 'bg-emerald-200 dark:bg-emerald-900/70 text-[#111111] dark:text-emerald-100' : p.removed ? 'bg-rose-200 dark:bg-rose-900/70 text-[#111111] dark:text-rose-100 line-through' : ''}>
              {p.value}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function MarkdownSuiteTool({ slug, initialFile, onClearInitialFile }: { slug: string; initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const { copied, copy } = useCopyButton();
  const [input, setInput] = useState(M33_TOOL_SAMPLES[slug] ?? M33_TOOL_SAMPLES['markdown-editor']);
  const [gfm, setGfm] = useState(true);
  const [breaks, setBreaks] = useState(false);
  const [headingStyle, setHeadingStyle] = useState<'atx' | 'setext'>('atx');
  const [bulletMarker, setBulletMarker] = useState<'-' | '*'>('-');
  const [minDepth, setMinDepth] = useState(1);
  const [maxDepth, setMaxDepth] = useState(4);
  const [orderedToc, setOrderedToc] = useState(false);
  const [linkFilter, setLinkFilter] = useState('');

  useEffect(() => {
    if (!initialFile) return;
    void initialFile.text().then((txt) => { setInput(txt); onClearInitialFile?.(); });
  }, [initialFile, onClearInitialFile]);

  // Only the editor, preview and HTML modes show rendered Markdown. KaTeX loads on demand for them.
  const rendersMarkdown = slug === 'markdown-editor' || slug === 'markdown-preview' || slug === 'markdown-to-html';
  const [katexReady, setKatexReady] = useState(isKatexReady);
  useEffect(() => {
    if (!rendersMarkdown || katexReady) return;
    let active = true;
    void preloadKatex().then(() => {
      if (active) setKatexReady(true);
    });
    return () => {
      active = false;
    };
  }, [rendersMarkdown, katexReady]);
  const sanitizedHtml = useMemo(
    () => (rendersMarkdown ? renderMarkdownToSanitizedHtml(input, { gfm, breaks, math: true }) : ''),
    // katexReady re-renders math after KaTeX loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rendersMarkdown, input, gfm, breaks, katexReady]
  );
  const mdFromHtml = useMemo(() => (slug === 'html-to-markdown' ? convertHtmlToMarkdown(input, { headingStyle, bulletListMarker: bulletMarker }) : ''), [slug, input, headingStyle, bulletMarker]);
  const formattedMd = useMemo(() => (slug === 'markdown-formatter' ? formatMarkdown(input) : ''), [slug, input]);
  const links = useMemo(() => (slug === 'markdown-link-extractor' ? extractMarkdownLinks(input) : []), [slug, input]);
  const filteredLinks = useMemo(
    () => links.filter((l) => !linkFilter || l.url.toLowerCase().includes(linkFilter.toLowerCase()) || l.text.toLowerCase().includes(linkFilter.toLowerCase())),
    [links, linkFilter]
  );
  const tocRes = useMemo(() => (slug === 'markdown-toc' ? generateMarkdownToc(input, { minDepth, maxDepth, ordered: orderedToc }) : null), [slug, input, minDepth, maxDepth, orderedToc]);

  const primaryOutput =
    slug === 'html-to-markdown' ? mdFromHtml
      : slug === 'markdown-formatter' ? formattedMd
        : slug === 'markdown-toc' ? (tocRes?.toc ?? '')
          : slug === 'markdown-link-extractor' ? filteredLinks.map((l) => l.url).join('\n')
            : sanitizedHtml;

  useEffect(() => {
    if (slug === 'markdown-link-extractor') setStatusText(`Extracted ${links.length} links`);
    else if (slug === 'markdown-toc') setStatusText(`Found ${tocRes?.headings.length ?? 0} headings`);
    else setStatusText(`${input.length} input chars → ${primaryOutput.length} output chars`);
  }, [slug, links.length, tocRes?.headings.length, input.length, primaryOutput.length, setStatusText]);

  return (
    <div className="space-y-3">
      <div className="jk-surface p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(slug === 'markdown-editor' || slug === 'markdown-preview' || slug === 'markdown-to-html') && (
            <>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={gfm} onChange={(e) => setGfm(e.target.checked)} /> GFM</label>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={breaks} onChange={(e) => setBreaks(e.target.checked)} /> Line breaks</label>
            </>
          )}
          {slug === 'markdown-editor' && (
            <div className="flex flex-wrap gap-1">
              {[{ l: 'H2', v: '\n## Heading\n' }, { l: 'Bold', v: '**bold**' }, { l: 'Link', v: '[label](https://example.com)' }, { l: 'Math', v: '$x^2$' }].map((b) => (
                <button key={b.l} type="button" onClick={() => setInput((s) => `${s}${b.v}`)} className="px-2 py-0.5 font-mono-jk text-xs font-bold bg-[var(--bg-subtle)] border border-[var(--line)] rounded cursor-pointer">{b.l}</button>
              ))}
            </div>
          )}
          {slug === 'html-to-markdown' && (
            <>
              <select value={headingStyle} onChange={(e) => setHeadingStyle(e.target.value as 'atx' | 'setext')} className="jk-select" aria-label="Heading style">
                <option value="atx">ATX (# Heading)</option>
                <option value="setext">Setext (Underline)</option>
              </select>
              <select value={bulletMarker} onChange={(e) => setBulletMarker(e.target.value as '-' | '*')} className="jk-select" aria-label="Bullet marker">
                <option value="-">Dash (-)</option>
                <option value="*">Asterisk (*)</option>
              </select>
            </>
          )}
          {slug === 'markdown-toc' && (
            <>
              <select value={minDepth} onChange={(e) => setMinDepth(Number(e.target.value))} className="jk-select" aria-label="Min heading level">
                {[1, 2, 3].map((d) => <option key={d} value={d}>Min H{d}</option>)}
              </select>
              <select value={maxDepth} onChange={(e) => setMaxDepth(Number(e.target.value))} className="jk-select" aria-label="Max heading level">
                {[2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>Max H{d}</option>)}
              </select>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={orderedToc} onChange={(e) => setOrderedToc(e.target.checked)} /> Numbered</label>
            </>
          )}
          {slug === 'markdown-link-extractor' && (
            <input type="search" value={linkFilter} onChange={(e) => setLinkFilter(e.target.value)} placeholder="Filter links..." className="jk-input w-48 py-1 text-xs" aria-label="Filter links" />
          )}
        </div>
        <ActionBar
          copied={copied}
          onCopy={() => void copy(primaryOutput)}
          onDownload={() => downloadTextOrBytes(slug === 'markdown-to-html' ? 'output.html' : 'output.md', primaryOutput)}
          onSample={() => setInput(M33_TOOL_SAMPLES[slug] ?? M33_TOOL_SAMPLES['markdown-editor'])}
          onClear={() => setInput('')}
          onUpload={(f) => void f.text().then(setInput)}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="jk-surface p-3 space-y-1.5">
          <div className="font-mono-jk text-xs font-extrabold uppercase">{slug === 'html-to-markdown' ? 'HTML Input' : 'Markdown Input'}</div>
          <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={16} aria-label="Source input" className="jk-input font-mono-jk text-xs leading-relaxed" />
        </div>
        <div className="jk-surface p-3 space-y-1.5 overflow-auto max-h-[460px]">
          <div className="font-mono-jk text-xs font-extrabold uppercase">
            {slug === 'markdown-editor' || slug === 'markdown-preview' ? 'Sanitized Live Preview'
              : slug === 'markdown-link-extractor' ? `Extracted Links (${filteredLinks.length})` : 'Output'}
          </div>
          {slug === 'markdown-editor' || slug === 'markdown-preview' ? (
            <div data-testid="markdown-preview-pane" className="p-3 bg-[var(--surface-raised)] border border-[var(--line)] rounded text-sm space-y-2 leading-relaxed" dangerouslySetInnerHTML={{ __html: sanitizedHtml }} />
          ) : slug === 'markdown-link-extractor' ? (
            <div className="overflow-auto">
              <table className="w-full text-xs font-mono-jk border-collapse">
                <thead>
                  <tr className="border-b-2 border-[var(--line)] text-start">
                    <th className="py-1 px-2 text-start">Type</th><th className="py-1 px-2 text-start">Text</th><th className="py-1 px-2 text-start">URL</th><th className="py-1 px-2 text-start">Line</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLinks.map((l, idx) => (
                    <tr key={`${l.line}-${idx}`} className="border-b border-[var(--line)]/20">
                      <td className="py-1 px-2 uppercase font-bold">{l.type}</td>
                      <td className="py-1 px-2">{l.text}</td>
                      <td className="py-1 px-2 break-all">{l.url}</td>
                      <td className="py-1 px-2">{l.line}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <textarea readOnly value={primaryOutput} rows={16} aria-label="Converted output" className="jk-input font-mono-jk text-xs leading-relaxed" />
          )}
        </div>
      </div>
    </div>
  );
}

function LineOpsTool({ slug, initialFile, onClearInitialFile }: { slug: string; initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const { copied, copy } = useCopyButton();
  const [input, setInput] = useState(M33_TOOL_SAMPLES[slug] ?? 'Sample line 1\nSample line 2');
  const [findQuery, setFindQuery] = useState('alpha');
  const [replaceWith, setReplaceWith] = useState('ALPHA');
  const [useRegex, setUseRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [startAt, setStartAt] = useState(1);
  const [separator, setSeparator] = useState('. ');
  const [padZero, setPadZero] = useState(false);
  const [skipEmpty, setSkipEmpty] = useState(false);
  const [sortMode, setSortMode] = useState<SortLinesMode>('alpha');
  const [descending, setDescending] = useState(false);
  const [uniqueOnly, setUniqueOnly] = useState(false);
  const [trimMode, setTrimMode] = useState<TrimMode>('all-lines');
  const [quoteDir, setQuoteDir] = useState<'smart' | 'straight'>('smart');
  const [convertDashes, setConvertDashes] = useState(true);
  const [preserveBreaks, setPreserveBreaks] = useState(true);
  const [collapseBlankLines, setCollapseBlankLines] = useState(true);
  const [stripHtmlInClean, setStripHtmlInClean] = useState(false);
  const [shuffleNonce, setShuffleNonce] = useState(0);

  useEffect(() => {
    if (!initialFile) return;
    void initialFile.text().then((txt) => { setInput(txt); onClearInitialFile?.(); });
  }, [initialFile, onClearInitialFile]);

  const computed = useMemo(() => {
    switch (slug) {
      case 'find-replace': {
        const res = findAndReplace(input, findQuery, replaceWith, { useRegex, caseSensitive, wholeWord });
        return { output: res.output, note: res.error || `${res.matchCount} matches replaced`, error: res.error };
      }
      case 'line-numbers':
        return { output: addLineNumbers(input, { startAt, separator, padZero, skipEmpty }), note: 'Line numbers applied' };
      case 'remove-duplicate-lines': {
        const res = removeDuplicateLines(input, { caseSensitive, trimBeforeCompare: true });
        return { output: res.output, note: `Removed ${res.removedCount} duplicate lines` };
      }
      case 'remove-empty-lines': {
        const res = removeEmptyLines(input, { treatWhitespaceAsEmpty: true });
        return { output: res.output, note: `Removed ${res.removedCount} empty lines` };
      }
      case 'remove-extra-spaces':
        return { output: removeExtraSpaces(input, { trimLines: true, collapseBlankLines }), note: 'Normalized spaces' };
      case 'reverse-lines':
        return { output: reverseLines(input), note: `${input.split(/\r?\n/).length} lines reversed` };
      case 'shuffle-lines': {
        void shuffleNonce;
        return { output: shuffleLines(input), note: `${input.split(/\r?\n/).length} lines shuffled` };
      }
      case 'sort-lines':
        return { output: sortLines(input, { mode: sortMode, descending, caseSensitive, uniqueOnly }), note: `Sorted (${sortMode})` };
      case 'trim-whitespace':
        return { output: trimWhitespace(input, trimMode, true), note: `Trimmed (${trimMode})` };
      case 'smart-quotes':
        return { output: convertSmartQuotes(input, quoteDir, convertDashes), note: `Converted to ${quoteDir} quotes` };
      case 'strip-html-tags':
        return { output: stripHtmlTags(input, { preserveLineBreaks: preserveBreaks, decodeEntities: true }), note: 'HTML tags stripped safely' };
      default:
        return { output: cleanText(input, { collapseBlankLines, stripHtml: stripHtmlInClean }), note: 'Text cleaned' };
    }
  }, [
    slug, input, findQuery, replaceWith, useRegex, caseSensitive, wholeWord, startAt, separator,
    padZero, skipEmpty, sortMode, descending, uniqueOnly, trimMode, quoteDir, convertDashes,
    preserveBreaks, collapseBlankLines, stripHtmlInClean, shuffleNonce
  ]);

  useEffect(() => { setStatusText(computed.note); }, [computed.note, setStatusText]);

  return (
    <div className="space-y-3">
      <div className="jk-surface p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {slug === 'find-replace' && (
            <>
              <input value={findQuery} onChange={(e) => setFindQuery(e.target.value)} placeholder="Find..." className="jk-input w-36 py-1 font-mono-jk text-xs" aria-label="Find query" />
              <input value={replaceWith} onChange={(e) => setReplaceWith(e.target.value)} placeholder="Replace..." className="jk-input w-36 py-1 font-mono-jk text-xs" aria-label="Replacement text" />
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} /> Regex</label>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} /> Case</label>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} /> Whole word</label>
            </>
          )}
          {slug === 'line-numbers' && (
            <>
              <input type="number" value={startAt} onChange={(e) => setStartAt(Number(e.target.value) || 1)} className="jk-input w-20 py-1 font-mono-jk text-xs" aria-label="Start number" />
              <select value={separator} onChange={(e) => setSeparator(e.target.value)} className="jk-select" aria-label="Number separator">
                <option value=". ">1. Line</option><option value=": ">1: Line</option><option value=" | ">1 | Line</option><option value={'\t'}>Tab</option>
              </select>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={padZero} onChange={(e) => setPadZero(e.target.checked)} /> Pad 0</label>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={skipEmpty} onChange={(e) => setSkipEmpty(e.target.checked)} /> Skip blank</label>
            </>
          )}
          {slug === 'sort-lines' && (
            <>
              <select value={sortMode} onChange={(e) => setSortMode(e.target.value as SortLinesMode)} className="jk-select" aria-label="Sort mode">
                <option value="alpha">Alphabetical</option><option value="natural">Natural (1, 2, 10)</option><option value="numeric">Numeric</option><option value="length">Line Length</option>
              </select>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={descending} onChange={(e) => setDescending(e.target.checked)} /> Descending</label>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} /> Case</label>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={uniqueOnly} onChange={(e) => setUniqueOnly(e.target.checked)} /> Unique</label>
            </>
          )}
          {slug === 'remove-duplicate-lines' && (
            <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} /> Case sensitive</label>
          )}
          {slug === 'shuffle-lines' && (
            <button type="button" onClick={() => setShuffleNonce((n) => n + 1)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded"><Shuffle className="w-3.5 h-3.5" /> Reshuffle</button>
          )}
          {slug === 'trim-whitespace' && (
            <select value={trimMode} onChange={(e) => setTrimMode(e.target.value as TrimMode)} className="jk-select" aria-label="Trim mode">
              <option value="all-lines">All Lines</option><option value="start">Leading Only</option><option value="end">Trailing Only</option>
            </select>
          )}
          {slug === 'smart-quotes' && (
            <>
              <select value={quoteDir} onChange={(e) => setQuoteDir(e.target.value as 'smart' | 'straight')} className="jk-select" aria-label="Quote direction">
                <option value="smart">Straight → Curly</option><option value="straight">Curly → Straight</option>
              </select>
              <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={convertDashes} onChange={(e) => setConvertDashes(e.target.checked)} /> Dashes</label>
            </>
          )}
          {slug === 'strip-html-tags' && <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={preserveBreaks} onChange={(e) => setPreserveBreaks(e.target.checked)} /> Preserve line breaks</label>}
          {(slug === 'remove-extra-spaces' || slug === 'text-cleaner') && <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={collapseBlankLines} onChange={(e) => setCollapseBlankLines(e.target.checked)} /> Collapse blank lines</label>}
          {slug === 'text-cleaner' && <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"><input type="checkbox" checked={stripHtmlInClean} onChange={(e) => setStripHtmlInClean(e.target.checked)} /> Strip HTML</label>}
          <span className="jk-pill jk-pill-yellow">{computed.note}</span>
        </div>
        <ActionBar copied={copied} onCopy={() => void copy(computed.output)} onDownload={() => downloadTextOrBytes(`${slug}.txt`, computed.output)} onSample={() => setInput(M33_TOOL_SAMPLES[slug] ?? '')} onClear={() => setInput('')} onUpload={(f) => void f.text().then(setInput)} />
      </div>

      {computed.error && <div role="alert" className="p-2.5 bg-[var(--accent-danger)] text-[#111111] border border-[var(--line-strong)] rounded text-xs font-extrabold">{computed.error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="jk-surface p-3 space-y-1.5">
          <div className="font-mono-jk text-xs font-extrabold uppercase">Input</div>
          <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={14} aria-label="Text input" className="jk-input font-mono-jk text-xs leading-relaxed" />
        </div>
        <div className="jk-surface p-3 space-y-1.5">
          <div className="font-mono-jk text-xs font-extrabold uppercase">Output</div>
          <textarea readOnly value={computed.output} rows={14} aria-label="Text output" className="jk-input font-mono-jk text-xs leading-relaxed" />
        </div>
      </div>
    </div>
  );
}

export default function BatchM33ToolUI(props: ToolComponentProps) {
  const { slug } = props.tool;
  if (slug === 'latex-editor') {
    return (
      <Suspense fallback={<div className="p-6 jk-surface font-mono-jk text-xs">Loading LaTeX workspace...</div>}>
        <LatexEditorTool {...props} />
      </Suspense>
    );
  }
  if (slug === 'lorem-ipsum') return <LoremTool />;
  if (slug === 'text-diff' || slug === 'markdown-diff') {
    return <DiffTool slug={slug} initialFile={props.initialFile} onClearInitialFile={props.onClearInitialFile} />;
  }
  if (
    slug === 'html-to-markdown' || slug === 'markdown-editor' || slug === 'markdown-formatter' ||
    slug === 'markdown-link-extractor' || slug === 'markdown-preview' || slug === 'markdown-to-html' || slug === 'markdown-toc'
  ) {
    return <MarkdownSuiteTool slug={slug} initialFile={props.initialFile} onClearInitialFile={props.onClearInitialFile} />;
  }
  return <LineOpsTool slug={slug} initialFile={props.initialFile} onClearInitialFile={props.onClearInitialFile} />;
}
