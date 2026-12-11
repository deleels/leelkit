import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import m45Tools from '../../src/tools/developer/batch-m4-5';
import m45I18n from '../../src/i18n/tools/m4_5.json';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));

import BatchM45Ui from '../../src/tools/developer/batch-m4-5-ui';
import {
  CODE_IMAGE_SAMPLE,
  MOCK_PRESETS,
  TOTAL_TRACKED_KEYS,
  USER_AGENT_PRESETS,
  buildCssPlaygroundDoc,
  buildHtmlPlaygroundDoc,
  buildJsPlaygroundDoc,
  collectLocalBrowserInfo,
  computeCodeCanvasLayout,
  detectCodeLanguage,
  escapeClosingScriptTag,
  formatMockDatasetAsCsv,
  formatMockDatasetAsJson,
  formatMockDatasetAsSql,
  generateMockDataset,
  normalizeKeyboardEvent,
  parseUserAgent,
  prepareJsExecutionBody,
  renderCodeToCanvas,
  tokenizeCodeForImage
} from '../../src/engines/playground-mock';

const EXPECTED_SLUGS = [
  'browser-info',
  'code-to-image',
  'css-playground',
  'html-playground',
  'javascript-playground',
  'keyboard-tester',
  'mock-csv',
  'mock-data-generator',
  'mock-json',
  'user-agent'
] as const;

describe('M4.5 catalog & i18n registration', () => {
  it('registers all 10 M4.5 developer slugs with clean metadata', () => {
    const slugs = m45Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());
    expect(m45Tools).toHaveLength(10);
    for (const tool of m45Tools) {
      expect(tool.category).toBe('developer');
      expect(tool.milestone).toBe('M4.5');
      expect(typeof tool.load).toBe('function');
      const entry = (m45I18n as Record<string, { name?: string; shortDesc?: string }>)[tool.slug];
      expect(entry).toBeDefined();
      expect(entry.name?.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc?.trim().length).toBeGreaterThan(15);
    }
  });
});

describe('M4.5 sandboxed playground document builders', () => {
  it('builds isolated HTML, CSS, and JS playground documents safely', () => {
    expect(escapeClosingScriptTag('const s = "</script>";')).toBe('const s = "<\\/script>";');

    const htmlDoc = buildHtmlPlaygroundDoc(
      { html: '<div id="box">Hi</div>', css: '#box{color:red}', js: 'console.log("ok")' },
      'run-1'
    );
    expect(htmlDoc).toContain('<!doctype html>');
    expect(htmlDoc).toContain('<style>');
    expect(htmlDoc).toContain('#box{color:red}');
    expect(htmlDoc).toContain('jellykit-playground-console');
    expect(htmlDoc).toContain('console.log("ok")');

    const cssDoc = buildCssPlaygroundDoc('.a{display:grid}', '<div class="a"></div>', 'run-2');
    expect(cssDoc).toContain('.a{display:grid}');
    expect(cssDoc).toContain('<div class="a"></div>');

    expect(prepareJsExecutionBody('2 + 2')).toBe('return (2 + 2);');
    expect(prepareJsExecutionBody('const a = 1; return a;')).toBe('const a = 1; return a;');

    const jsDoc = buildJsPlaygroundDoc('console.warn("careful"); return 42;', 'run-3');
    expect(jsDoc).toContain('id="jk-console-output"');
    expect(jsDoc).toContain('id="jk-return-value"');
    expect(jsDoc).toContain('jellykit-playground-result');
    expect(jsDoc).toContain('return 42;');
  });
});

