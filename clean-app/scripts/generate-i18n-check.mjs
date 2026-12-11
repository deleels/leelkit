import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const spreadsheetPdf = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/i18n/spreadsheet-pdf.json'), 'utf8'));

const localesDir = path.join(rootDir, 'src', 'i18n', 'locales');
const toolsDir = path.join(rootDir, 'src', 'i18n', 'tools');
const extraLocales = JSON.parse(fs.readFileSync(path.join(rootDir, 'specs', 'locales.json'), 'utf8'));
const allLocales = ['en', ...extraLocales];

const localesArg = process.argv.find((arg) => arg.startsWith('--locales='));
const targetLocales = localesArg
  ? localesArg
      .slice('--locales='.length)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  : allLocales;

const BRAND_STRINGS = [
  'ToolBox',
  'Vishal Arora',
  '@arorabuilds',
  'wickedcroc@gmail.com'
];

function loadCanonicalEnglish() {
  const enPath = path.join(localesDir, 'en.json');
  const enBase = JSON.parse(fs.readFileSync(enPath, 'utf8'));
  const mergedTools = { ...(enBase.tools || {}) };

  if (fs.existsSync(toolsDir)) {
    for (const file of fs.readdirSync(toolsDir).sort()) {
      if (!file.endsWith('.json')) continue;
      const chunk = JSON.parse(fs.readFileSync(path.join(toolsDir, file), 'utf8'));
      Object.assign(mergedTools, chunk);
    }
  }

  return {
    ...enBase,
    tools: { ...mergedTools, 'xlsx-to-pdf': spreadsheetPdf.en }
  };
}

