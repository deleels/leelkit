import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent
} from 'react';
import {
  Check,
  Copy,
  Download,
  FileUp,
  Play,
  RotateCcw,
  Terminal
} from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import { resolveAssetUrl } from '../../utils/assets';
import {
  PLAYGROUND_SAMPLES,
  buildCssPlaygroundDoc,
  buildHtmlPlaygroundDoc,
  buildJsPlaygroundDoc,
  type PlaygroundConsoleEntry,
  type PlaygroundKind
} from '../../engines/playground-mock';
import { copyTextSafe, downloadTextFile, readFileText } from './m4-5-shared';

export function PlaygroundWorkspace({
  kind,
  initialFile,
  onClearInitialFile
}: {
  kind: PlaygroundKind;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const sample = PLAYGROUND_SAMPLES[kind];

  const [htmlCode, setHtmlCode] = useState(sample.html);
  const [cssCode, setCssCode] = useState(sample.css);
  const [jsCode, setJsCode] = useState(sample.js);
  const [activeTab, setActiveTab] = useState<'html' | 'css' | 'js'>(
    kind === 'css-playground' ? 'css' : kind === 'javascript-playground' ? 'js' : 'html'
  );
  const [autoRun, setAutoRun] = useState(true);
  const [runKey, setRunKey] = useState(1);
  const [consoleLogs, setConsoleLogs] = useState<PlaygroundConsoleEntry[]>([]);
  const [returnVal, setReturnVal] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastRenderedSigRef = useRef<string>('');

  const buildDocFor = useCallback(
    (k: PlaygroundKind, h: string, c: string, j: string, rid: string) => {
      if (k === 'html-playground') return buildHtmlPlaygroundDoc({ html: h, css: c, js: j }, rid);
      if (k === 'css-playground') return buildCssPlaygroundDoc(c, h, rid);
      return buildJsPlaygroundDoc(j, rid);
    },
    []
  );

  const initialRid = `${kind}-1`;
  const pendingHtmlRef = useRef<string>(buildDocFor(kind, sample.html, sample.css, sample.js, initialRid));
  const runIdRef = useRef<string>(initialRid);

  const compiledDoc = useMemo(
    () => buildDocFor(kind, htmlCode, cssCode, jsCode, `${kind}-${runKey}`),
    [buildDocFor, kind, htmlCode, cssCode, jsCode, runKey]
  );

  const executeSources = useCallback(
    (k: PlaygroundKind, h: string, c: string, j: string) => {
      setConsoleLogs([]);
      setReturnVal(null);
      setRunKey((prev) => {
        const next = prev + 1;
        const rid = `${k}-${next}`;
        runIdRef.current = rid;
        pendingHtmlRef.current = buildDocFor(k, h, c, j, rid);
        lastRenderedSigRef.current = `${k}\0${h}\0${c}\0${j}`;
        return next;
      });
    },
    [buildDocFor]
  );

  useEffect(() => {
    const nextSample = PLAYGROUND_SAMPLES[kind];
    setHtmlCode(nextSample.html);
    setCssCode(nextSample.css);
    setJsCode(nextSample.js);
    setActiveTab(kind === 'css-playground' ? 'css' : kind === 'javascript-playground' ? 'js' : 'html');
    setConsoleLogs([]);
    setReturnVal(null);
    setCopied(false);

    const rid = `${kind}-1`;
    runIdRef.current = rid;
    pendingHtmlRef.current = buildDocFor(kind, nextSample.html, nextSample.css, nextSample.js, rid);
    lastRenderedSigRef.current = `${kind}\0${nextSample.html}\0${nextSample.css}\0${nextSample.js}`;
    setRunKey(1);
  }, [buildDocFor, kind]);

  useEffect(() => {
    if (!initialFile) return;
    let alive = true;
    void readFileText(initialFile).then((txt) => {
      if (!alive) return;
      if (kind === 'css-playground') {
        setCssCode(txt);
        setActiveTab('css');
      } else if (kind === 'javascript-playground') {
        setJsCode(txt);
        setActiveTab('js');
      } else {
        setHtmlCode(txt);
        setActiveTab('html');
      }
      onClearInitialFile?.();
    });
    return () => {
      alive = false;
    };
  }, [initialFile, kind, onClearInitialFile]);

  useEffect(() => {
    if (!autoRun) return;
    const sig = `${kind}\0${htmlCode}\0${cssCode}\0${jsCode}`;
    if (sig === lastRenderedSigRef.current) return;
    const timer = window.setTimeout(() => {
      executeSources(kind, htmlCode, cssCode, jsCode);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [htmlCode, cssCode, jsCode, autoRun, kind, executeSources]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const frameWin = iframeRef.current?.contentWindow;
      if (!frameWin || event.source !== frameWin) return;
      const data = event.data as
        | { type?: string; runId?: string; level?: PlaygroundConsoleEntry['level']; text?: string }
        | null;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'leelkit-playground-ready') {
        frameWin.postMessage({ type: 'leelkit-preview', html: pendingHtmlRef.current }, '*');
        return;
      }

      if (data.runId && data.runId !== runIdRef.current) return;

      if (data.type === 'leelkit-playground-clear') {
        setConsoleLogs([]);
        return;
      }

      if (data.type === 'leelkit-playground-console' && typeof data.text === 'string') {
        const entry: PlaygroundConsoleEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          level: data.level ?? 'log',
          text: data.text,
          timestamp: new Date().toLocaleTimeString()
        };
        setConsoleLogs((prev) => [...prev.slice(-99), entry]);
        return;
      }

      if (data.type === 'leelkit-playground-result' && typeof data.text === 'string') {
        setReturnVal(data.text);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    setStatusText(`Sandboxed iframe isolated (run #${runKey}) · ${consoleLogs.length} console entries`);
  }, [runKey, consoleLogs.length, setStatusText]);

  const activeSource = activeTab === 'html' ? htmlCode : activeTab === 'css' ? cssCode : jsCode;
  const setActiveSource = (val: string) => {
    if (activeTab === 'html') setHtmlCode(val);
    else if (activeTab === 'css') setCssCode(val);
    else setJsCode(val);
  };

  const handleManualRun = () => {
    executeSources(kind, htmlCode, cssCode, jsCode);
  };

  const handleResetSample = () => {
    const s = PLAYGROUND_SAMPLES[kind];
    setHtmlCode(s.html);
    setCssCode(s.css);
    setJsCode(s.js);
    executeSources(kind, s.html, s.css, s.js);
  };

  const handleCopy = async () => {
    const text = kind === 'html-playground' ? compiledDoc : activeSource;
    if (await copyTextSafe(text)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleDownload = () => {
    if (kind === 'css-playground') {
      downloadTextFile(cssCode, 'styles.css', 'text/css');
    } else if (kind === 'javascript-playground') {
      downloadTextFile(jsCode, 'script.js', 'application/javascript');
    } else {
      downloadTextFile(compiledDoc, 'playground.html', 'text/html');
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    void readFileText(f).then((txt) => setActiveSource(txt));
    e.target.value = '';
  };

  const availableTabs: Array<{ id: 'html' | 'css' | 'js'; label: string }> =
    kind === 'html-playground'
      ? [
          { id: 'html', label: 'HTML' },
          { id: 'css', label: 'CSS' },
          { id: 'js', label: 'JS' }
        ]
      : kind === 'css-playground'
        ? [
            { id: 'css', label: 'CSS' },
            { id: 'html', label: 'Preview HTML' }
          ]
        : [{ id: 'js', label: 'JavaScript' }];

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        aria-label="Upload code file"
        className="sr-only"
        onChange={handleFileUpload}
      />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleManualRun}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Run Preview</span>
        </button>

        <button
          type="button"
          onClick={handleResetSample}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent-lavender)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Open File</span>
        </button>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer ms-1">
          <input type="checkbox" checked={autoRun} onChange={(e) => setAutoRun(e.target.checked)} />
          <span>Auto-run</span>
        </label>

        <div className="ms-auto flex items-center gap-2">
          <span className="jk-pill jk-pill-yellow hidden sm:inline-flex">sandbox="allow-scripts"</span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <div className="flex items-center gap-1.5">
              {availableTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-1 text-xs font-mono-jk font-extrabold cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[var(--ink)] text-[var(--surface)]'
                      : 'bg-[var(--surface)] text-[var(--ink)]'
                  }`}
                  style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)' }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
              {activeSource.split(/\r?\n/).length} lines
            </span>
          </div>

          <textarea
            id="m45-playground-editor"
            aria-label={`${kind} ${activeTab} editor`}
            value={activeSource}
            onChange={(e) => setActiveSource(e.target.value)}
            spellCheck={false}
            className="w-full min-h-[360px] flex-1 p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-none focus:outline-none"
          />
        </div>

        <div className="space-y-4 flex flex-col">
          <div className="jk-surface flex flex-col overflow-hidden flex-1">
            <div
              className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
              style={{ borderBlockEnd: 'var(--border)' }}
            >
              <span className="font-mono-jk text-xs font-extrabold uppercase">Sandboxed Preview</span>
              <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">connect-src: none</span>
            </div>
            <iframe
              key={`${kind}-${runKey}`}
              ref={iframeRef}
              title={`${kind} sandboxed preview`}
              data-testid="m45-playground-iframe"
              sandbox="allow-scripts"
              src={resolveAssetUrl('playground.html')}
              className="w-full min-h-[300px] flex-1 bg-white border-0"
            />
          </div>

          <div className="jk-surface overflow-hidden">
            <div
              className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
              style={{ borderBlockEnd: 'var(--border)' }}
            >
              <span className="inline-flex items-center gap-1.5 font-mono-jk text-xs font-extrabold uppercase">
                <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Console & Return Output</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setConsoleLogs([]);
                  setReturnVal(null);
                }}
                className="px-2 py-0.5 text-[11px] font-mono-jk font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Clear Console
              </button>
            </div>
            <div
              data-testid="m45-playground-console"
              className="p-3 max-h-[190px] overflow-auto font-mono-jk text-xs space-y-1.5 bg-[var(--surface)]"
            >
              {consoleLogs.length === 0 && returnVal === null ? (
                <div className="text-[var(--ink-muted)] italic">No console messages captured yet.</div>
              ) : (
                <>
                  {consoleLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className={`px-2 py-1.5 rounded border ${
                        entry.level === 'error'
                          ? 'bg-[var(--accent-danger)]/20 border-[var(--accent-danger)]'
                          : entry.level === 'warn'
                            ? 'bg-[var(--accent-primary)]/25 border-[var(--accent-primary)]'
                            : 'bg-[var(--bg-subtle)] border-[var(--line)]/20'
                      }`}
                    >
                      <span className="font-extrabold uppercase me-2 text-[10px]">[{entry.level}]</span>
                      <span className="whitespace-pre-wrap break-words">{entry.text}</span>
                    </div>
                  ))}
                  {returnVal !== null && (
                    <div className="px-2 py-1.5 rounded border border-[var(--line)] bg-[var(--accent-success)]/30">
                      <span className="font-extrabold uppercase me-2 text-[10px]">[return]</span>
                      <span className="whitespace-pre-wrap break-words">{returnVal}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
