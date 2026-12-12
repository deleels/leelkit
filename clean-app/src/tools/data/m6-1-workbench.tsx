import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { FileUp, Play, RotateCcw, Search } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  analyzeCsv,
  cleanCsv,
  csvToJson,
  formatByteSize,
  formatCsv,
  formatJson,
  inferJsonSchema,
  jsonToCsv,
  jsonToYaml,
  parseCsvData,
  readFileAsText,
  tokenizeJsonLine,
  unparseCsvData,
  validateCsv,
  validateJson,
  type JsonTokenType
} from '../../engines/csv-json-engine';
import { JsonTreeView } from './m6-1-json-tree';
import { WorkbenchInspector } from './m6-1-workbench-inspector';

type JsonTab = 'raw' | 'tree' | 'table' | 'schema' | 'yaml' | 'csv';
type CsvTab = 'raw' | 'table' | 'json' | 'schema' | 'profile';

const SAMPLE_JSON = `{
  "app": "LeelKit",
  "offline": true,
  "version": 1,
  "users": [
    { "id": 1, "name": "Ada Lovelace", "role": "engineer", "score": 98.5 },
    { "id": 2, "name": "Alan Turing", "role": "researcher", "score": 99.2 },
    { "id": 3, "name": "Grace Hopper", "role": "architect", "score": 97.8 }
  ],
  "meta": { "privacy": "local-only", "uploads": 0 }
}`;

const SAMPLE_CSV = `id,name,department,salary,active
1,Ada Lovelace,Engineering,145000,true
2,Alan Turing,Research,152000,true
3,Grace Hopper,Systems,160000,true
4,Linus Torvalds,Kernel,155000,true
5,Margaret Hamilton,Flight,158000,true`;

const JSON_TOKEN_COLORS: Record<JsonTokenType, string> = {
  plain: 'text-[var(--ink)]',
  key: 'text-[#1d4ed8] dark:text-[#7fd8ff] font-semibold',
  string: 'text-[#047857] dark:text-[#6ee7b7]',
  number: 'text-[#b45309] dark:text-[#ffd84d]',
  boolean: 'text-[#c2410c] dark:text-[#ffa94d] font-bold',
  null: 'text-[#6b7280] italic',
  punct: 'text-[var(--ink-muted)]'
};

