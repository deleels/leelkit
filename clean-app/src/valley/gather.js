// Fetches and unpacks what the valley is made of, away from the page. It needs nothing else, so it can start before the page is built.

async function load(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

/** Runs the worker once and gives it some files. Leaving the page stops it. */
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

/** Unpacks a file of stitches, and the nets of the pictures if there are any. The yarn is made beside that. */
export async function prepare(url, signal, nets = null) {
  const [stitches, yarn] = await Promise.all([
    Promise.all([url, nets].filter(Boolean).map(async (file) => (await load(file, signal)).arrayBuffer())).then((files) => ask(files, signal, files)),
    ask('yarn', signal)
  ]);
  return { ...stitches, yarn };
}

/** Loads the finished pictures. The browser unpacks them away from the page. */
async function loadPictures(files, signal) {
  const all = await Promise.all(['things', 'scenery', 'field', 'sparkle', 'balls'].map(async (name) => {
    return [name, await createImageBitmap(await (await load(files[name], signal)).blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' })];
  }));
  return Object.fromEntries(all);
}

/** Starts the graphics card. Without one it gives nothing, and the page draws with WebGL. */
async function wakeCard() {
  // Some phones only have the smaller kind.
  const adapter = await navigator.gpu?.requestAdapter({ featureLevel: 'compatibility' });
  return adapter?.requestDevice({ requiredFeatures: [...adapter.features] });
}

export function gather(files, signal) {
  const found = { card: wakeCard().catch(() => undefined), stitches: prepare(files.animals, signal, files.nets), pictures: loadPictures(files, signal) };
  // Whoever waits for them hears of an error. Until then it is not lost.
  Object.values(found).forEach((one) => one.catch(() => {}));
  return found;
}
