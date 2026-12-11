import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import m61Tools from '../../src/tools/data/batch-m6-1';
import m61I18n from '../../src/i18n/tools/m6_1.json';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));

import BatchM61Ui from '../../src/tools/data/batch-m6-1-ui';
import {
  analyzeCsv,
  buildChartDataFromCsv,
  cleanCsv,
  computeDescriptiveStats,
  computePercentile,
  computePercentileRank,
  computeStdDevDetails,
  convertCsvDelimiter,
  csvToJson,
  csvToTsv,
  diffJson,
  formatCsv,
  formatJson,
  handleCsvMissing,
  inferJsonSchema,
  jsonToCsv,
  jsonToYaml,
  mergeCsvColumns,
  parseCsvData,
  parseNumberSeries,
  processCsvDuplicates,
  sortFilterCsv,
  splitCsvColumn,
  tsvToCsv,
  validateCsv,
  validateJson,
  validateJsonSchema,
  yamlToJson
} from '../../src/engines/csv-json-engine';

const EXPECTED_SLUGS = [
  'csv-analyzer',
  'csv-chart',
  'csv-cleaner',
  'csv-delimiter-converter',
  'csv-duplicates',
  'csv-formatter',
  'csv-merge-columns',
  'csv-missing',
  'csv-sort-filter',
  'csv-split-column',
  'csv-studio',
  'csv-to-json',
  'csv-to-tsv',
  'csv-validator',
  'json-diff',
  'json-formatter',
  'json-schema',
  'json-studio',
  'json-to-csv',
  'json-validator',
  'json-viewer',
  'percentile-calculator',
  'standard-deviation',
  'statistics-calculator',
  'tsv-to-csv'
] as const;

describe('M6.1 Catalog & i18n Integrity', () => {
  it('registers all 25 exact M6.1 slugs under category data', () => {
    expect(m61Tools).toHaveLength(25);
    const slugs = m61Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());
    for (const tool of m61Tools) {
      expect(tool.category).toBe('data');
      expect(tool.milestone).toBe('M6.1');
      expect(typeof tool.load).toBe('function');
    }
  });

  it('has original non-empty English i18n entries for all 25 slugs', () => {
    const dict = m61I18n as Record<string, { name: string; shortDesc: string }>;
    for (const slug of EXPECTED_SLUGS) {
      expect(dict[slug]?.name.trim().length).toBeGreaterThan(2);
      expect(dict[slug]?.shortDesc.trim().length).toBeGreaterThan(15);
    }
  });
});

