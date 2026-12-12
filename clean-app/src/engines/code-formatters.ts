import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import * as yaml from 'js-yaml';
import Papa from 'papaparse';
import type { KeywordCase, SqlLanguage } from 'sql-formatter';

// sql-formatter is large, so it loads only when a SQL tool needs it.
type SqlFormatFn = typeof import('sql-formatter').format;
let sqlFormatterLib: SqlFormatFn | null = null;
let sqlFormatterLoading: Promise<void> | null = null;

/** Loads sql-formatter. formatSqlQuery works once this promise resolves. */
export function preloadSqlFormatter(): Promise<void> {
  sqlFormatterLoading ??= import('sql-formatter').then((mod) => {
    sqlFormatterLib = mod.format;
  });
  return sqlFormatterLoading;
}

export function isSqlFormatterReady(): boolean {
  return sqlFormatterLib !== null;
}

export type SqlInsertDialect = 'standard' | 'postgresql' | 'mysql' | 'sqlite' | 'sqlserver';
export type SqlFormatLanguage =
  | 'sql'
  | 'postgresql'
  | 'mysql'
  | 'sqlite'
  | 'mariadb'
  | 'transactsql'
  | 'bigquery'
  | 'snowflake'
  | 'plsql'
  | 'duckdb'
  | 'redshift'
  | 'spark'
  | 'trino'
  | 'clickhouse'
  | 'hive';

export type IndentOption = number | string;

function resolveIndent(indent: IndentOption = 2): string {
  if (typeof indent === 'string') return indent;
  return ' '.repeat(Math.max(0, Math.min(8, indent)));
}

function resolveIndentNumber(indent: IndentOption = 2): number {
  if (typeof indent === 'number') return Math.max(0, Math.min(8, indent));
  return indent === '\t' ? 2 : indent.length;
}

function parseJsonStrict(input: string): unknown {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('JSON input is empty.');
  }
  try {
    return JSON.parse(trimmed);
  } catch (err) {
    throw new Error(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// ---------------------------------------------------------------------------
// 1. JSON Escape & Unescape
// ---------------------------------------------------------------------------

export function escapeJsonString(input: string, options: { wrapQuotes?: boolean } = {}): string {
  const serialized = JSON.stringify(input);
  return options.wrapQuotes ? serialized : serialized.slice(1, -1);
}

export function unescapeJsonString(input: string): string {
  const trimmed = input.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed;
    } catch (err) {
      throw new Error(`Invalid JSON string literal: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  try {
    const parsed = JSON.parse(`"${input}"`);
    if (typeof parsed === 'string') return parsed;
    throw new Error('Input did not evaluate to a string.');
  } catch (err) {
    throw new Error(`Invalid escaped JSON string: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// ---------------------------------------------------------------------------
// 2. JSON Flatten & Unflatten
// ---------------------------------------------------------------------------

export function flattenJson(
  input: string,
  options: { delimiter?: string; indent?: IndentOption } = {}
): string {
  const delimiter = options.delimiter ?? '.';
  if (!delimiter) {
    throw new Error('Delimiter cannot be empty.');
  }
  const parsed = parseJsonStrict(input);
  if (!isPlainObject(parsed) && !Array.isArray(parsed)) {
    return JSON.stringify(parsed, null, options.indent ?? 2);
  }

  const out: Record<string, unknown> = {};

  function walk(node: unknown, prefix: string): void {
    if (Array.isArray(node)) {
      if (node.length === 0) {
        if (prefix) out[prefix] = [];
        return;
      }
      for (let i = 0; i < node.length; i++) {
        const nextKey = prefix ? `${prefix}${delimiter}${i}` : String(i);
        walk(node[i], nextKey);
      }
      return;
    }
    if (isPlainObject(node)) {
      const entries = Object.entries(node);
      if (entries.length === 0) {
        if (prefix) out[prefix] = {};
        return;
      }
      for (const [k, v] of entries) {
        const nextKey = prefix ? `${prefix}${delimiter}${k}` : k;
        walk(v, nextKey);
      }
      return;
    }
    out[prefix] = node;
  }

  walk(parsed, '');
  if (Array.isArray(parsed) && parsed.length === 0) {
    return '[]';
  }
  return JSON.stringify(out, null, options.indent ?? 2);
}

export function unflattenJson(
  input: string,
  options: { delimiter?: string; indent?: IndentOption } = {}
): string {
  const delimiter = options.delimiter ?? '.';
  if (!delimiter) {
    throw new Error('Delimiter cannot be empty.');
  }
  const parsed = parseJsonStrict(input);
  if (!isPlainObject(parsed)) {
    return JSON.stringify(parsed, null, options.indent ?? 2);
  }

  const entries = Object.entries(parsed);
  if (entries.length === 0) {
    return '{}';
  }

  const isIndexSegment = (seg: string) => /^(0|[1-9]\d*)$/.test(seg);
  const allTopNumeric = entries.every(([k]) => isIndexSegment(k.split(delimiter)[0]));
  const root: Record<string, unknown> | unknown[] = allTopNumeric ? [] : {};

  for (const [flatKey, value] of entries) {
    const parts = flatKey.split(delimiter);
    for (const seg of parts) {
      if (UNSAFE_KEYS.has(seg)) {
        throw new Error(`Unsafe property key "${seg}" is not allowed.`);
      }
    }

    let curr: Record<string, unknown> | unknown[] = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isLast = i === parts.length - 1;
      const nextPart = isLast ? undefined : parts[i + 1];

      if (isLast) {
        if (Array.isArray(curr) && isIndexSegment(part)) {
          curr[Number(part)] = value;
        } else {
          (curr as Record<string, unknown>)[part] = value;
        }
      } else {
        const containerKey = Array.isArray(curr) && isIndexSegment(part) ? Number(part) : part;
        const existing = (curr as Record<string | number, unknown>)[containerKey];
        if (!isPlainObject(existing) && !Array.isArray(existing)) {
          const shouldBeArray = nextPart !== undefined && isIndexSegment(nextPart);
          const created: Record<string, unknown> | unknown[] = shouldBeArray ? [] : {};
          (curr as Record<string | number, unknown>)[containerKey] = created;
          curr = created;
        } else if (Array.isArray(existing) && nextPart !== undefined && !isIndexSegment(nextPart)) {
          // Convert array to plain object when a non-numeric subkey appears
          const obj: Record<string, unknown> = {};
          existing.forEach((v, idx) => {
            if (v !== undefined) obj[String(idx)] = v;
          });
          (curr as Record<string | number, unknown>)[containerKey] = obj;
          curr = obj;
        } else {
          curr = existing as Record<string, unknown> | unknown[];
        }
      }
    }
  }

  return JSON.stringify(root, null, options.indent ?? 2);
}

// ---------------------------------------------------------------------------
// 3. JSON Minifier & Sort Keys
// ---------------------------------------------------------------------------

export function minifyJson(input: string): string {
  const parsed = parseJsonStrict(input);
  return JSON.stringify(parsed);
}

export function sortJsonKeys(
  input: string,
  options: { order?: 'asc' | 'desc'; deep?: boolean; indent?: IndentOption } = {}
): string {
  const parsed = parseJsonStrict(input);
  const order = options.order ?? 'asc';
  const deep = options.deep ?? true;

  function sortNode(node: unknown, depth: number): unknown {
    if (Array.isArray(node)) {
      return deep ? node.map((item) => sortNode(item, depth + 1)) : node;
    }
    if (isPlainObject(node)) {
      const keys = Object.keys(node).sort((a, b) => {
        const cmp = a < b ? -1 : a > b ? 1 : 0;
        return order === 'desc' ? -cmp : cmp;
      });
      const sorted: Record<string, unknown> = {};
      for (const key of keys) {
        sorted[key] = deep ? sortNode(node[key], depth + 1) : node[key];
      }
      return sorted;
    }
    return node;
  }

  return JSON.stringify(sortNode(parsed, 0), null, options.indent ?? 2);
}

// ---------------------------------------------------------------------------
// 4. JSONPath Evaluator (Clean-room RFC 9535 / Goessner subset)
// ---------------------------------------------------------------------------

type PathStep =
  | { kind: 'child'; key: string }
  | { kind: 'wildcard' }
  | { kind: 'recursive'; key: string | '*' }
  | { kind: 'index'; index: number }
  | { kind: 'slice'; start?: number; end?: number; step?: number }
  | { kind: 'union'; selectors: Array<string | number> }
  | { kind: 'filter'; expr: string };

function readQuoted(src: string, start: number): { value: string; next: number } {
  const quote = src[start];
  let out = '';
  let i = start + 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length) {
      const next = src[i + 1];
      if (next === 'n') out += '\n';
      else if (next === 't') out += '\t';
      else if (next === 'r') out += '\r';
      else out += next;
      i += 2;
      continue;
    }
    if (ch === quote) {
      return { value: out, next: i + 1 };
    }
    out += ch;
    i++;
  }
  throw new Error('Unterminated string in JSONPath expression.');
}

function readBracketContent(src: string, start: number): { content: string; next: number } {
  let depth = 1;
  let i = start + 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\'' || ch === '"') {
      const q = readQuoted(src, i);
      i = q.next;
      continue;
    }
    if (ch === '/' && i > start + 1 && src[i - 1] === '~') {
      // regex literal inside filter
      i++;
      while (i < src.length && src[i] !== '/') {
        if (src[i] === '\\') i++;
        i++;
      }
      i++;
      continue;
    }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) {
        return { content: src.slice(start + 1, i), next: i + 1 };
      }
    }
    i++;
  }
  throw new Error('Unclosed "[" in JSONPath expression.');
}

