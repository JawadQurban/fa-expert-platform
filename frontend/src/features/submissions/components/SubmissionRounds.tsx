import { useId } from 'react';
import { Accordion } from '@ds/composite';
import { Link, Tag, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import type { SubmissionsContent } from '../submissions.content';
import {
  SUBMISSION_STATUS,
  type SubmissionRoundDto,
  type SubmissionStatus,
} from '../submission.types';
import styles from './SubmissionRounds.module.css';
import { dateFormatter } from '../../../shared/formatting';
import { apiUrl } from '../../../shared/services/apiClient';

/**
 * A submission's status — or a round's decision, which uses the same values —
 * as a tag. One mapping for every page, so the tones cannot drift apart.
 */
export function SubmissionStatusTag({
  value,
  label,
}: {
  readonly value: SubmissionStatus | null;
  readonly label: string;
}) {
  return (
    <Tag
      variant={
        value === SUBMISSION_STATUS.approved
          ? 'success'
          : value === SUBMISSION_STATUS.changesRequested
            ? 'warning'
            : 'information'
      }
      size="sm"
    >
      {label}
    </Tag>
  );
}

/**
 * The review history for one submission (**F2/AC-4**, **F5/AC-4**) — shown to
 * both sides, because both need it:
 *
 * - The submitter has to see **what was asked for last time** before uploading
 *   again.
 * - The coordinator has to see **what they already asked for**, so a second
 *   review is not a first review repeated.
 *
 * F2/AC-2 — each round's stored file opens from here (RUN-004). A round
 * recorded before files were stored has a name and no file, and says so
 * rather than offering a dead link.
 *
 * Redesign (`.v2-rounds`): one bordered log with its heading on a ground band,
 * each round a ruled timeline row — a dot, the round and its status, the file
 * and date, the note as a quote, and the file link on the end side.
 *
 * `collapsible` (P-395, the trainer's page only): the log folds under a DS
 * `Accordion` titled «سجل المراجعة», closed on arrival. The default keeps it
 * always visible, as the coordinator's review page needs it.
 */
export function SubmissionRounds({
  rounds,
  content,
  locale,
  showHeading = true,
  collapsible = false,
}: {
  readonly rounds: readonly SubmissionRoundDto[];
  readonly content: SubmissionsContent;
  readonly locale: Locale;
  /** Off where the surrounding panel already carries the rounds heading. */
  readonly showHeading?: boolean;
  /** Fold the log under «سجل المراجعة», closed on arrival. Default: always open. */
  readonly collapsible?: boolean;
}) {
  const accordionId = useId();
  if (rounds.length === 0) {
    return null;
  }
  const dates = dateFormatter(locale, {
    dateStyle: 'medium',
  });

  const body = (
    <>
      <ol className={styles.rounds}>
        {rounds.map((round) => (
          <li key={round.roundNumber} className={styles.round}>
            <span className={styles.dot} aria-hidden="true" />
            <div className={styles.roundBody}>
              <div className={styles.roundHead}>
                <Typography as="span" variant="text-sm" weight="bold">
                  {content.roundLabel(round.roundNumber)}
                </Typography>
                <SubmissionStatusTag
                  value={round.decision}
                  label={
                    round.decision == null
                      ? content.roundPending
                      : content.roundOutcomes[round.decision]
                  }
                />
              </div>
              {round.fileUrl == null && (
                <Typography as="p" variant="text-sm">
                  <bdi>{round.fileName}</bdi>
                </Typography>
              )}
              <Typography as="p" variant="text-xs" color="muted">
                {dates.format(new Date(round.uploadedAt))}
              </Typography>
              {/* F2/AC-3 — the note travels with the round it belongs to. */}
              {round.note != null && (
                <div className={styles.note}>
                  <Typography as="p" variant="text-sm" weight="bold">
                    {content.coordinatorNote}
                  </Typography>
                  <Typography as="p" variant="text-sm">
                    <bdi>{round.note}</bdi>
                  </Typography>
                </div>
              )}
            </div>
            {round.fileUrl != null && (
              <span className={styles.file}>
                <Link href={apiUrl(round.fileUrl)} target="_blank" rel="noreferrer">
                  <bdi>{round.fileName}</bdi>
                  <span className="fads-visually-hidden"> — {content.openFile}</span>
                </Link>
              </span>
            )}
          </li>
        ))}
      </ol>
      {rounds.some((round) => round.fileUrl == null) && (
        <Typography as="p" variant="text-xs" color="muted" className={styles.footnote}>
          {content.previewUnavailable}
        </Typography>
      )}
    </>
  );

  if (collapsible) {
    return (
      <Accordion
        label={content.roundsHeading}
        defaultExpandedId=""
        items={[
          {
            id: `eh-rounds-${accordionId}`,
            title: content.roundsHeading,
            content: <div className={styles.log}>{body}</div>,
          },
        ]}
      />
    );
  }

  return (
    <div className={styles.log}>
      {showHeading && (
        <Typography as="h3" variant="text-md" weight="bold" className={styles.heading}>
          {content.roundsHeading}
        </Typography>
      )}
      {body}
    </div>
  );
}
