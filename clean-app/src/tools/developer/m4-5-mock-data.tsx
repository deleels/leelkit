import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  MOCK_FIELD_TYPE_LABELS,
  MOCK_PRESETS,
  formatMockDatasetAsCsv,
  formatMockDatasetAsJson,
  formatMockDatasetAsSql,
  generateMockDataset,
  type MockFieldSchema,
  type MockFieldType
} from '../../engines/playground-mock';
import { copyTextSafe, downloadTextFile } from './m4-5-shared';

export type MockDataSlug = 'mock-data-generator' | 'mock-json' | 'mock-csv';

export function MockDataWorkspace({ toolId }: { toolId: MockDataSlug }) {
  const { setStatusText } = useToolShell();
  const defaultFormat = toolId === 'mock-csv' ? 'csv' : 'json';

  const [fields, setFields] = useState<MockFieldSchema[]>(() =>
    MOCK_PRESETS[0].fields.map((f) => ({ ...f }))
  );
  const [rowCount, setRowCount] = useState(25);
  const [seed, setSeed] = useState('leelkit-42');
  const [nonce, setNonce] = useState(0);
  const [outputFormat, setOutputFormat] = useState<'json' | 'csv' | 'sql'>(defaultFormat);
  const [jsonPretty, setJsonPretty] = useState(true);
  const [jsonWrapper, setJsonWrapper] = useState('');
  const [csvDelimiter, setCsvDelimiter] = useState(',');
  const [csvHeader, setCsvHeader] = useState(true);
  const [csvQuoteAll, setCsvQuoteAll] = useState(false);
  const [viewMode, setViewMode] = useState<'raw' | 'table'>('raw');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOutputFormat(toolId === 'mock-csv' ? 'csv' : 'json');
    setCopied(false);
  }, [toolId]);

  const dataset = useMemo(() => {
    const effectiveSeed = seed.trim() ? `${seed.trim()}${nonce > 0 ? `-${nonce}` : ''}` : undefined;
    return generateMockDataset({ fields, count: rowCount, seed: effectiveSeed });
  }, [fields, rowCount, seed, nonce]);

  const outputText = useMemo(() => {
    if (outputFormat === 'csv') {
      return formatMockDatasetAsCsv(dataset.rows, dataset.columns, {
        delimiter: csvDelimiter,
        includeHeader: csvHeader,
        quoteAll: csvQuoteAll
      });
    }
    if (outputFormat === 'sql') {
      return formatMockDatasetAsSql(dataset.rows, dataset.columns, 'mock_records');
    }
    return formatMockDatasetAsJson(dataset.rows, {
      pretty: jsonPretty,
      indent: 2,
      wrapperKey: jsonWrapper
    });
  }, [dataset, outputFormat, csvDelimiter, csvHeader, csvQuoteAll, jsonPretty, jsonWrapper]);

  useEffect(() => {
    setStatusText(`Generated ${dataset.rows.length} rows × ${dataset.columns.length} fields (${outputFormat.toUpperCase()})`);
  }, [dataset.rows.length, dataset.columns.length, outputFormat, setStatusText]);

  const updateField = (id: string, patch: Partial<MockFieldSchema>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const addField = () => {
    setFields((prev) => [
      ...prev,
      { id: `f-${Date.now()}-${prev.length}`, name: `field_${prev.length + 1}`, type: 'lorem' }
    ]);
  };

  const removeField = (id: string) => {
    setFields((prev) => (prev.length > 1 ? prev.filter((f) => f.id !== id) : prev));
  };

  const handleDownloadJson = () => {
    const json = formatMockDatasetAsJson(dataset.rows, { pretty: jsonPretty, indent: 2, wrapperKey: jsonWrapper });
    downloadTextFile(json, `${toolId}.json`, 'application/json');
  };

  const handleDownloadCsv = () => {
    const csv = formatMockDatasetAsCsv(dataset.rows, dataset.columns, {
      delimiter: csvDelimiter,
      includeHeader: csvHeader,
      quoteAll: csvQuoteAll
    });
    downloadTextFile(csv, `${toolId}.csv`, 'text/csv');
  };

  const handleDownloadActive = () => {
    if (outputFormat === 'csv') handleDownloadCsv();
    else if (outputFormat === 'sql') downloadTextFile(outputText, `${toolId}.sql`, 'application/sql');
    else handleDownloadJson();
  };

  const handleCopy = async () => {
    if (await copyTextSafe(outputText)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {MOCK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setFields(preset.fields.map((f) => ({ ...f })))}
              className="px-2.5 py-1 text-xs font-bold bg-[var(--accent-lavender)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold ms-1">
          <span>Rows:</span>
          <input
            type="number"
            aria-label="Row count"
            min={1}
            max={5000}
            value={rowCount}
            onChange={(e) => setRowCount(Math.max(1, Math.min(5000, Number(e.target.value) || 1)))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Seed:</span>
          <input
            type="text"
            aria-label="Random seed"
            value={seed}
            placeholder="Random"
            onChange={(e) => {
              setSeed(e.target.value);
              setNonce(0);
            }}
            className="jk-input py-1 px-2 text-xs w-28 font-mono-jk"
          />
        </label>

        <button
          type="button"
          onClick={() => setNonce((n) => n + 1)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Regenerate</span>
        </button>

        <div className="ms-auto flex items-center gap-1.5">
          {(['json', 'csv', 'sql'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setOutputFormat(fmt)}
              className={`px-2.5 py-1 text-xs font-mono-jk font-extrabold uppercase cursor-pointer ${
                outputFormat === fmt ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'
              }`}
              style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)' }}
            >
              {fmt}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">Schema Columns ({fields.length})</span>
            <button
              type="button"
              onClick={addField}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Field</span>
            </button>
          </div>

          <div className="p-3 space-y-2 max-h-[420px] overflow-auto">
            {fields.map((field) => (
              <div key={field.id} className="p-2 rounded border border-[var(--line)]/30 bg-[var(--bg-subtle)]/40 space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label="Field name"
                    value={field.name}
                    onChange={(e) => updateField(field.id, { name: e.target.value })}
                    className="jk-input py-1 px-2 text-xs font-mono-jk flex-1"
                  />
                  <select
                    aria-label="Field type"
                    value={field.type}
                    onChange={(e) => updateField(field.id, { type: e.target.value as MockFieldType })}
                    className="jk-select py-1 text-xs flex-1"
                  >
                    {Object.entries(MOCK_FIELD_TYPE_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>{label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove ${field.name}`}
                    onClick={() => removeField(field.id)}
                    className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {field.type === 'enum' && (
                  <input
                    type="text"
                    aria-label="Enum options"
                    value={field.options ?? ''}
                    placeholder="alpha, beta, gamma"
                    onChange={(e) => updateField(field.id, { options: e.target.value })}
                    className="jk-input py-1 px-2 text-[11px] font-mono-jk"
                  />
                )}

                {(field.type === 'integer' || field.type === 'float' || field.type === 'price') && (
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span>Min:</span>
                    <input
                      type="number"
                      value={field.min ?? 0}
                      onChange={(e) => updateField(field.id, { min: Number(e.target.value) })}
                      className="jk-input py-0.5 px-1.5 text-[11px] w-20 font-mono-jk"
                    />
                    <span>Max:</span>
                    <input
                      type="number"
                      value={field.max ?? 1000}
                      onChange={(e) => updateField(field.id, { max: Number(e.target.value) })}
                      className="jk-input py-0.5 px-1.5 text-[11px] w-20 font-mono-jk"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-3 bg-[var(--bg-subtle)]/40 flex flex-wrap items-center gap-3 text-xs font-bold" style={{ borderBlockStart: 'var(--border)' }}>
            {outputFormat === 'json' && (
              <>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={jsonPretty} onChange={(e) => setJsonPretty(e.target.checked)} />
                  <span>Pretty JSON</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span>Wrapper key:</span>
                  <input
                    type="text"
                    placeholder="(array root)"
                    value={jsonWrapper}
                    onChange={(e) => setJsonWrapper(e.target.value)}
                    className="jk-input py-0.5 px-2 text-xs w-28 font-mono-jk"
                  />
                </label>
              </>
            )}
            {outputFormat === 'csv' && (
              <>
                <label className="inline-flex items-center gap-1.5">
                  <span>Delimiter:</span>
                  <select aria-label="CSV delimiter" value={csvDelimiter} onChange={(e) => setCsvDelimiter(e.target.value)} className="jk-select py-0.5 text-xs">
                    <option value=",">Comma (,)</option>
                    <option value=";">Semicolon (;)</option>
                    <option value={'\t'}>Tab (\t)</option>
                  </select>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={csvHeader} onChange={(e) => setCsvHeader(e.target.checked)} />
                  <span>Header row</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={csvQuoteAll} onChange={(e) => setCsvQuoteAll(e.target.checked)} />
                  <span>Quote all</span>
                </label>
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                className={`px-2 py-1 text-xs font-mono-jk font-bold cursor-pointer ${viewMode === 'raw' ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'}`}
                style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)' }}
              >
                Raw {outputFormat.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2 py-1 text-xs font-mono-jk font-bold cursor-pointer ${viewMode === 'table' ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'}`}
                style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)' }}
              >
                Table Preview
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadActive}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download .{outputFormat}</span>
              </button>
              {outputFormat !== 'csv' && (
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <span>CSV</span>
                </button>
              )}
              {outputFormat !== 'json' && (
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <span>JSON</span>
                </button>
              )}
            </div>
          </div>

          {viewMode === 'raw' ? (
            <pre
              data-testid="m45-mock-output"
              tabIndex={0}
              aria-label="Generated data"
              className="p-3 m-0 flex-1 min-h-[380px] max-h-[500px] overflow-auto font-mono-jk text-xs leading-5 bg-[var(--surface)] whitespace-pre-wrap break-all"
            >
              {outputText}
            </pre>
          ) : (
            <div className="flex-1 min-h-[380px] max-h-[500px] overflow-auto bg-[var(--surface)]">
              <table className="w-full text-start border-collapse font-mono-jk text-xs">
                <thead className="bg-[var(--bg-subtle)] sticky top-0">
                  <tr>
                    {dataset.columns.map((col) => (
                      <th key={col} className="p-2 text-start font-extrabold border-b-2 border-[var(--line)]">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dataset.rows.slice(0, 100).map((row, idx) => (
                    <tr key={idx} className="border-b border-[var(--line)]/15 hover:bg-[var(--bg-subtle)]/40">
                      {dataset.columns.map((col) => (
                        <td key={col} className="p-2 whitespace-nowrap">
                          {String(row[col] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
