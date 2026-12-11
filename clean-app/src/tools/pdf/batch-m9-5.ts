import type { ToolDefinition } from '../../types/tool';

const TOOLS: readonly ToolDefinition[] = [{
  slug: 'xlsx-to-pdf',
  category: 'pdf',
  milestone: 'M9.5',
  accepts: {
    extensions: ['.xlsx', '.csv'],
    mimes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
  },
  keywords: ['excel', 'spreadsheet', 'xlsx', 'csv', 'pdf'],
  load: () => import('./SpreadsheetToPdfTool')
}];

export default TOOLS;
