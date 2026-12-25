import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  CopyPlus,
  Layers,
  RotateCcw,
  RotateCw,
  Save,
  Trash2,
  Undo2
} from 'lucide-react';
import {
  inspectPdfMetadata,
  organizePdfPages,
  parsePageRange,
  reorderPdfPages,
  writePageRange
} from '../../engines/pdf-assembly';
import { OrganizerCardView, type CardActions, type OrganizerCard } from './organizer-card';
import { useFileState } from '../../state/picked-file';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  PdfOutputCard,
  PdfPageThumbPreview,
  PdfSourceToolbar,
  deriveOutputName,
  useSinglePdfLoader,
  type LoadedPdfSession,
  type PdfOutputState
} from './pages-shared';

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
  const [busy, setBusy] = useFileState(false);
  const [output, setOutput] = useFileState<PdfOutputState | null>(null);

  const { session, loading, error, setError, loadFile, loadSample } = useSinglePdfLoader({
    initialFile,
    onClearInitialFile,
    onLoaded: (loaded) => {
      setOrder(loaded.meta.pages.map((p) => p.index));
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
      const isShown = setOutput({
        fileName: deriveOutputName(session.fileName, 'reordered'),
        bytes,
        pageCount: meta.pageCount,
        summary: `Reordered sequence: [${order.map((i) => i + 1).join(', ')}]`
      });
      if (isShown) setStatusText(`Saved reordered PDF (${meta.pageCount} pages)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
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
              className="px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Reverse All
            </button>
            <button
              type="button"
              onClick={() => setOrder(session.meta.pages.map((p) => p.index))}
              className="px-3 py-1.5 text-[0.8125rem] font-medium bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Reset Order
            </button>
            <span className="text-xs text-[var(--ink-muted)] ms-auto">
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
                  <span className="text-xs font-medium">Orig p.{srcIdx + 1}</span>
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

let lastUid = 0;
const nextUid = () => `card-${++lastUid}`;

const MOST_COPIES = 19;
const FIRST_SCREEN = 12;
const smallButton = 'inline-flex items-center justify-center min-w-10 min-h-10 px-2.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer disabled:opacity-40';
const smallRadius = { borderRadius: 'var(--radius-sm)' };

function choiceText(picked: number, total: number, typed: string): string {
  const { invalidTokens, pastEnd } = parsePageRange(typed, total);
  const parts = [picked === 0 && !typed ? 'Type page numbers or tap pages to select them.' : `${picked} of ${total} selected.`];
  if (pastEnd) parts.push(`This file has ${total} ${total === 1 ? 'page' : 'pages'}.`);
  if (invalidTokens.length > 0) parts.push(`Not a page here, so left out: ${invalidTokens.join(', ')}`);
  if (parts.length === 1 && picked === total) parts.push('To delete, leave at least one page.');
  return parts.join(' ');
}

const turnedCard = (card: OrganizerCard, deg: number) => ({ ...card, rotateDelta: (card.rotateDelta + deg + 360) % 360 });

const copiesOf = (cards: OrganizerCard[], count: number) =>
  Array.from({ length: count }, () => cards.map((card) => ({ ...card, uid: nextUid() }))).flat();

const withAfter = (cards: OrganizerCard[], pos: number, added: OrganizerCard[]) =>
  [...cards.slice(0, pos + 1), ...added, ...cards.slice(pos + 1)];

function moved(cards: OrganizerCard[], from: number, to: number): OrganizerCard[] {
  if (from === to || to < 0 || to >= cards.length) return cards;
  const next = [...cards];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

function useCardsNear(grid: RefObject<HTMLDivElement | null>, cards: OrganizerCard[]): ReadonlySet<string> {
  const [near, setNear] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!grid.current) return;
    const observer = new IntersectionObserver((entries) => {
      const uids = entries.filter((entry) => entry.isIntersecting).map(({ target }) => (target as HTMLElement).dataset.uid!);
      setNear((prev) => (uids.every((uid) => prev.has(uid)) ? prev : new Set([...prev, ...uids])));
    }, { rootMargin: '1000px' });
    for (const child of grid.current.children) observer.observe(child);
    return () => observer.disconnect();
  }, [grid, cards]);
  return near;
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
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [typed, setTyped] = useState<string | null>(null);
  const [copies, setCopies] = useState(1);
  const [copyPlace, setCopyPlace] = useState<'each' | 'end'>('each');
  const [busy, setBusy] = useFileState(false);
  const [output, setOutput] = useFileState<PdfOutputState | null>(null);
  const dragged = useRef<number | null>(null);
  const edits = useRef(0);
  const grid = useRef<HTMLDivElement>(null);
  const selectAll = useRef<HTMLButtonElement>(null);
  const near = useCardsNear(grid, cards);

  const change = useCallback((next: (prev: OrganizerCard[]) => OrganizerCard[]) => {
    edits.current++;
    setCards(next);
    setTyped(null);
    setOutput(null);
  }, [setOutput]);

  const pick = (uids: string[]) => {
    setPicked(new Set(uids));
    setTyped(null);
  };

  const showAsLoaded = ({ meta }: LoadedPdfSession) => {
    change(() => meta.pages.map(({ index }) => ({ uid: `page-${index}`, sourceIndex: index, rotateDelta: 0 })));
    pick([]);
  };

  const { session, loading, error, setError, loadFile, loadSample } = useSinglePdfLoader({
    initialFile,
    onClearInitialFile,
    onLoaded: (loaded) => {
      showAsLoaded(loaded);
      setStatusText(`Loaded ${loaded.meta.pageCount} pages into visual organizer`);
    }
  });

  const pickTyped = (text: string) => {
    setPicked(new Set(parsePageRange(text, cards.length).indices.map((pos) => cards[pos].uid)));
    setTyped(text);
  };

  const isPicked = ({ uid }: OrganizerCard) => picked.has(uid);
  const pickedPositions = cards.flatMap((card, pos) => (isPicked(card) ? [pos] : []));
  const pickedCount = pickedPositions.length;
  const isAllPicked = pickedCount === cards.length;
  const rangeText = typed ?? writePageRange(pickedPositions);
  const isTypedWrong = parsePageRange(rangeText, cards.length).invalidTokens.length > 0;

  const turnPicked = (deg: number) =>
    change((prev) => prev.map((card) => (isPicked(card) ? turnedCard(card, deg) : card)));

  const deletePicked = () => {
    change((prev) => prev.filter((card) => !isPicked(card)));
    pick([]);
    selectAll.current?.focus();
  };

  const duplicatePicked = () => change((prev) => {
    if (copyPlace === 'each') return prev.flatMap((card) => (isPicked(card) ? [card, ...copiesOf([card], copies)] : [card]));
    const chosen = prev.filter(isPicked);
    return withAfter(prev, prev.indexOf(chosen[chosen.length - 1]), copiesOf(chosen, copies));
  });

  const actions = useMemo<CardActions>(() => ({
    toggle: (uid) => {
      setPicked((prev) => new Set(prev.has(uid) ? [...prev].filter((other) => other !== uid) : [...prev, uid]));
      setTyped(null);
    },
    move: (pos, dir) => change((prev) => moved(prev, pos, pos + dir)),
    rotate: (uid) => change((prev) => prev.map((card) => (card.uid === uid ? turnedCard(card, 90) : card))),
    duplicate: (pos) => change((prev) => withAfter(prev, pos, copiesOf([prev[pos]], 1))),
    insertBlank: (pos) => change((prev) => withAfter(prev, pos, [{ uid: nextUid(), sourceIndex: null, rotateDelta: 0 }])),
    remove: (pos) => {
      flushSync(() => change((prev) => (prev.length <= 1 ? prev : prev.filter((_, at) => at !== pos))));
      const left = grid.current?.children;
      const next = left?.[Math.min(pos, left.length - 1)].querySelector<HTMLButtonElement>('[data-delete]:enabled');
      (next ?? selectAll.current)?.focus();
    },
    drag: (pos) => { dragged.current = pos; },
    drop: (pos) => {
      const from = dragged.current;
      dragged.current = null;
      if (from !== null) change((prev) => moved(prev, from, pos));
    }
  }), [change]);

  const saveOrganized = async () => {
    if (!session || cards.length === 0) return;
    const started = edits.current;
    setBusy(true);
    setError(null);
    try {
      const bytes = await organizePdfPages(
        session.bytes,
        cards.map((c) => ({ sourceIndex: c.sourceIndex, rotateDelta: c.rotateDelta }))
      );
      if (edits.current !== started) return;
      const isShown = setOutput({
        fileName: deriveOutputName(session.fileName, 'organized'),
        bytes,
        pageCount: cards.length,
        summary: `Organized ${cards.length} page(s)`
      });
      if (isShown) setStatusText(`Saved organized PDF (${cards.length} pages)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save organized PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Organized PDF ({cards.length})</span>
            </button>
          )
        }
      />

      <PdfOutputCard output={output} />

      {session && (
        <div inert={busy} className="p-4 jk-surface space-y-4">
          <fieldset disabled={busy} className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-xs font-medium w-full sm:w-auto sm:flex-1">
                <span>Pages</span>
                <input
                  type="text"
                  value={rangeText}
                  onChange={(e) => pickTyped(e.target.value)}
                  placeholder="e.g. 1, 3-40, 45-last"
                  aria-invalid={isTypedWrong}
                  aria-describedby="organizer-choice"
                  autoCapitalize="off"
                  autoComplete="off"
                  className="jk-input !py-1"
                />
              </label>
              <button ref={selectAll} type="button" onClick={() => pick(isAllPicked ? [] : cards.map(({ uid }) => uid))} className={smallButton} style={smallRadius}>
                {isAllPicked ? 'Clear' : 'Select all'}
              </button>
              <p id="organizer-choice" role="status" className={`text-xs flex-1 min-w-40 sm:basis-full ${isTypedWrong ? 'text-[var(--danger-text)]' : 'text-[var(--ink-muted)]'}`}>
                {choiceText(pickedCount, cards.length, rangeText)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" aria-label="Rotate selected pages left" title="Rotate left" onClick={() => turnPicked(-90)} disabled={pickedCount === 0} className={smallButton} style={smallRadius}>
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Rotate selected pages right" title="Rotate right" onClick={() => turnPicked(90)} disabled={pickedCount === 0} className={smallButton} style={smallRadius}>
                <RotateCw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Delete selected pages" title="Delete" onClick={deletePicked} disabled={pickedCount === 0 || isAllPicked} className={`${smallButton} text-[var(--danger-text)]`} style={smallRadius}>
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Undo all changes" title="Undo all changes" onClick={() => showAsLoaded(session)} className={smallButton} style={smallRadius}>
                <Undo2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium">
              <label className="flex items-center gap-2">
                <span>Copies</span>
                <input
                  type="number"
                  min={1}
                  max={MOST_COPIES}
                  value={copies}
                  onChange={(e) => setCopies(Math.max(1, Math.min(MOST_COPIES, Math.floor(Number(e.target.value)) || 1)))}
                  className="jk-input !w-14 !py-1"
                />
              </label>
              {pickedCount > 1 && (
                <select aria-label="Where the copies go" value={copyPlace} onChange={(e) => setCopyPlace(e.target.value as 'each' | 'end')} className="jk-input min-w-0 !w-auto !py-1 !pl-2">
                  <option value="each">After each page</option>
                  <option value="end">After the last</option>
                </select>
              )}
              <button type="button" aria-label="Duplicate selected pages" title="Duplicate" onClick={duplicatePicked} disabled={pickedCount === 0} className={smallButton} style={smallRadius}>
                <CopyPlus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </fieldset>

          <div ref={grid} data-testid="pdf-organizer-grid" className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 ${busy ? 'opacity-50' : ''}`}>
            {cards.map((card, pos) => (
              <OrganizerCardView
                key={card.uid}
                card={card}
                pos={pos}
                isLast={pos === cards.length - 1}
                isPicked={isPicked(card)}
                isNear={pos < FIRST_SCREEN || near.has(card.uid)}
                thumb={card.sourceIndex === null ? undefined : session.thumbnails[card.sourceIndex]}
                actions={actions}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