function parseJsonPath(expr: string): PathStep[] {
  let src = expr.trim();
  if (!src) throw new Error('JSONPath expression cannot be empty.');
  if (src === '$') return [];
  if (src.startsWith('$')) {
    src = src.slice(1);
  } else if (!src.startsWith('.') && !src.startsWith('[')) {
    src = `.${src}`;
  }

  const steps: PathStep[] = [];
  let i = 0;

  while (i < src.length) {
    if (src.startsWith('..', i)) {
      i += 2;
      if (src[i] === '*') {
        steps.push({ kind: 'recursive', key: '*' });
        i++;
      } else if (src[i] === '[') {
        steps.push({ kind: 'recursive', key: '*' });
        // fall through on next iteration to handle bracket step on recursive matches
      } else {
        const start = i;
        while (i < src.length && src[i] !== '.' && src[i] !== '[') i++;
        const key = src.slice(start, i);
        if (!key) throw new Error(`Invalid recursive descent at position ${i}.`);
        steps.push({ kind: 'recursive', key });
      }
      continue;
    }

    if (src[i] === '.') {
      i++;
      if (src[i] === '*') {
        steps.push({ kind: 'wildcard' });
        i++;
      } else {
        const start = i;
        while (i < src.length && src[i] !== '.' && src[i] !== '[') i++;
        const key = src.slice(start, i);
        if (!key) throw new Error(`Expected property name after "." at position ${i}.`);
        steps.push({ kind: 'child', key });
      }
      continue;
    }

    if (src[i] === '[') {
      const { content, next } = readBracketContent(src, i);
      i = next;
      const inner = content.trim();
      if (!inner) throw new Error('Empty bracket selector "[]" in JSONPath.');

      if (inner === '*') {
        steps.push({ kind: 'wildcard' });
      } else if (inner.startsWith('?(') && inner.endsWith(')')) {
        steps.push({ kind: 'filter', expr: inner.slice(2, -1).trim() });
      } else if (inner.startsWith('?')) {
        steps.push({ kind: 'filter', expr: inner.slice(1).trim() });
      } else if (/^-?\d+$/.test(inner)) {
        steps.push({ kind: 'index', index: Number(inner) });
      } else if (inner.includes(':') && !inner.startsWith('\'') && !inner.startsWith('"')) {
        const parts = inner.split(':').map((p) => p.trim());
        if (parts.length > 3) throw new Error(`Invalid slice "[${inner}]".`);
        const toOptInt = (s: string | undefined) => {
          if (!s) return undefined;
          if (!/^-?\d+$/.test(s)) throw new Error(`Invalid slice bound "${s}".`);
          return Number(s);
        };
        steps.push({
          kind: 'slice',
          start: toOptInt(parts[0]),
          end: toOptInt(parts[1]),
          step: toOptInt(parts[2])
        });
      } else {
        // Single quoted key or comma-separated union
        const selectors: Array<string | number> = [];
        let p = 0;
        while (p < inner.length) {
          while (p < inner.length && (inner[p] === ' ' || inner[p] === ',')) p++;
          if (p >= inner.length) break;
          if (inner[p] === '\'' || inner[p] === '"') {
            const q = readQuoted(inner, p);
            selectors.push(q.value);
            p = q.next;
          } else {
            const sStart = p;
            while (p < inner.length && inner[p] !== ',') p++;
            const raw = inner.slice(sStart, p).trim();
            if (/^-?\d+$/.test(raw)) {
              selectors.push(Number(raw));
            } else {
              selectors.push(raw);
            }
          }
        }
        if (selectors.length === 1 && typeof selectors[0] === 'string') {
          steps.push({ kind: 'child', key: selectors[0] });
        } else if (selectors.length === 1 && typeof selectors[0] === 'number') {
          steps.push({ kind: 'index', index: selectors[0] });
        } else {
          steps.push({ kind: 'union', selectors });
        }
      }
      continue;
    }

    throw new Error(`Unexpected token "${src[i]}" in JSONPath expression.`);
  }

  return steps;
}

function collectRecursive(node: unknown, key: string | '*'): unknown[] {
  const results: unknown[] = [];
  function visit(curr: unknown): void {
    if (key === '*') {
      results.push(curr);
    }
    if (Array.isArray(curr)) {
      for (const item of curr) {
        visit(item);
      }
    } else if (isPlainObject(curr)) {
      for (const [k, v] of Object.entries(curr)) {
        if (key !== '*' && k === key) {
          results.push(v);
        }
        visit(v);
      }
    }
  }
  visit(node);
  return results;
}

function resolveSimpleRef(ref: string, current: unknown, root: unknown): { found: boolean; value: unknown } {
  const trimmed = ref.trim();
  if (trimmed === '@') return { found: true, value: current };
  if (trimmed === '$') return { found: true, value: root };
  const base = trimmed.startsWith('$') ? root : current;
  const subExpr = trimmed.startsWith('@') || trimmed.startsWith('$') ? `$${trimmed.slice(1)}` : `$${trimmed}`;
  const steps = parseJsonPath(subExpr);
  let nodes: unknown[] = [base];
  for (const step of steps) {
    nodes = applyStep(nodes, step, root);
    if (nodes.length === 0) return { found: false, value: undefined };
  }
  return { found: true, value: nodes[0] };
}

function parseFilterAtom(
  token: string,
  current: unknown,
  root: unknown
): { found: boolean; value: unknown } {
  const t = token.trim();
  if (t === 'true') return { found: true, value: true };
  if (t === 'false') return { found: true, value: false };
  if (t === 'null') return { found: true, value: null };
  if (/^-?\d+(?:\.\d+)?$/.test(t)) return { found: true, value: Number(t) };
  if ((t.startsWith('\'') && t.endsWith('\'')) || (t.startsWith('"') && t.endsWith('"'))) {
    return { found: true, value: readQuoted(t, 0).value };
  }
  if (t.startsWith('@') || t.startsWith('$')) {
    return resolveSimpleRef(t, current, root);
  }
  return { found: false, value: t };
}

function splitLogical(expr: string, op: '||' | '&&'): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let last = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '\'' || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (depth === 0 && expr.startsWith(op, i)) {
      parts.push(expr.slice(last, i));
      i += op.length - 1;
      last = i + 1;
    }
  }
  parts.push(expr.slice(last));
  return parts;
}

function evaluateFilterExpr(expr: string, current: unknown, root: unknown): boolean {
  let trimmed = expr.trim();
  if (!trimmed) return false;

  // Strip wrapping parentheses if balanced around the entire expression
  while (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    let depth = 0;
    let quote: string | null = null;
    let wrapsAll = true;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (quote) {
        if (ch === '\\') i++;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '\'' || ch === '"') {
        quote = ch;
        continue;
      }
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0 && i < trimmed.length - 1) {
          wrapsAll = false;
          break;
        }
      }
    }
    if (wrapsAll) {
      trimmed = trimmed.slice(1, -1).trim();
    } else {
      break;
    }
  }

  const orParts = splitLogical(trimmed, '||');
  if (orParts.length > 1) {
    return orParts.some((part) => evaluateFilterExpr(part, current, root));
  }

  const andParts = splitLogical(trimmed, '&&');
  if (andParts.length > 1) {
    return andParts.every((part) => evaluateFilterExpr(part, current, root));
  }

  if (trimmed.startsWith('!') && !trimmed.startsWith('!=')) {
    return !evaluateFilterExpr(trimmed.slice(1), current, root);
  }

  // Regex match: @.prop =~ /pattern/flags
  const regexMatch = trimmed.match(/^(.+?)\s*=~\s*\/((?:\\\/|[^/])+)\/([gimsuy]*)$/);
  if (regexMatch) {
    const left = parseFilterAtom(regexMatch[1], current, root);
    if (!left.found || left.value === null || left.value === undefined) return false;
    const re = new RegExp(regexMatch[2], regexMatch[3]);
    return re.test(String(left.value));
  }

  // Comparison operators outside quotes
  const ops = ['===', '!==', '==', '!=', '<=', '>=', '<', '>'] as const;
  let quote: string | null = null;
  let depth = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '\'' || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (depth === 0) {
      const matchedOp = ops.find((op) => trimmed.startsWith(op, i));
      if (matchedOp) {
        const left = parseFilterAtom(trimmed.slice(0, i), current, root);
        const right = parseFilterAtom(trimmed.slice(i + matchedOp.length), current, root);
        if (!left.found || !right.found) return false;
        const lv = left.value;
        const rv = right.value;
        switch (matchedOp) {
          case '===':
            return lv === rv;
          case '!==':
            return lv !== rv;
          case '==':
            return lv === rv;
          case '!=':
            return lv !== rv;
          case '<':
            return typeof lv === 'number' && typeof rv === 'number'
              ? lv < rv
              : String(lv) < String(rv);
          case '<=':
            return typeof lv === 'number' && typeof rv === 'number'
              ? lv <= rv
              : String(lv) <= String(rv);
          case '>':
            return typeof lv === 'number' && typeof rv === 'number'
              ? lv > rv
              : String(lv) > String(rv);
          case '>=':
            return typeof lv === 'number' && typeof rv === 'number'
              ? lv >= rv
              : String(lv) >= String(rv);
        }
      }
    }
  }

  // Existence check e.g. @.isbn
  const atom = parseFilterAtom(trimmed, current, root);
  return atom.found && atom.value !== undefined && atom.value !== null && atom.value !== false;
}

function applyStep(nodes: unknown[], step: PathStep, root: unknown): unknown[] {
  const out: unknown[] = [];

  for (const node of nodes) {
    switch (step.kind) {
      case 'child': {
        if (isPlainObject(node) && Object.prototype.hasOwnProperty.call(node, step.key)) {
          out.push(node[step.key]);
        }
        break;
      }
      case 'wildcard': {
        if (Array.isArray(node)) {
          out.push(...node);
        } else if (isPlainObject(node)) {
          out.push(...Object.values(node));
        }
        break;
      }
      case 'recursive': {
        out.push(...collectRecursive(node, step.key));
        break;
      }
      case 'index': {
        if (Array.isArray(node)) {
          const idx = step.index < 0 ? node.length + step.index : step.index;
          if (idx >= 0 && idx < node.length) {
            out.push(node[idx]);
          }
        }
        break;
      }
      case 'slice': {
        if (Array.isArray(node)) {
          const len = node.length;
          const stepVal = step.step ?? 1;
          if (stepVal === 0) break;
          if (stepVal > 0) {
            let start = step.start ?? 0;
            let end = step.end ?? len;
            if (start < 0) start = Math.max(0, len + start);
            if (end < 0) end = Math.max(0, len + end);
            start = Math.max(0, Math.min(len, start));
            end = Math.max(0, Math.min(len, end));
            for (let i = start; i < end; i += stepVal) out.push(node[i]);
          } else {
            let start = step.start ?? len - 1;
            let end = step.end ?? -len - 1;
            if (start < 0) start = len + start;
            if (end < 0) end = len + end;
            start = Math.min(len - 1, start);
            end = Math.max(-1, end);
            for (let i = start; i > end; i += stepVal) {
              if (i >= 0 && i < len) out.push(node[i]);
            }
          }
        }
        break;
      }
      case 'union': {
        for (const sel of step.selectors) {
          if (typeof sel === 'number' && Array.isArray(node)) {
            const idx = sel < 0 ? node.length + sel : sel;
            if (idx >= 0 && idx < node.length) out.push(node[idx]);
          } else if (typeof sel === 'string' && isPlainObject(node)) {
            if (Object.prototype.hasOwnProperty.call(node, sel)) out.push(node[sel]);
          }
        }
        break;
      }
      case 'filter': {
        if (Array.isArray(node)) {
          for (const item of node) {
            if (evaluateFilterExpr(step.expr, item, root)) {
              out.push(item);
            }
          }
        } else if (isPlainObject(node)) {
          for (const val of Object.values(node)) {
            if (evaluateFilterExpr(step.expr, val, root)) {
              out.push(val);
            }
          }
        }
        break;
      }
    }
  }

  return out;
}

