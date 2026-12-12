import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  FileUp,
  RotateCcw,
  Sparkles,
  Trash2
} from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  FANCY_STYLES,
  convertCase,
  generateAllFancyStyles,
  getTextStats,
  transformText,
  type CaseMode,
  type FancyStyleId,
  type TextToolSlug,
  type TextTransformOptions
} from '../../engines/text-transform';

const CASE_MODES: readonly { id: CaseMode; label: string }[] = [
  { id: 'camel', label: 'camelCase' },
  { id: 'pascal', label: 'PascalCase' },
  { id: 'snake', label: 'snake_case' },
  { id: 'constant', label: 'CONSTANT_CASE' },
  { id: 'kebab', label: 'kebab-case' },
  { id: 'dot', label: 'dot.case' },
  { id: 'path', label: 'path/case' },
  { id: 'sentence', label: 'Sentence case' },
  { id: 'title', label: 'Title Case' },
  { id: 'upper', label: 'UPPERCASE' },
  { id: 'lower', label: 'lowercase' },
  { id: 'alternating', label: 'aLtErNaTiNg' },
  { id: 'inverse', label: 'iNVERSE' }
];

const IDENTIFIER_SLUGS = new Set<TextToolSlug>([
  'camel-case',
  'pascal-case',
  'snake-case',
  'constant-case',
  'kebab-case',
  'dot-case',
  'path-case'
]);

const DEFAULT_OPTIONS: TextTransformOptions = {
  caseMode: 'title',
  perLine: true,
  separator: '-',
  slugLowercase: true,
  slugMaxLength: 0,
  boldVariant: 'serif',
  italicVariant: 'serif',
  cursiveVariant: 'regular',
  bubbleVariant: 'outlined',
  preserveUppercase: false,
  strikeVariant: 'line',
  strikeSpaces: false,
  reverseUpsideDown: true,
  fancyStyle: 'bold-cursive',
  stripCombining: true,
  unflipUpsideDown: false,
  foldAccents: false
};

function getDefaultSample(slug: TextToolSlug): string {
  switch (slug) {
    case 'fancy-to-plain-text':
      return '𝐇𝐞𝐥𝐥𝐨 𝒲ℴ𝓇𝓁𝒹! Ⓑⓤⓑⓑⓛⓔ ꜱᴍᴀʟʟ ᴄᴀᴘꜱ & S̶t̶r̶i̶k̶e̶';
    case 'slug-generator':
      return 'Crème Brûlée & Café Guide (2026 Edition)!';
    case 'sentence-case':
      return 'HELLO WORLD. THIS IS A LOCAL BROWSER TOOL! NO UPLOADS NEEDED.';
    case 'title-case':
      return 'a guide to building fast offline tools in the browser';
    case 'uppercase':
      return 'Hello LeelKit! Everything runs locally.';
    case 'lowercase':
      return 'HELLO LEELKIT! EVERYTHING RUNS LOCALLY.';
    case 'camel-case':
    case 'pascal-case':
    case 'snake-case':
    case 'constant-case':
    case 'kebab-case':
    case 'dot-case':
    case 'path-case':
    case 'case-converter':
      return 'userProfile_settings\nAPI response parser\nget-http-status-code';
    default:
      return 'LeelKit — 100% Offline Text Lab 2026!';
  }
}

