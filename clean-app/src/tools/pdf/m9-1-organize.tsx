import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CopyPlus,
  FilePlus,
  Layers,
  RotateCcw,
  RotateCw,
  Save,
  Trash2
} from 'lucide-react';
import {
  inspectPdfMetadata,
  organizePdfPages,
  reorderPdfPages,
  rotatePdfPages
} from '../../engines/pdf-assembly';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  PdfOutputCard,
  PdfPageThumbPreview,
  PdfSourceToolbar,
  deriveOutputName,
  useSinglePdfLoader,
  type PdfOutputState
} from './m9-1-shared';

export function PdfRotateTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [deltas, setDeltas] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  const { session, loading, error, setError, loadFile, loadSample } = useSinglePdfLoader({
    initialFile,
    onClearInitialFile,
    onLoaded: (loaded) => {
      setDeltas({});
      setOutput(null);
      setStatusText(`Loaded ${loaded.fileName} (${loaded.meta.pageCount} pages)`);
    }
  });

  const rotateAll = (deg: number) => {
    if (!session) return;
    setDeltas((prev) => {
      const next: Record<number, number> = { ...prev };
      for (let i = 0; i < session.meta.pageCount; i++) {
        next[i] = (((next[i] ?? 0) + deg) % 360 + 360) % 360;
      }
      return next;
    });
    setOutput(null);
  };

  const rotateOne = (idx: number, deg: number) => {
    setDeltas((prev) => ({
      ...prev,
      [idx]: (((prev[idx] ?? 0) + deg) % 360 + 360) % 360
    }));
    setOutput(null);
  };

  const applyRotation = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await rotatePdfPages(session.bytes, deltas);
      const meta = await inspectPdfMetadata(bytes);
      setOutput({
        fileName: deriveOutputName(session.fileName, 'rotated'),
        bytes,
        pageCount: meta.pageCount,
        summary: 'Applied page rotations'
      });
      setStatusText(`Saved rotated PDF (${meta.pageCount} pages)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rotation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <PdfSourceToolbar
        session={session}
        loading={loading || busy}
        error={error}
        onPickFile={(f) => void loadFile(f)}
        onLoadSample={() => void loadSample()}
        extraActions={
          session && (
            <button
              type="button"
              onClick={() => void applyRotation()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Rotated PDF</span>
            </button>
          )
        }
      />

      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => rotateAll(-90)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rotate All -90°</span>
            </button>
            <button
              type="button"
              onClick={() => rotateAll(90)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rotate All +90°</span>
            </button>
            <button
              type="button"
              onClick={() => rotateAll(180)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <span>Rotate All 180°</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDeltas({});
                setOutput(null);
              }}
              className="px-3 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Reset
            </button>
          </div>

          <div data-testid="pdf-rotate-grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {session.meta.pages.map((p) => {
              const delta = deltas[p.index] ?? 0;
              return (
                <div
                  key={p.pageNumber}
                  className="p-2.5 bg-[var(--bg-subtle)] space-y-2"
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  <PdfPageThumbPreview
                    thumb={session.thumbnails[p.index]}
                    pageNumber={p.pageNumber}
                    rotation={delta}
                    badge={delta !== 0 ? `+${delta}°` : undefined}
                  />
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-jk text-xs font-bold">Page {p.pageNumber}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Rotate page ${p.pageNumber} left`}
                        onClick={() => rotateOne(p.index, -90)}
                        className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                        style={{ borderRadius: 'var(--radius-sm)' }}
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Rotate page ${p.pageNumber} right`}
                        onClick={() => rotateOne(p.index, 90)}
                        className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                        style={{ borderRadius: 'var(--radius-sm)' }}
                      >
                        <RotateCw className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <PdfOutputCard output={output} />
    </div>
  );
}

export function PdfReorderTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [order, setOrder] = useState<number[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  const { session, loading, error, setError, loadFile, loadSample } = useSinglePdfLoader({
    initialFile,
    onClearInitialFile,
    onLoaded: (loaded) => {
      setOrder(loaded.meta.pages.map((p) => p.index));
      setOutput(null);
      setStatusText(`Loaded ${loaded.meta.pageCount} pages ready to reorder`);
    }
  });

  const move = (pos: number, dir: -1 | 1) => {
    setOrder((prev) => {
      const target = pos + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[pos], copy[target]] = [copy[target], copy[pos]];
      return copy;
    });
    setOutput(null);
  };

  const applyReorder = async () => {
    if (!session || order.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await reorderPdfPages(session.bytes, order);
      const meta = await inspectPdfMetadata(bytes);
      setOutput({
        fileName: deriveOutputName(session.fileName, 'reordered'),
        bytes,
        pageCount: meta.pageCount,
        summary: `Reordered sequence: [${order.map((i) => i + 1).join(', ')}]`
      });
      setStatusText(`Saved reordered PDF (${meta.pageCount} pages)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <PdfSourceToolbar
        session={session}
        loading={loading || busy}
        error={error}
        onPickFile={(f) => void loadFile(f)}
        onLoadSample={() => void loadSample()}
        extraActions={
          session && (
            <button
              type="button"
              onClick={() => void applyReorder()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Reordered PDF</span>
            </button>
          )
        }
      />

      {session && (
        <div className="p-4 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOrder((prev) => [...prev].reverse())}
              className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Reverse All
            </button>
            <button
              type="button"
              onClick={() => setOrder(session.meta.pages.map((p) => p.index))}
              className="px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Reset Order
            </button>
            <span className="font-mono-jk text-xs text-[var(--ink-muted)] ms-auto">
              Sequence: {order.map((i) => i + 1).join(' → ')}
            </span>
          </div>

          <div data-testid="pdf-reorder-grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {order.map((srcIdx, pos) => (
              <div
                key={`${srcIdx}-${pos}`}
                draggable
                onDragStart={() => setDragIdx(pos)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx === null || dragIdx === pos) return;
                  setOrder((prev) => {
                    const copy = [...prev];
                    const [moved] = copy.splice(dragIdx, 1);
                    copy.splice(pos, 0, moved);
                    return copy;
                  });
                  setDragIdx(null);
                  setOutput(null);
                }}
                className="p-2.5 bg-[var(--bg-subtle)] space-y-2 cursor-grab"
                style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
              >
                <PdfPageThumbPreview
                  thumb={session.thumbnails[srcIdx]}
                  pageNumber={srcIdx + 1}
                  badge={`#${pos + 1}`}
                />
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono-jk text-xs font-bold">Orig p.{srcIdx + 1}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Move position ${pos + 1} earlier`}
                      onClick={() => move(pos, -1)}
                      disabled={pos === 0}
                      className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move position ${pos + 1} later`}
                      onClick={() => move(pos, 1)}
                      disabled={pos === order.length - 1}
                      className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <PdfOutputCard output={output} />
    </div>
  );
}

interface OrganizerCard {
  uid: string;
  sourceIndex: number | null;
  rotateDelta: number;
}

export function PdfOrganizerTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [cards, setCards] = useState<OrganizerCard[]>([]);
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  const { session, loading, error, setError, loadFile, loadSample } = useSinglePdfLoader({
    initialFile,
    onClearInitialFile,
    onLoaded: (loaded) => {
      setCards(
        loaded.meta.pages.map((p) => ({
          uid: `orig-${p.index}`,
          sourceIndex: p.index,
          rotateDelta: 0
        }))
      );
      setOutput(null);
      setStatusText(`Loaded ${loaded.meta.pageCount} pages into visual organizer`);
    }
  });

  const moveCard = (pos: number, dir: -1 | 1) => {
    setCards((prev) => {
      const target = pos + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[pos], copy[target]] = [copy[target], copy[pos]];
      return copy;
    });
    setOutput(null);
  };

  const rotateCard = (uid: string, deg: number) => {
    setCards((prev) =>
      prev.map((c) =>
        c.uid === uid ? { ...c, rotateDelta: (((c.rotateDelta + deg) % 360) + 360) % 360 } : c
      )
    );
    setOutput(null);
  };

  const duplicateCard = (pos: number) => {
    setCards((prev) => {
      const target = prev[pos];
      const copy = [...prev];
      copy.splice(pos + 1, 0, {
        ...target,
        uid: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      });
      return copy;
    });
    setOutput(null);
  };

  const insertBlankAfter = (pos: number) => {
    setCards((prev) => {
      const copy = [...prev];
      copy.splice(pos + 1, 0, {
        uid: `blank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceIndex: null,
        rotateDelta: 0
      });
      return copy;
    });
    setOutput(null);
  };

  const removeCard = (uid: string) => {
    setCards((prev) => (prev.length <= 1 ? prev : prev.filter((c) => c.uid !== uid)));
    setOutput(null);
  };

  const saveOrganized = async () => {
    if (!session || cards.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await organizePdfPages(
        session.bytes,
        cards.map((c) => ({ sourceIndex: c.sourceIndex, rotateDelta: c.rotateDelta }))
      );
      const meta = await inspectPdfMetadata(bytes);
      setOutput({
        fileName: deriveOutputName(session.fileName, 'organized'),
        bytes,
        pageCount: meta.pageCount,
        summary: `Organized ${cards.length} page(s)`
      });
      setStatusText(`Saved organized PDF (${meta.pageCount} pages)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save organized PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <PdfSourceToolbar
        session={session}
        loading={loading || busy}
        error={error}
        onPickFile={(f) => void loadFile(f)}
        onLoadSample={() => void loadSample()}
        extraActions={
          session && (
            <button
              type="button"
              onClick={() => void saveOrganized()}
              disabled={busy || cards.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Organized PDF ({cards.length})</span>
            </button>
          )
        }
      />

      {session && (
        <div data-testid="pdf-organizer-grid" className="p-4 jk-surface grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {cards.map((card, pos) => (
            <div
              key={card.uid}
              draggable
              onDragStart={() => setDragPos(pos)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragPos === null || dragPos === pos) return;
                setCards((prev) => {
                  const copy = [...prev];
                  const [moved] = copy.splice(dragPos, 1);
                  copy.splice(pos, 0, moved);
                  return copy;
                });
                setDragPos(null);
                setOutput(null);
              }}
              className="p-2.5 bg-[var(--bg-subtle)] space-y-2 cursor-grab"
              style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
            >
              {card.sourceIndex !== null ? (
                <PdfPageThumbPreview
                  thumb={session.thumbnails[card.sourceIndex]}
                  pageNumber={card.sourceIndex + 1}
                  rotation={card.rotateDelta}
                  badge={`#${pos + 1}${card.rotateDelta ? ` · ${card.rotateDelta}°` : ''}`}
                />
              ) : (
                <div
                  className="aspect-[3/4] w-full bg-white border-2 border-dashed border-[var(--line-strong)] flex items-center justify-center font-mono-jk text-xs font-bold text-[#4a4740]"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  BLANK #{pos + 1}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-1">
                <button
                  type="button"
                  aria-label={`Move card ${pos + 1} left`}
                  onClick={() => moveCard(pos, -1)}
                  disabled={pos === 0}
                  className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Move card ${pos + 1} right`}
                  onClick={() => moveCard(pos, 1)}
                  disabled={pos === cards.length - 1}
                  className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Rotate card ${pos + 1} right`}
                  onClick={() => rotateCard(card.uid, 90)}
                  className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <RotateCw className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Duplicate card ${pos + 1}`}
                  onClick={() => duplicateCard(pos)}
                  className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <CopyPlus className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Insert blank after card ${pos + 1}`}
                  onClick={() => insertBlankAfter(pos)}
                  className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <FilePlus className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete card ${pos + 1}`}
                  onClick={() => removeCard(card.uid)}
                  disabled={cards.length <= 1}
                  className="p-1 bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-40"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <PdfOutputCard output={output} />
    </div>
  );
}
