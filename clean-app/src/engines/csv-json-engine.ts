import Papa from 'papaparse';
import { diffJson as diffJsonLib, diffLines } from 'diff';
import { dump as yamlDump, load as yamlLoad } from 'js-yaml';

// ============================================================================
// Common Helpers
// ============================================================================

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function readFileAsText(file: File): Promise<string> {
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

export function decodeDelimiterToken(token: string): string {
  if (token === '\\t' || token === 'tab' || token === 'TAB') return '\t';
  if (token === '\\n') return '\n';
  if (token === 'space') return ' ';
  return token;
}

export function encodeDelimiterLabel(delim: string): string {
  if (delim === '\t') return 'TAB (\\t)';
  if (delim === ',') return 'Comma (,)';
  if (delim === ';') return 'Semicolon (;)';
  if (delim === '|') return 'Pipe (|)';
  if (delim === ':') return 'Colon (:)';
  if (delim === ' ') return 'Space ( )';
  return `Custom (${delim})`;
}

// ============================================================================
// CSV / TSV Engine (PapaParse RFC 4180)
// ============================================================================

export interface CsvParseOptions {
  delimiter?: string;
  hasHeader?: boolean;
  skipEmptyLines?: boolean;
  trimHeaders?: boolean;
}

export interface CsvParseIssue {
  row?: number;
  code: string;
  message: string;
}

export interface CsvParsedTable {
  headers: string[];
  rows: string[][];
  records: Record<string, string>[];
  delimiter: string;
  hasHeader: boolean;
  rowCount: number;
  colCount: number;
  errors: CsvParseIssue[];
  jaggedRows: number[];
  emptyRowIndices: number[];
  hasBom: boolean;
}

function normalizeHeaderNames(rawHeaders: string[], trimHeaders: boolean): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((h, idx) => {
    const base = (trimHeaders ? h.trim() : h) || `col_${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

export function parseCsvData(input: string, opts: CsvParseOptions = {}): CsvParsedTable {
  const hasBom = input.startsWith('\uFEFF');
  const cleanText = hasBom ? input.slice(1) : input;
  const hasHeader = opts.hasHeader ?? true;
  const trimHeaders = opts.trimHeaders ?? true;
  const skipEmptyLines = opts.skipEmptyLines ?? false;

  if (!cleanText.trim()) {
    return {
      headers: [],
      rows: [],
      records: [],
      delimiter: opts.delimiter ? decodeDelimiterToken(opts.delimiter) : ',',
      hasHeader,
      rowCount: 0,
      colCount: 0,
      errors: [],
      jaggedRows: [],
      emptyRowIndices: [],
      hasBom
    };
  }

  const explicitDelim = opts.delimiter ? decodeDelimiterToken(opts.delimiter) : '';
  const parsed = Papa.parse<string[]>(cleanText, {
    delimiter: explicitDelim,
    header: false,
    skipEmptyLines: skipEmptyLines ? 'greedy' : false,
    delimitersToGuess: [',', '\t', '|', ';', ':']
  });

  const rawRows = parsed.data.map((r) => (Array.isArray(r) ? r.map((c) => (c == null ? '' : String(c))) : [String(r)]));
  const detectedDelimiter = explicitDelim || parsed.meta.delimiter || ',';

  // Ignore trailing single empty row caused by final newline when skipEmptyLines is false
  const normalizedRaw = [...rawRows];
  if (
    !skipEmptyLines &&
    normalizedRaw.length > 1 &&
    normalizedRaw[normalizedRaw.length - 1].length === 1 &&
    normalizedRaw[normalizedRaw.length - 1][0] === '' &&
    cleanText.endsWith('\n')
  ) {
    normalizedRaw.pop();
  }

  const emptyRowIndices: number[] = [];
  normalizedRaw.forEach((r, idx) => {
    if (r.every((cell) => cell.trim() === '')) {
      emptyRowIndices.push(idx + 1);
    }
  });

  const maxCols = normalizedRaw.reduce((m, r) => Math.max(m, r.length), 0);
  let headers: string[] = [];
  let dataRows: string[][] = [];

  if (hasHeader && normalizedRaw.length > 0) {
    const rawHeader = normalizedRaw[0];
    const paddedHeader = Array.from({ length: Math.max(maxCols, rawHeader.length) }, (_, i) => rawHeader[i] ?? '');
    headers = normalizeHeaderNames(paddedHeader, trimHeaders);
    dataRows = normalizedRaw.slice(1);
  } else {
    headers = Array.from({ length: maxCols }, (_, i) => `col_${i + 1}`);
    dataRows = normalizedRaw;
  }

  const colCount = headers.length;
  const jaggedRows: number[] = [];
  const paddedRows = dataRows.map((row, idx) => {
    if (row.length !== colCount && !(row.length === 1 && row[0] === '')) {
      jaggedRows.push(hasHeader ? idx + 2 : idx + 1);
    }
    return Array.from({ length: colCount }, (_, cIdx) => row[cIdx] ?? '');
  });

  const records = paddedRows.map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] ?? '';
    });
    return obj;
  });

  const errors: CsvParseIssue[] = parsed.errors
    .filter((err) => !(err.code === 'UndetectableDelimiter' && colCount <= 1))
    .map((err) => ({
      row: typeof err.row === 'number' ? err.row + 1 : undefined,
      code: err.code || 'ParseError',
      message: err.message
    }));

  return {
    headers,
    rows: paddedRows,
    records,
    delimiter: detectedDelimiter,
    hasHeader,
    rowCount: paddedRows.length,
    colCount,
    errors,
    jaggedRows,
    emptyRowIndices,
    hasBom
  };
}

export function unparseCsvData(
  headers: string[],
  rows: string[][],
  opts: { delimiter?: string; quotes?: boolean; newline?: '\n' | '\r\n'; header?: boolean } = {}
): string {
  const delimiter = opts.delimiter ? decodeDelimiterToken(opts.delimiter) : ',';
  const newline = opts.newline ?? '\n';
  const quotes = opts.quotes ?? false;
  const includeHeader = opts.header ?? true;

  if (includeHeader) {
    return Papa.unparse(
      { fields: headers, data: rows },
      { delimiter, quotes, newline, header: true }
    );
  }
  return Papa.unparse(rows, { delimiter, quotes, newline, header: false });
}

export type CsvColumnType = 'integer' | 'number' | 'boolean' | 'date' | 'email' | 'url' | 'string' | 'empty';

export interface CsvColumnProfile {
  name: string;
  index: number;
  inferredType: CsvColumnType;
  nonNullCount: number;
  nullCount: number;
  nullPct: number;
  uniqueCount: number;
  minLength: number;
  maxLength: number;
  numericMin?: number;
  numericMax?: number;
  numericMean?: number;
  numericMedian?: number;
  numericStdDev?: number;
  topValues: Array<{ value: string; count: number }>;
}

export interface CsvAnalysisReport {
  rowCount: number;
  colCount: number;
  totalCells: number;
  nonNullCells: number;
  nullCells: number;
  completenessPct: number;
  duplicateRowCount: number;
  byteSize: number;
  delimiter: string;
  columns: CsvColumnProfile[];
}

const STRICT_NUM_RE = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const INT_RE = /^-?\d+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function inferCsvColumnType(nonNullValues: string[]): CsvColumnType {
  if (nonNullValues.length === 0) return 'empty';
  if (nonNullValues.every((v) => INT_RE.test(v.trim()))) return 'integer';
  if (nonNullValues.every((v) => STRICT_NUM_RE.test(v.trim()))) return 'number';
  if (nonNullValues.every((v) => /^(true|false|yes|no|0|1)$/i.test(v.trim()))) return 'boolean';
  if (nonNullValues.every((v) => EMAIL_RE.test(v.trim()))) return 'email';
  if (nonNullValues.every((v) => URL_RE.test(v.trim()))) return 'url';
  if (nonNullValues.every((v) => DATE_RE.test(v.trim()))) return 'date';
  return 'string';
}

export function analyzeCsv(input: string, opts: { delimiter?: string; hasHeader?: boolean } = {}): CsvAnalysisReport {
  const parsed = parseCsvData(input, { ...opts, skipEmptyLines: true });
  const totalCells = parsed.rowCount * parsed.colCount;
  let nonNullCells = 0;

  const rowHashes = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of parsed.rows) {
    const key = JSON.stringify(row);
    if (rowHashes.has(key)) duplicateRowCount++;
    else rowHashes.add(key);
  }

  const columns: CsvColumnProfile[] = parsed.headers.map((name, colIdx) => {
    const colValues = parsed.rows.map((r) => r[colIdx] ?? '');
    const nonNull = colValues.filter((v) => v.trim() !== '');
    nonNullCells += nonNull.length;
    const nullCount = colValues.length - nonNull.length;
    const nullPct = colValues.length === 0 ? 0 : (nullCount / colValues.length) * 100;

    const freq = new Map<string, number>();
    let minLen = nonNull.length ? Infinity : 0;
    let maxLen = 0;
    for (const v of nonNull) {
      freq.set(v, (freq.get(v) ?? 0) + 1);
      if (v.length < minLen) minLen = v.length;
      if (v.length > maxLen) maxLen = v.length;
    }

    const inferredType = inferCsvColumnType(nonNull);
    const topValues = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([value, count]) => ({ value, count }));

    const profile: CsvColumnProfile = {
      name,
      index: colIdx,
      inferredType,
      nonNullCount: nonNull.length,
      nullCount,
      nullPct,
      uniqueCount: freq.size,
      minLength: minLen === Infinity ? 0 : minLen,
      maxLength: maxLen,
      topValues
    };

    if (inferredType === 'integer' || inferredType === 'number') {
      const nums = nonNull.map((v) => Number(v.trim())).filter((n) => Number.isFinite(n));
      if (nums.length > 0) {
        const sorted = [...nums].sort((a, b) => a - b);
        const sum = nums.reduce((acc, n) => acc + n, 0);
        const mean = sum / nums.length;
        const mid = Math.floor(sorted.length / 2);
        const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
        const variance = nums.reduce((acc, n) => acc + (n - mean) ** 2, 0) / (nums.length > 1 ? nums.length - 1 : 1);
        profile.numericMin = sorted[0];
        profile.numericMax = sorted[sorted.length - 1];
        profile.numericMean = mean;
        profile.numericMedian = median;
        profile.numericStdDev = Math.sqrt(variance);
      }
    }

    return profile;
  });

  const nullCells = totalCells - nonNullCells;
  const completenessPct = totalCells === 0 ? 100 : (nonNullCells / totalCells) * 100;

  return {
    rowCount: parsed.rowCount,
    colCount: parsed.colCount,
    totalCells,
    nonNullCells,
    nullCells,
    completenessPct,
    duplicateRowCount,
    byteSize: utf8ByteLength(input),
    delimiter: parsed.delimiter,
    columns
  };
}

export interface CsvCleanOptions {
  delimiter?: string;
  hasHeader?: boolean;
  trimCells?: boolean;
  collapseSpaces?: boolean;
  removeEmptyRows?: boolean;
  stripZeroWidth?: boolean;
  normalizeNulls?: boolean;
  textCase?: 'none' | 'lower' | 'upper' | 'title';
  quoteAll?: boolean;
  lineEnding?: '\n' | '\r\n';
}

export function cleanCsv(input: string, opts: CsvCleanOptions = {}) {
  const parsed = parseCsvData(input, { delimiter: opts.delimiter, hasHeader: opts.hasHeader ?? true, skipEmptyLines: false });
  if (parsed.colCount === 0) {
    return {
      output: '',
      rowsBefore: 0,
      rowsAfter: 0,
      cellsTrimmed: 0,
      emptyRowsRemoved: 0,
      nullsNormalized: 0
    };
  }

  const trimCells = opts.trimCells ?? true;
  const collapseSpaces = opts.collapseSpaces ?? true;
  const removeEmptyRows = opts.removeEmptyRows ?? true;
  const stripZeroWidth = opts.stripZeroWidth ?? true;
  const normalizeNulls = opts.normalizeNulls ?? false;
  const textCase = opts.textCase ?? 'none';

  const nullTokens = new Set(['null', 'na', 'n/a', 'nan', 'none', 'nil', '-']);
  let cellsTrimmed = 0;
  let nullsNormalized = 0;

  const cleanCell = (raw: string, isHeader: boolean): string => {
    let val = raw;
    if (stripZeroWidth) {
      val = val.replace(/[\u200B-\u200D\uFEFF]/g, '');
    }
    if (trimCells) {
      const trimmed = val.trim();
      if (trimmed !== val) cellsTrimmed++;
      val = trimmed;
    }
    if (collapseSpaces) {
      val = val.replace(/[ \t]{2,}/g, ' ');
    }
    if (!isHeader && normalizeNulls && nullTokens.has(val.toLowerCase())) {
      val = '';
      nullsNormalized++;
    }
    if (!isHeader && val) {
      if (textCase === 'lower') val = val.toLowerCase();
      else if (textCase === 'upper') val = val.toUpperCase();
      else if (textCase === 'title') {
        val = val.replace(/\b\w+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
      }
    }
    return val;
  };

  const cleanedHeaders = parsed.headers.map((h) => cleanCell(h, true));
  const cleanedRowsAll = parsed.rows.map((row) => row.map((c) => cleanCell(c, false)));
  const cleanedRows = removeEmptyRows
    ? cleanedRowsAll.filter((row) => row.some((cell) => cell.trim() !== ''))
    : cleanedRowsAll;

  const output = unparseCsvData(cleanedHeaders, cleanedRows, {
    delimiter: parsed.delimiter,
    quotes: opts.quoteAll ?? false,
    newline: opts.lineEnding ?? '\n',
    header: parsed.hasHeader
  });

  return {
    output,
    rowsBefore: parsed.rowCount,
    rowsAfter: cleanedRows.length,
    cellsTrimmed,
    emptyRowsRemoved: cleanedRowsAll.length - cleanedRows.length,
    nullsNormalized
  };
}

export function convertCsvDelimiter(
  input: string,
  opts: { fromDelimiter?: string; toDelimiter: string; quoteAll?: boolean; hasHeader?: boolean }
) {
  const parsed = parseCsvData(input, {
    delimiter: opts.fromDelimiter,
    hasHeader: opts.hasHeader ?? true,
    skipEmptyLines: true
  });
  if (parsed.colCount === 0) {
    return { output: '', fromDelimiter: parsed.delimiter, toDelimiter: decodeDelimiterToken(opts.toDelimiter), rowCount: 0, colCount: 0 };
  }
  const toDelim = decodeDelimiterToken(opts.toDelimiter || ',');
  const output = unparseCsvData(parsed.headers, parsed.rows, {
    delimiter: toDelim,
    quotes: opts.quoteAll ?? false,
    header: parsed.hasHeader
  });
  return {
    output,
    fromDelimiter: parsed.delimiter,
    toDelimiter: toDelim,
    rowCount: parsed.rowCount,
    colCount: parsed.colCount
  };
}

export function csvToTsv(input: string, opts: { fromDelimiter?: string; quoteAll?: boolean } = {}) {
  return convertCsvDelimiter(input, { fromDelimiter: opts.fromDelimiter, toDelimiter: '\t', quoteAll: opts.quoteAll });
}

export function tsvToCsv(input: string, opts: { toDelimiter?: string; quoteAll?: boolean } = {}) {
  return convertCsvDelimiter(input, { fromDelimiter: '\t', toDelimiter: opts.toDelimiter || ',', quoteAll: opts.quoteAll });
}

export function processCsvDuplicates(
  input: string,
  opts: {
    mode: 'remove' | 'only-duplicates' | 'mark';
    columns?: string[];
    caseSensitive?: boolean;
    keep?: 'first' | 'last';
    delimiter?: string;
  }
) {
  const parsed = parseCsvData(input, { delimiter: opts.delimiter, hasHeader: true, skipEmptyLines: true });
  if (parsed.colCount === 0) {
    return { output: '', totalRows: 0, uniqueRows: 0, duplicateRowCount: 0, duplicateGroupCount: 0 };
  }

  const caseSensitive = opts.caseSensitive ?? true;
  const keep = opts.keep ?? 'first';
  const selectedCols = opts.columns && opts.columns.length > 0 ? opts.columns : parsed.headers;
  const colIndices = selectedCols.map((name) => parsed.headers.indexOf(name)).filter((idx) => idx >= 0);
  const activeIndices = colIndices.length > 0 ? colIndices : parsed.headers.map((_, i) => i);

  const keyForRow = (row: string[]) =>
    JSON.stringify(
      activeIndices.map((idx) => {
        const val = row[idx] ?? '';
        return caseSensitive ? val : val.toLowerCase();
      })
    );

  const counts = new Map<string, number>();
  const keys = parsed.rows.map(keyForRow);
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);

  const duplicateGroupCount = Array.from(counts.values()).filter((c) => c > 1).length;
  const duplicateRowCount = keys.filter((k) => (counts.get(k) ?? 0) > 1).length;

  let outHeaders = [...parsed.headers];
  let outRows: string[][] = [];

  if (opts.mode === 'mark') {
    outHeaders = [...parsed.headers, '_is_duplicate', '_occurrences'];
    const seen = new Set<string>();
    outRows = parsed.rows.map((row, idx) => {
      const k = keys[idx];
      const occ = counts.get(k) ?? 1;
      const isDup = seen.has(k) ? 'true' : 'false';
      seen.add(k);
      return [...row, isDup, String(occ)];
    });
  } else if (opts.mode === 'only-duplicates') {
    outRows = parsed.rows.filter((_, idx) => (counts.get(keys[idx]) ?? 0) > 1);
  } else {
    if (keep === 'first') {
      const seen = new Set<string>();
      outRows = parsed.rows.filter((_, idx) => {
        const k = keys[idx];
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    } else {
      const seen = new Set<string>();
      const keptRev: string[][] = [];
      for (let i = parsed.rows.length - 1; i >= 0; i--) {
        const k = keys[i];
        if (!seen.has(k)) {
          seen.add(k);
          keptRev.push(parsed.rows[i]);
        }
      }
      outRows = keptRev.reverse();
    }
  }

  return {
    output: unparseCsvData(outHeaders, outRows, { delimiter: parsed.delimiter }),
    totalRows: parsed.rowCount,
    uniqueRows: counts.size,
    duplicateRowCount,
    duplicateGroupCount
  };
}

export function formatCsv(
  input: string,
  opts: { mode: 'rfc4180' | 'align-table' | 'quote-all' | 'minimal'; delimiter?: string; padding?: number; lineEnding?: '\n' | '\r\n' }
) {
  const parsed = parseCsvData(input, { delimiter: opts.delimiter, hasHeader: true, skipEmptyLines: true });
  if (parsed.colCount === 0) return { output: '', rowCount: 0, colCount: 0 };

  if (opts.mode === 'align-table') {
    const pad = Math.max(1, Math.min(6, opts.padding ?? 2));
    const widths = parsed.headers.map((h, i) => {
      let maxW = h.length;
      for (const row of parsed.rows) {
        if ((row[i]?.length ?? 0) > maxW) maxW = row[i].length;
      }
      return maxW;
    });
    const formatLine = (cells: string[]) =>
      cells.map((c, i) => (i === cells.length - 1 ? c : c.padEnd(widths[i] + pad, ' '))).join(' | ');
    const divider = widths.map((w, i) => '-'.repeat(i === widths.length - 1 ? w : w + pad)).join('-+-');
    const lines = [formatLine(parsed.headers), divider, ...parsed.rows.map(formatLine)];
    return {
      output: lines.join(opts.lineEnding ?? '\n'),
      rowCount: parsed.rowCount,
      colCount: parsed.colCount
    };
  }

  const output = unparseCsvData(parsed.headers, parsed.rows, {
    delimiter: parsed.delimiter,
    quotes: opts.mode === 'quote-all',
    newline: opts.lineEnding ?? '\n'
  });
  return { output, rowCount: parsed.rowCount, colCount: parsed.colCount };
}

export function mergeCsvColumns(
  input: string,
  opts: {
    columns: string[];
    separator: string;
    newColumnName: string;
    dropOriginals?: boolean;
    skipEmpty?: boolean;
    delimiter?: string;
  }
) {
  const parsed = parseCsvData(input, { delimiter: opts.delimiter, hasHeader: true, skipEmptyLines: true });
  if (parsed.colCount === 0) return { output: '', headers: [], mergedRows: 0 };

  const targetIndices = opts.columns.map((c) => parsed.headers.indexOf(c)).filter((i) => i >= 0);
  if (targetIndices.length === 0) {
    return {
      output: unparseCsvData(parsed.headers, parsed.rows, { delimiter: parsed.delimiter }),
      headers: parsed.headers,
      mergedRows: parsed.rowCount
    };
  }

  const dropSet = new Set(opts.dropOriginals ? targetIndices : []);
  const newColName = opts.newColumnName.trim() || 'merged';
  const keepIndices = parsed.headers.map((_, i) => i).filter((i) => !dropSet.has(i));
  const outHeaders = [...keepIndices.map((i) => parsed.headers[i]), newColName];

  const outRows = parsed.rows.map((row) => {
    const parts = targetIndices.map((i) => row[i] ?? '');
    const filtered = opts.skipEmpty ? parts.filter((p) => p.trim() !== '') : parts;
    const mergedVal = filtered.join(opts.separator);
    return [...keepIndices.map((i) => row[i] ?? ''), mergedVal];
  });

  return {
    output: unparseCsvData(outHeaders, outRows, { delimiter: parsed.delimiter }),
    headers: outHeaders,
    mergedRows: outRows.length
  };
}

export function handleCsvMissing(
  input: string,
  opts: {
    strategy: 'drop-row' | 'fill-value' | 'fill-mean' | 'fill-median' | 'fill-mode' | 'ffill' | 'bfill';
    fillValue?: string;
    targetColumns?: string[];
    treatAsMissing?: string[];
    delimiter?: string;
  }
) {
  const parsed = parseCsvData(input, { delimiter: opts.delimiter, hasHeader: true, skipEmptyLines: true });
  if (parsed.colCount === 0) {
    return { output: '', missingBefore: 0, missingAfter: 0, rowsDropped: 0, cellsFilled: 0, perColumnMissing: [] };
  }

  const missingSet = new Set((opts.treatAsMissing ?? ['', 'null', 'na', 'n/a', 'nan']).map((t) => t.toLowerCase()));
  const isMissing = (v: string) => missingSet.has(v.trim().toLowerCase());

  const targetCols = opts.targetColumns && opts.targetColumns.length > 0 ? new Set(opts.targetColumns) : new Set(parsed.headers);
  const targetIndices = new Set(parsed.headers.map((h, i) => (targetCols.has(h) ? i : -1)).filter((i) => i >= 0));

  const beforePerCol = parsed.headers.map((_, cIdx) => parsed.rows.filter((r) => isMissing(r[cIdx] ?? '')).length);
  const missingBefore = beforePerCol.reduce((a, b) => a + b, 0);

  let outRows = parsed.rows.map((r) => [...r]);
  let rowsDropped = 0;
  let cellsFilled = 0;

  if (opts.strategy === 'drop-row') {
    const kept = outRows.filter((row) => {
      for (const cIdx of targetIndices) {
        if (isMissing(row[cIdx] ?? '')) return false;
      }
      return true;
    });
    rowsDropped = outRows.length - kept.length;
    outRows = kept;
  } else {
    for (const cIdx of targetIndices) {
      const nonMissing = outRows.map((r) => r[cIdx] ?? '').filter((v) => !isMissing(v));
      let fillConst: string | null = null;

      if (opts.strategy === 'fill-value') {
        fillConst = opts.fillValue ?? '0';
      } else if (opts.strategy === 'fill-mean' || opts.strategy === 'fill-median') {
        const nums = nonMissing.map((v) => Number(v.trim())).filter((n) => Number.isFinite(n));
        if (nums.length > 0) {
          if (opts.strategy === 'fill-mean') {
            const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
            fillConst = String(Number(mean.toFixed(4)));
          } else {
            const s = [...nums].sort((a, b) => a - b);
            const mid = Math.floor(s.length / 2);
            const med = s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
            fillConst = String(Number(med.toFixed(4)));
          }
        }
      } else if (opts.strategy === 'fill-mode') {
        const freq = new Map<string, number>();
        for (const v of nonMissing) freq.set(v, (freq.get(v) ?? 0) + 1);
        let best = '';
        let bestCount = 0;
        for (const [val, cnt] of freq.entries()) {
          if (cnt > bestCount) {
            best = val;
            bestCount = cnt;
          }
        }
        if (bestCount > 0) fillConst = best;
      }

      if (fillConst !== null) {
        for (const row of outRows) {
          if (isMissing(row[cIdx] ?? '')) {
            row[cIdx] = fillConst;
            cellsFilled++;
          }
        }
      } else if (opts.strategy === 'ffill') {
        let lastValid = '';
        let hasValid = false;
        for (const row of outRows) {
          if (!isMissing(row[cIdx] ?? '')) {
            lastValid = row[cIdx];
            hasValid = true;
          } else if (hasValid) {
            row[cIdx] = lastValid;
            cellsFilled++;
          }
        }
      } else if (opts.strategy === 'bfill') {
        let nextValid = '';
        let hasValid = false;
        for (let i = outRows.length - 1; i >= 0; i--) {
          if (!isMissing(outRows[i][cIdx] ?? '')) {
            nextValid = outRows[i][cIdx];
            hasValid = true;
          } else if (hasValid) {
            outRows[i][cIdx] = nextValid;
            cellsFilled++;
          }
        }
      }
    }
  }

  const afterPerCol = parsed.headers.map((_, cIdx) => outRows.filter((r) => isMissing(r[cIdx] ?? '')).length);
  const missingAfter = afterPerCol.reduce((a, b) => a + b, 0);

  return {
    output: unparseCsvData(parsed.headers, outRows, { delimiter: parsed.delimiter }),
    missingBefore,
    missingAfter,
    rowsDropped,
    cellsFilled,
    perColumnMissing: parsed.headers.map((column, idx) => ({
      column,
      before: beforePerCol[idx],
      after: afterPerCol[idx]
    }))
  };
}

export type CsvFilterOperator =
  | 'none'
  | 'contains'
  | 'not-contains'
  | 'equals'
  | 'not-equals'
  | 'starts-with'
  | 'ends-with'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'is-empty'
  | 'not-empty'
  | 'regex';

export interface CsvSortFilterOptions {
  delimiter?: string;
  filterColumn?: string;
  filterOp?: CsvFilterOperator;
  filterValue?: string;
  caseSensitive?: boolean;
  sortColumn?: string;
  sortDir?: 'none' | 'asc' | 'desc';
  sortType?: 'auto' | 'text' | 'number' | 'date';
}

export function sortFilterCsv(input: string, opts: CsvSortFilterOptions = {}) {
  const parsed = parseCsvData(input, { delimiter: opts.delimiter, hasHeader: true, skipEmptyLines: true });
  if (parsed.colCount === 0) {
    return { output: '', totalRows: 0, matchedRows: 0, headers: [], rows: [] as string[][] };
  }

  let rows = [...parsed.rows];
  const filterOp = opts.filterOp ?? 'none';
  if (filterOp !== 'none' && opts.filterColumn) {
    const colIdx = parsed.headers.indexOf(opts.filterColumn);
    if (colIdx >= 0) {
      const needleRaw = opts.filterValue ?? '';
      const cs = opts.caseSensitive ?? false;
      const needle = cs ? needleRaw : needleRaw.toLowerCase();
      let regex: RegExp | null = null;
      if (filterOp === 'regex' && needleRaw.length <= 200) {
        try {
          regex = new RegExp(needleRaw, cs ? '' : 'i');
        } catch {
          regex = null;
        }
      }

      rows = rows.filter((row) => {
        const raw = row[colIdx] ?? '';
        const val = cs ? raw : raw.toLowerCase();
        switch (filterOp) {
          case 'contains':
            return val.includes(needle);
          case 'not-contains':
            return !val.includes(needle);
          case 'equals':
            return val === needle;
          case 'not-equals':
            return val !== needle;
          case 'starts-with':
            return val.startsWith(needle);
          case 'ends-with':
            return val.endsWith(needle);
          case 'is-empty':
            return raw.trim() === '';
          case 'not-empty':
            return raw.trim() !== '';
          case 'gt':
          case 'gte':
          case 'lt':
          case 'lte': {
            const a = Number(raw.trim());
            const b = Number(needleRaw.trim());
            if (!Number.isFinite(a) || !Number.isFinite(b) || raw.trim() === '' || needleRaw.trim() === '') return false;
            if (filterOp === 'gt') return a > b;
            if (filterOp === 'gte') return a >= b;
            if (filterOp === 'lt') return a < b;
            return a <= b;
          }
          case 'regex':
            return regex ? regex.test(raw) : false;
          default:
            return true;
        }
      });
    }
  }

  const sortDir = opts.sortDir ?? 'none';
  if (sortDir !== 'none' && opts.sortColumn) {
    const sIdx = parsed.headers.indexOf(opts.sortColumn);
    if (sIdx >= 0) {
      const sortType = opts.sortType ?? 'auto';
      const resolvedNumeric =
        sortType === 'number' ||
        (sortType === 'auto' &&
          rows.some((r) => (r[sIdx] ?? '').trim() !== '') &&
          rows.every((r) => {
            const t = (r[sIdx] ?? '').trim();
            return t === '' || STRICT_NUM_RE.test(t);
          }));

      rows = [...rows].sort((ra, rb) => {
        const a = (ra[sIdx] ?? '').trim();
        const b = (rb[sIdx] ?? '').trim();
        let cmp = 0;
        if (resolvedNumeric) {
          const na = a === '' ? Number.NEGATIVE_INFINITY : Number(a);
          const nb = b === '' ? Number.NEGATIVE_INFINITY : Number(b);
          cmp = na - nb;
        } else if (sortType === 'date') {
          const ta = Date.parse(a);
          const tb = Date.parse(b);
          cmp = (Number.isNaN(ta) ? 0 : ta) - (Number.isNaN(tb) ? 0 : tb);
        } else {
          cmp = a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
        }
        return sortDir === 'desc' ? -cmp : cmp;
      });
    }
  }

  return {
    output: unparseCsvData(parsed.headers, rows, { delimiter: parsed.delimiter }),
    totalRows: parsed.rowCount,
    matchedRows: rows.length,
    headers: parsed.headers,
    rows
  };
}

export function splitCsvColumn(
  input: string,
  opts: {
    column: string;
    splitBy: string;
    useRegex?: boolean;
    newColumns?: string[];
    maxParts?: number;
    dropOriginal?: boolean;
    trimParts?: boolean;
    delimiter?: string;
  }
) {
  const parsed = parseCsvData(input, { delimiter: opts.delimiter, hasHeader: true, skipEmptyLines: true });
  if (parsed.colCount === 0) return { output: '', headers: [], generatedColumns: [], rowCount: 0 };

  const colIdx = parsed.headers.indexOf(opts.column);
  if (colIdx < 0) {
    return {
      output: unparseCsvData(parsed.headers, parsed.rows, { delimiter: parsed.delimiter }),
      headers: parsed.headers,
      generatedColumns: [],
      rowCount: parsed.rowCount
    };
  }

  const trimParts = opts.trimParts ?? true;
  const maxParts = Math.max(2, Math.min(12, opts.maxParts ?? 2));
  let splitter: string | RegExp = opts.splitBy || ' ';
  if (opts.useRegex && opts.splitBy && opts.splitBy.length <= 200) {
    try {
      splitter = new RegExp(opts.splitBy);
    } catch {
      splitter = opts.splitBy;
    }
  }

  const splitRows = parsed.rows.map((row) => {
    const val = row[colIdx] ?? '';
    const rawParts = val.split(splitter);
    let parts: string[];
    if (rawParts.length > maxParts) {
      parts = [...rawParts.slice(0, maxParts - 1), rawParts.slice(maxParts - 1).join(typeof splitter === 'string' ? splitter : ' ')];
    } else {
      parts = rawParts;
    }
    return parts.map((p) => (trimParts ? p.trim() : p));
  });

  const actualPartCount = Math.max(
    opts.newColumns?.length ?? 0,
    splitRows.reduce((m, p) => Math.max(m, p.length), 2)
  );
  const generatedColumns = Array.from({ length: actualPartCount }, (_, i) => {
    const custom = opts.newColumns?.[i]?.trim();
    return custom || `${opts.column}_${i + 1}`;
  });

  const outHeaders: string[] = [];
  parsed.headers.forEach((h, i) => {
    if (i === colIdx) {
      if (!opts.dropOriginal) outHeaders.push(h);
      outHeaders.push(...generatedColumns);
    } else {
      outHeaders.push(h);
    }
  });

  const outRows = parsed.rows.map((row, rIdx) => {
    const outRow: string[] = [];
    row.forEach((cell, i) => {
      if (i === colIdx) {
        if (!opts.dropOriginal) outRow.push(cell);
        for (let p = 0; p < actualPartCount; p++) {
          outRow.push(splitRows[rIdx][p] ?? '');
        }
      } else {
        outRow.push(cell);
      }
    });
    return outRow;
  });

  return {
    output: unparseCsvData(outHeaders, outRows, { delimiter: parsed.delimiter }),
    headers: outHeaders,
    generatedColumns,
    rowCount: outRows.length
  };
}

function parseCellScalar(raw: string): unknown {
  const t = raw.trim();
  if (t === '') return '';
  if (t === 'null') return null;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(t)) {
    const n = Number(t);
    if (Number.isSafeInteger(n) || t.includes('.') || /[eE]/.test(t)) return n;
  }
  return raw;
}

export function csvToJson(
  input: string,
  opts: {
    delimiter?: string;
    hasHeader?: boolean;
    format?: 'array-of-objects' | '2d-array' | 'keyed-object' | 'ndjson';
    keyColumn?: string;
    parseTypes?: boolean;
    indent?: number;
  } = {}
) {
  const parsed = parseCsvData(input, { delimiter: opts.delimiter, hasHeader: opts.hasHeader ?? true, skipEmptyLines: true });
  if (parsed.colCount === 0) return { output: '[]', recordCount: 0 };

  const format = opts.format ?? 'array-of-objects';
  const parseTypes = opts.parseTypes ?? true;
  const indent = opts.indent ?? 2;
  const conv = (v: string) => (parseTypes ? parseCellScalar(v) : v);

  if (format === '2d-array') {
    const matrix = parsed.hasHeader
      ? [parsed.headers, ...parsed.rows.map((r) => r.map(conv))]
      : parsed.rows.map((r) => r.map(conv));
    return { output: JSON.stringify(matrix, null, indent), recordCount: parsed.rowCount };
  }

  const objects = parsed.rows.map((row) => {
    const obj: Record<string, unknown> = {};
    parsed.headers.forEach((h, i) => {
      obj[h] = conv(row[i] ?? '');
    });
    return obj;
  });

  if (format === 'ndjson') {
    return {
      output: objects.map((o) => JSON.stringify(o)).join('\n'),
      recordCount: objects.length
    };
  }

  if (format === 'keyed-object') {
    const keyCol = opts.keyColumn && parsed.headers.includes(opts.keyColumn) ? opts.keyColumn : parsed.headers[0];
    const keyed: Record<string, Record<string, unknown>> = {};
    objects.forEach((obj, idx) => {
      const k = String(obj[keyCol] ?? idx);
      keyed[k] = obj;
    });
    return { output: JSON.stringify(keyed, null, indent), recordCount: objects.length };
  }

  return { output: JSON.stringify(objects, null, indent), recordCount: objects.length };
}

export interface CsvValidationIssue {
  severity: 'error' | 'warning';
  row?: number;
  column?: string;
  message: string;
}

export interface CsvValidationResult {
  valid: boolean;
  errors: CsvValidationIssue[];
  warnings: CsvValidationIssue[];
  summary: {
    rowCount: number;
    colCount: number;
    delimiter: string;
    hasBom: boolean;
    jaggedRowCount: number;
    emptyCellCount: number;
  };
}

export function validateCsv(
  input: string,
  opts: {
    delimiter?: string;
    hasHeader?: boolean;
    requireUniqueHeaders?: boolean;
    allowEmptyCells?: boolean;
    minColumns?: number;
    maxColumns?: number;
  } = {}
): CsvValidationResult {
  const errors: CsvValidationIssue[] = [];
  const warnings: CsvValidationIssue[] = [];

  if (!input.trim()) {
    errors.push({ severity: 'error', message: 'CSV input is empty.' });
    return {
      valid: false,
      errors,
      warnings,
      summary: { rowCount: 0, colCount: 0, delimiter: ',', hasBom: false, jaggedRowCount: 0, emptyCellCount: 0 }
    };
  }

  const hasBom = input.startsWith('\uFEFF');
  const cleanText = hasBom ? input.slice(1) : input;
  const hasHeader = opts.hasHeader ?? true;
  const explicitDelim = opts.delimiter ? decodeDelimiterToken(opts.delimiter) : '';

  const rawParsed = Papa.parse<string[]>(cleanText, {
    delimiter: explicitDelim,
    header: false,
    skipEmptyLines: false,
    delimitersToGuess: [',', '\t', '|', ';', ':']
  });

  const rows = rawParsed.data.map((r) => (Array.isArray(r) ? r : [String(r)]));
  if (rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '' && cleanText.endsWith('\n')) {
    rows.pop();
  }

  const delimiter = explicitDelim || rawParsed.meta.delimiter || ',';
  const expectedCols = rows[0]?.length ?? 0;

  for (const err of rawParsed.errors) {
    if (err.code === 'UndetectableDelimiter' && expectedCols <= 1) continue;
    errors.push({
      severity: 'error',
      row: typeof err.row === 'number' ? err.row + 1 : undefined,
      message: `${err.code}: ${err.message}`
    });
  }

  if (hasBom) {
    warnings.push({ severity: 'warning', row: 1, message: 'UTF-8 BOM detected at start of file.' });
  }

  if (hasHeader && rows.length > 0) {
    const hdr = rows[0];
    const seen = new Map<string, number>();
    hdr.forEach((colName, idx) => {
      const trimmed = colName.trim();
      if (!trimmed) {
        errors.push({ severity: 'error', row: 1, message: `Header column #${idx + 1} is empty.` });
      }
      if (opts.requireUniqueHeaders ?? true) {
        const prev = seen.get(trimmed);
        if (prev !== undefined && trimmed) {
          errors.push({ severity: 'error', row: 1, column: trimmed, message: `Duplicate header "${trimmed}" (first seen at column #${prev + 1}).` });
        } else {
          seen.set(trimmed, idx);
        }
      }
    });
  }

  if (opts.minColumns && expectedCols < opts.minColumns) {
    errors.push({ severity: 'error', message: `Expected at least ${opts.minColumns} columns, found ${expectedCols}.` });
  }
  if (opts.maxColumns && expectedCols > opts.maxColumns) {
    errors.push({ severity: 'error', message: `Expected at most ${opts.maxColumns} columns, found ${expectedCols}.` });
  }

  let jaggedRowCount = 0;
  let emptyCellCount = 0;
  const startRow = hasHeader ? 1 : 0;

  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    if (row.length !== expectedCols) {
      jaggedRowCount++;
      errors.push({
        severity: 'error',
        row: r + 1,
        message: `Row ${r + 1} has ${row.length} column(s), expected ${expectedCols}.`
      });
    }
    row.forEach((cell, cIdx) => {
      if (String(cell ?? '').trim() === '') {
        emptyCellCount++;
        if (opts.allowEmptyCells === false) {
          errors.push({
            severity: 'error',
            row: r + 1,
            column: rows[0]?.[cIdx] || `col_${cIdx + 1}`,
            message: `Empty cell at row ${r + 1}, column "${rows[0]?.[cIdx] || `col_${cIdx + 1}`}".`
          });
        }
      }
    });
  }

  if (emptyCellCount > 0 && opts.allowEmptyCells !== false) {
    warnings.push({ severity: 'warning', message: `${emptyCellCount} empty cell(s) detected across dataset.` });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      rowCount: Math.max(0, rows.length - startRow),
      colCount: expectedCols,
      delimiter,
      hasBom,
      jaggedRowCount,
      emptyCellCount
    }
  };
}