describe('M6.1 CSV & TSV Engine (PapaParse RFC 4180)', () => {
  it('parses RFC 4180 quoted commas and embedded newlines accurately', () => {
    const raw = 'id,name,notes\n1,"Lovelace, Ada","Line 1\nLine 2"\n2,Turing,"Simple"';
    const parsed = parseCsvData(raw);
    expect(parsed.headers).toEqual(['id', 'name', 'notes']);
    expect(parsed.rowCount).toBe(2);
    expect(parsed.rows[0][1]).toBe('Lovelace, Ada');
    expect(parsed.rows[0][2]).toBe('Line 1\nLine 2');
  });

  it('analyzes columns with type inference, unique counts, and numeric stats', () => {
    const raw = 'id,score,email\n1,80,a@x.com\n2,90,b@x.com\n3,,a@x.com';
    const report = analyzeCsv(raw);
    expect(report.rowCount).toBe(3);
    expect(report.colCount).toBe(3);
    expect(report.nullCells).toBe(1);
    expect(report.columns[0].inferredType).toBe('integer');
    expect(report.columns[1].numericMean).toBe(85);
    expect(report.columns[2].inferredType).toBe('email');
    expect(report.columns[2].uniqueCount).toBe(2);
  });

  it('cleans CSV whitespace, empty rows, and normalizes nulls', () => {
    const raw = 'name,status\n  Ada  , N/A \n , \n  Alan  , active ';
    const res = cleanCsv(raw, { trimCells: true, removeEmptyRows: true, normalizeNulls: true });
    expect(res.rowsAfter).toBe(2);
    expect(res.emptyRowsRemoved).toBe(1);
    expect(res.nullsNormalized).toBe(1);
    expect(res.output).toContain('Ada,');
  });

  it('converts delimiters, CSV->TSV, TSV->CSV, and formats CSV tables', () => {
    const csv = 'a,b\n1,2';
    const tsv = csvToTsv(csv);
    expect(tsv.output).toBe('a\tb\n1\t2');
    const back = tsvToCsv(tsv.output);
    expect(back.output).toBe('a,b\n1,2');
    const semi = convertCsvDelimiter(csv, { toDelimiter: ';' });
    expect(semi.output).toBe('a;b\n1;2');
    const aligned = formatCsv('name,age\nAda,36', { mode: 'align-table', padding: 2 });
    expect(aligned.output).toContain('name   | age');
  });

  it('deduplicates, handles missing values, sorts/filters, merges, and splits columns', () => {
    const dupInput = 'id,team\n1,A\n1,A\n2,B';
    const dedup = processCsvDuplicates(dupInput, { mode: 'remove' });
    expect(dedup.duplicateRowCount).toBe(2);
    expect(dedup.output).toBe('id,team\n1,A\n2,B');

    const missInput = 'item,val\nx,10\ny,\nz,20';
    const imputed = handleCsvMissing(missInput, { strategy: 'fill-mean' });
    expect(imputed.cellsFilled).toBe(1);
    expect(imputed.output).toContain('y,15');

    const sf = sortFilterCsv('name,score\nAda,90\nBob,70\nCal,95', {
      filterColumn: 'score',
      filterOp: 'gte',
      filterValue: '90',
      sortColumn: 'score',
      sortDir: 'desc'
    });
    expect(sf.matchedRows).toBe(2);
    expect(sf.rows[0][0]).toBe('Cal');

    const merged = mergeCsvColumns('first,last\nAda,Lovelace', {
      columns: ['first', 'last'],
      separator: ' ',
      newColumnName: 'full',
      dropOriginals: true
    });
    expect(merged.output).toBe('full\nAda Lovelace');

    const split = splitCsvColumn('full\nAda Lovelace', {
      column: 'full',
      splitBy: ' ',
      newColumns: ['first', 'last'],
      dropOriginal: true
    });
    expect(split.output).toBe('first,last\nAda,Lovelace');
  });

  it('converts CSV to JSON with type preservation and validates jagged CSVs', () => {
    const jsonRes = csvToJson('id,zip,ok\n1,00123,true', { parseTypes: true });
    const parsed = JSON.parse(jsonRes.output);
    expect(parsed[0]).toEqual({ id: 1, zip: '00123', ok: true });

    const valid = validateCsv('a,b\n1,2\n3,4');
    expect(valid.valid).toBe(true);
    const invalid = validateCsv('a,b\n1,2,3');
    expect(invalid.valid).toBe(false);
    expect(invalid.summary.jaggedRowCount).toBe(1);
  });

  it('builds chart datasets with aggregation', () => {
    const raw = 'cat,val\nA,10\nA,20\nB,15';
    const chart = buildChartDataFromCsv(raw, { xColumn: 'cat', yColumns: ['val'], chartType: 'bar', aggregation: 'sum' });
    expect(chart.labels).toEqual(['A', 'B']);
    expect(chart.series[0].values).toEqual([30, 15]);
  });
});

