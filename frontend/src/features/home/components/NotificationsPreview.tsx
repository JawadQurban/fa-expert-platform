import { Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import type { HomeContent } from '../home.content';
import type { HomeNotificationDto } from '../home.types';
import styles from './NotificationsPreview.module.css';
import { formatDate as formatLocaleDate } from '../../../shared/formatting';

/**
 * P-09 Notification preview — the latest few personal notifications, read-only.
 *
 * Redesign (`.v2-notes`): rows ruled off from each other, led by a dot that is
 * filled for an unread one, which also gets the brand tint and a heavier line.
 * The unread state carries an accessible text label, never just the dot.
 * ⚠️ Content is representative mock — the notification matrix is undefined
 * (`DM-GAP-08`).
 */
function formatDate(iso: string, locale: Locale): string {
  return formatLocaleDate(new Date(iso), locale, {
    dateStyle: 'medium',
  });
}

export function NotificationsPreview({
  notifications,
  content,
  locale,
}: {
  readonly notifications: readonly HomeNotificationDto[];
  readonly content: HomeContent;
  readonly locale: Locale;
}) {
  if (notifications.length === 0) {
    return (
      <Typography as="p" variant="text-md" color="muted" className={styles.empty}>
        {content.notifications.empty}
      </Typography>
    );
  }

  return (
    <ul className={styles.list}>
      {notifications.map((note) => (
        <li key={note.id} className={styles.item} data-unread={!note.read || undefined}>
          <span className={styles.dot} aria-hidden="true" />
          <div className={styles.body}>
            <Typography as="p" variant="text-sm" weight={note.read ? 'regular' : 'semibold'}>
              {!note.read && (
                <span className={styles.srOnly}>{content.notifications.unread}: </span>
              )}
              {note.title}
            </Typography>
            <Typography as="p" variant="text-xs" color="muted">
              {content.notifications.at(formatDate(note.at, locale))}
              {!note.read && <span aria-hidden="true"> · {content.notifications.unread}</span>}
            </Typography>
          </div>
        </li>
      ))}
    </ul>
  );
}