function extractPlaceholders(str) {
  return [...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
}

function arraysEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function countLeafStrings(node) {
  if (typeof node === 'string') return 1;
  if (Array.isArray(node)) return node.reduce((acc, item) => acc + countLeafStrings(item), 0);
  if (node && typeof node === 'object') {
    return Object.values(node).reduce((acc, val) => acc + countLeafStrings(val), 0);
  }
  return 0;
}

function checkLocaleTree(enNode, locNode, keyPath, report) {
  if (typeof enNode === 'string') {
    if (typeof locNode !== 'string') {
      report.missingKeys.push(keyPath);
      return;
    }
    if (locNode.trim().length === 0) {
      report.emptyStrings.push(keyPath);
      return;
    }

    const expectedPlaceholders = extractPlaceholders(enNode);
    const actualPlaceholders = extractPlaceholders(locNode);
    if (!arraysEqual(expectedPlaceholders, actualPlaceholders)) {
      report.placeholderErrors.push(
        `${keyPath} (expected [${expectedPlaceholders.join(', ')}], got [${actualPlaceholders.join(', ')}])`
      );
    }

    for (const brand of BRAND_STRINGS) {
      if (enNode.includes(brand) && !locNode.includes(brand)) {
        report.brandErrors.push(`${keyPath} (missing "${brand}")`);
      }
    }
    return;
  }

  if (Array.isArray(enNode)) {
    if (!Array.isArray(locNode)) {
      report.missingKeys.push(keyPath);
      return;
    }
    if (locNode.length !== enNode.length) {
      report.typeErrors.push(`${keyPath} (expected array length ${enNode.length}, got ${locNode.length})`);
    }
    const len = Math.min(enNode.length, locNode.length);
    for (let i = 0; i < len; i++) {
      checkLocaleTree(enNode[i], locNode[i], `${keyPath}[${i}]`, report);
    }
    for (let i = len; i < enNode.length; i++) {
      report.missingKeys.push(`${keyPath}[${i}]`);
    }
    return;
  }

  if (enNode && typeof enNode === 'object') {
    if (!locNode || typeof locNode !== 'object' || Array.isArray(locNode)) {
      report.missingKeys.push(keyPath || '<root>');
      return;
    }

    for (const [k, v] of Object.entries(enNode)) {
      const nextPath = keyPath ? `${keyPath}.${k}` : k;
      if (!(k in locNode)) {
        report.missingKeys.push(nextPath);
      } else {
        checkLocaleTree(v, locNode[k], nextPath, report);
      }
    }

    for (const k of Object.keys(locNode)) {
      if (!(k in enNode)) {
        const nextPath = keyPath ? `${keyPath}.${k}` : k;
        report.extraKeys.push(nextPath);
      }
    }
  }
}

const canonicalEn = loadCanonicalEnglish();
const totalStrings = countLeafStrings(canonicalEn);
const totalTools = Object.keys(canonicalEn.tools || {}).length;

let totalMissing = 0;
let totalEmpty = 0;
let verifiedCount = 0;
const failures = [];

for (const locale of targetLocales) {
  const report = {
    locale,
    fileMissing: false,
    parseError: null,
    missingKeys: [],
    extraKeys: [],
    emptyStrings: [],
    typeErrors: [],
    placeholderErrors: [],
    brandErrors: []
  };

  let dict;
  if (locale === 'en') {
    dict = canonicalEn;
  } else {
    const filePath = path.join(localesDir, `${locale}.json`);
    if (!fs.existsSync(filePath)) {
      report.fileMissing = true;
      failures.push(report);
      continue;
    }
    try {
      dict = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (spreadsheetPdf[locale]) dict.tools['xlsx-to-pdf'] = spreadsheetPdf[locale];
    } catch (err) {
      report.parseError = err instanceof Error ? err.message : String(err);
      failures.push(report);
      continue;
    }
  }

  checkLocaleTree(canonicalEn, dict, '', report);

  totalMissing += report.missingKeys.length;
  totalEmpty += report.emptyStrings.length;

  const hasIssues =
    report.missingKeys.length > 0 ||
    report.extraKeys.length > 0 ||
    report.emptyStrings.length > 0 ||
    report.typeErrors.length > 0 ||
    report.placeholderErrors.length > 0 ||
    report.brandErrors.length > 0;

  if (hasIssues) {
    failures.push(report);
  } else {
    verifiedCount++;
  }
}

if (failures.length > 0) {
  console.error(
    `[i18n-check] FAILED: ${verifiedCount} / ${targetLocales.length} locales verified (${totalStrings} strings, ${totalTools} tools per locale).`
  );
  for (const f of failures) {
    if (f.fileMissing) {
      console.error(`  - ${f.locale}: missing file src/i18n/locales/${f.locale}.json`);
      continue;
    }
    if (f.parseError) {
      console.error(`  - ${f.locale}: JSON parse error (${f.parseError})`);
      continue;
    }
    console.error(
      `  - ${f.locale}: missing=${f.missingKeys.length}, extra=${f.extraKeys.length}, empty=${f.emptyStrings.length}, type=${f.typeErrors.length}, placeholders=${f.placeholderErrors.length}, brand=${f.brandErrors.length}`
    );
    const sample = [
      ...f.missingKeys.slice(0, 5).map((k) => `missing: ${k}`),
      ...f.extraKeys.slice(0, 5).map((k) => `extra: ${k}`),
      ...f.emptyStrings.slice(0, 5).map((k) => `empty: ${k}`),
      ...f.typeErrors.slice(0, 5).map((k) => `type: ${k}`),
      ...f.placeholderErrors.slice(0, 5).map((k) => `placeholder: ${k}`),
      ...f.brandErrors.slice(0, 5).map((k) => `brand: ${k}`)
    ];
    for (const s of sample) {
      console.error(`      ${s}`);
    }
  }
  process.exit(1);
}

console.log(
  `[i18n-check] ${verifiedCount} / ${targetLocales.length} locales verified, ${totalMissing} missing keys, ${totalEmpty} empty strings (${totalStrings} keys, ${totalTools} tools per locale).`
);
