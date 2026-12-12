import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Check, Copy, Download, FileUp, Play, RotateCcw } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  cleanCsv,
  handleCsvMissing,
  mergeCsvColumns,
  parseCsvData,
  processCsvDuplicates,
  readFileAsText,
  sortFilterCsv,
  splitCsvColumn,
  type CsvFilterOperator
} from '../../engines/csv-json-engine';

const SAMPLE_TRANSFORM_CSV = `id,first_name,last_name,full_tag,department,score
1, Ada ,Lovelace,eng|lead,Engineering,98
2,Alan,Turing,res|math,Research,99
3,Ada,Lovelace,eng|lead,Engineering,98
4,Grace,Hopper,sys|compiler,Systems,
5,Linus,Torvalds,sys|kernel,Systems,95
6,Margaret,Hamilton,,Flight,97`;

export function CsvTransformTools({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState('');
  const [copied, setCopied] = useState(false);

  // Cleaner options
  const [trimCells, setTrimCells] = useState(true);
  const [collapseSpaces, setCollapseSpaces] = useState(true);
  const [removeEmptyRows, setRemoveEmptyRows] = useState(true);
  const [normalizeNulls, setNormalizeNulls] = useState(false);
  const [textCase, setTextCase] = useState<'none' | 'lower' | 'upper' | 'title'>('none');

  // Duplicates options
  const [dupMode, setDupMode] = useState<'remove' | 'only-duplicates' | 'mark'>('remove');
  const [dupKeep, setDupKeep] = useState<'first' | 'last'>('first');
  const [dupCaseSensitive, setDupCaseSensitive] = useState(true);
  const [selectedCols, setSelectedCols] = useState<string[]>([]);

  // Missing value options
  const [missingStrategy, setMissingStrategy] = useState<'drop-row' | 'fill-value' | 'fill-mean' | 'fill-median' | 'fill-mode' | 'ffill' | 'bfill'>('fill-mean');
  const [fillValue, setFillValue] = useState('0');

  // Sort & filter options
  const [filterCol, setFilterCol] = useState('');
  const [filterOp, setFilterOp] = useState<CsvFilterOperator>('contains');
  const [filterVal, setFilterVal] = useState('');
  const [sortCol, setSortCol] = useState('');
  const [sortDir, setSortDir] = useState<'none' | 'asc' | 'desc'>('asc');

  // Merge columns options
  const [mergeSep, setMergeSep] = useState(' ');
  const [mergeName, setMergeName] = useState('full_name');
  const [dropOriginals, setDropOriginals] = useState(false);

  // Split column options
  const [splitCol, setSplitCol] = useState('');
  const [splitBy, setSplitBy] = useState('|');
  const [splitUseRegex, setSplitUseRegex] = useState(false);
  const [splitNames, setSplitNames] = useState('part_1,part_2');
  const [splitDropOrig, setSplitDropOrig] = useState(false);

  const parsed = useMemo(() => parseCsvData(input, { hasHeader: true, skipEmptyLines: true }), [input]);
  const headers = parsed.headers;

  useEffect(() => {
    setInput('');
    setCopied(false);
    setSelectedCols([]);
    setFilterCol('');
    setSortCol('');
    setSplitCol('');
  }, [tool.slug]);

  useEffect(() => {
    if (headers.length > 0) {
      if (!filterCol || !headers.includes(filterCol)) setFilterCol(headers[0]);
      if (!sortCol || !headers.includes(sortCol)) setSortCol(headers[0]);
      if (!splitCol || !headers.includes(splitCol)) {
        setSplitCol(headers.includes('full_tag') ? 'full_tag' : headers[0]);
      }
      if (tool.slug === 'csv-merge-columns' && selectedCols.length === 0) {
        setSelectedCols(headers.slice(0, Math.min(2, headers.length)));
      }
    }
  }, [headers, filterCol, sortCol, splitCol, tool.slug, selectedCols.length]);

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

  const result = useMemo(() => {
    if (!input.trim()) return { output: '', status: 'Paste CSV or click Load Sample', summaryPills: [] as string[] };

    switch (tool.slug) {
      case 'csv-cleaner': {
        const res = cleanCsv(input, { trimCells, collapseSpaces, removeEmptyRows, normalizeNulls, textCase });
        return {
          output: res.output,
          status: `Cleaned ${res.rowsAfter} rows (${res.cellsTrimmed} cells trimmed)`,
          summaryPills: [`${res.cellsTrimmed} trimmed`, `${res.emptyRowsRemoved} empty removed`, `${res.nullsNormalized} nulls normalized`]
        };
      }
      case 'csv-duplicates': {
        const res = processCsvDuplicates(input, {
          mode: dupMode,
          columns: selectedCols.length > 0 ? selectedCols : undefined,
          caseSensitive: dupCaseSensitive,
          keep: dupKeep
        });
        return {
          output: res.output,
          status: `${res.totalRows} rows · ${res.uniqueRows} unique · ${res.duplicateGroupCount} duplicate group(s)`,
          summaryPills: [`${res.totalRows} total`, `${res.uniqueRows} unique`, `${res.duplicateRowCount} duplicate rows`]
        };
      }
      case 'csv-missing': {
        const res = handleCsvMissing(input, {
          strategy: missingStrategy,
          fillValue,
          targetColumns: selectedCols.length > 0 ? selectedCols : undefined
        });
        return {
          output: res.output,
          status: `Missing: ${res.missingBefore} → ${res.missingAfter} (${res.cellsFilled} filled, ${res.rowsDropped} dropped)`,
          summaryPills: [`${res.missingBefore} missing before`, `${res.missingAfter} after`, `${res.cellsFilled} filled`]
        };
      }
      case 'csv-sort-filter': {
        const res = sortFilterCsv(input, {
          filterColumn: filterCol,
          filterOp,
          filterValue: filterVal,
          sortColumn: sortCol,
          sortDir
        });
        return {
          output: res.output,
          status: `Matched ${res.matchedRows} of ${res.totalRows} rows`,
          summaryPills: [`${res.matchedRows} / ${res.totalRows} rows`]
        };
      }
      case 'csv-merge-columns': {
        const colsToMerge = selectedCols.length > 0 ? selectedCols : headers.slice(0, 2);
        const res = mergeCsvColumns(input, {
          columns: colsToMerge,
          separator: mergeSep,
          newColumnName: mergeName,
          dropOriginals,
          skipEmpty: true
        });
        return {
          output: res.output,
          status: `Merged ${colsToMerge.length} columns into "${mergeName}" (${res.mergedRows} rows)`,
          summaryPills: [`${res.headers.length} output cols`]
        };
      }
      case 'csv-split-column': {
        const customCols = splitNames.split(',').map((s) => s.trim()).filter(Boolean);
        const res = splitCsvColumn(input, {
          column: splitCol || headers[0] || '',
          splitBy,
          useRegex: splitUseRegex,
          newColumns: customCols,
          dropOriginal: splitDropOrig
        });
        return {
          output: res.output,
          status: `Split "${splitCol}" into ${res.generatedColumns.length} column(s)`,
          summaryPills: [`${res.generatedColumns.length} new cols`]
        };
      }
      default:
        return { output: '', status: 'Ready', summaryPills: [] };
    }
  }, [
    tool.slug,
    input,
    trimCells,
    collapseSpaces,
    removeEmptyRows,
    normalizeNulls,
    textCase,
    dupMode,
    dupKeep,
    dupCaseSensitive,
    selectedCols,
    missingStrategy,
    fillValue,
    filterCol,
    filterOp,
    filterVal,
    sortCol,
    sortDir,
    headers,
    mergeSep,
    mergeName,
    dropOriginals,
    splitCol,
    splitBy,
    splitUseRegex,
    splitNames,
    splitDropOrig
  ]);

  useEffect(() => {
    setStatusText(result.status);
  }, [result.status, setStatusText]);

  const toggleCol = (col: string) => {
    setSelectedCols((prev) => (prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col]));
  };

  const handleFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void readFileAsText(file).then((txt) => setInput(txt));
    e.target.value = '';
  }, []);

  const handleCopy = useCallback(async () => {
    if (!result.output) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  }, [result.output]);

  const handleDownload = useCallback(() => {
    if (!result.output) return;
    const blob = new Blob([result.output], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tool.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [result.output, tool.slug]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input ref={fileRef} type="file" aria-label="Upload CSV file" accept=".csv,.tsv,.txt" className="sr-only" onChange={handleFile} />

      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setInput(SAMPLE_TRANSFORM_CSV)}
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

          {result.summaryPills.map((pill) => (
            <span key={pill} className="jk-pill jk-pill-mint text-[11px] ms-auto">{pill}</span>
          ))}
        </div>

        {/* Tool-specific controls */}
        {tool.slug === 'csv-cleaner' && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={trimCells} onChange={(e) => setTrimCells(e.target.checked)} /><span>Trim cells</span></label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={collapseSpaces} onChange={(e) => setCollapseSpaces(e.target.checked)} /><span>Collapse spaces</span></label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={removeEmptyRows} onChange={(e) => setRemoveEmptyRows(e.target.checked)} /><span>Remove empty rows</span></label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={normalizeNulls} onChange={(e) => setNormalizeNulls(e.target.checked)} /><span>Normalize N/A &amp; null</span></label>
            <label className="inline-flex items-center gap-1.5">
              <span>Case:</span>
              <select aria-label="Text case" value={textCase} onChange={(e) => setTextCase(e.target.value as 'none' | 'lower' | 'upper' | 'title')} className="jk-select py-1 text-xs">
                <option value="none">Preserve</option>
                <option value="lower">lowercase</option>
                <option value="upper">UPPERCASE</option>
                <option value="title">Title Case</option>
              </select>
            </label>
          </div>
        )}

        {tool.slug === 'csv-duplicates' && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <label className="inline-flex items-center gap-1.5">
              <span>Mode:</span>
              <select aria-label="Duplicate mode" value={dupMode} onChange={(e) => setDupMode(e.target.value as 'remove' | 'only-duplicates' | 'mark')} className="jk-select py-1 text-xs">
                <option value="remove">Remove duplicates</option>
                <option value="only-duplicates">Show only duplicates</option>
                <option value="mark">Mark duplicate rows</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span>Keep:</span>
              <select aria-label="Keep occurrence" value={dupKeep} onChange={(e) => setDupKeep(e.target.value as 'first' | 'last')} className="jk-select py-1 text-xs">
                <option value="first">First</option>
                <option value="last">Last</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={dupCaseSensitive} onChange={(e) => setDupCaseSensitive(e.target.checked)} /><span>Case-sensitive</span></label>
          </div>
        )}

        {tool.slug === 'csv-missing' && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <label className="inline-flex items-center gap-1.5">
              <span>Strategy:</span>
              <select aria-label="Missing value strategy" value={missingStrategy} onChange={(e) => setMissingStrategy(e.target.value as typeof missingStrategy)} className="jk-select py-1 text-xs">
                <option value="fill-mean">Fill with column mean</option>
                <option value="fill-median">Fill with column median</option>
                <option value="fill-mode">Fill with column mode</option>
                <option value="fill-value">Fill with constant value</option>
                <option value="ffill">Forward fill (previous row)</option>
                <option value="bfill">Backward fill (next row)</option>
                <option value="drop-row">Drop rows with missing values</option>
              </select>
            </label>
            {missingStrategy === 'fill-value' && (
              <label className="inline-flex items-center gap-1.5">
                <span>Fill:</span>
                <input type="text" aria-label="Fill value" value={fillValue} onChange={(e) => setFillValue(e.target.value)} className="jk-input py-1 px-2 text-xs w-28 font-mono-jk" />
              </label>
            )}
          </div>
        )}

        {tool.slug === 'csv-sort-filter' && (
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
            <label className="inline-flex items-center gap-1.5">
              <span>Filter:</span>
              <select aria-label="Filter column" value={filterCol} onChange={(e) => setFilterCol(e.target.value)} className="jk-select py-1 text-xs">
                {headers.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
            <select aria-label="Filter operator" value={filterOp} onChange={(e) => setFilterOp(e.target.value as CsvFilterOperator)} className="jk-select py-1 text-xs">
              <option value="none">No filter</option>
              <option value="contains">Contains</option>
              <option value="equals">Equals</option>
              <option value="not-contains">Does not contain</option>
              <option value="gt">Greater than (&gt;)</option>
              <option value="gte">&gt;=</option>
              <option value="lt">Less than (&lt;)</option>
              <option value="lte">&lt;=</option>
              <option value="is-empty">Is empty</option>
              <option value="not-empty">Not empty</option>
              <option value="regex">Regex</option>
            </select>
            {filterOp !== 'none' && filterOp !== 'is-empty' && filterOp !== 'not-empty' && (
              <input type="text" aria-label="Filter value" value={filterVal} onChange={(e) => setFilterVal(e.target.value)} placeholder="Value..." className="jk-input py-1 px-2 text-xs w-36 font-mono-jk" />
            )}
            <label className="inline-flex items-center gap-1.5 ms-2">
              <span>Sort:</span>
              <select aria-label="Sort column" value={sortCol} onChange={(e) => setSortCol(e.target.value)} className="jk-select py-1 text-xs">
                {headers.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
            <select aria-label="Sort direction" value={sortDir} onChange={(e) => setSortDir(e.target.value as 'none' | 'asc' | 'desc')} className="jk-select py-1 text-xs">
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
              <option value="none">Original order</option>
            </select>
          </div>
        )}

        {tool.slug === 'csv-merge-columns' && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <label className="inline-flex items-center gap-1.5">
              <span>Separator:</span>
              <input type="text" aria-label="Merge separator" value={mergeSep} onChange={(e) => setMergeSep(e.target.value)} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span>New Column:</span>
              <input type="text" aria-label="Merged column name" value={mergeName} onChange={(e) => setMergeName(e.target.value)} className="jk-input py-1 px-2 text-xs w-36 font-mono-jk" />
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={dropOriginals} onChange={(e) => setDropOriginals(e.target.checked)} /><span>Drop source columns</span></label>
          </div>
        )}

        {tool.slug === 'csv-split-column' && (
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
            <label className="inline-flex items-center gap-1.5">
              <span>Column:</span>
              <select aria-label="Column to split" value={splitCol} onChange={(e) => setSplitCol(e.target.value)} className="jk-select py-1 text-xs">
                {headers.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span>Split by:</span>
              <input type="text" aria-label="Split delimiter" value={splitBy} onChange={(e) => setSplitBy(e.target.value)} className="jk-input py-1 px-2 text-xs w-20 font-mono-jk" />
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span>New names:</span>
              <input type="text" aria-label="New column names" value={splitNames} onChange={(e) => setSplitNames(e.target.value)} className="jk-input py-1 px-2 text-xs w-40 font-mono-jk" />
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={splitUseRegex} onChange={(e) => setSplitUseRegex(e.target.checked)} /><span>Regex</span></label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={splitDropOrig} onChange={(e) => setSplitDropOrig(e.target.checked)} /><span>Drop original</span></label>
          </div>
        )}

        {(tool.slug === 'csv-duplicates' || tool.slug === 'csv-missing' || tool.slug === 'csv-merge-columns') && headers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-mono-jk font-bold text-[var(--ink-muted)] me-1">Columns:</span>
            {headers.map((h) => {
              const active = selectedCols.includes(h);
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => toggleCol(h)}
                  className={`px-2 py-0.5 text-[11px] font-mono-jk font-bold cursor-pointer ${
                    active ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                  }`}
                  style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)' }}
                >
                  {h}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            <label htmlFor="m61-input">CSV Input</label>
          </div>
          <textarea
            id="m61-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder="Paste CSV data or click Load Sample..."
            className="flex-1 w-full min-h-[340px] p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-none focus:outline-none"
          />
        </div>

        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">Transformed CSV</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!result.output}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!result.output}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>
          <pre data-testid="m61-output" className="flex-1 min-h-[340px] max-h-[520px] overflow-auto p-3 font-mono-jk text-xs leading-6 whitespace-pre bg-[var(--surface)]">
            {result.output || 'Transformed CSV appears here automatically...'}
          </pre>
        </div>
      </div>
    </div>
  );
}
