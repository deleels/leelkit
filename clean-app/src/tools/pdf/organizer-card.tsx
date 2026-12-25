import { memo } from 'react';
import { ArrowLeft, ArrowRight, CopyPlus, FilePlus, RotateCw, Trash2 } from 'lucide-react';
import type { PdfThumbnailItem } from '../../engines/pdf-assembly';
import { PdfPageThumbPreview } from './pages-shared';

export interface OrganizerCard {
  uid: string;
  sourceIndex: number | null;
  rotateDelta: number;
}

export interface CardActions {
  toggle: (uid: string) => void;
  move: (pos: number, dir: -1 | 1) => void;
  rotate: (uid: string) => void;
  duplicate: (pos: number) => void;
  insertBlank: (pos: number) => void;
  remove: (pos: number) => void;
  drag: (pos: number) => void;
  drop: (pos: number) => void;
}

const buttonClass = 'p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40';
const small = { borderRadius: 'var(--radius-sm)' };

export const OrganizerCardView = memo(function OrganizerCardView({ card, pos, isLast, isPicked, isNear, thumb, actions }: {
  card: OrganizerCard;
  pos: number;
  isLast: boolean;
  isPicked: boolean;
  isNear: boolean;
  thumb?: PdfThumbnailItem;
  actions: CardActions;
}) {
  const turn = card.rotateDelta ? ` · ${card.rotateDelta}°` : '';
  return (
    <div
      data-uid={card.uid}
      role={isNear ? undefined : 'img'}
      aria-label={isNear ? undefined : `Page ${pos + 1}`}
      draggable
      onDragStart={() => actions.drag(pos)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={() => actions.drop(pos)}
      className={`p-2.5 space-y-2 cursor-grab ${isPicked ? 'bg-[var(--accent-soft)]' : 'bg-[var(--bg-subtle)]'}`}
      style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)', minHeight: isNear ? undefined : 250 }}
    >
      {isNear && (
        <>
          <label className="relative block cursor-pointer">
            <input
              type="checkbox"
              aria-label={`Select card ${pos + 1}`}
              checked={isPicked}
              onChange={() => actions.toggle(card.uid)}
              className="absolute top-1.5 left-1.5 z-10 w-5 h-5 cursor-pointer"
            />
            {card.sourceIndex !== null ? (
              <PdfPageThumbPreview thumb={thumb} pageNumber={card.sourceIndex + 1} rotation={card.rotateDelta} badge={`#${pos + 1}${turn}`} />
            ) : (
              <div
                className="aspect-[3/4] w-full bg-white border-2 border-dashed border-[var(--line-strong)] flex items-center justify-center text-xs font-medium text-[var(--ink-muted)]"
                style={small}
              >
                BLANK #{pos + 1}{turn}
              </div>
            )}
          </label>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <button type="button" aria-label={`Move card ${pos + 1} left`} onClick={() => actions.move(pos, -1)} disabled={pos === 0} className={buttonClass} style={small}>
              <ArrowLeft className="w-3 h-3" aria-hidden="true" />
            </button>
            <button type="button" aria-label={`Move card ${pos + 1} right`} onClick={() => actions.move(pos, 1)} disabled={isLast} className={buttonClass} style={small}>
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
            <button type="button" aria-label={`Rotate card ${pos + 1} right`} onClick={() => actions.rotate(card.uid)} className={buttonClass} style={small}>
              <RotateCw className="w-3 h-3" aria-hidden="true" />
            </button>
            <button type="button" aria-label={`Duplicate card ${pos + 1}`} onClick={() => actions.duplicate(pos)} className={buttonClass} style={small}>
              <CopyPlus className="w-3 h-3" aria-hidden="true" />
            </button>
            <button type="button" aria-label={`Insert blank after card ${pos + 1}`} onClick={() => actions.insertBlank(pos)} className={buttonClass} style={small}>
              <FilePlus className="w-3 h-3" aria-hidden="true" />
            </button>
            <button type="button" data-delete aria-label={`Delete card ${pos + 1}`} onClick={() => actions.remove(pos)} disabled={pos === 0 && isLast} className={`${buttonClass} text-[var(--danger-text)]`} style={small}>
              <Trash2 className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
});
