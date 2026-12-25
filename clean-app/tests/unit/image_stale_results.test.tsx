import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

interface Job { name: string; finish: () => Promise<void>; fail: () => Promise<void> }
const jobs: Job[] = [];
const state = vi.hoisted(() => ({ image: null as unknown, items: [] as unknown[] }));

vi.mock('../../src/engines/image-compress-client', () => ({
  compressCanvas: (canvas: { name: string }) => new Promise((resolve, reject) => {
    jobs.push({
      name: canvas.name,
      finish: () => act(async () => resolve({ bytes: new TextEncoder().encode(canvas.name), mime: 'image/webp', actualFormat: 'webp' })),
      fail: () => act(async () => reject(new Error('This image could not be compressed.')))
    });
  })
}));
vi.mock('../../src/engines/image-convert', async (load) => ({
  ...(await load<object>()),
  renderTransformedCanvas: (canvas: unknown) => canvas
}));
vi.mock('../../src/components/shell/ToolShell', () => {
  const setStatusText = () => undefined;
  return { useToolShell: () => ({ setStatusText }) };
});
vi.mock('../../src/tools/images/convert-edit-shared', async (load) => ({
  ...(await load<object>()),
  useSingleImageState: () => ({ image: state.image, error: null, loadFile: () => undefined, loadSample: () => undefined, clear: () => undefined }),
  useMultiImageState: () => ({ items: state.items, error: null, addFiles: () => undefined, loadSampleSet: () => undefined, clear: () => undefined })
}));

const picture = (name: string) => ({
  id: name, file: new File(['x'], `${name}.png`, { type: 'image/png' }), bytes: new Uint8Array(500), width: 10, height: 10,
  url: 'data:,', header: { format: 'PNG' }, canvas: { name, width: 10, height: 10 }
});

let box: HTMLElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => undefined;
  jobs.length = 0;
  box = document.createElement('div');
  root = createRoot(box);
});
afterEach(() => act(() => root.unmount()));
const download = () => [...box.querySelectorAll('button')].find((b) => /download/i.test(b.textContent ?? ''));

it('does not offer the last output while a new image is compressed', async () => {
  const { ImageCompressTool } = await import('../../src/tools/images/compress');
  state.image = picture('first');
  await act(async () => root.render(<ImageCompressTool />));
  await jobs[0].finish();
  expect(download()).toBeTruthy();
  state.image = picture('second');
  await act(async () => root.render(<ImageCompressTool />));
  expect(download()).toBeUndefined();
  await jobs[1].finish();
  expect(download()?.disabled).toBe(false);
});

it('ignores an older batch that ends after a newer one, or after Clear', async () => {
  const { BatchImagePipelineTool } = await import('../../src/tools/images/many-images');
  const show = (items: unknown[]) => {
    state.items = items;
    return act(async () => root.render(<BatchImagePipelineTool mode="compress" />));
  };
  await show([picture('old')]);
  await show([picture('new')]);
  await jobs[1].finish();
  expect(box.textContent).toContain('new.webp');
  await jobs[0].finish();
  expect(box.textContent).toContain('new.webp');
  expect(box.textContent).not.toContain('old.webp');

  await show([picture('late')]);
  await show([]);
  await jobs[2].finish();
  expect(box.textContent).not.toContain('late.webp');
});

it('names each picture that fails in a batch and keeps the other results', async () => {
  const { BatchImagePipelineTool } = await import('../../src/tools/images/many-images');
  const show = (items: unknown[]) => {
    state.items = items;
    return act(async () => root.render(<BatchImagePipelineTool mode="compress" />));
  };
  await show([picture('one'), picture('bad'), picture('two'), picture('worse')]);
  await jobs[0].finish();
  await jobs[1].fail();
  await jobs[2].finish();
  await jobs[3].fail();
  const results = box.querySelector('[data-testid="batch-results"]')?.textContent;
  expect(results).toContain('one.webp');
  expect(results).toContain('two.webp');
  expect(box.querySelector('[role="alert"]')?.textContent).toBe('Could not process: bad.png, worse.png. This image could not be compressed.');
  expect(box.textContent).toContain('Download ZIP (2)');

  await show([]);
  expect(box.querySelector('[role="alert"]')).toBeNull();
});
