import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, Download, FileUp, Play, RotateCcw } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  analyzeCsv,
  convertCsvDelimiter,
  csvToJson,
  csvToTsv,
  encodeDelimiterLabel,
  formatByteSize,
  formatCsv,
  parseCsvData,
  readFileAsText,
  tsvToCsv,
  validateCsv
} from '../../engines/csv-json-engine';

const SAMPLE_CSV = `id,name,email,department,salary,joined
1,Ada Lovelace,ada@example.com,Engineering,145000,2021-03-14
2,Alan Turing,alan@example.com,Research,152000,2020-07-01
3,Grace Hopper,grace@example.com,Systems,160000,2019-11-20
4,Linus Torvalds,linus@example.com,Kernel,155000,2022-01-10
5,Margaret Hamilton,,Flight,158000,2021-08-05`;

const SAMPLE_TSV = `id\tname\tdepartment\tsalary
1\tAda Lovelace\tEngineering\t145000
2\tAlan Turing\tResearch\t152000
3\tGrace Hopper\tSystems\t160000`;

export function CsvInspectTools({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState('');
  const [copied, setCopied] = useState(false);

  // Delimiter / format / conversion options
  const [fromDelim, setFromDelim] = useState('');
  const [toDelim, setToDelim] = useState(() => (tool.slug === 'csv-to-tsv' ? '\\t' : tool.slug === 'tsv-to-csv' ? ',' : ';'));
  const [quoteAll, setQuoteAll] = useState(false);
  const [hasHeader, setHasHeader] = useState(true);
  const [requireUniqueHeaders, setRequireUniqueHeaders] = useState(true);
  const [allowEmptyCells, setAllowEmptyCells] = useState(true);

  const [jsonFormat, setJsonFormat] = useState<'array-of-objects' | '2d-array' | 'keyed-object' | 'ndjson'>('array-of-objects');
  const [jsonKeyCol, setJsonKeyCol] = useState('');
  const [jsonParseTypes, setJsonParseTypes] = useState(true);
  const [jsonIndent, setJsonIndent] = useState<number>(2);

  const [fmtMode, setFmtMode] = useState<'rfc4180' | 'align-table' | 'quote-all' | 'minimal'>('align-table');
  const [fmtPad, setFmtPad] = useState(2);

  useEffect(() => {
    setInput('');
    setCopied(false);
    setFromDelim('');
    if (tool.slug === 'csv-to-tsv') setToDelim('\\t');
    else if (tool.slug === 'tsv-to-csv') setToDelim(',');
    else setToDelim(';');
  }, [tool.slug]);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileAsText(initialFile).then((txt) => {
      if (!active) return;
      setInput(txt);
      if (initialFile.name.toLowerCase().endsWith('.tsv')) setFromDelim('\t');
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const parsedHeaders = useMemo(
    () => parseCsvData(input, { delimiter: fromDelim || undefined, hasHeader }).headers,
    [input, fromDelim, hasHeader]
  );

  const analysis = useMemo(
    () => (tool.slug === 'csv-analyzer' && input.trim() ? analyzeCsv(input, { delimiter: fromDelim || undefined, hasHeader }) : null),
    [tool.slug, input, fromDelim, hasHeader]
  );

  const validation = useMemo(
    () =>
      tool.slug === 'csv-validator' && input.trim()
        ? validateCsv(input, { delimiter: fromDelim || undefined, hasHeader, requireUniqueHeaders, allowEmptyCells })
        : null,
    [tool.slug, input, fromDelim, hasHeader, requireUniqueHeaders, allowEmptyCells]
  );

  const transformed = useMemo(() => {
    if (!input.trim()) return { output: '', ext: 'txt', mime: 'text/plain', status: 'Paste CSV/TSV or click Load Sample' };
    switch (tool.slug) {
      case 'csv-analyzer':
        return {
          output: analysis ? JSON.stringify(analysis, null, 2) : '',
          ext: 'json',
          mime: 'application/json',
          status: analysis ? `${analysis.rowCount} rows × ${analysis.colCount} cols · ${analysis.completenessPct.toFixed(1)}% complete` : 'Ready'
        };
      case 'csv-validator':
        return {
          output: validation ? JSON.stringify(validation, null, 2) : '',
          ext: 'json',
          mime: 'application/json',
          status: validation
            ? validation.valid
              ? `Valid CSV · ${validation.summary.rowCount} rows × ${validation.summary.colCount} cols`
              : `${validation.errors.length} error(s) found`
            : 'Ready'
        };
      case 'csv-to-json': {
        const res = csvToJson(input, {
          delimiter: fromDelim || undefined,
          hasHeader,
          format: jsonFormat,
          keyColumn: jsonKeyCol || parsedHeaders[0],
          parseTypes: jsonParseTypes,
          indent: jsonIndent
        });
        return {
          output: res.output,
          ext: jsonFormat === 'ndjson' ? 'ndjson' : 'json',
          mime: 'application/json',
          status: `Converted ${res.recordCount} row(s) to JSON`
        };
      }
      case 'csv-to-tsv': {
        const res = csvToTsv(input, { fromDelimiter: fromDelim || undefined, quoteAll });
        return {
          output: res.output,
          ext: 'tsv',
          mime: 'text/tab-separated-values',
          status: `Converted ${res.rowCount} row(s) to TSV`
        };
      }
      case 'tsv-to-csv': {
        const res = tsvToCsv(input, { toDelimiter: toDelim || ',', quoteAll });
        return {
          output: res.output,
          ext: 'csv',
          mime: 'text/csv',
          status: `Converted ${res.rowCount} row(s) to CSV`
        };
      }
      case 'csv-delimiter-converter': {
        const res = convertCsvDelimiter(input, {
          fromDelimiter: fromDelim || undefined,
          toDelimiter: toDelim || ';',
          quoteAll,
          hasHeader
        });
        return {
          output: res.output,
          ext: res.toDelimiter === '\t' ? 'tsv' : 'csv',
          mime: 'text/csv',
          status: `${encodeDelimiterLabel(res.fromDelimiter)} → ${encodeDelimiterLabel(res.toDelimiter)} (${res.rowCount} rows)`
        };
      }
      case 'csv-formatter': {
        const res = formatCsv(input, { mode: fmtMode, delimiter: fromDelim || undefined, padding: fmtPad });
        return {
          output: res.output,
          ext: 'csv',
          mime: 'text/csv',
          status: `Formatted ${res.rowCount} rows × ${res.colCount} cols`
        };
      }
      default:
        return { output: '', ext: 'txt', mime: 'text/plain', status: 'Ready' };
    }
  }, [
    tool.slug,
    input,
    analysis,
    validation,
    fromDelim,
    toDelim,
    quoteAll,
    hasHeader,
    jsonFormat,
    jsonKeyCol,
    jsonParseTypes,
    jsonIndent,
    parsedHeaders,
    fmtMode,
    fmtPad
  ]);

  useEffect(() => {
    setStatusText(transformed.status);
  }, [transformed.status, setStatusText]);

  const handleFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void readFileAsText(file).then((txt) => {
      setInput(txt);
      if (file.name.toLowerCase().endsWith('.tsv')) setFromDelim('\t');
    });
    e.target.value = '';
  }, []);

  const handleCopy = useCallback(async () => {
    if (!transformed.output) return;
    try {
      await navigator.clipboard.writeText(transformed.output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  }, [transformed.output]);

  const handleDownload = useCallback(() => {
    if (!transformed.output) return;
    const blob = new Blob([transformed.output], { type: transformed.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tool.slug}.${transformed.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [transformed, tool.slug]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input ref={fileRef} type="file" aria-label="Upload CSV or TSV file" accept=".csv,.tsv,.txt" className="sr-only" onChange={handleFile} />

      {/* Controls Bar */}
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setInput(tool.slug === 'tsv-to-csv' ? SAMPLE_TSV : SAMPLE_CSV)}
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

        {tool.slug !== 'tsv-to-csv' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Input Delim:</span>
            <select aria-label="Input delimiter" value={fromDelim} onChange={(e) => setFromDelim(e.target.value)} className="jk-select py-1 text-xs">
              <option value="">Auto-detect</option>
              <option value=",">Comma (,)</option>
              <option value={'\t'}>Tab (TSV)</option>
              <option value=";">Semicolon (;)</option>
              <option value="|">Pipe (|)</option>
            </select>
          </label>
        )}

        {tool.slug === 'csv-delimiter-converter' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Target Delim:</span>
            <select aria-label="Target delimiter" value={toDelim} onChange={(e) => setToDelim(e.target.value)} className="jk-select py-1 text-xs">
              <option value=",">Comma (,)</option>
              <option value={'\\t'}>Tab (\t)</option>
              <option value=";">Semicolon (;)</option>
              <option value="|">Pipe (|)</option>
              <option value=":">Colon (:)</option>
            </select>
          </label>
        )}

        {(tool.slug === 'csv-delimiter-converter' || tool.slug === 'csv-to-tsv' || tool.slug === 'tsv-to-csv') && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={quoteAll} onChange={(e) => setQuoteAll(e.target.checked)} />
            <span>Quote all cells</span>
          </label>
        )}

        {tool.slug === 'csv-to-json' && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Shape:</span>
              <select
                aria-label="JSON output shape"
                value={jsonFormat}
                onChange={(e) => setJsonFormat(e.target.value as 'array-of-objects' | '2d-array' | 'keyed-object' | 'ndjson')}
                className="jk-select py-1 text-xs"
              >
                <option value="array-of-objects">Array of Objects</option>
                <option value="2d-array">2D Array</option>
                <option value="keyed-object">Keyed Object</option>
                <option value="ndjson">NDJSON (JSON Lines)</option>
              </select>
            </label>
            {jsonFormat === 'keyed-object' && parsedHeaders.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                <span>Key:</span>
                <select aria-label="Key column" value={jsonKeyCol || parsedHeaders[0]} onChange={(e) => setJsonKeyCol(e.target.value)} className="jk-select py-1 text-xs">
                  {parsedHeaders.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Indent:</span>
              <select aria-label="JSON indent" value={String(jsonIndent)} onChange={(e) => setJsonIndent(Number(e.target.value))} className="jk-select py-1 text-xs">
                <option value="2">2 spaces</option>
                <option value="4">4 spaces</option>
                <option value="0">Minify</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={jsonParseTypes} onChange={(e) => setJsonParseTypes(e.target.checked)} />
              <span>Parse numbers &amp; booleans</span>
            </label>
          </>
        )}

        {tool.slug === 'csv-formatter' && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Style:</span>
              <select aria-label="CSV format style" value={fmtMode} onChange={(e) => setFmtMode(e.target.value as 'rfc4180' | 'align-table' | 'quote-all' | 'minimal')} className="jk-select py-1 text-xs">
                <option value="align-table">Aligned Table</option>
                <option value="rfc4180">RFC 4180 Standard</option>
                <option value="quote-all">Quote All Fields</option>
              </select>
            </label>
            {fmtMode === 'align-table' && (
              <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                <span>Padding:</span>
                <input type="number" min={1} max={6} value={fmtPad} onChange={(e) => setFmtPad(Number(e.target.value) || 2)} className="jk-input py-1 px-2 text-xs w-14" />
              </label>
            )}
          </>
        )}

        {tool.slug === 'csv-validator' && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} />
              <span>First row header</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={requireUniqueHeaders} onChange={(e) => setRequireUniqueHeaders(e.target.checked)} />
              <span>Unique headers</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={allowEmptyCells} onChange={(e) => setAllowEmptyCells(e.target.checked)} />
              <span>Allow empty cells</span>
            </label>
          </>
        )}
      </div>

      {/* Validation Status Banner */}
      {tool.slug === 'csv-validator' && validation && (
        <div
          role="status"
          className={`p-3 jk-surface flex items-center gap-2.5 text-sm font-bold ${
            validation.valid ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--accent-danger)] text-[#111111]'
          }`}
        >
          {validation.valid ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
          <span>
            {validation.valid
              ? `Valid CSV — ${validation.summary.rowCount} rows × ${validation.summary.colCount} columns (${encodeDelimiterLabel(validation.summary.delimiter)})`
              : `Invalid CSV — ${validation.errors.length} error(s), ${validation.warnings.length} warning(s)`}
          </span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <label htmlFor="m61-input" className="font-mono-jk text-xs font-extrabold uppercase">
              {tool.slug === 'tsv-to-csv' ? 'TSV Input' : 'CSV / TSV Input'}
            </label>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{formatByteSize(input.length)}</span>
          </div>
          <textarea
            id="m61-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder="Paste CSV or TSV data, or click Load Sample..."
            className="flex-1 w-full min-h-[360px] p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-none focus:outline-none"
          />
        </div>

        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">
              {tool.slug === 'csv-analyzer' ? 'Column Analysis' : tool.slug === 'csv-validator' ? 'Validation Diagnostics' : 'Output'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!transformed.output}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!transformed.output}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <div data-testid="m61-output" className="flex-1 min-h-[360px] max-h-[540px] overflow-auto bg-[var(--surface)]">
            {tool.slug === 'csv-analyzer' ? (
              analysis ? (
                <div className="p-3 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-jk text-xs">
                    <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded"><div className="text-[10px] text-[var(--ink-muted)]">ROWS</div><div className="font-extrabold">{analysis.rowCount}</div></div>
                    <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded"><div className="text-[10px] text-[var(--ink-muted)]">COLS</div><div className="font-extrabold">{analysis.colCount}</div></div>
                    <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded"><div className="text-[10px] text-[var(--ink-muted)]">COMPLETE</div><div className="font-extrabold">{analysis.completenessPct.toFixed(1)}%</div></div>
                    <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded"><div className="text-[10px] text-[var(--ink-muted)]">DUP ROWS</div><div className="font-extrabold">{analysis.duplicateRowCount}</div></div>
                  </div>
                  <table className="w-full border-collapse font-mono-jk text-xs">
                    <thead>
                      <tr className="bg-[var(--bg-subtle)]">
                        <th className="p-2 text-start border border-[var(--line)]">Column</th>
                        <th className="p-2 text-start border border-[var(--line)]">Type</th>
                        <th className="p-2 text-end border border-[var(--line)]">Nulls</th>
                        <th className="p-2 text-end border border-[var(--line)]">Unique</th>
                        <th className="p-2 text-start border border-[var(--line)]">Stats / Top</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.columns.map((c) => (
                        <tr key={c.index}>
                          <td className="p-2 border border-[var(--line)]/30 font-bold">{c.name}</td>
                          <td className="p-2 border border-[var(--line)]/30"><span className="px-1.5 py-0.5 bg-[var(--accent-lime)] text-[#111111] rounded font-bold">{c.inferredType}</span></td>
                          <td className="p-2 border border-[var(--line)]/30 text-end">{c.nullCount} ({c.nullPct.toFixed(0)}%)</td>
                          <td className="p-2 border border-[var(--line)]/30 text-end">{c.uniqueCount}</td>
                          <td className="p-2 border border-[var(--line)]/30">
                            {c.numericMean !== undefined
                              ? `min ${c.numericMin}, max ${c.numericMax}, μ=${c.numericMean.toFixed(2)}`
                              : c.topValues.slice(0, 2).map((tv) => `${tv.value} (${tv.count})`).join(', ') || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 text-xs text-[var(--ink-muted)]">Paste CSV data to inspect columns...</div>
              )
            ) : tool.slug === 'csv-validator' ? (
              validation ? (
                <div className="p-3 space-y-2 font-mono-jk text-xs">
                  {validation.errors.length === 0 && validation.warnings.length === 0 && (
                    <div className="p-3 bg-[var(--accent-success)]/40 border border-[var(--line)] rounded font-bold">
                      No structural or RFC 4180 errors detected.
                    </div>
                  )}
                  {validation.errors.map((err, i) => (
                    <div key={`e-${i}`} className="p-2.5 bg-[var(--accent-danger)]/30 border border-[var(--line)] rounded">
                      <span className="font-extrabold uppercase">Error</span>
                      {err.row ? ` [Row ${err.row}]` : ''}: {err.message}
                    </div>
                  ))}
                  {validation.warnings.map((warn, i) => (
                    <div key={`w-${i}`} className="p-2.5 bg-[var(--accent-primary)]/40 border border-[var(--line)] rounded">
                      <span className="font-extrabold uppercase">Warning</span>
                      {warn.row ? ` [Row ${warn.row}]` : ''}: {warn.message}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-xs text-[var(--ink-muted)]">Paste CSV data to validate...</div>
              )
            ) : (
              <pre className="p-3 font-mono-jk text-xs leading-6 whitespace-pre">{transformed.output || 'Output appears here automatically...'}</pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
