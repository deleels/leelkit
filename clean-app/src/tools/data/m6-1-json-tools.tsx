import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, ArrowLeftRight, Check, CheckCircle2, Copy, Download, FileUp, Play, RotateCcw, Sparkles } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  diffJson,
  formatByteSize,
  formatJson,
  inferJsonSchema,
  jsonToCsv,
  readFileAsText,
  validateJson,
  validateJsonSchema
} from '../../engines/csv-json-engine';

const SAMPLE_LEFT = `{
  "service": "leelkit-data",
  "version": 1,
  "features": ["csv", "json"],
  "limits": { "maxMb": 50, "retries": 2 }
}`;

const SAMPLE_RIGHT = `{
  "limits": { "retries": 3, "maxMb": 100 },
  "service": "leelkit-data",
  "version": 2,
  "features": ["csv", "json", "stats"],
  "offline": true
}`;

const SAMPLE_SCHEMA_DATA = `{
  "id": 42,
  "email": "ada@example.com",
  "role": "admin",
  "tags": ["data", "offline"]
}`;

const SAMPLE_SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "required": ["id", "email", "role"],
  "properties": {
    "id": { "type": "integer", "minimum": 1 },
    "email": { "type": "string", "format": "email" },
    "role": { "type": "string", "enum": ["admin", "editor", "viewer"] },
    "tags": { "type": "array", "items": { "type": "string" }, "uniqueItems": true }
  },
  "additionalProperties": false
}`;

const SAMPLE_TO_CSV = `[
  { "id": 1, "name": "Ada", "profile": { "city": "London", "role": "Engineer" }, "skills": ["math", "code"] },
  { "id": 2, "name": "Alan", "profile": { "city": "Cambridge", "role": "Researcher" }, "skills": ["logic", "crypto"] }
]`;

export function JsonSpecializedTools({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState('');
  const [secondaryInput, setSecondaryInput] = useState('');
  const [copied, setCopied] = useState(false);

  // json-diff options
  const [ignoreKeyOrder, setIgnoreKeyOrder] = useState(true);
  const [ignoreArrayOrder, setIgnoreArrayOrder] = useState(false);
  const [diffView, setDiffView] = useState<'structural' | 'unified'>('structural');

  // json-schema options
  const [schemaDraft, setSchemaDraft] = useState<'2020-12' | 'draft-07'>('2020-12');

  // json-to-csv options
  const [flattenNested, setFlattenNested] = useState(true);
  const [flatSep, setFlatSep] = useState('.');
  const [csvDelim, setCsvDelim] = useState(',');
  const [arrayMode, setArrayMode] = useState<'join' | 'json'>('join');

  // json-validator options
  const [allowJsonc, setAllowJsonc] = useState(false);

  useEffect(() => {
    setInput('');
    setSecondaryInput('');
    setCopied(false);
  }, [tool.slug]);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileAsText(initialFile).then((txt) => {
      if (!active) return;
      setInput(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const diffResult = useMemo(
    () => (tool.slug === 'json-diff' && (input.trim() || secondaryInput.trim()) ? diffJson(input, secondaryInput, { ignoreKeyOrder, ignoreArrayOrder }) : null),
    [tool.slug, input, secondaryInput, ignoreKeyOrder, ignoreArrayOrder]
  );

  const schemaResult = useMemo(
    () => (tool.slug === 'json-schema' && input.trim() && secondaryInput.trim() ? validateJsonSchema(input, secondaryInput) : null),
    [tool.slug, input, secondaryInput]
  );

  const csvResult = useMemo(
    () => (tool.slug === 'json-to-csv' && input.trim() ? jsonToCsv(input, { flattenNested, flattenDelimiter: flatSep, delimiter: csvDelim, arrayMode }) : null),
    [tool.slug, input, flattenNested, flatSep, csvDelim, arrayMode]
  );

  const validatorResult = useMemo(
    () => (tool.slug === 'json-validator' && input.trim() ? validateJson(input, { allowComments: allowJsonc, allowTrailingCommas: allowJsonc }) : null),
    [tool.slug, input, allowJsonc]
  );

  useEffect(() => {
    if (tool.slug === 'json-diff') {
      if (!diffResult) setStatusText('Paste two JSON payloads or click Load Sample');
      else if (!diffResult.valid) setStatusText(diffResult.error ?? 'Invalid JSON');
      else setStatusText(diffResult.identical ? 'Identical JSON documents' : `${diffResult.counts.total} difference(s): +${diffResult.counts.added} -${diffResult.counts.removed} ~${diffResult.counts.changed}`);
    } else if (tool.slug === 'json-schema') {
      if (!schemaResult) setStatusText('Provide JSON data & JSON Schema or click Load Sample');
      else if (schemaResult.error) setStatusText(schemaResult.error);
      else setStatusText(schemaResult.valid ? `Schema Valid (${schemaResult.checkedNodes} nodes checked)` : `${schemaResult.errors.length} schema violation(s)`);
    } else if (tool.slug === 'json-to-csv') {
      if (!csvResult) setStatusText('Paste JSON array or object to convert to CSV');
      else if (csvResult.error) setStatusText(`Error: ${csvResult.error}`);
      else setStatusText(`Converted ${csvResult.rows.length} rows × ${csvResult.headers.length} columns`);
    } else if (tool.slug === 'json-validator') {
      if (!validatorResult) setStatusText('Paste JSON to validate syntax');
      else setStatusText(validatorResult.valid ? `Valid JSON · ${formatByteSize(validatorResult.metrics.byteSize)} · depth ${validatorResult.metrics.maxDepth}` : `Invalid JSON at line ${validatorResult.error?.line}, col ${validatorResult.error?.column}`);
    }
  }, [tool.slug, diffResult, schemaResult, csvResult, validatorResult, setStatusText]);

  const handleLoadSample = useCallback(() => {
    if (tool.slug === 'json-diff') {
      setInput(SAMPLE_LEFT);
      setSecondaryInput(SAMPLE_RIGHT);
    } else if (tool.slug === 'json-schema') {
      setInput(SAMPLE_SCHEMA_DATA);
      setSecondaryInput(SAMPLE_SCHEMA);
    } else if (tool.slug === 'json-to-csv') {
      setInput(SAMPLE_TO_CSV);
    } else {
      setInput(SAMPLE_SCHEMA_DATA);
    }
  }, [tool.slug]);

  const handleInferSchema = useCallback(() => {
    const inferred = inferJsonSchema(input, schemaDraft);
    if (!inferred.error) setSecondaryInput(inferred.schemaText);
  }, [input, schemaDraft]);

  const handleFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void readFileAsText(file).then((txt) => setInput(txt));
    e.target.value = '';
  }, []);

  const exportText = useMemo(() => {
    if (tool.slug === 'json-to-csv') return csvResult?.output ?? '';
    if (tool.slug === 'json-diff' && diffResult?.valid) return JSON.stringify(diffResult.items, null, 2);
    if (tool.slug === 'json-schema') return secondaryInput;
    if (tool.slug === 'json-validator' && validatorResult) return JSON.stringify(validatorResult, null, 2);
    return '';
  }, [tool.slug, csvResult, diffResult, secondaryInput, validatorResult]);

  const handleCopy = useCallback(async () => {
    if (!exportText) return;
    try {
      await navigator.clipboard.writeText(exportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  }, [exportText]);

  const handleDownload = useCallback(() => {
    if (!exportText) return;
    const isCsv = tool.slug === 'json-to-csv';
    const blob = new Blob([exportText], { type: isCsv ? 'text/csv' : 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tool.slug}.${isCsv ? 'csv' : 'json'}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [exportText, tool.slug]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input ref={fileRef} type="file" aria-label="Upload JSON file" accept=".json,.txt" className="sr-only" onChange={handleFile} />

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
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Upload JSON</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setInput('');
            setSecondaryInput('');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </button>

        {tool.slug === 'json-diff' && (
          <>
            <button
              type="button"
              onClick={() => {
                setInput(secondaryInput);
                setSecondaryInput(input);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Swap</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const l = formatJson(input, { indent: '2' });
                const r = formatJson(secondaryInput, { indent: '2' });
                if (!l.error) setInput(l.output);
                if (!r.error) setSecondaryInput(r.output);
              }}
              className="px-2.5 py-1.5 text-xs font-bold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Format Both
            </button>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={ignoreKeyOrder} onChange={(e) => setIgnoreKeyOrder(e.target.checked)} />
              <span>Ignore key order</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={ignoreArrayOrder} onChange={(e) => setIgnoreArrayOrder(e.target.checked)} />
              <span>Ignore array order</span>
            </label>
          </>
        )}

        {tool.slug === 'json-schema' && (
          <>
            <select aria-label="Schema draft" value={schemaDraft} onChange={(e) => setSchemaDraft(e.target.value as '2020-12' | 'draft-07')} className="jk-select py-1 text-xs">
              <option value="2020-12">Draft 2020-12</option>
              <option value="draft-07">Draft-07</option>
            </select>
            <button
              type="button"
              onClick={handleInferSchema}
              disabled={!input.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-lime)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Infer Schema from Data</span>
            </button>
          </>
        )}

        {tool.slug === 'json-to-csv' && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={flattenNested} onChange={(e) => setFlattenNested(e.target.checked)} />
              <span>Flatten nested</span>
            </label>
            {flattenNested && (
              <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                <span>Key sep:</span>
                <input type="text" aria-label="Flatten key separator" value={flatSep} onChange={(e) => setFlatSep(e.target.value || '.')} className="jk-input py-1 px-2 text-xs w-12 font-mono-jk text-center" />
              </label>
            )}
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Delimiter:</span>
              <select aria-label="CSV delimiter" value={csvDelim} onChange={(e) => setCsvDelim(e.target.value)} className="jk-select py-1 text-xs">
                <option value=",">Comma (,)</option>
                <option value={'\t'}>Tab (TSV)</option>
                <option value=";">Semicolon (;)</option>
                <option value="|">Pipe (|)</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Arrays:</span>
              <select aria-label="Array handling" value={arrayMode} onChange={(e) => setArrayMode(e.target.value as 'join' | 'json')} className="jk-select py-1 text-xs">
                <option value="join">Join with ;</option>
                <option value="json">JSON string</option>
              </select>
            </label>
          </>
        )}

        {tool.slug === 'json-validator' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={allowJsonc} onChange={(e) => setAllowJsonc(e.target.checked)} />
            <span>Allow JSONC (comments &amp; trailing commas)</span>
          </label>
        )}
      </div>

      {/* Status banners for Validator / Schema */}
      {tool.slug === 'json-validator' && validatorResult && (
        <div
          role="status"
          className={`p-3 jk-surface flex items-center gap-2.5 text-sm font-bold ${
            validatorResult.valid ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--accent-danger)] text-[#111111]'
          }`}
        >
          {validatorResult.valid ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
          <span>
            {validatorResult.valid
              ? `Valid JSON — Root ${validatorResult.metrics.rootType}, ${validatorResult.metrics.keyCount} keys, depth ${validatorResult.metrics.maxDepth}, ${formatByteSize(validatorResult.metrics.byteSize)}`
              : `Invalid JSON (Line ${validatorResult.error?.line}, Col ${validatorResult.error?.column}): ${validatorResult.error?.message}`}
          </span>
        </div>
      )}

      {tool.slug === 'json-schema' && schemaResult && (
        <div
          role="status"
          className={`p-3 jk-surface flex items-center gap-2.5 text-sm font-bold ${
            schemaResult.valid && !schemaResult.error ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--accent-danger)] text-[#111111]'
          }`}
        >
          {schemaResult.valid && !schemaResult.error ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
          <span>
            {schemaResult.error
              ? schemaResult.error
              : schemaResult.valid
                ? `Valid against JSON Schema (${schemaResult.checkedNodes} nodes validated)`
                : `Schema validation failed with ${schemaResult.errors.length} error(s)`}
          </span>
        </div>
      )}

      {/* Dual or Single Input Panes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            <label htmlFor="m61-input">
              {tool.slug === 'json-diff' ? 'Left JSON (Original)' : tool.slug === 'json-schema' ? 'JSON Data' : 'JSON Input'}
            </label>
          </div>
          <textarea
            id="m61-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder="Paste JSON here or click Load Sample..."
            className="flex-1 w-full min-h-[300px] p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-none focus:outline-none"
          />
        </div>

        {(tool.slug === 'json-diff' || tool.slug === 'json-schema') ? (
          <div className="jk-surface flex flex-col overflow-hidden">
            <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
              <label htmlFor="m61-secondary-input" className="font-mono-jk text-xs font-extrabold uppercase">
                {tool.slug === 'json-diff' ? 'Right JSON (Modified)' : 'JSON Schema'}
              </label>
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!exportText}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <textarea
              id="m61-secondary-input"
              value={secondaryInput}
              onChange={(e) => setSecondaryInput(e.target.value)}
              spellCheck={false}
              placeholder={tool.slug === 'json-diff' ? 'Paste modified JSON...' : 'Paste JSON Schema or click Infer Schema from Data...'}
              className="flex-1 w-full min-h-[300px] p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-none focus:outline-none"
            />
          </div>
        ) : (
          <div className="jk-surface flex flex-col overflow-hidden">
            <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
              <span className="font-mono-jk text-xs font-extrabold uppercase">
                {tool.slug === 'json-to-csv' ? 'CSV Output' : 'Validation Details'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  disabled={!exportText}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!exportText}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>
            <div data-testid="m61-output" className="flex-1 min-h-[300px] max-h-[480px] overflow-auto p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)]">
              {tool.slug === 'json-to-csv' ? (
                csvResult?.error ? (
                  <div className="text-[var(--danger-text)] font-bold">{csvResult.error}</div>
                ) : (
                  <pre className="whitespace-pre">{csvResult?.output || 'CSV output appears here automatically...'}</pre>
                )
              ) : validatorResult ? (
                validatorResult.valid ? (
                  <div className="space-y-2">
                    <div className="p-2.5 bg-[var(--accent-success)]/35 border border-[var(--line)] rounded font-bold">Syntax passes RFC 8259 JSON check.</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">Objects: <strong>{validatorResult.metrics.objectCount}</strong></div>
                      <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">Arrays: <strong>{validatorResult.metrics.arrayCount}</strong></div>
                      <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">Primitives: <strong>{validatorResult.metrics.primitiveCount}</strong></div>
                      <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">Lines: <strong>{validatorResult.metrics.lineCount}</strong></div>
                    </div>
                  </div>
                ) : (
                  <pre className="p-3 bg-[var(--accent-danger)]/25 border border-[var(--line)] rounded whitespace-pre-wrap">
                    {validatorResult.error?.snippet}
                    {'\n\n'}
                    {validatorResult.error?.message}
                  </pre>
                )
              ) : (
                <div className="text-[var(--ink-muted)]">Validation diagnostics appear here...</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Results panel for json-diff and json-schema */}
      {tool.slug === 'json-diff' && diffResult && (
        <div className="jk-surface overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <div className="flex items-center gap-2 font-mono-jk text-xs font-extrabold">
              <span>DIFF RESULT</span>
              {diffResult.valid && (
                <>
                  <span className="px-2 py-0.5 bg-[var(--accent-success)] text-[#111111] border border-[var(--line-strong)] rounded">+{diffResult.counts.added} added</span>
                  <span className="px-2 py-0.5 bg-[var(--accent-danger)] text-[#111111] border border-[var(--line-strong)] rounded">-{diffResult.counts.removed} removed</span>
                  <span className="px-2 py-0.5 bg-[var(--accent-primary)] text-[#111111] border border-[var(--line-strong)] rounded">~{diffResult.counts.changed} changed</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-1">
              {(['structural', 'unified'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDiffView(mode)}
                  className={`px-2.5 py-1 text-xs font-bold uppercase cursor-pointer ${diffView === mode ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'}`}
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
          <div data-testid="m61-output" className="p-3 max-h-[380px] overflow-auto font-mono-jk text-xs">
            {!diffResult.valid ? (
              <div className="text-[var(--danger-text)] font-bold">{diffResult.error}</div>
            ) : diffResult.identical ? (
              <div className="p-3 bg-[var(--accent-success)]/35 border border-[var(--line)] rounded font-bold">Documents are structurally identical.</div>
            ) : diffView === 'structural' ? (
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-[var(--bg-subtle)]">
                    <th className="p-2 text-start border border-[var(--line)]">Path</th>
                    <th className="p-2 text-start border border-[var(--line)]">Change</th>
                    <th className="p-2 text-start border border-[var(--line)]">Left</th>
                    <th className="p-2 text-start border border-[var(--line)]">Right</th>
                  </tr>
                </thead>
                <tbody>
                  {diffResult.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-2 border border-[var(--line)]/30 font-bold">{item.path}</td>
                      <td className="p-2 border border-[var(--line)]/30 uppercase font-bold">{item.kind}</td>
                      <td className="p-2 border border-[var(--line)]/30">{item.leftValue !== undefined ? JSON.stringify(item.leftValue) : '—'}</td>
                      <td className="p-2 border border-[var(--line)]/30">{item.rightValue !== undefined ? JSON.stringify(item.rightValue) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="space-y-0.5">
                {diffResult.unifiedLines.map((ln, idx) => (
                  <div
                    key={idx}
                    className={`px-2 whitespace-pre ${
                      ln.type === 'added'
                        ? 'bg-[var(--accent-success)]/45 text-[#111111]'
                        : ln.type === 'removed'
                          ? 'bg-[var(--accent-danger)]/40 text-[#111111]'
                          : ''
                    }`}
                  >
                    {ln.type === 'added' ? '+ ' : ln.type === 'removed' ? '- ' : '  '}
                    {ln.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tool.slug === 'json-schema' && schemaResult && !schemaResult.error && !schemaResult.valid && (
        <div data-testid="m61-output" className="jk-surface p-3 space-y-2 font-mono-jk text-xs">
          <div className="font-extrabold uppercase">Schema Errors</div>
          {schemaResult.errors.map((err, i) => (
            <div key={i} className="p-2 bg-[var(--accent-danger)]/25 border border-[var(--line)] rounded">
              <strong>{err.instancePath}</strong> [{err.keyword}]: {err.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
