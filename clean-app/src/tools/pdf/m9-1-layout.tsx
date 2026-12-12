import { useState, type ReactNode } from 'react';
import { BookOpen, Crop, Expand, Grid2x2, Maximize2, ShieldCheck } from 'lucide-react';
import {
  addPdfMargins, computeBookletImposition, createBookletPdf, createNUpPdf,
  cropPdfPages, flattenPdfForms, inspectPdfMetadata, parsePageRange,
  rasterizeFlattenPdf, resizePdfPages, resolvePageSizeDimensions, unitToPoints,
  type PageSizePreset, type PdfMetadataInfo, type PdfUnit
} from '../../engines/pdf-assembly';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  PdfOutputCard, PdfSourceToolbar, deriveOutputName,
  useSinglePdfLoader, type LoadedPdfSession, type PdfOutputState
} from './m9-1-shared';

interface ToolProps {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

const UNITS: PdfUnit[] = ['pt', 'mm', 'in'];
const PAGE_PRESETS: PageSizePreset[] = ['A4', 'Letter', 'Legal', 'A3', 'A5', 'Tabloid', 'Custom'];
const btnStyle = { borderRadius: 'var(--radius-sm)' };
const boxStyle = { border: 'var(--border)', borderRadius: 'var(--radius-sm)' };

function usePdfLayoutTool(
  props: ToolProps,
  opts?: { sampleVariant?: 'standard' | 'with-form'; sampleName?: string }
) {
  const { setStatusText } = useToolShell();
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<PdfOutputState | null>(null);
  const loader = useSinglePdfLoader({
    initialFile: props.initialFile,
    onClearInitialFile: props.onClearInitialFile,
    sampleVariant: opts?.sampleVariant,
    sampleName: opts?.sampleName,
    onLoaded: (loaded) => {
      setOutput(null);
      setStatusText(`Loaded ${loaded.fileName} (${loaded.meta.pageCount} pages)`);
    }
  });

  const runJob = async (
    task: (session: LoadedPdfSession) => Promise<{
      bytes: Uint8Array; suffix: string; summary: (m: PdfMetadataInfo) => string; status: (m: PdfMetadataInfo) => string; pageCount?: number;
    }>,
    fallbackMsg: string
  ) => {
    if (!loader.session) return;
    setBusy(true);
    loader.setError(null);
    try {
      const res = await task(loader.session);
      const meta = await inspectPdfMetadata(res.bytes);
      setOutput({
        fileName: deriveOutputName(loader.session.fileName, res.suffix),
        bytes: res.bytes,
        pageCount: res.pageCount ?? meta.pageCount,
        summary: res.summary(meta)
      });
      setStatusText(res.status(meta));
    } catch (err) {
      loader.setError(err instanceof Error ? err.message : fallbackMsg);
    } finally {
      setBusy(false);
    }
  };

  return { ...loader, busy, output, setOutput, runJob };
}

function LayoutFrame({
  state, sampleLabel, action, children
}: {
  state: ReturnType<typeof usePdfLayoutTool>;
  sampleLabel?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <PdfSourceToolbar
        session={state.session}
        loading={state.loading || state.busy}
        error={state.error}
        sampleLabel={sampleLabel}
        onPickFile={(f) => void state.loadFile(f)}
        onLoadSample={() => void state.loadSample()}
        extraActions={action}
      />
      {state.session && children}
      <PdfOutputCard output={state.output} />
    </div>
  );
}

function PdfBoxEdgesTool({ mode, ...props }: ToolProps & { mode: 'crop' | 'margins' }) {
  const [unit, setUnit] = useState<PdfUnit>('pt');
  const [insets, setInsets] = useState({ top: 36, right: 36, bottom: 36, left: 36 });
  const [pageRange, setPageRange] = useState('all');
  const [syncMediaBox, setSyncMediaBox] = useState(true);
  const [backgroundHex, setBackgroundHex] = useState('#ffffff');
  const state = usePdfLayoutTool(props);

  const isCrop = mode === 'crop';
  const session = state.session;
  const p0 = session?.meta.pages[0];
  const dxPt = unitToPoints(insets.left + insets.right, unit);
  const dyPt = unitToPoints(insets.top + insets.bottom, unit);
  const previewW = p0 ? (isCrop ? Math.max(12, Math.round(p0.width - dxPt)) : Math.round(p0.width + dxPt)) : 0;
  const previewH = p0 ? (isCrop ? Math.max(12, Math.round(p0.height - dyPt)) : Math.round(p0.height + dyPt)) : 0;
  const step = unit === 'in' ? 0.1 : unit === 'mm' ? 2 : 6;

  return (
    <LayoutFrame
      state={state}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy}
            onClick={() => void state.runJob(async (s) => {
              const trimmed = pageRange.trim();
              const pageIndices = trimmed && !/^all$/i.test(trimmed)
                ? parsePageRange(trimmed, s.meta.pageCount, { unique: true }).indices
                : undefined;
              const bytes = isCrop
                ? await cropPdfPages(s.bytes, { ...insets, unit, pageIndices, syncMediaBox })
                : await addPdfMargins(s.bytes, { ...insets, unit, backgroundHex, pageIndices });
              return {
                bytes,
                suffix: isCrop ? 'cropped' : 'margins',
                summary: (m) => m.pages[0] ? `${isCrop ? 'Cropped' : 'Expanded'} to ${Math.round(m.pages[0].width)}×${Math.round(m.pages[0].height)} pt` : 'Updated PDF',
                status: (m) => `${isCrop ? 'Cropped' : 'Added margins to'} ${m.pageCount} page(s)`
              };
            }, 'Page geometry operation failed.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            {isCrop ? <Crop className="w-3.5 h-3.5" aria-hidden="true" /> : <Expand className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{isCrop ? 'Apply Crop' : 'Add Margins'}</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              {UNITS.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`px-2.5 py-1 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${
                    unit === u ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                  }`}
                  style={btnStyle}
                >
                  {u}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-bold">
              <span>Pages:</span>
              <input type="text" value={pageRange} onChange={(e) => setPageRange(e.target.value)} placeholder="all or 1-2" className="jk-input !w-28 !py-1 font-mono-jk" />
            </label>
            {isCrop ? (
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={syncMediaBox} onChange={(e) => setSyncMediaBox(e.target.checked)} className="w-4 h-4 accent-[#111111]" />
                <span>Sync MediaBox</span>
              </label>
            ) : (
              <label className="flex items-center gap-2 text-xs font-bold">
                <span>Fill:</span>
                <input type="color" value={backgroundHex} onChange={(e) => setBackgroundHex(e.target.value)} className="w-8 h-7 border border-[var(--line-strong)] rounded cursor-pointer" />
              </label>
            )}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">Result: {previewW} × {previewH} pt</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
              <label key={side} className="space-y-1 text-xs font-bold capitalize">
                <span>{side} ({unit})</span>
                <input
                  type="number"
                  min={0}
                  step={step}
                  value={insets[side]}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    setInsets((prev) => ({ ...prev, [side]: val }));
                    state.setOutput(null);
                  }}
                  className="jk-input !py-1.5 font-mono-jk"
                />
              </label>
            ))}
          </div>
        </div>
      )}
    </LayoutFrame>
  );
}

export function PdfCropTool(props: ToolProps) {
  return <PdfBoxEdgesTool mode="crop" {...props} />;
}

export function PdfMarginsTool(props: ToolProps) {
  return <PdfBoxEdgesTool mode="margins" {...props} />;
}

export function PdfResizeTool(props: ToolProps) {
  const [preset, setPreset] = useState<PageSizePreset>('A4');
  const [customW, setCustomW] = useState(595);
  const [customH, setCustomH] = useState(842);
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [fit, setFit] = useState<'contain' | 'cover' | 'stretch'>('contain');
  const state = usePdfLayoutTool(props);
  const [dimW, dimH] = resolvePageSizeDimensions(preset, customW, customH);
  const session = state.session;

  return (
    <LayoutFrame
      state={state}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy}
            onClick={() => void state.runJob(async (s) => ({
              bytes: await resizePdfPages(s.bytes, { preset, customWidthPt: customW, customHeightPt: customH, orientation, fit }),
              suffix: preset.toLowerCase(),
              summary: () => `Resized to ${preset} (${fit}, ${orientation})`,
              status: (m) => `Resized ${m.pageCount} pages to ${preset}`
            }), 'Resize failed.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Resize to {preset}</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {PAGE_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => { setPreset(p); state.setOutput(null); }}
                className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
                  preset === p ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                }`}
                style={btnStyle}
              >
                {p}
              </button>
            ))}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">Target: {Math.round(dimW)} × {Math.round(dimH)} pt</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs font-bold">
              <span>Orientation</span>
              <select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="jk-input !py-1.5 font-mono-jk">
                <option value="auto">Auto (match source)</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-bold">
              <span>Fit Mode</span>
              <select value={fit} onChange={(e) => setFit(e.target.value as typeof fit)} className="jk-input !py-1.5 font-mono-jk">
                <option value="contain">Contain (fit inside)</option>
                <option value="cover">Cover (fill page)</option>
                <option value="stretch">Stretch</option>
              </select>
            </label>
            {preset === 'Custom' && (
              <>
                <label className="space-y-1 text-xs font-bold">
                  <span>Width (pt)</span>
                  <input type="number" min={36} value={customW} onChange={(e) => setCustomW(Math.max(36, Number(e.target.value) || 36))} className="jk-input !py-1.5 font-mono-jk" />
                </label>
                <label className="space-y-1 text-xs font-bold">
                  <span>Height (pt)</span>
                  <input type="number" min={36} value={customH} onChange={(e) => setCustomH(Math.max(36, Number(e.target.value) || 36))} className="jk-input !py-1.5 font-mono-jk" />
                </label>
              </>
            )}
          </div>
        </div>
      )}
    </LayoutFrame>
  );
}

