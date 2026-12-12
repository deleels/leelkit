export type PlaygroundKind = 'html-playground' | 'css-playground' | 'javascript-playground';

export interface PlaygroundConsoleEntry {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error' | 'result' | 'system';
  text: string;
  timestamp: string;
}

export interface PlaygroundSample {
  html: string;
  css: string;
  js: string;
}

export const PLAYGROUND_SAMPLES: Record<PlaygroundKind, PlaygroundSample> = {
  'html-playground': {
    html: `<main class="card">
  <span class="badge">SANDBOXED</span>
  <h1>Hello, LeelKit!</h1>
  <p>Edit HTML, CSS, or JS and preview it locally inside an isolated iframe.</p>
  <button id="demo-btn" type="button">Click counter: 0</button>
</main>`,
    css: `body {
  margin: 0;
  padding: 24px;
  font-family: system-ui, -apple-system, sans-serif;
  background: #f4f0e8;
  color: #111111;
}
.card {
  max-width: 460px;
  background: #ffffff;
  border: 2px solid #111111;
  border-radius: 12px;
  box-shadow: 4px 4px 0 #111111;
  padding: 20px;
}
.badge {
  display: inline-block;
  padding: 3px 8px;
  font-size: 11px;
  font-weight: 800;
  background: #6ee7b7;
  border: 2px solid #111111;
  border-radius: 6px;
}
button {
  margin-top: 8px;
  padding: 8px 14px;
  font-weight: 700;
  background: #ffd84d;
  border: 2px solid #111111;
  border-radius: 6px;
  box-shadow: 2px 2px 0 #111111;
  cursor: pointer;
}`,
    js: `let count = 0;
const btn = document.getElementById('demo-btn');
if (btn) {
  btn.addEventListener('click', () => {
    count += 1;
    btn.textContent = 'Click counter: ' + count;
    console.log('Button clicked', { count });
  });
}`
  },
  'css-playground': {
    html: `<section class="grid">
  <article class="tile accent-yellow">
    <h2>Layout</h2>
    <p>CSS Grid & Flexbox live preview.</p>
  </article>
  <article class="tile accent-mint">
    <h2>Tokens</h2>
    <p>Zero external network requests.</p>
  </article>
  <article class="tile accent-sky">
    <h2>Motion</h2>
    <p>Hover cards for tactile lift.</p>
  </article>
</section>`,
    css: `body {
  margin: 0;
  padding: 20px;
  font-family: system-ui, -apple-system, sans-serif;
  background: #f4f0e8;
  color: #111111;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 14px;
}
.tile {
  padding: 16px;
  border: 2px solid #111111;
  border-radius: 10px;
  box-shadow: 4px 4px 0 #111111;
  transition: transform 140ms ease, box-shadow 140ms ease;
}
.tile:hover {
  transform: translate(-2px, -2px);
  box-shadow: 6px 6px 0 #111111;
}
.tile h2 { margin: 0 0 6px; font-size: 16px; }
.tile p { margin: 0; font-size: 13px; }
.accent-yellow { background: #ffd84d; }
.accent-mint { background: #6ee7b7; }
.accent-sky { background: #7fd8ff; }`,
    js: ''
  },
  'javascript-playground': {
    html: '',
    css: '',
    js: `const tools = ['HTML', 'CSS', 'JavaScript'];
const summary = tools.map((name, idx) => ({ id: idx + 1, name, offline: true }));
console.log('Running locally in sandbox:', summary);
console.warn('No external network access inside this iframe.');
return summary.length + ' tools ready';`
  }
};

export function escapeClosingScriptTag(source: string): string {
  return source.replace(/<\/(script)/gi, '<\\/$1');
}

function buildConsoleBridgeScript(runId: string, renderInDoc: boolean): string {
  const safeRunId = JSON.stringify(runId);
  return `<script>
(function () {
  var RUN_ID = ${safeRunId};
  var RENDER_IN_DOC = ${renderInDoc ? 'true' : 'false'};
  function serializeValue(value, seen) {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    var t = typeof value;
    if (t === 'string') return value;
    if (t === 'number' || t === 'boolean' || t === 'bigint' || t === 'symbol') return String(value);
    if (t === 'function') return '[Function ' + (value.name || 'anonymous') + ']';
    if (value instanceof Error) return value.name + ': ' + value.message + (value.stack ? '\\n' + value.stack : '');
    if (value instanceof Date) return value.toISOString();
    if (value instanceof RegExp) return String(value);
    var tracker = seen || new WeakSet();
    if (typeof value === 'object') {
      if (tracker.has(value)) return '[Circular]';
      tracker.add(value);
      try {
        if (Array.isArray(value)) {
          return '[' + value.map(function (item) { return serializeArgJson(item, tracker); }).join(', ') + ']';
        }
        var keys = Object.keys(value);
        var pairs = keys.slice(0, 40).map(function (k) {
          return JSON.stringify(k) + ': ' + serializeArgJson(value[k], tracker);
        });
        if (keys.length > 40) pairs.push('... (' + (keys.length - 40) + ' more)');
        return '{ ' + pairs.join(', ') + ' }';
      } catch (err) {
        return Object.prototype.toString.call(value);
      }
    }
    return String(value);
  }
  function serializeArgJson(value, seen) {
    if (typeof value === 'string') return JSON.stringify(value);
    return serializeValue(value, seen);
  }
  function postToParent(payload) {
    try {
      window.parent.postMessage(payload, '*');
    } catch (_) {}
  }
  function appendDocEntry(level, text) {
    if (!RENDER_IN_DOC) return;
    var container = document.getElementById('jk-console-output');
    if (!container) return;
    var empty = document.getElementById('jk-console-empty');
    if (empty) empty.remove();
    var row = document.createElement('div');
    row.className = 'jk-log-row jk-log-' + level;
    var badge = document.createElement('span');
    badge.className = 'jk-log-badge';
    badge.textContent = level.toUpperCase();
    var pre = document.createElement('pre');
    pre.className = 'jk-log-text';
    pre.textContent = text;
    row.appendChild(badge);
    row.appendChild(pre);
    container.appendChild(row);
  }
  function emit(level, args) {
    var parts = [];
    for (var i = 0; i < args.length; i++) {
      parts.push(serializeValue(args[i]));
    }
    var text = parts.join(' ');
    appendDocEntry(level, text);
    postToParent({ type: 'leelkit-playground-console', runId: RUN_ID, level: level, text: text });
  }
  var orig = {
    log: console.log ? console.log.bind(console) : function () {},
    info: console.info ? console.info.bind(console) : function () {},
    warn: console.warn ? console.warn.bind(console) : function () {},
    error: console.error ? console.error.bind(console) : function () {},
    debug: console.debug ? console.debug.bind(console) : function () {},
    clear: console.clear ? console.clear.bind(console) : function () {}
  };
  console.log = function () { emit('log', arguments); orig.log.apply(console, arguments); };
  console.info = function () { emit('info', arguments); orig.info.apply(console, arguments); };
  console.warn = function () { emit('warn', arguments); orig.warn.apply(console, arguments); };
  console.error = function () { emit('error', arguments); orig.error.apply(console, arguments); };
  console.debug = function () { emit('log', arguments); orig.debug.apply(console, arguments); };
  console.clear = function () {
    if (RENDER_IN_DOC) {
      var container = document.getElementById('jk-console-output');
      if (container) container.textContent = '';
    }
    postToParent({ type: 'leelkit-playground-clear', runId: RUN_ID });
    orig.clear();
  };
  window.__jkReportResult = function (val) {
    var text = serializeValue(val);
    if (RENDER_IN_DOC) {
      var retBox = document.getElementById('jk-return-value');
      if (retBox) {
        retBox.hidden = false;
        var valEl = document.getElementById('jk-return-text');
        if (valEl) valEl.textContent = text;
      }
    }
    postToParent({ type: 'leelkit-playground-result', runId: RUN_ID, text: text });
  };
  window.addEventListener('error', function (event) {
    var err = event && event.error;
    var msg;
    if (err && err.name === 'SyntaxError') {
      // A syntax error in the user's code surfaces through the sandbox's document.write call.
      // Show only the parser message, without that wrapper text or the sandbox stack.
      msg = 'SyntaxError: ' + String(err.message || '').replace(/^Failed to execute 'write' on 'Document': /, '');
    } else {
      msg = err ? serializeValue(err) : (event && event.message ? event.message : 'Script error');
    }
    emit('error', [msg]);
  });
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event && event.reason !== undefined ? serializeValue(event.reason) : 'Unhandled Promise rejection';
    emit('error', ['UnhandledRejection: ' + reason]);
  });
})();
</script>`;
}

