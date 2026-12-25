import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { appDir } from '../../tree-hash.mjs';

const { commit, files } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'corpus.json'), 'utf8'));
export const defaultFolder = path.join(appDir, '.compress-corpus');

export const blobHash = (bytes) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

async function download(name, target) {
  const reply = await fetch(`https://raw.githubusercontent.com/deleels/pdf-compress-bench/${commit}/${name}`);
  if (!reply.ok) throw new Error(`${name} could not be downloaded. The server answered ${reply.status}.`);
  const bytes = Buffer.from(await reply.arrayBuffer());
  if (blobHash(bytes) !== files[name]) throw new Error(`${name} was damaged during the download. Run the command again.`);
  fs.writeFileSync(`${target}.part`, bytes);
  fs.renameSync(`${target}.part`, target);
}

export async function corpusFiles(folder) {
  const own = !folder;
  const from = path.resolve(folder ?? defaultFolder);
  if (own) fs.mkdirSync(from, { recursive: true });
  const names = Object.keys(files);
  const wrong = names.filter((name) => !fs.existsSync(path.join(from, name)) || blobHash(fs.readFileSync(path.join(from, name))) !== files[name]);
  if (wrong.length > 0 && !own) throw new Error(`${from} does not have the right copy of ${wrong.join(', ')}.`);
  if (wrong.length > 0) console.log(`Downloading ${wrong.length} test files to ${from}. All 24 are about 240 MB.`);
  const queue = [...wrong];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length > 0) {
      const name = queue.shift();
      await download(name, path.join(from, name));
    }
  }));
  return names.map((name) => path.join(from, name));
}