export function evaluateJsonPath(
  input: string,
  expression: string,
  options: { indent?: IndentOption } = {}
): { matches: unknown[]; formatted: string; count: number } {
  const root = parseJsonStrict(input);
  const steps = parseJsonPath(expression);
  let current: unknown[] = [root];
  for (const step of steps) {
    current = applyStep(current, step, root);
  }
  return {
    matches: current,
    formatted: JSON.stringify(current, null, options.indent ?? 2),
    count: current.length
  };
}

// ---------------------------------------------------------------------------
// 5. JSON to TypeScript Interface Inferrer
// ---------------------------------------------------------------------------

function toPascalCase(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  if (!cleaned) return 'GeneratedType';
  return /^[0-9]/.test(cleaned) ? `_${cleaned}` : cleaned;
}

function formatTsPropertyKey(key: string): string {
  return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

export function jsonToTypeScript(
  input: string,
  options: {
    rootName?: string;
    exportTypes?: boolean;
    useTypeAlias?: boolean;
    optionalNullables?: boolean;
  } = {}
): string {
  const root = parseJsonStrict(input);
  const rootName = toPascalCase(options.rootName || 'Root');
  const exportPrefix = options.exportTypes !== false ? 'export ' : '';
  const useTypeAlias = Boolean(options.useTypeAlias);
  const optionalNullables = Boolean(options.optionalNullables);

  const declarations: string[] = [];
  const usedNames = new Set<string>();
  const signatureToName = new Map<string, string>();

  function reserveName(preferred: string): string {
    let candidate = toPascalCase(preferred);
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
    let idx = 2;
    while (usedNames.has(`${candidate}${idx}`)) idx++;
    const finalName = `${candidate}${idx}`;
    usedNames.add(finalName);
    return finalName;
  }

  function inferSamplesType(samples: unknown[], hintName: string): string {
    if (samples.length === 0) return 'unknown';

    const primitives = new Set<string>();
    const arraySamples: unknown[] = [];
    const objectSamples: Record<string, unknown>[] = [];

    for (const s of samples) {
      if (s === null) primitives.add('null');
      else if (typeof s === 'string') primitives.add('string');
      else if (typeof s === 'number') primitives.add('number');
      else if (typeof s === 'boolean') primitives.add('boolean');
      else if (Array.isArray(s)) arraySamples.push(...s);
      else if (isPlainObject(s)) objectSamples.push(s);
    }

    const parts: string[] = Array.from(primitives);

    if (samples.some((s) => Array.isArray(s))) {
      if (arraySamples.length === 0) {
        parts.push('unknown[]');
      } else {
        const elemType = inferSamplesType(arraySamples, `${hintName}Item`);
        const needsParens = elemType.includes(' | ');
        parts.push(needsParens ? `(${elemType})[]` : `${elemType}[]`);
      }
    }

    if (objectSamples.length > 0) {
      parts.push(buildObjectInterface(objectSamples, hintName));
    }

    const uniqueParts = Array.from(new Set(parts));
    return uniqueParts.length > 0 ? uniqueParts.join(' | ') : 'unknown';
  }

  function buildObjectInterface(objects: Record<string, unknown>[], preferredName: string): string {
    const keySet = new Set<string>();
    for (const obj of objects) {
      for (const k of Object.keys(obj)) keySet.add(k);
    }

    const fields: Array<{ key: string; optional: boolean; type: string }> = [];
    for (const key of keySet) {
      let presentCount = 0;
      const values: unknown[] = [];
      for (const obj of objects) {
        if (Object.prototype.hasOwnProperty.call(obj, key)) {
          presentCount++;
          values.push(obj[key]);
        }
      }
      const fieldType = inferSamplesType(values, `${preferredName}${toPascalCase(key)}`);
      const isOptional =
        presentCount < objects.length || (optionalNullables && values.some((v) => v === null));
      fields.push({ key, optional: isOptional, type: fieldType });
    }

    const signature = JSON.stringify(fields);
    const existing = signatureToName.get(signature);
    if (existing) {
      return existing;
    }

    const name = reserveName(preferredName);
    signatureToName.set(signature, name);

    const bodyLines = fields.map(
      (f) => `  ${formatTsPropertyKey(f.key)}${f.optional ? '?' : ''}: ${f.type};`
    );

    const decl = useTypeAlias
      ? `${exportPrefix}type ${name} = {\n${bodyLines.join('\n')}\n};`
      : `${exportPrefix}interface ${name} {\n${bodyLines.join('\n')}\n}`;
    declarations.push(decl);
    return name;
  }

  if (isPlainObject(root)) {
    buildObjectInterface([root], rootName);
  } else if (Array.isArray(root)) {
    const elemType = inferSamplesType(root, `${rootName}Item`);
    const needsParens = elemType.includes(' | ');
    const arrExpr = needsParens ? `(${elemType})[]` : `${elemType}[]`;
    declarations.push(`${exportPrefix}type ${reserveName(rootName)} = ${arrExpr};`);
  } else {
    const primType = inferSamplesType([root], rootName);
    declarations.push(`${exportPrefix}type ${reserveName(rootName)} = ${primType};`);
  }

  return declarations.join('\n\n');
}

// ---------------------------------------------------------------------------
// 6. SQL Dialect Helpers, JSON-to-SQL, CSV-to-SQL, SQL INSERT & IN Generators
// ---------------------------------------------------------------------------

export function quoteSqlIdentifier(name: string, dialect: SqlInsertDialect = 'standard'): string {
  const clean = name.trim() || 'column';
  switch (dialect) {
    case 'mysql':
      return `\`${clean.replace(/`/g, '``')}\``;
    case 'sqlserver':
      return `[${clean.replace(/]/g, ']]')}]`;
    default:
      return `"${clean.replace(/"/g, '""')}"`;
  }
}

export function formatSqlLiteral(value: unknown, dialect: SqlInsertDialect = 'standard'): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'NULL';
  }
  if (typeof value === 'boolean') {
    if (dialect === 'sqlserver' || dialect === 'sqlite') {
      return value ? '1' : '0';
    }
    return value ? 'TRUE' : 'FALSE';
  }
  if (typeof value === 'object') {
    const json = JSON.stringify(value);
    return `'${json.replace(/'/g, "''")}'`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

function inferSqlColumnType(values: unknown[], dialect: SqlInsertDialect): string {
  const nonNull = values.filter((v) => v !== null && v !== undefined);
  if (nonNull.length === 0) return 'TEXT';
  if (nonNull.every((v) => typeof v === 'boolean')) {
    return dialect === 'sqlserver' ? 'BIT' : dialect === 'sqlite' ? 'INTEGER' : 'BOOLEAN';
  }
  if (nonNull.every((v) => typeof v === 'number' && Number.isInteger(v))) {
    return 'INTEGER';
  }
  if (nonNull.every((v) => typeof v === 'number')) {
    return dialect === 'postgresql' ? 'DOUBLE PRECISION' : dialect === 'sqlserver' ? 'FLOAT' : 'REAL';
  }
  return dialect === 'sqlserver' ? 'NVARCHAR(MAX)' : 'TEXT';
}

export function generateSqlInsert(
  tableName: string,
  columns: string[],
  rows: unknown[][],
  options: {
    dialect?: SqlInsertDialect;
    batchSize?: number;
    includeCreateTable?: boolean;
  } = {}
): string {
  const dialect = options.dialect ?? 'postgresql';
  const cleanTable = tableName.trim() || 'records';
  const batchSize = Math.max(1, options.batchSize ?? 100);
  if (columns.length === 0) {
    throw new Error('At least one column is required to generate SQL INSERT statements.');
  }
  if (rows.length === 0) {
    throw new Error('At least one data row is required to generate SQL INSERT statements.');
  }

  const quotedTable = quoteSqlIdentifier(cleanTable, dialect);
  const quotedCols = columns.map((c) => quoteSqlIdentifier(c, dialect));
  const statements: string[] = [];

  if (options.includeCreateTable) {
    const colDefs = columns.map((col, colIdx) => {
      const colValues = rows.map((r) => r[colIdx]);
      const sqlType = inferSqlColumnType(colValues, dialect);
      return `  ${quoteSqlIdentifier(col, dialect)} ${sqlType}`;
    });
    statements.push(`CREATE TABLE ${quotedTable} (\n${colDefs.join(',\n')}\n);`);
  }

  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const valueTuples = chunk.map((row) => {
      const cells = columns.map((_, idx) => formatSqlLiteral(row[idx], dialect));
      return `(${cells.join(', ')})`;
    });
    statements.push(
      `INSERT INTO ${quotedTable} (${quotedCols.join(', ')}) VALUES\n  ${valueTuples.join(',\n  ')};`
    );
  }

  return statements.join('\n\n');
}

export function jsonToSqlInsert(
  input: string,
  options: {
    tableName?: string;
    dialect?: SqlInsertDialect;
    batchSize?: number;
    includeCreateTable?: boolean;
  } = {}
): string {
  const parsed = parseJsonStrict(input);
  const records = Array.isArray(parsed) ? parsed : [parsed];
  if (records.length === 0) {
    throw new Error('JSON array is empty.');
  }
  if (!records.every((r) => isPlainObject(r))) {
    throw new Error('JSON input must be an object or an array of objects.');
  }

  const colSet = new Set<string>();
  for (const rec of records) {
    for (const k of Object.keys(rec)) colSet.add(k);
  }
  const columns = Array.from(colSet);
  const rows = records.map((rec) => columns.map((c) => (Object.prototype.hasOwnProperty.call(rec, c) ? rec[c] : null)));

  return generateSqlInsert(options.tableName || 'records', columns, rows, options);
}

function coerceTabularCell(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === '' || /^null$/i.test(trimmed)) return null;
  if (/^true$/i.test(trimmed)) return true;
  if (/^false$/i.test(trimmed)) return false;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isSafeInteger(num) || !Number.isInteger(num)) {
      return num;
    }
  }
  return raw;
}

export function csvToSql(
  input: string,
  options: {
    tableName?: string;
    dialect?: SqlInsertDialect;
    delimiter?: string;
    hasHeader?: boolean;
    batchSize?: number;
    includeCreateTable?: boolean;
  } = {}
): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('CSV input is empty.');
  }

  const parsed = Papa.parse<string[]>(trimmed, {
    header: false,
    skipEmptyLines: 'greedy',
    delimiter: options.delimiter || undefined
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error(`CSV parse error: ${parsed.errors[0].message}`);
  }

  const matrix = parsed.data;
  if (matrix.length === 0) {
    throw new Error('No rows found in CSV input.');
  }

  const hasHeader = options.hasHeader !== false;
  const maxCols = Math.max(...matrix.map((r) => r.length));

  let columns: string[];
  let dataRows: string[][];

  if (hasHeader) {
    const headerRow = matrix[0];
    columns = Array.from({ length: maxCols }, (_, i) => {
      const rawName = (headerRow[i] ?? '').trim();
      return rawName || `col_${i + 1}`;
    });
    dataRows = matrix.slice(1);
    if (dataRows.length === 0) {
      throw new Error('CSV has a header row but no data rows.');
    }
  } else {
    columns = Array.from({ length: maxCols }, (_, i) => `col_${i + 1}`);
    dataRows = matrix;
  }

  const typedRows = dataRows.map((row) =>
    columns.map((_, idx) => (idx < row.length ? coerceTabularCell(row[idx]) : null))
  );

  return generateSqlInsert(options.tableName || 'records', columns, typedRows, {
    dialect: options.dialect,
    batchSize: options.batchSize,
    includeCreateTable: options.includeCreateTable
  });
}

