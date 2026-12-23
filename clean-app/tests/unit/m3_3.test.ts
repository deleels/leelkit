import { beforeAll, describe, expect, it } from 'vitest';
import m33Tools from '../../src/tools/text/batch-m3-3';
import m33Locale from '../../src/i18n/tools/m3_3.json';
import { renderKatexMath, preloadKatex } from '../../src/engines/markdown-latex';
import {
  exportLatexProjectZip,
  extractLatexOutline,
  getBusyTexConfig,
  parseTexDiagnostics
} from '../../src/engines/latex';

const EXPECTED_SLUGS = [
  'latex-editor'
];

beforeAll(async () => {
  await preloadKatex();
});

describe('M3.3 Tool Manifest & Locale Metadata', () => {
  it('registers all 1 M3.3 tools in text category with i18n entries', () => {
    expect(m33Tools).toHaveLength(1);
    expect(m33Tools.map((t) => t.slug)).toEqual(EXPECTED_SLUGS);
    for (const tool of m33Tools) {
      expect(tool.category).toBe('text');
      expect(tool.milestone).toBe('M3.3');
      const entry = (m33Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry?.name).toBeTruthy();
      expect(entry?.shortDesc).toBeTruthy();
    }
  });
});

describe('M3.3 KaTeX & MV3-Safe BusyTeX Configuration', () => {
  it('renders KaTeX math expressions and extracts LaTeX outline & diagnostics', () => {
    const katexHtml = renderKatexMath('E = mc^2', false);
    expect(katexHtml).toContain('class="katex"');

    const outline = extractLatexOutline('\\section{Intro}\n% \\section{Commented}\n\\subsection*{Methods}');
    expect(outline).toEqual([
      { level: 2, command: 'section', title: 'Intro', line: 1 },
      { level: 3, command: 'subsection', title: 'Methods', line: 3 }
    ]);

    const diags = parseTexDiagnostics('! Undefined control sequence.\nl.14 \\foo\nLaTeX Warning: Reference `x\' on page 1 undefined.');
    expect(diags.filter((d) => d.severity === 'error')).toHaveLength(1);
    expect(diags.filter((d) => d.severity === 'warning')).toHaveLength(1);

    const zipBytes = exportLatexProjectZip({ 'main.tex': '\\documentclass{article}' });
    expect(zipBytes[0]).toBe(0x50); // 'P'
    expect(zipBytes[1]).toBe(0x4b); // 'K'
  });

  it('enforces local MV3 CSP-safe BusyTeX paths with zero CDN or blob URLs', () => {
    const cfg = getBusyTexConfig();
    expect(cfg.workerUrl).toMatch(/\/tex\/tex-worker\.js$/);
    expect(cfg.wasmUrl).toMatch(/\/tex\/wasm\/busytex\.wasm$/);
    expect(cfg.jsUrl).toMatch(/\/tex\/wasm\/busytex\.js$/);
    expect(cfg.bundlesUrl).toMatch(/\/tex\/bundles$/);
    expect(cfg.enableCtan).toBe(false);
    expect(cfg.enableLazyFS).toBe(false);
    expect(cfg.ctanProxyUrl).toBeNull();

    const serialized = JSON.stringify(cfg);
    expect(serialized).not.toContain('blob:');
    expect(serialized).not.toContain('packages.siglum.org');
  });
});

describe('LaTeX syntax highlighting', () => {
  it('treats escaped symbols as commands so \\% does not start a comment', async () => {
    const { tokenizeLatexLine } = await import('../../src/engines/latex');
    const tokens = tokenizeLatexLine('100\\% done % real comment');
    expect(tokens.find((t) => t.text === '\\%')?.kind).toBe('command');
    expect(tokens.find((t) => t.kind === 'comment')?.text).toBe('% real comment');
    expect(tokenizeLatexLine('a \\\\ b').find((t) => t.text === '\\\\')?.kind).toBe('command');
  });
});

describe('LaTeX online packages', () => {
  it('stays offline by default and uses packages.siglum.org only when allowed', async () => {
    const { getBusyTexConfig, SIGLUM_RELEASE_URL } = await import('../../src/engines/latex');
    const offline = getBusyTexConfig();
    expect(offline.enableCtan).toBe(false);
    expect(offline.ctanProxyUrl).toBeNull();
    const online = getBusyTexConfig(true);
    expect(online.enableCtan).toBe(true);
    expect(online.ctanProxyUrl).toBe(SIGLUM_RELEASE_URL);
    expect(online.xzwasmUrl).toMatch(/\/tex\/xzwasm\.js$/);
  });

  it('lists the files a failed compile could not find', async () => {
    const { findMissingTexFiles } = await import('../../src/engines/latex');
    const log = "! LaTeX Error: File `tikz.sty' not found.\n! LaTeX Error: File `siunitx.sty' not found.\n! LaTeX Error: File `tikz.sty' not found.";
    expect(findMissingTexFiles(log)).toEqual(['tikz.sty', 'siunitx.sty']);
    expect(findMissingTexFiles('Output written on main.pdf')).toEqual([]);
  });
});
