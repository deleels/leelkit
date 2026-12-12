import type { ToolComponentProps } from '../../types/tool';
import { M54_TOOL_SPECS } from '../../engines/datetime-qr-random';
import { lazyComponent } from '../../utils/lazy-component';

const M54DatesUi = lazyComponent(() => import('./m5-4-dates-ui').then((m) => m.M54DatesUi));
const M54TimestampsUi = lazyComponent(() => import('./m5-4-timestamps-ui').then((m) => m.M54TimestampsUi));
const M54TimezonesUi = lazyComponent(() => import('./m5-4-timezones-ui').then((m) => m.M54TimezonesUi));
const M54TimersUi = lazyComponent(() => import('./m5-4-timers-ui').then((m) => m.M54TimersUi));
const M54QrUi = lazyComponent(() => import('./m5-4-qr-ui').then((m) => m.M54QrUi));
const M54BarcodeUi = lazyComponent(() => import('./m5-4-barcode-ui').then((m) => m.M54BarcodeUi));
const M54RandomUi = lazyComponent(() => import('./m5-4-random-ui').then((m) => m.M54RandomUi));

const DATE_MODES = new Set([
  'date-add',
  'age',
  'date-diff',
  'working-days',
  'week-number'
]);

const TIMESTAMP_MODES = new Set(['iso-8601', 'unix-ts', 'relative-time']);
const BARCODE_MODES = new Set(['barcode', 'ean', 'upc']);

export default function BatchM54Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  const spec = M54_TOOL_SPECS[tool.slug] ?? { mode: 'date-add', group: 'datetime' };

  if (spec.group === 'datetime') {
    if (DATE_MODES.has(spec.mode)) {
      return (
        <M54DatesUi
          mode={spec.mode}
          tool={tool}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    }
    if (TIMESTAMP_MODES.has(spec.mode)) {
      return (
        <M54TimestampsUi
          mode={spec.mode}
          tool={tool}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    }
    return (
      <M54TimezonesUi
        mode={spec.mode}
        tool={tool}
        initialFile={initialFile}
        onClearInitialFile={onClearInitialFile}
      />
    );
  }

  if (spec.group === 'timer') {
    return (
      <M54TimersUi
        mode={spec.mode}
        tool={tool}
        initialFile={initialFile}
        onClearInitialFile={onClearInitialFile}
      />
    );
  }

  if (spec.group === 'qr-barcode') {
    if (BARCODE_MODES.has(spec.mode)) {
      return (
        <M54BarcodeUi
          mode={spec.mode}
          tool={tool}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    }
    return (
      <M54QrUi
        mode={spec.mode}
        tool={tool}
        initialFile={initialFile}
        onClearInitialFile={onClearInitialFile}
      />
    );
  }

  return (
    <M54RandomUi
      mode={spec.mode}
      tool={tool}
      initialFile={initialFile}
      onClearInitialFile={onClearInitialFile}
    />
  );
}
