import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { TURNING } from '../../src/valley/loader';
// @ts-expect-error the valley is plain JavaScript
import { EYE_HEIGHT } from '../../src/valley/stitches.js';

const read = (file: string) => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');

it('the sun of the loading screen turns as fast as the sun of the valley', () => {
  const seconds = Number(/jk-loader-turn (\d+)s linear/.exec(read('index.html'))?.[1]);
  expect(360 / seconds).toBe(TURNING);
});

it('the torn edge reaches as far in the script as in the styles', () => {
  const edge = /EDGE = \{ below: (\d+), beside: (\d+) \}/.exec(read('src/valley/Valley.tsx'))!;
  expect(read('src/styles/tokens.css')).toContain(`inset: 0 -${edge[2]}px -${edge[1]}px;`);
});

it('the worker and the scene agree on how high the eyes of the viewer are', () => {
  const millimetres = Number(/VIEWER_HEIGHT_MM = (\d+)/.exec(read('src/valley/prepare.worker.js'))?.[1]);
  expect(millimetres / 100).toBe(EYE_HEIGHT);
});
