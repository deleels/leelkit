import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Circle,
  Eraser,
  Highlighter,
  PenTool,
  Redo2,
  RotateCw,
  Signature,
  Square,
  Trash2,
  Type,
  Undo2
} from 'lucide-react';
import {
  bakePdfAnnotations,
  clamp,
  downloadPdfBytes,
  type PdfAnnotationItem,
  type PdfStudioPageState
} from '../../engines/pdf-editor-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyPdfDropPrompt,
  PdfPageCanvas,
  PdfUploadBar,
  usePdfInput
} from './m9-4-shared';
import { SignaturePadPanel, type SignatureAsset } from './m9-4-signature-pad';
import { tx } from '../../i18n/ui';

/** Screen pixels per PDF point before the page shrinks to fit. */
const PAGE_SCALE = 1.15;

export type EditorToolMode =
  | 'text'
  | 'ink'
  | 'highlight'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'signature';

interface EditorSnapshot {
  items: PdfAnnotationItem[];
  pagePlan: PdfStudioPageState[];
}

export function PdfOverlayStudioTool({
  variant,
  initialFile,
  onClearInitialFile
}: {
  variant: 'editor' | 'studio' | 'annotate' | 'sign';
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const sampleKind = variant === 'sign' ? 'contract' : 'general';
  const pdf = usePdfInput(initialFile, onClearInitialFile, sampleKind);

  const defaultMode: EditorToolMode =
    variant === 'sign' ? 'signature' : variant === 'annotate' ? 'highlight' : 'text';

  const [mode, setMode] = useState<EditorToolMode>(defaultMode);
  const [items, setItems] = useState<PdfAnnotationItem[]>([]);
  const [pagePlan, setPagePlan] = useState<PdfStudioPageState[]>([]);
  const [history, setHistory] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);

  const [color, setColor] = useState(variant === 'annotate' ? '#ffd84d' : '#111111');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [fontSize, setFontSize] = useState(16);
  const [fontFamily, setFontFamily] = useState<'sans' | 'serif' | 'mono'>('sans');
  const [draftText, setDraftText] = useState('Approved locally');
  const [activeSig, setActiveSig] = useState<SignatureAsset | null>(null);
  const [sigWidthFrac, setSigWidthFrac] = useState(0.28);
  const [busy, setBusy] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [pageDims, setPageDims] = useState<{ width: number; height: number }>({
    width: 612,
    height: 792
  });

  const [draftShape, setDraftShape] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const activeInkRef = useRef<Extract<PdfAnnotationItem, { type: 'ink' }> | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!pdf.bytes || pdf.numPages <= 0) {
      setPagePlan([]);
      setItems([]);
      setHistory([]);
      setRedoStack([]);
      return;
    }
    setPagePlan(
      Array.from({ length: pdf.numPages }, (_, idx) => ({
        sourcePageIndex: idx,
        rotationDelta: 0
      }))
    );
    setItems([]);
    setHistory([]);
    setRedoStack([]);
    setExportMessage(null);
  }, [pdf.bytes, pdf.numPages]);

  const effectivePages = pagePlan.length || pdf.numPages;

  useEffect(() => {
    if (!pdf.bytes) {
      setStatusText(tx('Load or generate a sample PDF to annotate, edit, or sign locally'));
      return;
    }
    setStatusText(
      tx('PDF {v1}: {effectivePages} page(s) · {length} annotation(s) · mode: {mode}', { v1: variant.toUpperCase(), effectivePages, length: items.length, mode })
    );
  }, [pdf.bytes, variant, effectivePages, items.length, mode, setStatusText]);

  const commitState = useCallback(
    (nextItems: PdfAnnotationItem[], nextPlan: PdfStudioPageState[] = pagePlan) => {
      setHistory((prev) => [...prev.slice(-29), { items, pagePlan }]);
      setRedoStack([]);
      setItems(nextItems);
      setPagePlan(nextPlan);
      setExportMessage(null);
    },
    [items, pagePlan]
  );

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, { items, pagePlan }]);
    setHistory((h) => h.slice(0, -1));
    setItems(prev.items);
    setPagePlan(prev.pagePlan);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, { items, pagePlan }]);
    setRedoStack((r) => r.slice(0, -1));
    setItems(next.items);
    setPagePlan(next.pagePlan);
  };

  const placeTextAt = (x: number, y: number) => {
    const clean = draftText.trim();
    if (!clean) return;
    const item: PdfAnnotationItem = {
      id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'text',
      pageIndex: pdf.pageIndex,
      x: clamp(x, 0.02, 0.9),
      y: clamp(y, 0.04, 0.95),
      text: clean,
      fontSize,
      color: color === '#ffd84d' ? '#111111' : color,
      fontFamily
    };
    commitState([...items, item]);
  };

  const placeSignatureAt = (x: number, y: number) => {
    if (!activeSig) return;
    const w = clamp(sigWidthFrac, 0.12, 0.65);
    const h = w * 0.32;
    const item: PdfAnnotationItem = {
      id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'signature',
      pageIndex: pdf.pageIndex,
      x: clamp(x - w / 2, 0.02, 0.98 - w),
      y: clamp(y - h / 2, 0.02, 0.98 - h),
      width: w,
      height: h,
      pngBytes: activeSig.pngBytes,
      dataUrl: activeSig.dataUrl,
      label: activeSig.label
    };
    commitState([...items, item]);
  };

  const getNormPt = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1)
    };
  };

  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pdf.bytes) return;
    const pt = getNormPt(e);

    if (mode === 'text') {
      placeTextAt(pt.x, pt.y);
      return;
    }
    if (mode === 'signature') {
      placeSignatureAt(pt.x, pt.y);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    if (mode === 'ink') {
      setHistory((prev) => [...prev.slice(-29), { items, pagePlan }]);
      setRedoStack([]);
      const stroke: Extract<PdfAnnotationItem, { type: 'ink' }> = {
        id: `ink-${Date.now()}`,
        type: 'ink',
        pageIndex: pdf.pageIndex,
        points: [pt],
        color,
        strokeWidth
      };
      activeInkRef.current = stroke;
      setItems((prev) => [...prev, stroke]);
    } else {
      dragStartRef.current = pt;
      setDraftShape({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
    }
  };

  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getNormPt(e);
    if (mode === 'ink' && activeInkRef.current) {
      activeInkRef.current.points.push(pt);
      setItems((prev) => [...prev.slice(0, -1), { ...activeInkRef.current! }]);
      return;
    }
    if (dragStartRef.current) {
      setDraftShape({
        x1: dragStartRef.current.x,
        y1: dragStartRef.current.y,
        x2: pt.x,
        y2: pt.y
      });
    }
  };

  const onStagePointerUp = () => {
    if (mode === 'ink') {
      activeInkRef.current = null;
      return;
    }
    if (!dragStartRef.current || !draftShape) return;
    const x = Math.min(draftShape.x1, draftShape.x2);
    const y = Math.min(draftShape.y1, draftShape.y2);
    const w = Math.abs(draftShape.x2 - draftShape.x1);
    const h = Math.abs(draftShape.y2 - draftShape.y1);
    const dist = Math.hypot(draftShape.x2 - draftShape.x1, draftShape.y2 - draftShape.y1);

    if (mode === 'arrow' && dist >= 0.02) {
      commitState([
        ...items,
        {
          id: `arr-${Date.now()}`,
          type: 'arrow',
          pageIndex: pdf.pageIndex,
          x1: draftShape.x1,
          y1: draftShape.y1,
          x2: draftShape.x2,
          y2: draftShape.y2,
          color,
          strokeWidth
        }
      ]);
    } else if ((mode === 'highlight' || mode === 'rect' || mode === 'circle') && w >= 0.015 && h >= 0.012) {
      const id = `${mode}-${Date.now()}`;
      if (mode === 'highlight') {
        commitState([
          ...items,
          { id, type: 'highlight', pageIndex: pdf.pageIndex, x, y, width: w, height: h, color, opacity: 0.35 }
        ]);
      } else if (mode === 'rect') {
        commitState([
          ...items,
          { id, type: 'rect', pageIndex: pdf.pageIndex, x, y, width: w, height: h, color, strokeWidth }
        ]);
      } else {
        commitState([
          ...items,
          { id, type: 'circle', pageIndex: pdf.pageIndex, x, y, width: w, height: h, color, strokeWidth }
        ]);
      }
    }
    dragStartRef.current = null;
    setDraftShape(null);
  };

  const rotateCurrentPage = () => {
    if (pagePlan.length === 0) return;
    const nextPlan = pagePlan.map((p, idx) =>
      idx === pdf.pageIndex ? { ...p, rotationDelta: (p.rotationDelta + 90) % 360 } : p
    );
    commitState(items, nextPlan);
  };

  const moveCurrentPage = (dir: -1 | 1) => {
    const target = pdf.pageIndex + dir;
    if (target < 0 || target >= pagePlan.length) return;
    const nextPlan = [...pagePlan];
    [nextPlan[pdf.pageIndex], nextPlan[target]] = [nextPlan[target], nextPlan[pdf.pageIndex]];
    const nextItems = items.map((it) => {
      if (it.pageIndex === pdf.pageIndex) return { ...it, pageIndex: target };
      if (it.pageIndex === target) return { ...it, pageIndex: pdf.pageIndex };
      return it;
    });
    commitState(nextItems, nextPlan);
    pdf.setPageIndex(target);
  };

  const deleteCurrentPage = () => {
    if (pagePlan.length <= 1) return;
    const delIdx = pdf.pageIndex;
    const nextPlan = pagePlan.filter((_, idx) => idx !== delIdx);
    const nextItems = items
      .filter((it) => it.pageIndex !== delIdx)
      .map((it) => (it.pageIndex > delIdx ? { ...it, pageIndex: it.pageIndex - 1 } : it));
    commitState(nextItems, nextPlan);
    pdf.setPageIndex(Math.min(delIdx, nextPlan.length - 1));
  };

  const handleExport = async () => {
    if (!pdf.bytes) return;
    setBusy(true);
    setExportMessage(null);
    try {
      const outBytes = await bakePdfAnnotations(pdf.bytes, items, pagePlan);
      const base = pdf.fileName.replace(/\.pdf$/i, '') || 'document';
      const suffix = variant === 'sign' ? 'signed' : variant === 'annotate' ? 'annotated' : 'edited';
      downloadPdfBytes(outBytes, `${base}-${suffix}.pdf`);
      setExportMessage(tx('Exported {v1} bytes with {length} baked item(s).', { v1: outBytes.byteLength.toLocaleString(), length: items.length }));
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : tx('PDF export failed.'));
    } finally {
      setBusy(false);
    }
  };

  const activePageEntry = pagePlan[pdf.pageIndex] ?? { sourcePageIndex: pdf.pageIndex, rotationDelta: 0 };
  const pageItems = items.filter((it) => it.pageIndex === pdf.pageIndex);

  const toolButtons: Array<{ id: EditorToolMode; label: string; icon: typeof Type }> = [
    { id: 'text', label: tx('Text'), icon: Type },
    { id: 'ink', label: tx('Ink'), icon: PenTool },
    { id: 'highlight', label: tx('Highlight'), icon: Highlighter },
    { id: 'rect', label: tx('Rect'), icon: Square },
    { id: 'circle', label: tx('Circle'), icon: Circle },
    { id: 'arrow', label: tx('Arrow'), icon: ArrowUpRight },
    { id: 'signature', label: tx('Sign'), icon: Signature }
  ];

  return (
    <div className="space-y-4">
      <PdfUploadBar
        onPickFile={pdf.loadFromFile}
        hasPdf={Boolean(pdf.bytes)}
        fileName={pdf.fileName}
        pageIndex={pdf.pageIndex}
        numPages={effectivePages}
        onPageChange={pdf.setPageIndex}
        onDownload={() => void handleExport()}
        downloadLabel={busy ? tx('Baking…') : variant === 'sign' ? tx('Download Signed PDF') : tx('Download PDF')}
        downloadDisabled={busy}
        extraActions={
          pdf.bytes ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label={tx('Undo')}
                disabled={history.length === 0}
                onClick={handleUndo}
                className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={tx('Redo')}
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : null
        }
      />

      {!pdf.bytes ? (
        <EmptyPdfDropPrompt
          onPickFile={pdf.loadFromFile}
          onLoadSample={() => void pdf.loadSample(sampleKind)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-4 items-start">
          {/* Left: Toolbar + Interactive Page Stage */}
          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[var(--surface)] jk-surface">
              <div className="flex flex-wrap items-center gap-1.5">
                {toolButtons.map((btn) => {
                  const Icon = btn.icon;
                  const active = mode === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => {
                        setMode(btn.id);
                        if (btn.id === 'highlight' && color === '#111111') setColor('#ffd84d');
                        if (btn.id !== 'highlight' && color === '#ffd84d') setColor('#111111');
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[var(--line-strong)] rounded cursor-pointer ${ active ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-[var(--bg-subtle)]' }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tx(btn.label)}</span>
                    </button>
                  );
                })}
              </div>

              {(variant === 'studio' || variant === 'editor') && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={tx('Rotate')}
                    title={tx('Rotate page 90° CW')}
                    onClick={rotateCurrentPage}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title={tx('Move page earlier')}
                    disabled={pdf.pageIndex <= 0}
                    onClick={() => moveCurrentPage(-1)}
                    className="p-1.5 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer disabled:opacity-40"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={tx('Move page later')}
                    disabled={pdf.pageIndex >= pagePlan.length - 1}
                    onClick={() => moveCurrentPage(1)}
                    className="p-1.5 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer disabled:opacity-40"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={tx('Delete current page')}
                    disabled={pagePlan.length <= 1}
                    onClick={deleteCurrentPage}
                    className="p-1.5 bg-[var(--accent-danger)] text-[var(--ink)] border border-[var(--line-strong)] rounded cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="p-4 bg-[var(--bg-subtle)] jk-surface overflow-auto flex justify-center">
              <div
                data-testid="pdf-editor-stage"
                className="relative inline-block border border-[var(--line-strong)] [box-shadow:var(--shadow-md)] cursor-crosshair touch-none"
                style={{ width: pageDims.width, maxWidth: '100%', containerType: 'inline-size' }}
                onPointerDown={onStagePointerDown}
                onPointerMove={onStagePointerMove}
                onPointerUp={onStagePointerUp}
              >
                <PdfPageCanvas
                  pdfBytes={pdf.bytes}
                  pageNumber={activePageEntry.sourcePageIndex + 1}
                  scale={PAGE_SCALE}
                  rotationDelta={activePageEntry.rotationDelta}
                  onDimensions={setPageDims}
                  testId="pdf-editor-canvas"
                />

                {/* SVG Layer for ink, shapes, highlights, arrows */}
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <defs>
                    <marker
                      id="jk-arrowhead"
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="3"
                      orient="auto"
                    >
                      <polygon points="0 0, 7 3, 0 6" fill="context-stroke" />
                    </marker>
                  </defs>
                  {pageItems.map((it) => {
                    if (it.type === 'ink' && it.points.length > 1) {
                      const d = it.points
                        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 1000} ${p.y * 1000}`)
                        .join(' ');
                      return (
                        <path
                          key={it.id}
                          d={d}
                          fill="none"
                          stroke={it.color}
                          strokeWidth={it.strokeWidth * 1.4}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      );
                    }
                    if (it.type === 'highlight') {
                      return (
                        <rect
                          key={it.id}
                          x={it.x * 1000}
                          y={it.y * 1000}
                          width={it.width * 1000}
                          height={it.height * 1000}
                          fill={it.color}
                          fillOpacity={it.opacity}
                        />
                      );
                    }
                    if (it.type === 'rect') {
                      return (
                        <rect
                          key={it.id}
                          x={it.x * 1000}
                          y={it.y * 1000}
                          width={it.width * 1000}
                          height={it.height * 1000}
                          fill="none"
                          stroke={it.color}
                          strokeWidth={it.strokeWidth * 1.4}
                        />
                      );
                    }
                    if (it.type === 'circle') {
                      return (
                        <ellipse
                          key={it.id}
                          cx={(it.x + it.width / 2) * 1000}
                          cy={(it.y + it.height / 2) * 1000}
                          rx={(it.width / 2) * 1000}
                          ry={(it.height / 2) * 1000}
                          fill="none"
                          stroke={it.color}
                          strokeWidth={it.strokeWidth * 1.4}
                        />
                      );
                    }
                    if (it.type === 'arrow') {
                      return (
                        <line
                          key={it.id}
                          x1={it.x1 * 1000}
                          y1={it.y1 * 1000}
                          x2={it.x2 * 1000}
                          y2={it.y2 * 1000}
                          stroke={it.color}
                          strokeWidth={it.strokeWidth * 1.6}
                          markerEnd="url(#jk-arrowhead)"
                        />
                      );
                    }
                    return null;
                  })}

                  {draftShape && mode === 'arrow' && (
                    <line
                      x1={draftShape.x1 * 1000}
                      y1={draftShape.y1 * 1000}
                      x2={draftShape.x2 * 1000}
                      y2={draftShape.y2 * 1000}
                      stroke={color}
                      strokeWidth={strokeWidth * 1.6}
                      strokeDasharray="6 4"
                    />
                  )}
                  {draftShape && (mode === 'highlight' || mode === 'rect' || mode === 'circle') && (
                    <rect
                      x={Math.min(draftShape.x1, draftShape.x2) * 1000}
                      y={Math.min(draftShape.y1, draftShape.y2) * 1000}
                      width={Math.abs(draftShape.x2 - draftShape.x1) * 1000}
                      height={Math.abs(draftShape.y2 - draftShape.y1) * 1000}
                      fill={mode === 'highlight' ? color : 'none'}
                      fillOpacity={0.35}
                      stroke="#111111"
                      strokeDasharray="6 4"
                      strokeWidth={2}
                    />
                  )}
                </svg>

                {/* Text & Signature overlays */}
                {pageItems.map((it) => {
                  if (it.type === 'text') {
                    return (
                      <div
                        key={it.id}
                        style={{
                          position: 'absolute',
                          left: `${it.x * 100}%`,
                          top: `${it.y * 100}%`,
                          color: it.color,
                          // In points on the page, so it scales with the page on screen.
                          fontSize: `${((it.fontSize * PAGE_SCALE) / pageDims.width) * 100}cqw`,
                          fontFamily:
                            it.fontFamily === 'serif'
                              ? 'Georgia, serif'
                              : it.fontFamily === 'mono'
                                ? 'monospace'
                                : 'sans-serif',
                          fontWeight: 700,
                          lineHeight: 1.15,
                          pointerEvents: 'none',
                          whiteSpace: 'pre-wrap'
                        }}
                      >
                        {it.text}
                      </div>
                    );
                  }
                  if (it.type === 'signature' || it.type === 'image') {
                    return (
                      <img
                        key={it.id}
                        src={it.dataUrl}
                        alt={tx(it.label) || tx('Signature')}
                        style={{
                          position: 'absolute',
                          left: `${it.x * 100}%`,
                          top: `${it.y * 100}%`,
                          width: `${it.width * 100}%`,
                          height: `${it.height * 100}%`,
                          objectFit: 'contain',
                          pointerEvents: 'none'
                        }}
                      />
                    );
                  }
                  return null;
                })}
              </div>
            </div>
          </div>

          {/* Right Inspector Rail */}
          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="editor-color" className="block text-[11px] font-medium mb-1">
                  {tx('Color')}
                </label>
                <input
                  id="editor-color"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-full h-9 border border-[var(--line-strong)] rounded cursor-pointer bg-transparent"
                />
              </div>
              <div>
                <label htmlFor="editor-stroke" className="block text-[11px] font-medium mb-1">
                  {tx('Stroke (')}{strokeWidth}{tx('px)')}
                </label>
                <input
                  id="editor-stroke"
                  type="range"
                  min={1}
                  max={14}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="w-full mt-2"
                />
              </div>
            </div>

            {mode === 'text' && (
              <div className="space-y-2 pt-2 border-t border-[var(--line)]/20">
                <label htmlFor="editor-text-input" className="block text-xs font-semibold">
                  {tx('Text Box Content')}
                </label>
                <input
                  id="editor-text-input"
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={tx('Click PDF page or Add button')}
                  className="jk-input text-xs py-1.5"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="editor-font-size" className="block text-[11px] font-medium mb-1">
                      {tx('Size (')}{fontSize}{tx('pt)')}
                    </label>
                    <input
                      id="editor-font-size"
                      type="number"
                      min={8}
                      max={72}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value) || 16)}
                      className="jk-input text-xs py-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="editor-font-family" className="block text-[11px] font-medium mb-1">
                      {tx('Font')}
                    </label>
                    <select
                      id="editor-font-family"
                      value={fontFamily}
                      onChange={(e) => setFontFamily(e.target.value as 'sans' | 'serif' | 'mono')}
                      className="jk-select w-full text-xs"
                    >
                      <option value="sans">{tx('Helvetica')}</option>
                      <option value="serif">{tx('Times')}</option>
                      <option value="mono">{tx('Courier')}</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => placeTextAt(0.12, 0.22)}
                  className="w-full py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {tx('Add Text Box to Page')}
                </button>
              </div>
            )}

            {mode === 'signature' && (
              <div className="space-y-2 pt-2 border-t border-[var(--line)]/20">
                <SignaturePadPanel
                  activeSignature={activeSig}
                  onCreateSignature={(sig) => setActiveSig(sig)}
                />
                <label className="block text-[11px] font-medium">
                  {tx('Signature Width (')}{Math.round(sigWidthFrac * 100)}{tx('% of page)')}
                </label>
                <input
                  type="range"
                  min={14}
                  max={60}
                  value={Math.round(sigWidthFrac * 100)}
                  onChange={(e) => setSigWidthFrac(Number(e.target.value) / 100)}
                  className="w-full"
                />
                <button
                  type="button"
                  disabled={!activeSig}
                  onClick={() => placeSignatureAt(0.28, 0.62)}
                  className="w-full py-2 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer disabled:opacity-50"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  {tx('Place Signature on Page')} {pdf.pageIndex + 1}
                </button>
              </div>
            )}

            {/* Overlay List */}
            <div className="space-y-1.5 pt-2 border-t border-[var(--line)]/20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  {tx('Annotations (')}{items.length})
                </span>
                {items.length > 0 && (
                  <button
                    type="button"
                    aria-label={tx('Clear All')}
                    title={tx('Clear All')}
                    onClick={() => commitState([])}
                    className="text-[11px] font-medium underline cursor-pointer"
                  >
                    <Eraser className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <div
                data-testid="pdf-editor-items"
                className="max-h-40 overflow-y-auto space-y-1 text-xs"
              >
                {items.length === 0 ? (
                  <p className="text-[var(--ink-muted)]">
                    {tx('Click or drag on the page to add')} {tx(mode as string)} {tx('overlays.')}
                  </p>
                ) : (
                  items.map((it, idx) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between gap-2 px-2 py-1 bg-[var(--bg-subtle)] rounded"
                    >
                      <button
                        type="button"
                        onClick={() => pdf.setPageIndex(it.pageIndex)}
                        className="truncate text-start text-[11px] cursor-pointer"
                      >
                        #{idx + 1} P{it.pageIndex + 1} · {it.type}
                        {it.type === 'text' ? `: ${it.text}` : ''}
                      </button>
                      <button
                        type="button"
                        aria-label={tx('Delete annotation {v1}', { v1: idx + 1 })}
                        onClick={() => commitState(items.filter((x) => x.id !== it.id))}
                        className="p-0.5 hover:text-[var(--danger-text)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExport()}
              className="w-full py-2.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {busy ? tx('Baking PDF…') : tx('Bake & Download PDF')}
            </button>

            {exportMessage && (
              <div
                data-testid="pdf-editor-status"
                className="p-2 bg-[var(--accent-primary)] text-[var(--ink)] border border-[var(--line-strong)] rounded text-xs font-medium"
              >
                {exportMessage}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