export type ChartKind = 'bar' | 'line' | 'pie' | 'scatter';
export type ChartAggregation = 'none' | 'sum' | 'avg' | 'count';

export interface CsvChartSeries {
  name: string;
  values: number[];
}

export interface CsvChartDataset {
  labels: string[];
  xNumeric?: number[];
  series: CsvChartSeries[];
  minValue: number;
  maxValue: number;
}

export function buildChartDataFromCsv(
  input: string,
  opts: {
    xColumn: string;
    yColumns: string[];
    chartType: ChartKind;
    aggregation?: ChartAggregation;
    maxPoints?: number;
    delimiter?: string;
  }
): CsvChartDataset {
  const parsed = parseCsvData(input, { delimiter: opts.delimiter, hasHeader: true, skipEmptyLines: true });
  if (parsed.colCount === 0 || parsed.rowCount === 0) {
    return { labels: [], series: [], minValue: 0, maxValue: 0 };
  }

  const xIdx = parsed.headers.indexOf(opts.xColumn);
  const resolvedXIdx = xIdx >= 0 ? xIdx : 0;
  const yIndices = opts.yColumns
    .map((c) => ({ name: c, idx: parsed.headers.indexOf(c) }))
    .filter((entry) => entry.idx >= 0);

  if (yIndices.length === 0) {
    const fallbackIdx = parsed.headers.findIndex((_, i) => i !== resolvedXIdx);
    if (fallbackIdx >= 0) yIndices.push({ name: parsed.headers[fallbackIdx], idx: fallbackIdx });
    else yIndices.push({ name: parsed.headers[0], idx: 0 });
  }

  const agg = opts.aggregation ?? 'none';
  const maxPoints = opts.maxPoints ?? 60;

  let labels: string[] = [];
  let series: CsvChartSeries[] = [];
  let xNumeric: number[] | undefined;

  if (agg !== 'none' && opts.chartType !== 'scatter') {
    const groups = new Map<string, number[][]>();
    for (const row of parsed.rows) {
      const label = (row[resolvedXIdx] ?? '').trim() || '(empty)';
      if (!groups.has(label)) groups.set(label, yIndices.map(() => []));
      const bucket = groups.get(label)!;
      yIndices.forEach((y, sIdx) => {
        const num = Number((row[y.idx] ?? '').trim());
        if (Number.isFinite(num) && (row[y.idx] ?? '').trim() !== '') {
          bucket[sIdx].push(num);
        } else if (agg === 'count') {
          bucket[sIdx].push(1);
        }
      });
    }
    const entries = Array.from(groups.entries()).slice(0, maxPoints);
    labels = entries.map(([k]) => k);
    series = yIndices.map((y, sIdx) => ({
      name: agg === 'count' ? `${y.name} (count)` : y.name,
      values: entries.map(([, bucket]) => {
        const arr = bucket[sIdx];
        if (agg === 'count') return arr.length;
        if (arr.length === 0) return 0;
        const sum = arr.reduce((a, b) => a + b, 0);
        return agg === 'avg' ? Number((sum / arr.length).toFixed(4)) : Number(sum.toFixed(4));
      })
    }));
  } else {
    const slice = parsed.rows.slice(0, maxPoints);
    labels = slice.map((r, i) => (r[resolvedXIdx] ?? '').trim() || `Row ${i + 1}`);
    if (opts.chartType === 'scatter') {
      xNumeric = slice.map((r, i) => {
        const n = Number((r[resolvedXIdx] ?? '').trim());
        return Number.isFinite(n) && (r[resolvedXIdx] ?? '').trim() !== '' ? n : i + 1;
      });
    }
    series = yIndices.map((y) => ({
      name: y.name,
      values: slice.map((r) => {
        const n = Number((r[y.idx] ?? '').trim());
        return Number.isFinite(n) ? n : 0;
      })
    }));
  }

  const allVals = series.flatMap((s) => s.values);
  const minValue = allVals.length ? Math.min(0, ...allVals) : 0;
  const maxValue = allVals.length ? Math.max(...allVals) : 0;

  return { labels, xNumeric, series, minValue, maxValue };
}

