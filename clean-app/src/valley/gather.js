async function load(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

function ask(message, signal, files = []) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./prepare.worker.js', import.meta.url), { type: 'module' });
    const finish = (settle, value) => {
      worker.terminate();
      settle(value);
    };
    worker.onmessage = ({ data }) => (data.ready ? finish(resolve, data.ready) : finish(reject, new Error(data.error)));
    worker.onerror = () => finish(reject, new Error('The valley worker did not start'));
    signal.addEventListener('abort', () => finish(reject, signal.reason), { once: true });
    worker.postMessage(message, files);
  });
}

export async function prepare(url, signal, nets = null) {
  const [stitches, yarn] = await Promise.all([
    Promise.all([url, nets].filter(Boolean).map(async (file) => (await load(file, signal)).arrayBuffer())).then((files) => ask(files, signal, files)),
    ask('yarn', signal)
  ]);
  return { ...stitches, yarn };
}

async function loadPictures(files, signal) {
  const all = await Promise.all(['things', 'scenery', 'field', 'sparkle', 'balls'].map(async (name) => {
    return [name, await createImageBitmap(await (await load(files[name], signal)).blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' })];
  }));
  return Object.fromEntries(all);
}

async function wakeCard() {
  const adapter = await navigator.gpu?.requestAdapter({ featureLevel: 'compatibility' });
  return adapter?.requestDevice({ requiredFeatures: [...adapter.features] });
}

export function gather(files, signal) {
  const found = { card: wakeCard().catch(() => undefined), stitches: prepare(files.animals, signal, files.nets), pictures: loadPictures(files, signal) };
  Object.values(found).forEach((one) => one.catch(() => {}));
  return found;
}
