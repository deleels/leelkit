import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import m42Tools from '../../src/tools/developer/batch-m4-2';
import m42I18n from '../../src/i18n/tools/m4_2.json';

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));

import BatchM42Ui from '../../src/tools/developer/batch-m4-2-ui';
import {
  M42_TOOL_SPECS,
  convertYamlJson,
  csvToSql,
  escapeJsonString,
  evaluateJsonPath,
  flattenJson,
  formatCss,
  formatHtml,
  formatSqlQuery,
  formatXml,
  formatYaml,
  generateSqlInClause,
  generateSqlInsert,
  generateSqlInsertFromText,
  jsonToSqlInsert,
  jsonToTypeScript,
  minifyCss,
  minifyHtml,
  minifyJson,
  minifySqlQuery,
  preloadSqlFormatter,
  runCodeFormatterTool,
  sortJsonKeys,
  tokenizeCode,
  unescapeJsonString,
  unflattenJson,
  validateXml,
  type M42RunOptions
} from '../../src/engines/code-formatters';

const EXPECTED_SLUGS = [
  'css-formatter',
  'css-minifier',
  'csv-to-sql',
  'html-formatter',
  'html-minifier',
  'json-escape',
  'json-flatten',
  'json-minifier',
  'json-path',
  'json-sort-keys',
  'json-to-sql',
  'json-to-typescript',
  'json-unescape',
  'json-unflatten',
  'sql-formatter',
  'sql-in-clause',
  'sql-insert-generator',
  'sql-minifier',
  'xml-formatter',
  'xml-validator',
  'yaml-formatter',
  'yaml-json'
] as const;

const DEFAULT_OPTS: M42RunOptions = {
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

beforeAll(async () => {
  await preloadSqlFormatter();
});

describe('M4.2 Batch Manifest & i18n Coverage', () => {
  it('registers all 22 M4.2 developer tools with valid i18n metadata and lazy UI loader', () => {
    expect(m42Tools).toHaveLength(22);
    const slugs = m42Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of m42Tools) {
      expect(tool.category).toBe('developer');
      expect(tool.milestone).toBe('M4.2');
      expect(typeof tool.load).toBe('function');
      const meta = (m42I18n as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.length).toBeGreaterThan(2);
      expect(meta.shortDesc.length).toBeGreaterThan(10);
      expect(M42_TOOL_SPECS[tool.slug]).toBeDefined();
    }
  });

  it('executes every M4.2 slug sample cleanly through runCodeFormatterTool', () => {
    for (const slug of EXPECTED_SLUGS) {
      const spec = M42_TOOL_SPECS[slug];
      const res = runCodeFormatterTool(slug, spec.sample, {
        ...DEFAULT_OPTS,
        jsonPathExpr: spec.samplePath ?? '$'
      });
      expect(res.error).toBeNull();
      expect(res.output.trim().length).toBeGreaterThan(0);
      expect(tokenizeCode(res.output, res.lang).length).toBeGreaterThan(0);
    }
  });
});

