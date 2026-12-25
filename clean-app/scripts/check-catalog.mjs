import fs from 'node:fs';
import path from 'node:path';
import { PRESETS, TOOL_GROUPS, modesOf } from '../src/tools/groups.ts';

const rootDir = path.resolve(import.meta.dirname, '..');
const routes = JSON.parse(fs.readFileSync(path.join(rootDir, 'specs', 'routes.json'), 'utf8'))
  .filter((route) => route.startsWith('/tools/'))
  .map((route) => route.slice('/tools/'.length, -1));

const toolsDir = path.join(rootDir, 'src', 'tools');
const registered = fs.readdirSync(toolsDir, { recursive: true, encoding: 'utf8' })
  .filter((file) => /^batch-.*\.ts$/.test(path.basename(file)))
  .flatMap((file) => [...fs.readFileSync(path.join(toolsDir, file), 'utf8').matchAll(/slug:\s*'([a-z0-9-]+)'/g)].map((match) => match[1]));

const problems = [];
const known = new Set(registered);
for (const slug of known) if (registered.filter((other) => other === slug).length > 1) problems.push(`${slug} is registered twice in the batch files.`);
for (const slug of routes) if (!known.has(slug)) problems.push(`${slug} is in specs/routes.json but in no batch file.`);
for (const slug of known) if (!routes.includes(slug)) problems.push(`${slug} is in a batch file but not in specs/routes.json. Add "/tools/${slug}/" there.`);

const holderOf = new Map();
function hold(slug, holder) {
  if (!known.has(slug)) problems.push(`${holder} lists ${slug}, which is in no batch file.`);
  if (holderOf.has(slug)) problems.push(`${slug} is listed under both ${holderOf.get(slug)} and ${holder} in groups.ts.`);
  holderOf.set(slug, holder);
}
for (const group of TOOL_GROUPS) {
  const modes = modesOf(group);
  if (!modes.includes(group.slug)) problems.push(`The tool ${group.slug} must list its own slug as one of its modes.`);
  for (const mode of modes) hold(mode, group.slug);
}
const modeCount = holderOf.size;
for (const [mode, presets] of Object.entries(PRESETS)) {
  if (!holderOf.has(mode)) problems.push(`${mode} has presets but is in no tool.`);
  for (const preset of presets) hold(preset, mode);
}
for (const slug of known) if (!holderOf.has(slug)) problems.push(`${slug} is in no tool. Add it to a section or to PRESETS in groups.ts.`);

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`[check-catalog] ${TOOL_GROUPS.length} tools, ${modeCount} modes, ${holderOf.size - modeCount} presets.`);