export function generateSqlInsertFromText(
  input: string,
  options: {
    tableName?: string;
    dialect?: SqlInsertDialect;
    batchSize?: number;
    includeCreateTable?: boolean;
    delimiter?: string;
    hasHeader?: boolean;
  } = {}
): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Input is empty.');
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return jsonToSqlInsert(trimmed, options);
  }
  return csvToSql(trimmed, options);
}

// ---------------------------------------------------------------------------
// 7. SQL Formatter, SQL Minifier, SQL IN Clause
// ---------------------------------------------------------------------------

export function formatSqlQuery(
  input: string,
  options: {
    language?: SqlFormatLanguage;
    tabWidth?: number;
    useTabs?: boolean;
    keywordCase?: KeywordCase;
  } = {}
): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('SQL input is empty.');
  }
  if (!sqlFormatterLib) {
    void preloadSqlFormatter();
    throw new Error('Loading the SQL formatter…');
  }
  return sqlFormatterLib(trimmed, {
    language: (options.language ?? 'sql') as SqlLanguage,
    tabWidth: options.tabWidth ?? 2,
    useTabs: options.useTabs ?? false,
    keywordCase: options.keywordCase ?? 'upper'
  });
}

export function minifySqlQuery(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('SQL input is empty.');
  }

  const tokens: Array<{ type: 'word' | 'string' | 'punct' | 'space'; text: string }> = [];
  let i = 0;
  const len = trimmed.length;

  while (i < len) {
    const ch = trimmed[i];

    // Whitespace
    if (/\s/.test(ch)) {
      while (i < len && /\s/.test(trimmed[i])) i++;
      tokens.push({ type: 'space', text: ' ' });
      continue;
    }

    // Line comment --
    if (ch === '-' && trimmed[i + 1] === '-') {
      i += 2;
      while (i < len && trimmed[i] !== '\n') i++;
      tokens.push({ type: 'space', text: ' ' });
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && trimmed[i + 1] === '*') {
      i += 2;
      while (i < len && !(trimmed[i] === '*' && trimmed[i + 1] === '/')) i++;
      i += 2;
      tokens.push({ type: 'space', text: ' ' });
      continue;
    }

    // Single / double / backtick quoted strings or identifiers
    if (ch === '\'' || ch === '"' || ch === '`') {
      const q = ch;
      let start = i;
      i++;
      while (i < len) {
        if (trimmed[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (trimmed[i] === q) {
          if (trimmed[i + 1] === q) {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      tokens.push({ type: 'string', text: trimmed.slice(start, i) });
      continue;
    }

    // Bracketed identifier [col name]
    if (ch === '[') {
      const start = i;
      i++;
      while (i < len && trimmed[i] !== ']') i++;
      if (i < len) i++;
      tokens.push({ type: 'string', text: trimmed.slice(start, i) });
      continue;
    }

    // Dollar-quoted Postgres string $tag$...$tag$
    if (ch === '$') {
      const m = trimmed.slice(i).match(/^\$([A-Za-z0-9_]*)\$/);
      if (m) {
        const tag = m[0];
        const endIdx = trimmed.indexOf(tag, i + tag.length);
        if (endIdx !== -1) {
          tokens.push({ type: 'string', text: trimmed.slice(i, endIdx + tag.length) });
          i = endIdx + tag.length;
          continue;
        }
      }
    }

    // Punctuation delimiters
    if ('(),;.'.includes(ch)) {
      tokens.push({ type: 'punct', text: ch });
      i++;
      continue;
    }

    // Multi-char operators or word tokens
    if (/[A-Za-z0-9_@$]/.test(ch)) {
      const start = i;
      while (i < len && /[A-Za-z0-9_@$]/.test(trimmed[i])) i++;
      tokens.push({ type: 'word', text: trimmed.slice(start, i) });
      continue;
    }

    tokens.push({ type: 'punct', text: ch });
    i++;
  }

  const noSpaceAround = new Set(['(', ')', ',', ';', '.']);
  let out = '';
  let pendingSpace = false;
  let prevChar = '';

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    if (tok.type === 'space') {
      pendingSpace = true;
      continue;
    }

    const firstChar = tok.text[0];
    const lastChar = tok.text[tok.text.length - 1];
    const suppressSpace =
      !out ||
      (tok.type === 'punct' && noSpaceAround.has(tok.text) && tok.text !== '(') ||
      (tok.type === 'punct' && tok.text === '(' && /[=(,]/.test(prevChar)) ||
      (noSpaceAround.has(prevChar) && prevChar !== ')');

    const hazardCommentJoin =
      (prevChar === '-' && firstChar === '-') || (prevChar === '/' && firstChar === '*');

    const needsWordSep =
      /[A-Za-z0-9_$'"`\]]/.test(prevChar) && /[A-Za-z0-9_$'"`\[]/.test(firstChar);

    if ((pendingSpace && !suppressSpace) || hazardCommentJoin || needsWordSep) {
      out += ' ';
    }

    out += tok.text;
    prevChar = lastChar;
    pendingSpace = false;
  }

  return out.trim();
}

export function generateSqlInClause(
  input: string,
  options: {
    column?: string;
    valueType?: 'auto' | 'string' | 'number';
    deduplicate?: boolean;
    multiline?: boolean;
    notIn?: boolean;
  } = {}
): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Provide at least one value to build an SQL IN clause.');
  }

  let items = trimmed
    .split(/\r?\n|\t|,/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => {
      if ((s.startsWith('\'') && s.endsWith('\'')) || (s.startsWith('"') && s.endsWith('"'))) {
        return s.slice(1, -1);
      }
      return s;
    });

  if (options.deduplicate) {
    items = Array.from(new Set(items));
  }
  if (items.length === 0) {
    throw new Error('No non-empty values found.');
  }

  const mode = options.valueType ?? 'auto';
  const isNumericAll = items.every((item) => /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(item));
  const treatAsNumber = mode === 'number' || (mode === 'auto' && isNumericAll);

  const formattedItems = items.map((item) => {
    if (treatAsNumber && /^-?\d+(?:\.\d+)?$/.test(item)) {
      return item;
    }
    return `'${item.replace(/'/g, "''")}'`;
  });

  const op = options.notIn ? 'NOT IN' : 'IN';
  const body = options.multiline
    ? `(\n  ${formattedItems.join(',\n  ')}\n)`
    : `(${formattedItems.join(', ')})`;

  const col = options.column?.trim();
  return col ? `WHERE ${col} ${op} ${body}` : `${op} ${body}`;
}

// ---------------------------------------------------------------------------
// 8. YAML Formatter & YAML <-> JSON Converter
// ---------------------------------------------------------------------------

export function formatYaml(
  input: string,
  options: { indent?: IndentOption; sortKeys?: boolean; lineWidth?: number } = {}
): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('YAML input is empty.');
  }
  try {
    const docs = yaml.loadAll(input);
    const indent = resolveIndentNumber(options.indent ?? 2);
    const dumpOpts: yaml.DumpOptions = {
      indent,
      sortKeys: Boolean(options.sortKeys),
      lineWidth: options.lineWidth ?? 100,
      noRefs: true
    };
    const formattedDocs = docs.map((doc) => yaml.dump(doc, dumpOpts).trimEnd());
    return formattedDocs.join('\n---\n');
  } catch (err) {
    throw new Error(`Invalid YAML: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function convertYamlJson(
  input: string,
  options: {
    direction?: 'auto' | 'yaml-to-json' | 'json-to-yaml';
    indent?: IndentOption;
    sortKeys?: boolean;
  } = {}
): { output: string; detectedInput: 'json' | 'yaml'; outputFormat: 'json' | 'yaml' } {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Input is empty.');
  }

  let direction = options.direction ?? 'auto';
  if (direction === 'auto') {
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        JSON.parse(trimmed);
        direction = 'json-to-yaml';
      } catch {
        direction = 'yaml-to-json';
      }
    } else {
      direction = 'yaml-to-json';
    }
  }

  if (direction === 'json-to-yaml') {
    const parsed = parseJsonStrict(trimmed);
    const out = yaml
      .dump(parsed, {
        indent: resolveIndentNumber(options.indent ?? 2),
        sortKeys: Boolean(options.sortKeys),
        noRefs: true,
        lineWidth: 100
      })
      .trimEnd();
    return { output: out, detectedInput: 'json', outputFormat: 'yaml' };
  }

  try {
    const docs = yaml.loadAll(input);
    const value = docs.length <= 1 ? (docs[0] ?? null) : docs;
    const indent = options.indent ?? 2;
    const out = options.sortKeys
      ? sortJsonKeys(JSON.stringify(value), { indent })
      : JSON.stringify(value, null, indent);
    return { output: out, detectedInput: 'yaml', outputFormat: 'json' };
  } catch (err) {
    throw new Error(`Invalid YAML: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// ---------------------------------------------------------------------------
// 9. XML Formatter & XML Validator
// ---------------------------------------------------------------------------

export interface XmlValidationResult {
  valid: boolean;
  error?: {
    code: string;
    message: string;
    line: number;
    col: number;
  };
  summary?: {
    rootTag: string;
    elementCount: number;
    attributeCount: number;
  };
}

export function validateXml(
  input: string,
  options: { allowBooleanAttributes?: boolean } = {}
): XmlValidationResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: {
        code: 'EmptyXml',
        message: 'XML input is empty.',
        line: 1,
        col: 1
      }
    };
  }

  const res = XMLValidator.validate(trimmed, {
    allowBooleanAttributes: Boolean(options.allowBooleanAttributes)
  });

  if (res !== true) {
    return {
      valid: false,
      error: {
        code: res.err.code,
        message: res.err.msg,
        line: res.err.line,
        col: res.err.col ?? 1
      }
    };
  }

  const parser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    commentPropName: '#comment',
    cdataPropName: '#cdata',
    allowBooleanAttributes: Boolean(options.allowBooleanAttributes)
  });
  const nodes = parser.parse(trimmed) as Array<Record<string, unknown>>;

  let rootTag = '';
  let elementCount = 0;
  let attributeCount = 0;

  function walk(list: unknown): void {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!isPlainObject(item)) continue;
      for (const [key, val] of Object.entries(item)) {
        if (key === ':@' && isPlainObject(val)) {
          attributeCount += Object.keys(val).length;
        } else if (!key.startsWith('#') && !key.startsWith('?')) {
          if (!rootTag) rootTag = key;
          elementCount++;
          walk(val);
        }
      }
    }
  }
  walk(nodes);

  return {
    valid: true,
    summary: {
      rootTag: rootTag || 'root',
      elementCount,
      attributeCount
    }
  };
}

