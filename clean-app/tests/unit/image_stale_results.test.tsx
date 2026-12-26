import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

interface Job { name: string; finish: () => Promise<void>; fail: () => Promise<void> }
const jobs: Job[] = [];
const state = vi.hoisted(() => ({ image: null as unknown, items: [] as unknown[] }));

const startJob = (name: string) => new Promise((resolve, reject) => {
  jobs.push({
    name,
    finish: () => act(async () => resolve({ bytes: new TextEncoder().encode(name), mime: 'image/webp', actualFormat: 'webp' })),
    fail: () => act(async () => reject(new Error('This image could not be compressed.')))
  });
});

vi.mock('../../src/engines/image-compress-client', () => ({
  compressCanvas: (canvas: { name: string }, level: string) => startJob(`${canvas.name} ${level}`)
}));
vi.mock('../../src/engines/image-convert', async (load) => ({
  ...(await load<object>()),
  encodeCanvasToFormat: (canvas: { name: string }, { format, quality }: { format: string; quality: number }) => startJob(`${canvas.name} ${format} ${quality}`),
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

async function savedNow(): Promise<string> {
  const saved: Blob[] = [];
  URL.createObjectURL = (blob) => { saved.push(blob as Blob); return 'blob:x'; };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = () => undefined;
  await act(async () => download()!.click());
  HTMLAnchorElement.prototype.click = click;
  return new Promise((done) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.readAsText(saved[0]);
  });
}

function change(field: string, value: string) {
  const input = box.querySelector<HTMLInputElement | HTMLSelectElement>(field)!;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value);
  return act(async () => { input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })); });
}

const TOOLS = [
  { tool: 'convert', field: '[aria-label="Output quality"]', value: '0.1', wanted: 'one webp 0.1', show: async () => { const { ImageConvertTool } = await import('../../src/tools/images/convert'); return <ImageConvertTool />; } },
  { tool: 'transform', field: 'select', value: 'webp', wanted: 'one webp 0.92', show: async () => { const { ImageGeometryTool } = await import('../../src/tools/images/transform'); return <ImageGeometryTool mode="rounded" />; } },
  { tool: 'compress', field: 'select', value: 'jpg', wanted: 'one recommended', show: async () => { const { ImageCompressTool } = await import('../../src/tools/images/compress'); return <ImageCompressTool />; } }
];

for (const { tool, field, value, wanted, show } of TOOLS) {
  it(`saves only the result of the latest setting in ${tool}, whichever ends last`, async () => {
    const { setToolResult, useToolResult } = await import('../../src/state/tool-result');
    setToolResult(null);
    let offered: unknown;
    const Offer = () => { offered = useToolResult(); return null; };
    state.image = picture('one');
    const element = await show();
    await act(async () => root.render(<>{element}<Offer /></>));
    const before = jobs.length;
    await jobs[before - 1].finish();
    expect(download()?.disabled).toBe(false);
    expect(offered).toBeTruthy();

    await change(field, value);
    expect(jobs).toHaveLength(before + 1);
    expect(download()?.disabled).toBe(true);
    expect(offered).toBeNull();
    await jobs[before].finish();
    expect(await savedNow()).toBe(wanted);
  });
}

it('keeps the newest quality when the first conversion ends last', async () => {
  const { ImageConvertTool } = await import('../../src/tools/images/convert');
  state.image = picture('one');
  await act(async () => root.render(<ImageConvertTool />));
  await change('[aria-label="Output quality"]', '0.1');
  await jobs[1].finish();
  await jobs[0].finish();
  expect(download()?.disabled).toBe(false);
  expect(await savedNow()).toBe('one webp 0.1');
});

it('does not offer the last batch while a changed setting is applied', async () => {
  const { BatchImagePipelineTool } = await import('../../src/tools/images/many-images');
  state.items = [picture('one')];
  await act(async () => root.render(<BatchImagePipelineTool mode="convert" />));
  await jobs[0].finish();
  const buttons = () => [...box.querySelectorAll('button')].filter((b) => /download/i.test(b.textContent + (b.getAttribute('aria-label') ?? '')));
  expect(buttons().map((b) => b.disabled)).toEqual([false, false]);
  await change('[aria-label="Batch quality"]', '0.1');
  expect(buttons().map((b) => b.disabled)).toEqual([true, true]);
  await jobs[1].finish();
  expect(buttons().map((b) => b.disabled)).toEqual([false, false]);
});