// ============================================================================
// JSON Engine (Formatting, Validation, YAML/CSV, Diff, Schema Draft-07/2020-12)
// ============================================================================

export interface JsonMetrics {
  valid: boolean;
  byteSize: number;
  charCount: number;
  lineCount: number;
  keyCount: number;
  maxDepth: number;
  nodeCount: number;
  objectCount: number;
  arrayCount: number;
  primitiveCount: number;
  rootType: string;
}

export interface JsonValidationResult {
  valid: boolean;
  value?: unknown;
  error?: {
    message: string;
    line: number;
    column: number;
    offset: number;
    snippet: string;
  };
  metrics: JsonMetrics;
}

function stripJsonCommentsAndTrailingCommas(raw: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < raw.length && raw[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) {
        if (raw[i] === '\n') out += '\n';
        i++;
      }
      i++;
      continue;
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}

function computeJsonMetrics(raw: string, parsed: unknown, valid: boolean): JsonMetrics {
  const base: JsonMetrics = {
    valid,
    byteSize: utf8ByteLength(raw),
    charCount: raw.length,
    lineCount: raw ? raw.split(/\r?\n/).length : 0,
    keyCount: 0,
    maxDepth: 0,
    nodeCount: 0,
    objectCount: 0,
    arrayCount: 0,
    primitiveCount: 0,
    rootType: valid ? (Array.isArray(parsed) ? 'array' : parsed === null ? 'null' : typeof parsed) : 'invalid'
  };

  if (!valid) return base;

  const walk = (node: unknown, depth: number) => {
    base.nodeCount++;
    if (depth > base.maxDepth) base.maxDepth = depth;
    if (Array.isArray(node)) {
      base.arrayCount++;
      for (const item of node) walk(item, depth + 1);
    } else if (node !== null && typeof node === 'object') {
      base.objectCount++;
      const entries = Object.entries(node as Record<string, unknown>);
      base.keyCount += entries.length;
      for (const [, val] of entries) walk(val, depth + 1);
    } else {
      base.primitiveCount++;
    }
  };
  walk(parsed, 1);
  return base;
}

