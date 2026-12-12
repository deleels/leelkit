import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const CsvChartTool = lazyComponent(() => import('./m6-1-csv-chart').then((m) => m.CsvChartTool));
const CsvInspectTools = lazyComponent(() => import('./m6-1-csv-inspect').then((m) => m.CsvInspectTools));
const CsvTransformTools = lazyComponent(() => import('./m6-1-csv-transform').then((m) => m.CsvTransformTools));
const JsonSpecializedTools = lazyComponent(() => import('./m6-1-json-tools').then((m) => m.JsonSpecializedTools));
const StatsDataTools = lazyComponent(() => import('./m6-1-stats-tools').then((m) => m.StatsDataTools));
const WorkbenchM61 = lazyComponent(() => import('./m6-1-workbench').then((m) => m.WorkbenchM61));

const WORKBENCH_TOOLS = new Set([
  'csv-studio',
  'json-formatter',
  'json-studio',
  'json-viewer'
]);

const CSV_TRANSFORM_TOOLS = new Set([
  'csv-cleaner',
  'csv-duplicates',
  'csv-missing',
  'csv-sort-filter',
  'csv-merge-columns',
  'csv-split-column'
]);

const JSON_SPECIALIZED_TOOLS = new Set([
  'json-diff',
  'json-schema',
  'json-to-csv',
  'json-validator'
]);

const STATS_TOOLS = new Set([
  'percentile-calculator',
  'standard-deviation',
  'statistics-calculator'
]);

export default function BatchM61Ui(props: ToolComponentProps) {
  const activeSlug = props.tool.slug;

  if (WORKBENCH_TOOLS.has(activeSlug)) {
    return <WorkbenchM61 {...props} />;
  }
  if (activeSlug === 'csv-chart') {
    return <CsvChartTool {...props} />;
  }
  if (CSV_TRANSFORM_TOOLS.has(activeSlug)) {
    return <CsvTransformTools {...props} />;
  }
  if (JSON_SPECIALIZED_TOOLS.has(activeSlug)) {
    return <JsonSpecializedTools {...props} />;
  }
  if (STATS_TOOLS.has(activeSlug)) {
    return <StatsDataTools {...props} />;
  }
  return <CsvInspectTools {...props} />;
}
