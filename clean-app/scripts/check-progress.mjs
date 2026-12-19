import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const strict = process.argv.includes('--strict');

const routes = JSON.parse(fs.readFileSync(path.join(rootDir, 'specs', 'routes.json'), 'utf8'));
const progress = JSON.parse(fs.readFileSync(path.join(rootDir, 'specs', 'progress.json'), 'utf8'));

const routeToolSlugs = routes
  .filter((r) => r.startsWith('/tools/'))
  .map((r) => r.slice('/tools/'.length, -1));
const routeSet = new Set(routeToolSlugs);

const progressSlugs = Object.keys(progress.tools || {});
const progressSet = new Set(progressSlugs);

const missingInProgress = routeToolSlugs.filter((s) => !progressSet.has(s));
const extraInProgress = progressSlugs.filter((s) => !routeSet.has(s));

// Check milestone slug uniqueness
const seenMilestoneSlugs = new Set();
const duplicateMilestoneSlugs = [];
for (const m of Object.values(progress.milestones || {})) {
  for (const slug of m.slugs || []) {
    if (seenMilestoneSlugs.has(slug)) duplicateMilestoneSlugs.push(slug);
    seenMilestoneSlugs.add(slug);
  }
}

// Scan src/tools/<category>/batch-*.ts(x) for implemented tool slugs
const registeredSlugs = new Set();
const duplicateRegistered = [];
const toolsDir = path.join(rootDir, 'src', 'tools');

function scanToolFiles(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanToolFiles(full);
    } else if (/^batch-.*\.(ts|tsx)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const regex = /slug:\s*['"]([a-z0-9-]+)['"]/g;
      let match;
      while ((match = regex.exec(content)) !== null) {
        const slug = match[1];
        if (registeredSlugs.has(slug)) duplicateRegistered.push(slug);
        registeredSlugs.add(slug);
      }
    }
  }
}

scanToolFiles(toolsDir);

const missingInCode = routeToolSlugs.filter((s) => !registeredSlugs.has(s));

// Check src/tools/groups.ts: every registered slug is listed once, as a mode or as a preset,
// and every tool's own slug is one of its modes.
const { PRESETS, TOOL_GROUPS, modesOf } = await import('../src/tools/groups.ts');
const groupErrors = [];
const holderOf = new Map();
const list = (slug, holder) => {
  if (!registeredSlugs.has(slug)) groupErrors.push(`${holder}: unknown mode ${slug}`);
  if (holderOf.has(slug)) groupErrors.push(`${slug}: in ${holderOf.get(slug)} and ${holder}`);
  holderOf.set(slug, holder);
};
for (const group of TOOL_GROUPS) {
  const modes = modesOf(group);
  if (!modes.includes(group.slug)) groupErrors.push(`${group.slug}: its own slug is not one of its modes`);
  for (const mode of modes) list(mode, group.slug);
}
const modeCount = holderOf.size;
for (const [mode, presets] of Object.entries(PRESETS)) {
  if (!holderOf.has(mode)) groupErrors.push(`${mode}: has presets but is in no tool`);
  for (const preset of presets) list(preset, mode);
}
for (const slug of registeredSlugs) {
  if (!holderOf.has(slug)) groupErrors.push(`${slug}: in no tool`);
}
console.log(
  `[check-progress] Tools: ${TOOL_GROUPS.length} with ${modeCount} modes and ${holderOf.size - modeCount} presets`
);
if (groupErrors.length > 0) {
  console.error('[check-progress] Group integrity error:', groupErrors);
  process.exit(1);
}
const doneMilestones = Object.values(progress.milestones || {}).filter((m) => m.status === 'done').length;
const totalMilestones = Object.keys(progress.milestones || {}).length;
const pct = ((registeredSlugs.size / routeToolSlugs.length) * 100).toFixed(1);

console.log(
  `[check-progress] Catalog: ${progressSlugs.length} / ${routeToolSlugs.length} mapped | ` +
    `Registered code: ${registeredSlugs.size} / ${routeToolSlugs.length} (${pct}%) | ` +
    `Milestones done: ${doneMilestones} / ${totalMilestones}`
);
console.log(
  `[check-progress] Missing in progress.json: ${missingInProgress.length} | ` +
    `Extra in progress.json: ${extraInProgress.length} | ` +
    `Duplicate milestone slugs: ${duplicateMilestoneSlugs.length} | ` +
    `Duplicate registered slugs: ${duplicateRegistered.length}`
);

if (
  missingInProgress.length > 0 ||
  extraInProgress.length > 0 ||
  duplicateMilestoneSlugs.length > 0 ||
  duplicateRegistered.length > 0
) {
  console.error('[check-progress] Catalog integrity error:', {
    missingInProgress,
    extraInProgress,
    duplicateMilestoneSlugs,
    duplicateRegistered
  });
  process.exit(1);
}

if (strict && missingInCode.length > 0) {
  console.error(`[check-progress] Strict mode failed: ${missingInCode.length} tools not yet implemented.`);
  process.exit(1);
}