export function PdfNUpTool(props: ToolProps) {
  const [nUp, setNUp] = useState<2 | 4 | 6 | 9>(4);
  const [sheetPreset, setSheetPreset] = useState<'A4' | 'Letter'>('Letter');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [marginPt, setMarginPt] = useState(18);
  const [gutterPt, setGutterPt] = useState(10);
  const [drawBorders, setDrawBorders] = useState(true);
  const state = usePdfLayoutTool(props);
  const session = state.session;
  const sheetCount = session ? Math.ceil(session.meta.pageCount / nUp) : 0;

  return (
    <LayoutFrame
      state={state}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy}
            onClick={() => void state.runJob(async (s) => ({
              bytes: await createNUpPdf(s.bytes, { nUp, sheetPreset, orientation, marginPt, gutterPt, drawBorders }),
              suffix: `${nUp}up`,
              summary: (m) => `${nUp}-up grid on ${sheetPreset} (${m.pageCount} sheets)`,
              status: (m) => `Created ${nUp}-up PDF (${m.pageCount} sheets)`
            }), 'N-up layout failed.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Create {nUp}-Up ({sheetCount} sheets)</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {([2, 4, 6, 9] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => { setNUp(n); state.setOutput(null); }}
                className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
                  nUp === n ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                }`}
                style={btnStyle}
              >
                {n}-Up
              </button>
            ))}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">{session.meta.pageCount} pages → {sheetCount} sheet(s)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs font-bold">
              <span>Sheet Size</span>
              <select value={sheetPreset} onChange={(e) => setSheetPreset(e.target.value as 'A4' | 'Letter')} className="jk-input !py-1.5 font-mono-jk">
                <option value="Letter">Letter</option>
                <option value="A4">A4</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-bold">
              <span>Orientation</span>
              <select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="jk-input !py-1.5 font-mono-jk">
                <option value="auto">Auto</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-bold">
              <span>Margin (pt)</span>
              <input type="number" min={0} value={marginPt} onChange={(e) => setMarginPt(Math.max(0, Number(e.target.value) || 0))} className="jk-input !py-1.5 font-mono-jk" />
            </label>
            <label className="space-y-1 text-xs font-bold">
              <span>Gutter (pt)</span>
              <input type="number" min={0} value={gutterPt} onChange={(e) => setGutterPt(Math.max(0, Number(e.target.value) || 0))} className="jk-input !py-1.5 font-mono-jk" />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={drawBorders} onChange={(e) => setDrawBorders(e.target.checked)} className="w-4 h-4 accent-[#111111]" />
            <span>Draw subtle cell borders</span>
          </label>
        </div>
      )}
    </LayoutFrame>
  );
}

export function PdfBookletTool(props: ToolProps) {
  const [sheetPreset, setSheetPreset] = useState<'A4' | 'Letter'>('Letter');
  const [marginPt, setMarginPt] = useState(12);
  const [drawFoldLine, setDrawFoldLine] = useState(true);
  const state = usePdfLayoutTool(props);
  const session = state.session;
  const plan = session ? computeBookletImposition(session.meta.pageCount) : null;

  return (
    <LayoutFrame
      state={state}
      action={
        session && (
          <button
            type="button"
            disabled={state.busy}
            onClick={() => void state.runJob(async (s) => {
              const res = await createBookletPdf(s.bytes, { sheetPreset, marginPt, drawFoldLine });
              return {
                bytes: res.bytes,
                suffix: 'booklet',
                pageCount: res.plan.length,
                summary: () => `Saddle-stitch booklet (${res.plan.length / 2} folded sheet(s), ${res.paddedCount}-page signature)`,
                status: () => `Built booklet (${res.plan.length} printer sides)`
              };
            }, 'Booklet imposition failed.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Generate Booklet PDF</span>
          </button>
        )
      }
    >
      {session && plan && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {(['Letter', 'A4'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSheetPreset(preset)}
                className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
                  sheetPreset === preset ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                }`}
                style={btnStyle}
              >
                {preset} Landscape
              </button>
            ))}
            <label className="flex items-center gap-2 text-xs font-bold">
              <span>Margin (pt):</span>
              <input type="number" min={0} value={marginPt} onChange={(e) => setMarginPt(Math.max(0, Number(e.target.value) || 0))} className="jk-input !w-20 !py-1 font-mono-jk" />
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={drawFoldLine} onChange={(e) => setDrawFoldLine(e.target.checked)} className="w-4 h-4 accent-[#111111]" />
              <span>Fold Line</span>
            </label>
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">{plan.sheetCount} folded sheet(s) · {plan.paddedCount}-page signature</span>
          </div>
          <div data-testid="pdf-booklet-plan" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {plan.sides.map((side) => (
              <div key={`${side.sheet}-${side.side}`} className="p-3 bg-[var(--bg-subtle)] flex items-center justify-between font-mono-jk text-xs" style={boxStyle}>
                <span className="font-extrabold">Sheet {side.sheet} · {side.side}</span>
                <span>[ {side.leftPage ? `P.${side.leftPage}` : 'Blank'} | {side.rightPage ? `P.${side.rightPage}` : 'Blank'} ]</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </LayoutFrame>
  );
}

export function PdfFlattenTool(props: ToolProps) {
  const [mode, setMode] = useState<'forms' | 'rasterize'>('forms');
  const [dpi, setDpi] = useState(150);
  const state = usePdfLayoutTool(props, { sampleVariant: 'with-form', sampleName: 'sample-form.pdf' });
  const session = state.session;

  return (
    <LayoutFrame
      state={state}
      sampleLabel="Load Sample Form PDF"
      action={
        session && (
          <button
            type="button"
            disabled={state.busy}
            onClick={() => void state.runJob(async (s) => {
              if (mode === 'forms') {
                const res = await flattenPdfForms(s.bytes);
                return {
                  bytes: res.bytes,
                  suffix: 'flattened',
                  summary: () => res.hadForms ? `Flattened ${res.flattenedFieldCount} AcroForm field(s)` : 'No interactive AcroForm fields found; saved clean copy',
                  status: () => `Flattened ${res.flattenedFieldCount} form field(s)`
                };
              }
              return {
                bytes: await rasterizeFlattenPdf(s.bytes, { dpi }),
                suffix: 'raster-flat',
                summary: () => `Rasterized all pages at ${dpi} DPI`,
                status: (m) => `Rasterized ${m.pageCount} pages at ${dpi} DPI`
              };
            }, 'Flatten failed.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{mode === 'forms' ? 'Flatten Form Fields' : `Bake at ${dpi} DPI`}</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {([['forms', 'Flatten AcroForm Fields (Vector)'], ['rasterize', 'Full Rasterize Flatten (Image)']] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => { setMode(val); state.setOutput(null); }}
                className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${
                  mode === val ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'
                }`}
                style={btnStyle}
              >
                {label}
              </button>
            ))}
            {mode === 'rasterize' && (
              <label className="flex items-center gap-2 text-xs font-bold ms-2">
                <span>DPI:</span>
                <select value={dpi} onChange={(e) => setDpi(Number(e.target.value) || 150)} className="jk-input !w-24 !py-1 font-mono-jk">
                  <option value={72}>72</option>
                  <option value={150}>150</option>
                  <option value={200}>200</option>
                  <option value={300}>300</option>
                </select>
              </label>
            )}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">Detected Form Fields: {session.meta.formFieldCount}</span>
          </div>
          <p className="font-mono-jk text-xs text-[var(--ink-muted)]">
            {mode === 'forms'
              ? 'Bakes interactive form inputs and widgets into static vector PDF content while keeping text sharp.'
              : 'Renders every page to a flat bitmap image at the chosen DPI so annotations, layers, and vector objects cannot be edited.'}
          </p>
        </div>
      )}
    </LayoutFrame>
  );
}
