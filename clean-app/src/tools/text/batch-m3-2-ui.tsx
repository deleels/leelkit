import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Copy, Download, FileUp, Sparkles, Trash2 } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  analyzeText,
  buildCounterReport,
  countCharacters,
  countLines,
  countWords,
  estimateReadingTime,
  findDuplicateWords,
  findRepeatedPhrases,
  formatFrequencyAsCsv,
  formatListAsCsv,
  formatListAsTxt,
  M32_EXTRACTOR_SLUGS,
  M32_SAMPLE_TEXTS,
  runExtractorBySlug,
  visualizeWhitespace,
  type CounterCardSpec,
  type NumberExtractResult,
  type WhitespaceToken
} from '../../engines/text-analyze';

function isNumberResult(res: unknown): res is NumberExtractResult {
  return Boolean(res && typeof res === 'object' && 'numericValues' in res);
}

type SortMode = 'appearance' | 'asc' | 'desc';

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ActionButton({ onClick, disabled, children, accent }: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  accent?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
      style={{ borderRadius: 'var(--radius-sm)', backgroundColor: accent ?? 'var(--surface)', color: accent ? '#111111' : 'var(--ink)' }}
    >
      {children}
    </button>
  );
}

function StatsGrid({ cards, cols = 2 }: { cards: CounterCardSpec[]; cols?: 2 | 3 }) {
  return (
    <div className={`grid grid-cols-2 ${cols === 3 ? 'sm:grid-cols-3' : ''} gap-2.5`}>
      {cards.map((c) => (
        <div
          key={c.label}
          className="p-3 bg-[var(--surface)]"
          style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)', boxShadow: 'var(--shadow-sm)', backgroundColor: c.accent }}
        >
          <div className={`font-mono-jk text-[11px] font-bold uppercase tracking-wide ${c.accent ? 'text-[#111111]/80' : 'text-[var(--ink-muted)]'}`}>
            {c.label}
          </div>
          <div className={`text-xl sm:text-2xl font-black tabular-nums mt-0.5 ${c.accent ? 'text-[#111111]' : ''}`}>{c.value}</div>
          {c.sub && (
            <div className={`font-mono-jk text-[11px] mt-0.5 truncate ${c.accent ? 'text-[#111111]/75' : 'text-[var(--ink-muted)]'}`}>
              {c.sub}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function FrequencyTable({ rows, labelTitle, extraTitle, emptyMsg }: {
  rows: Array<{ label: string; count: number; right: string | number }>;
  labelTitle: string;
  extraTitle: string;
  emptyMsg: string;
}) {
  return (
    <div className="max-h-56 overflow-y-auto jk-scroll-area border border-[var(--line)] rounded">
      {rows.length === 0 ? (
        <p className="p-4 text-xs text-[var(--ink-muted)] font-mono-jk">{emptyMsg}</p>
      ) : (
        <table className="w-full text-xs font-mono-jk">
          <thead className="bg-[var(--bg-subtle)]">
            <tr>
              <th className="p-2 text-start">{labelTitle}</th>
              <th className="p-2 text-end">Count</th>
              <th className="p-2 text-end">{extraTitle}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-[var(--line)]/20">
                <td className="p-2 font-bold">{r.label}</td>
                <td className="p-2 text-end">{r.count}</td>
                <td className="p-2 text-end">{r.right}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function CheckToggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function NumberInput({ label, value, min, max, onChange, width = 'w-14' }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  width?: string;
}) {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs font-bold">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || min)))}
        className={`jk-input ${width} py-0.5 px-2 text-xs`}
      />
    </label>
  );
}

function tokenBadgeClass(token: WhitespaceToken): string {
  switch (token.kind) {
    case 'space': return 'text-[var(--accent-blue)] font-bold';
    case 'tab': return 'bg-[var(--accent-primary)] text-[#111111] px-0.5 rounded-[3px] font-bold';
    case 'lf':
    case 'crlf':
    case 'cr': return 'text-[var(--danger-text)] font-bold';
    case 'nbsp': return 'bg-[var(--accent-lavender)] text-[#111111] px-0.5 rounded-[3px] font-bold';
    case 'zw': return 'bg-[var(--accent-pink)] text-[#111111] px-0.5 rounded-[3px] font-bold';
    default: return '';
  }
}

export default function TextAnalyzeToolsUi({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const slug = tool.slug;
  const uid = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [text, setText] = useState('');
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [singleNewlinePara, setSingleNewlinePara] = useState(false);
  const [readingWpm, setReadingWpm] = useState(200);
  const [speakingWpm, setSpeakingWpm] = useState(130);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [minCount, setMinCount] = useState(2);
  const [minWordLen, setMinWordLen] = useState(1);
  const [ignoreStopWords, setIgnoreStopWords] = useState(false);
  const [minN, setMinN] = useState(2);
  const [maxN, setMaxN] = useState(4);
  const [crossSentence, setCrossSentence] = useState(false);
  const [showSpaces, setShowSpaces] = useState(true);
  const [showTabs, setShowTabs] = useState(true);
  const [showLineBreaks, setShowLineBreaks] = useState(true);
  const [showNbsp, setShowNbsp] = useState(true);
  const [showZeroWidth, setShowZeroWidth] = useState(true);
  const [deduplicate, setDeduplicate] = useState(true);
  const [sortMode, setSortMode] = useState<SortMode>('appearance');
  const [includeDecimals, setIncludeDecimals] = useState(true);
  const [includeNegatives, setIncludeNegatives] = useState(true);
  const [includeWww, setIncludeWww] = useState(true);

  useEffect(() => setCopiedKey(null), [slug]);

  useEffect(() => {
    if (!initialFile) return;
    let cancelled = false;
    initialFile.text().then((content) => {
      if (cancelled) return;
      setText(content);
      setLoadedFileName(initialFile.name);
      onClearInitialFile?.();
    }).catch(() => {
      if (!cancelled) onClearInitialFile?.();
    });
    return () => { cancelled = true; };
  }, [initialFile, onClearInitialFile]);

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((p) => (p === key ? null : p)), 1600);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const charStats = useMemo(() => countCharacters(text), [text]);
  const wordStats = useMemo(() => countWords(text), [text]);
  const lineStats = useMemo(() => countLines(text), [text]);
  const counterReport = useMemo(() => buildCounterReport(slug, text, { singleNewlinePara, readingWpm }), [slug, text, singleNewlinePara, readingWpm]);
  const readingStats = useMemo(() => estimateReadingTime(text, { readingWpm, speakingWpm }), [text, readingWpm, speakingWpm]);
  const fullAnalysis = useMemo(() => (slug === 'text-analyzer' ? analyzeText(text, { readingWpm, speakingWpm }) : null), [slug, text, readingWpm, speakingWpm]);
  const dupResult = useMemo(() => (slug === 'duplicate-word-finder' ? findDuplicateWords(text, { caseSensitive, minCount, minLength: minWordLen, ignoreStopWords }) : null), [slug, text, caseSensitive, minCount, minWordLen, ignoreStopWords]);
  const phraseResult = useMemo(() => (slug === 'repeated-phrase-finder' ? findRepeatedPhrases(text, { minN, maxN: Math.max(minN, maxN), minCount, caseSensitive, crossSentence }) : null), [slug, text, minN, maxN, minCount, caseSensitive, crossSentence]);
  const wsResult = useMemo(() => (slug === 'whitespace-visualizer' ? visualizeWhitespace(text, { showSpaces, showTabs, showLineBreaks, showNbsp, showZeroWidth }) : null), [slug, text, showSpaces, showTabs, showLineBreaks, showNbsp, showZeroWidth]);
  const extractResult = useMemo(() => (M32_EXTRACTOR_SLUGS.has(slug) ? runExtractorBySlug(slug, text, { deduplicate, sort: sortMode, caseSensitive, includeDecimals, includeNegatives, includeWww }) : null), [slug, text, deduplicate, sortMode, caseSensitive, includeDecimals, includeNegatives, includeWww]);

  useEffect(() => {
    if (!text) setStatusText('Ready · paste text or load a file');
    else if (counterReport) setStatusText(counterReport.status);
    else if (slug === 'reading-time') setStatusText(`Read: ${readingStats.readingFormatted} · Speak: ${readingStats.speakingFormatted}`);
    else if (fullAnalysis) setStatusText(`${fullAnalysis.words.total} words · lexical ${fullAnalysis.lexicalDiversity}% · Flesch ${fullAnalysis.fleschReadingEase}`);
    else if (dupResult) setStatusText(`${dupResult.duplicateTypes} duplicate words (${dupResult.duplicateOccurrences} occurrences)`);
    else if (phraseResult) setStatusText(`${phraseResult.repeatedCount} repeated phrases found`);
    else if (wsResult) setStatusText(`${wsResult.stats.totalWhitespace} whitespace chars · ${wsResult.stats.trailingWhitespaceLines} trailing lines`);
    else if (extractResult) setStatusText(`${extractResult.items.length} shown (${extractResult.totalFound} total matches)`);
  }, [text, slug, counterReport, readingStats, fullAnalysis, dupResult, phraseResult, wsResult, extractResult, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.csv,.tsv,.log,.json,.html,.xml,text/*"
        className="sr-only"
        aria-label="Load text file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void f.text().then((c) => { setText(c); setLoadedFileName(f.name); });
          e.target.value = '';
        }}
      />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton accent="var(--accent-primary)" onClick={() => setText(M32_SAMPLE_TEXTS[slug] ?? M32_SAMPLE_TEXTS['word-counter'])}>
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sample</span>
          </ActionButton>
          <ActionButton onClick={() => fileInputRef.current?.click()}>
            <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load File</span>
          </ActionButton>
          <ActionButton onClick={() => { setText(''); setLoadedFileName(null); }} disabled={!text}>
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear</span>
          </ActionButton>
          {loadedFileName && <span className="jk-pill jk-pill-mint text-[11px]">{loadedFileName}</span>}
        </div>
        <div className="font-mono-jk text-xs text-[var(--ink-muted)] font-bold">
          {charStats.total} chars · {wordStats.total} words · {lineStats.total} lines
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-6 jk-surface p-3 sm:p-4 space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor={`${uid}-source`} className="font-mono-jk text-xs font-extrabold uppercase tracking-wider">Source Text</label>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{charStats.bytes} bytes</span>
          </div>
          <textarea
            id={`${uid}-source`}
            data-testid="m32-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={14}
            placeholder="Paste or type text here, or drop a file anywhere..."
            className="jk-input font-mono-jk text-sm leading-relaxed resize-y min-h-[260px]"
          />
        </div>

        <div className="lg:col-span-6 space-y-4" data-testid="m32-output">
          {counterReport && (
            <div className="jk-surface p-4 space-y-4">
              {slug === 'paragraph-counter' && (
                <CheckToggle checked={singleNewlinePara} onChange={setSingleNewlinePara} label="Treat single line breaks as paragraph boundaries" />
              )}
              <StatsGrid cards={counterReport.cards} cols={counterReport.cols} />
              {counterReport.previewList.length > 0 && (
                <div className="max-h-48 overflow-y-auto jk-scroll-area space-y-1.5 pe-1">
                  {counterReport.previewList.map((item, idx) => (
                    <div key={`${idx}-${item.slice(0, 12)}`} className="p-2 text-xs bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
                      <span className="font-mono-jk font-bold me-2">{counterReport.previewPrefix}{idx + 1}</span>
                      <span className="line-clamp-2">{item}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <ActionButton onClick={() => void handleCopy('sum', counterReport.summary)} disabled={!text}>
                  {copiedKey === 'sum' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'sum' ? 'Copied' : 'Copy Summary'}</span>
                </ActionButton>
                <ActionButton onClick={() => downloadTextFile(`${slug}.txt`, counterReport.summary, 'text/plain')} disabled={!text}>
                  <Download className="w-3.5 h-3.5" />
                  <span>TXT</span>
                </ActionButton>
              </div>
            </div>
          )}

          {slug === 'reading-time' && (
            <div className="jk-surface p-4 space-y-4">
              <StatsGrid
                cards={[
                  { label: 'Reading Time', value: readingStats.readingFormatted, sub: `${readingStats.readingWpm} WPM`, accent: 'var(--accent-primary)' },
                  { label: 'Speaking Time', value: readingStats.speakingFormatted, sub: `${readingStats.speakingWpm} WPM`, accent: 'var(--accent-success)' },
                  { label: 'Words', value: readingStats.words },
                  { label: 'Characters', value: readingStats.characters }
                ]}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
                <label className="text-xs font-bold space-y-1 block">
                  <span>Reading Speed: {readingWpm} WPM</span>
                  <input type="range" min={80} max={450} step={10} value={readingWpm} onChange={(e) => setReadingWpm(Number(e.target.value))} className="w-full" />
                </label>
                <label className="text-xs font-bold space-y-1 block">
                  <span>Speaking Speed: {speakingWpm} WPM</span>
                  <input type="range" min={70} max={260} step={5} value={speakingWpm} onChange={(e) => setSpeakingWpm(Number(e.target.value))} className="w-full" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono-jk text-xs">
                {readingStats.presets.reading.map((p) => (
                  <div key={p.label} className="p-2 bg-[var(--surface)] border border-[var(--line)] rounded">
                    <div className="text-[10px] text-[var(--ink-muted)] font-bold">{p.label} ({p.wpm} WPM)</div>
                    <div className="font-extrabold">{p.formatted}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {slug === 'text-analyzer' && fullAnalysis && (
            <div className="jk-surface p-4 space-y-4">
              <StatsGrid
                cols={3}
                cards={[
                  { label: 'Words', value: fullAnalysis.words.total, accent: 'var(--accent-primary)' },
                  { label: 'Characters', value: fullAnalysis.chars.total, accent: 'var(--accent-success)' },
                  { label: 'Sentences', value: fullAnalysis.sentences.total },
                  { label: 'Paragraphs', value: fullAnalysis.paragraphs.total },
                  { label: 'Lexical Diversity', value: `${fullAnalysis.lexicalDiversity}%` },
                  { label: 'Flesch Ease', value: fullAnalysis.fleschReadingEase, sub: `Grade ${fullAnalysis.fleschKincaidGrade}` }
                ]}
              />
              <div className="flex items-center justify-between">
                <h3 className="font-mono-jk text-xs font-extrabold uppercase">Top Word Frequencies</h3>
                <ActionButton onClick={() => downloadTextFile('word-frequencies.csv', formatFrequencyAsCsv(fullAnalysis.topWords, 'word'), 'text/csv')} disabled={fullAnalysis.topWords.length === 0}>
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </ActionButton>
              </div>
              <FrequencyTable rows={fullAnalysis.topWords.map((w) => ({ label: w.label, count: w.count, right: `${w.percent}%` }))} labelTitle="Word" extraTitle="Share" emptyMsg="Enter text to inspect word frequencies and readability." />
            </div>
          )}

          {slug === 'duplicate-word-finder' && dupResult && (
            <div className="jk-surface p-4 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <CheckToggle checked={caseSensitive} onChange={setCaseSensitive} label="Case sensitive" />
                <CheckToggle checked={ignoreStopWords} onChange={setIgnoreStopWords} label="Ignore stop words" />
                <NumberInput label="Min count" value={minCount} min={2} max={50} onChange={setMinCount} />
                <NumberInput label="Min len" value={minWordLen} min={1} max={20} onChange={setMinWordLen} />
              </div>
              <StatsGrid
                cols={3}
                cards={[
                  { label: 'Duplicate Words', value: dupResult.duplicateTypes, accent: 'var(--accent-primary)' },
                  { label: 'Occurrences', value: dupResult.duplicateOccurrences, accent: 'var(--accent-success)' },
                  { label: 'Total Words', value: dupResult.totalWords }
                ]}
              />
              <div className="flex flex-wrap gap-2">
                <ActionButton onClick={() => void handleCopy('dups', dupResult.items.map((i) => `${i.label} (${i.count})`).join('\n'))} disabled={dupResult.items.length === 0}>
                  {copiedKey === 'dups' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'dups' ? 'Copied' : 'Copy'}</span>
                </ActionButton>
                <ActionButton onClick={() => downloadTextFile('duplicate-words.csv', formatFrequencyAsCsv(dupResult.items, 'word'), 'text/csv')} disabled={dupResult.items.length === 0}>
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </ActionButton>
              </div>
              <FrequencyTable rows={dupResult.items.map((w) => ({ label: w.label, count: w.count, right: `${w.percent}%` }))} labelTitle="Word" extraTitle="Share" emptyMsg="No duplicate words matched the current filters." />
            </div>
          )}

          {slug === 'repeated-phrase-finder' && phraseResult && (
            <div className="jk-surface p-4 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <NumberInput label="Min N" value={minN} min={2} max={6} onChange={setMinN} />
                <NumberInput label="Max N" value={maxN} min={2} max={8} onChange={setMaxN} />
                <NumberInput label="Min count" value={minCount} min={2} max={20} onChange={setMinCount} />
                <CheckToggle checked={caseSensitive} onChange={setCaseSensitive} label="Case sensitive" />
                <CheckToggle checked={crossSentence} onChange={setCrossSentence} label="Cross sentence" />
              </div>
              <StatsGrid
                cards={[
                  { label: 'Repeated Phrases', value: phraseResult.repeatedCount, accent: 'var(--accent-primary)' },
                  { label: 'Candidate N-Grams', value: phraseResult.totalCandidates, accent: 'var(--accent-success)' }
                ]}
              />
              <div className="flex flex-wrap gap-2">
                <ActionButton onClick={() => void handleCopy('phrases', phraseResult.items.map((i) => `${i.phrase} (${i.count})`).join('\n'))} disabled={phraseResult.items.length === 0}>
                  {copiedKey === 'phrases' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'phrases' ? 'Copied' : 'Copy'}</span>
                </ActionButton>
                <ActionButton
                  onClick={() => downloadTextFile('repeated-phrases.csv', formatFrequencyAsCsv(phraseResult.items.map((i) => ({ label: i.phrase, n: i.n, count: i.count, percent: i.percent })), 'phrase', true), 'text/csv')}
                  disabled={phraseResult.items.length === 0}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </ActionButton>
              </div>
              <FrequencyTable rows={phraseResult.items.map((p) => ({ label: p.phrase, count: p.count, right: `${p.n}w` }))} labelTitle="Phrase" extraTitle="Length" emptyMsg="No repeated phrases found yet." />
            </div>
          )}

          {slug === 'whitespace-visualizer' && wsResult && (
            <div className="jk-surface p-4 space-y-4">
              <div className="flex flex-wrap gap-3">
                <CheckToggle checked={showSpaces} onChange={setShowSpaces} label="Spaces (·)" />
                <CheckToggle checked={showTabs} onChange={setShowTabs} label="Tabs (→)" />
                <CheckToggle checked={showLineBreaks} onChange={setShowLineBreaks} label="Newlines (↵)" />
                <CheckToggle checked={showNbsp} onChange={setShowNbsp} label="NBSP (⍽)" />
                <CheckToggle checked={showZeroWidth} onChange={setShowZeroWidth} label="Zero-Width (␣)" />
              </div>
              <div className="flex flex-wrap gap-2 font-mono-jk text-[11px]">
                <span className="jk-pill jk-pill-yellow">Spaces: {wsResult.stats.spaces}</span>
                <span className="jk-pill jk-pill-mint">Tabs: {wsResult.stats.tabs}</span>
                <span className="jk-pill">LF: {wsResult.stats.lf}</span>
                <span className="jk-pill">CRLF: {wsResult.stats.crlf}</span>
                <span className="jk-pill">NBSP: {wsResult.stats.nbsp}</span>
                <span className="jk-pill">Zero-Width: {wsResult.stats.zeroWidth}</span>
                <span className="jk-pill">Trailing WS Lines: {wsResult.stats.trailingWhitespaceLines}</span>
              </div>
              <pre data-testid="whitespace-overlay" className="p-3 bg-[var(--bg-subtle)] border border-[var(--line)] rounded font-mono-jk text-sm whitespace-pre-wrap break-all min-h-[160px] max-h-72 overflow-y-auto jk-scroll-area">
                {wsResult.tokens.length === 0 ? (
                  <span className="text-[var(--ink-muted)]">Invisible glyphs will appear here...</span>
                ) : (
                  wsResult.tokens.map((tok, i) => <span key={i} className={tokenBadgeClass(tok)}>{tok.display}</span>)
                )}
              </pre>
              <div className="flex flex-wrap gap-2">
                <ActionButton onClick={() => void handleCopy('ws', wsResult.rendered)} disabled={!text}>
                  {copiedKey === 'ws' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'ws' ? 'Copied' : 'Copy Overlay'}</span>
                </ActionButton>
                <ActionButton onClick={() => downloadTextFile('whitespace-visualized.txt', wsResult.rendered, 'text/plain')} disabled={!text}>
                  <Download className="w-3.5 h-3.5" />
                  <span>TXT</span>
                </ActionButton>
              </div>
            </div>
          )}

          {extractResult && (
            <div className="jk-surface p-4 space-y-4">
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <CheckToggle checked={deduplicate} onChange={setDeduplicate} label="Deduplicate" />
                <label className="inline-flex items-center gap-1.5">
                  <span>Sort</span>
                  <select aria-label="Sort extracted results" value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)} className="jk-select py-1 text-xs">
                    <option value="appearance">Appearance</option>
                    <option value="asc">A → Z</option>
                    <option value="desc">Z → A</option>
                  </select>
                </label>
                {(slug === 'extract-emails' || slug === 'extract-hashtags' || slug === 'extract-mentions' || slug === 'extract-urls') && (
                  <CheckToggle checked={caseSensitive} onChange={setCaseSensitive} label="Case sensitive" />
                )}
                {slug === 'extract-numbers' && (
                  <>
                    <CheckToggle checked={includeDecimals} onChange={setIncludeDecimals} label="Decimals" />
                    <CheckToggle checked={includeNegatives} onChange={setIncludeNegatives} label="Negatives" />
                  </>
                )}
                {slug === 'extract-urls' && <CheckToggle checked={includeWww} onChange={setIncludeWww} label="Include www." />}
              </div>

              <StatsGrid
                cards={[
                  { label: 'Extracted Items', value: extractResult.items.length, accent: 'var(--accent-primary)' },
                  { label: 'Total Matches', value: extractResult.totalFound, sub: `${extractResult.uniqueCount} unique`, accent: 'var(--accent-success)' }
                ]}
              />

              {slug === 'extract-numbers' && isNumberResult(extractResult) && extractResult.numericValues.length > 0 && (
                <div className="flex flex-wrap gap-2 font-mono-jk text-[11px]">
                  <span className="jk-pill">Sum: {extractResult.sum}</span>
                  <span className="jk-pill">Min: {extractResult.min}</span>
                  <span className="jk-pill">Max: {extractResult.max}</span>
                  <span className="jk-pill">Avg: {extractResult.average}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <ActionButton onClick={() => void handleCopy('ext', formatListAsTxt(extractResult.items))} disabled={extractResult.items.length === 0}>
                  {copiedKey === 'ext' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'ext' ? 'Copied' : 'Copy All'}</span>
                </ActionButton>
                <ActionButton onClick={() => downloadTextFile(`${slug}.txt`, formatListAsTxt(extractResult.items), 'text/plain')} disabled={extractResult.items.length === 0}>
                  <Download className="w-3.5 h-3.5" />
                  <span>TXT</span>
                </ActionButton>
                <ActionButton onClick={() => downloadTextFile(`${slug}.csv`, formatListAsCsv(extractResult.items, extractResult.counts, slug.replace('extract-', '')), 'text/csv')} disabled={extractResult.items.length === 0}>
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </ActionButton>
              </div>

              <div className="max-h-60 overflow-y-auto jk-scroll-area border border-[var(--line)] rounded divide-y divide-[var(--line)]/20">
                {extractResult.items.length === 0 ? (
                  <p className="p-4 text-xs text-[var(--ink-muted)] font-mono-jk">No matching items found in the input text.</p>
                ) : (
                  extractResult.items.map((item, idx) => (
                    <div key={`${item}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2 text-xs font-mono-jk">
                      <span className="truncate font-semibold">{item}</span>
                      {(extractResult.counts[item] ?? 1) > 1 && deduplicate && (
                        <span className="jk-pill py-0.5 px-1.5 text-[10px] shrink-0">×{extractResult.counts[item]}</span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
