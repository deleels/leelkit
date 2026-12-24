// Prints what real phones measured: npm run phone:report [number of visits]
import fs from 'node:fs';

const BINS = [9, 13, 18, 26, 35, 51, 101, Infinity];
const visits = new Map();
for (const line of fs.readFileSync(new URL('../../.phone/measure.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean)) {
  const entry = JSON.parse(line);
  if (!visits.has(entry.session)) visits.set(entry.session, []);
  visits.get(entry.session).push(entry);
}
for (const [session, entries] of [...visits].slice(-(process.argv[2] ?? 3))) {
  const get = (kind) => entries.find((e) => e.kind === kind) ?? {};
  const { agent = '', screen, dpr, cores, memory, secure, path } = get('device');
  const { backend, shown, size } = get('valley');
  console.log(`\n${session}  ${entries[0].at}  ${path}\n${/\(([^)]*)\)/.exec(agent)?.[1]} ${/(Chrome|Version)\/[\d.]+/.exec(agent)?.[0]}, screen ${screen?.join('x')} at ${dpr}, ${cores} cores, ${memory ?? '?'} GB, secure ${secure}`);
  console.log(`loader gone ${get('loader').gone} ms, valley shown ${shown} ms, ${backend}, canvas ${size?.join('x')}`);
  const total = {};
  for (const { frames } of entries.filter((e) => e.kind === 'frames')) {
    for (const [what, bins] of Object.entries(frames)) bins.forEach((n, i) => { (total[what] ??= Array(8).fill(0))[i] += n; });
  }
  for (const [what, bins] of Object.entries(total)) {
    const all = bins.reduce((a, b) => a + b);
    const at = (share) => { let n = 0; return BINS[bins.findIndex((b) => (n += b) >= all * share)]; };
    console.log(`  ${what.padEnd(10)} ${String(all).padStart(6)} frames, half within ${at(0.5)} ms, 95% within ${at(0.95)} ms, over 51 ms: ${bins[6] + bins[7]}`);
  }
  const worst = entries.flatMap((e) => e.worst ?? []).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (worst.length) console.log(`  longest: ${worst.map(([t, gap, what, spot]) => `${gap} ms ${what} at ${t}${spot ? ` (${spot})` : ''}`).join(', ')}`);
  for (const { text } of entries.filter((e) => e.kind === 'error')) console.log(`  ERROR ${text}`);
}
