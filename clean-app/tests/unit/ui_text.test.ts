import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';
import { afterEach, describe, expect, it } from 'vitest';
import id from '../../src/i18n/ui/id.json';
import { loadUiText, tx } from '../../src/i18n/ui';

const toolsDir = path.resolve(import.meta.dirname, '../../src/tools');
const files = fs.readdirSync(toolsDir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && !path.basename(f).startsWith('batch-'));
const dict: Record<string, string> = id;
type Node = { type: string; [key: string]: unknown };

function walk(node: unknown, visit: (n: Node) => void): void {
  if (Array.isArray(node)) { for (const n of node) walk(n, visit); return; }
  if (!node || typeof node !== 'object' || typeof (node as Node).type !== 'string') return;
  visit(node as Node);
  for (const [key, value] of Object.entries(node)) if (key !== 'loc') walk(value, visit);
}

const names = (s: string) => new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));

describe('text in the tool screens', () => {
  afterEach(() => { document.documentElement.lang = 'en'; });

  it('has an Indonesian translation for every text', () => {
    const missing: string[] = [];
    const bare: string[] = [];
    for (const file of files) {
      const ast = parse(fs.readFileSync(path.join(toolsDir, file), 'utf8'), { sourceType: 'module', plugins: ['typescript', 'jsx'] });
      walk(ast.program, (n) => {
        if (n.type === 'CallExpression' && (n.callee as Node).name === 'tx') {
          const arg = (n.arguments as Node[])[0];
          if (arg.type === 'StringLiteral' && !(String(arg.value) in dict)) missing.push(`${file}: ${arg.value}`);
        }
        if (n.type === 'JSXText' && /[A-Za-z]{2}/.test(String(n.value))) bare.push(`${file}: ${String(n.value).trim()}`);
      });
    }
    expect(missing).toEqual([]);
    expect(bare, 'wrap the text in tx()').toEqual([]);
  });

  it('uses only the placeholders of the English text', () => {
    for (const [en, text] of Object.entries(dict)) {
      expect(text.trim(), en).not.toBe('');
      for (const name of names(text)) expect(names(en).has(name), `${en} → ${text}`).toBe(true);
    }
  });

  it('shows Indonesian when the page is Indonesian, and fills in values', async () => {
    expect(tx('Page {pageNumber}', { pageNumber: 3 })).toBe('Page 3');
    await loadUiText('id');
    expect(tx('Choose PDF')).toBe('Choose PDF');
    document.documentElement.lang = 'id';
    expect(tx('Choose PDF')).toBe('Pilih PDF');
    expect(tx('Page {pageNumber}', { pageNumber: 3 })).toBe('Halaman 3');
    expect(tx('not in the list')).toBe('not in the list');
  });
});
