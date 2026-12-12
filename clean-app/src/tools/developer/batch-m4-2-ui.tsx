import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, Download, FileUp, Play, RotateCcw, Sparkles } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  M42_TOOL_SPECS,
  runCodeFormatterTool,
  tokenizeCode,
  type HighlightTokenType,
  type M42Control,
  type M42RunOptions,
  type SqlFormatLanguage,
  type SqlInsertDialect,
  isSqlFormatterReady,
  preloadSqlFormatter
} from '../../engines/code-formatters';

const TOKEN_CLASSES: Record<HighlightTokenType, string> = {
  plain: 'text-[var(--ink)]',
  keyword: 'text-[#6d28d9] dark:text-[#c4b5fd] font-bold',
  string: 'text-[#047857] dark:text-[#6ee7b7]',
  number: 'text-[#b45309] dark:text-[#ffd84d]',
  key: 'text-[#1d4ed8] dark:text-[#7fd8ff] font-semibold',
  comment: 'text-[var(--ink-muted)] italic',
  tag: 'text-[#be123c] dark:text-[#ff5c8a] font-bold',
  punct: 'text-[var(--ink-muted)]',
  boolean: 'text-[#c2410c] dark:text-[#ffa94d] font-bold'
};

const INITIAL_OPTS: M42RunOptions = {
  indentChoice: '2',
  sqlLang: 'sql',
  keywordCase: 'upper',
  insertDialect: 'postgresql',
  tableName: 'records',
  includeCreateTable: false,
  jsonPathExpr: '$',
  delimiter: '.',
  sortOrder: 'asc',
  deepSort: true,
  sortKeys: false,
  wrapQuotes: false,
  tsRootName: 'Root',
  tsUseType: false,
  sqlInColumn: 'id',
  sqlInValueType: 'auto',
  sqlInDedup: true,
  sqlInNotIn: false,
  sqlInMultiline: false,
  csvHasHeader: true,
  yamlDir: 'auto',
  removeComments: true,
  xmlBoolAttrs: false
};

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

