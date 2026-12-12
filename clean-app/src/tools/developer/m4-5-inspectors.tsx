import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Keyboard, RefreshCw, RotateCcw } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  KEYBOARD_ROWS,
  TOTAL_TRACKED_KEYS,
  USER_AGENT_PRESETS,
  collectLocalBrowserInfo,
  normalizeKeyboardEvent,
  parseUserAgent,
  type KeyEventSnapshot
} from '../../engines/playground-mock';
import { copyTextSafe, downloadTextFile, readFileText } from './m4-5-shared';

export function KeyboardTesterWorkspace() {
  const { setStatusText } = useToolShell();
  const [capturing, setCapturing] = useState(true);
  const [preventDefaults, setPreventDefaults] = useState(true);
  const [pressedCodes, setPressedCodes] = useState<string[]>([]);
  const [testedCodes, setTestedCodes] = useState<string[]>([]);
  const [lastEvent, setLastEvent] = useState<KeyEventSnapshot | null>(null);
  const [history, setHistory] = useState<KeyEventSnapshot[]>([]);

  useEffect(() => {
    setStatusText(`Tested ${testedCodes.length} / ${TOTAL_TRACKED_KEYS} keys · Local hardware input only`);
  }, [testedCodes.length, setStatusText]);

  useEffect(() => {
    if (!capturing) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (preventDefaults) {
        e.preventDefault();
      }
      const snap = normalizeKeyboardEvent(e);
      setLastEvent(snap);
      setPressedCodes((prev) => (prev.includes(snap.code) ? prev : [...prev, snap.code]));
      setTestedCodes((prev) => (prev.includes(snap.code) ? prev : [...prev, snap.code]));
      setHistory((prev) => [snap, ...prev].slice(0, 20));
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code || '(none)';
      setPressedCodes((prev) => prev.filter((c) => c !== code));
    };

    const onBlur = () => setPressedCodes([]);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [capturing, preventDefaults]);

  const handleReset = () => {
    setPressedCodes([]);
    setTestedCodes([]);
    setLastEvent(null);
    setHistory([]);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <span className="jk-pill jk-pill-mint">
          <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Tested: {testedCodes.length} / {TOTAL_TRACKED_KEYS}</span>
        </span>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={capturing} onChange={(e) => setCapturing(e.target.checked)} />
          <span>Capture keys</span>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={preventDefaults} onChange={(e) => setPreventDefaults(e.target.checked)} />
          <span>Lock Tab/Space/Arrows</span>
        </label>

        <button
          type="button"
          onClick={handleReset}
          className="ms-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Keys</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3" data-testid="m45-key-inspector">
        {[
          { label: 'event.key', value: lastEvent?.key ?? 'Press any key' },
          { label: 'event.code', value: lastEvent?.code ?? '—' },
          { label: 'Location', value: lastEvent?.locationLabel ?? '—' },
          { label: 'Modifiers', value: lastEvent?.modifiers.length ? lastEvent.modifiers.join(' + ') : 'None' },
          { label: 'Legacy Which', value: lastEvent ? String(lastEvent.legacyWhich) : '—' },
          { label: 'Repeat', value: lastEvent ? (lastEvent.repeat ? 'Yes' : 'No') : '—' }
        ].map((card) => (
          <div key={card.label} className="p-3 jk-surface">
            <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">{card.label}</div>
            <div className="font-mono-jk text-sm font-extrabold mt-1 truncate">{card.value}</div>
          </div>
        ))}
      </div>

      <div className="p-4 jk-surface overflow-x-auto" data-testid="m45-keyboard-grid">
        <div className="min-w-[680px] space-y-2">
          {KEYBOARD_ROWS.map((row, rowIdx) => (
            <div key={rowIdx} className="flex gap-1.5">
              {row.map((cap) => {
                const isPressed = pressedCodes.includes(cap.code);
                const isTested = testedCodes.includes(cap.code);
                return (
                  <div
                    key={cap.code}
                    data-key-code={cap.code}
                    data-tested={isTested ? 'true' : 'false'}
                    style={{
                      flex: `${cap.width ?? 1} 1 0%`,
                      border: '1px solid var(--line-strong)',
                      borderRadius: 'var(--radius-sm)',
                      boxShadow: isPressed ? 'none' : 'var(--shadow-sm)',
                      transform: isPressed ? 'translate(2px, 2px)' : undefined
                    }}
                    className={`h-11 px-1.5 flex items-center justify-center font-mono-jk text-xs font-extrabold select-none transition-colors ${
                      isPressed
                        ? 'bg-[var(--accent-primary)] text-[#111111]'
                        : isTested
                          ? 'bg-[var(--accent-success)] text-[#111111]'
                          : 'bg-[var(--surface)] text-[var(--ink)]'
                    }`}
                  >
                    {cap.label}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="p-3 jk-surface">
        <div className="font-mono-jk text-xs font-extrabold uppercase mb-2">Recent Key History</div>
        <div className="flex flex-wrap gap-1.5">
          {history.length === 0 ? (
            <span className="text-xs text-[var(--ink-muted)]">Start typing on your keyboard to inspect events locally.</span>
          ) : (
            history.map((item, idx) => (
              <span key={`${item.code}-${idx}`} className="jk-keycap px-2">
                {item.code}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function BrowserInfoWorkspace() {
  const { setStatusText } = useToolShell();
  const [report, setReport] = useState(() => collectLocalBrowserInfo());
  const [copied, setCopied] = useState(false);

  const refreshReport = useCallback(() => {
    setReport(collectLocalBrowserInfo());
  }, []);

  useEffect(() => {
    window.addEventListener('resize', refreshReport);
    return () => window.removeEventListener('resize', refreshReport);
  }, [refreshReport]);

  useEffect(() => {
    setStatusText(
      `${report.parsedUa.browser.name} ${report.parsedUa.browser.major} · ${report.viewport.width}×${report.viewport.height} · Zero network calls`
    );
  }, [report, setStatusText]);

  const jsonReport = useMemo(() => JSON.stringify(report, null, 2), [report]);

  const handleCopy = async () => {
    if (await copyTextSafe(jsonReport)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <span className="jk-pill jk-pill-mint">100% Local · 0 Network Requests</span>
        <button
          type="button"
          onClick={refreshReport}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Refresh Metrics</span>
        </button>

        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copied ? 'Copied JSON' : 'Copy JSON'}</span>
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(jsonReport, 'browser-info.json', 'application/json')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download JSON</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="m45-browser-info">
        <div className="p-4 jk-surface space-y-2">
          <h3 className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">Browser & OS</h3>
          <dl className="grid grid-cols-2 gap-2 text-xs font-mono-jk">
            <dt className="text-[var(--ink-muted)]">Browser</dt>
            <dd className="font-bold">{report.parsedUa.browser.name} {report.parsedUa.browser.version}</dd>
            <dt className="text-[var(--ink-muted)]">Engine</dt>
            <dd className="font-bold">{report.parsedUa.engine.name} {report.parsedUa.engine.version}</dd>
            <dt className="text-[var(--ink-muted)]">Operating System</dt>
            <dd className="font-bold">{report.parsedUa.os.name} {report.parsedUa.os.version}</dd>
            <dt className="text-[var(--ink-muted)]">Platform</dt>
            <dd className="font-bold">{report.platform}</dd>
            <dt className="text-[var(--ink-muted)]">Device / Arch</dt>
            <dd className="font-bold">{report.parsedUa.device.type} · {report.parsedUa.device.architecture}</dd>
          </dl>
        </div>

        <div className="p-4 jk-surface space-y-2">
          <h3 className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">Display & Viewport</h3>
          <dl className="grid grid-cols-2 gap-2 text-xs font-mono-jk">
            <dt className="text-[var(--ink-muted)]">Viewport</dt>
            <dd className="font-bold">{report.viewport.width} × {report.viewport.height} px</dd>
            <dt className="text-[var(--ink-muted)]">Screen</dt>
            <dd className="font-bold">{report.screen.width} × {report.screen.height} px</dd>
            <dt className="text-[var(--ink-muted)]">Available Screen</dt>
            <dd className="font-bold">{report.screen.availWidth} × {report.screen.availHeight} px</dd>
            <dt className="text-[var(--ink-muted)]">Pixel Ratio (DPR)</dt>
            <dd className="font-bold">{report.screen.pixelRatio}x</dd>
            <dt className="text-[var(--ink-muted)]">Color Depth</dt>
            <dd className="font-bold">{report.screen.colorDepth}-bit</dd>
          </dl>
        </div>

        <div className="p-4 jk-surface space-y-2">
          <h3 className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">Hardware & Locale</h3>
          <dl className="grid grid-cols-2 gap-2 text-xs font-mono-jk">
            <dt className="text-[var(--ink-muted)]">CPU Threads</dt>
            <dd className="font-bold">{report.hardware.cores ?? 'Unavailable'}</dd>
            <dt className="text-[var(--ink-muted)]">Device Memory</dt>
            <dd className="font-bold">{report.hardware.memoryGb ? `${report.hardware.memoryGb} GB` : 'Unavailable'}</dd>
            <dt className="text-[var(--ink-muted)]">Touch Points</dt>
            <dd className="font-bold">{report.hardware.maxTouchPoints}</dd>
            <dt className="text-[var(--ink-muted)]">Language</dt>
            <dd className="font-bold">{report.language}</dd>
            <dt className="text-[var(--ink-muted)]">Timezone</dt>
            <dd className="font-bold">{report.timeZone}</dd>
          </dl>
        </div>

        <div className="p-4 jk-surface space-y-2">
          <h3 className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">Web Capabilities</h3>
          <div className="flex flex-wrap gap-2">
            {report.capabilities.map((cap) => (
              <span
                key={cap.name}
                className={`jk-pill ${cap.supported ? 'jk-pill-mint' : 'bg-[var(--bg-subtle)]'}`}
              >
                {cap.supported ? '✓' : '✕'} {cap.name}
              </span>
            ))}
          </div>
          <div className="pt-2 text-xs font-mono-jk text-[var(--ink-muted)] break-all">
            UA: {report.parsedUa.raw || '(empty)'}
          </div>
        </div>
      </div>
    </div>
  );
}

export function UserAgentWorkspace({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [uaInput, setUaInput] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.userAgent : USER_AGENT_PRESETS[0].ua
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!initialFile) return;
    let alive = true;
    void readFileText(initialFile).then((txt) => {
      if (!alive) return;
      setUaInput(txt.trim());
      onClearInitialFile?.();
    });
    return () => {
      alive = false;
    };
  }, [initialFile, onClearInitialFile]);

  const parsed = useMemo(() => parseUserAgent(uaInput), [uaInput]);

  useEffect(() => {
    setStatusText(`${parsed.browser.name} ${parsed.browser.version} · ${parsed.os.name} · ${parsed.device.type}`);
  }, [parsed, setStatusText]);

  const jsonOutput = useMemo(() => JSON.stringify(parsed, null, 2), [parsed]);

  const handleCopy = async () => {
    if (await copyTextSafe(jsonOutput)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setUaInput(typeof navigator !== 'undefined' ? navigator.userAgent : USER_AGENT_PRESETS[0].ua)}
          className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          My User-Agent
        </button>

        {USER_AGENT_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => setUaInput(preset.ua)}
            className="px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {preset.label}
          </button>
        ))}

        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy JSON'}</span>
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(jsonOutput, 'user-agent-parsed.json', 'application/json')}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download JSON</span>
          </button>
        </div>
      </div>

      <div className="p-4 jk-surface space-y-2">
        <label htmlFor="m45-ua-input" className="font-mono-jk text-xs font-extrabold uppercase block">
          User-Agent String
        </label>
        <textarea
          id="m45-ua-input"
          value={uaInput}
          onChange={(e) => setUaInput(e.target.value)}
          rows={3}
          spellCheck={false}
          placeholder="Paste any User-Agent string..."
          className="jk-input font-mono-jk text-xs"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-testid="m45-ua-output">
        <div className="p-4 jk-surface">
          <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">Browser</div>
          <div className="text-lg font-extrabold mt-1">{parsed.browser.name}</div>
          <div className="font-mono-jk text-xs text-[var(--ink-muted)]">Version: {parsed.browser.version}</div>
        </div>
        <div className="p-4 jk-surface">
          <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">Rendering Engine</div>
          <div className="text-lg font-extrabold mt-1">{parsed.engine.name}</div>
          <div className="font-mono-jk text-xs text-[var(--ink-muted)]">Version: {parsed.engine.version}</div>
        </div>
        <div className="p-4 jk-surface">
          <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">Operating System</div>
          <div className="text-lg font-extrabold mt-1">{parsed.os.name}</div>
          <div className="font-mono-jk text-xs text-[var(--ink-muted)]">Version: {parsed.os.version}</div>
        </div>
        <div className="p-4 jk-surface">
          <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">Device & Arch</div>
          <div className="text-lg font-extrabold mt-1">{parsed.device.type}</div>
          <div className="font-mono-jk text-xs text-[var(--ink-muted)]">Arch: {parsed.device.architecture}</div>
        </div>
      </div>

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2">
        <span className="font-mono-jk text-xs font-extrabold uppercase me-2">Flags:</span>
        {Object.entries(parsed.flags).map(([flag, val]) => (
          <span key={flag} className={`jk-pill ${val ? 'jk-pill-mint' : 'bg-[var(--bg-subtle)]'}`}>
            {flag}: {val ? 'true' : 'false'}
          </span>
        ))}
      </div>
    </div>
  );
}
