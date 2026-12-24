// Plants the meadow of the loading screen in index.html: which flower stands where, how large, and when it comes up.
// Run `node studio/flowers/plant.mjs` after a change here.
import fs from 'node:fs';
import { FLOWERS, GREENS } from './names.js';

const BED = ['tuft', 'reed', 'fern', 'tuft', 'dock', 'reed', 'tuft', 'fern'];
const COUNT = { flowers: 32, greens: 42 };
const LAST = 11; // seconds until the last one is up
let state = 20261;
const any = (from = 0, to = 1) => {
  state = (state * 1664525 + 1013904223) >>> 0;
  return from + (state / 4294967296) * (to - from);
};
const pick = (list, not) => {
  const free = list.filter((one) => !not.includes(one));
  return free[Math.floor(any() * free.length)];
};

function row(names, count, size) {
  const near = [];
  return Array.from({ length: count }, (_, i) => {
    const x = Math.min(0.995, Math.max(0.005, (i + 0.5 + any(-0.62, 0.62)) / count));
    const name = pick(names, near);
    near.push(name);
    if (near.length > (names === FLOWERS ? 3 : 1)) near.shift();
    const side = Math.abs(2 * x - 1);
    // The middle stays low, so the sun has room. Narrow windows leave out what is not in every row.
    return { x, name, size: size(side), side, keep: i % 5 === 1 || i % 5 === 4 ? '' : i % 5 === 2 ? 'm' : 'w', turned: any() < 0.5 };
  });
}
const flowers = row(FLOWERS, COUNT.flowers, (side) => 0.68 + 0.56 * side ** 1.6 + any(-0.14, 0.24));
const greens = row(BED, COUNT.greens, (side) => 0.6 + 0.4 * side ** 1.4 + any(-0.12, 0.16));
const all = [...flowers, ...greens.map((one) => ({ ...one, green: true }))];
// It fills from both sides, but not in a straight order.
for (const one of all) one.when = (1 - one.side) * 0.5 + any(0, 0.7) - (one.green ? 0.06 : 0);
[...all].sort((a, b) => a.when - b.when).forEach((one, i) => { one.delay = 0.45 + LAST * ((i + any(-0.3, 0.3) + 0.3) / all.length) * 0.95; });
// Tall ones stand behind short ones, and grass in front.
const depth = (one) => one.size + (one.green ? (one.name === 'fern' || one.name === 'reed' ? 0.1 : -0.7) : 0);
const names = [...FLOWERS, ...GREENS];
const line = (one) => {
  const kind = names.indexOf(one.name);
  const vars = [
    `--x:${(one.x * 100).toFixed(1)}%`, `--s:${one.size.toFixed(2)}`, `--d:${one.delay.toFixed(2)}s`, `--w:${any(2.9, 4.6).toFixed(1)}s`, `--r:${any(-5, 5).toFixed(1)}deg`,
    `--p:${(kind % 6) * 20}% ${Math.floor(kind / 6) * 100}%`, ...(one.turned ? ['--m:-1'] : [])
  ];
  return `        <i${one.keep ? ` class="${one.keep}"` : ''} style="${vars.join(';')}"></i>`;
};
const markup = [...all].sort((a, b) => depth(b) - depth(a)).map(line).join('\n');
const file = new URL('../../index.html', import.meta.url);
const page = fs.readFileSync(file, 'utf8');
const planted = page.replace(/(<div class="jk-loader-meadow">)[\s\S]*?(\n\s*<\/div>)/, (_, open, close) => `${open}\n${markup}${close}`);
fs.writeFileSync(file, planted);
console.log(`${all.length} plants, ${(markup.length / 1024).toFixed(1)} KB`);
