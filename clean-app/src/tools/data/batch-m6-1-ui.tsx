import type { ToolComponentProps } from '../../types/tool';
import { CsvChartTool } from './m6-1-csv-chart';
import { CsvInspectTools } from './m6-1-csv-inspect';
import { CsvTransformTools } from './m6-1-csv-transform';
import { JsonSpecializedTools } from './m6-1-json-tools';
import { StatsDataTools } from './m6-1-stats-tools';
import { WorkbenchM61 } from './m6-1-workbench';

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
