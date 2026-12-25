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
} from './pages-shared';
import { tx } from '../../i18n/ui';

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
      setStatusText(tx('Loaded {fileName} ({pageCount} pages)', { fileName: loaded.fileName, pageCount: loaded.meta.pageCount }));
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
    <div className="space-y-4">
      <PdfSourceToolbar
        session={state.session}
        loading={state.loading || state.busy}
        error={state.error}
        sampleLabel={tx(sampleLabel)}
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
                summary: (m) => m.pages[0] ? `${isCrop ? tx('Cropped') : tx('Expanded')} to ${Math.round(m.pages[0].width)}×${Math.round(m.pages[0].height)} pt` : tx('Updated PDF'),
                status: (m) => `${isCrop ? tx('Cropped') : tx('Added margins to')} ${m.pageCount} page(s)`
              };
            }, tx('Page geometry operation failed.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            {isCrop ? <Crop className="w-3.5 h-3.5" aria-hidden="true" /> : <Expand className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{isCrop ? tx('Apply Crop') : tx('Add Margins')}</span>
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
                  className={` px-2.5 py-1 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${ unit === u ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
                  style={btnStyle}
                >
                  {u}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-medium">
              <span>{tx('Pages:')}</span>
              <input type="text" value={pageRange} onChange={(e) => setPageRange(e.target.value)} placeholder={tx('all or 1-2')} className="jk-input !w-28 !py-1" />
            </label>
            {isCrop ? (
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input type="checkbox" checked={syncMediaBox} onChange={(e) => setSyncMediaBox(e.target.checked)} className="w-4 h-4 accent-[var(--accent)]" />
                <span>{tx('Sync MediaBox')}</span>
              </label>
            ) : (
              <label className="flex items-center gap-2 text-xs font-medium">
                <span>{tx('Fill:')}</span>
                <input type="color" value={backgroundHex} onChange={(e) => setBackgroundHex(e.target.value)} className="w-8 h-7 border border-[var(--line-strong)] rounded cursor-pointer" />
              </label>
            )}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">{tx('Result:')} {previewW} × {previewH} {tx('pt')}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
              <label key={side} className="space-y-1 text-xs font-medium capitalize">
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
                  className="jk-input !py-1.5"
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
              summary: () => tx('Resized to {preset} ({fit}, {orientation})', { preset, fit, orientation }),
              status: (m) => tx('Resized {pageCount} pages to {preset}', { pageCount: m.pageCount, preset })
            }), tx('Resize failed.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Resize to')} {tx(preset as string)}</span>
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
                className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${ preset === p ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
                style={btnStyle}
              >
                {p}
              </button>
            ))}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">{tx('Target:')} {Math.round(dimW)} × {Math.round(dimH)} {tx('pt')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs font-medium">
              <span>{tx('Orientation')}</span>
              <select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="jk-input !py-1.5">
                <option value="auto">{tx('Auto (match source)')}</option>
                <option value="portrait">{tx('Portrait')}</option>
                <option value="landscape">{tx('Landscape')}</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>{tx('Fit Mode')}</span>
              <select value={fit} onChange={(e) => setFit(e.target.value as typeof fit)} className="jk-input !py-1.5">
                <option value="contain">{tx('Contain (fit inside)')}</option>
                <option value="cover">{tx('Cover (fill page)')}</option>
                <option value="stretch">{tx('Stretch')}</option>
              </select>
            </label>
            {preset === 'Custom' && (
              <>
                <label className="space-y-1 text-xs font-medium">
                  <span>{tx('Width (pt)')}</span>
                  <input type="number" min={36} value={customW} onChange={(e) => setCustomW(Math.max(36, Number(e.target.value) || 36))} className="jk-input !py-1.5" />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  <span>{tx('Height (pt)')}</span>
                  <input type="number" min={36} value={customH} onChange={(e) => setCustomH(Math.max(36, Number(e.target.value) || 36))} className="jk-input !py-1.5" />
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
              summary: (m) => tx('{nUp}-up grid on {sheetPreset} ({pageCount} sheets)', { nUp, sheetPreset, pageCount: m.pageCount }),
              status: (m) => tx('Created {nUp}-up PDF ({pageCount} sheets)', { nUp, pageCount: m.pageCount })
            }), tx('N-up layout failed.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Create')} {nUp}{tx('-Up (')}{sheetCount} {tx('sheets)')}</span>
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
                className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${ nUp === n ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
                style={btnStyle}
              >
                {n}{tx('-Up')}
              </button>
            ))}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">{session.meta.pageCount} {tx('pages →')} {sheetCount} {tx('sheet(s)')}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs font-medium">
              <span>{tx('Sheet Size')}</span>
              <select value={sheetPreset} onChange={(e) => setSheetPreset(e.target.value as 'A4' | 'Letter')} className="jk-input !py-1.5">
                <option value="Letter">{tx('Letter')}</option>
                <option value="A4">A4</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>{tx('Orientation')}</span>
              <select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="jk-input !py-1.5">
                <option value="auto">{tx('Auto')}</option>
                <option value="portrait">{tx('Portrait')}</option>
                <option value="landscape">{tx('Landscape')}</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>{tx('Margin (pt)')}</span>
              <input type="number" min={0} value={marginPt} onChange={(e) => setMarginPt(Math.max(0, Number(e.target.value) || 0))} className="jk-input !py-1.5" />
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>{tx('Gutter (pt)')}</span>
              <input type="number" min={0} value={gutterPt} onChange={(e) => setGutterPt(Math.max(0, Number(e.target.value) || 0))} className="jk-input !py-1.5" />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input type="checkbox" checked={drawBorders} onChange={(e) => setDrawBorders(e.target.checked)} className="w-4 h-4 accent-[var(--accent)]" />
            <span>{tx('Draw subtle cell borders')}</span>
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
                summary: () => tx('Saddle-stitch booklet ({v1} folded sheet(s), {paddedCount}-page signature)', { v1: res.plan.length / 2, paddedCount: res.paddedCount }),
                status: () => tx('Built booklet ({length} printer sides)', { length: res.plan.length })
              };
            }, tx('Booklet imposition failed.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Generate Booklet PDF')}</span>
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
                className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${ sheetPreset === preset ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
                style={btnStyle}
              >
                {tx(preset as string)} {tx('Landscape')}
              </button>
            ))}
            <label className="flex items-center gap-2 text-xs font-medium">
              <span>{tx('Margin (pt):')}</span>
              <input type="number" min={0} value={marginPt} onChange={(e) => setMarginPt(Math.max(0, Number(e.target.value) || 0))} className="jk-input !w-20 !py-1" />
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={drawFoldLine} onChange={(e) => setDrawFoldLine(e.target.checked)} className="w-4 h-4 accent-[var(--accent)]" />
              <span>{tx('Fold Line')}</span>
            </label>
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">{plan.sheetCount} {tx('folded sheet(s) ·')} {plan.paddedCount}{tx('-page signature')}</span>
          </div>
          <div data-testid="pdf-booklet-plan" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {plan.sides.map((side) => (
              <div key={`${side.sheet}-${side.side}`} className="p-3 bg-[var(--bg-subtle)] flex items-center justify-between text-xs" style={boxStyle}>
                <span className="font-semibold">{tx('Sheet')} {side.sheet} · {side.side}</span>
                <span>[ {side.leftPage ? `P.${side.leftPage}` : tx('Blank')} | {side.rightPage ? `P.${side.rightPage}` : tx('Blank')} ]</span>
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
      sampleLabel={tx('Load Sample Form PDF')}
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
                  summary: () => res.hadForms ? tx('Flattened {flattenedFieldCount} AcroForm field(s)', { flattenedFieldCount: res.flattenedFieldCount }) : tx('No interactive AcroForm fields found; saved clean copy'),
                  status: () => tx('Flattened {flattenedFieldCount} form field(s)', { flattenedFieldCount: res.flattenedFieldCount })
                };
              }
              return {
                bytes: await rasterizeFlattenPdf(s.bytes, { dpi }),
                suffix: 'raster-flat',
                summary: () => tx('Rasterized all pages at {dpi} DPI', { dpi }),
                status: (m) => tx('Rasterized {pageCount} pages at {dpi} DPI', { pageCount: m.pageCount, dpi })
              };
            }, tx('Flatten failed.'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={btnStyle}
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{mode === 'forms' ? tx('Flatten Form Fields') : tx('Bake at {dpi} DPI', { dpi })}</span>
          </button>
        )
      }
    >
      {session && (
        <div className="p-4 jk-surface space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {([['forms', tx('Flatten AcroForm Fields (Vector)')], ['rasterize', tx('Full Rasterize Flatten (Image)')]] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => { setMode(val); state.setOutput(null); }}
                className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${ mode === val ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--surface)]' }`}
                style={btnStyle}
              >
                {tx(label)}
              </button>
            ))}
            {mode === 'rasterize' && (
              <label className="flex items-center gap-2 text-xs font-medium ms-2">
                <span>{tx('DPI:')}</span>
                <select value={dpi} onChange={(e) => setDpi(Number(e.target.value) || 150)} className="jk-input !w-24 !py-1">
                  <option value={72}>72</option>
                  <option value={150}>150</option>
                  <option value={200}>200</option>
                  <option value={300}>300</option>
                </select>
              </label>
            )}
            <span className="jk-pill bg-[var(--bg-subtle)] ms-auto">{tx('Detected Form Fields:')} {session.meta.formFieldCount}</span>
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            {mode === 'forms'
              ? tx('Bakes interactive form inputs and widgets into static vector PDF content while keeping text sharp.')
              : tx('Renders every page to a flat bitmap image at the chosen DPI so annotations, layers, and vector objects cannot be edited.')}
          </p>
        </div>
      )}
    </LayoutFrame>
  );
}
