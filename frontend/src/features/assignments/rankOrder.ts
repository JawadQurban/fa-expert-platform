import { useState } from 'react';

/**
 * Drag-to-rank for a pool decision (AS-Pool, AS-Slot-Awaiting, P-395).
 *
 * The rows' order IS the preference order: an accepted member's rank is their
 * place among the accepted rows. Three ways to move a row, all equal:
 *
 * - **drag** the ⋮⋮ handle (native pointer events — mouse, pen and touch);
 * - **«أعلى» / «أسفل»** buttons — the single-pointer and keyboard path that
 *   WCAG 2.5.7 requires for any drag;
 * - every move is said in a polite live region («… الآن في الموضع n من m»).
 *
 * What is sent to the API is unchanged: `preferenceOrder` is the approved ids,
 * read from this order.
 */

/** The attribute a drag reads to find the row under the pointer. */
export const RANK_ROW_ATTRIBUTE = 'data-rank-id';

/** `order` with `id` moved to `toIndex` (clamped). */
export function moveItem(order: readonly string[], id: string, toIndex: number): string[] {
  const from = order.indexOf(id);
  if (from < 0) {
    return [...order];
  }
  const target = Math.max(0, Math.min(order.length - 1, toIndex));
  const next = order.filter((candidate) => candidate !== id);
  next.splice(target, 0, id);
  return next;
}

export interface RankOrderLabels {
  readonly moveUp: string;
  readonly moveDown: string;
  readonly moveUpLabel: (name: string) => string;
  readonly moveDownLabel: (name: string) => string;
  readonly movedTo: (name: string, position: number, total: number) => string;
}

/**
 * The working order of a pool's rows. It follows the served pool: a new set
 * of ids starts again from the served order.
 */
export function useRankOrder(ids: readonly string[]) {
  const key = ids.join('|');
  const [state, setState] = useState<{ key: string; order: readonly string[] }>({
    key,
    order: ids,
  });
  const [announcement, setAnnouncement] = useState('');
  const order = state.key === key ? state.order : ids;

  /** Moves `id`, and returns the new order so the caller can say where it landed. */
  const moveTo = (id: string, toIndex: number): readonly string[] => {
    const next = moveItem(order, id, toIndex);
    setState({ key, order: next });
    return next;
  };

  return {
    order,
    moveTo,
    announcement,
    announce: setAnnouncement,
    reset: () => setState({ key, order: ids }),
  };
}
