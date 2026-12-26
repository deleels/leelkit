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
  type PdfAnnotationItem,
  type PdfStudioPageState
} from '../../engines/pdf-editor-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyPdfDropPrompt,
  PdfPageCanvas,
  PdfUploadBar,
  RefusedPdfAlert,
  type DrawnPage,
  type ExportedPdf,
  useOnePointer,
  usePageOnScreen,
  usePdfInput
} from './edit-shared';
import { SignaturePadPanel, type SignatureAsset } from './signature-pad';
import { useJob } from '../../state/job';
import { useOfferResult } from '../../state/tool-result';
import { saveFile } from '../../state/save-file';

const PAGE_SCALE = 1.15;

export type EditorToolMode =
  | 'text'
  | 'ink'
  | 'highlight'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'signature';

interface Drawing {
  mode: EditorToolMode;
  seen: DrawnPage;
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeWidth: number;
}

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
  const { busy, result: exported, error: exportProblem, run } = useJob<ExportedPdf>(pdf.bytes, [items, pagePlan]);
  useOfferResult(exported?.bytes, exported?.name ?? '', 'application/pdf');
  const exportMessage = exported?.summary ?? exportProblem;
  const activePageEntry = pagePlan[pdf.pageIndex] ?? { sourcePageIndex: pdf.pageIndex, rotationDelta: 0 };
  const screen = usePageOnScreen(pdf.bytes, activePageEntry.sourcePageIndex + 1, activePageEntry.rotationDelta);
  const planOf = ({ pageNumber }: DrawnPage) => pagePlan.findIndex(({ sourcePageIndex }) => sourcePageIndex === pageNumber - 1);
  const pageToDrawOn = (seen: DrawnPage | null) => {
    if (!seen?.bytes || seen.bytes !== pdf.bytes) return null;
    const index = planOf(seen);
    return pagePlan[index]?.rotationDelta === seen.rotation ? index : null;
  };

  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const pointer = useOnePointer();
  const latestDrawing = useRef<Drawing | null>(null);
  const draw = (next: Drawing | null) => {
    latestDrawing.current = next;
    setDrawing(next);
  };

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
  }, [pdf.bytes, pdf.numPages]);

  const effectivePages = pagePlan.length || pdf.numPages;

  useEffect(() => {
    if (!pdf.bytes) {
      setStatusText('Load or generate a sample PDF to annotate, edit, or sign locally');
      return;
    }
    setStatusText(
      `PDF ${variant.toUpperCase()}: ${effectivePages} page(s) · ${items.length} annotation(s) · mode: ${mode}`
    );
  }, [pdf.bytes, variant, effectivePages, items.length, mode, setStatusText]);

  const commitState = useCallback(
    (nextItems: PdfAnnotationItem[], nextPlan: PdfStudioPageState[] = pagePlan) => {
      setHistory((prev) => [...prev.slice(-29), { items, pagePlan }]);
      setRedoStack([]);
      setItems(nextItems);
      setPagePlan(nextPlan);
    },
    [items, pagePlan]
  );

  const restore = (snapshot: EditorSnapshot) => {
    setItems(snapshot.items);
    setPagePlan(snapshot.pagePlan);
    pdf.setPageIndex(Math.min(pdf.pageIndex, snapshot.pagePlan.length - 1));
  };

  const stopDrawing = () => {
    draw(null);
    pointer.free();
    screen.release();
  };

  const handleUndo = () => {
    if (drawing) {
      stopDrawing();
      return;
    }
    if (history.length === 0) return;
    setRedoStack((r) => [...r, { items, pagePlan }]);
    setHistory((h) => h.slice(0, -1));
    restore(history[history.length - 1]);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    setHistory((h) => [...h, { items, pagePlan }]);
    setRedoStack((r) => r.slice(0, -1));
    restore(redoStack[redoStack.length - 1]);
  };

  const placeTextAt = (pageIndex: number, x: number, y: number) => {
    const clean = draftText.trim();
    if (!clean) return;
    const item: PdfAnnotationItem = {
      id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'text',
      pageIndex,
      x: clamp(x, 0.02, 0.9),
      y: clamp(y, 0.04, 0.95),
      text: clean,
      fontSize,
      color: color === '#ffd84d' ? '#111111' : color,
      fontFamily
    };
    commitState([...items, item]);
  };

  const placeSignatureAt = (pageIndex: number, x: number, y: number) => {
    if (!activeSig) return;
    const w = clamp(sigWidthFrac, 0.12, 0.65);
    const h = w * 0.32;
    const item: PdfAnnotationItem = {
      id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'signature',
      pageIndex,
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
    const seen = screen.look();
    const pageIndex = pageToDrawOn(seen);
    if (!seen || pageIndex === null) return;
    const pt = getNormPt(e);

    if (mode === 'text') {
      placeTextAt(pageIndex, pt.x, pt.y);
      return;
    }
    if (mode === 'signature') {
      placeSignatureAt(pageIndex, pt.x, pt.y);
      return;
    }

    if (!pointer.take(e)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    screen.hold();
    draw({ mode, seen, points: [pt], color, strokeWidth });
  };

  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = latestDrawing.current;
    if (!now || !pointer.isDrawing(e)) return;
    const pt = getNormPt(e);
    draw({ ...now, points: now.mode === 'ink' ? [...now.points, pt] : [now.points[0], pt] });
  };

  const onStagePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.isDrawing(e)) stopDrawing();
  };

  const onStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const done = latestDrawing.current;
    if (!done || !pointer.isDrawing(e)) return;
    stopDrawing();
    const pageIndex = pageToDrawOn(done.seen);
    if (pageIndex === null || done.points.length < 2) return;
    const { mode: type, points, color, strokeWidth } = done;
    const id = `${type}-${Date.now()}`;
    if (type === 'ink') {
      commitState([...items, { id, type, pageIndex, points, color, strokeWidth }]);
      return;
    }
    const [{ x: x1, y: y1 }, { x: x2, y: y2 }] = [points[0], points[points.length - 1]];
    if (type === 'arrow') {
      if (Math.hypot(x2 - x1, y2 - y1) >= 0.02) commitState([...items, { id, type, pageIndex, x1, y1, x2, y2, color, strokeWidth }]);
      return;
    }
    const box = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
    if (box.width < 0.015 || box.height < 0.012) return;
    if (type === 'highlight') commitState([...items, { id, type, pageIndex, ...box, color, opacity: 0.35 }]);
    else if (type === 'rect' || type === 'circle') commitState([...items, { id, type, pageIndex, ...box, color, strokeWidth }]);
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

  const handleExport = () => {
    const { bytes: source, fileName } = pdf;
    if (!source) return;
    void run(async () => {
      const bytes = await bakePdfAnnotations(source, items, pagePlan);
      const suffix = variant === 'sign' ? 'signed' : variant === 'annotate' ? 'annotated' : 'edited';
      return {
        bytes,
        name: `${fileName.replace(/\.pdf$/i, '') || 'document'}-${suffix}.pdf`,
        summary: `Exported ${bytes.byteLength.toLocaleString()} bytes with ${items.length} baked item(s).`
      };
    }, ({ bytes, name }) => saveFile(bytes, name));
  };

  const pageOnScreen = planOf(screen.page);
  const draft = drawing && drawing.seen.bytes === pdf.bytes ? drawing : null;
  const [draftStart, draftEnd] = draft ? [draft.points[0], draft.points[draft.points.length - 1]] : [];
  const inkPath = (points: Drawing['points']) => points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 1000} ${p.y * 1000}`).join(' ');
  const pageItems = items.filter((it) => it.pageIndex === pageOnScreen);

  const toolButtons: Array<{ id: EditorToolMode; label: string; icon: typeof Type }> = [
    { id: 'text', label: 'Text', icon: Type },
    { id: 'ink', label: 'Ink', icon: PenTool },
    { id: 'highlight', label: 'Highlight', icon: Highlighter },
    { id: 'rect', label: 'Rect', icon: Square },
    { id: 'circle', label: 'Circle', icon: Circle },
    { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
    { id: 'signature', label: 'Sign', icon: Signature }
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
        onDownload={() => handleExport()}
        downloadLabel={busy ? 'Baking…' : variant === 'sign' ? 'Download Signed PDF' : 'Download PDF'}
        downloadDisabled={busy}
        extraActions={
          pdf.bytes ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Undo"
                disabled={history.length === 0 && !drawing}
                onClick={handleUndo}
                className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Redo"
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

      <RefusedPdfAlert pdf={pdf} />

      {!pdf.bytes ? (
        <EmptyPdfDropPrompt
          onPickFile={pdf.loadFromFile}
          onLoadSample={() => void pdf.loadSample(sampleKind)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-4 items-start">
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
                      <span>{btn.label}</span>
                    </button>
                  );
                })}
              </div>

              {(variant === 'studio' || variant === 'editor') && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Rotate"
                    title="Rotate page 90° CW"
                    onClick={rotateCurrentPage}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Move page earlier"
                    disabled={pdf.pageIndex <= 0}
                    onClick={() => moveCurrentPage(-1)}
                    className="p-1.5 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer disabled:opacity-40"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Move page later"
                    disabled={pdf.pageIndex >= pagePlan.length - 1}
                    onClick={() => moveCurrentPage(1)}
                    className="p-1.5 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded cursor-pointer disabled:opacity-40"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete current page"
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
                style={{ width: screen.size.width, maxWidth: '100%', containerType: 'inline-size' }}
                onPointerDown={onStagePointerDown}
                onPointerMove={onStagePointerMove}
                onPointerUp={onStagePointerUp}
                onPointerCancel={onStagePointerCancel}
                onLostPointerCapture={onStagePointerCancel}
              >
                <PdfPageCanvas
                  pdfBytes={pdf.bytes}
                  scale={PAGE_SCALE}
                  {...screen.canvas}
                  testId="pdf-editor-canvas"
                />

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
                      return (
                        <path
                          key={it.id}
                          d={inkPath(it.points)}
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

                  {draft?.mode === 'ink' && (
                    <path
                      d={inkPath(draft.points)}
                      fill="none"
                      stroke={draft.color}
                      strokeWidth={draft.strokeWidth * 1.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {draft?.mode === 'arrow' && draftStart && draftEnd && (
                    <line
                      x1={draftStart.x * 1000}
                      y1={draftStart.y * 1000}
                      x2={draftEnd.x * 1000}
                      y2={draftEnd.y * 1000}
                      stroke={draft.color}
                      strokeWidth={draft.strokeWidth * 1.6}
                      strokeDasharray="6 4"
                    />
                  )}
                  {draft && draft.mode !== 'ink' && draft.mode !== 'arrow' && draftStart && draftEnd && (
                    <rect
                      x={Math.min(draftStart.x, draftEnd.x) * 1000}
                      y={Math.min(draftStart.y, draftEnd.y) * 1000}
                      width={Math.abs(draftEnd.x - draftStart.x) * 1000}
                      height={Math.abs(draftEnd.y - draftStart.y) * 1000}
                      fill={draft.mode === 'highlight' ? draft.color : 'none'}
                      fillOpacity={0.35}
                      stroke="#111111"
                      strokeDasharray="6 4"
                      strokeWidth={2}
                    />
                  )}
                </svg>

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
                          fontSize: `${((it.fontSize * PAGE_SCALE) / screen.size.width) * 100}cqw`,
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
                        alt={it.label || 'Signature'}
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

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="editor-color" className="block text-[11px] font-medium mb-1">
                  Color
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
                  Stroke ({strokeWidth}px)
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
                  Text Box Content
                </label>
                <input
                  id="editor-text-input"
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder="Click PDF page or Add button"
                  className="jk-input text-xs py-1.5"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="editor-font-size" className="block text-[11px] font-medium mb-1">
                      Size ({fontSize}pt)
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
                      Font
                    </label>
                    <select
                      id="editor-font-family"
                      value={fontFamily}
                      onChange={(e) => setFontFamily(e.target.value as 'sans' | 'serif' | 'mono')}
                      className="jk-select w-full text-xs"
                    >
                      <option value="sans">Helvetica</option>
                      <option value="serif">Times</option>
                      <option value="mono">Courier</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!screen.isCurrent}
                  onClick={() => placeTextAt(pdf.pageIndex, 0.12, 0.22)}
                  className="w-full py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer disabled:opacity-50"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  Add Text Box to Page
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
                  Signature Width ({Math.round(sigWidthFrac * 100)}% of page)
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
                  disabled={!activeSig || !screen.isCurrent}
                  onClick={() => placeSignatureAt(pdf.pageIndex, 0.28, 0.62)}
                  className="w-full py-2 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer disabled:opacity-50"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  Place Signature on Page {pdf.pageIndex + 1}
                </button>
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-[var(--line)]/20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  Annotations ({items.length})
                </span>
                {items.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear All"
                    title="Clear All"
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
                    Click or drag on the page to add {mode} overlays.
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
                        aria-label={`Delete annotation ${idx + 1}`}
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
              onClick={() => handleExport()}
              className="w-full py-2.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {busy ? 'Baking PDF…' : 'Bake & Download PDF'}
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
