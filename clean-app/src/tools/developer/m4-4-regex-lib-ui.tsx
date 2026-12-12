import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Search } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  REGEX_LIBRARY,
  escapeRegexString,
  testRegex,
  unescapeRegexString,
  type RegexEscapeFlavor,
  type RegexEscapeMode
} from '../../engines/dev-utilities';
import { ActionBtn, CopyButton, SM_RADIUS } from './m4-4-shared';

export function RegexEscapeView() {
  const { setStatusText } = useToolShell();
  const [mode, setMode] = useState<RegexEscapeMode>('escape');
  const [flavor, setFlavor] = useState<RegexEscapeFlavor>('js');
  const [input, setInput] = useState('https://example.com/tools/?q=(a+b)*[1.0]$');

  const output = useMemo(
    () => (mode === 'escape' ? escapeRegexString(input, flavor) : unescapeRegexString(input)),
    [input, mode, flavor]
  );

  useEffect(() => {
    setStatusText(`${mode === 'escape' ? 'Escaped' : 'Unescaped'} (${output.length} chars)`);
  }, [mode, output.length, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <ActionBtn
          bg="bg-[var(--accent-primary)]"
          onClick={() => setMode((m) => (m === 'escape' ? 'unescape' : 'escape'))}
        >
          <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Mode: {mode === 'escape' ? 'Escape → Regex' : 'Unescape → Literal'}</span>
        </ActionBtn>
        {mode === 'escape' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Flavor:</span>
            <select aria-label="Regex flavor" value={flavor} onChange={(e) => setFlavor(e.target.value as RegexEscapeFlavor)} className="jk-select py-1 text-xs">
              <option value="js">JavaScript / RegExp</option>
              <option value="pcre">PCRE / PHP</option>
              <option value="python">Python re</option>
              <option value="re2">Go / RE2</option>
            </select>
          </label>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            {mode === 'escape' ? 'Literal Text' : 'Escaped Regex'}
          </div>
          <textarea
            aria-label="Regex escape input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={8}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">Output</span>
            <CopyButton text={output} />
          </div>
          <textarea
            aria-label="Regex escape output"
            data-testid="regex-escape-output"
            readOnly
            value={output}
            rows={8}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}

export function RegexLibraryView() {
  const { setStatusText } = useToolShell();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(REGEX_LIBRARY[0].id);
  const [customSample, setCustomSample] = useState<string>(REGEX_LIBRARY[0].sample);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return REGEX_LIBRARY;
    return REGEX_LIBRARY.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [query]);

  const active = useMemo(
    () => REGEX_LIBRARY.find((e) => e.id === selectedId) ?? REGEX_LIBRARY[0],
    [selectedId]
  );

  const liveTest = useMemo(
    () => testRegex(active.pattern, active.flags, customSample),
    [active, customSample]
  );

  useEffect(() => {
    setStatusText(`${filtered.length} curated patterns · ${liveTest.matches.length} matches on preview`);
  }, [filtered.length, liveTest.matches.length, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 jk-surface flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[var(--ink-muted)]" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search regex patterns"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search email, url, ipv4, uuid, semver, jwt..."
            className="jk-input ps-9 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4">
        <div className="jk-surface p-2 space-y-1.5 max-h-[540px] overflow-auto">
          {filtered.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                setSelectedId(entry.id);
                setCustomSample(entry.sample);
              }}
              className={`w-full text-start p-2.5 cursor-pointer jk-tactile-sm ${
                entry.id === active.id ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
              }`}
              style={SM_RADIUS}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-xs">{entry.title}</span>
                <span className="font-mono-jk text-[10px] uppercase opacity-75">{entry.category}</span>
              </div>
              <p className="text-[11px] opacity-80 mt-0.5 line-clamp-1">{entry.description}</p>
            </button>
          ))}
        </div>

        <div className="jk-surface p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="jk-pill jk-pill-yellow mb-1.5">{active.category}</span>
              <h2 className="text-base font-extrabold">{active.title}</h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">{active.description}</p>
            </div>
            <CopyButton text={`/${active.pattern}/${active.flags}`} label="Copy /regex/" />
          </div>

          <div className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs break-all flex items-center justify-between gap-2" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
            <span>/{active.pattern}/{active.flags}</span>
            <CopyButton text={active.pattern} label="Copy Pattern" />
          </div>

          <div className="space-y-2">
            <label htmlFor="lib-sample-input" className="text-xs font-extrabold uppercase block">
              Live Test Input ({liveTest.matches.length} matches)
            </label>
            <textarea
              id="lib-sample-input"
              value={customSample}
              onChange={(e) => setCustomSample(e.target.value)}
              rows={4}
              className="jk-input font-mono-jk text-xs"
            />
            <div data-testid="regex-library-preview" className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs whitespace-pre-wrap break-words" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              {liveTest.segments.map((seg, i) =>
                seg.isMatch ? (
                  <mark key={i} className="bg-[var(--accent-success)] text-[#111111] px-0.5 border border-[var(--line-strong)] font-bold">
                    {seg.text}
                  </mark>
                ) : (
                  <span key={i}>{seg.text}</span>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