function scanJsonSyntaxOffset(raw: string): number {
  let i = 0;
  const len = raw.length;
  const skipWs = () => {
    while (i < len && (raw[i] === ' ' || raw[i] === '\t' || raw[i] === '\n' || raw[i] === '\r')) i++;
  };
  const parseString = (): boolean => {
    if (raw[i] !== '"') return false;
    i++;
    while (i < len) {
      const ch = raw[i];
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '"') {
        i++;
        return true;
      }
      if (ch.charCodeAt(0) < 0x20) return false;
      i++;
    }
    return false;
  };
  const parseValue = (): boolean => {
    skipWs();
    if (i >= len) return false;
    const ch = raw[i];
    if (ch === '"') return parseString();
    if (ch === '{') {
      i++;
      skipWs();
      if (raw[i] === '}') {
        i++;
        return true;
      }
      while (i < len) {
        skipWs();
        if (!parseString()) return false;
        skipWs();
        if (raw[i] !== ':') return false;
        i++;
        if (!parseValue()) return false;
        skipWs();
        if (raw[i] === ',') {
          i++;
          continue;
        }
        if (raw[i] === '}') {
          i++;
          return true;
        }
        return false;
      }
      return false;
    }
    if (ch === '[') {
      i++;
      skipWs();
      if (raw[i] === ']') {
        i++;
        return true;
      }
      while (i < len) {
        if (!parseValue()) return false;
        skipWs();
        if (raw[i] === ',') {
          i++;
          continue;
        }
        if (raw[i] === ']') {
          i++;
          return true;
        }
        return false;
      }
      return false;
    }
    if (raw.startsWith('true', i)) {
      i += 4;
      return true;
    }
    if (raw.startsWith('false', i)) {
      i += 5;
      return true;
    }
    if (raw.startsWith('null', i)) {
      i += 4;
      return true;
    }
    const numMatch = raw.slice(i).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
    if (numMatch) {
      i += numMatch[0].length;
      return true;
    }
    return false;
  };
  parseValue();
  skipWs();
  return Math.min(i, Math.max(0, len - 1));
}

