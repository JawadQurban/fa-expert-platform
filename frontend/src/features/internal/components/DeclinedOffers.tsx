import { Button } from '@ds/primitives';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../../app/router/paths';
import { formatDate } from '../../../shared/formatting';
import { IconTile } from '../../../shared/workspace/IconTile';
import type { InternalContent } from '../internal.content';
import type { DashboardDeclinedOfferDto } from '../internal.types';
import styles from '../InternalDashboardPage.module.css';

/**
 * BUG-047 (J-22) — trainers who declined an assignment offer on a request the
 * caller follows, and where the seat went: on to the next candidate, or back
 * to the matching engine. Rows of the dashboard's «بانتظار إجرائك» card
 * (SR-Home-v2); renders nothing when there are none. A seat with no candidate
 * left is the urgent row (warning tint): somebody has to re-run the matching.
 * Each row opens the request. Read-only, like `InterviewAgenda`.
 */
export function DeclinedOffers({
  rows,
  content,
  locale,
}: {
  readonly rows: readonly DashboardDeclinedOfferDto[];
  readonly content: InternalContent;
  readonly locale: Locale;
}) {
  if (rows.length === 0) return null;
  const copy = content.dashboard.declinedOffers;
  const when = (iso: string) =>
    formatDate(iso, locale, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <ul className={styles.actionList} aria-label={copy.heading}>
      {rows.map((row) => {
        const urgent = row.nextTrainerName == null;
        return (
          <li
            key={`${row.requestId}-${String(row.slotNumber)}-${row.declinedAt}`}
            className={styles.actionRow}
            data-urgent={urgent || undefined}
          >
            <IconTile icon="alert-circle" tone={urgent ? 'warning' : 'primary'} size="lg" />
            <div className={styles.actionText}>
              <span className={styles.actionKind}>{copy.heading}</span>
              <span className={styles.actionName}>
                <bdi>{row.trainerName}</bdi> — <bdi>{row.reference}</bdi> ·{' '}
                {copy.seat(row.slotNumber)}
              </span>
              <span className={styles.actionMeta}>
                {copy.declinedAt(when(row.declinedAt))} ·{' '}
                {row.nextTrainerName != null ? (
                  <bdi>{copy.movedTo(row.nextTrainerName)}</bdi>
                ) : (
                  <span>{copy.rematch}</span>
                )}
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className={styles.actionButton}
              href={expertHubPaths.internalAssignmentMatching(row.requestId)}
              aria-label={copy.open(row.reference)}
            >
              {content.inbox.list.open}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