export function buildHtmlPlaygroundDoc(
  sample: { html: string; css?: string; js?: string },
  runId = 'html-run'
): string {
  const html = sample.html ?? '';
  const css = sample.css ?? '';
  const js = sample.js ?? '';
  const bridge = buildConsoleBridgeScript(runId, false);
  const styleBlock = css.trim() ? `<style>\n${css}\n</style>` : '';
  const scriptBlock = js.trim()
    ? `<script>\n${escapeClosingScriptTag(js)}\n</script>`
    : '';

  if (/<html[\s>]/i.test(html) || /<!doctype/i.test(html)) {
    let doc = html;
    if (/<head[\s>]/i.test(doc)) {
      doc = doc.replace(/<head([^>]*)>/i, `<head$1>\n${bridge}\n${styleBlock}`);
    } else if (/<body[\s>]/i.test(doc)) {
      doc = doc.replace(/<body([^>]*)>/i, `<head>${bridge}${styleBlock}</head><body$1>`);
    } else {
      doc = `${bridge}${styleBlock}${doc}`;
    }
    if (scriptBlock) {
      if (/<\/body>/i.test(doc)) {
        doc = doc.replace(/<\/body>/i, `${scriptBlock}\n</body>`);
      } else {
        doc = `${doc}\n${scriptBlock}`;
      }
    }
    return doc;
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${bridge}
${styleBlock}
</head>
<body>
${html}
${scriptBlock}
</body>
</html>`;
}

export function buildCssPlaygroundDoc(css: string, html: string, runId = 'css-run'): string {
  const bridge = buildConsoleBridgeScript(runId, false);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${bridge}
<style>
${css}
</style>
</head>
<body>
${html}
</body>
</html>`;
}

export function prepareJsExecutionBody(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return '';
  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const startsWithStmt = /^(const|let|var|function|class|if|for|while|do|switch|try|throw|return|debugger|import|export|\/\/|\/\*)\b/;
  if (lines.length === 1 && !trimmed.includes(';') && !startsWithStmt.test(trimmed)) {
    return `return (${trimmed});`;
  }
  return code;
}

export function buildJsPlaygroundDoc(code: string, runId = 'js-run'): string {
  const bridge = buildConsoleBridgeScript(runId, true);
  const safeBody = escapeClosingScriptTag(prepareJsExecutionBody(code));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${bridge}
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 14px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
    line-height: 1.5;
    background: #141413;
    color: #f4f0e8;
  }
  .jk-section-label {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #b5afa2;
    margin: 0 0 8px;
  }
  #jk-console-output {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  #jk-console-empty {
    color: #8f8a80;
    font-style: italic;
  }
  .jk-log-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 6px 8px;
    border: 1.5px solid #353430;
    border-radius: 6px;
    background: #1f1f1c;
  }
  .jk-log-warn { border-color: #ffd84d; background: rgba(255, 216, 77, 0.1); }
  .jk-log-error { border-color: #ff6b5e; background: rgba(255, 107, 94, 0.14); color: #ffb4ad; }
  .jk-log-badge {
    font-size: 10px;
    font-weight: 800;
    padding: 1px 5px;
    border-radius: 4px;
    background: #2f2f2b;
    color: #f4f0e8;
    flex-shrink: 0;
  }
  .jk-log-warn .jk-log-badge { background: #ffd84d; color: #111111; }
  .jk-log-error .jk-log-badge { background: #ff6b5e; color: #111111; }
  .jk-log-text {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-word;
    font-family: inherit;
    flex: 1;
  }
  #jk-return-value {
    margin-top: 12px;
    padding: 8px 10px;
    border: 1.5px solid #6ee7b7;
    border-radius: 6px;
    background: rgba(110, 231, 183, 0.1);
  }
  #jk-return-text {
    margin: 4px 0 0;
    white-space: pre-wrap;
    word-break: break-word;
    color: #6ee7b7;
  }
</style>
</head>
<body>
<div class="jk-section-label">Sandboxed Console</div>
<div id="jk-console-output">
  <div id="jk-console-empty">Executed with no console output.</div>
</div>
<div id="jk-return-value" hidden>
  <div class="jk-section-label">Return Value</div>
  <pre id="jk-return-text"></pre>
</div>
<script>
(async function () {
  try {
    var __jkResult = await (async function () {
      ${safeBody}
    })();
    if (__jkResult !== undefined && typeof window.__jkReportResult === 'function') {
      window.__jkReportResult(__jkResult);
    }
  } catch (err) {
    console.error(err);
  }
})();
</script>
</body>
</html>`;
}

/* ============================================================================
 * Code-to-Image Canvas Engine
 * ============================================================================ */

export type CodeImageThemeId =
  | 'leelkit-dark'
  | 'leelkit-light'
  | 'dracula'
  | 'nord'
  | 'monokai'
  | 'solarized-dark';

export type CodeImageBackgroundId =
  | 'sunset'
  | 'mint-sky'
  | 'yellow-brutal'
  | 'lavender'
  | 'slate'
  | 'transparent';

export type CodeImageLanguage =
  | 'auto'
  | 'typescript'
  | 'javascript'
  | 'html'
  | 'css'
  | 'json'
  | 'sql'
  | 'python';

export type CodeWindowStyle = 'macos' | 'windows' | 'minimal' | 'none';

export interface CodeImageTheme {
  id: CodeImageThemeId;
  label: string;
  cardBg: string;
  titlebarBg: string;
  borderColor: string;
  titleColor: string;
  lineNumberColor: string;
  plain: string;
  keyword: string;
  string: string;
  number: string;
  comment: string;
  tag: string;
  operator: string;
  fn: string;
}

export const CODE_IMAGE_THEMES: Record<CodeImageThemeId, CodeImageTheme> = {
  'leelkit-dark': {
    id: 'leelkit-dark',
    label: 'LeelKit Dark',
    cardBg: '#18181b',
    titlebarBg: '#222226',
    borderColor: '#111111',
    titleColor: '#b5afa2',
    lineNumberColor: '#6b675f',
    plain: '#f4f0e8',
    keyword: '#c4b5fd',
    string: '#6ee7b7',
    number: '#ffd84d',
    comment: '#8f8a80',
    tag: '#ff5c8a',
    operator: '#ffa94d',
    fn: '#7fd8ff'
  },
  'leelkit-light': {
    id: 'leelkit-light',
    label: 'LeelKit Cream',
    cardBg: '#fffdf8',
    titlebarBg: '#eae4d7',
    borderColor: '#111111',
    titleColor: '#4a4740',
    lineNumberColor: '#8d877a',
    plain: '#111111',
    keyword: '#6d28d9',
    string: '#047857',
    number: '#b45309',
    comment: '#78716c',
    tag: '#be123c',
    operator: '#c2410c',
    fn: '#1d4ed8'
  },
  dracula: {
    id: 'dracula',
    label: 'Dracula',
    cardBg: '#282a36',
    titlebarBg: '#21222c',
    borderColor: '#191a21',
    titleColor: '#bd93f9',
    lineNumberColor: '#6272a4',
    plain: '#f8f8f2',
    keyword: '#ff79c6',
    string: '#f1fa8c',
    number: '#bd93f9',
    comment: '#6272a4',
    tag: '#ff79c6',
    operator: '#ffb86c',
    fn: '#50fa7b'
  },
  nord: {
    id: 'nord',
    label: 'Nord',
    cardBg: '#2e3440',
    titlebarBg: '#272c36',
    borderColor: '#1e222a',
    titleColor: '#d8dee9',
    lineNumberColor: '#616e88',
    plain: '#eceff4',
    keyword: '#81a1c1',
    string: '#a3be8c',
    number: '#b48ead',
    comment: '#616e88',
    tag: '#bf616a',
    operator: '#88c0d0',
    fn: '#88c0d0'
  },
  monokai: {
    id: 'monokai',
    label: 'Monokai',
    cardBg: '#272822',
    titlebarBg: '#1e1f1c',
    borderColor: '#141512',
    titleColor: '#a6e22e',
    lineNumberColor: '#75715e',
    plain: '#f8f8f2',
    keyword: '#f92672',
    string: '#e6db74',
    number: '#ae81ff',
    comment: '#75715e',
    tag: '#f92672',
    operator: '#fd971f',
    fn: '#a6e22e'
  },
  'solarized-dark': {
    id: 'solarized-dark',
    label: 'Solarized Dark',
    cardBg: '#002b36',
    titlebarBg: '#073642',
    borderColor: '#001e26',
    titleColor: '#93a1a1',
    lineNumberColor: '#586e75',
    plain: '#eee8d5',
    keyword: '#859900',
    string: '#2aa198',
    number: '#d33682',
    comment: '#586e75',
    tag: '#268bd2',
    operator: '#cb4b16',
    fn: '#268bd2'
  }
};

export interface CodeBackgroundPreset {
  id: CodeImageBackgroundId;
  label: string;
  stops: [string, string] | null;
}

export const CODE_IMAGE_BACKGROUNDS: Record<CodeImageBackgroundId, CodeBackgroundPreset> = {
  sunset: { id: 'sunset', label: 'Coral Sunset', stops: ['#ff6b5e', '#ffd84d'] },
  'mint-sky': { id: 'mint-sky', label: 'Mint Sky', stops: ['#6ee7b7', '#7fd8ff'] },
  'yellow-brutal': { id: 'yellow-brutal', label: 'Neo Yellow', stops: ['#ffd84d', '#ffa94d'] },
  lavender: { id: 'lavender', label: 'Lavender Pink', stops: ['#c4b5fd', '#ff5c8a'] },
  slate: { id: 'slate', label: 'Deep Slate', stops: ['#334155', '#0f172a'] },
  transparent: { id: 'transparent', label: 'Transparent', stops: null }
};

export const CODE_IMAGE_SAMPLE = `interface ToolResult {
  slug: string;
  localOnly: boolean;
  bytesProcessed: number;
}

export function formatSummary(res: ToolResult): string {
  // Runs 100% locally in your browser
  return \`[\${res.slug}] processed \${res.bytesProcessed} B\`;
}`;

export type CodeTokenKind = 'plain' | 'keyword' | 'string' | 'number' | 'comment' | 'tag' | 'operator' | 'fn';

export interface CodeToken {
  type: CodeTokenKind;
  text: string;
}

const CODE_KEYWORDS = new Set([
  'import', 'export', 'from', 'default', 'function', 'const', 'let', 'var', 'return',
  'if', 'else', 'for', 'while', 'switch', 'case', 'break', 'continue', 'try', 'catch',
  'finally', 'throw', 'new', 'class', 'extends', 'interface', 'type', 'enum', 'async',
  'await', 'true', 'false', 'null', 'undefined', 'void', 'typeof', 'in', 'of', 'as',
  'def', 'elif', 'lambda', 'pass', 'with', 'select', 'where', 'insert', 'into', 'values',
  'create', 'table', 'order', 'by', 'group', 'join', 'on', 'and', 'or', 'not'
]);

export function detectCodeLanguage(code: string, hint: CodeImageLanguage): Exclude<CodeImageLanguage, 'auto'> {
  if (hint !== 'auto') return hint;
  const trimmed = code.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  if (/^\s*<(!doctype|html|div|main|section|svg|span|p)\b/i.test(trimmed)) return 'html';
  if (/\b(SELECT|INSERT|UPDATE|CREATE TABLE)\b/i.test(trimmed)) return 'sql';
  if (/\b(def |import .+:|\bprint\()/.test(trimmed)) return 'python';
  if (/\b(interface|type\s+\w+\s*=|:\s*(string|number|boolean)\b)/.test(trimmed)) return 'typescript';
  if (/[.#@a-z-]+\s*\{[^}]*:[^}]*\}/i.test(trimmed) && !/\b(function|const|let|var)\b/.test(trimmed)) return 'css';
  return 'javascript';
}

export function tokenizeCodeForImage(code: string, language: CodeImageLanguage = 'auto'): CodeToken[][] {
  const resolved = detectCodeLanguage(code, language);
  const lines = (code || '').split(/\r?\n/);
  const tokenRegex =
    resolved === 'html'
      ? /(<!--[\s\S]*?-->|<\/?[A-Za-z][A-Za-z0-9-]*|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\b\d+(?:\.\d+)?\b|[<>\/=])/g
      : /(\/\/.*$|#.*$|--\s.*$|`(?:\\.|[^`])*`|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\b\d+(?:\.\d+)?(?:px|rem|em|%)?\b|\b[A-Za-z_$][A-Za-z0-9_$-]*\b|[=+\-*/<>!&|?:{}()[\].,;]+)/g;

  return lines.map((line) => {
    if (!line) return [{ type: 'plain', text: '' }];
    const tokens: CodeToken[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    tokenRegex.lastIndex = 0;
    while ((match = tokenRegex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ type: 'plain', text: line.slice(lastIndex, match.index) });
      }
      const text = match[0];
      let type: CodeTokenKind = 'plain';
      if (
        text.startsWith('//') ||
        text.startsWith('<!--') ||
        (resolved === 'python' && text.startsWith('#')) ||
        (resolved === 'sql' && text.startsWith('--'))
      ) {
        type = 'comment';
      } else if (text.startsWith('"') || text.startsWith("'") || text.startsWith('`')) {
        type = 'string';
      } else if (resolved === 'html' && (text.startsWith('<') && text.length > 1)) {
        type = 'tag';
      } else if (/^\d/.test(text)) {
        type = 'number';
      } else if (CODE_KEYWORDS.has(text) || CODE_KEYWORDS.has(text.toLowerCase()) && resolved === 'sql') {
        type = 'keyword';
      } else if (/^[=+\-*/<>!&|?:]+$/.test(text)) {
        type = 'operator';
      } else if (/^[A-Za-z_$]/.test(text) && line[match.index + text.length] === '(') {
        type = 'fn';
      }
      tokens.push({ type, text });
      lastIndex = match.index + text.length;
    }
    if (lastIndex < line.length) {
      tokens.push({ type: 'plain', text: line.slice(lastIndex) });
    }
    return tokens;
  });
}

export interface CodeImageOptions {
  code: string;
  language: CodeImageLanguage;
  themeId: CodeImageThemeId;
  backgroundId: CodeImageBackgroundId;
  title: string;
  windowStyle: CodeWindowStyle;
  padding: number;
  fontSize: number;
  showLineNumbers: boolean;
  borderRadius: number;
  scale: number;
}

export interface CodeCanvasLayout {
  width: number;
  height: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  titlebarHeight: number;
  lineHeight: number;
  gutterWidth: number;
  codePadX: number;
  codePadY: number;
  resolvedLang: Exclude<CodeImageLanguage, 'auto'>;
  lines: CodeToken[][];
}

export function computeCodeCanvasLayout(options: CodeImageOptions): CodeCanvasLayout {
  const padding = Math.max(0, Math.min(96, options.padding));
  const fontSize = Math.max(10, Math.min(24, options.fontSize));
  const lineHeight = Math.round(fontSize * 1.55);
  const resolvedLang = detectCodeLanguage(options.code, options.language);
  const lines = tokenizeCodeForImage(options.code || ' ', options.language);
  const rawLines = (options.code || ' ').split(/\r?\n/);
  const maxChars = rawLines.reduce((max, l) => Math.max(max, l.length), 24);
  const charWidth = fontSize * 0.61;
  const digits = String(lines.length).length;
  const gutterWidth = options.showLineNumbers ? Math.max(28, digits * charWidth + 16) : 0;
  const codePadX = 22;
  const codePadY = 18;
  const titlebarHeight = options.windowStyle === 'none' ? 0 : 40;

  const cardW = Math.max(360, Math.min(1280, Math.ceil(maxChars * charWidth + gutterWidth + codePadX * 2)));
  const cardH = titlebarHeight + codePadY * 2 + Math.max(1, lines.length) * lineHeight;

  return {
    width: cardW + padding * 2,
    height: cardH + padding * 2,
    cardX: padding,
    cardY: padding,
    cardW,
    cardH,
    titlebarHeight,
    lineHeight,
    gutterWidth,
    codePadX,
    codePadY,
    resolvedLang,
    lines
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function renderCodeToCanvas(
  canvas: HTMLCanvasElement,
  options: CodeImageOptions
): CodeCanvasLayout {
  const layout = computeCodeCanvasLayout(options);
  const scale = Math.max(1, Math.min(3, options.scale || 2));
  canvas.width = Math.round(layout.width * scale);
  canvas.height = Math.round(layout.height * scale);

  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx) return layout;

  const theme = CODE_IMAGE_THEMES[options.themeId] ?? CODE_IMAGE_THEMES['leelkit-dark'];
  const bg = CODE_IMAGE_BACKGROUNDS[options.backgroundId] ?? CODE_IMAGE_BACKGROUNDS.sunset;

  ctx.save();
  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, layout.width, layout.height);

  if (bg.stops) {
    const grad = ctx.createLinearGradient(0, 0, layout.width, layout.height);
    grad.addColorStop(0, bg.stops[0]);
    grad.addColorStop(1, bg.stops[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, layout.width, layout.height);
  }

  // Neo-brutalist offset shadow behind card
  ctx.save();
  drawRoundedRectPath(ctx, layout.cardX + 6, layout.cardY + 6, layout.cardW, layout.cardH, options.borderRadius);
  ctx.fillStyle = 'rgba(17, 17, 17, 0.38)';
  ctx.fill();
  ctx.restore();

  // Main code card
  ctx.save();
  drawRoundedRectPath(ctx, layout.cardX, layout.cardY, layout.cardW, layout.cardH, options.borderRadius);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.clip();

  if (layout.titlebarHeight > 0) {
    ctx.fillStyle = theme.titlebarBg;
    ctx.fillRect(layout.cardX, layout.cardY, layout.cardW, layout.titlebarHeight);

    const centerY = layout.cardY + layout.titlebarHeight / 2;
    if (options.windowStyle === 'macos') {
      const dots = ['#ff5f56', '#ffbd2e', '#27c93f'];
      dots.forEach((color, idx) => {
        ctx.beginPath();
        ctx.arc(layout.cardX + 20 + idx * 18, centerY, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      });
    } else if (options.windowStyle === 'windows') {
      ctx.strokeStyle = theme.titleColor;
      ctx.lineWidth = 1.5;
      const rightX = layout.cardX + layout.cardW - 18;
      ctx.beginPath();
      ctx.moveTo(rightX - 4, centerY - 4);
      ctx.lineTo(rightX + 4, centerY + 4);
      ctx.moveTo(rightX + 4, centerY - 4);
      ctx.lineTo(rightX - 4, centerY + 4);
      ctx.stroke();
      ctx.strokeRect(rightX - 24, centerY - 4, 8, 8);
      ctx.beginPath();
      ctx.moveTo(rightX - 44, centerY + 3);
      ctx.lineTo(rightX - 36, centerY + 3);
      ctx.stroke();
    }

    if (options.title.trim()) {
      ctx.fillStyle = theme.titleColor;
      ctx.font = '600 12px "JetBrains Mono Variable", ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(options.title.trim(), layout.cardX + layout.cardW / 2, centerY);
    }
  }

  const fontSpec = `500 ${options.fontSize}px "JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.font = fontSpec;
  ctx.textBaseline = 'top';
  const startY = layout.cardY + layout.titlebarHeight + layout.codePadY;
  const codeStartX = layout.cardX + layout.codePadX + layout.gutterWidth;

  layout.lines.forEach((tokens, lineIdx) => {
    const y = startY + lineIdx * layout.lineHeight;
    if (options.showLineNumbers) {
      ctx.fillStyle = theme.lineNumberColor;
      ctx.textAlign = 'right';
      ctx.fillText(String(lineIdx + 1), layout.cardX + layout.codePadX + layout.gutterWidth - 14, y);
    }

    ctx.textAlign = 'left';
    let cursorX = codeStartX;
    for (const token of tokens) {
      if (!token.text) continue;
      ctx.fillStyle = theme[token.type] ?? theme.plain;
      ctx.fillText(token.text, cursorX, y);
      cursorX += ctx.measureText(token.text).width;
    }
  });
  ctx.restore();

  // Card border
  drawRoundedRectPath(ctx, layout.cardX, layout.cardY, layout.cardW, layout.cardH, options.borderRadius);
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.borderColor;
  ctx.stroke();

  ctx.restore();
  return layout;
}

/* ============================================================================
 * Mock Data Generator Engine (JSON / CSV / SQL)
 * ============================================================================ */

export type MockFieldType =
  | 'autoIncrement'
  | 'uuid'
  | 'fullName'
  | 'firstName'
  | 'lastName'
  | 'username'
  | 'email'
  | 'phone'
  | 'company'
  | 'jobTitle'
  | 'department'
  | 'city'
  | 'country'
  | 'streetAddress'
  | 'zipCode'
  | 'boolean'
  | 'integer'
  | 'float'
  | 'price'
  | 'date'
  | 'datetime'
  | 'url'
  | 'ipv4'
  | 'colorHex'
  | 'enum'
  | 'lorem';

export interface MockFieldSchema {
  id: string;
  name: string;
  type: MockFieldType;
  min?: number;
  max?: number;
  decimals?: number;
  options?: string;
}

export interface MockPreset {
  id: string;
  label: string;
  fields: MockFieldSchema[];
}

export const MOCK_FIELD_TYPE_LABELS: Record<MockFieldType, string> = {
  autoIncrement: 'Auto ID (1, 2, ...)',
  uuid: 'UUID v4',
  fullName: 'Full Name',
  firstName: 'First Name',
  lastName: 'Last Name',
  username: 'Username',
  email: 'Email Address',
  phone: 'Phone Number',
  company: 'Company Name',
  jobTitle: 'Job Title',
  department: 'Department',
  city: 'City',
  country: 'Country',
  streetAddress: 'Street Address',
  zipCode: 'Postal Code',
  boolean: 'Boolean',
  integer: 'Integer',
  float: 'Decimal Number',
  price: 'Price (USD)',
  date: 'Date (YYYY-MM-DD)',
  datetime: 'ISO Timestamp',
  url: 'Website URL',
  ipv4: 'IPv4 Address',
  colorHex: 'Hex Color',
  enum: 'Custom Enum List',
  lorem: 'Short Sentence'
};

export const MOCK_PRESETS: MockPreset[] = [
  {
    id: 'users',
    label: 'Users Directory',
    fields: [
      { id: 'f1', name: 'id', type: 'autoIncrement' },
      { id: 'f2', name: 'full_name', type: 'fullName' },
      { id: 'f3', name: 'email', type: 'email' },
      { id: 'f4', name: 'role', type: 'enum', options: 'admin, editor, viewer, owner' },
      { id: 'f5', name: 'city', type: 'city' },
      { id: 'f6', name: 'active', type: 'boolean' },
      { id: 'f7', name: 'joined_at', type: 'date' }
    ]
  },
  {
    id: 'orders',
    label: 'E-Commerce Orders',
    fields: [
      { id: 'o1', name: 'order_id', type: 'uuid' },
      { id: 'o2', name: 'customer', type: 'fullName' },
      { id: 'o3', name: 'email', type: 'email' },
      { id: 'o4', name: 'amount', type: 'price', min: 12, max: 499 },
      { id: 'o5', name: 'status', type: 'enum', options: 'paid, pending, shipped, refunded' },
      { id: 'o6', name: 'created_at', type: 'datetime' }
    ]
  },
  {
    id: 'employees',
    label: 'Employees',
    fields: [
      { id: 'e1', name: 'emp_id', type: 'autoIncrement' },
      { id: 'e2', name: 'name', type: 'fullName' },
      { id: 'e3', name: 'department', type: 'department' },
      { id: 'e4', name: 'title', type: 'jobTitle' },
      { id: 'e5', name: 'salary', type: 'integer', min: 55000, max: 195000 },
      { id: 'e6', name: 'country', type: 'country' }
    ]
  },
  {
    id: 'logs',
    label: 'Server Events',
    fields: [
      { id: 'l1', name: 'event_id', type: 'uuid' },
      { id: 'l2', name: 'timestamp', type: 'datetime' },
      { id: 'l3', name: 'level', type: 'enum', options: 'INFO, WARN, ERROR, DEBUG' },
      { id: 'l4', name: 'ip_address', type: 'ipv4' },
      { id: 'l5', name: 'latency_ms', type: 'integer', min: 4, max: 850 },
      { id: 'l6', name: 'message', type: 'lorem' }
    ]
  }
];

const FIRST_NAMES = [
  'Ada', 'Maya', 'Liam', 'Noah', 'Priya', 'Arjun', 'Elena', 'Mateo', 'Sora', 'Kenji',
  'Zoe', 'Clara', 'Nadia', 'Lucas', 'Hana', 'Omar', 'Iris', 'Leo', 'Tessa', 'Dev',
  'Nora', 'Samir', 'Chloe', 'Hugo'
];

const LAST_NAMES = [
  'Lovelace', 'Patel', 'Chen', 'Kim', 'Garcia', 'Nakamura', 'Singh', 'Miller', 'Silva', 'Hassan',
  'Kowalski', 'Nguyen', 'Rossi', 'Lindqvist', 'Okafor', 'Dubois', 'Sato', 'Rao', 'Brooks', 'Alvarez'
];

const DOMAINS = ['example.com', 'acme.dev', 'northstar.io', 'craftlab.org', 'orbitmail.net', 'pixelworks.co'];
const COMPANIES = [
  'Northstar Labs', 'Acme Systems', 'Cobalt Studio', 'Brightleaf Co', 'Redwood Analytics',
  'Harbor Cloud', 'SignalForge', 'Paperplane Works', 'Vanguard Data', 'Summit Grid'
];
const JOB_TITLES = [
  'Software Engineer', 'Product Designer', 'Data Analyst', 'Site Reliability Engineer',
  'Engineering Manager', 'QA Specialist', 'Frontend Architect', 'Security Engineer', 'Technical Writer'
];
const DEPARTMENTS = ['Engineering', 'Design', 'Product', 'Operations', 'Security', 'Data Science', 'Support'];
const CITIES = [
  'San Francisco', 'Toronto', 'London', 'Tokyo', 'Bengaluru', 'Berlin', 'Austin',
  'Singapore', 'Amsterdam', 'Sydney', 'New York', 'Seattle'
];
const COUNTRIES = [
  'United States', 'Canada', 'United Kingdom', 'Japan', 'India', 'Germany',
  'Singapore', 'Netherlands', 'Australia', 'France', 'Brazil', 'Spain'
];
const STREETS = [
  'Maple Ave', 'Oak Street', 'Market Blvd', 'Cedar Lane', 'Pinecrest Rd', 'Harbor Way', 'Elm Court', 'Summit Dr'
];
const LOREM_SENTENCES = [
  'Processed batch payload inside local worker queue.',
  'Synchronized cache index without remote requests.',
  'Validated schema constraints for incoming record.',
  'Completed snapshot verification under threshold.',
  'Generated deterministic output artifact cleanly.',
  'Applied strict CSP isolation rules to preview frame.'
];

function createRng(seed?: string): () => number {
  const cleanSeed = seed?.trim();
  if (!cleanSeed) {
    return () => Math.random();
  }
  let h = 2166136261 >>> 0;
  for (let i = 0; i < cleanSeed.length; i += 1) {
    h ^= cleanSeed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function randInt(min: number, max: number, rng: () => number): number {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  return Math.floor(rng() * (hi - lo + 1)) + lo;
}

function makeUuid(rng: () => number): string {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 36; i += 1) {
    if (i === 8 || i === 13 || i === 18 || i === 23) {
      out += '-';
    } else if (i === 14) {
      out += '4';
    } else if (i === 19) {
      out += hex[(Math.floor(rng() * 16) & 0x3) | 0x8];
    } else {
      out += hex[Math.floor(rng() * 16)];
    }
  }
  return out;
}

export interface MockGenerateOptions {
  fields: MockFieldSchema[];
  count: number;
  seed?: string;
}

export interface MockDatasetResult {
  rows: Record<string, unknown>[];
  columns: string[];
}

export function generateMockDataset(options: MockGenerateOptions): MockDatasetResult {
  const count = Math.max(1, Math.min(5000, Math.floor(options.count || 1)));
  const activeFields = options.fields.filter((f) => f.name.trim().length > 0);
  const columns = activeFields.map((f) => f.name.trim());
  const rng = createRng(options.seed);
  const rows: Record<string, unknown>[] = [];

  for (let i = 0; i < count; i += 1) {
    const rowFirst = pick(FIRST_NAMES, rng);
    const rowLast = pick(LAST_NAMES, rng);
    const rowHandle = `${rowFirst}.${rowLast}${randInt(1, 99, rng)}`.toLowerCase();
    const record: Record<string, unknown> = {};

    for (const field of activeFields) {
      const col = field.name.trim();
      const min = field.min ?? 0;
      const max = field.max ?? 1000;
      const decimals = Math.max(0, Math.min(6, field.decimals ?? 2));

      switch (field.type) {
        case 'autoIncrement':
          record[col] = i + 1;
          break;
        case 'uuid':
          record[col] = makeUuid(rng);
          break;
        case 'firstName':
          record[col] = rowFirst;
          break;
        case 'lastName':
          record[col] = rowLast;
          break;
        case 'fullName':
          record[col] = `${rowFirst} ${rowLast}`;
          break;
        case 'username':
          record[col] = rowHandle.replace('.', '_');
          break;
        case 'email':
          record[col] = `${rowHandle}@${pick(DOMAINS, rng)}`;
          break;
        case 'phone':
          record[col] = `+1-${randInt(200, 989, rng)}-${randInt(200, 999, rng)}-${String(randInt(1000, 9999, rng))}`;
          break;
        case 'company':
          record[col] = pick(COMPANIES, rng);
          break;
        case 'jobTitle':
          record[col] = pick(JOB_TITLES, rng);
          break;
        case 'department':
          record[col] = pick(DEPARTMENTS, rng);
          break;
        case 'city':
          record[col] = pick(CITIES, rng);
          break;
        case 'country':
          record[col] = pick(COUNTRIES, rng);
          break;
        case 'streetAddress':
          record[col] = `${randInt(100, 9999, rng)} ${pick(STREETS, rng)}`;
          break;
        case 'zipCode':
          record[col] = String(randInt(10001, 99999, rng));
          break;
        case 'boolean':
          record[col] = rng() >= 0.5;
          break;
        case 'integer':
          record[col] = randInt(min, max, rng);
          break;
        case 'float': {
          const val = min + rng() * (max - min);
          record[col] = Number(val.toFixed(decimals));
          break;
        }
        case 'price': {
          const val = (field.min ?? 5) + rng() * ((field.max ?? 500) - (field.min ?? 5));
          record[col] = Number(val.toFixed(2));
          break;
        }
        case 'date': {
          const base = Date.UTC(2023, 0, 1);
          const dayMs = 86_400_000;
          const dt = new Date(base + randInt(0, 1000, rng) * dayMs);
          record[col] = dt.toISOString().slice(0, 10);
          break;
        }
        case 'datetime': {
          const base = Date.UTC(2024, 0, 1);
          const dt = new Date(base + Math.floor(rng() * 365 * 86_400_000));
          record[col] = dt.toISOString();
          break;
        }
        case 'url':
          record[col] = `https://www.${pick(DOMAINS, rng)}/items/${randInt(10, 999, rng)}`;
          break;
        case 'ipv4':
          record[col] = `${randInt(10, 223, rng)}.${randInt(0, 255, rng)}.${randInt(0, 255, rng)}.${randInt(1, 254, rng)}`;
          break;
        case 'colorHex':
          record[col] = `#${Math.floor(rng() * 0xffffff).toString(16).padStart(6, '0')}`;
          break;
        case 'enum': {
          const choices = (field.options ?? 'alpha, beta, gamma')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          record[col] = choices.length > 0 ? pick(choices, rng) : 'default';
          break;
        }
        case 'lorem':
          record[col] = pick(LOREM_SENTENCES, rng);
          break;
      }
    }
    rows.push(record);
  }

  return { rows, columns };
}

export function formatMockDatasetAsJson(
  rows: Record<string, unknown>[],
  opts: { pretty?: boolean; indent?: number; wrapperKey?: string } = {}
): string {
  const payload = opts.wrapperKey?.trim() ? { [opts.wrapperKey.trim()]: rows } : rows;
  if (opts.pretty === false) {
    return JSON.stringify(payload);
  }
  return JSON.stringify(payload, null, opts.indent ?? 2);
}

function escapeCsvCell(value: unknown, delimiter: string, quoteAll: boolean): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const mustQuote =
    quoteAll ||
    raw.includes(delimiter) ||
    raw.includes('"') ||
    raw.includes('\n') ||
    raw.includes('\r');
  if (!mustQuote) return raw;
  return `"${raw.replace(/"/g, '""')}"`;
}

export function formatMockDatasetAsCsv(
  rows: Record<string, unknown>[],
  columns: string[],
  opts: { delimiter?: string; includeHeader?: boolean; quoteAll?: boolean } = {}
): string {
  const delimiter = opts.delimiter || ',';
  const includeHeader = opts.includeHeader !== false;
  const quoteAll = Boolean(opts.quoteAll);
  const lines: string[] = [];

  if (includeHeader) {
    lines.push(columns.map((c) => escapeCsvCell(c, delimiter, quoteAll)).join(delimiter));
  }
  for (const row of rows) {
    lines.push(columns.map((c) => escapeCsvCell(row[c], delimiter, quoteAll)).join(delimiter));
  }
  return lines.join('\n');
}

export function formatMockDatasetAsSql(
  rows: Record<string, unknown>[],
  columns: string[],
  tableName = 'mock_records'
): string {
  const safeTable = tableName.trim().replace(/[^A-Za-z0-9_]/g, '_') || 'mock_records';
  if (rows.length === 0 || columns.length === 0) return '';
  const colsSql = columns.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
  const valueLines = rows.map((row) => {
    const vals = columns.map((col) => {
      const v = row[col];
      if (v === null || v === undefined) return 'NULL';
      if (typeof v === 'number' || typeof v === 'boolean') return String(v).toUpperCase();
      return `'${String(v).replace(/'/g, "''")}'`;
    });
    return `  (${vals.join(', ')})`;
  });
  return `INSERT INTO "${safeTable}" (${colsSql}) VALUES\n${valueLines.join(',\n')};`;
}

/* ============================================================================
 * Keyboard Tester, Local Browser Info & User-Agent Parser
 * ============================================================================ */

export interface KeyCapSpec {
  code: string;
  label: string;
  width?: number;
}

export const KEYBOARD_ROWS: readonly (readonly KeyCapSpec[])[] = [
  [
    { code: 'Escape', label: 'Esc', width: 1.2 },
    { code: 'F1', label: 'F1' },
    { code: 'F2', label: 'F2' },
    { code: 'F3', label: 'F3' },
    { code: 'F4', label: 'F4' },
    { code: 'F5', label: 'F5' },
    { code: 'F6', label: 'F6' },
    { code: 'F7', label: 'F7' },
    { code: 'F8', label: 'F8' },
    { code: 'F9', label: 'F9' },
    { code: 'F10', label: 'F10' },
    { code: 'F11', label: 'F11' },
    { code: 'F12', label: 'F12' }
  ],
  [
    { code: 'Backquote', label: '`' },
    { code: 'Digit1', label: '1' },
    { code: 'Digit2', label: '2' },
    { code: 'Digit3', label: '3' },
    { code: 'Digit4', label: '4' },
    { code: 'Digit5', label: '5' },
    { code: 'Digit6', label: '6' },
    { code: 'Digit7', label: '7' },
    { code: 'Digit8', label: '8' },
    { code: 'Digit9', label: '9' },
    { code: 'Digit0', label: '0' },
    { code: 'Minus', label: '-' },
    { code: 'Equal', label: '=' },
    { code: 'Backspace', label: 'Backspace', width: 2 }
  ],
  [
    { code: 'Tab', label: 'Tab', width: 1.5 },
    { code: 'KeyQ', label: 'Q' },
    { code: 'KeyW', label: 'W' },
    { code: 'KeyE', label: 'E' },
    { code: 'KeyR', label: 'R' },
    { code: 'KeyT', label: 'T' },
    { code: 'KeyY', label: 'Y' },
    { code: 'KeyU', label: 'U' },
    { code: 'KeyI', label: 'I' },
    { code: 'KeyO', label: 'O' },
    { code: 'KeyP', label: 'P' },
    { code: 'BracketLeft', label: '[' },
    { code: 'BracketRight', label: ']' },
    { code: 'Backslash', label: '\\', width: 1.5 }
  ],
  [
    { code: 'CapsLock', label: 'Caps', width: 1.75 },
    { code: 'KeyA', label: 'A' },
    { code: 'KeyS', label: 'S' },
    { code: 'KeyD', label: 'D' },
    { code: 'KeyF', label: 'F' },
    { code: 'KeyG', label: 'G' },
    { code: 'KeyH', label: 'H' },
    { code: 'KeyJ', label: 'J' },
    { code: 'KeyK', label: 'K' },
    { code: 'KeyL', label: 'L' },
    { code: 'Semicolon', label: ';' },
    { code: 'Quote', label: "'" },
    { code: 'Enter', label: 'Enter', width: 2.25 }
  ],
  [
    { code: 'ShiftLeft', label: 'Shift', width: 2.25 },
    { code: 'KeyZ', label: 'Z' },
    { code: 'KeyX', label: 'X' },
    { code: 'KeyC', label: 'C' },
    { code: 'KeyV', label: 'V' },
    { code: 'KeyB', label: 'B' },
    { code: 'KeyN', label: 'N' },
    { code: 'KeyM', label: 'M' },
    { code: 'Comma', label: ',' },
    { code: 'Period', label: '.' },
    { code: 'Slash', label: '/' },
    { code: 'ShiftRight', label: 'Shift', width: 2.75 }
  ],
  [
    { code: 'ControlLeft', label: 'Ctrl', width: 1.4 },
    { code: 'MetaLeft', label: 'Cmd/Win', width: 1.3 },
    { code: 'AltLeft', label: 'Alt', width: 1.3 },
    { code: 'Space', label: 'Space', width: 5.5 },
    { code: 'AltRight', label: 'Alt', width: 1.2 },
    { code: 'ArrowLeft', label: '←' },
    { code: 'ArrowDown', label: '↓' },
    { code: 'ArrowUp', label: '↑' },
    { code: 'ArrowRight', label: '→' }
  ]
];

export const TOTAL_TRACKED_KEYS = KEYBOARD_ROWS.reduce((acc, row) => acc + row.length, 0);

export interface KeyEventSnapshot {
  key: string;
  code: string;
  locationLabel: 'Standard' | 'Left' | 'Right' | 'Numpad';
  modifiers: string[];
  repeat: boolean;
  legacyWhich: number;
}

export function normalizeKeyboardEvent(e: {
  key: string;
  code: string;
  location?: number;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  repeat?: boolean;
  keyCode?: number;
  which?: number;
}): KeyEventSnapshot {
  const locMap: Record<number, KeyEventSnapshot['locationLabel']> = {
    0: 'Standard',
    1: 'Left',
    2: 'Right',
    3: 'Numpad'
  };
  const modifiers: string[] = [];
  if (e.ctrlKey) modifiers.push('Ctrl');
  if (e.shiftKey) modifiers.push('Shift');
  if (e.altKey) modifiers.push('Alt');
  if (e.metaKey) modifiers.push('Meta');

  return {
    key: e.key === ' ' ? 'Space' : e.key || '(unknown)',
    code: e.code || '(none)',
    locationLabel: locMap[e.location ?? 0] ?? 'Standard',
    modifiers,
    repeat: Boolean(e.repeat),
    legacyWhich: e.which || e.keyCode || 0
  };
}

export interface ParsedUserAgent {
  raw: string;
  browser: { name: string; version: string; major: string };
  engine: { name: string; version: string };
  os: { name: string; version: string };
  device: { type: 'Desktop' | 'Mobile' | 'Tablet' | 'Bot / CLI' | 'Unknown'; architecture: string };
  flags: { isMobile: boolean; isTablet: boolean; isDesktop: boolean; isBot: boolean; isWebView: boolean };
}

export const USER_AGENT_PRESETS: Array<{ label: string; ua: string }> = [
  {
    label: 'Chrome (macOS)',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  },
  {
    label: 'Safari (iPhone)',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
  },
  {
    label: 'Firefox (Windows)',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0'
  },
  {
    label: 'Edge (Windows)',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
  },
  {
    label: 'Chrome (Android Tablet)',
    ua: 'Mozilla/5.0 (Linux; Android 14; Pixel Tablet) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  },
  {
    label: 'Googlebot',
    ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
  }
];

function matchVersion(ua: string, regex: RegExp): string {
  const m = ua.match(regex);
  return m?.[1] ? m[1].replace(/_/g, '.') : '';
}

export function parseUserAgent(uaInput: string): ParsedUserAgent {
  const ua = (uaInput || '').trim();
  const isBot = /\b(bot|crawler|spider|slurp|curl|wget|python-requests|go-http-client|headlesschrome)\b/i.test(ua);
  const isWebView = /\bwv\b|; wv\)/i.test(ua);

  // Browser detection (order matters)
  let browserName = 'Unknown';
  let browserVersion = '';
  if (/EdgA?\/([\d.]+)/.test(ua)) {
    browserName = 'Microsoft Edge';
    browserVersion = matchVersion(ua, /EdgA?\/([\d.]+)/);
  } else if (/OPR\/([\d.]+)/.test(ua)) {
    browserName = 'Opera';
    browserVersion = matchVersion(ua, /OPR\/([\d.]+)/);
  } else if (/SamsungBrowser\/([\d.]+)/.test(ua)) {
    browserName = 'Samsung Internet';
    browserVersion = matchVersion(ua, /SamsungBrowser\/([\d.]+)/);
  } else if (/Firefox\/([\d.]+)/.test(ua)) {
    browserName = 'Firefox';
    browserVersion = matchVersion(ua, /Firefox\/([\d.]+)/);
  } else if (/CriOS\/([\d.]+)/.test(ua)) {
    browserName = 'Chrome (iOS)';
    browserVersion = matchVersion(ua, /CriOS\/([\d.]+)/);
  } else if (/Chrome\/([\d.]+)/.test(ua)) {
    browserName = 'Chrome';
    browserVersion = matchVersion(ua, /Chrome\/([\d.]+)/);
  } else if (/Version\/([\d.]+).*Safari\//.test(ua)) {
    browserName = 'Safari';
    browserVersion = matchVersion(ua, /Version\/([\d.]+)/);
  } else if (/Googlebot\/([\d.]+)/i.test(ua)) {
    browserName = 'Googlebot';
    browserVersion = matchVersion(ua, /Googlebot\/([\d.]+)/i);
  } else if (/curl\/([\d.]+)/i.test(ua)) {
    browserName = 'curl';
    browserVersion = matchVersion(ua, /curl\/([\d.]+)/i);
  }

  // Engine detection
  let engineName = 'Unknown';
  let engineVersion = '';
  if (/Gecko\/([\d.]+)/.test(ua) && /Firefox\//.test(ua)) {
    engineName = 'Gecko';
    engineVersion = matchVersion(ua, /rv:([\d.]+)/) || matchVersion(ua, /Gecko\/([\d.]+)/);
  } else if (/Chrome\/|CriOS\/|Edg\//.test(ua) && /AppleWebKit\/([\d.]+)/.test(ua)) {
    engineName = 'Blink';
    engineVersion = matchVersion(ua, /AppleWebKit\/([\d.]+)/);
  } else if (/AppleWebKit\/([\d.]+)/.test(ua)) {
    engineName = 'WebKit';
    engineVersion = matchVersion(ua, /AppleWebKit\/([\d.]+)/);
  }

  // OS detection
  let osName = 'Unknown';
  let osVersion = '';
  if (/iPhone OS ([\d_]+)/.test(ua)) {
    osName = 'iOS';
    osVersion = matchVersion(ua, /iPhone OS ([\d_]+)/);
  } else if (/iPad; CPU OS ([\d_]+)/.test(ua)) {
    osName = 'iPadOS';
    osVersion = matchVersion(ua, /CPU OS ([\d_]+)/);
  } else if (/Android ([\d.]+)/.test(ua)) {
    osName = 'Android';
    osVersion = matchVersion(ua, /Android ([\d.]+)/);
  } else if (/Mac OS X ([\d_]+)/.test(ua)) {
    osName = 'macOS';
    osVersion = matchVersion(ua, /Mac OS X ([\d_]+)/);
  } else if (/Windows NT ([\d.]+)/.test(ua)) {
    osName = 'Windows';
    const nt = matchVersion(ua, /Windows NT ([\d.]+)/);
    osVersion = nt === '10.0' ? '10 / 11' : nt === '6.3' ? '8.1' : nt === '6.1' ? '7' : nt;
  } else if (/CrOS/.test(ua)) {
    osName = 'ChromeOS';
  } else if (/Linux/.test(ua)) {
    osName = 'Linux';
  }

  // Device & Architecture
  const isTablet = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const isMobile = !isTablet && (/iPhone|Mobile|Android.*Mobile/i.test(ua));
  const isDesktop = !isBot && !isMobile && !isTablet && Boolean(ua);

  let deviceType: ParsedUserAgent['device']['type'] = 'Unknown';
  if (isBot) deviceType = 'Bot / CLI';
  else if (isTablet) deviceType = 'Tablet';
  else if (isMobile) deviceType = 'Mobile';
  else if (isDesktop) deviceType = 'Desktop';

  let architecture = 'Unknown';
  if (/arm64|aarch64/i.test(ua)) architecture = 'arm64';
  else if (/x86_64|Win64|x64|WOW64/i.test(ua)) architecture = 'x86_64';
  else if (/i[36]86|x86/i.test(ua)) architecture = 'x86';

  return {
    raw: ua,
    browser: {
      name: browserName,
      version: browserVersion || '—',
      major: browserVersion ? browserVersion.split('.')[0] : '—'
    },
    engine: {
      name: engineName,
      version: engineVersion || '—'
    },
    os: {
      name: osName,
      version: osVersion || '—'
    },
    device: {
      type: deviceType,
      architecture
    },
    flags: { isMobile, isTablet, isDesktop, isBot, isWebView }
  };
}

export interface LocalBrowserInfoReport {
  parsedUa: ParsedUserAgent;
  platform: string;
  language: string;
  languages: string[];
  timeZone: string;
  viewport: { width: number; height: number };
  screen: { width: number; height: number; availWidth: number; availHeight: number; colorDepth: number; pixelRatio: number };
  hardware: { cores: number | null; memoryGb: number | null; maxTouchPoints: number };
  privacy: { cookiesEnabled: boolean; online: boolean; doNotTrack: string };
  preferences: { colorScheme: 'dark' | 'light'; reducedMotion: boolean };
  capabilities: Array<{ name: string; supported: boolean }>;
}

export function collectLocalBrowserInfo(): LocalBrowserInfoReport {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const win = typeof window !== 'undefined' ? window : undefined;
  const scr = typeof screen !== 'undefined' ? screen : undefined;
  const ua = nav?.userAgent ?? '';

  const matchDark = Boolean(win?.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const matchReduced = Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  let timeZone = 'UTC';
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    timeZone = 'UTC';
  }

  const checkStorage = (kind: 'localStorage' | 'sessionStorage'): boolean => {
    try {
      return Boolean(win && kind in win && win[kind]);
    } catch {
      return false;
    }
  };

  const capabilities: Array<{ name: string; supported: boolean }> = [
    { name: 'WebAssembly', supported: typeof WebAssembly === 'object' },
    { name: 'Web Crypto', supported: Boolean(globalThis.crypto?.subtle) },
    { name: 'Service Worker', supported: Boolean(nav && 'serviceWorker' in nav) },
    { name: 'IndexedDB', supported: typeof indexedDB !== 'undefined' },
    { name: 'LocalStorage', supported: checkStorage('localStorage') },
    { name: 'Clipboard API', supported: Boolean(nav?.clipboard) },
    { name: 'OffscreenCanvas', supported: typeof OffscreenCanvas !== 'undefined' },
    { name: 'Web Worker', supported: typeof Worker !== 'undefined' }
  ];

  return {
    parsedUa: parseUserAgent(ua),
    platform: nav?.platform || 'Unknown',
    language: nav?.language || 'en-US',
    languages: nav?.languages ? Array.from(nav.languages) : [nav?.language || 'en-US'],
    timeZone,
    viewport: {
      width: win?.innerWidth ?? 0,
      height: win?.innerHeight ?? 0
    },
    screen: {
      width: scr?.width ?? 0,
      height: scr?.height ?? 0,
      availWidth: scr?.availWidth ?? 0,
      availHeight: scr?.availHeight ?? 0,
      colorDepth: scr?.colorDepth ?? 24,
      pixelRatio: win?.devicePixelRatio ?? 1
    },
    hardware: {
      cores: typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
      memoryGb: typeof (nav as { deviceMemory?: number } | undefined)?.deviceMemory === 'number'
        ? (nav as { deviceMemory?: number }).deviceMemory!
        : null,
      maxTouchPoints: nav?.maxTouchPoints ?? 0
    },
    privacy: {
      cookiesEnabled: Boolean(nav?.cookieEnabled),
      online: nav ? Boolean(nav.onLine) : true,
      doNotTrack: nav?.doNotTrack ?? 'unspecified'
    },
    preferences: {
      colorScheme: matchDark ? 'dark' : 'light',
      reducedMotion: matchReduced
    },
    capabilities
  };
}
