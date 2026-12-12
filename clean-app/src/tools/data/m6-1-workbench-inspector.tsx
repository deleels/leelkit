import { Check, Copy, Download, Sparkles } from 'lucide-react';
import {
  encodeDelimiterLabel,
  formatByteSize,
  type CsvAnalysisReport,
  type CsvParsedTable,
  type CsvValidationResult,
  type JsonValidationResult
} from '../../engines/csv-json-engine';

export interface WorkbenchInspectorProps {
  isCsvStudio: boolean;
  jsonCheck: JsonValidationResult | null;
  csvParsed: CsvParsedTable | null;
  csvCheck: CsvValidationResult | null;
  csvProfile: CsvAnalysisReport | null;
  indentMode: '2' | '4' | 'tab' | 'min';
  sortKeys: boolean;
  trailingNewline: boolean;
  csvDelimiter: string;
  csvHasHeader: boolean;
  csvQuoteAll: boolean;
  csvTrimCells: boolean;
  copied: boolean;
  canExport: boolean;
  onApplyJsonFormat: (indent?: '2' | '4' | 'tab' | 'min', sort?: boolean) => void;
  onSetSortKeys: (v: boolean) => void;
  onSetTrailingNewline: (v: boolean) => void;
  onSetCsvDelimiter: (v: string) => void;
  onSetCsvHasHeader: (v: boolean) => void;
  onSetCsvQuoteAll: (v: boolean) => void;
  onSetCsvTrimCells: (v: boolean) => void;
  onApplyCsvAction: (kind: 'clean' | 'rfc' | 'align') => void;
  onCopy: () => void;
  onDownload: () => void;
}

export function WorkbenchInspector(props: WorkbenchInspectorProps) {
  const {
    isCsvStudio,
    jsonCheck,
    csvParsed,
    csvCheck,
    csvProfile,
    indentMode,
    sortKeys,
    trailingNewline,
    csvDelimiter,
    csvHasHeader,
    csvQuoteAll,
    csvTrimCells,
    copied,
    canExport,
    onApplyJsonFormat,
    onSetSortKeys,
    onSetTrailingNewline,
    onSetCsvDelimiter,
    onSetCsvHasHeader,
    onSetCsvQuoteAll,
    onSetCsvTrimCells,
    onApplyCsvAction,
    onCopy,
    onDownload
  } = props;

  return (
    <aside
      aria-label="Document Inspector"
      className="jk-surface p-3.5 space-y-4"
      style={{ borderInlineStart: 'var(--border)' }}
    >
      <section className="space-y-2">
        <h2 className="font-mono-jk text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
          DOCUMENT
        </h2>
        {isCsvStudio && csvProfile && csvCheck && csvParsed ? (
          <div className="grid grid-cols-2 gap-2 font-mono-jk text-xs">
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">STATUS</div>
              <div className="font-extrabold">{csvCheck.valid ? 'VALID CSV' : `${csvCheck.errors.length} ERR`}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">SIZE</div>
              <div className="font-extrabold">{formatByteSize(csvProfile.byteSize)}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">ROWS</div>
              <div className="font-extrabold">{csvProfile.rowCount}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">COLUMNS</div>
              <div className="font-extrabold">{csvProfile.colCount}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">NULLS</div>
              <div className="font-extrabold">{csvProfile.nullCells}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">DELIMITER</div>
              <div className="font-extrabold truncate">{encodeDelimiterLabel(csvParsed.delimiter)}</div>
            </div>
          </div>
        ) : jsonCheck ? (
          <div className="grid grid-cols-2 gap-2 font-mono-jk text-xs">
            <div
              className={`p-2 rounded border border-[var(--line)] ${
                jsonCheck.valid ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--accent-danger)] text-[#111111]'
              }`}
            >
              <div className="text-[10px] font-bold">STATUS</div>
              <div className="font-extrabold">{jsonCheck.valid ? 'VALID' : 'INVALID'}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">SIZE</div>
              <div className="font-extrabold">{formatByteSize(jsonCheck.metrics.byteSize)}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">LINES</div>
              <div className="font-extrabold">{jsonCheck.metrics.lineCount}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">NODES</div>
              <div className="font-extrabold">{jsonCheck.metrics.nodeCount}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">DEPTH</div>
              <div className="font-extrabold">{jsonCheck.metrics.maxDepth}</div>
            </div>
            <div className="p-2 bg-[var(--bg-subtle)] rounded border border-[var(--line)]">
              <div className="text-[10px] text-[var(--ink-muted)]">KEYS</div>
              <div className="font-extrabold">{jsonCheck.metrics.keyCount}</div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="space-y-3 pt-2" style={{ borderBlockStart: 'var(--border)' }}>
        <h2 className="font-mono-jk text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
          FORMATTING
        </h2>

        {isCsvStudio ? (
          <>
            <div className="space-y-1">
              <span className="text-xs font-bold block">Delimiter</span>
              <div className="grid grid-cols-4 gap-1">
                {[
                  { label: 'Auto', val: '' },
                  { label: ',', val: ',' },
                  { label: 'TAB', val: '\t' },
                  { label: ';', val: ';' }
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onSetCsvDelimiter(opt.val)}
                    className={`py-1 text-xs font-mono-jk font-bold cursor-pointer ${
                      csvDelimiter === opt.val ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--bg-subtle)]'
                    }`}
                    style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={csvHasHeader} onChange={(e) => onSetCsvHasHeader(e.target.checked)} />
                <span>First row header</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={csvQuoteAll} onChange={(e) => onSetCsvQuoteAll(e.target.checked)} />
                <span>Quote all fields</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={csvTrimCells} onChange={(e) => onSetCsvTrimCells(e.target.checked)} />
                <span>Trim whitespace</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onApplyCsvAction('clean')}
                className="py-1.5 px-2 text-xs font-extrabold bg-[var(--accent-lime)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Clean CSV
              </button>
              <button
                type="button"
                onClick={() => onApplyCsvAction('rfc')}
                className="py-1.5 px-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Normalize
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1">
              <span className="text-xs font-bold block">Indentation</span>
              <div className="grid grid-cols-4 gap-1">
                {([
                  { id: '2', label: '2 sp' },
                  { id: '4', label: '4 sp' },
                  { id: 'tab', label: 'Tab' },
                  { id: 'min', label: 'Min' }
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onApplyJsonFormat(opt.id)}
                    className={`py-1 text-xs font-mono-jk font-bold cursor-pointer ${
                      indentMode === opt.id ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--bg-subtle)]'
                    }`}
                    style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={sortKeys} onChange={(e) => onSetSortKeys(e.target.checked)} />
                <span>Sort keys A → Z</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={trailingNewline} onChange={(e) => onSetTrailingNewline(e.target.checked)} />
                <span>Trailing newline</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onApplyJsonFormat('2', sortKeys)}
                className="inline-flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-extrabold bg-[var(--accent-lime)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Format</span>
              </button>
              <button
                type="button"
                onClick={() => onApplyJsonFormat('min', sortKeys)}
                className="py-1.5 px-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                Minify
              </button>
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onCopy}
            disabled={!canExport}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={onDownload}
            disabled={!canExport}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export</span>
          </button>
        </div>
      </section>
    </aside>
  );
}
