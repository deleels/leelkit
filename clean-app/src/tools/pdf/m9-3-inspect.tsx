import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Check, ChevronDown, ChevronRight, Copy, Download, FileUp, GitCompare, Sparkles
} from 'lucide-react';
import {
  analyzePdfSize, comparePdfText, computePixelDiffImageData, createSamplePdf,
  downloadBytes, formatBytes, inspectPdfColorSpaces, inspectPdfDimensions,
  inspectPdfFonts, inspectPdfOverview, inspectPdfStructure, inspectPdfVersion,
  inspectPdfWords, openPdfJsDocument,
  type PdfColorSpaceEntry, type PdfFontItem, type PdfFullInspection,
  type PdfPageDimensionItem, type PdfSizeAnalysis, type PdfStructureNode,
  type PdfStructureReport, type PdfTextCompareResult, type PdfVersionInfo,
  type PdfWordCountReport
} from '../../engines/pdf-inspect-crypto';
import { useToolShell } from '../../components/shell/ToolShell';
import { EmptyPdfDropPrompt, PdfUploadBar, usePdfInput } from './m9-3-shared';

interface PdfToolProps {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

const SM = { borderRadius: 'var(--radius-sm)' } as const;
const st = (label: string, value: string, accent?: string) => ({ label, value, accent });
const outStem = (name: string) => name.replace(/\.pdf$/i, '');
const downloadText = (filename: string, content: string, mime = 'application/json') =>
  downloadBytes(new TextEncoder().encode(content), filename, mime);

function CopyBtn({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
      style={SM}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

function StatRow({ items, cols = 'grid-cols-2 sm:grid-cols-4' }: {
  items: ReadonlyArray<{ label: string; value: string; accent?: string }>;
  cols?: string;
}) {
  return (
    <div className={`grid ${cols} gap-2.5`}>
      {items.map((s) => (
        <div key={s.label} className="p-3 jk-surface" style={s.accent ? { backgroundColor: s.accent, color: '#111111' } : undefined}>
          <div className="font-mono-jk text-[10px] font-bold uppercase opacity-75">{s.label}</div>
          <div className="text-sm font-extrabold font-mono-jk truncate mt-0.5">{s.value}</div>
        </div>
      ))}
    </div>
  );
}

function DataTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto jk-surface bg-[var(--surface)]">
      <table className="w-full text-xs text-start">
        <thead className="bg-[var(--bg-subtle)] font-mono-jk uppercase">
          <tr>{headers.map((h) => <th key={h} className="p-2.5 text-start">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((cells, rIdx) => (
            <tr key={rIdx} className="border-t border-[var(--bg-subtle)] font-mono-jk">
              {cells.map((c, cIdx) => (
                <td key={cIdx} className={`p-2.5 ${cIdx === 0 ? 'font-extrabold' : ''}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PillTabs<T extends string>({ items, value, onChange, activeBg = 'var(--accent-primary)' }: {
  items: ReadonlyArray<{ id: T; label: string }>; value: T; onChange: (next: T) => void; activeBg?: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onChange(item.id)}
          className="px-3 py-1 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer"
          style={{ ...SM, backgroundColor: value === item.id ? activeBg : 'var(--bg-subtle)', color: value === item.id ? '#111111' : 'var(--ink)' }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function useInspect<T>(bytes: Uint8Array | null, loader: (b: Uint8Array) => Promise<T>, statusLabel: (data: T) => string) {
  const { setStatusText } = useToolShell();
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bytes) { setData(null); return; }
    let cancelled = false;
    setBusy(true);
    setError(null);
    void loader(bytes)
      .then((res) => { if (!cancelled) { setData(res); setStatusText(statusLabel(res)); } })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Inspection failed.'); })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [bytes, loader, setStatusText, statusLabel]);

  return { data, busy, error };
}

function InspectShell({ pdf, title, downloadName, reportText, reportMime = 'application/json', copyLabel = 'Copy JSON', error, busy, children }: {
  pdf: ReturnType<typeof usePdfInput>; title: string; downloadName: string; reportText: string;
  reportMime?: string; copyLabel?: string; error: string | null; busy: boolean; children: ReactNode;
}) {
  return (
    <div className="space-y-4">
      <PdfUploadBar
        onPickFile={pdf.loadFromFile} onLoadSample={() => void pdf.loadSample('report')}
        hasPdf={Boolean(pdf.bytes)} fileName={pdf.fileName} sizeBytes={pdf.sizeBytes}
        onDownload={pdf.bytes && reportText ? () => downloadText(downloadName, reportText, reportMime) : undefined}
        downloadLabel="Download Report" extraActions={pdf.bytes && reportText ? <CopyBtn text={reportText} label={copyLabel} /> : null}
      />
      {(pdf.error || error) && <div className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface text-xs font-bold">{pdf.error || error}</div>}
      {!pdf.bytes ? <EmptyPdfDropPrompt onPickFile={pdf.loadFromFile} onLoadSample={() => void pdf.loadSample('report')} title={title} />
        : busy ? <div className="p-6 jk-surface font-mono-jk text-xs">Analyzing {pdf.fileName}...</div> : children}
    </div>
  );
}

export function PdfInspectorTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [tab, setTab] = useState<'overview' | 'metadata' | 'fonts' | 'size' | 'structure'>('overview');
  const loader = useCallback((b: Uint8Array) => inspectPdfOverview(b, pdf.fileName), [pdf.fileName]);
  const statusFn = useCallback((d: PdfFullInspection) => `Inspected ${d.fileName} · ${d.dimensions.length} pages`, []);
  const { data, busy, error } = useInspect(pdf.bytes, loader, statusFn);
  const json = useMemo(() => (data ? JSON.stringify(data, null, 2) : ''), [data]);

  return (
    <InspectShell pdf={pdf} title="Run a complete local audit of PDF metadata, fonts, color spaces, structure, and size" downloadName={`${outStem(pdf.fileName)}-inspection.json`} reportText={json} error={error} busy={busy}>
      {data && (
        <div className="space-y-4">
          <PillTabs value={tab} onChange={setTab} items={[{ id: 'overview', label: 'Overview' }, { id: 'metadata', label: 'Metadata' }, { id: 'fonts', label: 'Fonts' }, { id: 'size', label: 'Size' }, { id: 'structure', label: 'Structure' }]} />
          {tab === 'overview' && <StatRow cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" items={[st('PDF Version', data.version.effectiveVersion, 'var(--accent-primary)'), st('Pages', String(data.dimensions.length)), st('File Size', formatBytes(data.sizeAnalysis.totalFileBytes)), st('Fonts', String(data.fonts.length)), st('Color Spaces', String(data.colorSpaces.length)), st('Attachments', String(data.attachments.length))]} />}
          {tab === 'metadata' && <StatRow cols="grid-cols-1 sm:grid-cols-3" items={[st('Title', data.metadata.title || '—'), st('Author', data.metadata.author || '—'), st('Creator', data.metadata.creator || '—'), st('Producer', data.metadata.producer || '—'), st('Info Entries', String(data.metadata.infoEntryCount)), st('XMP Stream', data.metadata.hasXmpMetadata ? `${data.metadata.xmpBytes} B` : 'None')]} />}
          {tab === 'fonts' && <DataTable headers={['Font', 'Subtype', 'Embedded', 'Pages']} rows={data.fonts.map((f) => [f.baseName, f.subtype, f.isEmbedded ? 'Yes' : 'No', f.pages.join(', ')])} />}
          {tab === 'size' && <DataTable headers={['Category', 'Objects', 'Bytes', 'Share']} rows={data.sizeAnalysis.categories.map((c) => [c.category, String(c.objectCount), formatBytes(c.bytes), `${c.percent}%`])} />}
          {tab === 'structure' && <StatRow items={[st('Indirect Objects', String(data.structure.objectCount)), st('Outlines', String(data.structure.outlineCount)), st('AcroForm Fields', String(data.structure.acroFormFieldCount)), st('Tagged PDF', data.structure.isTagged ? 'Yes' : 'No')]} />}
        </div>
      )}
    </InspectShell>
  );
}

export function PdfVersionTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [filter, setFilter] = useState<'all' | 'flags'>('all');
  const statusFn = useCallback((v: PdfVersionInfo) => `Detected PDF ${v.effectiveVersion}`, []);
  const { data, busy, error } = useInspect(pdf.bytes, inspectPdfVersion, statusFn);

  return (
    <InspectShell pdf={pdf} title="Check PDF header version, catalog /Version override, linearization, and XRef format" downloadName={`${outStem(pdf.fileName)}-version.json`} reportText={data ? JSON.stringify(data, null, 2) : ''} error={error} busy={busy}>
      {data && (
        <div className="space-y-3">
          <PillTabs value={filter} onChange={setFilter} items={[{ id: 'all', label: 'All Metrics' }, { id: 'flags', label: 'Compliance Flags' }]} />
          <StatRow items={[
            ...(filter === 'all' ? [st('Effective Version', `PDF ${data.effectiveVersion}`, 'var(--accent-primary)'), st('Header Version', `%PDF-${data.headerVersion}`), st('Catalog /Version', data.catalogVersion ?? 'None'), st('File Size', formatBytes(data.fileSizeBytes))] : []),
            st('Encrypted', data.isEncrypted ? 'Yes' : 'No', data.isEncrypted ? 'var(--accent-danger)' : 'var(--accent-success)'),
            st('Linearized', data.isLinearized ? 'Yes' : 'No'), st('XRef Stream', data.hasXrefStream ? 'Present' : 'Classic XRef'), st('%%EOF Marker', data.hasEofMarker ? 'Valid' : 'Missing')
          ]} />
        </div>
      )}
    </InspectShell>
  );
}

export function PdfPageCounterTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [orientFilter, setOrientFilter] = useState<'All' | 'Portrait' | 'Landscape'>('All');
  const loader = useCallback(async (b: Uint8Array) => {
    const dims = await inspectPdfDimensions(b);
    let words: PdfWordCountReport | null = null;
    try { words = await inspectPdfWords(b); } catch { words = null; }
    return { dims, words };
  }, []);
  const statusFn = useCallback((d: { dims: PdfPageDimensionItem[] }) => `Counted ${d.dims.length} page(s)`, []);
  const { data, busy, error } = useInspect(pdf.bytes, loader, statusFn);
  const filtered = useMemo(() => (data?.dims ?? []).filter((p) => orientFilter === 'All' || p.orientation === orientFilter), [data, orientFilter]);
  const summary = useMemo(() => data ? [`File: ${pdf.fileName}`, `Total Pages: ${data.dims.length}`, `Total Words: ${data.words?.totalWords ?? 'N/A'}`, ...filtered.map((p) => `Page ${p.pageNumber}: ${p.paperFormat} (${p.orientation})`)].join('\n') : '', [data, filtered, pdf.fileName]);

  return (
    <InspectShell pdf={pdf} title="Count total PDF pages, orientations, and per-page word totals locally" downloadName={`${outStem(pdf.fileName)}-pages.txt`} reportText={summary} reportMime="text/plain" copyLabel="Copy Summary" error={error} busy={busy}>
      {data && (
        <div className="space-y-4">
          <StatRow items={[st('Total Pages', String(data.dims.length), 'var(--accent-primary)'), st('Portrait', String(data.dims.filter((d) => d.orientation === 'Portrait').length)), st('Landscape', String(data.dims.filter((d) => d.orientation === 'Landscape').length)), st('Total Words', data.words ? String(data.words.totalWords) : 'N/A')]} />
          <PillTabs value={orientFilter} onChange={setOrientFilter} activeBg="var(--accent-success)" items={[{ id: 'All', label: 'All' }, { id: 'Portrait', label: 'Portrait' }, { id: 'Landscape', label: 'Landscape' }]} />
          <DataTable headers={['Page', 'Paper Format', 'Orientation', 'Words']} rows={filtered.map((p) => [`#${p.pageNumber}`, p.paperFormat, p.orientation, String(data.words?.pages.find((w) => w.pageNumber === p.pageNumber)?.words ?? '—')])} />
        </div>
      )}
    </InspectShell>
  );
}

export function PdfPageDimensionsTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [unit, setUnit] = useState<'pt' | 'mm' | 'in'>('mm');
  const [formatFilter, setFormatFilter] = useState('All');
  const statusFn = useCallback((d: PdfPageDimensionItem[]) => `Measured ${d.length} page(s)`, []);
  const { data, busy, error } = useInspect(pdf.bytes, inspectPdfDimensions, statusFn);
  const formats = useMemo(() => ['All', ...Array.from(new Set((data ?? []).map((p) => p.paperFormat)))], [data]);
  const rows = useMemo(() => (data ?? []).filter((p) => formatFilter === 'All' || p.paperFormat === formatFilter), [data, formatFilter]);
  const dim = (r: PdfPageDimensionItem) => unit === 'pt' ? [r.widthPt, r.heightPt] : unit === 'mm' ? [r.widthMm, r.heightMm] : [r.widthIn, r.heightIn];
  const csv = useMemo(() => rows.length ? ['Page,Width,Height,Unit,Format,Orientation,Rotation', ...rows.map((r) => `${r.pageNumber},${dim(r)[0]},${dim(r)[1]},${unit},${r.paperFormat},${r.orientation},${r.rotation}`)].join('\n') : '', [rows, unit]);

  return (
    <InspectShell pdf={pdf} title="Measure PDF page width, height, orientation, rotation, and paper format (A4, Letter, Custom)" downloadName={`${pdf.fileName.replace(/\.pdf$/i, '')}-dimensions.csv`} reportText={csv} reportMime="text/csv" copyLabel="Copy CSV" error={error} busy={busy}>
      {data && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PillTabs value={unit} onChange={setUnit} items={[{ id: 'mm', label: 'mm' }, { id: 'in', label: 'in' }, { id: 'pt', label: 'pt' }]} />
            <select aria-label="Filter paper format" value={formatFilter} onChange={(e) => setFormatFilter(e.target.value)} className="jk-select text-xs">
              {formats.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <DataTable
            headers={['Page', `Size (${unit})`, 'Format', 'Orientation', 'Rot']}
            rows={rows.map((r) => { const [w, h] = dim(r); return [`#${r.pageNumber}`, `${w} × ${h} ${unit}`, r.paperFormat, r.orientation, `${r.rotation}°`]; })}
          />
        </div>
      )}
    </InspectShell>
  );
}

export function PdfWordCounterTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [wpm, setWpm] = useState(200);
  const [query, setQuery] = useState('');
  const [showText, setShowText] = useState(true);
  const statusFn = useCallback((r: PdfWordCountReport) => `${r.totalWords} words across ${r.pageCount} pages`, []);
  const { data, busy, error } = useInspect(pdf.bytes, inspectPdfWords, statusFn);
  const sec = data ? Math.max(1, Math.round((data.totalWords / wpm) * 60)) : 0;
  const readingLabel = sec < 60 ? `${sec} sec` : `${Math.floor(sec / 60)}m ${sec % 60}s`;
  const pages = useMemo(() => (data?.pages ?? []).filter((p) => !query.trim() || p.text.toLowerCase().includes(query.toLowerCase())), [data, query]);

  return (
    <InspectShell pdf={pdf} title="Count words, characters, lines, and estimated reading time per PDF page" downloadName={`${outStem(pdf.fileName)}-words.txt`} reportText={data?.fullText ?? ''} reportMime="text/plain" copyLabel="Copy Full Text" error={error} busy={busy}>
      {data && (
        <div className="space-y-4">
          <StatRow cols="grid-cols-2 sm:grid-cols-5" items={[st('Words', String(data.totalWords), 'var(--accent-primary)'), st('Characters', String(data.totalCharacters)), st('No Spaces', String(data.totalCharactersNoSpaces)), st('Lines', String(data.totalLines)), st(`Read Time (${wpm} WPM)`, readingLabel, 'var(--accent-success)')]} />
          <div className="p-3 bg-[var(--surface)] jk-surface flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-bold"><span>WPM: {wpm}</span><input type="range" min={120} max={350} step={10} value={wpm} onChange={(e) => setWpm(Number(e.target.value))} className="accent-[#111111]" /></label>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter pages by text..." aria-label="Filter pages by text" className="jk-input text-xs max-w-xs" />
            <button type="button" onClick={() => setShowText((s) => !s)} className="px-3 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={SM}>{showText ? 'Hide Excerpts' : 'Show Excerpts'}</button>
          </div>
          <div className="space-y-2">
            {pages.map((p) => (
              <div key={p.pageNumber} className="p-3 bg-[var(--surface)] jk-surface space-y-1">
                <div className="flex justify-between font-mono-jk text-xs font-extrabold"><span>Page {p.pageNumber}</span><span>{p.words} words · {p.characters} chars · {p.lines} lines</span></div>
                {showText && <p className="text-xs text-[var(--ink-muted)] whitespace-pre-wrap line-clamp-4">{p.text || 'No text.'}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </InspectShell>
  );
}

export function PdfFontsTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'all' | 'embedded' | 'unembedded' | 'subset'>('all');
  const statusFn = useCallback((f: PdfFontItem[]) => `Found ${f.length} font(s)`, []);
  const { data, busy, error } = useInspect(pdf.bytes, inspectPdfFonts, statusFn);
  const filtered = useMemo(() => (data ?? []).filter((f) => {
    if (mode === 'embedded' && !f.isEmbedded) return false;
    if (mode === 'unembedded' && f.isEmbedded) return false;
    if (mode === 'subset' && !f.isSubset) return false;
    return !query.trim() || f.name.toLowerCase().includes(query.toLowerCase());
  }), [data, mode, query]);

  return (
    <InspectShell pdf={pdf} title="Audit PDF fonts, Type1/TrueType/CID subtypes, subset prefixes, and embedding status" downloadName={`${pdf.fileName.replace(/\.pdf$/i, '')}-fonts.json`} reportText={data ? JSON.stringify(data, null, 2) : ''} error={error} busy={busy}>
      {data && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PillTabs value={mode} onChange={setMode} items={[{ id: 'all', label: 'All' }, { id: 'embedded', label: 'Embedded' }, { id: 'unembedded', label: 'Unembedded' }, { id: 'subset', label: 'Subset' }]} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search fonts..." aria-label="Search fonts" className="jk-input text-xs max-w-xs" />
          </div>
          <DataTable
            headers={['Font', 'Subtype', 'Encoding', 'Embedded', 'Pages']}
            rows={filtered.map((f) => [`${f.baseName}${f.isSubset ? ' (Subset)' : ''}`, f.subtype, f.encoding, f.isEmbedded ? 'Yes' : 'No', f.pages.join(', ')])}
          />
        </div>
      )}
    </InspectShell>
  );
}

export function PdfColorSpaceTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [sourceFilter, setSourceFilter] = useState('All');
  const statusFn = useCallback((c: PdfColorSpaceEntry[]) => `Detected ${c.length} color space(s)`, []);
  const { data, busy, error } = useInspect(pdf.bytes, inspectPdfColorSpaces, statusFn);
  const sources = useMemo(() => ['All', ...Array.from(new Set((data ?? []).flatMap((c) => c.sources)))], [data]);
  const rows = useMemo(() => (data ?? []).filter((c) => sourceFilter === 'All' || c.sources.includes(sourceFilter)), [data, sourceFilter]);

  return (
    <InspectShell pdf={pdf} title="Inspect PDF vector operators, image XObjects, and resource color spaces (RGB, CMYK, Gray, ICC)" downloadName={`${pdf.fileName.replace(/\.pdf$/i, '')}-colorspaces.json`} reportText={data ? JSON.stringify(data, null, 2) : ''} error={error} busy={busy}>
      {data && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <span className="jk-pill jk-pill-yellow">Spaces: {data.length}</span>
              <span className="jk-pill jk-pill-mint">{data.some((d) => d.colorSpace.includes('CMYK')) ? 'CMYK Present' : 'Screen / RGB Profile'}</span>
            </div>
            <select aria-label="Filter by source" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="jk-select text-xs">
              {sources.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <DataTable headers={['Color Space', 'Detection Sources', 'Pages']} rows={rows.map((c) => [c.colorSpace, c.sources.join(', '), c.pages.join(', ')])} />
        </div>
      )}
    </InspectShell>
  );
}

export function PdfSizeAnalyzerTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [sortBy, setSortBy] = useState<'bytes' | 'objects' | 'name'>('bytes');
  const statusFn = useCallback((s: PdfSizeAnalysis) => `Analyzed ${s.objectCount} objects (${formatBytes(s.totalFileBytes)})`, []);
  const { data, busy, error } = useInspect(pdf.bytes, analyzePdfSize, statusFn);
  const sorted = useMemo(() => {
    const list = [...(data?.categories ?? [])];
    if (sortBy === 'objects') list.sort((a, b) => b.objectCount - a.objectCount);
    else if (sortBy === 'name') list.sort((a, b) => a.category.localeCompare(b.category));
    else list.sort((a, b) => b.bytes - a.bytes);
    return list;
  }, [data, sortBy]);

  return (
    <InspectShell pdf={pdf} title="Break down PDF byte usage across images, fonts, page streams, metadata, and XRef overhead" downloadName={`${outStem(pdf.fileName)}-size-audit.json`} reportText={data ? JSON.stringify(data, null, 2) : ''} error={error} busy={busy}>
      {data && (
        <div className="space-y-4">
          <StatRow items={[st('Total File', formatBytes(data.totalFileBytes), 'var(--accent-primary)'), st('Indirect Objects', String(data.objectCount)), st('Object Payload', formatBytes(data.totalObjectBytes)), st('XRef / Header', formatBytes(data.overheadBytes))]} />
          <div className="flex items-center justify-end gap-2">
            <span className="font-mono-jk text-xs font-bold">Sort:</span>
            <select aria-label="Sort categories" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'bytes' | 'objects' | 'name')} className="jk-select text-xs">
              <option value="bytes">Bytes (High to Low)</option><option value="objects">Object Count</option><option value="name">Category Name</option>
            </select>
          </div>
          <div className="space-y-2.5">
            {sorted.map((c) => (
              <div key={c.category} className="p-3 bg-[var(--surface)] jk-surface space-y-1.5">
                <div className="flex justify-between font-mono-jk text-xs font-extrabold"><span>{c.category} ({c.objectCount} obj)</span><span>{formatBytes(c.bytes)} · {c.percent}%</span></div>
                <div className="w-full h-3 bg-[var(--bg-subtle)] border border-[var(--line-strong)] overflow-hidden"><div className="h-full bg-[var(--accent-success)]" style={{ width: `${Math.max(2, Math.min(100, c.percent))}%` }} /></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </InspectShell>
  );
}

function StructureNodeRow({ node, forceOpen }: { node: PdfStructureNode; forceOpen: boolean | null }) {
  const [open, setOpen] = useState(true);
  const isOpen = forceOpen ?? open;
  const hasKids = Boolean(node.children && node.children.length > 0);
  return (
    <div className="pl-3 border-l-2 border-[var(--line-strong)] space-y-1">
      <button type="button" disabled={!hasKids} onClick={() => setOpen((o) => !o)} className="flex items-center gap-1.5 text-start text-xs font-mono-jk cursor-pointer disabled:cursor-default">
        {hasKids ? (isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />) : <span className="w-3.5" />}
        <span className="font-extrabold">{node.label}</span>
        <span className="text-[var(--ink-muted)]">— {node.detail}</span>
      </button>
      {hasKids && isOpen && <div className="space-y-1 pt-1">{node.children!.map((child, idx) => <StructureNodeRow key={`${child.label}-${idx}`} node={child} forceOpen={forceOpen} />)}</div>}
    </div>
  );
}

export function PdfStructureTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [forceOpen, setForceOpen] = useState<boolean | null>(null);
  const statusFn = useCallback((r: PdfStructureReport) => `Mapped ${r.objectCount} objects & catalog tree`, []);
  const { data, busy, error } = useInspect(pdf.bytes, inspectPdfStructure, statusFn);

  return (
    <InspectShell pdf={pdf} title="Explore the PDF /Root catalog tree, /Pages hierarchy, outlines, AcroForm, and tags" downloadName={`${outStem(pdf.fileName)}-structure.json`} reportText={data ? JSON.stringify(data, null, 2) : ''} error={error} busy={busy}>
      {data && (
        <div className="space-y-4">
          <StatRow items={[st('Pages', String(data.pageCount), 'var(--accent-primary)'), st('Indirect Objects', String(data.objectCount)), st('Outlines', data.hasOutlines ? `${data.outlineCount}` : 'None'), st('AcroForm', data.hasAcroForm ? `${data.acroFormFieldCount} fields` : 'None')]} />
          <div className="flex gap-2">
            <button type="button" onClick={() => setForceOpen(true)} className="px-3 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={SM}>Expand All</button>
            <button type="button" onClick={() => setForceOpen(false)} className="px-3 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={SM}>Collapse All</button>
          </div>
          <div className="p-4 bg-[var(--surface)] jk-surface"><StructureNodeRow node={data.tree} forceOpen={forceOpen} /></div>
        </div>
      )}
    </InspectShell>
  );
}

export function PdfCompareTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const [left, setLeft] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const [right, setRight] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const [mode, setMode] = useState<'text' | 'visual'>('text');
  const [changesOnly, setChangesOnly] = useState(false);
  const [diff, setDiff] = useState<PdfTextCompareResult | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [threshold, setThreshold] = useState(18);
  const [pixelStats, setPixelStats] = useState<{ changed: number; pct: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const leftCanvas = useRef<HTMLCanvasElement>(null);
  const rightCanvas = useRef<HTMLCanvasElement>(null);
  const diffCanvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!initialFile) return;
    void initialFile.arrayBuffer().then((buf) => { setLeft({ bytes: new Uint8Array(buf), name: initialFile.name }); onClearInitialFile?.(); });
  }, [initialFile, onClearInitialFile]);

  const loadSamplePair = async () => {
    setError(null);
    const [a, b] = await Promise.all([createSamplePdf('report'), createSamplePdf('modified')]);
    setLeft({ bytes: a, name: 'sample-original.pdf' });
    setRight({ bytes: b, name: 'sample-revised.pdf' });
    setPageNum(1);
  };

  useEffect(() => {
    if (!left || !right) { setDiff(null); return; }
    let cancelled = false;
    setError(null);
    void comparePdfText(left.bytes, right.bytes)
      .then((res) => { if (!cancelled) { setDiff(res); setStatusText(`Compared ${left.name} vs ${right.name}: +${res.addedLines} / -${res.removedLines}`); } })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Compare failed.'); });
    return () => { cancelled = true; };
  }, [left, right, setStatusText]);

  useEffect(() => {
    if (mode !== 'visual' || !left || !right) return;
    let cancelled = false;
    void (async () => {
      const [docA, docB] = await Promise.all([openPdfJsDocument(left.bytes), openPdfJsDocument(right.bytes)]);
      try {
        const target = Math.min(pageNum, docA.numPages, docB.numPages);
        const [pA, pB] = await Promise.all([docA.getPage(target), docB.getPage(target)]);
        const [vpA, vpB] = [pA.getViewport({ scale: 1 }), pB.getViewport({ scale: 1 })];
        const [w, h] = [Math.max(1, Math.round(Math.max(vpA.width, vpB.width))), Math.max(1, Math.round(Math.max(vpA.height, vpB.height)))];
        if (cancelled || !leftCanvas.current || !rightCanvas.current || !diffCanvas.current) return;
        const renderTo = async (canvas: HTMLCanvasElement, page: typeof pA, vp: typeof vpA) => {
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          return ctx.getImageData(0, 0, w, h).data;
        };
        const [dataA, dataB] = await Promise.all([renderTo(leftCanvas.current, pA, vpA), renderTo(rightCanvas.current, pB, vpB)]);
        const px = computePixelDiffImageData(dataA, dataB, w, h, threshold);
        diffCanvas.current.width = w; diffCanvas.current.height = h;
        const dCtx = diffCanvas.current.getContext('2d')!;
        const imgData = dCtx.createImageData(w, h);
        imgData.data.set(px.diffData);
        dCtx.putImageData(imgData, 0, 0);
        if (!cancelled) setPixelStats({ changed: px.changedPixels, pct: px.diffPercent });
      } finally { await Promise.all([docA.destroy(), docB.destroy()]); }
    })();
    return () => { cancelled = true; };
  }, [mode, left, right, pageNum, threshold]);

  const pickOne = (side: 'left' | 'right', file: File) =>
    void file.arrayBuffer().then((buf) => { const item = { bytes: new Uint8Array(buf), name: file.name }; if (side === 'left') setLeft(item); else setRight(item); });
  const maxPages = diff ? Math.max(1, Math.min(diff.leftPages, diff.rightPages)) : 1;

  return (
    <div className="space-y-4">
      <div className="p-3 bg-[var(--surface)] jk-surface flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(['left', 'right'] as const).map((side) => (
            <label key={side} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer" style={SM}>
              <FileUp className="w-3.5 h-3.5" />
              <span>{side === 'left' ? `Original: ${left?.name ?? 'Choose'}` : `Revised: ${right?.name ?? 'Choose'}`}</span>
              <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) pickOne(side, f); e.target.value = ''; }} />
            </label>
          ))}
          <button type="button" onClick={() => void loadSamplePair()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={SM}>
            <Sparkles className="w-3.5 h-3.5" /><span>Load Sample Pair</span>
          </button>
        </div>
        {diff && (
          <div className="flex items-center gap-2">
            <CopyBtn text={diff.patch} label="Copy Patch" />
            <button type="button" onClick={() => downloadText('pdf-diff.patch', diff.patch, 'text/plain')} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer" style={SM}>
              <Download className="w-3.5 h-3.5" /><span>Download Patch</span>
            </button>
          </div>
        )}
      </div>
      {error && <div className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface text-xs font-bold">{error}</div>}
      {!left || !right ? (
        <div className="p-8 text-center bg-[var(--bg-subtle)] jk-surface space-y-3">
          <GitCompare className="w-6 h-6 mx-auto" />
          <p className="text-sm font-extrabold">Select two PDFs (Original & Revised) or load the sample pair to compare text & pixels</p>
          <button type="button" onClick={() => void loadSamplePair()} className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer" style={SM}>Load Sample Pair</button>
        </div>
      ) : (
        <div className="space-y-4">
          {diff && <StatRow items={[{ label: 'Pages (L / R)', value: `${diff.leftPages} / ${diff.rightPages}` }, { label: 'Added Lines', value: `+${diff.addedLines}`, accent: 'var(--accent-success)' }, { label: 'Removed Lines', value: `-${diff.removedLines}`, accent: 'var(--accent-danger)' }, { label: 'Unchanged', value: String(diff.unchangedLines) }]} />}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PillTabs value={mode} onChange={setMode} items={[{ id: 'text', label: 'Text Diff' }, { id: 'visual', label: 'Visual Pixel Diff' }]} />
            {mode === 'text' ? (
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={changesOnly} onChange={(e) => setChangesOnly(e.target.checked)} className="w-4 h-4 accent-[#111111]" />
                <span>Changes Only</span>
              </label>
            ) : (
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <label className="flex items-center gap-1.5"><span>Page:</span><input type="number" min={1} max={maxPages} value={pageNum} onChange={(e) => setPageNum(Math.max(1, Math.min(maxPages, Number(e.target.value) || 1)))} className="w-14 px-1.5 py-0.5 border border-[var(--line-strong)] bg-[var(--surface)]" /></label>
                <label className="flex items-center gap-1.5"><span>Sensitivity ({threshold}):</span><input type="range" min={5} max={60} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="accent-[#111111]" /></label>
                {pixelStats && <span className="jk-pill jk-pill-yellow">{pixelStats.pct}% diff ({pixelStats.changed} px)</span>}
              </div>
            )}
          </div>
          {mode === 'text' && diff && (
            <div className="p-3 bg-[var(--surface)] jk-surface font-mono-jk text-xs space-y-1 max-h-[420px] overflow-auto">
              {diff.parts.filter((p) => !changesOnly || p.added || p.removed).map((part, idx) => (
                <pre key={idx} className={`p-1.5 whitespace-pre-wrap ${part.added ? 'bg-[#d1fae5] text-[#111111]' : part.removed ? 'bg-[#ffe4e6] text-[#111111]' : ''}`}>
                  {part.added ? `+ ${part.value}` : part.removed ? `- ${part.value}` : `  ${part.value}`}
                </pre>
              ))}
            </div>
          )}
          {mode === 'visual' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[{ title: 'Original', ref: leftCanvas }, { title: 'Revised', ref: rightCanvas }, { title: 'Pixel Diff', ref: diffCanvas }].map((c) => (
                <div key={c.title} className="p-2 bg-[var(--surface)] jk-surface space-y-1.5">
                  <div className="font-mono-jk text-[11px] font-extrabold uppercase">{c.title}</div>
                  <canvas ref={c.ref} className="w-full h-auto border border-[var(--line-strong)] bg-white" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