export function BatchM31Tool({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const slug = tool.slug as TextToolSlug;
  const { setStatusText, setHeaderActions } = useToolShell();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState<string>(() => getDefaultSample(slug));
  const [options, setOptions] = useState<TextTransformOptions>(DEFAULT_OPTIONS);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);

  useEffect(() => {
    setInput(getDefaultSample(slug));
    setLoadedFileName(null);
    setCopiedId(null);
  }, [slug]);

  const loadFile = useCallback(
    async (file: File) => {
      try {
        setInput(await file.text());
        setLoadedFileName(file.name);
      } catch {
        setStatusText(`Failed to read ${file.name}`);
      }
    },
    [setStatusText]
  );

  useEffect(() => {
    if (!initialFile) return;
    void loadFile(initialFile).finally(() => onClearInitialFile?.());
  }, [initialFile, loadFile, onClearInitialFile]);

  const output = useMemo(() => transformText(slug, input, options), [slug, input, options]);
  const inStats = useMemo(() => getTextStats(input), [input]);
  const outStats = useMemo(() => getTextStats(output), [output]);
  const fancyGallery = useMemo(
    () => (slug === 'fancy-text-generator' ? generateAllFancyStyles(input) : []),
    [slug, input]
  );
  const caseGallery = useMemo(
    () =>
      slug === 'case-converter'
        ? CASE_MODES.map((m) => ({
            ...m,
            output: convertCase(input, m.id, options.perLine ?? true)
          }))
        : [],
    [slug, input, options.perLine]
  );

  useEffect(() => {
    const fileNote = loadedFileName ? ` · file: ${loadedFileName}` : '';
    setStatusText(
      `Ready · ${inStats.chars} chars → ${outStats.chars} chars · ${inStats.words} words · ${inStats.lines} lines${fileNote}`
    );
  }, [inStats, outStats, loadedFileName, setStatusText]);

  const copyText = useCallback(
    async (text: string, id = 'main') => {
      if (!text) return;
      try {
        await navigator.clipboard?.writeText(text);
        setCopiedId(id);
        setStatusText(`Copied ${[...text].length} characters to clipboard`);
        window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
      } catch {
        setStatusText('Clipboard unavailable — select output text and copy manually');
      }
    },
    [setStatusText]
  );

  const downloadOutput = useCallback(() => {
    const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusText(`Downloaded ${slug}.txt (${blob.size} bytes)`);
  }, [output, slug, setStatusText]);

  useEffect(() => {
    setHeaderActions(
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm rounded-[var(--radius-sm)] cursor-pointer"
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Load .txt</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setInput(getDefaultSample(slug));
            setLoadedFileName(null);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm rounded-[var(--radius-sm)] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Sample</span>
        </button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [setHeaderActions, slug]);

  const pillCls = (active: boolean) =>
    `px-2.5 py-1 text-xs font-bold cursor-pointer jk-tactile-sm rounded-[var(--radius-sm)] ${
      active
        ? 'bg-[var(--accent-primary)] text-[#111111]'
        : 'bg-[var(--surface)] text-[var(--ink)]'
    }`;

  const renderToggle = (label: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label className="inline-flex items-center gap-2 px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] rounded cursor-pointer border border-[var(--line)]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );

  const renderPills = <T extends string>(
    items: readonly { id: T; label: string }[],
    current: T,
    onSelect: (id: T) => void
  ) =>
    items.map((item) => (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelect(item.id)}
        className={pillCls(current === item.id)}
      >
        {item.label}
      </button>
    ));

  const renderCopyBtn = (text: string, id: string, accent = false) => (
    <button
      type="button"
      onClick={() => void copyText(text, id)}
      disabled={!text}
      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold jk-tactile-sm rounded-[var(--radius-sm)] cursor-pointer disabled:opacity-50 shrink-0 ${
        accent
          ? 'bg-[var(--accent-primary)] text-[#111111]'
          : 'bg-[var(--surface)] text-[var(--ink)]'
      }`}
    >
      {copiedId === id ? (
        <Check className="w-3.5 h-3.5" aria-hidden="true" />
      ) : (
        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
      )}
      <span>{copiedId === id ? 'Copied' : 'Copy'}</span>
    </button>
  );

  const galleryItems =
    slug === 'fancy-text-generator'
      ? fancyGallery.map((g) => ({
          id: g.id,
          label: g.label,
          output: g.output,
          active: (options.fancyStyle ?? 'bold-cursive') === g.id,
          onSelect: () => setOptions((o) => ({ ...o, fancyStyle: g.id }))
        }))
      : slug === 'case-converter'
        ? caseGallery.map((c) => ({
            id: `case-${c.id}`,
            label: c.label,
            output: c.output,
            active: (options.caseMode ?? 'title') === c.id,
            onSelect: () => setOptions((o) => ({ ...o, caseMode: c.id }))
          }))
        : null;

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.csv,.log,text/plain,text/markdown"
        className="sr-only"
        aria-label="Upload text file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadFile(f);
          e.target.value = '';
        }}
      />

      {/* Contextual Options Bar */}
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2">
        {slug === 'case-converter' &&
          renderPills(CASE_MODES, options.caseMode ?? 'title', (id) =>
            setOptions((o) => ({ ...o, caseMode: id }))
          )}

        {(IDENTIFIER_SLUGS.has(slug) || slug === 'case-converter' || slug === 'slug-generator') &&
          renderToggle('Line-by-line', options.perLine ?? true, (v) =>
            setOptions((o) => ({ ...o, perLine: v }))
          )}

        {slug === 'slug-generator' && (
          <>
            <span className="font-mono-jk text-xs font-bold">Separator:</span>
            {renderPills(
              [
                { id: '-', label: 'Hyphen (-)' },
                { id: '_', label: 'Underscore (_)' },
                { id: '.', label: 'Dot (.)' }
              ],
              options.separator ?? '-',
              (id) => setOptions((o) => ({ ...o, separator: id }))
            )}
            {renderToggle('Lowercase', options.slugLowercase ?? true, (v) =>
              setOptions((o) => ({ ...o, slugLowercase: v }))
            )}
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Max length:</span>
              <input
                type="number"
                min={0}
                max={500}
                value={options.slugMaxLength ?? 0}
                onChange={(e) =>
                  setOptions((o) => ({
                    ...o,
                    slugMaxLength: Math.max(0, Number(e.target.value) || 0)
                  }))
                }
                className="w-16 px-2 py-0.5 text-xs font-mono-jk bg-[var(--surface)] text-[var(--ink)] border border-[var(--line-strong)] rounded"
              />
            </label>
          </>
        )}

        {slug === 'bold-text-generator' &&
          renderPills(
            [
              { id: 'serif', label: '𝐁𝐨𝐥𝐝 Serif' },
              { id: 'sans', label: '𝗕𝗼𝗹𝗱 Sans' },
              { id: 'bold-italic', label: '𝑩𝒐𝒍𝒅 Italic' }
            ] as const,
            options.boldVariant ?? 'serif',
            (id) => setOptions((o) => ({ ...o, boldVariant: id }))
          )}

        {slug === 'italic-text-generator' &&
          renderPills(
            [
              { id: 'serif', label: '𝐼𝑡𝑎𝑙𝑖𝑐 Serif' },
              { id: 'sans', label: '𝘐𝘵𝘢𝘭𝘪𝘤 Sans' }
            ] as const,
            options.italicVariant ?? 'serif',
            (id) => setOptions((o) => ({ ...o, italicVariant: id }))
          )}

        {slug === 'cursive-text-generator' &&
          renderPills(
            [
              { id: 'regular', label: '𝒞𝓊𝓇𝓈𝒾𝓋ℯ Script' },
              { id: 'bold', label: '𝓑𝓸𝓵𝓭 Cursive' }
            ] as const,
            options.cursiveVariant ?? 'regular',
            (id) => setOptions((o) => ({ ...o, cursiveVariant: id }))
          )}

        {slug === 'bubble-text' &&
          renderPills(
            [
              { id: 'outlined', label: 'Ⓑ Outlined' },
              { id: 'filled', label: '🅑 Filled' }
            ] as const,
            options.bubbleVariant ?? 'outlined',
            (id) => setOptions((o) => ({ ...o, bubbleVariant: id }))
          )}

        {slug === 'small-caps-text' &&
          renderToggle('Keep UPPERCASE letters', options.preserveUppercase ?? false, (v) =>
            setOptions((o) => ({ ...o, preserveUppercase: v }))
          )}

        {slug === 'strikethrough-text' && (
          <>
            {renderPills(
              [
                { id: 'line', label: 'L̶i̶n̶e̶' },
                { id: 'short', label: 'S̵h̵o̵r̵t̵' },
                { id: 'slash', label: 'S̸l̸a̸s̸h̸' },
                { id: 'tilde', label: 'T̴i̴l̴d̴e̴' }
              ] as const,
              options.strikeVariant ?? 'line',
              (id) => setOptions((o) => ({ ...o, strikeVariant: id }))
            )}
            {renderToggle('Strike spaces', options.strikeSpaces ?? false, (v) =>
              setOptions((o) => ({ ...o, strikeSpaces: v }))
            )}
          </>
        )}

        {slug === 'upside-down-text' &&
          renderToggle('Reverse reading order', options.reverseUpsideDown ?? true, (v) =>
            setOptions((o) => ({ ...o, reverseUpsideDown: v }))
          )}

        {slug === 'fancy-text-generator' && (
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <label htmlFor="fancy-style-select" className="text-xs font-bold">
              Active style:
            </label>
            <select
              id="fancy-style-select"
              value={options.fancyStyle ?? 'bold-cursive'}
              onChange={(e) =>
                setOptions((o) => ({ ...o, fancyStyle: e.target.value as FancyStyleId }))
              }
              className="jk-select text-xs"
            >
              {FANCY_STYLES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.previewSample})
                </option>
              ))}
            </select>
          </div>
        )}

        {slug === 'fancy-to-plain-text' && (
          <>
            {renderToggle('Strip combining marks', options.stripCombining ?? true, (v) =>
              setOptions((o) => ({ ...o, stripCombining: v }))
            )}
            {renderToggle('Unflip upside-down text', options.unflipUpsideDown ?? false, (v) =>
              setOptions((o) => ({ ...o, unflipUpsideDown: v }))
            )}
            {renderToggle('Fold accents to ASCII', options.foldAccents ?? false, (v) =>
              setOptions((o) => ({ ...o, foldAccents: v }))
            )}
          </>
        )}

        {(slug === 'lowercase' ||
          slug === 'uppercase' ||
          slug === 'sentence-case' ||
          slug === 'title-case') && (
          <span className="jk-pill jk-pill-yellow">Live · Instant {slug.replace(/-/g, ' ')}</span>
        )}
      </div>

      {/* Dual-Pane Input / Output Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 jk-surface flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono-jk text-xs font-extrabold uppercase">Input</span>
              <span className="jk-pill bg-[var(--bg-subtle)]">
                {inStats.chars} chars · {inStats.words} words
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setInput('');
                setLoadedFileName(null);
              }}
              disabled={!input}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-bold bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm rounded-[var(--radius-sm)] cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
          <textarea
            aria-label="Input text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={10}
            placeholder="Type or paste text here, or drop a .txt file..."
            className="jk-input font-mono-jk text-sm leading-relaxed min-h-[220px] resize-y"
          />
        </div>

        <div className="p-4 jk-surface flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono-jk text-xs font-extrabold uppercase">Output</span>
              <span className="jk-pill jk-pill-mint">
                {outStats.chars} chars · {outStats.words} words
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInput(output)}
                disabled={!output}
                title="Move output into input for chaining"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-bold bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm rounded-[var(--radius-sm)] cursor-pointer disabled:opacity-50"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Use as Input</span>
              </button>
              {renderCopyBtn(output, 'main', true)}
              <button
                type="button"
                onClick={downloadOutput}
                disabled={!output}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm rounded-[var(--radius-sm)] cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>.txt</span>
              </button>
            </div>
          </div>
          <textarea
            aria-label="Output text"
            readOnly
            value={output}
            rows={10}
            placeholder="Transformed text appears here instantly..."
            className="jk-input font-mono-jk text-sm leading-relaxed min-h-[220px] resize-y bg-[var(--bg-subtle)]"
          />
        </div>
      </div>

      {/* Live Multi-Variant Gallery (fancy-text-generator & case-converter) */}
      {galleryItems && (
        <section
          aria-label={
            slug === 'fancy-text-generator'
              ? 'All Unicode styles preview'
              : 'All case formats preview'
          }
          className="p-4 jk-surface space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-tight">
              {slug === 'fancy-text-generator'
                ? `All ${galleryItems.length} Unicode Styles`
                : `All ${galleryItems.length} Case Formats`}
            </h2>
            <span className="font-mono-jk text-xs text-[var(--ink-muted)]">
              Instant side-by-side preview
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {galleryItems.map((item) => (
              <div
                key={item.id}
                className="p-3 bg-[var(--bg-subtle)] flex items-center justify-between gap-3 border-[var(--border)] rounded-[var(--radius-sm)]"
                style={{ border: 'var(--border)' }}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-mono-jk text-[11px] font-bold uppercase text-[var(--ink-muted)]">
                    {item.label}
                  </div>
                  <div className="font-mono-jk text-xs font-semibold truncate select-all">
                    {item.output || '—'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={item.onSelect}
                    className={pillCls(item.active)}
                  >
                    Use
                  </button>
                  {renderCopyBtn(item.output, item.id)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
