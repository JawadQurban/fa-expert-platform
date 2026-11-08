import { Button, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../../app/router/paths';
import { formatDate } from '../../../shared/formatting';
import { Panel } from '../../../shared/workspace/Panel';
import { IconTile } from '../../../shared/workspace/IconTile';
import type { InternalContent } from '../internal.content';
import type { DashboardInterviewDto, DashboardRescheduleDto } from '../internal.types';
import styles from '../InternalDashboardPage.module.css';

/**
 * BUG-029 — reschedule requests waiting on staff, as rows of the dashboard's
 * «بانتظار إجرائك» card (SR-Home-v2). Renders nothing when there are none —
 * an action list that is empty is noise. Each row opens the application's
 * interview page, where the reschedule is handled; this component only reads.
 */
export function RescheduleRequests({
  reschedules,
  content,
  locale,
}: {
  readonly reschedules: readonly DashboardRescheduleDto[];
  readonly content: InternalContent;
  readonly locale: Locale;
}) {
  if (reschedules.length === 0) return null;
  const copy = content.dashboard.interviews;
  const when = (iso: string) =>
    formatDate(iso, locale, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <ul className={styles.actionList} aria-label={copy.rescheduleHeading}>
      {reschedules.map((row) => (
        <li key={row.applicationId} className={styles.actionRow}>
          <IconTile icon="task-daily-01" tone="info" size="lg" />
          <div className={styles.actionText}>
            <span className={styles.actionKind}>{copy.rescheduleHeading}</span>
            <span className={styles.actionName}>
              <bdi>{row.applicantName}</bdi> — <bdi>{row.reference}</bdi>
            </span>
            <span className={styles.actionMeta}>{copy.requestedAt(when(row.requestedAt))}</span>
            {row.note != null && (
              <Typography as="p" variant="text-sm">
                <bdi>{row.note}</bdi>
              </Typography>
            )}
          </div>
          <Button
            variant="secondary"
            size="sm"
            className={styles.actionButton}
            href={expertHubPaths.internalApplicationInterview(row.applicationId)}
            aria-label={copy.open(row.applicantName)}
          >
            {content.inbox.list.open}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/**
 * BUG-028 — the next confirmed interviews (SR-Home-v2 «المقابلات القادمة»).
 * Each row opens the application's interview page.
 */
export function InterviewAgenda({
  interviews,
  content,
  locale,
}: {
  readonly interviews: readonly DashboardInterviewDto[];
  readonly content: InternalContent;
  readonly locale: Locale;
}) {
  const copy = content.dashboard.interviews;
  const when = (iso: string) =>
    formatDate(iso, locale, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <Panel title={copy.upcomingHeading} icon="co-present">
      {interviews.length === 0 ? (
        <Typography as="p" variant="text-sm" color="muted">
          {copy.upcomingEmpty}
        </Typography>
      ) : (
        <ul className={styles.recentList} aria-label={copy.upcomingHeading}>
          {interviews.map((row) => (
            <li key={row.applicationId} className={styles.recentRow}>
              <div className={styles.recentMain}>
                <bdi className={styles.recentName}>{row.applicantName}</bdi>
                <span className={styles.recentMeta}>
                  <time dateTime={row.startsAt}>{when(row.startsAt)}</time> ·{' '}
                  <bdi>{row.reference}</bdi>
                  {row.ticketNumber != null && (
                    <>
                      {' · '}
                      <bdi>{copy.ticket(row.ticketNumber)}</bdi>
                    </>
                  )}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                href={expertHubPaths.internalApplicationInterview(row.applicationId)}
                aria-label={copy.open(row.applicantName)}
              >
                {content.inbox.list.open}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
