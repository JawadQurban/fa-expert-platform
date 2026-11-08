import type { ReactNode } from 'react';
import type { IconName } from '@ds/primitives';
import { IconTile } from './IconTile';
import styles from './NoteList.module.css';

export interface Note {
  readonly id: string;
  readonly icon: IconName;
  readonly text: ReactNode;
  /** A note that asks for verification or warns of a gap. */
  readonly warn?: boolean;
}

/**
 * The explanatory notes above an administrative console — where a rule comes
 * from, what is not defined yet — as a grid of icon-led tiles (redesign
 * `.v2-admnotes`). Used by both the access and the notifications areas, so it
 * lives here rather than twice in feature CSS.
 *
 * `columns` is the widest the grid goes; it falls to one column on a phone.
 */
export function NoteList({
  notes,
  columns = notes.length >= 3 ? 3 : notes.length === 2 ? 2 : 1,
  label,
}: {
  readonly notes: readonly Note[];
  readonly columns?: 1 | 2 | 3;
  /** Names the list when the page has more than one. */
  readonly label?: string;
}) {
  if (notes.length === 0) {
    return null;
  }

  return (
    <ul className={styles.notes} data-columns={columns} aria-label={label}>
      {notes.map((note) => (
        <li key={note.id} className={styles.note} data-warn={note.warn || undefined}>
          <IconTile icon={note.icon} tone={note.warn ? 'warning' : 'primary'} />
          <span>{note.text}</span>
        </li>
      ))}
    </ul>
  );
}