function ToggleOpt({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export default function BatchM42Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const spec = M42_TOOL_SPECS[tool.slug] ?? M42_TOOL_SPECS['json-minifier'];
  const { setStatusText } = useToolShell();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState('');
  const [opts, setOpts] = useState<M42RunOptions>(() => ({ ...INITIAL_OPTS, jsonPathExpr: spec.samplePath ?? '$' }));
  const [rawOutputMode, setRawOutputMode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const setOpt = useCallback(<K extends keyof M42RunOptions>(key: K, value: M42RunOptions[K]) => {
    setOpts((prev) => ({ ...prev, [key]: value }));
  }, []);

  useEffect(() => {
    setInput('');
    setOpts((prev) => ({ ...prev, jsonPathExpr: M42_TOOL_SPECS[tool.slug]?.samplePath ?? '$' }));
    setCopied(false);
    setRawOutputMode(false);
  }, [tool.slug]);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      setInput(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  // The SQL formatter library loads on demand. Re-run the tool once it has loaded.
  const [sqlReady, setSqlReady] = useState(isSqlFormatterReady);
  useEffect(() => {
    if (tool.slug !== 'sql-formatter' || sqlReady) return;
    let active = true;
    void preloadSqlFormatter().then(() => {
      if (active) setSqlReady(true);
    });
    return () => {
      active = false;
    };
  }, [tool.slug, sqlReady]);

  const result = useMemo(
    () => runCodeFormatterTool(tool.slug, input, opts),
    // sqlReady re-runs the SQL formatter after its library loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tool.slug, input, opts, sqlReady]
  );

  useEffect(() => {
    setStatusText(result.status);
  }, [result.status, setStatusText]);

  const handleLoadSample = useCallback(() => {
    setInput(spec.sample);
    if (spec.samplePath) setOpt('jsonPathExpr', spec.samplePath);
  }, [spec, setOpt]);

  const handleFileChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void readFileText(file).then((txt) => setInput(txt));
    e.target.value = '';
  }, []);

  const handlePaneDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    void readFileText(file).then((txt) => setInput(txt));
  }, []);

  const handleCopy = useCallback(async () => {
    if (!result.output) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  }, [result.output]);

  const handleDownload = useCallback(() => {
    if (!result.output) return;
    const blob = new Blob([result.output], { type: result.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tool.slug}.${result.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [result.output, result.mime, result.ext, tool.slug]);

  const inputLineCount = useMemo(() => (input ? input.split(/\r?\n/).length : 1), [input]);
  const outputLines = useMemo(() => (result.output ? tokenizeCode(result.output, result.lang) : []), [result.output, result.lang]);
  const has = (c: M42Control) => spec.controls.includes(c);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        aria-label="Upload input file"
        accept={tool.accepts?.extensions?.join(',')}
        className="sr-only"
        onChange={handleFileChange}
      />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleLoadSample}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-lavender)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Upload File</span>
        </button>

        <button
          type="button"
          onClick={() => setInput('')}
          disabled={!input}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </button>

        {has('indent') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold ms-1">
            <span>Indent:</span>
            <select aria-label="Indentation" value={opts.indentChoice} onChange={(e) => setOpt('indentChoice', e.target.value as '2' | '4' | 'tab')} className="jk-select py-1 text-xs">
              <option value="2">2 spaces</option>
              <option value="4">4 spaces</option>
              <option value="tab">Tab</option>
            </select>
          </label>
        )}

        {has('sqlLang') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Dialect:</span>
            <select aria-label="SQL dialect" value={opts.sqlLang} onChange={(e) => setOpt('sqlLang', e.target.value as SqlFormatLanguage)} className="jk-select py-1 text-xs">
              <option value="sql">Standard SQL</option>
              <option value="postgresql">PostgreSQL</option>
              <option value="mysql">MySQL</option>
              <option value="sqlite">SQLite</option>
              <option value="mariadb">MariaDB</option>
              <option value="transactsql">SQL Server (T-SQL)</option>
              <option value="bigquery">BigQuery</option>
              <option value="snowflake">Snowflake</option>
              <option value="plsql">PL/SQL</option>
              <option value="duckdb">DuckDB</option>
            </select>
          </label>
        )}

        {has('keywordCase') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Keywords:</span>
            <select aria-label="Keyword case" value={opts.keywordCase} onChange={(e) => setOpt('keywordCase', e.target.value as 'upper' | 'lower' | 'preserve')} className="jk-select py-1 text-xs">
              <option value="upper">UPPERCASE</option>
              <option value="lower">lowercase</option>
              <option value="preserve">Preserve</option>
            </select>
          </label>
        )}

        {has('insertDialect') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Dialect:</span>
            <select aria-label="SQL target dialect" value={opts.insertDialect} onChange={(e) => setOpt('insertDialect', e.target.value as SqlInsertDialect)} className="jk-select py-1 text-xs">
              <option value="postgresql">PostgreSQL</option>
              <option value="mysql">MySQL</option>
              <option value="sqlite">SQLite</option>
              <option value="sqlserver">SQL Server</option>
              <option value="standard">Standard SQL</option>
            </select>
          </label>
        )}

        {has('tableName') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Table:</span>
            <input type="text" aria-label="Table name" value={opts.tableName} onChange={(e) => setOpt('tableName', e.target.value)} className="jk-input py-1 px-2 text-xs w-32 font-mono-jk" />
          </label>
        )}

        {has('createTable') && <ToggleOpt label="CREATE TABLE" checked={opts.includeCreateTable} onChange={(v) => setOpt('includeCreateTable', v)} />}
        {has('csvHeader') && <ToggleOpt label="First row header" checked={opts.csvHasHeader} onChange={(v) => setOpt('csvHasHeader', v)} />}

        {has('delimiter') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Delimiter:</span>
            <input type="text" aria-label="Key delimiter" value={opts.delimiter} onChange={(e) => setOpt('delimiter', e.target.value)} className="jk-input py-1 px-2 text-xs w-14 font-mono-jk text-center" />
          </label>
        )}

        {has('sortOrder') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Order:</span>
            <select aria-label="Sort order" value={opts.sortOrder} onChange={(e) => setOpt('sortOrder', e.target.value as 'asc' | 'desc')} className="jk-select py-1 text-xs">
              <option value="asc">A → Z</option>
              <option value="desc">Z → A</option>
            </select>
          </label>
        )}

        {has('deepSort') && <ToggleOpt label="Recursive" checked={opts.deepSort} onChange={(v) => setOpt('deepSort', v)} />}
        {has('sortKeys') && <ToggleOpt label="Sort keys" checked={opts.sortKeys} onChange={(v) => setOpt('sortKeys', v)} />}
        {has('wrapQuotes') && <ToggleOpt label="Wrap in quotes" checked={opts.wrapQuotes} onChange={(v) => setOpt('wrapQuotes', v)} />}
        {has('removeComments') && <ToggleOpt label="Strip comments" checked={opts.removeComments} onChange={(v) => setOpt('removeComments', v)} />}
        {has('xmlBoolAttrs') && <ToggleOpt label="Allow boolean attributes" checked={opts.xmlBoolAttrs} onChange={(v) => setOpt('xmlBoolAttrs', v)} />}

        {has('tsOptions') && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Root:</span>
              <input type="text" aria-label="Root interface name" value={opts.tsRootName} onChange={(e) => setOpt('tsRootName', e.target.value)} className="jk-input py-1 px-2 text-xs w-28 font-mono-jk" />
            </label>
            <ToggleOpt label="Use type aliases" checked={opts.tsUseType} onChange={(v) => setOpt('tsUseType', v)} />
          </>
        )}

        {has('yamlDir') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Mode:</span>
            <select aria-label="Conversion direction" value={opts.yamlDir} onChange={(e) => setOpt('yamlDir', e.target.value as 'auto' | 'yaml-to-json' | 'json-to-yaml')} className="jk-select py-1 text-xs">
              <option value="auto">Auto-detect</option>
              <option value="yaml-to-json">YAML → JSON</option>
              <option value="json-to-yaml">JSON → YAML</option>
            </select>
          </label>
        )}

        {has('sqlIn') && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Column:</span>
              <input type="text" aria-label="SQL column name" value={opts.sqlInColumn} onChange={(e) => setOpt('sqlInColumn', e.target.value)} className="jk-input py-1 px-2 text-xs w-28 font-mono-jk" />
            </label>
            <select aria-label="Value type" value={opts.sqlInValueType} onChange={(e) => setOpt('sqlInValueType', e.target.value as 'auto' | 'string' | 'number')} className="jk-select py-1 text-xs">
              <option value="auto">Auto type</option>
              <option value="string">Strings</option>
              <option value="number">Numbers</option>
            </select>
            <ToggleOpt label="Unique" checked={opts.sqlInDedup} onChange={(v) => setOpt('sqlInDedup', v)} />
            <ToggleOpt label="NOT IN" checked={opts.sqlInNotIn} onChange={(v) => setOpt('sqlInNotIn', v)} />
            <ToggleOpt label="Multiline" checked={opts.sqlInMultiline} onChange={(v) => setOpt('sqlInMultiline', v)} />
          </>
        )}

        {result.savingsPct !== undefined && !result.error && (
          <span className="jk-pill jk-pill-mint ms-auto">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{result.savingsPct >= 0 ? `-${result.savingsPct}% size` : `+${Math.abs(result.savingsPct)}%`}</span>
          </span>
        )}
      </div>

      {has('jsonPath') && (
        <div className="p-3 jk-surface flex flex-wrap items-center gap-2">
          <label htmlFor="jsonpath-input" className="font-mono-jk text-xs font-extrabold uppercase">JSONPath</label>
          <input
            id="jsonpath-input"
            type="text"
            value={opts.jsonPathExpr}
            onChange={(e) => setOpt('jsonPathExpr', e.target.value)}
            placeholder="$.store.book[*].title"
            className="jk-input flex-1 min-w-[220px] py-1.5 font-mono-jk text-xs"
          />
          {['$.store.book[*].title', '$..price', '$.store.book[0:2]'].map((preset) => (
            <button key={preset} type="button" onClick={() => setOpt('jsonPathExpr', preset)} className="px-2 py-1 text-[11px] font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
              {preset}
            </button>
          ))}
        </div>
      )}

      {tool.slug === 'xml-validator' && result.xmlResult && (
        <div role="status" className={`p-3 jk-surface flex items-center gap-2.5 text-sm font-bold ${result.xmlResult.valid ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--accent-danger)] text-[#111111]'}`}>
          {result.xmlResult.valid ? (
            <>
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Valid XML — Root &lt;{result.xmlResult.summary?.rootTag}&gt;, {result.xmlResult.summary?.elementCount} elements, {result.xmlResult.summary?.attributeCount} attributes</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Invalid XML (line {result.xmlResult.error?.line}, col {result.xmlResult.error?.col}): {result.xmlResult.error?.message}</span>
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
              setDragActive(true);
            }
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handlePaneDrop}
          className={`jk-surface flex flex-col overflow-hidden ${dragActive ? 'ring-4 ring-[var(--accent-primary)]' : ''}`}
        >
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <label htmlFor="m42-input" className="font-mono-jk text-xs font-extrabold uppercase">{spec.inputLabel}</label>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{inputLineCount} lines · {input.length} chars</span>
          </div>
          <div className="flex flex-1 min-h-[340px] max-h-[540px] overflow-auto bg-[var(--surface)]">
            <div aria-hidden="true" className="select-none py-3 px-2.5 text-end font-mono-jk text-xs leading-6 text-[var(--ink-muted)] bg-[var(--bg-subtle)] shrink-0" style={{ borderInlineEnd: '1px solid var(--bg-subtle)' }}>
              {Array.from({ length: Math.max(1, inputLineCount) }, (_, idx) => (<div key={idx}>{idx + 1}</div>))}
            </div>
            <textarea
              id="m42-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              spellCheck={false}
              placeholder="Paste code, drop a file, or click Load Sample..."
              className="flex-1 w-full min-h-[340px] p-3 font-mono-jk text-xs leading-6 bg-transparent text-[var(--ink)] resize-none focus:outline-none"
            />
          </div>
        </div>

        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">{spec.outputLabel}</span>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setRawOutputMode((v) => !v)} className="px-2 py-1 text-[11px] font-mono-jk font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
                {rawOutputMode ? 'Highlighted' : 'Raw'}
              </button>
              <button type="button" onClick={() => void handleCopy()} disabled={!result.output} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45" style={{ borderRadius: 'var(--radius-sm)' }}>
                {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button type="button" onClick={handleDownload} disabled={!result.output} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45" style={{ borderRadius: 'var(--radius-sm)' }}>
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>

          {result.error ? (
            <div className="p-4 m-3 bg-[var(--accent-danger)] text-[#111111] jk-surface-lg flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <div className="text-xs font-extrabold uppercase">Processing Error</div>
                <pre className="font-mono-jk text-xs whitespace-pre-wrap break-words">{result.error}</pre>
              </div>
            </div>
          ) : rawOutputMode ? (
            <textarea
              aria-label="Output text"
              readOnly
              value={result.output}
              placeholder="Output appears here automatically..."
              className="flex-1 w-full min-h-[340px] max-h-[540px] p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-none focus:outline-none"
            />
          ) : (
            <div aria-label="Output preview" data-testid="m42-output" className="flex-1 min-h-[340px] max-h-[540px] overflow-auto bg-[var(--surface)] font-mono-jk text-xs leading-6">
              {outputLines.length === 0 ? (
                <div className="p-4 text-[var(--ink-muted)]">Output appears here automatically...</div>
              ) : (
                <div className="py-3">
                  {outputLines.map((lineTokens, lineIdx) => (
                    <div key={lineIdx} className="flex px-2 hover:bg-[var(--bg-subtle)]/50">
                      <span className="select-none w-10 pe-3 text-end text-[var(--ink-muted)] shrink-0">{lineIdx + 1}</span>
                      <span className="whitespace-pre-wrap break-all flex-1">
                        {lineTokens.map((tok, tokIdx) => (
                          <span key={tokIdx} className={TOKEN_CLASSES[tok.type]}>{tok.text}</span>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
