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

interface OrganizerCard {
  uid: string;
  sourceIndex: number | null;
  rotateDelta: number;
}

let lastUid = 0;
const nextUid = () => `card-${++lastUid}`;

const MOST_COPIES = 19;
const smallButton = 'inline-flex items-center justify-center min-w-10 min-h-10 px-2.5 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer disabled:opacity-40';
const smallRadius = { borderRadius: 'var(--radius-sm)' };

function choiceText(picked: number, total: number, unknown: string[]): string {
  const count = picked === 0 ? 'Type page numbers or tap pages to select them.' : `${picked} of ${total} selected.`;
  if (unknown.length > 0) return `${count} Not a page here, so left out: ${unknown.join(', ')}`;
  return picked > 0 && picked === total ? `${count} To delete, leave at least one page.` : count;
}

const turnedCard = (card: OrganizerCard, deg: number) => ({ ...card, rotateDelta: (card.rotateDelta + deg + 360) % 360 });

const copiesOf = (cards: OrganizerCard[], count: number) =>
  Array.from({ length: count }, () => cards.map((card) => ({ ...card, uid: nextUid() }))).flat();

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
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  const { session, loading, error, setError, loadFile, loadSample } = useSinglePdfLoader({
    initialFile,
    onClearInitialFile,
    onLoaded: (loaded) => {
      showAsLoaded(loaded);
      setStatusText(`Loaded ${loaded.meta.pageCount} pages into visual organizer`);
    }
  });

  const showAsLoaded = ({ meta }: LoadedPdfSession) => {
    setCards(meta.pages.map(({ index }) => ({ uid: `page-${index}`, sourceIndex: index, rotateDelta: 0 })));
    pick([]);
    setOutput(null);
  };

  const pick = (uids: string[]) => {
    setPicked(new Set(uids));
    setTyped(null);
  };

  const pickTyped = (text: string) => {
    setPicked(new Set(parsePageRange(text, cards.length).indices.map((pos) => cards[pos].uid)));
    setTyped(text);
  };

  const change = (next: (prev: OrganizerCard[]) => OrganizerCard[]) => {
    setCards(next);
    setTyped(null);
    setOutput(null);
  };

  const isPicked = ({ uid }: OrganizerCard) => picked.has(uid);
  const pickedPositions = cards.flatMap((card, pos) => (isPicked(card) ? [pos] : []));
  const pickedCount = pickedPositions.length;
  const rangeText = typed ?? writePageRange(pickedPositions);
  const unknown = parsePageRange(rangeText, cards.length).invalidTokens;

  const turnPicked = (deg: number) =>
    change((prev) => prev.map((card) => (isPicked(card) ? turnedCard(card, deg) : card)));

  const deletePicked = () => {
    change((prev) => prev.filter((card) => !isPicked(card)));
    pick([]);
  };

  const duplicatePicked = () => change((prev) => {
    if (copyPlace === 'each') return prev.flatMap((card) => (isPicked(card) ? [card, ...copiesOf([card], copies)] : [card]));
    const chosen = prev.filter(isPicked);
    const end = prev.indexOf(chosen[chosen.length - 1]) + 1;
    return [...prev.slice(0, end), ...copiesOf(chosen, copies), ...prev.slice(end)];
  });

  const moveCard = (pos: number, dir: -1 | 1) => change((prev) => {
    const target = pos + dir;
    if (target < 0 || target >= prev.length) return prev;
    const copy = [...prev];
    [copy[pos], copy[target]] = [copy[target], copy[pos]];
    return copy;
  });

  const rotateCard = (uid: string) =>
    change((prev) => prev.map((card) => (card.uid === uid ? turnedCard(card, 90) : card)));

  const duplicateCard = (pos: number) => change((prev) => [...prev.slice(0, pos + 1), ...copiesOf([prev[pos]], 1), ...prev.slice(pos + 1)]);

  const insertBlankAfter = (pos: number) =>
    change((prev) => [...prev.slice(0, pos + 1), { uid: nextUid(), sourceIndex: null, rotateDelta: 0 }, ...prev.slice(pos + 1)]);

  const removeCard = (uid: string) => {
    change((prev) => (prev.length <= 1 ? prev : prev.filter((card) => card.uid !== uid)));
    pick([...picked].filter((other) => other !== uid));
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
        <div className="p-4 jk-surface space-y-4">
          <fieldset disabled={busy} className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-xs font-medium w-full sm:w-auto sm:flex-1">
                <span>Pages</span>
                <input
                  type="text"
                  value={rangeText}
                  onChange={(e) => pickTyped(e.target.value)}
                  placeholder="e.g. 1, 3-40, 45-last"
                  aria-invalid={unknown.length > 0}
                  aria-describedby="organizer-choice"
                  autoCapitalize="off"
                  autoComplete="off"
                  className="jk-input !py-1"
                />
              </label>
              <button type="button" onClick={() => pick(cards.map(({ uid }) => uid))} className={smallButton} style={smallRadius}>
                Select all
              </button>
              <button type="button" onClick={() => pick([])} disabled={pickedCount === 0 && !rangeText} className={smallButton} style={smallRadius}>
                Clear
              </button>
              <p id="organizer-choice" role="status" className={`text-xs flex-1 min-w-40 sm:basis-full ${unknown.length > 0 ? 'text-[var(--danger-text)]' : 'text-[var(--ink-muted)]'}`}>
                {choiceText(pickedCount, cards.length, unknown)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" aria-label="Rotate selected pages left" title="Rotate left" onClick={() => turnPicked(-90)} disabled={pickedCount === 0} className={smallButton} style={smallRadius}>
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Rotate selected pages right" title="Rotate right" onClick={() => turnPicked(90)} disabled={pickedCount === 0} className={smallButton} style={smallRadius}>
                <RotateCw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Rotate selected pages 180°" title="Rotate 180°" onClick={() => turnPicked(180)} disabled={pickedCount === 0} className={smallButton} style={smallRadius}>
                180°
              </button>
              <button type="button" aria-label="Delete selected pages" title="Delete" onClick={deletePicked} disabled={pickedCount === 0 || pickedCount === cards.length} className={`${smallButton} text-[var(--danger-text)]`} style={smallRadius}>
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
              <select aria-label="Where the copies go" value={copyPlace} onChange={(e) => setCopyPlace(e.target.value as 'each' | 'end')} className="jk-input min-w-0 !w-auto !py-1 !pl-2">
                <option value="each">After each page</option>
                <option value="end">After the last</option>
              </select>
              <button type="button" aria-label="Duplicate selected pages" title="Duplicate" onClick={duplicatePicked} disabled={pickedCount === 0} className={smallButton} style={smallRadius}>
                <CopyPlus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </fieldset>

          <div data-testid="pdf-organizer-grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {cards.map((card, pos) => (
              <div
                key={card.uid}
                draggable
                onDragStart={() => setDragPos(pos)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragPos === null || dragPos === pos) return;
                  change((prev) => {
                    const copy = [...prev];
                    const [moved] = copy.splice(dragPos, 1);
                    copy.splice(pos, 0, moved);
                    return copy;
                  });
                  setDragPos(null);
                }}
                className={`p-2.5 space-y-2 cursor-grab ${isPicked(card) ? 'bg-[var(--accent-soft)]' : 'bg-[var(--bg-subtle)]'}`}
                style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)', contentVisibility: 'auto', containIntrinsicSize: 'auto 260px' }}
              >
                <label className="relative block cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label={`Select card ${pos + 1}`}
                    checked={isPicked(card)}
                    onChange={(e) => pick(e.target.checked ? [...picked, card.uid] : [...picked].filter((uid) => uid !== card.uid))}
                    className="absolute top-1.5 left-1.5 z-10 w-5 h-5 cursor-pointer"
                  />
                  {card.sourceIndex !== null ? (
                    <PdfPageThumbPreview
                      thumb={session.thumbnails[card.sourceIndex]}
                      pageNumber={card.sourceIndex + 1}
                      rotation={card.rotateDelta}
                      badge={`#${pos + 1}${card.rotateDelta ? ` · ${card.rotateDelta}°` : ''}`}
                    />
                  ) : (
                    <div
                      className="aspect-[3/4] w-full bg-white border-2 border-dashed border-[var(--line-strong)] flex items-center justify-center text-xs font-medium text-[var(--ink-muted)]"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      BLANK #{pos + 1}{card.rotateDelta ? ` · ${card.rotateDelta}°` : ''}
                    </div>
                  )}
                </label>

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
                    onClick={() => rotateCard(card.uid)}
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
                    className="p-1 bg-[var(--surface)] text-[var(--danger-text)] jk-tactile-sm cursor-pointer disabled:opacity-40"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
