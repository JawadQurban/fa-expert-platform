import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '@ds/primitives';
import { RANK_ROW_ATTRIBUTE, type RankOrderLabels } from './rankOrder';
import styles from './RankMoveControls.module.css';

/* Drag-to-rank's controls — the order logic and its rules are in `rankOrder.ts`. */

/** The polite live region that says where a moved row landed. */
export function RankAnnouncer({ message }: { readonly message: string }) {
  return (
    <p role="status" aria-live="polite" className="fads-visually-hidden">
      {message}
    </p>
  );
}

/**
 * One row's move controls: the drag handle and the up / down buttons.
 * The row itself carries `data-rank-id` so a drag can find what it is over.
 */
export function RankMoveControls({
  id,
  name,
  index,
  total,
  labels,
  onMove,
  onMoved,
}: {
  readonly id: string;
  readonly name: string;
  readonly index: number;
  readonly total: number;
  readonly labels: RankOrderLabels;
  /**
   * Move `id` to `toIndex`. `announce` — a finished move (a button press)
   * rather than one step of a drag still under way.
   */
  readonly onMove: (id: string, toIndex: number, announce: boolean) => void;
  /** A drag finished — announce where the row is now. */
  readonly onMoved: (id: string) => void;
}) {
  const dragging = useRef(false);

  const onPointerDown = (event: ReactPointerEvent<HTMLSpanElement>) => {
    dragging.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!dragging.current || typeof document.elementFromPoint !== 'function') {
      return;
    }
    const over = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest(`[${RANK_ROW_ATTRIBUTE}]`);
    const list = over?.parentElement;
    if (over == null || list == null) {
      return;
    }
    const overId = over.getAttribute(RANK_ROW_ATTRIBUTE);
    if (overId == null || overId === id) {
      return;
    }
    const rows = Array.from(list.querySelectorAll(`:scope > [${RANK_ROW_ATTRIBUTE}]`));
    onMove(id, rows.indexOf(over), false);
  };

  const endDrag = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!dragging.current) {
      return;
    }
    dragging.current = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    onMoved(id);
  };

  return (
    <div className={styles.controls}>
      {/* Pointer-only; the buttons beside it are the equal alternative. */}
      <span
        className={styles.handle}
        aria-hidden="true"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        ⋮⋮
      </span>
      <div className={styles.buttons}>
        <Button
          variant="tertiary"
          size="sm"
          aria-label={labels.moveUpLabel(name)}
          disabled={index === 0}
          onClick={() => onMove(id, index - 1, true)}
        >
          {labels.moveUp}
        </Button>
        <Button
          variant="tertiary"
          size="sm"
          aria-label={labels.moveDownLabel(name)}
          disabled={index === total - 1}
          onClick={() => onMove(id, index + 1, true)}
        >
          {labels.moveDown}
        </Button>
      </div>
    </div>
  );
}