function locateJsonError(raw: string, message: string) {
  const posMatch = message.match(/position\s+(\d+)/i);
  const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  let offset = posMatch ? Number(posMatch[1]) : -1;
  let line = lineColMatch ? Number(lineColMatch[1]) : 1;
  let column = lineColMatch ? Number(lineColMatch[2]) : 1;

  if (offset < 0 && !lineColMatch) {
    offset = scanJsonSyntaxOffset(raw);
  }

  if (offset >= 0) {
    line = 1;
    column = 1;
    for (let i = 0; i < Math.min(offset, raw.length); i++) {
      if (raw[i] === '\n') {
        line++;
        column = 1;
      } else {
        column++;
      }
    }
  } else if (lineColMatch) {
    const lines = raw.split('\n');
    offset = 0;
    for (let i = 0; i < Math.min(line - 1, lines.length); i++) {
      offset += lines[i].length + 1;
    }
    offset += column - 1;
  }

  const lines = raw.split(/\r?\n/);
  const targetLine = lines[line - 1] ?? '';
  const pointer = `${' '.repeat(Math.max(0, column - 1))}^`;
  const snippet = `${line} | ${targetLine}\n${' '.repeat(String(line).length)} | ${pointer}`;

  return { message, line, column, offset, snippet };
}

export function validateJson(
  input: string,
  opts: { allowComments?: boolean; allowTrailingCommas?: boolean } = {}
): JsonValidationResult {
  if (!input.trim()) {
    return {
      valid: false,
      error: { message: 'JSON input is empty.', line: 1, column: 1, offset: 0, snippet: '1 | ' },
      metrics: computeJsonMetrics(input, undefined, false)
    };
  }

  const source = opts.allowComments || opts.allowTrailingCommas ? stripJsonCommentsAndTrailingCommas(input) : input;
  try {
    const value = JSON.parse(source);
    return { valid: true, value, metrics: computeJsonMetrics(input, value, true) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON';
    return {
      valid: false,
      error: locateJsonError(source, msg),
      metrics: computeJsonMetrics(input, undefined, false)
    };
  }
}

export function sortObjectKeysDeep(value: unknown, order: 'asc' | 'desc' = 'asc'): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortObjectKeysDeep(item, order));
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(value as Record<string, unknown>).sort((a, b) =>
      order === 'asc' ? a.localeCompare(b) : b.localeCompare(a)
    );
    for (const k of keys) {
      sorted[k] = sortObjectKeysDeep((value as Record<string, unknown>)[k], order);
    }
    return sorted;
  }
  return value;
}

export function formatJson(
  input: string,
  opts: { indent?: '2' | '4' | 'tab' | 'min'; sortKeys?: boolean; trailingNewline?: boolean } = {}
) {
  const check = validateJson(input);
  if (!check.valid) {
    return {
      output: '',
      error: check.error ? `Line ${check.error.line}, Col ${check.error.column}: ${check.error.message}` : 'Invalid JSON',
      metrics: check.metrics
    };
  }
  const value = opts.sortKeys ? sortObjectKeysDeep(check.value, 'asc') : check.value;
  const indentChoice = opts.indent ?? '2';
  const space = indentChoice === 'min' ? undefined : indentChoice === 'tab' ? '\t' : Number(indentChoice);
  let output = JSON.stringify(value, null, space);
  if (opts.trailingNewline) output += '\n';
  return { output, metrics: computeJsonMetrics(output, value, true) };
}

export function jsonToYaml(input: string, opts: { indent?: number; sortKeys?: boolean } = {}) {
  const check = validateJson(input);
  if (!check.valid) {
    return { output: '', error: check.error?.message ?? 'Invalid JSON' };
  }
  const output = yamlDump(check.value, {
    indent: opts.indent ?? 2,
    sortKeys: opts.sortKeys ?? false,
    lineWidth: -1,
    noRefs: true
  });
  return { output };
}

export function yamlToJson(input: string, opts: { indent?: number } = {}) {
  if (!input.trim()) return { output: '', error: 'Input is empty.' };
  try {
    const loaded = yamlLoad(input);
    return { output: JSON.stringify(loaded, null, opts.indent ?? 2) };
  } catch (err) {
    return { output: '', error: err instanceof Error ? err.message : 'Invalid YAML' };
  }
}

function flattenRecord(obj: Record<string, unknown>, prefix: string, sep: string, arrayMode: 'join' | 'json', out: Record<string, string>) {
  for (const [k, val] of Object.entries(obj)) {
    const key = prefix ? `${prefix}${sep}${k}` : k;
    if (val === null || val === undefined) {
      out[key] = '';
    } else if (Array.isArray(val)) {
      if (arrayMode === 'join' && val.every((x) => x === null || typeof x !== 'object')) {
        out[key] = val.map((x) => (x == null ? '' : String(x))).join('; ');
      } else {
        out[key] = JSON.stringify(val);
      }
    } else if (typeof val === 'object') {
      flattenRecord(val as Record<string, unknown>, key, sep, arrayMode, out);
    } else {
      out[key] = String(val);
    }
  }
}

export function jsonToCsv(
  input: string,
  opts: { delimiter?: string; flattenNested?: boolean; flattenDelimiter?: string; includeHeader?: boolean; arrayMode?: 'join' | 'json' } = {}
) {
  const check = validateJson(input);
  if (!check.valid) {
    return { output: '', headers: [] as string[], rows: [] as string[][], error: check.error?.message ?? 'Invalid JSON' };
  }

  let items: unknown[] = [];
  if (Array.isArray(check.value)) {
    items = check.value;
  } else if (check.value !== null && typeof check.value === 'object') {
    const obj = check.value as Record<string, unknown>;
    const arrayProp = Object.values(obj).find((v) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object');
    items = Array.isArray(arrayProp) ? arrayProp : [obj];
  } else {
    items = [{ value: check.value }];
  }

  if (items.length === 0) {
    return { output: '', headers: [] as string[], rows: [] as string[][] };
  }

  const flatten = opts.flattenNested ?? true;
  const flatSep = opts.flattenDelimiter ?? '.';
  const arrayMode = opts.arrayMode ?? 'join';

  const flatRows: Record<string, string>[] = items.map((item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return { value: item == null ? '' : typeof item === 'object' ? JSON.stringify(item) : String(item) };
    }
    const rec: Record<string, string> = {};
    if (flatten) {
      flattenRecord(item as Record<string, unknown>, '', flatSep, arrayMode, rec);
    } else {
      for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
        rec[k] = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      }
    }
    return rec;
  });

  const headerSet = new Set<string>();
  for (const rec of flatRows) {
    for (const k of Object.keys(rec)) headerSet.add(k);
  }
  const headers = Array.from(headerSet);
  const rows = flatRows.map((rec) => headers.map((h) => rec[h] ?? ''));
  const output = unparseCsvData(headers, rows, {
    delimiter: opts.delimiter ?? ',',
    header: opts.includeHeader ?? true
  });

  return { output, headers, rows };
}

