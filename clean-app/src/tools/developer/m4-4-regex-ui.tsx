import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, Play, RotateCcw, ShieldAlert } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  extractRegexMatches,
  splitByRegex,
  testRegex
} from '../../engines/dev-utilities';
import { ActionBtn, CopyButton, DownloadButton, ErrorBanner, SM_RADIUS, readFileText } from './m4-4-shared';

const FLAG_OPTIONS = [
  { flag: 'g', label: 'g (global)' },
  { flag: 'i', label: 'i (ignore case)' },
  { flag: 'm', label: 'm (multiline)' },
  { flag: 's', label: 's (dotAll)' },
  { flag: 'u', label: 'u (unicode)' }
] as const;

function FlagToggleBar({ flags, onChange }: { flags: string; onChange: (next: string) => void }) {
  const toggle = (f: string) => {
    if (flags.includes(f)) onChange(flags.replace(f, ''));
    else onChange(flags + f);
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {FLAG_OPTIONS.map((opt) => {
        const active = flags.includes(opt.flag);
        return (
          <button
            key={opt.flag}
            type="button"
            onClick={() => toggle(opt.flag)}
            aria-pressed={active}
            className={`px-2 py-1 text-xs font-mono-jk font-bold jk-tactile-sm cursor-pointer ${
              active ? 'bg-[var(--accent-yellow)] text-[#111111]' : 'bg-[var(--surface)]'
            }`}
            style={SM_RADIUS}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function RegexTesterView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pattern, setPattern] = useState('\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b');
  const [flags, setFlags] = useState('gi');
  const [text, setText] = useState('Contact alice@example.com or support@jellykit.dev for offline builds.');
  const [replacement, setReplacement] = useState('[REDACTED]');
  const [showReplace, setShowReplace] = useState(false);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      setText(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const result = useMemo(
    () => testRegex(pattern, flags, text, showReplace ? replacement : undefined),
    [pattern, flags, text, showReplace, replacement]
  );

  useEffect(() => {
    if (!result.valid) {
      setStatusText(result.redosBlocked ? 'Blocked by ReDoS safety guard' : 'Invalid regular expression');
    } else {
      setStatusText(`${result.matches.length} match${result.matches.length === 1 ? '' : 'es'} · ${result.durationMs} ms`);
    }
  }, [result, setStatusText]);

  const matchJson = useMemo(() => JSON.stringify(result.matches, null, 2), [result.matches]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        aria-label="Upload text file"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void readFileText(f).then(setText);
          e.target.value = '';
        }}
      />

      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <ActionBtn
            bg="bg-[var(--accent-lavender)]"
            onClick={() => {
              setPattern('(?<user>[a-z0-9._-]+)@(?<domain>[a-z0-9.-]+\\.[a-z]{2,})');
              setFlags('gi');
              setText('Team: ada@jellykit.dev, linus@kernel.org, grace@navy.mil');
            }}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load Sample</span>
          </ActionBtn>
          <ActionBtn onClick={() => fileRef.current?.click()}>
            <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload File</span>
          </ActionBtn>
          <ActionBtn
            onClick={() => {
              setPattern('');
              setText('');
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear</span>
          </ActionBtn>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold ms-auto cursor-pointer">
            <input type="checkbox" checked={showReplace} onChange={(e) => setShowReplace(e.target.checked)} />
            <span>Replace Mode</span>
          </label>
          <span className="jk-pill jk-pill-mint">
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ReDoS Guard Active</span>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3 items-center">
          <div className="flex items-center gap-2">
            <span className="font-mono-jk text-sm font-extrabold text-[var(--ink-muted)]">/</span>
            <input
              type="text"
              aria-label="Regex pattern"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="Enter regular expression..."
              className="jk-input font-mono-jk text-xs"
            />
            <span className="font-mono-jk text-sm font-extrabold text-[var(--ink-muted)]">/{flags}</span>
          </div>
          <FlagToggleBar flags={flags} onChange={setFlags} />
        </div>

        {showReplace && (
          <div className="flex items-center gap-2">
            <label htmlFor="regex-replace-input" className="text-xs font-extrabold uppercase whitespace-nowrap">
              Replace With:
            </label>
            <input
              id="regex-replace-input"
              type="text"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              placeholder="Replacement string (supports $1, $<name>)..."
              className="jk-input font-mono-jk text-xs"
            />
          </div>
        )}
      </div>

      {result.error && (
        <ErrorBanner
          title={result.redosBlocked ? 'ReDoS Safety Guard Triggered' : 'Invalid Regular Expression'}
          message={result.error}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
            <label htmlFor="regex-test-text" className="font-mono-jk text-xs font-extrabold uppercase">Test String</label>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{text.length} chars</span>
          </div>
          <textarea
            id="regex-test-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            spellCheck={false}
            placeholder="Paste test input here..."
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-y focus:outline-none"
          />
        </div>

        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">
              {showReplace ? 'Replacement Preview' : `Highlighted Matches (${result.matches.length})`}
            </span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={showReplace ? result.replacedText : matchJson} />
              <DownloadButton
                filename={showReplace ? 'regex-replaced.txt' : 'regex-matches.json'}
                content={showReplace ? result.replacedText : matchJson}
                mime={showReplace ? 'text/plain;charset=utf-8' : 'application/json'}
              />
            </div>
          </div>

          <div
            data-testid="regex-output"
            className="p-3 font-mono-jk text-xs leading-6 whitespace-pre-wrap break-words min-h-[240px] max-h-[340px] overflow-auto bg-[var(--surface)]"
          >
            {showReplace ? (
              result.replacedText
            ) : result.segments.length === 0 ? (
              <span className="text-[var(--ink-muted)]">No text to evaluate.</span>
            ) : (
              result.segments.map((seg, i) =>
                seg.isMatch ? (
                  <mark
                    key={i}
                    className="bg-[var(--accent-yellow)] text-[#111111] px-0.5 rounded-sm border border-[#111111] font-bold"
                  >
                    {seg.text}
                  </mark>
                ) : (
                  <span key={i}>{seg.text}</span>
                )
              )
            )}
          </div>
        </div>
      </div>

      {result.matches.length > 0 && (
        <div className="jk-surface overflow-x-auto">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            Match Details &amp; Capture Groups
          </div>
          <table className="w-full text-start border-collapse font-mono-jk text-xs">
            <thead>
              <tr className="bg-[var(--bg-subtle)]/60">
                <th className="p-2 text-start">#</th>
                <th className="p-2 text-start">Span</th>
                <th className="p-2 text-start">Match</th>
                <th className="p-2 text-start">Groups</th>
              </tr>
            </thead>
            <tbody>
              {result.matches.slice(0, 100).map((m, idx) => (
                <tr key={idx} style={{ borderBlockStart: '1px solid var(--bg-subtle)' }}>
                  <td className="p-2 text-[var(--ink-muted)]">{idx + 1}</td>
                  <td className="p-2 whitespace-nowrap">{m.index}..{m.endIndex}</td>
                  <td className="p-2 font-bold break-all">{m.match || '(empty)'}</td>
                  <td className="p-2 break-all">
                    {m.groups.length === 0
                      ? '—'
                      : m.groups.map((g, gi) => `$${gi + 1}=${JSON.stringify(g)}`).join('  ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function RegexMatchExtractorView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const [pattern, setPattern] = useState('https?:\\/\\/[^\\s"\'<>]+');
  const [flags, setFlags] = useState('gi');
  const [text, setText] = useState('Docs: https://jellykitsite.github.io/tools/ and backup http://127.0.0.1:4179/ and https://jellykitsite.github.io/tools/');
  const [groupIndex, setGroupIndex] = useState(0);
  const [deduplicate, setDeduplicate] = useState(true);
  const [sort, setSort] = useState(false);
  const [format, setFormat] = useState<'lines' | 'json' | 'csv'>('lines');

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      setText(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const res = useMemo(
    () => extractRegexMatches(pattern, flags, text, { groupIndex, deduplicate, sort, format }),
    [pattern, flags, text, groupIndex, deduplicate, sort, format]
  );

  useEffect(() => {
    setStatusText(res.error ? 'Extraction blocked/error' : `Extracted ${res.items.length} item${res.items.length === 1 ? '' : 's'}`);
  }, [res, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <ActionBtn
            bg="bg-[var(--accent-lavender)]"
            onClick={() => {
              setPattern('v?(\\d+\\.\\d+\\.\\d+)');
              setGroupIndex(1);
              setText('Released v1.2.0, patched v1.2.1, and previewed v2.0.0.');
            }}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load Sample</span>
          </ActionBtn>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Capture Group:</span>
            <input
              type="number"
              min={0}
              max={20}
              aria-label="Capture group index"
              value={groupIndex}
              onChange={(e) => setGroupIndex(Math.max(0, Number(e.target.value) || 0))}
              className="jk-input py-1 px-2 text-xs w-16 font-mono-jk"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Format:</span>
            <select aria-label="Output format" value={format} onChange={(e) => setFormat(e.target.value as 'lines' | 'json' | 'csv')} className="jk-select py-1 text-xs">
              <option value="lines">Lines</option>
              <option value="json">JSON Array</option>
              <option value="csv">CSV</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={deduplicate} onChange={(e) => setDeduplicate(e.target.checked)} />
            <span>Deduplicate</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={sort} onChange={(e) => setSort(e.target.checked)} />
            <span>Sort A→Z</span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3 items-center">
          <input
            type="text"
            aria-label="Extraction regex pattern"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="Regex pattern..."
            className="jk-input font-mono-jk text-xs"
          />
          <FlagToggleBar flags={flags} onChange={setFlags} />
        </div>
      </div>

      {res.error && <ErrorBanner title={res.redosBlocked ? 'ReDoS Guard Blocked' : 'Regex Error'} message={res.error} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            Source Text
          </div>
          <textarea
            aria-label="Source text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={11}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>

        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">Extracted ({res.items.length})</span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={res.output} />
              <DownloadButton
                filename={`extracted.${format === 'lines' ? 'txt' : format}`}
                content={res.output}
              />
            </div>
          </div>
          <textarea
            aria-label="Extracted matches"
            data-testid="extractor-output"
            readOnly
            value={res.output}
            rows={11}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}

export function RegexSplitterView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const [pattern, setPattern] = useState('[,;|\\s]+');
  const [flags, setFlags] = useState('');
  const [text, setText] = useState('alpha, beta; gamma | delta   epsilon');
  const [trimParts, setTrimParts] = useState(true);
  const [omitEmpty, setOmitEmpty] = useState(true);
  const [format, setFormat] = useState<'lines' | 'json' | 'csv'>('lines');

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      setText(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const res = useMemo(
    () => splitByRegex(pattern, flags, text, { trimParts, omitEmpty, format }),
    [pattern, flags, text, trimParts, omitEmpty, format]
  );

  useEffect(() => {
    setStatusText(res.error ? 'Split error' : `Split into ${res.parts.length} segment${res.parts.length === 1 ? '' : 's'}`);
  }, [res, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold flex-1 min-w-[220px]">
            <span>Delimiter Regex:</span>
            <input
              type="text"
              aria-label="Delimiter regex"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              className="jk-input font-mono-jk text-xs py-1"
            />
          </label>
          <select aria-label="Output format" value={format} onChange={(e) => setFormat(e.target.value as 'lines' | 'json' | 'csv')} className="jk-select py-1 text-xs">
            <option value="lines">One per line</option>
            <option value="json">JSON Array</option>
            <option value="csv">CSV Row</option>
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={trimParts} onChange={(e) => setTrimParts(e.target.checked)} />
            <span>Trim parts</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={omitEmpty} onChange={(e) => setOmitEmpty(e.target.checked)} />
            <span>Omit empty</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={flags.includes('i')} onChange={(e) => setFlags(e.target.checked ? 'i' : '')} />
            <span>Ignore case (i)</span>
          </label>
        </div>
      </div>

      {res.error && <ErrorBanner title={res.redosBlocked ? 'ReDoS Guard Blocked' : 'Regex Error'} message={res.error} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            Input Text
          </div>
          <textarea
            aria-label="Input text to split"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">Split Segments ({res.parts.length})</span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={res.output} />
              <DownloadButton filename={`split.${format === 'lines' ? 'txt' : format}`} content={res.output} />
            </div>
          </div>
          <textarea
            aria-label="Split output"
            data-testid="splitter-output"
            readOnly
            value={res.output}
            rows={10}
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