export function formatXml(
  input: string,
  options: { indent?: IndentOption; minify?: boolean } = {}
): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('XML input is empty.');
  }
  const check = XMLValidator.validate(trimmed, { allowBooleanAttributes: true });
  if (check !== true) {
    throw new Error(`Invalid XML (line ${check.err.line}, col ${check.err.col ?? 1}): ${check.err.msg}`);
  }

  const parser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    commentPropName: '#comment',
    cdataPropName: '#cdata',
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: true,
    allowBooleanAttributes: true
  });
  const parsed = parser.parse(trimmed);
  const builder = new XMLBuilder({
    preserveOrder: true,
    ignoreAttributes: false,
    commentPropName: '#comment',
    cdataPropName: '#cdata',
    format: !options.minify,
    indentBy: resolveIndent(options.indent ?? 2),
    suppressEmptyNode: true,
    suppressBooleanAttributes: false
  });
  return builder.build(parsed).trim();
}

// ---------------------------------------------------------------------------
// 10. Tokenizer-based HTML Formatter & HTML Minifier
// ---------------------------------------------------------------------------

type HtmlToken =
  | { type: 'doctype'; raw: string }
  | { type: 'comment'; raw: string }
  | { type: 'cdata'; raw: string }
  | { type: 'raw'; tag: string; openTag: string; body: string; closeTag: string }
  | { type: 'open'; tag: string; raw: string; selfClosing: boolean }
  | { type: 'close'; tag: string; raw: string }
  | { type: 'text'; raw: string };

const HTML_VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
]);

const HTML_RAW_TAGS = new Set(['script', 'style', 'pre', 'textarea']);

const HTML_INLINE_TAGS = new Set([
  'a',
  'abbr',
  'b',
  'bdi',
  'bdo',
  'br',
  'cite',
  'code',
  'data',
  'del',
  'dfn',
  'em',
  'i',
  'img',
  'ins',
  'kbd',
  'label',
  'mark',
  'q',
  's',
  'samp',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'time',
  'u',
  'var',
  'wbr'
]);

function findTagEnd(src: string, start: number): number {
  let quote: string | null = null;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === '\'') {
      quote = ch;
      continue;
    }
    if (ch === '>') return i;
  }
  return -1;
}

function tokenizeHtml(input: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      tokens.push({ type: 'text', raw: input.slice(i) });
      break;
    }
    if (lt > i) {
      tokens.push({ type: 'text', raw: input.slice(i, lt) });
      i = lt;
    }

    // Comment
    if (input.startsWith('<!--', i)) {
      const end = input.indexOf('-->', i + 4);
      const stop = end === -1 ? len : end + 3;
      tokens.push({ type: 'comment', raw: input.slice(i, stop) });
      i = stop;
      continue;
    }

    // CDATA
    if (input.startsWith('<![CDATA[', i)) {
      const end = input.indexOf(']]>', i + 9);
      const stop = end === -1 ? len : end + 3;
      tokens.push({ type: 'cdata', raw: input.slice(i, stop) });
      i = stop;
      continue;
    }

    // DOCTYPE
    if (/^<!doctype\b/i.test(input.slice(i, i + 12))) {
      const end = findTagEnd(input, i + 2);
      const stop = end === -1 ? len : end + 1;
      tokens.push({ type: 'doctype', raw: input.slice(i, stop) });
      i = stop;
      continue;
    }

    // Closing tag
    if (input[i + 1] === '/') {
      const end = findTagEnd(input, i + 2);
      if (end === -1) {
        tokens.push({ type: 'text', raw: input.slice(i) });
        break;
      }
      const raw = input.slice(i, end + 1);
      const nameMatch = raw.match(/^<\/\s*([a-zA-Z0-9:-]+)/);
      const tag = nameMatch ? nameMatch[1].toLowerCase() : '';
      tokens.push({ type: 'close', tag, raw });
      i = end + 1;
      continue;
    }

    // Opening or self-closing tag
    const tagMatch = input.slice(i).match(/^<([a-zA-Z][a-zA-Z0-9:-]*)/);
    if (!tagMatch) {
      tokens.push({ type: 'text', raw: '<' });
      i++;
      continue;
    }

    const end = findTagEnd(input, i + 1);
    if (end === -1) {
      tokens.push({ type: 'text', raw: input.slice(i) });
      break;
    }

    const tag = tagMatch[1].toLowerCase();
    const rawTag = input.slice(i, end + 1);
    const selfClosing = rawTag.endsWith('/>') || HTML_VOID_TAGS.has(tag);

    if (!selfClosing && HTML_RAW_TAGS.has(tag)) {
      const closeRe = new RegExp(`</\\s*${tag}\\s*>`, 'i');
      const rest = input.slice(end + 1);
      const closeMatch = closeRe.exec(rest);
      if (closeMatch) {
        const body = rest.slice(0, closeMatch.index);
        const closeTag = closeMatch[0];
        tokens.push({ type: 'raw', tag, openTag: rawTag, body, closeTag });
        i = end + 1 + closeMatch.index + closeTag.length;
        continue;
      }
    }

    tokens.push({ type: 'open', tag, raw: rawTag, selfClosing });
    i = end + 1;
  }

  return tokens;
}

export function formatHtml(input: string, options: { indent?: IndentOption } = {}): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('HTML input is empty.');
  }

  const indentUnit = resolveIndent(options.indent ?? 2);
  const tokens = tokenizeHtml(trimmed);
  const lines: string[] = [];
  let depth = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const pad = indentUnit.repeat(depth);

    if (tok.type === 'text') {
      const collapsed = tok.raw.replace(/\s+/g, ' ').trim();
      if (collapsed) {
        lines.push(`${pad}${collapsed}`);
      }
      continue;
    }

    if (tok.type === 'doctype' || tok.type === 'comment' || tok.type === 'cdata') {
      lines.push(`${pad}${tok.raw.trim()}`);
      continue;
    }

    if (tok.type === 'raw') {
      if (tok.tag === 'pre' || tok.tag === 'textarea') {
        lines.push(`${pad}${tok.openTag}${tok.body}${tok.closeTag}`);
      } else {
        const bodyTrimmed = tok.body.trim();
        if (!bodyTrimmed) {
          lines.push(`${pad}${tok.openTag}${tok.closeTag}`);
        } else if (!bodyTrimmed.includes('\n') && bodyTrimmed.length <= 72) {
          lines.push(`${pad}${tok.openTag}${bodyTrimmed}${tok.closeTag}`);
        } else {
          const innerPad = indentUnit.repeat(depth + 1);
          const bodyLines = bodyTrimmed.split(/\r?\n/).map((l) => `${innerPad}${l.trimEnd()}`);
          lines.push(`${pad}${tok.openTag}`);
          lines.push(...bodyLines);
          lines.push(`${pad}${tok.closeTag}`);
        }
      }
      continue;
    }

    if (tok.type === 'open') {
      // Compact single-line leaf element: <tag>short text</tag>
      const next = tokens[i + 1];
      const afterNext = tokens[i + 2];
      if (
        !tok.selfClosing &&
        next?.type === 'text' &&
        afterNext?.type === 'close' &&
        afterNext.tag === tok.tag
      ) {
        const textClean = next.raw.replace(/\s+/g, ' ').trim();
        if (textClean.length <= 80) {
          lines.push(`${pad}${tok.raw}${textClean}${afterNext.raw}`);
          i += 2;
          continue;
        }
      }
      if (!tok.selfClosing && next?.type === 'close' && next.tag === tok.tag) {
        lines.push(`${pad}${tok.raw}${next.raw}`);
        i += 1;
        continue;
      }

      lines.push(`${pad}${tok.raw}`);
      if (!tok.selfClosing) {
        depth++;
      }
      continue;
    }

    if (tok.type === 'close') {
      depth = Math.max(0, depth - 1);
      lines.push(`${indentUnit.repeat(depth)}${tok.raw}`);
    }
  }

  return lines.join('\n');
}

export function minifyHtml(
  input: string,
  options: { removeComments?: boolean; minifyInlineCss?: boolean } = {}
): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('HTML input is empty.');
  }

  const removeComments = options.removeComments !== false;
  const minifyInlineCss = options.minifyInlineCss !== false;
  const tokens = tokenizeHtml(trimmed);
  const out: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'comment') {
      if (!removeComments || tok.raw.startsWith('<!--!') || tok.raw.startsWith('<!--[')) {
        out.push(tok.raw);
      }
      continue;
    }

    if (tok.type === 'raw') {
      if (tok.tag === 'style' && minifyInlineCss && tok.body.trim()) {
        const minCss = minifyCss(tok.body, { removeComments });
        out.push(`${tok.openTag}${minCss}${tok.closeTag}`);
      } else {
        out.push(`${tok.openTag}${tok.body}${tok.closeTag}`);
      }
      continue;
    }

    if (tok.type === 'text') {
      const collapsed = tok.raw.replace(/\s+/g, ' ');
      if (collapsed === ' ') {
        const prev = tokens[i - 1];
        const next = tokens[i + 1];
        const prevInline =
          prev && ((prev.type === 'open' || prev.type === 'close') && HTML_INLINE_TAGS.has(prev.tag));
        const nextInline =
          next && ((next.type === 'open' || next.type === 'close') && HTML_INLINE_TAGS.has(next.tag));
        if (prevInline && nextInline) {
          out.push(' ');
        }
      } else {
        const prev = tokens[i - 1];
        const next = tokens[i + 1];
        let text = collapsed;
        if (!prev || ((prev.type === 'open' || prev.type === 'close') && !HTML_INLINE_TAGS.has(prev.tag))) {
          text = text.replace(/^ /, '');
        }
        if (!next || ((next.type === 'open' || next.type === 'close') && !HTML_INLINE_TAGS.has(next.tag))) {
          text = text.replace(/ $/, '');
        }
        if (text) out.push(text);
      }
      continue;
    }

    // Normalize whitespace inside tag opening/closing brackets
    if (tok.type === 'open' || tok.type === 'close' || tok.type === 'doctype') {
      out.push(tok.raw.replace(/\s+/g, ' ').replace(/\s*>$/, '>'));
    } else {
      out.push(tok.raw);
    }
  }

  return out.join('').trim();
}

// ---------------------------------------------------------------------------
// 11. Tokenizer-based CSS Formatter & CSS Minifier
// ---------------------------------------------------------------------------

interface CssToken {
  type: 'comment' | 'string' | 'punct' | 'word' | 'space';
  value: string;
}