export interface JsonDiffItem {
  path: string;
  kind: 'added' | 'removed' | 'changed' | 'type-changed';
  leftValue?: unknown;
  rightValue?: unknown;
}

export interface JsonDiffResult {
  valid: boolean;
  error?: string;
  identical: boolean;
  items: JsonDiffItem[];
  counts: { added: number; removed: number; changed: number; total: number };
  unifiedLines: Array<{ type: 'added' | 'removed' | 'context'; text: string }>;
}

function canonicalSortForDiff(value: unknown, sortKeys: boolean, sortArrays: boolean): unknown {
  if (Array.isArray(value)) {
    const mapped = value.map((v) => canonicalSortForDiff(v, sortKeys, sortArrays));
    if (sortArrays) {
      return [...mapped].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    }
    return mapped;
  }
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = sortKeys ? Object.keys(obj).sort() : Object.keys(obj);
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = canonicalSortForDiff(obj[k], sortKeys, sortArrays);
    return out;
  }
  return value;
}

function collectStructuralDiff(left: unknown, right: unknown, path: string, out: JsonDiffItem[]) {
  if (Object.is(left, right)) return;

  const leftType = Array.isArray(left) ? 'array' : left === null ? 'null' : typeof left;
  const rightType = Array.isArray(right) ? 'array' : right === null ? 'null' : typeof right;

  if (leftType !== rightType) {
    out.push({ path, kind: 'type-changed', leftValue: left, rightValue: right });
    return;
  }

  if (leftType === 'array') {
    const la = left as unknown[];
    const ra = right as unknown[];
    const maxLen = Math.max(la.length, ra.length);
    for (let i = 0; i < maxLen; i++) {
      const p = `${path}[${i}]`;
      if (i >= la.length) out.push({ path: p, kind: 'added', rightValue: ra[i] });
      else if (i >= ra.length) out.push({ path: p, kind: 'removed', leftValue: la[i] });
      else collectStructuralDiff(la[i], ra[i], p, out);
    }
    return;
  }

  if (leftType === 'object') {
    const lo = left as Record<string, unknown>;
    const ro = right as Record<string, unknown>;
    const keys = Array.from(new Set([...Object.keys(lo), ...Object.keys(ro)]));
    for (const k of keys) {
      const p = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`;
      if (!(k in lo)) out.push({ path: p, kind: 'added', rightValue: ro[k] });
      else if (!(k in ro)) out.push({ path: p, kind: 'removed', leftValue: lo[k] });
      else collectStructuralDiff(lo[k], ro[k], p, out);
    }
    return;
  }

  out.push({ path, kind: 'changed', leftValue: left, rightValue: right });
}

export function diffJson(
  leftRaw: string,
  rightRaw: string,
  opts: { ignoreKeyOrder?: boolean; ignoreArrayOrder?: boolean } = {}
): JsonDiffResult {
  const leftVal = validateJson(leftRaw);
  const rightVal = validateJson(rightRaw);

  if (!leftVal.valid || !rightVal.valid) {
    const errParts: string[] = [];
    if (!leftVal.valid) errParts.push(`Left JSON error (L${leftVal.error?.line}:${leftVal.error?.column}): ${leftVal.error?.message}`);
    if (!rightVal.valid) errParts.push(`Right JSON error (L${rightVal.error?.line}:${rightVal.error?.column}): ${rightVal.error?.message}`);
    return {
      valid: false,
      error: errParts.join(' | '),
      identical: false,
      items: [],
      counts: { added: 0, removed: 0, changed: 0, total: 0 },
      unifiedLines: []
    };
  }

  const ignoreKeyOrder = opts.ignoreKeyOrder ?? true;
  const ignoreArrayOrder = opts.ignoreArrayOrder ?? false;
  const normLeft = canonicalSortForDiff(leftVal.value, ignoreKeyOrder, ignoreArrayOrder);
  const normRight = canonicalSortForDiff(rightVal.value, ignoreKeyOrder, ignoreArrayOrder);

  const items: JsonDiffItem[] = [];
  collectStructuralDiff(normLeft, normRight, '$', items);

  const counts = {
    added: items.filter((i) => i.kind === 'added').length,
    removed: items.filter((i) => i.kind === 'removed').length,
    changed: items.filter((i) => i.kind === 'changed' || i.kind === 'type-changed').length,
    total: items.length
  };

  const parts = ignoreKeyOrder
    ? diffJsonLib(normLeft as object, normRight as object)
    : diffLines(JSON.stringify(normLeft, null, 2), JSON.stringify(normRight, null, 2));

  const unifiedLines: Array<{ type: 'added' | 'removed' | 'context'; text: string }> = [];
  for (const part of parts) {
    const type: 'added' | 'removed' | 'context' = part.added ? 'added' : part.removed ? 'removed' : 'context';
    const lines = part.value.replace(/\n$/, '').split('\n');
    for (const line of lines) unifiedLines.push({ type, text: line });
  }

  return {
    valid: true,
    identical: items.length === 0,
    items,
    counts,
    unifiedLines
  };
}

// ============================================================================
// JSON Schema Draft-07 & 2020-12 Validator + Inferencer
// ============================================================================

export interface SchemaValidationError {
  instancePath: string;
  schemaPath: string;
  keyword: string;
  message: string;
}

export interface JsonSchemaValidationResult {
  valid: boolean;
  errors: SchemaValidationError[];
  checkedNodes: number;
  error?: string;
}

function getJsonTypeName(val: unknown): string {
  if (val === null) return 'null';
  if (Array.isArray(val)) return 'array';
  if (typeof val === 'number') return Number.isInteger(val) ? 'integer' : 'number';
  return typeof val;
}

function matchesSchemaType(val: unknown, expected: string): boolean {
  const actual = getJsonTypeName(val);
  if (expected === 'number') return actual === 'number' || actual === 'integer';
  return actual === expected;
}

function deepEqualJson(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, idx) => deepEqualJson(item, b[idx]));
  }
  if (!Array.isArray(a) && !Array.isArray(b) && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a as object);
    const kb = Object.keys(b as object);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => k in (b as object) && deepEqualJson((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return false;
}

function checkStringFormat(val: string, fmt: string): boolean {
  switch (fmt) {
    case 'email':
      return EMAIL_RE.test(val);
    case 'uri':
    case 'url':
      try {
        new URL(val);
        return true;
      } catch {
        return false;
      }
    case 'uuid':
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val);
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(val) && !Number.isNaN(Date.parse(val));
    case 'date-time':
      return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(val) && !Number.isNaN(Date.parse(val));
    case 'ipv4':
      return /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/.test(val);
    case 'ipv6':
      return /^([0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}$/i.test(val);
    default:
      return true;
  }
}

function resolvePointer(root: Record<string, unknown>, ref: string): unknown {
  if (!ref.startsWith('#/')) return undefined;
  const parts = ref
    .slice(2)
    .split('/')
    .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  let curr: unknown = root;
  for (const part of parts) {
    if (curr && typeof curr === 'object' && part in (curr as Record<string, unknown>)) {
      curr = (curr as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return curr;
}

export function validateJsonSchema(dataRaw: string, schemaRaw: string): JsonSchemaValidationResult {
  const dataParsed = validateJson(dataRaw);
  const schemaParsed = validateJson(schemaRaw);
  if (!dataParsed.valid || !schemaParsed.valid) {
    const msgs: string[] = [];
    if (!dataParsed.valid) msgs.push(`Data JSON error: ${dataParsed.error?.message}`);
    if (!schemaParsed.valid) msgs.push(`Schema JSON error: ${schemaParsed.error?.message}`);
    return { valid: false, errors: [], checkedNodes: 0, error: msgs.join(' | ') };
  }

  const rootSchema = schemaParsed.value;
  if (typeof rootSchema !== 'boolean' && (rootSchema === null || typeof rootSchema !== 'object' || Array.isArray(rootSchema))) {
    return { valid: false, errors: [], checkedNodes: 0, error: 'Root schema must be a JSON object or boolean.' };
  }

  let checkedNodes = 0;

  const validateNode = (
    val: unknown,
    schemaNode: unknown,
    rootObj: Record<string, unknown>,
    instancePath: string,
    schemaPath: string,
    depth: number
  ): SchemaValidationError[] => {
    if (depth > 40) return [];
    checkedNodes++;
    if (typeof schemaNode === 'boolean') {
      return schemaNode
        ? []
        : [{ instancePath, schemaPath, keyword: 'boolean', message: 'Value disallowed by false schema.' }];
    }
    if (!schemaNode || typeof schemaNode !== 'object' || Array.isArray(schemaNode)) return [];

    const s = schemaNode as Record<string, unknown>;
    const errs: SchemaValidationError[] = [];

    if (typeof s.$ref === 'string') {
      const target = resolvePointer(rootObj, s.$ref);
      if (target !== undefined) {
        errs.push(...validateNode(val, target, rootObj, instancePath, `${schemaPath}/$ref`, depth + 1));
      } else {
        errs.push({ instancePath, schemaPath: `${schemaPath}/$ref`, keyword: '$ref', message: `Unresolved $ref: ${s.$ref}` });
      }
    }

    if (s.nullable === true && val === null) {
      return errs;
    }

    if (s.type !== undefined) {
      const allowed = Array.isArray(s.type) ? s.type.map(String) : [String(s.type)];
      if (!allowed.some((t) => matchesSchemaType(val, t))) {
        errs.push({
          instancePath,
          schemaPath: `${schemaPath}/type`,
          keyword: 'type',
          message: `Expected ${allowed.join(' | ')}, got ${getJsonTypeName(val)}.`
        });
      }
    }

    if (Array.isArray(s.enum)) {
      if (!s.enum.some((item) => deepEqualJson(val, item))) {
        errs.push({
          instancePath,
          schemaPath: `${schemaPath}/enum`,
          keyword: 'enum',
          message: `Value must match one of enum values (${s.enum.map((x) => JSON.stringify(x)).join(', ')}).`
        });
      }
    }

    if ('const' in s && !deepEqualJson(val, s.const)) {
      errs.push({
        instancePath,
        schemaPath: `${schemaPath}/const`,
        keyword: 'const',
        message: `Value must equal ${JSON.stringify(s.const)}.`
      });
    }

    if (typeof val === 'string') {
      if (typeof s.minLength === 'number' && val.length < s.minLength) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/minLength`, keyword: 'minLength', message: `String length ${val.length} < minLength ${s.minLength}.` });
      }
      if (typeof s.maxLength === 'number' && val.length > s.maxLength) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/maxLength`, keyword: 'maxLength', message: `String length ${val.length} > maxLength ${s.maxLength}.` });
      }
      if (typeof s.pattern === 'string' && s.pattern.length <= 300) {
        try {
          if (!new RegExp(s.pattern).test(val)) {
            errs.push({ instancePath, schemaPath: `${schemaPath}/pattern`, keyword: 'pattern', message: `String does not match pattern /${s.pattern}/.` });
          }
        } catch {
          // Ignore invalid schema regex
        }
      }
      if (typeof s.format === 'string' && !checkStringFormat(val, s.format)) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/format`, keyword: 'format', message: `String fails "${s.format}" format check.` });
      }
    }

    if (typeof val === 'number') {
      if (typeof s.minimum === 'number') {
        const exclusive = s.exclusiveMinimum === true;
        if (exclusive ? val <= s.minimum : val < s.minimum) {
          errs.push({ instancePath, schemaPath: `${schemaPath}/minimum`, keyword: 'minimum', message: `Value ${val} must be ${exclusive ? '>' : '>='} ${s.minimum}.` });
        }
      }
      if (typeof s.exclusiveMinimum === 'number' && val <= s.exclusiveMinimum) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/exclusiveMinimum`, keyword: 'exclusiveMinimum', message: `Value ${val} must be > ${s.exclusiveMinimum}.` });
      }
      if (typeof s.maximum === 'number') {
        const exclusive = s.exclusiveMaximum === true;
        if (exclusive ? val >= s.maximum : val > s.maximum) {
          errs.push({ instancePath, schemaPath: `${schemaPath}/maximum`, keyword: 'maximum', message: `Value ${val} must be ${exclusive ? '<' : '<='} ${s.maximum}.` });
        }
      }
      if (typeof s.exclusiveMaximum === 'number' && val >= s.exclusiveMaximum) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/exclusiveMaximum`, keyword: 'exclusiveMaximum', message: `Value ${val} must be < ${s.exclusiveMaximum}.` });
      }
      if (typeof s.multipleOf === 'number' && s.multipleOf > 0) {
        const rem = Math.abs(val / s.multipleOf - Math.round(val / s.multipleOf));
        if (rem > 1e-9) {
          errs.push({ instancePath, schemaPath: `${schemaPath}/multipleOf`, keyword: 'multipleOf', message: `Value ${val} is not a multiple of ${s.multipleOf}.` });
        }
      }
    }

    if (Array.isArray(val)) {
      if (typeof s.minItems === 'number' && val.length < s.minItems) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/minItems`, keyword: 'minItems', message: `Array has ${val.length} items, minimum is ${s.minItems}.` });
      }
      if (typeof s.maxItems === 'number' && val.length > s.maxItems) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/maxItems`, keyword: 'maxItems', message: `Array has ${val.length} items, maximum is ${s.maxItems}.` });
      }
      if (s.uniqueItems === true) {
        for (let i = 0; i < val.length; i++) {
          for (let j = i + 1; j < val.length; j++) {
            if (deepEqualJson(val[i], val[j])) {
              errs.push({ instancePath: `${instancePath}/${j}`, schemaPath: `${schemaPath}/uniqueItems`, keyword: 'uniqueItems', message: `Duplicate array item at index ${j}.` });
              break;
            }
          }
        }
      }
      if (Array.isArray(s.prefixItems)) {
        val.forEach((item, i) => {
          if (i < (s.prefixItems as unknown[]).length) {
            errs.push(...validateNode(item, (s.prefixItems as unknown[])[i], rootObj, `${instancePath}/${i}`, `${schemaPath}/prefixItems/${i}`, depth + 1));
          } else if (s.items !== undefined) {
            errs.push(...validateNode(item, s.items, rootObj, `${instancePath}/${i}`, `${schemaPath}/items`, depth + 1));
          }
        });
      } else if (Array.isArray(s.items)) {
        val.forEach((item, i) => {
          if (i < (s.items as unknown[]).length) {
            errs.push(...validateNode(item, (s.items as unknown[])[i], rootObj, `${instancePath}/${i}`, `${schemaPath}/items/${i}`, depth + 1));
          } else if (s.additionalItems !== undefined) {
            errs.push(...validateNode(item, s.additionalItems, rootObj, `${instancePath}/${i}`, `${schemaPath}/additionalItems`, depth + 1));
          }
        });
      } else if (s.items !== undefined) {
        val.forEach((item, i) => {
          errs.push(...validateNode(item, s.items, rootObj, `${instancePath}/${i}`, `${schemaPath}/items`, depth + 1));
        });
      }
      if (s.contains !== undefined) {
        const matched = val.some((item) => validateNode(item, s.contains, rootObj, instancePath, `${schemaPath}/contains`, depth + 1).length === 0);
        if (!matched) {
          errs.push({ instancePath, schemaPath: `${schemaPath}/contains`, keyword: 'contains', message: 'Array contains no item matching the "contains" schema.' });
        }
      }
    }

    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      const keys = Object.keys(obj);
      if (typeof s.minProperties === 'number' && keys.length < s.minProperties) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/minProperties`, keyword: 'minProperties', message: `Object has ${keys.length} properties, minimum is ${s.minProperties}.` });
      }
      if (typeof s.maxProperties === 'number' && keys.length > s.maxProperties) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/maxProperties`, keyword: 'maxProperties', message: `Object has ${keys.length} properties, maximum is ${s.maxProperties}.` });
      }
      if (Array.isArray(s.required)) {
        for (const reqKey of s.required) {
          if (!(String(reqKey) in obj)) {
            errs.push({ instancePath, schemaPath: `${schemaPath}/required`, keyword: 'required', message: `Missing required property "${String(reqKey)}".` });
          }
        }
      }
      const props = (s.properties && typeof s.properties === 'object' ? s.properties : {}) as Record<string, unknown>;
      const patProps = (s.patternProperties && typeof s.patternProperties === 'object' ? s.patternProperties : {}) as Record<string, unknown>;
      for (const k of keys) {
        let matchedKey = false;
        if (k in props) {
          matchedKey = true;
          errs.push(...validateNode(obj[k], props[k], rootObj, `${instancePath}/${k}`, `${schemaPath}/properties/${k}`, depth + 1));
        }
        for (const [pat, patSchema] of Object.entries(patProps)) {
          try {
            if (new RegExp(pat).test(k)) {
              matchedKey = true;
              errs.push(...validateNode(obj[k], patSchema, rootObj, `${instancePath}/${k}`, `${schemaPath}/patternProperties`, depth + 1));
            }
          } catch {
            // Skip bad pattern
          }
        }
        if (!matchedKey && s.additionalProperties !== undefined) {
          if (s.additionalProperties === false) {
            errs.push({ instancePath: `${instancePath}/${k}`, schemaPath: `${schemaPath}/additionalProperties`, keyword: 'additionalProperties', message: `Additional property "${k}" is not allowed.` });
          } else if (typeof s.additionalProperties === 'object') {
            errs.push(...validateNode(obj[k], s.additionalProperties, rootObj, `${instancePath}/${k}`, `${schemaPath}/additionalProperties`, depth + 1));
          }
        }
      }
    }

    if (Array.isArray(s.allOf)) {
      s.allOf.forEach((sub, idx) => {
        errs.push(...validateNode(val, sub, rootObj, instancePath, `${schemaPath}/allOf/${idx}`, depth + 1));
      });
    }
    if (Array.isArray(s.anyOf)) {
      const ok = s.anyOf.some((sub, idx) => validateNode(val, sub, rootObj, instancePath, `${schemaPath}/anyOf/${idx}`, depth + 1).length === 0);
      if (!ok) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/anyOf`, keyword: 'anyOf', message: 'Value does not match any schema in anyOf.' });
      }
    }
    if (Array.isArray(s.oneOf)) {
      const matches = s.oneOf.filter((sub, idx) => validateNode(val, sub, rootObj, instancePath, `${schemaPath}/oneOf/${idx}`, depth + 1).length === 0).length;
      if (matches !== 1) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/oneOf`, keyword: 'oneOf', message: `Value matched ${matches} schemas in oneOf (expected exactly 1).` });
      }
    }
    if (s.not !== undefined) {
      if (validateNode(val, s.not, rootObj, instancePath, `${schemaPath}/not`, depth + 1).length === 0) {
        errs.push({ instancePath, schemaPath: `${schemaPath}/not`, keyword: 'not', message: 'Value must not match the "not" schema.' });
      }
    }
    if (s.if !== undefined) {
      const condOk = validateNode(val, s.if, rootObj, instancePath, `${schemaPath}/if`, depth + 1).length === 0;
      if (condOk && s.then !== undefined) {
        errs.push(...validateNode(val, s.then, rootObj, instancePath, `${schemaPath}/then`, depth + 1));
      } else if (!condOk && s.else !== undefined) {
        errs.push(...validateNode(val, s.else, rootObj, instancePath, `${schemaPath}/else`, depth + 1));
      }
    }

    return errs;
  };

  const errors = validateNode(
    dataParsed.value,
    rootSchema,
    typeof rootSchema === 'object' && rootSchema ? (rootSchema as Record<string, unknown>) : {},
    '$',
    '#',
    0
  );

  return { valid: errors.length === 0, errors, checkedNodes };
}

