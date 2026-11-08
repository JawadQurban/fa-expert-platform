import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, EmptyState, ErrorState, Loading } from '@ds/composite';
import { Button, Icon, Tag, Typography } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../app/router/paths';
import { getSubmissionService } from './submissionService';
import { getSubmissionsContent } from './submissions.content';
import { SUBMISSION_STATUS, type SubmissionDto } from './submission.types';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import styles from './SubmissionReviewPage.module.css';

/**
 * EH-INT-10 — the coordinator's queue for **J-20**, at
 * `/expert-hub/internal/submissions`.
 *
 * F2/AC-1 and F5/AC-1 both say the coordinator "receives an alert that
 * [material|content] is awaiting their approval". The alert itself is J-25's
 * (`Q17`); this is the place it would point to, and the state it would describe.
 *
 * Both paths share the queue deliberately — the review act is identical, and
 * only the destination on approval differs (F3 vs F5/AC-5). The row names which
 * path each item is, so that difference is visible before it matters.
 *
 * `GET v1/internal/submissions` serves every status; the queue keeps the ones
 * awaiting a decision. The wire has no reference or programme name, so a row
 * names the submitter and the file under review.
 */

type Phase = 'loading' | 'error' | 'ready';

export default function SubmissionQueuePage() {
  const { locale } = useLocale();
  const content = useMemo(() => getSubmissionsContent(locale), [locale]);
  const copy = content.review;
  const service = getSubmissionService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<ExpertHubApiError | null>(null);
  const [items, setItems] = useState<readonly SubmissionDto[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    document.title = copy.documentTitle;
  }, [copy.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void service.listSubmissions().then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setItems(result.value.filter((item) => item.status === SUBMISSION_STATUS.pendingApproval));
        setPhase('ready');
      } else {
        setLoadError(result.error);
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-submission-queue-title')?.focus();
    }
  }, [phase]);

  if (phase === 'loading') {
    return (
      <WorkspacePage label={copy.queueTitle}>
        <Loading variant="skeleton" lines={5} label={copy.queueTitle} />
      </WorkspacePage>
    );
  }

  // A denial is not a load failure: `P-190`'s gate answers 403 with the
  // feature it wanted, and telling someone their system broke sends them
  // to the wrong person for help.
  const failure = describeLoadFailure(loadError, locale, {
    title: content.errors.loadTitle,
    body: content.errors.loadBody,
  });

  return (
    <WorkspacePage labelledBy="eh-submission-queue-title">
      <PageHead
        tone="brand"
        titleId="eh-submission-queue-title"
        title={copy.queueTitle}
        lead={copy.queueIntro}
      />

      {/* Open item 1 — no SLA exists for either path, and the absence is
          stated rather than left to look like an oversight. */}
      <Alert tone="warning" surface="tinted" role="note">
        {copy.noSlaNote}
      </Alert>

      <Panel flush={phase === 'ready' && items.length > 0}>
        {phase === 'error' ? (
          // The page keeps its hero and note; only the list failed to arrive.
          <ErrorState
            title={failure.title}
            description={failure.body}
            onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
            retryLabel={content.errors.retry}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Icon name="note-01" size="featured" tone="neutral" decorative />}
            title={copy.emptyTitle}
            description={copy.emptyBody}
          />
        ) : (
          <ul className={styles.queue}>
            {items.map((submission) => {
              const latest =
                submission.rounds.length > 0
                  ? submission.rounds[submission.rounds.length - 1]
                  : null;
              const belongsTo = content.belongsTo(
                submission.programName,
                submission.requestReference
              );
              return (
                <li key={submission.submissionId} className={styles.queueRow}>
                  <FileTypeTile fileName={latest?.fileName ?? null} />
                  <div className={styles.queueMeta}>
                    <Typography as="span" variant="text-sm" weight="bold">
                      <bdi>{latest?.fileName ?? belongsTo}</bdi>
                    </Typography>
                    <Typography as="span" variant="text-xs" color="muted">
                      <bdi>{copy.submittedBy(submission.trainerName)}</bdi>
                    </Typography>
                    {/* `BUG-049` — which programme / request this upload is for. */}
                    {latest != null && (
                      <Typography as="span" variant="text-xs" color="muted">
                        <bdi>{belongsTo}</bdi>
                      </Typography>
                    )}
                  </div>
                  <div className={styles.actions}>
                    {/* Which of the two paths — visible before it matters. */}
                    <Tag
                      variant={submission.kind === 'service-content' ? 'neutral' : 'information'}
                      size="sm"
                    >
                      {content.kinds[submission.kind]}
                    </Tag>
                    <Button
                      variant="secondary"
                      size="sm"
                      href={expertHubPaths.internalSubmission(submission.submissionId)}
                    >
                      {copy.openAction}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </WorkspacePage>
  );
}

/**
 * The file's type at a glance (`.v2-ftile`): its extension, read from the
 * name. Decorative — the name beside it says the same thing in full.
 */
function FileTypeTile({ fileName }: { readonly fileName: string | null }) {
  const dot = fileName?.lastIndexOf('.') ?? -1;
  const extension = fileName != null && dot > 0 ? fileName.slice(dot + 1).toUpperCase() : '';
  return (
    <span className={styles.fileTile} aria-hidden="true">
      <Icon name="note-01" size="sm" tone="inherit" decorative />
      {extension !== '' && <span className={styles.fileExt}>{extension}</span>}
    </span>
  );
}