describe('M4.2 JSON Tools', () => {
  it('escapes and unescapes JSON strings', () => {
    const raw = 'Line 1\n"Quoted"\t\\backslash';
    const escaped = escapeJsonString(raw);
    expect(escaped).toBe('Line 1\\n\\"Quoted\\"\\t\\\\backslash');
    expect(escapeJsonString(raw, { wrapQuotes: true })).toBe('"Line 1\\n\\"Quoted\\"\\t\\\\backslash"');
    expect(unescapeJsonString(escaped)).toBe(raw);
    expect(unescapeJsonString(`"${escaped}"`)).toBe(raw);
    expect(() => unescapeJsonString('bad\\qescape')).toThrow();
  });

  it('flattens and unflattens JSON safely', () => {
    const nested = JSON.stringify({
      user: { name: 'Ada', tags: ['dev', 'oss'], emptyObj: {} },
      active: true
    });
    const flat = JSON.parse(flattenJson(nested)) as Record<string, unknown>;
    expect(flat).toEqual({
      'user.name': 'Ada',
      'user.tags.0': 'dev',
      'user.tags.1': 'oss',
      'user.emptyObj': {},
      active: true
    });

    const restored = JSON.parse(unflattenJson(JSON.stringify(flat)));
    expect(restored).toEqual({
      user: { name: 'Ada', tags: ['dev', 'oss'], emptyObj: {} },
      active: true
    });

    const slashFlat = JSON.parse(flattenJson('{"a":{"b":1}}', { delimiter: '/' }));
    expect(slashFlat).toEqual({ 'a/b': 1 });

    expect(() => unflattenJson('{"__proto__.polluted":true}')).toThrow(/Unsafe property key/);
  });

  it('minifies JSON and sorts keys', () => {
    expect(minifyJson('{\n  "a": 1,\n  "b": [ true, false ]\n}')).toBe('{"a":1,"b":[true,false]}');
    expect(() => minifyJson('{bad}')).toThrow(/Invalid JSON/);

    const sortedAsc = sortJsonKeys('{"z":1,"a":{"d":4,"b":2},"m":[{"y":1,"x":2}]}');
    expect(Object.keys(JSON.parse(sortedAsc))).toEqual(['a', 'm', 'z']);
    expect(Object.keys(JSON.parse(sortedAsc).a)).toEqual(['b', 'd']);
    expect(Object.keys(JSON.parse(sortedAsc).m[0])).toEqual(['x', 'y']);

    const sortedDescShallow = sortJsonKeys('{"a":{"b":1,"c":2},"z":9}', {
      order: 'desc',
      deep: false
    });
    expect(Object.keys(JSON.parse(sortedDescShallow))).toEqual(['z', 'a']);
    expect(Object.keys(JSON.parse(sortedDescShallow).a)).toEqual(['b', 'c']);
  });

  it('evaluates JSONPath queries including slices, recursive descent, and filters', () => {
    const doc = JSON.stringify({
      store: {
        book: [
          { title: 'Clean Code', price: 25, isbn: '111' },
          { title: 'Refactoring', price: 18 },
          { title: 'Algorithms', price: 42, isbn: '333' }
        ],
        bicycle: { color: 'red', price: 199 }
      }
    });

    expect(evaluateJsonPath(doc, '$.store.book[*].title').matches).toEqual([
      'Clean Code',
      'Refactoring',
      'Algorithms'
    ]);
    expect(evaluateJsonPath(doc, '$.store.book[-1].title').matches).toEqual(['Algorithms']);
    expect(evaluateJsonPath(doc, '$.store.book[0:2].title').matches).toEqual([
      'Clean Code',
      'Refactoring'
    ]);
    expect(evaluateJsonPath(doc, '$..price').matches).toEqual([25, 18, 42, 199]);
    expect(evaluateJsonPath(doc, '$.store.book[?(@.price < 30 && @.isbn)].title').matches).toEqual([
      'Clean Code'
    ]);
    expect(evaluateJsonPath(doc, '$.store.book[?(@.title =~ /algo/i)].price').matches).toEqual([42]);
  });

  it('infers TypeScript interfaces from JSON payloads', () => {
    const sample = JSON.stringify([
      { id: 1, name: 'Ada', 'role-tag': 'admin', score: 10 },
      { id: 2, name: 'Bob', 'role-tag': 'user', score: null }
    ]);
    const ts = jsonToTypeScript(sample, { rootName: 'UserList' });
    expect(ts).toContain('export interface UserListItem');
    expect(ts).toContain('id: number;');
    expect(ts).toContain('"role-tag": string;');
    expect(ts).toContain('score: number | null;');
    expect(ts).toContain('export type UserList = UserListItem[];');

    const optionalSample = JSON.stringify([{ a: 1 }, { a: 2, b: 'extra' }]);
    const tsOpt = jsonToTypeScript(optionalSample, { rootName: 'Item', useTypeAlias: true });
    expect(tsOpt).toContain('b?: string;');
    expect(tsOpt).toContain('export type Item =');
  });

  it('converts JSON to SQL INSERT and CREATE TABLE statements', () => {
    const json = JSON.stringify([
      { id: 1, name: "O'Connor", active: true },
      { id: 2, name: 'Ada', active: false }
    ]);
    const pgSql = jsonToSqlInsert(json, {
      tableName: 'users',
      dialect: 'postgresql',
      includeCreateTable: true
    });
    expect(pgSql).toContain('CREATE TABLE "users"');
    expect(pgSql).toContain('INSERT INTO "users" ("id", "name", "active") VALUES');
    expect(pgSql).toContain("(1, 'O''Connor', TRUE)");

    const mysqlSql = jsonToSqlInsert(json, { tableName: 'users', dialect: 'mysql' });
    expect(mysqlSql).toContain('INSERT INTO `users` (`id`, `name`, `active`)');
  });
});

describe('M4.2 SQL & CSV Tools', () => {
  it('formats and minifies SQL queries safely', () => {
    const formatted = formatSqlQuery('select id,name from users where active=1', {
      language: 'postgresql',
      keywordCase: 'upper',
      tabWidth: 2
    });
    expect(formatted).toContain('SELECT');
    expect(formatted).toContain('FROM');

    const rawSql = "-- header comment\nSELECT id, name /* inline */ FROM users WHERE note = '--keep /*not comment*/' AND x = a - -1;";
    const minified = minifySqlQuery(rawSql);
    expect(minified).toContain("'--keep /*not comment*/'");
    expect(minified).not.toContain('header comment');
    expect(minified).toContain('- -1');
  });

  it('generates SQL IN clauses and CSV/tabular INSERT statements', () => {
    expect(
      generateSqlInClause('101\n102\n101', { column: 'user_id', deduplicate: true })
    ).toBe('WHERE user_id IN (101, 102)');

    expect(
      generateSqlInClause("O'Brien, Alice", { column: 'name', notIn: true })
    ).toBe("WHERE name NOT IN ('O''Brien', 'Alice')");

    const csv = 'id,city,zip,active\n1,"New York, NY",02138,true\n2,Boston,,false';
    const sql = csvToSql(csv, {
      tableName: 'locations',
      dialect: 'sqlite',
      includeCreateTable: true
    });
    expect(sql).toContain('CREATE TABLE "locations"');
    expect(sql).toContain("(1, 'New York, NY', '02138', 1)");
    expect(sql).toContain("(2, 'Boston', NULL, 0)");

    expect(generateSqlInsertFromText('[{"id":7,"k":"v"}]', { tableName: 'cfg' })).toContain(
      'INSERT INTO "cfg" ("id", "k") VALUES'
    );
    expect(generateSqlInsert('t', ['a'], [[42]], { dialect: 'sqlserver' })).toContain('INSERT INTO [t] ([a])');
  });
});