function inferSchemaNode(val: unknown): Record<string, unknown> {
  if (val === null) return { type: 'null' };
  if (typeof val === 'boolean') return { type: 'boolean' };
  if (typeof val === 'number') return { type: Number.isInteger(val) ? 'integer' : 'number' };
  if (typeof val === 'string') {
    const out: Record<string, unknown> = { type: 'string' };
    if (EMAIL_RE.test(val)) out.format = 'email';
    else if (URL_RE.test(val)) out.format = 'uri';
    else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val)) out.format = 'uuid';
    else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(val)) out.format = 'date-time';
    else if (/^\d{4}-\d{2}-\d{2}$/.test(val)) out.format = 'date';
    return out;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return { type: 'array', items: {} };
    const itemSchemas = val.map(inferSchemaNode);
    const merged = itemSchemas.reduce((acc, cur) => mergeInferredSchemas(acc, cur));
    return { type: 'array', items: merged };
  }
  const obj = val as Record<string, unknown>;
  const properties: Record<string, unknown> = {};
  const required = Object.keys(obj);
  for (const k of required) {
    properties[k] = inferSchemaNode(obj[k]);
  }
  return { type: 'object', properties, required, additionalProperties: false };
}

function mergeInferredSchemas(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> {
  if (a.type === 'object' && b.type === 'object') {
    const propsA = (a.properties ?? {}) as Record<string, Record<string, unknown>>;
    const propsB = (b.properties ?? {}) as Record<string, Record<string, unknown>>;
    const allKeys = Array.from(new Set([...Object.keys(propsA), ...Object.keys(propsB)]));
    const properties: Record<string, unknown> = {};
    for (const k of allKeys) {
      if (propsA[k] && propsB[k]) properties[k] = mergeInferredSchemas(propsA[k], propsB[k]);
      else properties[k] = propsA[k] ?? propsB[k];
    }
    const reqA = new Set((a.required as string[]) ?? []);
    const reqB = new Set((b.required as string[]) ?? []);
    const required = allKeys.filter((k) => reqA.has(k) && reqB.has(k));
    return { type: 'object', properties, required, additionalProperties: false };
  }
  if (a.type === b.type) {
    if (a.type === 'string' && a.format !== b.format) return { type: 'string' };
    return a;
  }
  if ((a.type === 'integer' && b.type === 'number') || (a.type === 'number' && b.type === 'integer')) {
    return { type: 'number' };
  }
  const typesA = Array.isArray(a.type) ? a.type : a.type ? [a.type] : [];
  const typesB = Array.isArray(b.type) ? b.type : b.type ? [b.type] : [];
  const union = Array.from(new Set([...typesA, ...typesB]));
  return union.length ? { type: union } : {};
}

export function inferJsonSchema(dataRaw: string, draft: 'draft-07' | '2020-12' = '2020-12') {
  const check = validateJson(dataRaw);
  if (!check.valid) {
    return { schemaText: '', schema: {} as Record<string, unknown>, error: check.error?.message ?? 'Invalid JSON' };
  }
  const body = inferSchemaNode(check.value);
  const schema: Record<string, unknown> = {
    $schema:
      draft === 'draft-07'
        ? 'http://json-schema.org/draft-07/schema#'
        : 'https://json-schema.org/draft/2020-12/schema',
    ...body
  };
  return { schema, schemaText: JSON.stringify(schema, null, 2) };
}

export type JsonTokenType = 'plain' | 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct';

export function tokenizeJsonLine(line: string): Array<{ type: JsonTokenType; text: string }> {
  const tokens: Array<{ type: JsonTokenType; text: string }> = [];
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false)\b|\b(null)\b|([{}\[\],:])|(\s+)|([^\s{}\[\],:"]+)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line)) !== null) {
    if (match[1]) {
      tokens.push({ type: match[2] ? 'key' : 'string', text: match[1] });
      if (match[2]) tokens.push({ type: 'punct', text: match[2] });
    } else if (match[3]) {
      tokens.push({ type: 'number', text: match[3] });
    } else if (match[4]) {
      tokens.push({ type: 'boolean', text: match[4] });
    } else if (match[5]) {
      tokens.push({ type: 'null', text: match[5] });
    } else if (match[6]) {
      tokens.push({ type: 'punct', text: match[6] });
    } else {
      tokens.push({ type: 'plain', text: match[0] });
    }
  }
  return tokens;
}

// ============================================================================
// Statistical Data Engine (Descriptive Stats, StdDev, Percentiles, Histogram)
// ============================================================================

export function parseNumberSeries(input: string): { values: number[]; invalidTokens: string[]; totalTokens: number } {
  const tokens = input
    .split(/[\s,;\t|\n\r]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const values: number[] = [];
  const invalidTokens: string[] = [];
  for (const tok of tokens) {
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(tok)) {
      const n = Number(tok);
      if (Number.isFinite(n)) values.push(n);
      else invalidTokens.push(tok);
    } else {
      invalidTokens.push(tok);
    }
  }
  return { values, invalidTokens, totalTokens: tokens.length };
}

export type PercentileMethod = 'linear' | 'nearest' | 'lower' | 'higher' | 'midpoint';

export function computePercentile(sortedOrRaw: number[], p: number, method: PercentileMethod = 'linear'): number {
  if (sortedOrRaw.length === 0) return NaN;
  const sorted = [...sortedOrRaw].sort((a, b) => a - b);
  const clamped = Math.max(0, Math.min(100, p));
  if (sorted.length === 1) return sorted[0];

  const pos = (clamped / 100) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const frac = pos - lo;

  switch (method) {
    case 'nearest':
      return sorted[Math.round(pos)];
    case 'lower':
      return sorted[lo];
    case 'higher':
      return sorted[hi];
    case 'midpoint':
      return (sorted[lo] + sorted[hi]) / 2;
    case 'linear':
    default:
      return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
  }
}

export function computePercentileRank(values: number[], score: number) {
  const n = values.length;
  if (n === 0) {
    return { rankInclusive: 0, rankExclusive: 0, belowCount: 0, equalCount: 0, totalCount: 0 };
  }
  let belowCount = 0;
  let equalCount = 0;
  for (const v of values) {
    if (v < score) belowCount++;
    else if (v === score) equalCount++;
  }
  return {
    rankInclusive: ((belowCount + 0.5 * equalCount) / n) * 100,
    rankExclusive: (belowCount / n) * 100,
    belowCount,
    equalCount,
    totalCount: n
  };
}

export interface HistogramBin {
  start: number;
  end: number;
  count: number;
  label: string;
}

export interface DescriptiveStatsResult {
  count: number;
  sum: number;
  mean: number;
  geometricMean: number | null;
  harmonicMean: number | null;
  median: number;
  modes: number[];
  modeFrequency: number;
  min: number;
  max: number;
  range: number;
  midrange: number;
  sumOfSquares: number;
  sampleVariance: number | null;
  populationVariance: number;
  sampleStdDev: number | null;
  populationStdDev: number;
  sem: number | null;
  cv: number | null;
  skewness: number | null;
  excessKurtosis: number | null;
  q1: number;
  q2: number;
  q3: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
  outliers: number[];
  sorted: number[];
  percentiles: Record<number, number>;
  histogram: HistogramBin[];
}

export function computeDescriptiveStats(
  values: number[],
  opts: { histogramBins?: number } = {}
): DescriptiveStatsResult | null {
  if (values.length === 0) return null;
  const n = values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const min = sorted[0];
  const max = sorted[n - 1];
  const range = max - min;
  const midrange = (min + max) / 2;
  const median = computePercentile(sorted, 50, 'linear');

  let geometricMean: number | null = null;
  let harmonicMean: number | null = null;
  if (values.every((v) => v > 0)) {
    const logSum = values.reduce((acc, v) => acc + Math.log(v), 0);
    geometricMean = Math.exp(logSum / n);
    const invSum = values.reduce((acc, v) => acc + 1 / v, 0);
    harmonicMean = n / invSum;
  }

  const freq = new Map<number, number>();
  let maxFreq = 0;
  for (const v of sorted) {
    const c = (freq.get(v) ?? 0) + 1;
    freq.set(v, c);
    if (c > maxFreq) maxFreq = c;
  }
  const modes = maxFreq > 1 ? Array.from(freq.entries()).filter(([, c]) => c === maxFreq).map(([v]) => v) : [];

  let sumSq = 0;
  let m3 = 0;
  let m4 = 0;
  for (const v of values) {
    const d = v - mean;
    sumSq += d * d;
    m3 += d ** 3;
    m4 += d ** 4;
  }

  const populationVariance = sumSq / n;
  const populationStdDev = Math.sqrt(populationVariance);
  const sampleVariance = n > 1 ? sumSq / (n - 1) : null;
  const sampleStdDev = sampleVariance !== null ? Math.sqrt(sampleVariance) : null;
  const sem = sampleStdDev !== null ? sampleStdDev / Math.sqrt(n) : null;
  const cv = mean !== 0 && sampleStdDev !== null ? (sampleStdDev / Math.abs(mean)) * 100 : null;

  const skewness = populationStdDev > 0 && n > 2 ? (m3 / n) / populationStdDev ** 3 : null;
  const excessKurtosis = populationStdDev > 0 && n > 3 ? (m4 / n) / populationStdDev ** 4 - 3 : null;

  const q1 = computePercentile(sorted, 25, 'linear');
  const q2 = median;
  const q3 = computePercentile(sorted, 75, 'linear');
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const outliers = sorted.filter((v) => v < lowerFence || v > upperFence);

  const percentileMarks = [1, 5, 10, 25, 50, 75, 90, 95, 99];
  const percentiles: Record<number, number> = {};
  for (const p of percentileMarks) {
    percentiles[p] = computePercentile(sorted, p, 'linear');
  }

  const binCount = opts.histogramBins ?? Math.max(4, Math.min(14, Math.ceil(Math.sqrt(n))));
  const histogram: HistogramBin[] = [];
  if (range === 0) {
    histogram.push({ start: min, end: max, count: n, label: `${Number(min.toFixed(2))}` });
  } else {
    const step = range / binCount;
    for (let i = 0; i < binCount; i++) {
      const start = min + i * step;
      const end = i === binCount - 1 ? max : min + (i + 1) * step;
      histogram.push({
        start,
        end,
        count: 0,
        label: `${Number(start.toFixed(2))}–${Number(end.toFixed(2))}`
      });
    }
    for (const v of sorted) {
      let idx = Math.floor((v - min) / step);
      if (idx >= binCount) idx = binCount - 1;
      if (idx < 0) idx = 0;
      histogram[idx].count++;
    }
  }

  return {
    count: n,
    sum,
    mean,
    geometricMean,
    harmonicMean,
    median,
    modes,
    modeFrequency: maxFreq,
    min,
    max,
    range,
    midrange,
    sumOfSquares: sumSq,
    sampleVariance,
    populationVariance,
    sampleStdDev,
    populationStdDev,
    sem,
    cv,
    skewness,
    excessKurtosis,
    q1,
    q2,
    q3,
    iqr,
    lowerFence,
    upperFence,
    outliers,
    sorted,
    percentiles,
    histogram
  };
}

export interface StdDevRowDetail {
  index: number;
  value: number;
  deviation: number;
  squaredDeviation: number;
  zScore: number;
}

export interface StdDevDetailsResult {
  mode: 'sample' | 'population';
  count: number;
  mean: number;
  sumOfSquares: number;
  variance: number;
  stdDev: number;
  sem: number;
  within1SigmaPct: number;
  within2SigmaPct: number;
  within3SigmaPct: number;
  rows: StdDevRowDetail[];
}

export function computeStdDevDetails(
  values: number[],
  opts: { mode?: 'sample' | 'population' } = {}
): StdDevDetailsResult | null {
  if (values.length === 0) return null;
  const mode = opts.mode ?? 'sample';
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sumOfSquares = values.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  const denom = mode === 'sample' ? (n > 1 ? n - 1 : 1) : n;
  const variance = sumOfSquares / denom;
  const stdDev = Math.sqrt(variance);
  const sem = stdDev / Math.sqrt(n);

  let within1 = 0;
  let within2 = 0;
  let within3 = 0;
  const rows: StdDevRowDetail[] = values.map((v, i) => {
    const deviation = v - mean;
    const squaredDeviation = deviation * deviation;
    const zScore = stdDev > 0 ? deviation / stdDev : 0;
    const absZ = Math.abs(zScore);
    if (absZ <= 1) within1++;
    if (absZ <= 2) within2++;
    if (absZ <= 3) within3++;
    return { index: i + 1, value: v, deviation, squaredDeviation, zScore };
  });

  return {
    mode,
    count: n,
    mean,
    sumOfSquares,
    variance,
    stdDev,
    sem,
    within1SigmaPct: (within1 / n) * 100,
    within2SigmaPct: (within2 / n) * 100,
    within3SigmaPct: (within3 / n) * 100,
    rows
  };
}