function tokenizeCss(input: string): CssToken[] {
  const tokens: CssToken[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      while (i < len && /\s/.test(input[i])) i++;
      tokens.push({ type: 'space', value: ' ' });
      continue;
    }

    if (ch === '/' && input[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < len && !(input[i] === '*' && input[i + 1] === '/')) i++;
      i = Math.min(len, i + 2);
      tokens.push({ type: 'comment', value: input.slice(start, i) });
      continue;
    }

    if (ch === '"' || ch === '\'') {
      const q = ch;
      const start = i;
      i++;
      while (i < len) {
        if (input[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (input[i] === q) {
          i++;
          break;
        }
        i++;
      }
      tokens.push({ type: 'string', value: input.slice(start, i) });
      continue;
    }

    if ('{};:,()+>~'.includes(ch)) {
      tokens.push({ type: 'punct', value: ch });
      i++;
      continue;
    }

    const start = i;
    while (
      i < len &&
      !/\s/.test(input[i]) &&
      !'{};:,()+>~"\''.includes(input[i]) &&
      !(input[i] === '/' && input[i + 1] === '*')
    ) {
      i++;
    }
    tokens.push({ type: 'word', value: input.slice(start, i) });
  }

  return tokens;
}

function renderCssHeaderOrDecl(slice: CssToken[], isDeclaration: boolean): string {
  let out = '';
  let prev: CssToken | null = null;
  let seenColonInDecl = false;
  let parenDepth = 0;
  const firstNonSpace = slice.find((t) => t.type !== 'space');
  const isAtRuleHeader =
    !isDeclaration && firstNonSpace?.type === 'word' && firstNonSpace.value.startsWith('@');

  for (let i = 0; i < slice.length; i++) {
    const tok = slice[i];
    if (tok.type === 'space') {
      const next = slice[i + 1];
      if (!prev || !next) continue;
      if (prev.value === '(' || next.value === ')' || prev.value === ':') continue;
      if (next.value === ',' || next.value === ';') continue;
      if (!isDeclaration && next.value === ':') continue;
      if (out && !out.endsWith(' ')) out += ' ';
      continue;
    }

    if (tok.type === 'punct' && tok.value === '(') parenDepth++;
    else if (tok.type === 'punct' && tok.value === ')') parenDepth = Math.max(0, parenDepth - 1);

    if (tok.type === 'punct' && tok.value === ':') {
      if ((isDeclaration && !seenColonInDecl) || (isAtRuleHeader && parenDepth > 0)) {
        out += ': ';
        seenColonInDecl = true;
      } else {
        out += ':';
      }
      prev = tok;
      continue;
    }

    if (tok.type === 'punct' && tok.value === ',') {
      out += isDeclaration ? ', ' : ', ';
      prev = tok;
      continue;
    }

    if (tok.type === 'punct' && (tok.value === '>' || tok.value === '+' || tok.value === '~')) {
      if (out && !out.endsWith(' ')) out += ' ';
      out += `${tok.value} `;
      prev = tok;
      continue;
    }

    out += tok.value;
    prev = tok;
  }

  return out.trim();
}

export function formatCss(
  input: string,
  options: { indent?: IndentOption; newlineBetweenRules?: boolean } = {}
): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('CSS input is empty.');
  }

  const indentUnit = resolveIndent(options.indent ?? 2);
  const newlineBetween = options.newlineBetweenRules !== false;
  const tokens = tokenizeCss(trimmed);
  const lines: string[] = [];
  let depth = 0;
  let buffer: CssToken[] = [];
  let parenDepth = 0;

  const flushDeclaration = () => {
    const text = renderCssHeaderOrDecl(buffer, true);
    buffer = [];
    if (text) {
      lines.push(`${indentUnit.repeat(depth)}${text};`);
    }
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    if (tok.type === 'comment') {
      if (buffer.some((b) => b.type !== 'space')) {
        buffer.push(tok);
      } else {
        buffer = [];
        lines.push(`${indentUnit.repeat(depth)}${tok.value}`);
      }
      continue;
    }

    if (tok.type === 'punct' && tok.value === '(') parenDepth++;
    else if (tok.type === 'punct' && tok.value === ')') parenDepth = Math.max(0, parenDepth - 1);

    if (parenDepth === 0 && tok.type === 'punct' && tok.value === '{') {
      const header = renderCssHeaderOrDecl(buffer, false);
      buffer = [];
      lines.push(`${indentUnit.repeat(depth)}${header ? `${header} ` : ''}{`);
      depth++;
      continue;
    }

    if (parenDepth === 0 && tok.type === 'punct' && tok.value === ';') {
      const text = renderCssHeaderOrDecl(buffer, true);
      buffer = [];
      if (text) {
        lines.push(`${indentUnit.repeat(depth)}${text};`);
      }
      continue;
    }

    if (parenDepth === 0 && tok.type === 'punct' && tok.value === '}') {
      flushDeclaration();
      depth = Math.max(0, depth - 1);
      lines.push(`${indentUnit.repeat(depth)}}`);
      if (newlineBetween && depth === 0 && i < tokens.length - 1) {
        lines.push('');
      }
      continue;
    }

    buffer.push(tok);
  }

  const trailing = renderCssHeaderOrDecl(buffer, false);
  if (trailing) {
    lines.push(`${indentUnit.repeat(depth)}${trailing}`);
  }

  return lines.join('\n').trim();
}

export function minifyCss(input: string, options: { removeComments?: boolean } = {}): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('CSS input is empty.');
  }

  const removeComments = options.removeComments !== false;
  const tokens = tokenizeCss(trimmed);
  let out = '';
  let pendingSpace = false;
  let parenDepth = 0;
  let inCalcExpr = false;
  let calcParenStart = 0;
  let prevToken: CssToken | null = null;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    if (tok.type === 'comment') {
      if (!removeComments || tok.value.startsWith('/*!')) {
        out += tok.value;
      }
      continue;
    }

    if (tok.type === 'space') {
      pendingSpace = true;
      continue;
    }

    if (tok.type === 'punct' && tok.value === '(') {
      parenDepth++;
      if (
        prevToken?.type === 'word' &&
        /^(?:calc|clamp|min|max)$/i.test(prevToken.value) &&
        !inCalcExpr
      ) {
        inCalcExpr = true;
        calcParenStart = parenDepth;
      }
    } else if (tok.type === 'punct' && tok.value === ')') {
      if (inCalcExpr && parenDepth === calcParenStart) {
        inCalcExpr = false;
      }
      parenDepth = Math.max(0, parenDepth - 1);
    }

    // Drop redundant semicolon immediately before '}'
    if (tok.type === 'punct' && tok.value === ';') {
      let nextIdx = i + 1;
      while (nextIdx < tokens.length && (tokens[nextIdx].type === 'space' || (tokens[nextIdx].type === 'comment' && removeComments))) {
        nextIdx++;
      }
      if (tokens[nextIdx]?.type === 'punct' && tokens[nextIdx].value === '}') {
        pendingSpace = false;
        continue;
      }
    }

    const noSpacePunct = '{};:,()';
    const isCalcOp = inCalcExpr && (tok.value === '+' || tok.value === '-');
    const prevWasCalcOp = inCalcExpr && prevToken && (prevToken.value === '+' || prevToken.value === '-');

    const prevIsNoSpace =
      prevToken &&
      prevToken.type === 'punct' &&
      (noSpacePunct.includes(prevToken.value) || (!inCalcExpr && '>+~'.includes(prevToken.value)));
    const currIsNoSpace =
      tok.type === 'punct' &&
      (noSpacePunct.includes(tok.value) || (!inCalcExpr && '>+~'.includes(tok.value)));

    if (
      out &&
      pendingSpace &&
      (isCalcOp || prevWasCalcOp || (!prevIsNoSpace && !currIsNoSpace) || (prevToken?.value === ')' && tok.type === 'word'))
    ) {
      // Keep space between ':hover' / '@media' etc. and pseudo vs descendant selectors
      out += ' ';
    } else if (
      out &&
      pendingSpace &&
      prevToken?.type === 'punct' &&
      prevToken.value === ':' &&
      tok.type === 'word'
    ) {
      // Preserve descendant space if needed? No, 'color:red' is valid; 'div :first-child' has space before ':'
    }

    // Preserve descendant selector space before '(' e.g. '@media screen and (min-width: 768px)'
    if (
      out &&
      pendingSpace &&
      tok.type === 'punct' &&
      tok.value === '(' &&
      prevToken?.type === 'word' &&
      /^(?:and|or|not|only)$/i.test(prevToken.value)
    ) {
      out += ' ';
    }

    // Preserve space before ':' when preceded by a word in selector vs property? Actually in CSS,
    // `div :hover` differs from `div:hover`! Keep space before `:` only if `pendingSpace` and not inside declaration.
    // Wait: `color : red` should minify to `color:red`, whereas `div :first-child` is rare; standard CSS minifiers strip space before `:`.

    out += tok.value;
    prevToken = tok;
    pendingSpace = false;
  }

  return out.trim();
}

// ---------------------------------------------------------------------------
// 12. Lightweight Clean-Room Syntax Highlighter (for React JSX rendering)
// ---------------------------------------------------------------------------

export type HighlightLang =
  | 'json'
  | 'sql'
  | 'yaml'
  | 'xml'
  | 'html'
  | 'css'
  | 'typescript'
  | 'text';

export type HighlightTokenType =
  | 'plain'
  | 'keyword'
  | 'string'
  | 'number'
  | 'key'
  | 'comment'
  | 'tag'
  | 'punct'
  | 'boolean';

export interface CodeToken {
  type: HighlightTokenType;
  text: string;
}

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'CREATE', 'TABLE', 'UPDATE', 'SET',
  'DELETE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'AS', 'AND', 'OR', 'NOT', 'IN',
  'IS', 'NULL', 'TRUE', 'FALSE', 'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT', 'OFFSET', 'UNION',
  'DISTINCT', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'INTEGER', 'TEXT', 'REAL', 'BOOLEAN',
  'VARCHAR', 'NVARCHAR', 'BIT', 'FLOAT', 'DOUBLE', 'PRECISION', 'PRIMARY', 'KEY', 'DEFAULT'
]);

const TS_KEYWORDS = new Set([
  'export', 'interface', 'type', 'string', 'number', 'boolean', 'unknown', 'null', 'undefined',
  'true', 'false', 'readonly', 'Record', 'Array'
]);

