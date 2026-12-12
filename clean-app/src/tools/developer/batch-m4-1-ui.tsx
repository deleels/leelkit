import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftRight, Check, Copy, Download, Play, RotateCcw, Search, Sparkles, Square, Upload } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  ASCII_TABLE, M41_TOOL_CONFIGS, UNICODE_QUICK_REF, encodeBase64Bytes, inspectUnicode, playMorseAudio, runM41Conversion,
  type AsciiFormat, type HexSeparator, type HtmlEncodeMode, type M41Direction, type M41RunOptions, type MorsePlaybackHandle, type UnicodeEscapeStyle
} from '../../engines/encoding-base';

const SM_RADIUS = { borderRadius: 'var(--radius-sm)' } as const;

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function ActionBtn({ onClick, disabled, bg = 'bg-[var(--surface)]', children }: { onClick: () => void; disabled?: boolean; bg?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1 ${bg} ${bg !== 'bg-[var(--surface)]' ? 'text-[#111111]' : ''} jk-tactile-sm cursor-pointer disabled:opacity-50`}
      style={SM_RADIUS}
    >
      {children}
    </button>
  );
}

function OptionCheck({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function AsciiTableView() {
  const { setStatusText } = useToolShell();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ASCII_TABLE.filter((row) => {
      if (category !== 'All' && row.category !== category) return false;
      if (!q) return true;
      return (
        String(row.dec) === q ||
        row.hex.toLowerCase().includes(q) ||
        row.oct.includes(q) ||
        row.symbol.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  useEffect(() => {
    setStatusText(`Showing ${filtered.length} of 128 ASCII entries`);
  }, [filtered.length, setStatusText]);

  const copyValue = async (val: string, key: string) => {
    try {
      await navigator.clipboard?.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1200);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[var(--ink-muted)]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by decimal, hex, symbol, or description..."
            aria-label="Filter ASCII table"
            className="jk-input ps-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', 'Control', 'Digit', 'Uppercase', 'Lowercase', 'Symbol'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 text-xs font-bold font-mono-jk cursor-pointer jk-tactile-sm ${
                category === cat ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
              }`}
              style={SM_RADIUS}
            >
              {cat}
            </button>
          ))}
          <ActionBtn
            onClick={() => downloadTextFile('ascii-table.json', JSON.stringify(filtered, null, 2), 'application/json')}
            bg="bg-[var(--accent-success)]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>JSON</span>
          </ActionBtn>
        </div>
      </div>

      <div className="jk-surface overflow-x-auto">
        <table className="w-full text-start border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-[var(--bg-subtle)] font-mono-jk text-xs uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
              {['Dec', 'Hex', 'Oct', 'Binary', 'Char', 'Group', 'Description'].map((h) => (
                <th key={h} className="p-2.5 text-start">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => {
              const rowKey = String(row.dec);
              const copyTarget = row.dec >= 32 && row.dec < 127 ? String.fromCharCode(row.dec) : row.symbol;
              return (
                <tr key={row.dec} className="hover:bg-[var(--bg-subtle)]" style={{ borderBlockEnd: '1px solid var(--bg-subtle)' }}>
                  <td className="p-2.5 font-mono-jk font-bold">{row.dec}</td>
                  <td className="p-2.5 font-mono-jk">0x{row.hex}</td>
                  <td className="p-2.5 font-mono-jk">{row.oct}</td>
                  <td className="p-2.5 font-mono-jk">{row.bin}</td>
                  <td className="p-2.5">
                    <button
                      type="button"
                      onClick={() => void copyValue(copyTarget, rowKey)}
                      title="Copy symbol"
                      className="px-2 py-0.5 font-mono-jk font-extrabold bg-[var(--accent-lavender)] text-[#111111] cursor-pointer"
                      style={{ border: '1px solid var(--line-strong)', borderRadius: '4px' }}
                    >
                      {copiedKey === rowKey ? 'Copied' : row.symbol}
                    </button>
                  </td>
                  <td className="p-2.5 font-mono-jk text-xs text-[var(--ink-muted)]">{row.category}</td>
                  <td className="p-2.5">{row.description}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UnicodeInspectorView({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const [text, setText] = useState('Hello 🌍 café 日本語');
  const [refQuery, setRefQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (initialFile) {
      void initialFile.text().then((c) => setText(c.slice(0, 4096))).finally(() => onClearInitialFile?.());
    }
  }, [initialFile]); // eslint-disable-line react-hooks/exhaustive-deps

  const inspected = useMemo(() => inspectUnicode(text), [text]);
  const filteredRefs = useMemo(() => {
    const q = refQuery.trim().toLowerCase();
    if (!q) return UNICODE_QUICK_REF;
    return UNICODE_QUICK_REF.filter((r) => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || r.group.toLowerCase().includes(q) || r.char.includes(q));
  }, [refQuery]);

  useEffect(() => {
    setStatusText(`${inspected.length} code points · ${new TextEncoder().encode(text).length} UTF-8 bytes`);
  }, [inspected.length, text, setStatusText]);

  const copyStr = async (val: string, key: string) => {
    try {
      await navigator.clipboard?.writeText(val);
      setCopiedCode(key);
      window.setTimeout(() => setCopiedCode(null), 1200);
    } catch { /* clipboard unavailable */ }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="unicode-inspect-input" className="font-mono-jk text-xs font-extrabold uppercase">Input Text to Inspect</label>
          <div className="flex items-center gap-2">
            <ActionBtn onClick={() => setText('Hello 🌍 café 日本語')}>Sample</ActionBtn>
            <ActionBtn onClick={() => setText('')}>Clear</ActionBtn>
          </div>
        </div>
        <textarea id="unicode-inspect-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste any Unicode text, emoji, or symbols..." className="jk-input font-mono-jk" />
      </div>

      <div className="jk-surface overflow-x-auto">
        <table className="w-full text-start border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-[var(--bg-subtle)] font-mono-jk text-xs uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
              {['#', 'Char', 'Code Point', 'UTF-8', 'UTF-16', 'JS Escape', 'HTML', 'Block'].map((h) => (
                <th key={h} className="p-2.5 text-start">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {inspected.map((row) => (
              <tr key={row.index} style={{ borderBlockEnd: '1px solid var(--bg-subtle)' }}>
                <td className="p-2.5 font-mono-jk text-[var(--ink-muted)]">{row.index}</td>
                <td className="p-2.5 text-base font-bold">{row.char}</td>
                <td className="p-2.5 font-mono-jk font-bold">{row.hex}</td>
                <td className="p-2.5 font-mono-jk">{row.utf8Bytes}</td>
                <td className="p-2.5 font-mono-jk">{row.utf16Units}</td>
                <td className="p-2.5 font-mono-jk">{row.jsEscape}</td>
                <td className="p-2.5 font-mono-jk">{row.htmlEntity}</td>
                <td className="p-2.5 text-xs">{row.block}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold uppercase">Quick Symbol Reference</h2>
          <input
            type="search"
            value={refQuery}
            onChange={(e) => setRefQuery(e.target.value)}
            placeholder="Search symbols (arrow, currency, math, emoji)..."
            aria-label="Search Unicode symbol reference"
            className="jk-input max-w-xs"
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {filteredRefs.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => {
                setText((prev) => prev + item.char);
                void copyStr(item.char, item.code);
              }}
              className="p-2.5 text-start bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer space-y-0.5"
              style={SM_RADIUS}
            >
              <div className="flex items-center justify-between">
                <span className="text-lg">{item.char}</span>
                <span className="font-mono-jk text-[10px] font-bold text-[var(--ink-muted)]">
                  {copiedCode === item.code ? 'Copied' : item.code}
                </span>
              </div>
              <div className="text-xs font-bold truncate">{item.name}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const DEFAULT_OPTS: Omit<M41RunOptions, 'direction'> = {
  base64UrlSafe: false, base64NoPad: false, base32Pad: true, base32Lower: false,
  hexSep: 'space', hexUpper: false, asciiFmt: 'dec', binarySpaced: true,
  htmlMode: 'named-and-non-ascii', urlMode: 'component', urlPlusSpace: false,
  rotVariant: 'rot13', unicodeStyle: 'js-es6', codePointRadix: 16
};

export default function BatchM41ToolUi({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  if (tool.slug === 'ascii-table') return <AsciiTableView />;
  if (tool.slug === 'unicode-inspector') return <UnicodeInspectorView initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
  return <ConverterWorkspace slug={tool.slug} initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
}

function ConverterWorkspace({ slug, initialFile, onClearInitialFile }: { slug: string; initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const defaults = M41_TOOL_CONFIGS[slug] ?? M41_TOOL_CONFIGS.base64;

  const [direction, setDirection] = useState<M41Direction>(defaults.direction);
  const [opts, setOpts] = useState(DEFAULT_OPTS);
  const [input, setInput] = useState('');
  const [binaryFile, setBinaryFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [copied, setCopied] = useState(false);
  const [morseWpm, setMorseWpm] = useState(18);
  const [isPlayingMorse, setIsPlayingMorse] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const playbackRef = useRef<MorsePlaybackHandle | null>(null);
  const patchOpts = (patch: Partial<typeof DEFAULT_OPTS>) => setOpts((p) => ({ ...p, ...patch }));

  useEffect(() => {
    setDirection((M41_TOOL_CONFIGS[slug] ?? M41_TOOL_CONFIGS.base64).direction);
    setInput('');
    setBinaryFile(null);
    playbackRef.current?.stop();
    playbackRef.current = null;
    setIsPlayingMorse(false);
  }, [slug]);

  useEffect(() => () => playbackRef.current?.stop(), []);

  const loadLocalFile = async (file: File) => {
    if (slug === 'base64' && direction === 'encode' && !file.type.startsWith('text/')) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setBinaryFile({ name: file.name, bytes });
      setInput(`[Binary file: ${file.name} (${bytes.length} bytes)]`);
      return;
    }
    setBinaryFile(null);
    setInput(await file.text());
  };

  useEffect(() => {
    if (initialFile) void loadLocalFile(initialFile).finally(() => onClearInitialFile?.());
  }, [initialFile]); // eslint-disable-line react-hooks/exhaustive-deps

  const { output, error } = useMemo(() => {
    if (binaryFile && slug === 'base64' && direction === 'encode') {
      return { output: encodeBase64Bytes(binaryFile.bytes, { urlSafe: opts.base64UrlSafe, omitPadding: opts.base64NoPad }), error: null as string | null };
    }
    if (!input) return { output: '', error: null as string | null };
    try {
      return { output: runM41Conversion(slug, input, { direction, ...opts }), error: null as string | null };
    } catch (err) {
      return { output: '', error: err instanceof Error ? err.message : 'Conversion failed' };
    }
  }, [slug, direction, input, binaryFile, opts]);

  useEffect(() => {
    if (error) setStatusText(`Error · ${error}`);
    else if (output) setStatusText(`Converted locally · ${input.length} in → ${output.length} out chars`);
    else setStatusText('Ready · local execution');
  }, [error, input.length, output, setStatusText]);

  const handleCopy = async () => {
    if (!output) return;
    try {
      await navigator.clipboard?.writeText(output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard blocked
    }
  };

  const handleToggleMorseAudio = () => {
    if (isPlayingMorse) {
      playbackRef.current?.stop();
      playbackRef.current = null;
      setIsPlayingMorse(false);
      return;
    }
    const morseText = direction === 'encode' ? output : input;
    if (!morseText.trim()) return;
    try {
      setIsPlayingMorse(true);
      playbackRef.current = playMorseAudio(morseText, {
        wpm: morseWpm,
        onDone: () => {
          playbackRef.current = null;
          setIsPlayingMorse(false);
        }
      });
    } catch {
      setIsPlayingMorse(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        className="sr-only"
        aria-label="Load local file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadLocalFile(f);
          e.target.value = '';
        }}
      />

      <div className="p-3.5 jk-surface flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {slug !== 'rot13' && (
            <div className="inline-flex" role="group" aria-label="Conversion mode">
              {(['encode', 'decode'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirection(dir)}
                  aria-pressed={direction === dir}
                  className={`px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                    direction === dir
                      ? dir === 'encode'
                        ? 'bg-[var(--accent-primary)] text-[#111111]'
                        : 'bg-[var(--accent-success)] text-[#111111]'
                      : 'bg-[var(--surface)]'
                  }`}
                  style={{
                    border: 'var(--border)',
                    borderInlineStart: dir === 'decode' ? 'none' : 'var(--border)',
                    borderStartStartRadius: dir === 'encode' ? 'var(--radius-sm)' : 0,
                    borderEndStartRadius: dir === 'encode' ? 'var(--radius-sm)' : 0,
                    borderStartEndRadius: dir === 'decode' ? 'var(--radius-sm)' : 0,
                    borderEndEndRadius: dir === 'decode' ? 'var(--radius-sm)' : 0
                  }}
                >
                  {dir === 'encode' ? defaults.encodeLabel : defaults.decodeLabel}
                </button>
              ))}
            </div>
          )}

          {(slug === 'base64' || slug === 'base64-decode') && direction === 'encode' && (
            <>
              <OptionCheck label="URL-safe (-_)" checked={Boolean(opts.base64UrlSafe)} onChange={(v) => patchOpts({ base64UrlSafe: v })} />
              <OptionCheck label="No padding (=)" checked={Boolean(opts.base64NoPad)} onChange={(v) => patchOpts({ base64NoPad: v })} />
            </>
          )}
          {slug === 'base32-encoder' && direction === 'encode' && (
            <>
              <OptionCheck label="Padding (=)" checked={Boolean(opts.base32Pad)} onChange={(v) => patchOpts({ base32Pad: v })} />
              <OptionCheck label="Lowercase" checked={Boolean(opts.base32Lower)} onChange={(v) => patchOpts({ base32Lower: v })} />
            </>
          )}
          {(slug === 'hex-encoder' || slug === 'hex-decoder') && direction === 'encode' && (
            <>
              <select aria-label="Hex separator" value={opts.hexSep} onChange={(e) => patchOpts({ hexSep: e.target.value as HexSeparator })} className="jk-select text-xs">
                <option value="space">Space (48 69)</option>
                <option value="none">Compact (4869)</option>
                <option value="colon">Colon (48:69)</option>
                <option value="prefix">0x Prefix (0x48 0x69)</option>
              </select>
              <OptionCheck label="Uppercase" checked={Boolean(opts.hexUpper)} onChange={(v) => patchOpts({ hexUpper: v })} />
            </>
          )}
          {slug === 'ascii-converter' && (
            <select aria-label="ASCII code format" value={opts.asciiFmt} onChange={(e) => patchOpts({ asciiFmt: e.target.value as AsciiFormat })} className="jk-select text-xs">
              <option value="dec">Decimal (72 105)</option>
              <option value="hex">Hex (48 69)</option>
              <option value="oct">Octal (110 151)</option>
              <option value="bin">Binary (01001000)</option>
            </select>
          )}
          {slug === 'binary-converter' && direction === 'encode' && (
            <OptionCheck label="Space between bytes" checked={Boolean(opts.binarySpaced)} onChange={(v) => patchOpts({ binarySpaced: v })} />
          )}
          {(slug === 'html-entities' || slug === 'html-decode') && direction === 'encode' && (
            <select aria-label="HTML escape mode" value={opts.htmlMode} onChange={(e) => patchOpts({ htmlMode: e.target.value as HtmlEncodeMode })} className="jk-select text-xs">
              <option value="named-and-non-ascii">Named + Non-ASCII</option>
              <option value="minimal">Minimal (&amp; &lt; &gt; &quot; &apos;)</option>
              <option value="numeric-dec">Numeric Decimal (&#38;)</option>
              <option value="numeric-hex">Numeric Hex (&#x26;)</option>
            </select>
          )}
          {(slug === 'url-encoder' || slug === 'url-decoder') && (
            <>
              <select aria-label="URL encoding scope" value={opts.urlMode} onChange={(e) => patchOpts({ urlMode: e.target.value as 'component' | 'full' })} className="jk-select text-xs">
                <option value="component">Component (encodeURIComponent)</option>
                <option value="full">Full URI (encodeURI)</option>
              </select>
              <OptionCheck label="Space as +" checked={Boolean(opts.urlPlusSpace)} onChange={(v) => patchOpts({ urlPlusSpace: v })} />
            </>
          )}
          {slug === 'rot13' && (
            <select aria-label="Rotation cipher variant" value={opts.rotVariant} onChange={(e) => patchOpts({ rotVariant: e.target.value as 'rot13' | 'rot47' })} className="jk-select text-xs">
              <option value="rot13">ROT13 (Letters A–Z)</option>
              <option value="rot47">ROT47 (All ASCII 33–126)</option>
            </select>
          )}
          {slug === 'unicode-converter' && direction === 'encode' && (
            <select aria-label="Unicode escape format" value={opts.unicodeStyle} onChange={(e) => patchOpts({ unicodeStyle: e.target.value as UnicodeEscapeStyle })} className="jk-select text-xs">
              <option value="js-es6">JS ES6 (\uXXXX / \u{'{'}XXXXX{'}'})</option>
              <option value="js-utf16">JS UTF-16 Surrogates</option>
              <option value="u-plus">U+XXXX Code Points</option>
              <option value="css">CSS Escapes (\XXXX)</option>
            </select>
          )}
          {slug === 'code-point-converter' && direction === 'encode' && (
            <select aria-label="Code point radix" value={opts.codePointRadix} onChange={(e) => patchOpts({ codePointRadix: Number(e.target.value) as 16 | 10 })} className="jk-select text-xs">
              <option value={16}>Hexadecimal (U+XXXX)</option>
              <option value={10}>Decimal (72 105)</option>
            </select>
          )}
          {slug === 'morse-code' && (
            <div className="inline-flex items-center gap-2">
              <ActionBtn onClick={handleToggleMorseAudio} disabled={!(direction === 'encode' ? output : input).trim()} bg="bg-[var(--accent-info)]">
                {isPlayingMorse ? <Square className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{isPlayingMorse ? 'Stop' : 'Play Audio'}</span>
              </ActionBtn>
              <label className="inline-flex items-center gap-1.5 text-xs font-mono-jk font-bold">
                <span>{morseWpm} WPM</span>
                <input type="range" min={8} max={32} value={morseWpm} onChange={(e) => setMorseWpm(Number(e.target.value))} aria-label="Morse playback speed WPM" />
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <ActionBtn onClick={() => { setBinaryFile(null); setInput(direction === 'encode' ? defaults.sampleEncode : defaults.sampleDecode); }}>
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sample</span>
          </ActionBtn>
          <ActionBtn onClick={() => fileInputRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load file</span>
          </ActionBtn>
          <ActionBtn
            onClick={() => {
              if (!output || error) return;
              setBinaryFile(null);
              setInput(output);
              if (slug !== 'rot13') setDirection((d) => (d === 'encode' ? 'decode' : 'encode'));
            }}
            disabled={!output || Boolean(error)}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Swap</span>
          </ActionBtn>
          <ActionBtn onClick={() => { setBinaryFile(null); setInput(''); }}>
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear</span>
          </ActionBtn>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 jk-surface space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="m41-input" className="font-mono-jk text-xs font-extrabold uppercase">Input</label>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{input.length} chars</span>
          </div>
          <textarea
            id="m41-input" rows={10} value={input}
            onChange={(e) => { setBinaryFile(null); setInput(e.target.value); }}
            placeholder={direction === 'encode' ? defaults.sampleEncode : defaults.sampleDecode}
            className="jk-input font-mono-jk text-sm resize-y"
          />
        </div>

        <div className="p-4 jk-surface space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="m41-output" className="font-mono-jk text-xs font-extrabold uppercase">Output</label>
            <div className="flex items-center gap-1.5">
              <ActionBtn onClick={() => void handleCopy()} disabled={!output} bg="bg-[var(--accent-primary)]">
                {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </ActionBtn>
              <ActionBtn onClick={() => downloadTextFile(`${slug}-output.txt`, output)} disabled={!output} bg="bg-[var(--accent-success)]">
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download</span>
              </ActionBtn>
            </div>
          </div>
          {error ? (
            <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] font-mono-jk text-xs font-bold" style={{ border: '1px solid var(--line-strong)', ...SM_RADIUS }}>
              {error}
            </div>
          ) : null}
          <textarea
            id="m41-output"
            rows={10}
            readOnly
            value={output}
            placeholder="Converted output appears here..."
            className="jk-input font-mono-jk text-sm resize-y bg-[var(--bg-subtle)]"
          />
        </div>
      </div>
    </div>
  );
}