describe('M6.1 JSON, Diff, Schema & YAML/CSV Engine', () => {
  it('validates JSON with line/column diagnostics and formats/minifies', () => {
    const bad = validateJson('{\n  "a": 1,\n  "b": \n}');
    expect(bad.valid).toBe(false);
    expect(bad.error?.line).toBeGreaterThanOrEqual(3);

    const fmt = formatJson('{"b":2,"a":1}', { indent: '2', sortKeys: true });
    expect(fmt.output).toBe('{\n  "a": 1,\n  "b": 2\n}');
    expect(fmt.metrics.keyCount).toBe(2);

    const y = jsonToYaml('{"k":"v"}');
    expect(y.output).toContain('k: v');
    expect(JSON.parse(yamlToJson(y.output).output)).toEqual({ k: 'v' });
  });

  it('flattens JSON objects to CSV', () => {
    const res = jsonToCsv('[{"id":1,"meta":{"city":"NYC"},"tags":["a","b"]}]', { flattenNested: true });
    expect(res.headers).toEqual(['id', 'meta.city', 'tags']);
    expect(res.output).toContain('1,NYC,a; b');
  });

  it('computes structural JSON diff with key-order independence', () => {
    const d1 = diffJson('{"a":1,"b":2}', '{"b":2,"a":1}', { ignoreKeyOrder: true });
    expect(d1.identical).toBe(true);

    const d2 = diffJson('{"a":1,"b":[1,2]}', '{"a":2,"b":[1,2,3],"c":true}');
    expect(d2.identical).toBe(false);
    expect(d2.counts.added).toBe(2);
    expect(d2.counts.changed).toBe(1);
  });

  it('infers and validates JSON Schema Draft-07 and 2020-12', () => {
    const sample = '{"id": 10, "email": "ada@example.com", "tags": ["x", "y"]}';
    const inferred = inferJsonSchema(sample, '2020-12');
    expect(inferred.schema.$schema).toContain('2020-12');

    const pass = validateJsonSchema(sample, inferred.schemaText);
    expect(pass.valid).toBe(true);

    const fail = validateJsonSchema('{"id": "bad", "email": "not-email"}', inferred.schemaText);
    expect(fail.valid).toBe(false);
    expect(fail.errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe('M6.1 Statistics, Standard Deviation & Percentile Engine', () => {
  it('computes descriptive stats, quartiles, IQR, outliers, and histogram', () => {
    const { values } = parseNumberSeries('10, 12, 12, 14, 15, 16, 18, 100');
    const stats = computeDescriptiveStats(values, { histogramBins: 4 });
    expect(stats).not.toBeNull();
    expect(stats!.count).toBe(8);
    expect(stats!.modes).toEqual([12]);
    expect(stats!.outliers).toEqual([100]);
    expect(stats!.histogram).toHaveLength(4);
  });

  it('computes linear interpolation percentiles and percentile ranks', () => {
    const data = [15, 20, 35, 40, 50];
    expect(computePercentile(data, 50, 'linear')).toBe(35);
    expect(computePercentile(data, 25, 'linear')).toBe(20);
    expect(computePercentile(data, 40, 'linear')).toBeCloseTo(29, 5);
    const rank = computePercentileRank(data, 35);
    expect(rank.rankInclusive).toBe(50);
  });

  it('computes sample and population standard deviation with z-scores', () => {
    const sample = computeStdDevDetails([2, 4, 4, 4, 5, 5, 7, 9], { mode: 'sample' });
    const pop = computeStdDevDetails([2, 4, 4, 4, 5, 5, 7, 9], { mode: 'population' });
    expect(sample!.mean).toBe(5);
    expect(pop!.stdDev).toBeCloseTo(2, 5);
    expect(sample!.stdDev).toBeCloseTo(2.1380899, 4);
    expect(pop!.rows[0].zScore).toBeCloseTo(-1.5, 5);
  });
});

describe('M6.1 UI Workbench & Tool Component Rendering', () => {
  function mountTool(slug: string, initialFile?: File) {
    const tool = m61Tools.find((t) => t.slug === slug)!;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(createElement(BatchM61Ui, { tool, initialFile, onClearInitialFile: vi.fn() }));
    });
    return {
      container,
      unmount: () => {
        act(() => root.unmount());
        container.remove();
      }
    };
  }

  it('renders 3-column workbench for json-studio with tabs and right inspector rail', () => {
    const { container, unmount } = mountTool('json-studio');
    expect(container.querySelector('[role="tablist"]')).not.toBeNull();
    expect(container.querySelector('aside[aria-label="Document Inspector"]')?.textContent).toContain('DOCUMENT');
    expect(container.querySelector('aside[aria-label="Document Inspector"]')?.textContent).toContain('FORMATTING');

    const yamlTab = Array.from(container.querySelectorAll('[role="tab"]')).find((el) => el.textContent === 'YAML') as HTMLButtonElement;
    act(() => yamlTab.click());
    expect(container.querySelector('[data-testid="m61-output"]')?.textContent).toContain('app: Jellykit Site');
    unmount();
  });

  it('renders csv-studio workbench and consumes initialFile .csv handoff', async () => {
    const file = new File(['city,pop\nTokyo,14000000'], 'cities.csv', { type: 'text/csv' });
    const { container, unmount } = mountTool('csv-studio', file);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(container.textContent).toContain('Tokyo');
    unmount();
  });

  it('renders csv-chart SVG and statistics-calculator histogram', () => {
    const chartMount = mountTool('csv-chart');
    expect(chartMount.container.querySelector('svg[role="img"]')).not.toBeNull();
    chartMount.unmount();

    const statsMount = mountTool('statistics-calculator');
    expect(statsMount.container.querySelector('svg[aria-label="Histogram"]')).not.toBeNull();
    statsMount.unmount();
  });
});