function highlightLine(line: string, lang: HighlightLang): CodeToken[] {
  if (!line) return [{ type: 'plain', text: '' }];
  if (lang === 'text') return [{ type: 'plain', text: line }];

  const tokens: CodeToken[] = [];
  let i = 0;
  const len = line.length;

  while (i < len) {
    const ch = line[i];

    // Comments
    if ((lang === 'sql' && line.startsWith('--', i)) || (lang === 'yaml' && ch === '#') || (lang === 'typescript' && line.startsWith('//', i))) {
      tokens.push({ type: 'comment', text: line.slice(i) });
      break;
    }
    if ((lang === 'css' || lang === 'sql') && line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2);
      const stop = end === -1 ? len : end + 2;
      tokens.push({ type: 'comment', text: line.slice(i, stop) });
      i = stop;
      continue;
    }
    if ((lang === 'html' || lang === 'xml') && line.startsWith('<!--', i)) {
      const end = line.indexOf('-->', i + 4);
      const stop = end === -1 ? len : end + 3;
      tokens.push({ type: 'comment', text: line.slice(i, stop) });
      i = stop;
      continue;
    }

    // Strings
    if (ch === '"' || ch === '\'') {
      const q = ch;
      let j = i + 1;
      while (j < len) {
        if (line[j] === '\\' && j + 1 < len) {
          j += 2;
          continue;
        }
        if (line[j] === q) {
          j++;
          break;
        }
        j++;
      }
      const raw = line.slice(i, j);
      const isJsonKey = lang === 'json' && /^\s*:/.test(line.slice(j));
      tokens.push({ type: isJsonKey ? 'key' : 'string', text: raw });
      i = j;
      continue;
    }

    // HTML / XML tags
    if ((lang === 'html' || lang === 'xml') && ch === '<') {
      const m = line.slice(i).match(/^<\/?[!?]?[A-Za-z0-9:_-]+/);
      if (m) {
        tokens.push({ type: 'tag', text: m[0] });
        i += m[0].length;
        continue;
      }
    }
    if ((lang === 'html' || lang === 'xml') && (ch === '>' || line.startsWith('/>', i))) {
      const s = line.startsWith('/>', i) ? '/>' : '>';
      tokens.push({ type: 'tag', text: s });
      i += s.length;
      continue;
    }

    // YAML key
    if (lang === 'yaml' && i === line.search(/\S/)) {
      const keyMatch = line.slice(i).match(/^([A-Za-z0-9_.-]+)(\s*:)/);
      if (keyMatch) {
        tokens.push({ type: 'key', text: keyMatch[1] });
        tokens.push({ type: 'punct', text: keyMatch[2] });
        i += keyMatch[0].length;
        continue;
      }
    }

    // Numbers
    if (/[0-9]/.test(ch) || (ch === '-' && /[0-9]/.test(line[i + 1] ?? ''))) {
      const numMatch = line.slice(i).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (numMatch) {
        tokens.push({ type: 'number', text: numMatch[0] });
        i += numMatch[0].length;
        continue;
      }
    }

    // Identifiers / keywords
    if (/[A-Za-z_@]/.test(ch)) {
      const wordMatch = line.slice(i).match(/^[@A-Za-z_][A-Za-z0-9_-]*/);
      if (wordMatch) {
        const w = wordMatch[0];
        let type: HighlightTokenType = 'plain';
        if (lang === 'json' && (w === 'true' || w === 'false' || w === 'null')) {
          type = 'boolean';
        } else if (lang === 'sql' && SQL_KEYWORDS.has(w.toUpperCase())) {
          type = 'keyword';
        } else if (lang === 'typescript' && TS_KEYWORDS.has(w)) {
          type = 'keyword';
        } else if (lang === 'yaml' && (w === 'true' || w === 'false' || w === 'null')) {
          type = 'boolean';
        } else if (lang === 'css' && (w.startsWith('@') || /^\s*:/.test(line.slice(i + w.length)))) {
          type = 'key';
        }
        tokens.push({ type, text: w });
        i += w.length;
        continue;
      }
    }

    // Punctuation
    if ('{}[]():;,='.includes(ch)) {
      tokens.push({ type: 'punct', text: ch });
      i++;
      continue;
    }

    // Plain run
    let j = i + 1;
    while (j < len && !'"{}[]:;,=<>\'-0123456789'.includes(line[j]) && !/[A-Za-z_@/#]/.test(line[j])) {
      j++;
    }
    tokens.push({ type: 'plain', text: line.slice(i, j) });
    i = j;
  }

  return tokens;
}

export function tokenizeCode(code: string, lang: HighlightLang): CodeToken[][] {
  if (!code) return [];
  return code.split(/\r?\n/).map((line) => highlightLine(line, lang));
}

// ---------------------------------------------------------------------------
// 13. M4.2 Tool Specs & Unified Runner
// ---------------------------------------------------------------------------

export type M42Control =
  | 'indent'
  | 'sqlLang'
  | 'keywordCase'
  | 'insertDialect'
  | 'tableName'
  | 'createTable'
  | 'jsonPath'
  | 'delimiter'
  | 'sortOrder'
  | 'deepSort'
  | 'sortKeys'
  | 'wrapQuotes'
  | 'tsOptions'
  | 'sqlIn'
  | 'csvHeader'
  | 'yamlDir'
  | 'removeComments'
  | 'xmlBoolAttrs';

export interface M42ToolSpec {
  inputLabel: string;
  outputLabel: string;
  outputLang: HighlightLang;
  ext: string;
  mime: string;
  sample: string;
  samplePath?: string;
  controls: M42Control[];
}

export const M42_TOOL_SPECS: Record<string, M42ToolSpec> = {
  'css-formatter': {
    inputLabel: 'Input CSS',
    outputLabel: 'Formatted CSS',
    outputLang: 'css',
    ext: 'css',
    mime: 'text/css',
    sample: 'body{margin:0;color:#111;background:#f4f0e8}.card{padding:16px;border:2px solid #111}@media (min-width:768px){.card{padding:24px}}',
    controls: ['indent']
  },
  'css-minifier': {
    inputLabel: 'Input CSS',
    outputLabel: 'Minified CSS',
    outputLang: 'css',
    ext: 'min.css',
    mime: 'text/css',
    sample: '/* Main layout */\n.panel {\n  width: calc(100% - 24px);\n  padding: 12px 16px;\n  border: 2px solid #111111;\n}',
    controls: ['removeComments']
  },
  'csv-to-sql': {
    inputLabel: 'Input CSV / TSV',
    outputLabel: 'Generated SQL',
    outputLang: 'sql',
    ext: 'sql',
    mime: 'application/sql',
    sample: 'id,name,role,active\n1,"Alice, M.",engineer,true\n2,Bob,designer,false',
    controls: ['insertDialect', 'tableName', 'createTable', 'csvHeader']
  },
  'html-formatter': {
    inputLabel: 'Input HTML',
    outputLabel: 'Formatted HTML',
    outputLang: 'html',
    ext: 'html',
    mime: 'text/html',
    sample: '<!DOCTYPE html><html><head><title>Demo</title></head><body><main class="wrap"><h1>Hello</h1><p>Offline tool</p><pre>  keep   spaces  </pre></main></body></html>',
    controls: ['indent']
  },
  'html-minifier': {
    inputLabel: 'Input HTML',
    outputLabel: 'Minified HTML',
    outputLang: 'html',
    ext: 'min.html',
    mime: 'text/html',
    sample: '<!-- Header comment -->\n<div class="box">\n  <span>Hello</span> <strong>World</strong>\n  <style>\n    .box { color: #111111; }\n  </style>\n</div>',
    controls: ['removeComments']
  },
  'json-escape': {
    inputLabel: 'Plain Text Input',
    outputLabel: 'JSON-Escaped String',
    outputLang: 'text',
    ext: 'txt',
    mime: 'text/plain',
    sample: 'Line 1: "Hello, world"\nLine 2:\tTab & slash \\',
    controls: ['wrapQuotes']
  },
  'json-unescape': {
    inputLabel: 'Escaped JSON String',
    outputLabel: 'Unescaped Text',
    outputLang: 'text',
    ext: 'txt',
    mime: 'text/plain',
    sample: 'Line 1: \\"Hello, world\\"\\nLine 2:\\tTab & slash \\\\',
    controls: []
  },
  'json-flatten': {
    inputLabel: 'Nested JSON',
    outputLabel: 'Flattened JSON',
    outputLang: 'json',
    ext: 'json',
    mime: 'application/json',
    sample: '{"user":{"name":"Ada","roles":["admin","editor"]},"meta":{"active":true}}',
    controls: ['delimiter', 'indent']
  },
  'json-unflatten': {
    inputLabel: 'Flattened JSON',
    outputLabel: 'Nested JSON',
    outputLang: 'json',
    ext: 'json',
    mime: 'application/json',
    sample: '{"user.name":"Ada","user.roles.0":"admin","user.roles.1":"editor","meta.active":true}',
    controls: ['delimiter', 'indent']
  },
  'json-minifier': {
    inputLabel: 'Formatted JSON',
    outputLabel: 'Minified JSON',
    outputLang: 'json',
    ext: 'min.json',
    mime: 'application/json',
    sample: '{\n  "app": "LeelKit",\n  "offline": true,\n  "tools": [1, 2, 3]\n}',
    controls: []
  },
  'json-sort-keys': {
    inputLabel: 'Input JSON',
    outputLabel: 'Key-Sorted JSON',
    outputLang: 'json',
    ext: 'json',
    mime: 'application/json',
    sample: '{"zebra":1,"alpha":{"delta":4,"beta":2},"middle":[{"z":9,"a":1}]}',
    controls: ['sortOrder', 'deepSort', 'indent']
  },
  'json-path': {
    inputLabel: 'Input JSON Document',
    outputLabel: 'JSONPath Matches',
    outputLang: 'json',
    ext: 'json',
    mime: 'application/json',
    sample: '{"store":{"book":[{"title":"Clean Code","price":25},{"title":"Refactoring","price":18},{"title":"Algorithms","price":42}]}}',
    samplePath: '$.store.book[?(@.price < 30)].title',
    controls: ['jsonPath', 'indent']
  },
  'json-to-typescript': {
    inputLabel: 'Sample JSON',
    outputLabel: 'TypeScript Interfaces',
    outputLang: 'typescript',
    ext: 'd.ts',
    mime: 'text/typescript',
    sample: '{"id":1,"name":"Ada","tags":["dev","oss"],"profile":{"city":"London","zip":null}}',
    controls: ['tsOptions']
  },
  'json-to-sql': {
    inputLabel: 'JSON Object or Array',
    outputLabel: 'SQL INSERT Statements',
    outputLang: 'sql',
    ext: 'sql',
    mime: 'application/sql',
    sample: '[{"id":1,"name":"Ada","active":true},{"id":2,"name":"Linus","active":false}]',
    controls: ['insertDialect', 'tableName', 'createTable']
  },
  'sql-formatter': {
    inputLabel: 'Raw SQL Query',
    outputLabel: 'Formatted SQL',
    outputLang: 'sql',
    ext: 'sql',
    mime: 'application/sql',
    sample: 'select u.id,u.name,count(o.id) as total from users u left join orders o on o.user_id=u.id where u.active=1 group by u.id,u.name order by total desc;',
    controls: ['sqlLang', 'keywordCase', 'indent']
  },
  'sql-minifier': {
    inputLabel: 'Formatted SQL Query',
    outputLabel: 'Minified SQL',
    outputLang: 'sql',
    ext: 'min.sql',
    mime: 'application/sql',
    sample: "-- Fetch active users\nSELECT id, name\nFROM users\nWHERE status = 'active -- keep'\nORDER BY id ASC;",
    controls: []
  },
  'sql-in-clause': {
    inputLabel: 'Values (newline, comma, or tab separated)',
    outputLabel: 'SQL IN Clause',
    outputLang: 'sql',
    ext: 'sql',
    mime: 'application/sql',
    sample: '101\n102\n103\n102',
    controls: ['sqlIn']
  },
  'sql-insert-generator': {
    inputLabel: 'CSV, TSV, or JSON Rows',
    outputLabel: 'SQL INSERT Output',
    outputLang: 'sql',
    ext: 'sql',
    mime: 'application/sql',
    sample: 'id,email,plan\n1,ada@example.com,pro\n2,grace@example.com,free',
    controls: ['insertDialect', 'tableName', 'createTable']
  },
  'xml-formatter': {
    inputLabel: 'Input XML',
    outputLabel: 'Formatted XML',
    outputLang: 'xml',
    ext: 'xml',
    mime: 'application/xml',
    sample: '<?xml version="1.0"?><catalog><book id="b1"><title>XML Guide</title><year>2026</year></book></catalog>',
    controls: ['indent']
  },
  'xml-validator': {
    inputLabel: 'Input XML',
    outputLabel: 'Validation Report',
    outputLang: 'json',
    ext: 'json',
    mime: 'application/json',
    sample: '<?xml version="1.0"?><config env="prod"><port>8080</port></config>',
    controls: ['xmlBoolAttrs']
  },
  'yaml-formatter': {
    inputLabel: 'Input YAML',
    outputLabel: 'Formatted YAML',
    outputLang: 'yaml',
    ext: 'yaml',
    mime: 'application/yaml',
    sample: 'service:   leelkit\nports:\n- 8080\n- 8443\nenv:\n  mode: offline',
    controls: ['indent', 'sortKeys']
  },
  'yaml-json': {
    inputLabel: 'YAML or JSON Input',
    outputLabel: 'Converted Output',
    outputLang: 'json',
    ext: 'json',
    mime: 'application/json',
    sample: 'name: leelkit\nversion: 2\nfeatures:\n  - offline\n  - private',
    controls: ['yamlDir', 'indent', 'sortKeys']
  }
};

