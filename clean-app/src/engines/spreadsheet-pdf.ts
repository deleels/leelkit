import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { PDFDocument } from 'pdf-lib';

export interface SpreadsheetCell {
  text: string;
  bold?: boolean;
  fill?: string;
  color?: string;
  span?: number;
}

export interface SpreadsheetSheet {
  name: string;
  widths: number[];
  rows: SpreadsheetCell[][];
}

function color(value?: string) {
  return value && /^[a-f\d]{8}$/i.test(value) ? '#' + value.slice(2) : undefined;
}

function cellText(cell: ExcelJS.Cell) {
  const value = cell.result ?? cell.value;
  if (typeof value === 'number' && cell.numFmt) {
    const pattern = cell.numFmt.split(';')[0];
    const decimals = pattern.match(/\.([0#]+)/)?.[1].length ?? 0;
    if (pattern.includes('%')) return (value * 100).toFixed(decimals) + '%';
    if (/^[#,0]+(?:\.[0#]+)?$/.test(pattern)) {
      return new Intl.NumberFormat(undefined, {
        useGrouping: pattern.includes(','), minimumFractionDigits: decimals, maximumFractionDigits: decimals
      }).format(value);
    }
  }
  if (value instanceof Date) return new Intl.DateTimeFormat().format(value);
  return cell.result == null ? cell.text : String(value);
}

export async function readSpreadsheet(file: File): Promise<SpreadsheetSheet[]> {
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw new Error('Choose an .xlsx or .csv file.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a spreadsheet smaller than 20 MB.');
  if (/\.csv$/i.test(file.name)) {
    const result = Papa.parse<string[]>(await file.text(), { skipEmptyLines: true, transform: (v) => v });
    if (result.errors.some((error) => error.type !== 'Delimiter')) throw new Error('The CSV could not be parsed.');
    const rows = result.data;
    const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
    if (!width || rows.length > 10000 || width > 100) throw new Error('Use a nonempty CSV with up to 10,000 rows and 100 columns.');
    return [{ name: file.name.replace(/\.csv$/i, ''), widths: Array(width).fill(140), rows: rows.map(row => row.map(text => ({ text }))) }];
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  return workbook.worksheets.filter(sheet => sheet.actualRowCount > 0).map(sheet => {
    if (sheet.rowCount > 10000 || sheet.columnCount > 100) throw new Error('Each worksheet may contain up to 10,000 rows and 100 columns.');
    const widths = Array.from({ length: sheet.columnCount }, (_, index) => {
      return Math.min(300, Math.max(48, (sheet.getColumn(index + 1).width ?? 14) * 8));
    });
    const rows = Array.from({ length: sheet.rowCount }, (_, r) => widths.map((_, c) => {
      const cell = sheet.getCell(r + 1, c + 1);
      if (cell.isMerged && cell.master.address !== cell.address) return { text: '', span: 0 };
      let span = 1;
      while (c + span < widths.length && sheet.getCell(r + 1, c + span + 1).master.address === cell.address) span++;
      const fill = cell.fill?.type === 'pattern' && cell.fill.pattern === 'solid' ? color(cell.fill.fgColor?.argb) : undefined;
      return { text: cellText(cell), bold: cell.font?.bold, color: color(cell.font?.color?.argb), fill, span };
    }));
    return { name: sheet.name, widths, rows };
  });
}

export async function spreadsheetToPdf(sheets: SpreadsheetSheet[], landscape: boolean, paper: 'a4' | 'letter') {
  const pdf = await PDFDocument.create();
  const portrait = paper === 'a4' ? [595.28, 841.89] : [612, 792];
  const [width, height] = landscape ? [...portrait].reverse() : portrait;
  const margin = 30;
  const canvas = document.createElement('canvas');
  const density = 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas rendering is unavailable.');

  for (const sheet of sheets) {
    const totalWidth = sheet.widths.reduce((sum, n) => sum + n, 0);
    const fit = Math.min(1, (width - margin * 2) / totalWidth);
    const rowHeight = Math.max(9, 22 * fit);
    const rowsPerPage = Math.floor((height - margin * 2 - 36) / rowHeight);
    for (let offset = 0; offset < sheet.rows.length; offset += rowsPerPage) {
      if (pdf.getPageCount() >= 150) throw new Error('Select fewer sheets or rows to stay within 150 PDF pages.');
      canvas.width = Math.ceil(width * density);
      canvas.height = Math.ceil(height * density);
      ctx.scale(density, density);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#171923';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(sheet.name, margin, margin + 15, width - margin * 2);

      sheet.rows.slice(offset, offset + rowsPerPage).forEach((row, r) => {
        let x = margin;
        const y = margin + 32 + r * rowHeight;
        for (let col = 0; col < sheet.widths.length;) {
          const cell = row[col] ?? { text: '' };
          const span = Math.max(cell.span ?? 1, 1);
          const cellWidth = sheet.widths.slice(col, col + span).reduce((sum, n) => sum + n, 0) * fit;
          ctx.fillStyle = cell.fill ?? '#fff';
          ctx.fillRect(x, y, cellWidth, rowHeight);
          ctx.strokeStyle = '#c8ccd4';
          ctx.lineWidth = 0.45;
          ctx.strokeRect(x, y, cellWidth, rowHeight);
          ctx.save();
          ctx.beginPath();
          ctx.rect(x + 1, y + 1, Math.max(0, cellWidth - 2), rowHeight - 2);
          ctx.clip();
          ctx.fillStyle = cell.color ?? '#171923';
          ctx.font = `${cell.bold ? 'bold ' : ''}${Math.max(6, 12 * fit)}px sans-serif`;
          ctx.textBaseline = 'middle';
          ctx.fillText(cell.text.replace(/[\r\n]+/g, ' '), x + 3, y + rowHeight / 2);
          ctx.restore();
          x += cellWidth;
          col += span;
        }
      });

      const imageBytes = await new Promise<ArrayBuffer>((resolve, reject) => {
        canvas.toBlob(blob => blob ? blob.arrayBuffer().then(resolve, reject) : reject(new Error('Could not render the page.')), 'image/png');
      });
      const image = await pdf.embedPng(imageBytes);
      pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
    }
  }
  if (!pdf.getPageCount()) throw new Error('Select at least one nonempty sheet.');
  return pdf.save();
}