describe('M4.5 code-to-image engine', () => {
  it('detects languages, tokenizes lines, and computes deterministic canvas geometry', () => {
    expect(detectCodeLanguage('{"a":1}', 'auto')).toBe('json');
    expect(detectCodeLanguage('<div class="x"></div>', 'auto')).toBe('html');
    expect(detectCodeLanguage('SELECT id FROM users;', 'auto')).toBe('sql');
    expect(detectCodeLanguage('interface Foo { id: string }', 'auto')).toBe('typescript');

    const tokens = tokenizeCodeForImage('const x = 42; // test', 'javascript');
    expect(tokens).toHaveLength(1);
    expect(tokens[0].some((t) => t.type === 'keyword' && t.text === 'const')).toBe(true);
    expect(tokens[0].some((t) => t.type === 'number' && t.text === '42')).toBe(true);
    expect(tokens[0].some((t) => t.type === 'comment')).toBe(true);

    const withFrame = computeCodeCanvasLayout({
      code: CODE_IMAGE_SAMPLE,
      language: 'auto',
      themeId: 'jellykit-dark',
      backgroundId: 'sunset',
      title: 'app.ts',
      windowStyle: 'macos',
      padding: 40,
      fontSize: 14,
      showLineNumbers: true,
      borderRadius: 12,
      scale: 2
    });
    const noFrame = computeCodeCanvasLayout({
      code: CODE_IMAGE_SAMPLE,
      language: 'auto',
      themeId: 'jellykit-dark',
      backgroundId: 'transparent',
      title: '',
      windowStyle: 'none',
      padding: 16,
      fontSize: 14,
      showLineNumbers: false,
      borderRadius: 8,
      scale: 2
    });

    expect(withFrame.titlebarHeight).toBe(40);
    expect(noFrame.titlebarHeight).toBe(0);
    expect(withFrame.width).toBeGreaterThan(noFrame.width);
    expect(withFrame.height).toBeGreaterThan(noFrame.height);
  });

  it('draws onto a 2D canvas context and sets scaled pixel dimensions', () => {
    const fillText = vi.fn();
    const fillRect = vi.fn();
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      fillRect,
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      clip: vi.fn(),
      stroke: vi.fn(),
      strokeRect: vi.fn(),
      arc: vi.fn(),
      fillText,
      measureText: vi.fn((txt: string) => ({ width: txt.length * 8 }))
    } as unknown as CanvasRenderingContext2D;

    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => mockCtx)
    } as unknown as HTMLCanvasElement;

    const layout = renderCodeToCanvas(fakeCanvas, {
      code: 'const hello = "world";',
      language: 'javascript',
      themeId: 'dracula',
      backgroundId: 'mint-sky',
      title: 'hello.js',
      windowStyle: 'macos',
      padding: 32,
      fontSize: 14,
      showLineNumbers: true,
      borderRadius: 10,
      scale: 2
    });

    expect(fakeCanvas.width).toBe(layout.width * 2);
    expect(fakeCanvas.height).toBe(layout.height * 2);
    expect(fillText).toHaveBeenCalled();
    expect(fillRect).toHaveBeenCalled();
  });
});

describe('M4.5 mock data generators (JSON / CSV / SQL)', () => {
  it('generates reproducible seeded datasets with valid CSV/JSON/SQL serialization', () => {
    const fields = MOCK_PRESETS[0].fields;
    const runA = generateMockDataset({ fields, count: 5, seed: 'unit-seed-1' });
    const runB = generateMockDataset({ fields, count: 5, seed: 'unit-seed-1' });
    expect(runA.rows).toEqual(runB.rows);
    expect(runA.rows).toHaveLength(5);
    expect(runA.rows[0].id).toBe(1);
    expect(String(runA.rows[0].email)).toContain('@');

    const jsonStr = formatMockDatasetAsJson(runA.rows, { pretty: true, wrapperKey: 'users' });
    const parsed = JSON.parse(jsonStr) as { users: Array<{ id: number; email: string }> };
    expect(parsed.users).toHaveLength(5);
    expect(parsed.users[4].id).toBe(5);

    const csvStr = formatMockDatasetAsCsv(
      [{ note: 'hello, "world"', count: 3 }],
      ['note', 'count'],
      { delimiter: ',', includeHeader: true }
    );
    expect(csvStr).toBe('note,count\n"hello, ""world""",3');

    const sqlStr = formatMockDatasetAsSql([{ id: 1, name: "O'Reilly" }], ['id', 'name'], 'people');
    expect(sqlStr).toContain('INSERT INTO "people" ("id", "name") VALUES');
    expect(sqlStr).toContain("(1, 'O''Reilly')");
  });
});