export interface M42RunOptions {
  indentChoice: '2' | '4' | 'tab';
  sqlLang: SqlFormatLanguage;
  keywordCase: 'upper' | 'lower' | 'preserve';
  insertDialect: SqlInsertDialect;
  tableName: string;
  includeCreateTable: boolean;
  jsonPathExpr: string;
  delimiter: string;
  sortOrder: 'asc' | 'desc';
  deepSort: boolean;
  sortKeys: boolean;
  wrapQuotes: boolean;
  tsRootName: string;
  tsUseType: boolean;
  sqlInColumn: string;
  sqlInValueType: 'auto' | 'string' | 'number';
  sqlInDedup: boolean;
  sqlInNotIn: boolean;
  sqlInMultiline: boolean;
  csvHasHeader: boolean;
  yamlDir: 'auto' | 'yaml-to-json' | 'json-to-yaml';
  removeComments: boolean;
  xmlBoolAttrs: boolean;
}

export interface M42RunResult {
  output: string;
  error: string | null;
  lang: HighlightLang;
  ext: string;
  mime: string;
  status: string;
  xmlResult?: XmlValidationResult;
  savingsPct?: number;
}

export function runCodeFormatterTool(slug: string, input: string, opts: M42RunOptions): M42RunResult {
  const spec = M42_TOOL_SPECS[slug] ?? M42_TOOL_SPECS['json-minifier'];
  if (!input.trim()) {
    return {
      output: '',
      error: null,
      lang: spec.outputLang,
      ext: spec.ext,
      mime: spec.mime,
      status: 'Ready · paste text or upload a file'
    };
  }

  const indentVal: IndentOption = opts.indentChoice === 'tab' ? '\t' : Number(opts.indentChoice);

  try {
    let output = '';
    let lang = spec.outputLang;
    let ext = spec.ext;
    let mime = spec.mime;
    let status = 'Processed locally';
    let xmlResult: XmlValidationResult | undefined;
    let savingsPct: number | undefined;

    switch (slug) {
      case 'css-formatter':
        output = formatCss(input, { indent: indentVal });
        status = `Formatted CSS · ${output.split('\n').length} lines`;
        break;
      case 'css-minifier':
        output = minifyCss(input, { removeComments: opts.removeComments });
        savingsPct = Math.round(((input.length - output.length) / Math.max(1, input.length)) * 100);
        status = `Minified CSS · ${input.length} → ${output.length} chars (${savingsPct}%)`;
        break;
      case 'csv-to-sql':
        output = csvToSql(input, {
          tableName: opts.tableName,
          dialect: opts.insertDialect,
          hasHeader: opts.csvHasHeader,
          includeCreateTable: opts.includeCreateTable
        });
        status = `Generated ${opts.insertDialect.toUpperCase()} SQL from CSV`;
        break;
      case 'html-formatter':
        output = formatHtml(input, { indent: indentVal });
        status = `Formatted HTML · ${output.split('\n').length} lines`;
        break;
      case 'html-minifier':
        output = minifyHtml(input, { removeComments: opts.removeComments });
        savingsPct = Math.round(((input.length - output.length) / Math.max(1, input.length)) * 100);
        status = `Minified HTML · ${input.length} → ${output.length} chars (${savingsPct}%)`;
        break;
      case 'json-escape':
        output = escapeJsonString(input, { wrapQuotes: opts.wrapQuotes });
        status = `Escaped JSON string · ${output.length} chars`;
        break;
      case 'json-unescape':
        output = unescapeJsonString(input);
        status = `Unescaped string · ${output.length} chars`;
        break;
      case 'json-flatten':
        output = flattenJson(input, { delimiter: opts.delimiter, indent: indentVal });
        status = `Flattened JSON (${Object.keys(JSON.parse(output)).length} keys)`;
        break;
      case 'json-unflatten':
        output = unflattenJson(input, { delimiter: opts.delimiter, indent: indentVal });
        status = 'Unflattened JSON';
        break;
      case 'json-minifier':
        output = minifyJson(input);
        savingsPct = Math.round(((input.length - output.length) / Math.max(1, input.length)) * 100);
        status = `Minified JSON · ${input.length} → ${output.length} chars (${savingsPct}%)`;
        break;
      case 'json-sort-keys':
        output = sortJsonKeys(input, { order: opts.sortOrder, deep: opts.deepSort, indent: indentVal });
        status = `Sorted JSON keys (${opts.sortOrder.toUpperCase()})`;
        break;
      case 'json-path': {
        const res = evaluateJsonPath(input, opts.jsonPathExpr, { indent: indentVal });
        output = res.formatted;
        status = `JSONPath matched ${res.count} item${res.count === 1 ? '' : 's'}`;
        break;
      }
      case 'json-to-typescript':
        output = jsonToTypeScript(input, { rootName: opts.tsRootName, useTypeAlias: opts.tsUseType });
        status = `Inferred TypeScript definitions for ${opts.tsRootName || 'Root'}`;
        break;
      case 'json-to-sql':
        output = jsonToSqlInsert(input, {
          tableName: opts.tableName,
          dialect: opts.insertDialect,
          includeCreateTable: opts.includeCreateTable
        });
        status = `Generated ${opts.insertDialect.toUpperCase()} SQL from JSON`;
        break;
      case 'sql-formatter':
        output = formatSqlQuery(input, {
          language: opts.sqlLang,
          tabWidth: opts.indentChoice === 'tab' ? 2 : Number(opts.indentChoice),
          useTabs: opts.indentChoice === 'tab',
          keywordCase: opts.keywordCase
        });
        status = `Formatted ${opts.sqlLang.toUpperCase()} query`;
        break;
      case 'sql-minifier':
        output = minifySqlQuery(input);
        savingsPct = Math.round(((input.length - output.length) / Math.max(1, input.length)) * 100);
        status = `Minified SQL · ${input.length} → ${output.length} chars (${savingsPct}%)`;
        break;
      case 'sql-in-clause':
        output = generateSqlInClause(input, {
          column: opts.sqlInColumn,
          valueType: opts.sqlInValueType,
          deduplicate: opts.sqlInDedup,
          notIn: opts.sqlInNotIn,
          multiline: opts.sqlInMultiline
        });
        status = `Generated SQL ${opts.sqlInNotIn ? 'NOT IN' : 'IN'} clause`;
        break;
      case 'sql-insert-generator':
        output = generateSqlInsertFromText(input, {
          tableName: opts.tableName,
          dialect: opts.insertDialect,
          includeCreateTable: opts.includeCreateTable
        });
        status = `Generated ${opts.insertDialect.toUpperCase()} INSERT statements`;
        break;
      case 'xml-formatter':
        output = formatXml(input, { indent: indentVal });
        status = `Formatted XML · ${output.split('\n').length} lines`;
        break;
      case 'xml-validator':
        xmlResult = validateXml(input, { allowBooleanAttributes: opts.xmlBoolAttrs });
        output = JSON.stringify(xmlResult, null, 2);
        status = xmlResult.valid
          ? `Valid XML · <${xmlResult.summary?.rootTag}> (${xmlResult.summary?.elementCount} elements)`
          : `Invalid XML · line ${xmlResult.error?.line}, col ${xmlResult.error?.col}`;
        break;
      case 'yaml-formatter':
        output = formatYaml(input, { indent: indentVal, sortKeys: opts.sortKeys });
        status = `Formatted YAML · ${output.split('\n').length} lines`;
        break;
      case 'yaml-json': {
        const conv = convertYamlJson(input, {
          direction: opts.yamlDir,
          indent: indentVal,
          sortKeys: opts.sortKeys
        });
        output = conv.output;
        lang = conv.outputFormat;
        ext = conv.outputFormat === 'yaml' ? 'yaml' : 'json';
        mime = conv.outputFormat === 'yaml' ? 'application/yaml' : 'application/json';
        status = `Converted ${conv.detectedInput.toUpperCase()} → ${conv.outputFormat.toUpperCase()}`;
        break;
      }
      default:
        throw new Error(`Unsupported tool slug: ${slug}`);
    }

    return { output, error: null, lang, ext, mime, status, xmlResult, savingsPct };
  } catch (err) {
    return {
      output: '',
      error: err instanceof Error ? err.message : String(err),
      lang: spec.outputLang,
      ext: spec.ext,
      mime: spec.mime,
      status: 'Validation error'
    };
  }
}
