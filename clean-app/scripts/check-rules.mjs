import fs from 'node:fs';
import path from 'node:path';
import { commentGroups, parseSource, walk } from './comments.mjs';

const rootDir = path.resolve(import.meta.dirname, '..');
const FOLDERS = ['src', 'scripts', 'native', 'tests', 'studio'];

const MAY_IMPORT = {
  types: ['types'],
  utils: ['utils', 'types'],
  engines: ['engines', 'utils', 'types', 'workers'],
  workers: ['workers', 'engines', 'utils', 'types'],
  state: ['state', 'utils', 'types', 'tools/groups'],
  paint: ['paint', 'assets', 'state', 'utils', 'types'],
  tools: ['tools', 'components/shell', 'engines', 'state', 'utils', 'types']
};

const NETWORK_FILES = ['src/engines/pdf-compress/browser-codecs.ts'];
const NETWORK_RULE_DOES_NOT_COVER_YET = 'src/valley/';
const NETWORK_NAMES = new Set(['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'RTCPeerConnection']);
const PDFJS_OPENER = 'src/engines/open-with-pdfjs.ts';
const PDF_OPENER = 'src/engines/open-pdf.ts';
const MAY_READ_LOCKED_PDFS = { 'src/engines/pdf-inspect-crypto.ts': ['inspectPdfVersion'] };
const BANNED_WORDS = /\b(additionally|crucial|delve|enhance[sd]?|foster|landscape of|pivotal|showcase|testament|underscore[sd]?|vibrant|leverage|utilize)\b/i;
const BANNED_MARKS = /[\u2013\u2014\u2018\u2019\u201c\u201d]/;
const IS_TEXT = /\s|[a-z]{3}/i;

const approved = JSON.parse(fs.readFileSync(path.join(rootDir, 'specs', 'approved-comments.json'), 'utf8'));
const problems = [];
const report = (file, line, message) => problems.push(`${file}:${line} ${message}`);

function list(folder) {
  const full = path.join(rootDir, folder);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full, { recursive: true, encoding: 'utf8' }).map((name) => `${folder}/${name.replaceAll('\\', '/')}`);
}

function checkText(file, line, text) {
  const mark = BANNED_MARKS.exec(text);
  if (mark) report(file, line, `The text "${text.trim().slice(0, 70)}" has the character ${mark[0]}. Use a period or a comma instead of a dash, and straight quotes.`);
  const word = BANNED_WORDS.exec(text);
  if (word) report(file, line, `The text "${text.trim().slice(0, 70)}" has the word "${word[0]}". Use a plain word.`);
}

function writeInOneWay(ast) {
  walk(ast.program, (node) => {
    node.type = node.type.replace(/^Optional(Member|Call)Expression$/, '$1Expression');
    for (const key of ['object', 'callee', 'init', 'right']) {
      while (/^(TSNonNull|TSAs|TSSatisfies|TSType(?=Assertion))/.test(node[key]?.type)) node[key] = node[key].expression;
    }
  });
}

function checkComments(file, ast, source) {
  const allowed = approved[file] ?? [];
  const found = commentGroups(ast, source);
  for (const { text, line } of found) {
    if (!allowed.includes(text)) report(file, line, `Comment "${text.slice(0, 60)}". Delete it and make the code say it with a better name or a smaller function. A comment may stay without approval only if it links to a web page that explains a bug outside this project. Do not add it to specs/approved-comments.json unless the owner agrees.`);
  }
  for (const text of allowed) {
    if (!found.some((group) => group.text === text)) report('specs/approved-comments.json', 1, `"${text.slice(0, 60)}" is no longer in ${file}. Delete the entry.`);
  }
}

function checkImports(file, ast) {
  const imports = [];
  walk(ast.program, (node) => {
    if (/^(Import|ExportNamed|ExportAll)Declaration$/.test(node.type) && node.source) imports.push(node.source);
    if (node.type === 'CallExpression' && node.callee.type === 'Import' && node.arguments[0].type === 'StringLiteral') imports.push(node.arguments[0]);
    if (node.type === 'ImportExpression' && node.source.type === 'StringLiteral') imports.push(node.source);
  });
  for (const { value, loc } of imports) {
    if (file.startsWith('tests/e2e/') && !file.endsWith('/guard.ts') && value === '@playwright/test') {
      report(file, loc.start.line, "Import test and expect from './guard'. It fails a test when the page logs an error or contacts another server.");
    }
    if (!file.startsWith('src/')) continue;
    const layer = file.split('/')[1];
    if (layer === 'engines' && /^react(-dom)?($|\/)/.test(value)) report(file, loc.start.line, 'Files in src/engines work without a screen. Move the React part to src/tools or src/state.');
    if (!value.startsWith('.') || !MAY_IMPORT[layer]) continue;
    const target = path.posix.join(path.posix.dirname(file), value).replace(/^src\//, '');
    if (!MAY_IMPORT[layer].some((allowed) => target === allowed || target.startsWith(`${allowed}/`))) {
      report(file, loc.start.line, `src/${layer} may not import ${target}. It may import from ${MAY_IMPORT[layer].join(', ')}. Pass the value in as an argument, or move the shared part to one of those folders.`);
    }
    const category = /^tools\/(\w+)\//;
    const [own, other] = [category.exec(file.slice(4))?.[1], category.exec(target)?.[1]];
    if (own && other && own !== other) report(file, loc.start.line, `The ${own} tools may not import from the ${other} tools. Move the shared part to src/components/shell or src/engines.`);
  }
}

function checkPdfJsOpening(file, ast) {
  let [inBrowser, switchedOff] = [false, false];
  const opened = [];
  walk(ast.program, (node) => {
    if (node.type === 'ImportDeclaration' && node.source.value === 'pdfjs-dist') inBrowser = true;
    if (node.type === 'ObjectProperty' && node.key.name === 'isImageDecoderSupported' && node.value.value === false) switchedOff = true;
    if ((node.type === 'Identifier' && node.name === 'getDocument') || (node.type === 'StringLiteral' && node.value === 'getDocument')) opened.push(node.loc.start.line);
  });
  if (file.startsWith('src/') && file !== PDFJS_OPENER) {
    for (const line of new Set(opened)) report(file, line, `Open a PDF for pdf.js with openWithPdfJs from ${PDFJS_OPENER}. It switches off the photo decoder of the browser, which turns photos the wrong way round.`);
  } else if (opened.length > 0 && inBrowser && !switchedOff) {
    report(file, opened[0], 'Call getDocument with isImageDecoderSupported: false. Otherwise some browsers turn photos the wrong way round.');
  }
}

function checkPdfOpening(file, ast) {
  const allowed = new Set();
  walk(ast.program, (node) => {
    if (node.type === 'FunctionDeclaration' && MAY_READ_LOCKED_PDFS[file]?.includes(node.id.name)) walk(node, (inner) => allowed.add(inner));
  });
  const nameOf = (key) => key?.name ?? key?.value;
  const isPdfDocument = (node) => node?.type === 'Identifier' ? node.name === 'PDFDocument' : node?.type === 'MemberExpression' && nameOf(node.property) === 'PDFDocument';
  walk(ast.program, (node) => {
    const [target, source] = node.type === 'VariableDeclarator' ? [node.id, node.init] : node.type === 'AssignmentExpression' ? [node.left, node.right] : [];
    const isLoad = (node.type === 'MemberExpression' && nameOf(node.property) === 'load' && isPdfDocument(node.object))
      || (target?.type === 'ObjectPattern' && isPdfDocument(source));
    const isRenamed = (node.type === 'ImportSpecifier' && nameOf(node.imported) === 'PDFDocument' && node.local.name !== 'PDFDocument')
      || (node.type === 'ObjectPattern' && node.properties.some(({ key, value }) => nameOf(key) === 'PDFDocument' && (value.left ?? value).name !== 'PDFDocument'))
      || (target?.type === 'Identifier' && target.name !== 'PDFDocument' && isPdfDocument(source));
    if (!isRenamed && (!isLoad || allowed.has(node))) return;
    report(file, node.loc.start.line, `Open a PDF with openPdf from ${PDF_OPENER}. PDFDocument.load saves blank or wrong pages when the file is locked.`);
  });
}

function checkCode(file, ast) {
  walk(ast.program, (node) => {
    const line = node.loc?.start.line;
    if (node.type === 'JSXText') checkText(file, line, node.value);
    if (node.type === 'StringLiteral' && IS_TEXT.test(node.value)) checkText(file, line, node.value);
    if (node.type === 'TemplateElement' && IS_TEXT.test(node.value.cooked ?? '')) checkText(file, line, node.value.cooked);
    if (node.type === 'ObjectProperty' && node.key.type === 'Identifier') checkText(file, line, node.key.name);
    const called = (node.type === 'CallExpression' || node.type === 'NewExpression') ? node.callee : null;
    const name = called?.type === 'Identifier' ? called.name : called?.type === 'MemberExpression' ? called.property.name : null;
    if ((NETWORK_NAMES.has(name) || name === 'sendBeacon') && !NETWORK_FILES.includes(file) && !file.startsWith(NETWORK_RULE_DOES_NOT_COVER_YET)) {
      report(file, line, `${name} can send data off the device. Files must never leave it. Only ${NETWORK_FILES.join(', ')} may load the app's own files.`);
    }
    const isDay = (name === 'slice' && node.arguments[1]?.value === 10) || (name === 'split' && node.arguments[0]?.value === 'T');
    if (isDay && called.object.type === 'CallExpression' && called.object.callee.property?.name === 'toISOString') {
      report(file, line, 'This is the day in London, which is another day than that of the visitor for some hours. Use localDay from src/utils/local-date.ts.');
    }
    if (node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression' && node.left.property.name === 'download' && file !== 'src/state/save-file.ts') {
      report(file, line, 'Save files with saveFile from src/state/save-file.ts. Releasing the file too early breaks downloads in some browsers.');
    }
  });
}

const SHOWN = new Set(['title', 'aria-label', 'label', 'placeholder']);
const NEEDS_CONTENT = /^(h[1-6]|button|a|label|option|legend|figcaption)$/;
const attributeOf = (element, name) => element.openingElement.attributes.find((attribute) => attribute.name?.name === name);

function canBeEmpty(value) {
  if (value?.type === 'JSXExpressionContainer') return canBeEmpty(value.expression);
  if (value?.type === 'StringLiteral') return !value.value.trim();
  if (value?.type === 'TemplateLiteral') return value.expressions.length === 0 && !value.quasis[0].value.cooked.trim();
  if (value?.type === 'ConditionalExpression') return canBeEmpty(value.consequent) || canBeEmpty(value.alternate);
  if (value?.type === 'LogicalExpression') return canBeEmpty(value.right);
  return false;
}

function saysSomething(node) {
  if (node.type === 'JSXText') return Boolean(node.value.trim());
  if (node.type === 'JSXExpressionContainer') return node.expression.type !== 'JSXEmptyExpression' && !canBeEmpty(node);
  if (node.type === 'JSXFragment') return node.children.some(saysSomething);
  if (node.type !== 'JSXElement') return true;
  if (attributeOf(node, 'aria-hidden')) return false;
  if (node.openingElement.name.name === 'img') return Boolean(attributeOf(node, 'alt')) && !canBeEmpty(attributeOf(node, 'alt').value);
  if (['aria-label', 'aria-labelledby'].some((name) => attributeOf(node, name)) || /^[A-Z]/.test(node.openingElement.name.name ?? 'A')) return true;
  return node.openingElement.selfClosing ? node.openingElement.name.name === 'input' : node.children.some(saysSomething);
}

function checkEmptyTexts(file, ast) {
  walk(ast.program, (node) => {
    const line = node.loc?.start.line;
    if (node.type === 'JSXAttribute' && SHOWN.has(node.name.name) && canBeEmpty(node.value)) report(file, line, `The ${node.name.name} can be empty. Write the text, or use undefined when there is nothing to show.`);
    if (node.type === 'ObjectProperty' && SHOWN.has(node.key.name ?? node.key.value) && canBeEmpty(node.value)) report(file, line, `The ${node.key.name ?? node.key.value} can be empty. Write the text, or use undefined when there is nothing to show.`);
    if (node.type !== 'JSXElement' || !NEEDS_CONTENT.test(node.openingElement.name.name)) return;
    const named = ['aria-label', 'aria-labelledby', 'title', 'label'].some((name) => attributeOf(node, name));
    if (!named && !node.children.some(saysSomething)) report(file, line, `This ${node.openingElement.name.name} has no text. Write it inside, or give it an aria-label.`);
  });
}

const rootFiles = fs.readdirSync(rootDir).filter((name) => /\.(ts|mjs|js)$/.test(name));
const sources = [...FOLDERS.flatMap(list), ...rootFiles].filter((file) => /\.(ts|tsx|js|mjs)$/.test(file));
for (const file of sources) {
  const source = fs.readFileSync(path.join(rootDir, file), 'utf8').replaceAll('\r\n', '\n');
  const ast = parseSource(source);
  checkComments(file, ast, source);
  writeInOneWay(ast);
  checkImports(file, ast);
  if (/^src\/.*\.tsx$/.test(file)) checkEmptyTexts(file, ast);
  if (!file.startsWith('tests/')) checkPdfJsOpening(file, ast);
  if (file.startsWith('src/') && file !== PDF_OPENER) checkPdfOpening(file, ast);
  if (file.startsWith('src/') || file === 'scripts/prerender-shells.mjs') checkCode(file, ast);
}
for (const file of Object.keys(approved)) if (!sources.includes(file)) report('specs/approved-comments.json', 1, `${file} no longer exists. Delete its entry.`);

const texts = ['public/manifest.webmanifest', 'index.html'];
for (const file of texts) {
  fs.readFileSync(path.join(rootDir, file), 'utf8').split('\n').forEach((text, index) => checkText(file, index + 1, text.replace(/\\u([0-9a-f]{4})/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))));
}

const rule = /connect-src ([^;"]*)/.exec(fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8'))?.[1].trim();
if (rule !== "'self' data: blob:") {
  report('index.html', 1, `connect-src must be exactly 'self' data: blob:. It makes the browser block every connection to another server. It is now: ${rule}`);
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(`[check-rules] ${problems.length} problems.`);
  process.exit(1);
}
console.log(`[check-rules] ${sources.length} files follow the rules. The network rule does not cover ${NETWORK_RULE_DOES_NOT_COVER_YET} yet.`);