describe('M4.2 YAML & XML Tools', () => {
  it('formats YAML and converts YAML <-> JSON', () => {
    const formatted = formatYaml('b: 2\na:\n- x\n- y', { indent: 2, sortKeys: true });
    expect(formatted.indexOf('a:')).toBeLessThan(formatted.indexOf('b:'));

    const multiDoc = formatYaml('---\na: 1\n---\nb: 2');
    expect(multiDoc).toContain('---');

    const toJson = convertYamlJson('name: leelkit\nversion: 2');
    expect(toJson.detectedInput).toBe('yaml');
    expect(toJson.outputFormat).toBe('json');
    expect(JSON.parse(toJson.output)).toEqual({ name: 'leelkit', version: 2 });

    const toYaml = convertYamlJson('{"name":"leelkit","items":[1,2]}');
    expect(toYaml.detectedInput).toBe('json');
    expect(toYaml.outputFormat).toBe('yaml');
    expect(toYaml.output).toContain('name: leelkit');
  });

  it('formats and validates XML with line/column errors', () => {
    const formatted = formatXml('<?xml version="1.0"?><root id="1"><!-- note --><item>A</item><empty/></root>');
    expect(formatted).toContain('<?xml version="1.0"?>');
    expect(formatted).toContain('<!-- note -->');
    expect(formatted).toContain('  <item>A</item>');
    expect(formatted).toContain('<empty/>');

    const valid = validateXml('<root a="1"><child>ok</child><child/></root>');
    expect(valid.valid).toBe(true);
    expect(valid.summary).toEqual({ rootTag: 'root', elementCount: 3, attributeCount: 1 });

    const invalid = validateXml('<root>\n  <unclosed>\n</root>');
    expect(invalid.valid).toBe(false);
    expect(invalid.error?.line).toBeGreaterThanOrEqual(1);
    expect(() => formatXml('<root><bad></root>')).toThrow(/Invalid XML/);
  });
});

describe('M4.2 Tokenizer HTML & CSS Formatters/Minifiers', () => {
  it('formats and minifies HTML while preserving <pre> and inline spacing', () => {
    const raw = '<!DOCTYPE html><html><body><div><h1>Title</h1><pre>  a   b  </pre></div></body></html>';
    const pretty = formatHtml(raw, { indent: 2 });
    expect(pretty).toContain('<!DOCTYPE html>');
    expect(pretty).toContain('    <h1>Title</h1>');
    expect(pretty).toContain('<pre>  a   b  </pre>');

    const min = minifyHtml('<!-- strip me -->\n<div>\n  <span>Hello</span> <b>World</b>\n  <pre>  keep   me  </pre>\n  <style>.x { color: red; }</style>\n</div>');
    expect(min).not.toContain('strip me');
    expect(min).toContain('<span>Hello</span> <b>World</b>');
    expect(min).toContain('<pre>  keep   me  </pre>');
    expect(min).toContain('<style>.x{color:red}</style>');
  });

  it('formats and minifies CSS while preserving calc() and strings', () => {
    const raw = '/* banner */a:hover{color:red;content:"a;b"}@media (min-width:600px){.box{width:calc(100% - 20px)}}';
    const pretty = formatCss(raw, { indent: 2 });
    expect(pretty).toContain('a:hover {');
    expect(pretty).toContain('  color: red;');
    expect(pretty).toContain('  content: "a;b";');
    expect(pretty).toContain('@media (min-width: 600px) {');

    const min = minifyCss('/* remove */\n/*! keep */\n.box {\n  width: calc(100% - 20px);\n  color: #111;\n}');
    expect(min).not.toContain('remove');
    expect(min).toContain('/*! keep */');
    expect(min).toContain('calc(100% - 20px)');
    expect(min).toContain('color:#111}');
  });

  it('mounts BatchM42Ui workbench and consumes initialFile upload', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const jsonTool = m42Tools.find((t) => t.slug === 'json-minifier')!;
    const file = new File(['{\n  "hello": "world"\n}'], 'sample.json', { type: 'application/json' });
    let cleared = false;

    await act(async () => {
      root.render(
        createElement(BatchM42Ui, {
          tool: jsonTool,
          initialFile: file,
          onClearInitialFile: () => {
            cleared = true;
          }
        })
      );
    });

    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 15));
      });
      expect(cleared).toBe(true);
    });

    const output = container.querySelector('[data-testid="m42-output"]')?.textContent ?? '';
    expect(output).toContain('{"hello":"world"}');
    expect(mockSetStatusText).toHaveBeenCalledWith(expect.stringContaining('Minified JSON'));

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