export function WorkbenchM61({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const isCsvStudio = tool.slug === 'csv-studio';
  const { setStatusText } = useToolShell();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState<string>(() => (isCsvStudio ? SAMPLE_CSV : SAMPLE_JSON));
  const [jsonTab, setJsonTab] = useState<JsonTab>(() => (tool.slug === 'json-viewer' ? 'tree' : 'raw'));
  const [csvTab, setCsvTab] = useState<CsvTab>('table');
  const [rawHighlight, setRawHighlight] = useState(false);

  const [indentMode, setIndentMode] = useState<'2' | '4' | 'tab' | 'min'>('2');
  const [sortKeys, setSortKeys] = useState(false);
  const [trailingNewline, setTrailingNewline] = useState(false);
  const [schemaDraft, setSchemaDraft] = useState<'2020-12' | 'draft-07'>('2020-12');
  const [treeSearch, setTreeSearch] = useState('');

  const [csvDelimiter, setCsvDelimiter] = useState<string>('');
  const [csvHasHeader, setCsvHasHeader] = useState(true);
  const [csvQuoteAll, setCsvQuoteAll] = useState(false);
  const [csvTrimCells, setCsvTrimCells] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
    setRawHighlight(false);
    setTreeSearch('');
    if (tool.slug === 'csv-studio') {
      setInput(SAMPLE_CSV);
      setCsvTab('table');
    } else {
      setInput(SAMPLE_JSON);
      setJsonTab(tool.slug === 'json-viewer' ? 'tree' : 'raw');
    }
  }, [tool.slug]);

  useEffect(() => {
    if (!initialFile) return;
    let mounted = true;
    void readFileAsText(initialFile).then((text) => {
      if (!mounted) return;
      setInput(text);
      if (initialFile.name.toLowerCase().endsWith('.tsv')) setCsvDelimiter('\t');
      onClearInitialFile?.();
    });
    return () => {
      mounted = false;
    };
  }, [initialFile, onClearInitialFile]);

  const jsonCheck = useMemo(() => (isCsvStudio ? null : validateJson(input)), [isCsvStudio, input]);
  const jsonFormatted = useMemo(
    () => (isCsvStudio ? null : formatJson(input, { indent: indentMode, sortKeys, trailingNewline })),
    [isCsvStudio, input, indentMode, sortKeys, trailingNewline]
  );
  const jsonYaml = useMemo(() => (isCsvStudio ? null : jsonToYaml(input, { sortKeys })), [isCsvStudio, input, sortKeys]);
  const jsonCsv = useMemo(() => (isCsvStudio ? null : jsonToCsv(input, { flattenNested: true })), [isCsvStudio, input]);
  const jsonSchema = useMemo(
    () => (isCsvStudio ? null : inferJsonSchema(input, schemaDraft)),
    [isCsvStudio, input, schemaDraft]
  );

  const csvParsed = useMemo(
    () => (isCsvStudio ? parseCsvData(input, { delimiter: csvDelimiter || undefined, hasHeader: csvHasHeader }) : null),
    [isCsvStudio, input, csvDelimiter, csvHasHeader]
  );
  const csvCheck = useMemo(
    () => (isCsvStudio ? validateCsv(input, { delimiter: csvDelimiter || undefined, hasHeader: csvHasHeader }) : null),
    [isCsvStudio, input, csvDelimiter, csvHasHeader]
  );
  const csvProfile = useMemo(
    () => (isCsvStudio ? analyzeCsv(input, { delimiter: csvDelimiter || undefined, hasHeader: csvHasHeader }) : null),
    [isCsvStudio, input, csvDelimiter, csvHasHeader]
  );
  const csvJson = useMemo(
    () => (isCsvStudio ? csvToJson(input, { delimiter: csvDelimiter || undefined, hasHeader: csvHasHeader, parseTypes: true }) : null),
    [isCsvStudio, input, csvDelimiter, csvHasHeader]
  );
  const csvSchema = useMemo(
    () => (isCsvStudio && csvJson ? inferJsonSchema(csvJson.output, schemaDraft) : null),
    [isCsvStudio, csvJson, schemaDraft]
  );

  const statusLine = useMemo(() => {
    if (isCsvStudio && csvParsed && csvCheck) {
      return csvCheck.valid
        ? `Valid CSV · ${csvParsed.rowCount} rows × ${csvParsed.colCount} cols · ${formatByteSize(csvProfile?.byteSize ?? 0)}`
        : `${csvCheck.errors.length} CSV issue(s) · ${csvParsed.rowCount} rows`;
    }
    if (jsonCheck) {
      return jsonCheck.valid
        ? `Valid JSON · ${formatByteSize(jsonCheck.metrics.byteSize)}`
        : `Invalid JSON (Line ${jsonCheck.error?.line ?? 1}, Col ${jsonCheck.error?.column ?? 1})`;
    }
    return 'Ready';
  }, [isCsvStudio, csvParsed, csvCheck, csvProfile, jsonCheck]);

  useEffect(() => {
    setStatusText(statusLine);
  }, [statusLine, setStatusText]);

  const activeExport = useMemo(() => {
    if (isCsvStudio) {
      if (csvTab === 'json') return { text: csvJson?.output ?? '[]', ext: 'json', mime: 'application/json' };
      if (csvTab === 'schema') return { text: csvSchema?.schemaText ?? '{}', ext: 'schema.json', mime: 'application/json' };
      return { text: input, ext: csvParsed?.delimiter === '\t' ? 'tsv' : 'csv', mime: 'text/csv' };
    }
    if (jsonTab === 'yaml') return { text: jsonYaml?.output ?? '', ext: 'yaml', mime: 'application/yaml' };
    if (jsonTab === 'csv') return { text: jsonCsv?.output ?? '', ext: 'csv', mime: 'text/csv' };
    if (jsonTab === 'schema') return { text: jsonSchema?.schemaText ?? '', ext: 'schema.json', mime: 'application/json' };
    return { text: jsonFormatted?.output || input, ext: 'json', mime: 'application/json' };
  }, [isCsvStudio, csvTab, csvJson, csvSchema, csvParsed, input, jsonTab, jsonYaml, jsonCsv, jsonSchema, jsonFormatted]);

  const handleFileChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void readFileAsText(file).then((txt) => {
      setInput(txt);
      if (file.name.toLowerCase().endsWith('.tsv')) setCsvDelimiter('\t');
    });
    e.target.value = '';
  }, []);

  const handleCopy = useCallback(async () => {
    if (!activeExport.text) return;
    try {
      await navigator.clipboard.writeText(activeExport.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  }, [activeExport.text]);

  const handleDownload = useCallback(() => {
    if (!activeExport.text) return;
    const blob = new Blob([activeExport.text], { type: activeExport.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tool.slug}.${activeExport.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [activeExport, tool.slug]);

  const applyJsonFormat = useCallback(
    (overrideIndent?: '2' | '4' | 'tab' | 'min', overrideSort?: boolean) => {
      const nextIndent = overrideIndent ?? indentMode;
      const nextSort = overrideSort ?? sortKeys;
      const res = formatJson(input, { indent: nextIndent, sortKeys: nextSort, trailingNewline });
      if (!res.error) {
        setInput(res.output);
        if (overrideIndent) setIndentMode(overrideIndent);
        if (overrideSort !== undefined) setSortKeys(overrideSort);
      }
    },
    [input, indentMode, sortKeys, trailingNewline]
  );

  const applyCsvAction = useCallback(
    (kind: 'clean' | 'rfc' | 'align') => {
      if (kind === 'clean') {
        setInput(
          cleanCsv(input, {
            delimiter: csvDelimiter || undefined,
            hasHeader: csvHasHeader,
            trimCells: csvTrimCells,
            removeEmptyRows: true,
            quoteAll: csvQuoteAll
          }).output
        );
      } else if (kind === 'align') {
        setInput(formatCsv(input, { mode: 'align-table', delimiter: csvDelimiter || undefined }).output);
      } else if (csvParsed) {
        setInput(
          unparseCsvData(csvParsed.headers, csvParsed.rows, {
            delimiter: csvDelimiter || csvParsed.delimiter,
            quotes: csvQuoteAll,
            header: csvHasHeader
          })
        );
      }
    },
    [input, csvDelimiter, csvHasHeader, csvTrimCells, csvQuoteAll, csvParsed]
  );

  const rawLines = useMemo(() => (input ? input.split(/\r?\n/) : ['']), [input]);
  const jsonTableData = useMemo(() => {
    if (!jsonCheck?.valid) return { headers: [] as string[], rows: [] as string[][] };
    const csvRes = jsonToCsv(input, { flattenNested: true });
    return { headers: csvRes.headers, rows: csvRes.rows };
  }, [jsonCheck, input]);

  return (
    <div className="max-w-[1440px] mx-auto space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        aria-label="Open data file"
        accept={tool.accepts?.extensions?.join(',')}
        className="sr-only"
        onChange={handleFileChange}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_308px] gap-4 items-start">
        <div className="jk-surface flex flex-col overflow-hidden min-h-[540px]">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <div role="tablist" aria-label="Workbench view modes" className="flex flex-wrap items-center gap-1">
              {(isCsvStudio
                ? ([
                    { id: 'table', label: 'Table' },
                    { id: 'raw', label: 'Raw' },
                    { id: 'json', label: 'JSON' },
                    { id: 'schema', label: 'Schema' },
                    { id: 'profile', label: 'Profile' }
                  ] as Array<{ id: CsvTab; label: string }>)
                : ([
                    { id: 'raw', label: 'Raw' },
                    { id: 'tree', label: 'Tree' },
                    { id: 'table', label: 'Table' },
                    { id: 'schema', label: 'Schema' },
                    { id: 'yaml', label: 'YAML' },
                    { id: 'csv', label: 'CSV' }
                  ] as Array<{ id: JsonTab; label: string }>)
              ).map((tab) => {
                const active = isCsvStudio ? csvTab === tab.id : jsonTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => (isCsvStudio ? setCsvTab(tab.id as CsvTab) : setJsonTab(tab.id as JsonTab))}
                    className={`px-2.5 py-1 text-xs font-extrabold uppercase cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--ink)] text-[var(--surface)]'
                        : 'bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--accent-primary)] hover:text-[#111111]'
                    }`}
                    style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
                <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open</span>
              </button>
              <button type="button" onClick={() => setInput(isCsvStudio ? SAMPLE_CSV : SAMPLE_JSON)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-lavender)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sample</span>
              </button>
              <button type="button" onClick={() => setInput('')} disabled={!input} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-45" style={{ borderRadius: 'var(--radius-sm)' }}>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col min-h-[470px] max-h-[640px] bg-[var(--surface)] overflow-hidden">
            {((!isCsvStudio && jsonTab === 'raw') || (isCsvStudio && csvTab === 'raw')) && (
              <div className="flex-1 flex flex-col overflow-hidden">
                {!isCsvStudio && (
                  <div className="px-3 py-1.5 bg-[var(--bg-subtle)]/60 flex items-center justify-between gap-2 text-[11px] font-mono-jk" style={{ borderBlockEnd: '1px solid var(--bg-subtle)' }}>
                    <span>{jsonCheck?.valid ? 'Syntax valid' : jsonCheck?.error ? `Error L${jsonCheck.error.line}:${jsonCheck.error.column} — ${jsonCheck.error.message}` : ''}</span>
                    <button type="button" onClick={() => setRawHighlight((v) => !v)} className="px-2 py-0.5 font-bold bg-[var(--surface)] border border-[var(--line)] rounded cursor-pointer">
                      {rawHighlight ? 'Edit Text' : 'Syntax View'}
                    </button>
                  </div>
                )}

                {!isCsvStudio && rawHighlight && jsonFormatted && !jsonFormatted.error ? (
                  <div data-testid="m61-output" className="flex-1 overflow-auto p-2 font-mono-jk text-xs leading-6">
                    {jsonFormatted.output.split('\n').map((line, i) => (
                      <div key={i} className="flex px-1 hover:bg-[var(--bg-subtle)]/50">
                        <span className="select-none w-10 pe-3 text-end text-[var(--ink-muted)] shrink-0">{i + 1}</span>
                        <span className="whitespace-pre-wrap break-all flex-1">
                          {tokenizeJsonLine(line).map((tok, j) => (
                            <span key={j} className={JSON_TOKEN_COLORS[tok.type]}>{tok.text}</span>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-1 overflow-auto">
                    <div aria-hidden="true" className="select-none py-3 px-2.5 text-end font-mono-jk text-xs leading-6 text-[var(--ink-muted)] bg-[var(--bg-subtle)] shrink-0" style={{ borderInlineEnd: '1px solid var(--bg-subtle)' }}>
                      {rawLines.map((_, i) => (<div key={i}>{i + 1}</div>))}
                    </div>
                    <textarea
                      id="m61-input"
                      aria-label={isCsvStudio ? 'CSV editor input' : 'JSON editor input'}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      spellCheck={false}
                      placeholder={isCsvStudio ? 'Paste CSV or TSV data...' : 'Paste JSON payload...'}
                      className="flex-1 w-full min-h-[440px] p-3 font-mono-jk text-xs leading-6 bg-transparent text-[var(--ink)] resize-none focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}

            {!isCsvStudio && jsonTab === 'tree' && (
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="px-3 py-2 bg-[var(--surface)] flex items-center gap-2" style={{ borderBlockEnd: '1px solid var(--bg-subtle)' }}>
                  <Search className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                  <input type="search" aria-label="Filter JSON tree" value={treeSearch} onChange={(e) => setTreeSearch(e.target.value)} placeholder="Filter keys or values..." className="jk-input py-1 px-2 text-xs font-mono-jk" />
                </div>
                {jsonCheck?.valid ? (
                  <div data-testid="m61-output" className="flex-1 overflow-hidden flex flex-col">
                    <JsonTreeView data={jsonCheck.value} searchQuery={treeSearch} />
                  </div>
                ) : (
                  <div className="p-4 m-4 bg-[var(--accent-danger)] text-[#111111] jk-surface text-xs font-bold">
                    Fix JSON syntax error to inspect tree: {jsonCheck?.error?.message}
                  </div>
                )}
              </div>
            )}

            {((!isCsvStudio && jsonTab === 'table') || (isCsvStudio && csvTab === 'table')) && (
              <div data-testid="m61-output" className="flex-1 overflow-auto p-3">
                {(() => {
                  const headers = isCsvStudio ? (csvParsed?.headers ?? []) : jsonTableData.headers;
                  const rows = isCsvStudio ? (csvParsed?.rows ?? []) : jsonTableData.rows;
                  if (headers.length === 0) return <div className="text-xs text-[var(--ink-muted)] p-4">No tabular rows detected yet.</div>;
                  return (
                    <table className="w-full border-collapse font-mono-jk text-xs">
                      <thead>
                        <tr className="bg-[var(--bg-subtle)]">
                          <th className="p-2 text-start border border-[var(--line)] text-[var(--ink-muted)] w-10">#</th>
                          {headers.map((h, i) => (<th key={i} className="p-2 text-start border border-[var(--line)] font-extrabold whitespace-nowrap">{h}</th>))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice(0, 250).map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[var(--bg-subtle)]/50">
                            <td className="p-2 border border-[var(--line)]/30 text-[var(--ink-muted)]">{rIdx + 1}</td>
                            {headers.map((_, cIdx) => (<td key={cIdx} className="p-2 border border-[var(--line)]/30 whitespace-nowrap max-w-[280px] truncate">{row[cIdx] ?? ''}</td>))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            )}

            {((!isCsvStudio && jsonTab === 'schema') || (isCsvStudio && csvTab === 'schema')) && (
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center gap-2 text-xs" style={{ borderBlockEnd: 'var(--border)' }}>
                  <span className="font-bold uppercase">Inferred JSON Schema</span>
                  <select aria-label="JSON Schema draft" value={schemaDraft} onChange={(e) => setSchemaDraft(e.target.value as '2020-12' | 'draft-07')} className="jk-select py-0.5 text-xs ms-auto">
                    <option value="2020-12">Draft 2020-12</option>
                    <option value="draft-07">Draft-07</option>
                  </select>
                </div>
                <pre data-testid="m61-output" className="flex-1 overflow-auto p-3 font-mono-jk text-xs leading-6 whitespace-pre">
                  {isCsvStudio ? (csvSchema?.schemaText || csvSchema?.error) : (jsonSchema?.schemaText || jsonSchema?.error)}
                </pre>
              </div>
            )}

            {!isCsvStudio && jsonTab === 'yaml' && (
              <pre data-testid="m61-output" className="flex-1 overflow-auto p-3 font-mono-jk text-xs leading-6 whitespace-pre">
                {jsonYaml?.error ? `Error: ${jsonYaml.error}` : jsonYaml?.output}
              </pre>
            )}
            {!isCsvStudio && jsonTab === 'csv' && (
              <pre data-testid="m61-output" className="flex-1 overflow-auto p-3 font-mono-jk text-xs leading-6 whitespace-pre">
                {jsonCsv?.error ? `Error: ${jsonCsv.error}` : jsonCsv?.output}
              </pre>
            )}
            {isCsvStudio && csvTab === 'json' && (
              <pre data-testid="m61-output" className="flex-1 overflow-auto p-3 font-mono-jk text-xs leading-6 whitespace-pre">
                {csvJson?.output}
              </pre>
            )}
            {isCsvStudio && csvTab === 'profile' && csvProfile && (
              <div data-testid="m61-output" className="flex-1 overflow-auto p-3">
                <table className="w-full border-collapse font-mono-jk text-xs">
                  <thead>
                    <tr className="bg-[var(--bg-subtle)]">
                      <th className="p-2 text-start border border-[var(--line)]">Column</th>
                      <th className="p-2 text-start border border-[var(--line)]">Type</th>
                      <th className="p-2 text-end border border-[var(--line)]">Non-Null</th>
                      <th className="p-2 text-end border border-[var(--line)]">Unique</th>
                      <th className="p-2 text-start border border-[var(--line)]">Range / Mean</th>
                    </tr>
                  </thead>
                  <tbody>
                    {csvProfile.columns.map((col) => (
                      <tr key={col.index}>
                        <td className="p-2 border border-[var(--line)]/30 font-bold">{col.name}</td>
                        <td className="p-2 border border-[var(--line)]/30"><span className="px-1.5 py-0.5 bg-[var(--accent-info)] text-[#111111] font-bold rounded">{col.inferredType}</span></td>
                        <td className="p-2 border border-[var(--line)]/30 text-end">{col.nonNullCount} ({(100 - col.nullPct).toFixed(0)}%)</td>
                        <td className="p-2 border border-[var(--line)]/30 text-end">{col.uniqueCount}</td>
                        <td className="p-2 border border-[var(--line)]/30">
                          {col.numericMean !== undefined ? `${col.numericMin} .. ${col.numericMax} (μ=${col.numericMean.toFixed(2)})` : `len ${col.minLength}..${col.maxLength}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <WorkbenchInspector
          isCsvStudio={isCsvStudio}
          jsonCheck={jsonCheck}
          csvParsed={csvParsed}
          csvCheck={csvCheck}
          csvProfile={csvProfile}
          indentMode={indentMode}
          sortKeys={sortKeys}
          trailingNewline={trailingNewline}
          csvDelimiter={csvDelimiter}
          csvHasHeader={csvHasHeader}
          csvQuoteAll={csvQuoteAll}
          csvTrimCells={csvTrimCells}
          copied={copied}
          canExport={Boolean(activeExport.text)}
          onApplyJsonFormat={applyJsonFormat}
          onSetSortKeys={setSortKeys}
          onSetTrailingNewline={setTrailingNewline}
          onSetCsvDelimiter={setCsvDelimiter}
          onSetCsvHasHeader={setCsvHasHeader}
          onSetCsvQuoteAll={setCsvQuoteAll}
          onSetCsvTrimCells={setCsvTrimCells}
          onApplyCsvAction={applyCsvAction}
          onCopy={() => void handleCopy()}
          onDownload={handleDownload}
        />
      </div>
    </div>
  );
}