describe('M4.5 keyboard, browser-info & user-agent analyzers', () => {
  it('normalizes keyboard events and parses major User-Agent strings locally', () => {
    const spaceSnap = normalizeKeyboardEvent({
      key: ' ',
      code: 'Space',
      location: 0,
      shiftKey: true,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      repeat: false,
      which: 32
    });
    expect(spaceSnap.key).toBe('Space');
    expect(spaceSnap.modifiers).toEqual(['Shift']);
    expect(spaceSnap.locationLabel).toBe('Standard');
    expect(TOTAL_TRACKED_KEYS).toBeGreaterThan(50);

    const chromeMac = parseUserAgent(USER_AGENT_PRESETS[0].ua);
    expect(chromeMac.browser.name).toBe('Chrome');
    expect(chromeMac.engine.name).toBe('Blink');
    expect(chromeMac.os.name).toBe('macOS');
    expect(chromeMac.device.type).toBe('Desktop');

    const safariIos = parseUserAgent(USER_AGENT_PRESETS[1].ua);
    expect(safariIos.browser.name).toBe('Safari');
    expect(safariIos.os.name).toBe('iOS');
    expect(safariIos.flags.isMobile).toBe(true);

    const edgeWin = parseUserAgent(USER_AGENT_PRESETS[3].ua);
    expect(edgeWin.browser.name).toBe('Microsoft Edge');
    expect(edgeWin.os.name).toBe('Windows');

    const bot = parseUserAgent(USER_AGENT_PRESETS[5].ua);
    expect(bot.flags.isBot).toBe(true);
    expect(bot.device.type).toBe('Bot / CLI');

    const browserInfo = collectLocalBrowserInfo();
    expect(browserInfo.capabilities.length).toBeGreaterThan(4);
    expect(browserInfo.timeZone.length).toBeGreaterThan(0);
  });
});

describe('M4.5 React UI integration', () => {
  it('renders sandboxed iframe without allow-same-origin and handles postMessage relay', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const jsTool = m45Tools.find((t) => t.slug === 'javascript-playground')!;
    await act(async () => {
      root.render(createElement(BatchM45Ui, { tool: jsTool }));
    });

    const iframe = container.querySelector('iframe[data-testid="m45-playground-iframe"]') as HTMLIFrameElement;
    expect(iframe).not.toBeNull();
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts');
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-same-origin');
    expect(iframe.getAttribute('src')).toContain('playground.html');

    const postMessageSpy = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', {
      configurable: true,
      value: { postMessage: postMessageSpy }
    });

    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow as unknown as Window,
          data: { type: 'jellykit-playground-ready' }
        })
      );
    });
    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'jellykit-preview', html: expect.stringContaining('jk-console-output') }),
      '*'
    );

    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow as unknown as Window,
          data: { type: 'jellykit-playground-console', runId: 'javascript-playground-1', level: 'log', text: 'hello sandbox' }
        })
      );
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow as unknown as Window,
          data: { type: 'jellykit-playground-result', runId: 'javascript-playground-1', text: '42' }
        })
      );
    });

    const consoleBox = container.querySelector('[data-testid="m45-playground-console"]');
    expect(consoleBox?.textContent).toContain('hello sandbox');
    expect(consoleBox?.textContent).toContain('42');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('renders all remaining M4.5 tool UIs cleanly in jsdom', async () => {
    const getCtxSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      for (const tool of m45Tools) {
        await act(async () => {
          root.render(createElement(BatchM45Ui, { tool }));
        });
        expect(container.textContent?.length).toBeGreaterThan(20);
      }

      // Verify keyboard tester reacts to keydown
      const kbTool = m45Tools.find((t) => t.slug === 'keyboard-tester')!;
      await act(async () => {
        root.render(createElement(BatchM45Ui, { tool: kbTool }));
      });
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA' }));
      });
      expect(container.querySelector('[data-key-code="KeyA"]')?.getAttribute('data-tested')).toBe('true');
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      getCtxSpy.mockRestore();
    }
  });
});
