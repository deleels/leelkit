import { useEffect, useMemo, useState } from 'react';
import { Calendar, Hash, ListOrdered, PanelTop, Stamp } from 'lucide-react';
import {
  applyBatesNumberingToPdf,
  applyDateStampToPdf,
  applyHeaderFooterToPdf,
  applyPageNumbersToPdf,
  applyWatermarkToPdf,
  downloadPdfBytes,
  formatBatesNumber,
  formatStampDate,
  parsePageRanges,
  type DateStampFormat,
  type StampPosition
} from '../../engines/pdf-editor-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import { EmptyPdfDropPrompt, PdfPageCanvas, PdfUploadBar, usePdfInput } from './m9-4-shared';

export type StampToolVariant = 'watermark' | 'page-numbers' | 'header-footer' | 'bates' | 'add-date';

export interface StampToolProps {
  variant: StampToolVariant;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

const VARIANT_META: Record<
  StampToolVariant,
  { title: string; emptyTitle: string; suffix: string; defaultPos: StampPosition; defaultSize: number; defaultColor: string; icon: typeof Stamp }
> = {
  watermark: { title: 'Watermark Stamp', emptyTitle: 'Drop a PDF to apply a diagonal, centered, or tiled watermark', suffix: 'watermarked', defaultPos: 'bottom-center', defaultSize: 44, defaultColor: '#cc2222', icon: Stamp },
  'page-numbers': { title: 'Page Numbering', emptyTitle: 'Drop a PDF to stamp Arabic or Roman page numbers across pages', suffix: 'numbered', defaultPos: 'bottom-center', defaultSize: 11, defaultColor: '#111111', icon: ListOrdered },
  'header-footer': { title: 'Header & Footer', emptyTitle: 'Drop a PDF to add dynamic headers, footers, dates, and dividers', suffix: 'header-footer', defaultPos: 'top-center', defaultSize: 10, defaultColor: '#222222', icon: PanelTop },
  bates: { title: 'Bates Numbering', emptyTitle: 'Drop a PDF to stamp sequential Bates exhibit numbers', suffix: 'bates', defaultPos: 'bottom-right', defaultSize: 11, defaultColor: '#111111', icon: Hash },
  'add-date': { title: 'Date Stamp', emptyTitle: 'Drop a PDF to add a formatted date or filing stamp', suffix: 'dated', defaultPos: 'top-right', defaultSize: 11, defaultColor: '#111111', icon: Calendar }
};

const POSITIONS: Array<{ id: StampPosition; label: string }> = [
  { id: 'top-left', label: 'Top L' }, { id: 'top-center', label: 'Top C' }, { id: 'top-right', label: 'Top R' },
  { id: 'bottom-left', label: 'Bot L' }, { id: 'bottom-center', label: 'Bot C' }, { id: 'bottom-right', label: 'Bot R' }
];

function PositionGrid({ value, onChange }: { value: StampPosition; onChange: (pos: StampPosition) => void }) {
  return (
    <div>
      <span className="block text-[11px] font-bold mb-1">Stamp Position</span>
      <div className="grid grid-cols-3 gap-1" role="group" aria-label="Stamp position">
        {POSITIONS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={value === p.id}
            onClick={() => onChange(p.id)}
            className={`py-1.5 text-[11px] font-bold border border-[var(--line-strong)] rounded cursor-pointer ${
              value === p.id ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PdfStampTool({ variant, initialFile, onClearInitialFile }: StampToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile, 'general');
  const meta = VARIANT_META[variant];
  const Icon = meta.icon;
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [position, setPosition] = useState<StampPosition>(meta.defaultPos);
  const [fontSize, setFontSize] = useState<number>(meta.defaultSize);
  const [color, setColor] = useState<string>(meta.defaultColor);
  const [marginX, setMarginX] = useState<number>(36);
  const [marginY, setMarginY] = useState<number>(24);
  const [pageRange, setPageRange] = useState<string>('all');
  const [skipFirstPage, setSkipFirstPage] = useState<boolean>(false);

  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmLayout, setWmLayout] = useState<'diagonal' | 'center' | 'tiled'>('diagonal');
  const [wmOpacity, setWmOpacity] = useState(0.25);
  const [wmAngle, setWmAngle] = useState(45);
  const [wmTileGap, setWmTileGap] = useState(180);

  const [pnFormat, setPnFormat] = useState<'page-of-total' | 'n-only' | 'n-slash-total' | 'custom'>('page-of-total');
  const [pnCustom, setPnCustom] = useState('Page {n} of {total}');
  const [pnStyle, setPnStyle] = useState<'arabic' | 'roman-upper' | 'roman-lower'>('arabic');
  const [pnStart, setPnStart] = useState(1);

  const [hfSlots, setHfSlots] = useState({
    headerLeft: '{title}',
    headerCenter: '',
    headerRight: '{date}',
    footerLeft: '',
    footerCenter: 'Page {page} of {total}',
    footerRight: ''
  });
  const [hfTitle, setHfTitle] = useState('LeelKit Document');
  const [hfDate, setHfDate] = useState(todayIso);
  const [hfDivider, setHfDivider] = useState(true);

  const [batesPrefix, setBatesPrefix] = useState('EXHIBIT-');
  const [batesSuffix, setBatesSuffix] = useState('');
  const [batesDigits, setBatesDigits] = useState(4);
  const [batesStart, setBatesStart] = useState(1);

  const [dateValue, setDateValue] = useState(todayIso);
  const [dateFormat, setDateFormat] = useState<DateStampFormat>('YYYY-MM-DD');
  const [dateCustom, setDateCustom] = useState('');
  const [datePrefix, setDatePrefix] = useState('Signed: ');
  const [dateBoxBorder, setDateBoxBorder] = useState(true);

  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const batesRange = useMemo(() => {
    const count = pdf.numPages > 0 ? parsePageRanges(pageRange, pdf.numPages).length : 0;
    if (count === 0) return { first: '—', last: '—', count: 0 };
    return {
      first: formatBatesNumber(batesStart, batesPrefix, batesDigits, batesSuffix),
      last: formatBatesNumber(batesStart + count - 1, batesPrefix, batesDigits, batesSuffix),
      count
    };
  }, [pdf.numPages, pageRange, batesStart, batesPrefix, batesDigits, batesSuffix]);

  const dateStampPreview = useMemo(() => {
    const d = formatStampDate(dateValue || todayIso, dateFormat, dateCustom);
    return `${datePrefix}${d}`.trim();
  }, [dateValue, todayIso, dateFormat, dateCustom, datePrefix]);

  const runStampEngine = useMemo(() => {
    return async (sourceBytes: Uint8Array): Promise<{ bytes: Uint8Array; summary: string }> => {
      if (variant === 'watermark') {
        const bytes = await applyWatermarkToPdf(sourceBytes, {
          text: wmText,
          layout: wmLayout,
          opacity: wmOpacity,
          color,
          fontSize,
          angle: wmAngle,
          tileGap: wmTileGap,
          pageRange
        });
        return { bytes, summary: `Watermark "${wmText.trim() || 'CONFIDENTIAL'}" (${wmLayout})` };
      }
      if (variant === 'page-numbers') {
        const bytes = await applyPageNumbersToPdf(sourceBytes, {
          format: pnFormat,
          customTemplate: pnCustom,
          numberStyle: pnStyle,
          position,
          startNumber: pnStart,
          skipFirstPage,
          marginX,
          marginY,
          fontSize,
          color
        });
        return { bytes, summary: `Page numbers (${pnStyle}, ${position})` };
      }
      if (variant === 'header-footer') {
        const bytes = await applyHeaderFooterToPdf(sourceBytes, {
          ...hfSlots,
          titleValue: hfTitle,
          dateValue: hfDate,
          fontSize,
          color,
          marginX,
          marginY,
          skipFirstPage,
          dividerLine: hfDivider
        });
        return { bytes, summary: 'Headers & footers applied' };
      }
      if (variant === 'bates') {
        const res = await applyBatesNumberingToPdf(sourceBytes, {
          prefix: batesPrefix,
          suffix: batesSuffix,
          digits: batesDigits,
          startNumber: batesStart,
          position,
          fontSize,
          color,
          marginX,
          marginY,
          pageRange
        });
        return { bytes: res.bytes, summary: `Bates ${res.firstCode}..${res.lastCode} (${res.stampedPages} page(s))` };
      }
      const res = await applyDateStampToPdf(sourceBytes, {
        dateValue,
        format: dateFormat,
        customDateText: dateCustom,
        prefixLabel: datePrefix,
        position,
        fontSize,
        color,
        marginX,
        marginY,
        pageRange,
        boxBorder: dateBoxBorder
      });
      return { bytes: res.bytes, summary: `Date stamp "${res.stampText}" (${res.stampedPages} page(s))` };
    };
  }, [
    variant, wmText, wmLayout, wmOpacity, color, fontSize, wmAngle, wmTileGap, pageRange,
    pnFormat, pnCustom, pnStyle, position, pnStart, skipFirstPage, marginX, marginY,
    hfSlots, hfTitle, hfDate, hfDivider, batesPrefix, batesSuffix, batesDigits, batesStart,
    dateValue, dateFormat, dateCustom, datePrefix, dateBoxBorder
  ]);

  useEffect(() => {
    setExportMsg(null);
    if (!pdf.bytes) {
      setPreviewBytes(null);
      return;
    }
    let cancelled = false;
    setPreviewBusy(true);
    const timer = window.setTimeout(() => {
      void runStampEngine(pdf.bytes!)
        .then((res) => { if (!cancelled) setPreviewBytes(res.bytes); })
        .catch(() => { if (!cancelled) setPreviewBytes(pdf.bytes); })
        .finally(() => { if (!cancelled) setPreviewBusy(false); });
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pdf.bytes, runStampEngine]);

  useEffect(() => {
    if (!pdf.bytes) {
      setStatusText(`${meta.title} ready — upload a PDF or load the sample document`);
      return;
    }
    setStatusText(`${meta.title}: ${pdf.numPages} page(s) · viewing page ${pdf.pageIndex + 1} · live preview active`);
  }, [pdf.bytes, pdf.numPages, pdf.pageIndex, meta.title, setStatusText]);

  const handleDownload = async () => {
    if (!pdf.bytes) return;
    setBusy(true);
    setExportMsg(null);
    try {
      const res = await runStampEngine(pdf.bytes);
      const base = pdf.fileName.replace(/\.pdf$/i, '') || 'document';
      downloadPdfBytes(res.bytes, `${base}-${meta.suffix}.pdf`);
      setExportMsg(`${res.summary} · ${res.bytes.byteLength.toLocaleString()} B downloaded.`);
    } catch (err) {
      setExportMsg(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PdfUploadBar
        onPickFile={pdf.loadFromFile}
        onLoadSample={() => void pdf.loadSample('general')}
        sampleLabel="Load Sample PDF"
        hasPdf={Boolean(pdf.bytes)}
        fileName={pdf.fileName}
        pageIndex={pdf.pageIndex}
        numPages={pdf.numPages}
        onPageChange={pdf.setPageIndex}
        onDownload={() => void handleDownload()}
        downloadLabel={busy ? 'Stamping…' : 'Download PDF'}
        downloadDisabled={busy}
      />

      {pdf.error && (
        <div className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface text-xs font-bold">{pdf.error}</div>
      )}

      {!pdf.bytes ? (
        <EmptyPdfDropPrompt onPickFile={pdf.loadFromFile} onLoadSample={() => void pdf.loadSample('general')} title={meta.emptyTitle} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[var(--surface)] jk-surface text-xs">
              <span className="font-extrabold uppercase">Live Preview · Page {pdf.pageIndex + 1} / {pdf.numPages}</span>
              <span className="jk-pill bg-[var(--bg-subtle)]">{previewBusy ? 'Rendering…' : 'Synced to PDF bytes'}</span>
            </div>
            <div className="p-4 bg-[var(--bg-subtle)] jk-surface overflow-auto flex justify-center">
              <div data-testid="pdf-stamp-stage" className="relative inline-block border border-[var(--line-strong)] [box-shadow:var(--shadow-md)]">
                <PdfPageCanvas pdfBytes={previewBytes ?? pdf.bytes} pageNumber={pdf.pageIndex + 1} scale={1.15} testId="pdf-stamp-canvas" />
              </div>
            </div>
          </div>

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{meta.title}</span>
            </div>

            {variant === 'watermark' && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="wm-text" className="block text-[11px] font-bold mb-1">Watermark Text</label>
                  <input id="wm-text" type="text" value={wmText} onChange={(e) => setWmText(e.target.value)} placeholder="CONFIDENTIAL" className="jk-input text-xs py-1.5" />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {['CONFIDENTIAL', 'DRAFT', 'DO NOT COPY', 'SAMPLE'].map((preset) => (
                      <button key={preset} type="button" onClick={() => setWmText(preset)} className="px-2 py-0.5 text-[10px] font-bold bg-[var(--bg-subtle)] border border-[var(--line)] rounded cursor-pointer">
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="block text-[11px] font-bold mb-1">Layout</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['diagonal', 'center', 'tiled'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={wmLayout === mode}
                        onClick={() => { setWmLayout(mode); setWmAngle(mode === 'diagonal' ? 45 : mode === 'tiled' ? 35 : 0); }}
                        className={`py-1.5 text-xs font-bold capitalize border border-[var(--line-strong)] rounded cursor-pointer ${wmLayout === mode ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'}`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="wm-opacity" className="block text-[11px] font-bold mb-1">Opacity ({Math.round(wmOpacity * 100)}%)</label>
                    <input id="wm-opacity" type="range" min={0.05} max={1} step={0.05} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} className="w-full" />
                  </div>
                  <div>
                    <label htmlFor="wm-angle" className="block text-[11px] font-bold mb-1">Angle ({wmAngle}°)</label>
                    <input id="wm-angle" type="range" min={-90} max={90} step={5} value={wmAngle} onChange={(e) => setWmAngle(Number(e.target.value))} className="w-full" />
                  </div>
                </div>
                {wmLayout === 'tiled' && (
                  <div>
                    <label htmlFor="wm-gap" className="block text-[11px] font-bold mb-1">Tile Gap ({wmTileGap}pt)</label>
                    <input id="wm-gap" type="range" min={60} max={400} step={10} value={wmTileGap} onChange={(e) => setWmTileGap(Number(e.target.value))} className="w-full" />
                  </div>
                )}
              </div>
            )}

            {variant === 'page-numbers' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="pn-format" className="block text-[11px] font-bold mb-1">Format</label>
                    <select id="pn-format" value={pnFormat} onChange={(e) => setPnFormat(e.target.value as typeof pnFormat)} className="jk-select w-full text-xs">
                      <option value="page-of-total">Page N of Total</option>
                      <option value="n-only">Number Only</option>
                      <option value="n-slash-total">N / Total</option>
                      <option value="custom">Custom Template</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pn-style" className="block text-[11px] font-bold mb-1">Number Style</label>
                    <select id="pn-style" value={pnStyle} onChange={(e) => setPnStyle(e.target.value as typeof pnStyle)} className="jk-select w-full text-xs">
                      <option value="arabic">Arabic (1, 2, 3)</option>
                      <option value="roman-upper">Roman (I, II, III)</option>
                      <option value="roman-lower">Roman (i, ii, iii)</option>
                    </select>
                  </div>
                </div>
                {pnFormat === 'custom' && (
                  <div>
                    <label htmlFor="pn-custom" className="block text-[11px] font-bold mb-1">Custom Template ({'{n}'}, {'{total}'})</label>
                    <input id="pn-custom" type="text" value={pnCustom} onChange={(e) => setPnCustom(e.target.value)} className="jk-input text-xs py-1.5" />
                  </div>
                )}
                <div>
                  <label htmlFor="pn-start" className="block text-[11px] font-bold mb-1">Start Number</label>
                  <input id="pn-start" type="number" min={1} value={pnStart} onChange={(e) => setPnStart(Math.max(1, Number(e.target.value) || 1))} className="jk-input text-xs py-1" />
                </div>
                <PositionGrid value={position} onChange={setPosition} />
              </div>
            )}

            {variant === 'header-footer' && (
              <div className="space-y-2.5">
                <div className="text-[11px] font-mono-jk px-2 py-1 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">
                  Tokens: {'{page}'} {'{total}'} {'{date}'} {'{title}'}
                </div>
                {(['header', 'footer'] as const).map((band) => (
                  <div key={band}>
                    <span className="block text-[11px] font-bold mb-1 capitalize">{band} (Left / Center / Right)</span>
                    <div className="grid grid-cols-3 gap-1">
                      {(['Left', 'Center', 'Right'] as const).map((side) => {
                        const key = `${band}${side}` as keyof typeof hfSlots;
                        return (
                          <input
                            key={key}
                            aria-label={`${band} ${side.toLowerCase()}`}
                            value={hfSlots[key]}
                            onChange={(e) => setHfSlots((s) => ({ ...s, [key]: e.target.value }))}
                            placeholder={side}
                            className="jk-input text-[11px] py-1 px-1.5"
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="hf-title" className="block text-[11px] font-bold mb-1">{'{title}'} Value</label>
                    <input id="hf-title" value={hfTitle} onChange={(e) => setHfTitle(e.target.value)} className="jk-input text-xs py-1" />
                  </div>
                  <div>
                    <label htmlFor="hf-date" className="block text-[11px] font-bold mb-1">{'{date}'} Value</label>
                    <input id="hf-date" value={hfDate} onChange={(e) => setHfDate(e.target.value)} className="jk-input text-xs py-1" />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" checked={hfDivider} onChange={(e) => setHfDivider(e.target.checked)} />
                  <span>Draw header &amp; footer divider lines</span>
                </label>
              </div>
            )}

            {variant === 'bates' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="bates-prefix" className="block text-[11px] font-bold mb-1">Prefix</label>
                    <input id="bates-prefix" value={batesPrefix} onChange={(e) => setBatesPrefix(e.target.value)} className="jk-input text-xs py-1" />
                  </div>
                  <div>
                    <label htmlFor="bates-suffix" className="block text-[11px] font-bold mb-1">Suffix</label>
                    <input id="bates-suffix" value={batesSuffix} onChange={(e) => setBatesSuffix(e.target.value)} className="jk-input text-xs py-1" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="bates-digits" className="block text-[11px] font-bold mb-1">Digits</label>
                    <input id="bates-digits" type="number" min={1} max={10} value={batesDigits} onChange={(e) => setBatesDigits(Math.max(1, Math.min(10, Number(e.target.value) || 4)))} className="jk-input text-xs py-1" />
                  </div>
                  <div>
                    <label htmlFor="bates-start" className="block text-[11px] font-bold mb-1">Start Number</label>
                    <input id="bates-start" type="number" min={0} value={batesStart} onChange={(e) => setBatesStart(Math.max(0, Number(e.target.value) || 0))} className="jk-input text-xs py-1" />
                  </div>
                </div>
                <div data-testid="bates-preview" className="p-2 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded font-mono-jk text-xs">
                  Sequence: <strong>{batesRange.first}</strong> → <strong>{batesRange.last}</strong> ({batesRange.count} pages)
                </div>
                <PositionGrid value={position} onChange={setPosition} />
              </div>
            )}

            {variant === 'add-date' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="date-val" className="block text-[11px] font-bold mb-1">Date</label>
                    <input id="date-val" type="date" value={dateValue} onChange={(e) => setDateValue(e.target.value)} className="jk-input text-xs py-1" />
                  </div>
                  <div>
                    <label htmlFor="date-fmt" className="block text-[11px] font-bold mb-1">Format</label>
                    <select id="date-fmt" value={dateFormat} onChange={(e) => setDateFormat(e.target.value as DateStampFormat)} className="jk-select w-full text-xs">
                      <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                      <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                      <option value="MMM D, YYYY">MMM D, YYYY</option>
                      <option value="ISO">ISO UTC</option>
                      <option value="custom">Custom Text</option>
                    </select>
                  </div>
                </div>
                {dateFormat === 'custom' && (
                  <div>
                    <label htmlFor="date-custom" className="block text-[11px] font-bold mb-1">Custom Date Text</label>
                    <input id="date-custom" value={dateCustom} onChange={(e) => setDateCustom(e.target.value)} placeholder="December 2026" className="jk-input text-xs py-1" />
                  </div>
                )}
                <div>
                  <label htmlFor="date-prefix" className="block text-[11px] font-bold mb-1">Prefix Label</label>
                  <input id="date-prefix" value={datePrefix} onChange={(e) => setDatePrefix(e.target.value)} placeholder="Signed: " className="jk-input text-xs py-1" />
                </div>
                <div data-testid="date-preview" className="p-2 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded font-mono-jk text-xs">
                  Stamp: <strong>{dateStampPreview || '—'}</strong>
                </div>
                <PositionGrid value={position} onChange={setPosition} />
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" checked={dateBoxBorder} onChange={(e) => setDateBoxBorder(e.target.checked)} />
                  <span>Draw border box around date stamp</span>
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--line)]/20">
              <div>
                <label htmlFor="stamp-size" className="block text-[11px] font-bold mb-1">Font Size ({fontSize}pt)</label>
                <input id="stamp-size" type="number" min={variant === 'watermark' ? 10 : 7} max={variant === 'watermark' ? 140 : 36} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value) || meta.defaultSize)} className="jk-input text-xs py-1" />
              </div>
              <div>
                <label htmlFor="stamp-color" className="block text-[11px] font-bold mb-1">Color</label>
                <input id="stamp-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full h-8 border border-[var(--line-strong)] rounded cursor-pointer bg-transparent" />
              </div>
            </div>

            {variant !== 'watermark' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="stamp-mx" className="block text-[11px] font-bold mb-1">Margin X ({marginX}pt)</label>
                  <input id="stamp-mx" type="number" min={8} max={160} value={marginX} onChange={(e) => setMarginX(Number(e.target.value) || 32)} className="jk-input text-xs py-1" />
                </div>
                <div>
                  <label htmlFor="stamp-my" className="block text-[11px] font-bold mb-1">Margin Y ({marginY}pt)</label>
                  <input id="stamp-my" type="number" min={8} max={160} value={marginY} onChange={(e) => setMarginY(Number(e.target.value) || 24)} className="jk-input text-xs py-1" />
                </div>
              </div>
            )}

            {(variant === 'watermark' || variant === 'bates' || variant === 'add-date') && (
              <div>
                <label htmlFor="stamp-range" className="block text-[11px] font-bold mb-1">Page Range (e.g. all, 1, 1-2)</label>
                <input id="stamp-range" type="text" value={pageRange} onChange={(e) => setPageRange(e.target.value)} placeholder="all" className="jk-input text-xs py-1" />
              </div>
            )}

            {(variant === 'page-numbers' || variant === 'header-footer') && (
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={skipFirstPage} onChange={(e) => setSkipFirstPage(e.target.checked)} />
                <span>Skip first page (cover sheet)</span>
              </label>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDownload()}
              className="w-full py-2.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {busy ? 'Applying Stamp…' : 'Download PDF'}
            </button>

            {exportMsg && (
              <div data-testid="pdf-stamp-status" className="p-2.5 bg-[var(--accent-primary)] text-[#111111] border border-[var(--line-strong)] rounded text-xs font-bold">
                {exportMsg}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export const PdfWatermarkTool = (p: Omit<StampToolProps, 'variant'>) => <PdfStampTool variant="watermark" {...p} />;
export const PdfPageNumbersTool = (p: Omit<StampToolProps, 'variant'>) => <PdfStampTool variant="page-numbers" {...p} />;
export const PdfHeaderFooterTool = (p: Omit<StampToolProps, 'variant'>) => <PdfStampTool variant="header-footer" {...p} />;
export const PdfBatesTool = (p: Omit<StampToolProps, 'variant'>) => <PdfStampTool variant="bates" {...p} />;
export const PdfAddDateTool = (p: Omit<StampToolProps, 'variant'>) => <PdfStampTool variant="add-date" {...p} />;
