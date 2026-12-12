import { useEffect, useRef, useState } from 'react';
import { readSpreadsheet, spreadsheetToPdf, type SpreadsheetSheet } from '../../engines/spreadsheet-pdf';
import type { ToolComponentProps } from '../../types/tool';
import { downloadPdfBytes } from './m9-1-shared';

export default function SpreadsheetToPdfTool({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const handledFile = useRef<File | null>(null);
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [name, setName] = useState('');
  const [paper, setPaper] = useState<'a4' | 'letter'>('a4');
  const [landscape, setLandscape] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load(file: File) {
    setBusy(true);
    setError('');
    setMessage('');
    setSheets([]);
    setSelected([]);
    try {
      const next = await readSpreadsheet(file);
      if (!next.length) throw new Error('This workbook has no nonempty sheets.');
      setName(file.name);
      setSheets(next);
      setSelected(next.map((_, index) => index));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the spreadsheet.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!initialFile || handledFile.current === initialFile) return;
    handledFile.current = initialFile;
    void load(initialFile).finally(() => onClearInitialFile?.());
  }, [initialFile, onClearInitialFile]);

  async function convert() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const bytes = await spreadsheetToPdf(sheets.filter((_, index) => selected.includes(index)), landscape, paper);
      downloadPdfBytes(name.replace(/\.(xlsx|csv)$/i, '') + '.pdf', bytes);
      setMessage('PDF downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the PDF.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="jk-surface max-w-3xl space-y-5 p-5">
      <p>Convert .xlsx or .csv files into a PDF on this device. Choose the sheets and each page fits its columns to the paper width.</p>
      <label className="block">
        <span className="block font-bold">Spreadsheet</span>
        <input type="file" accept=".xlsx,.csv" disabled={busy} onChange={event => {
          const file = event.target.files?.[0];
          if (file) void load(file);
          event.target.value = '';
        }} />
      </label>
      {sheets.length > 0 && (
        <fieldset className="space-y-2" disabled={busy}>
          <legend className="font-bold">Sheets in {name}</legend>
          {sheets.map((sheet, index) => (
            <label className="flex items-center gap-2" key={index}>
              <input type="checkbox" checked={selected.includes(index)} onChange={event => {
                const checked = event.target.checked;
                setSelected(old => checked ? [...old, index] : old.filter(id => id !== index));
              }} />
              {sheet.name} ({sheet.rows.length} rows)
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap items-end gap-4">
        <label>Paper size
          <select className="jk-select block" value={paper} onChange={event => setPaper(event.target.value === 'letter' ? 'letter' : 'a4')}>
            <option value="a4">A4</option><option value="letter">US Letter</option>
          </select>
        </label>
        <label>Orientation
          <select className="jk-select block" value={landscape ? 'landscape' : 'portrait'} onChange={event => setLandscape(event.target.value === 'landscape')}>
            <option value="portrait">Portrait</option><option value="landscape">Landscape</option>
          </select>
        </label>
        <button className="jk-tactile-sm rounded bg-[var(--accent-primary)] px-4 py-2 font-bold text-black disabled:opacity-50" type="button"
          disabled={busy || !selected.length} onClick={() => void convert()}>
          {busy ? 'Working…' : 'Download PDF'}
        </button>
      </div>
      <p className="text-sm">Uses stored formula results. Charts and embedded images are omitted. PDF pages are rendered as images.</p>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
