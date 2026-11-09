import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading } from '@ds/composite';
import { Button, Icon, Tag, Textarea, Typography } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../app/router/paths';
import { getSubmissionService } from './submissionService';
import { getSubmissionsContent } from './submissions.content';
import {
  SUBMISSION_DECISION,
  SUBMISSION_STATUS,
  syncsToFast,
  validateSubmissionDecision,
  type SubmissionDecisionInput,
  type SubmissionDto,
} from './submission.types';
import { SubmissionRounds, SubmissionStatusTag } from './components/SubmissionRounds';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import styles from './SubmissionReviewPage.module.css';
import { dateFormatter } from '../../shared/formatting';

/**
 * EH-INT-10 detail — one submission, reviewed and decided (**F2**, **F5**).
 *
 * The decision is the point, and it has exactly two outcomes:
 *
 * - **Approve.** On the training-material path the server then copies the file
 *   to the plan in FAST (F3/AC-1) and the page reports the sync; on the content
 *   path it does not (F5/AC-5), and `syncsToFast` keeps the sync panel off it.
 * - **Ask for another upload, with a note.** F2/AC-3's exact wording is "send a
 *   note opening a new upload opportunity", so the note is mandatory and the
 *   control says what it does. There is deliberately **no reject button** — the
 *   contract has no such decision, and the page explains why.
 *
 * Laid out as the approved Option B record screen: the file's head, the
 * decision directly under it, then the upload rounds it is decided against.
 *
 * F2/AC-2, F5/AC-2 — each round's stored file opens (preview or download)
 * through the F-0506 route the round serves (RUN-004).
 *
 * ⚠️ The wire has no reference or programme name; the head names the submitter
 * and the date the slot opened, and invents neither.
 */

type Phase = 'loading' | 'error' | 'not-found' | 'ready';

export default function SubmissionReviewPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getSubmissionsContent(locale), [locale]);
  const copy = content.review;
  const { submissionId } = useParams();
  const service = getSubmissionService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [submission, setSubmission] = useState<SubmissionDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [composing, setComposing] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<SubmissionDecisionInput['decision'] | null>(null);
  const [actionFailed, setActionFailed] = useState(false);
  const loadedOnce = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    if (submissionId == null) {
      setPhase('not-found');
      return;
    }
    void service.getSubmission(submissionId).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setSubmission(result.value);
        setPhase('ready');
      } else if (result.error.status === 404) {
        setPhase('not-found');
      } else {
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submissionId, reloadKey]);

  useEffect(() => {
    document.title = copy.documentTitle;
  }, [copy.documentTitle]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-submission-title')?.focus();
    }
  }, [phase]);

  const decide = (input: SubmissionDecisionInput) => {
    if (submissionId == null) {
      return;
    }
    const issues = validateSubmissionDecision(input);
    setNoteError(issues.length > 0);
    if (issues.length > 0) {
      return;
    }
    setBusy(true);
    setActionFailed(false);
    void service.decideSubmission(submissionId, input).then((result) => {
      setBusy(false);
      if (result.ok) {
        setSubmission(result.value);
        setOutcome(input.decision);
        setComposing(false);
        setNote('');
      } else {
        setActionFailed(true);
      }
    });
  };

  if (phase === 'loading') {
    return (
      <WorkspacePage label={copy.detailTitle}>
        <Loading variant="skeleton" lines={6} label={copy.detailTitle} />
      </WorkspacePage>
    );
  }

  if (phase !== 'ready' || submission == null) {
    const messages =
      phase === 'not-found'
        ? { title: content.errors.notFoundTitle, body: content.errors.notFoundBody }
        : { title: content.errors.loadTitle, body: content.errors.loadBody };
    return (
      <PageLoadError
        title={messages.title}
        body={messages.body}
        onRetry={phase === 'error' ? () => setReloadKey((key) => key + 1) : undefined}
        retryLabel={content.errors.retry}
        size="prose"
        kind={phase === 'not-found' ? 'notFound' : 'error'}
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: copy.breadcrumbQueue, href: expertHubPaths.internalSubmissions }]}
            label={copy.breadcrumbLabel}
          />
        }
        action={
          <Button variant="secondary" size="md" href={expertHubPaths.internalSubmissions}>
            {content.errors.back}
          </Button>
        }
      />
    );
  }

  const awaiting = submission.status === SUBMISSION_STATUS.pendingApproval;
  const dates = dateFormatter(locale, {
    dateStyle: 'medium',
  });
  const syncs = syncsToFast(submission);

  /* ── F3 — the sync, on the one path that has one, at the rounds' foot ── */
  const syncBar = syncs && (
    <div className={styles.syncBar}>
      <IconTile icon="cloud-upload" tone="info" />
      <div className={styles.syncText}>
        <Typography as="h3" variant="text-sm" weight="bold" className={styles.syncTitle}>
          {copy.syncHeading}
        </Typography>
        {/* F3/AC-2 — one direction, and only one. */}
        <Typography as="p" variant="text-xs" color="muted" className={styles.syncTitle}>
          {copy.syncDirectionNote}
        </Typography>
      </div>
      <Tag
        variant={
          submission.syncState === 'synchronized'
            ? 'success'
            : submission.syncState === 'processing'
              ? 'warning'
              : 'neutral'
        }
        size="sm"
      >
        {copy.syncStates[submission.syncState]}
      </Tag>
    </div>
  );

  const roundsCard = (submission.rounds.length > 0 || syncs) && (
    <Panel
      title={content.roundsHeading}
      titleId="eh-submission-rounds"
      icon="task-daily-01"
      // `BUG-049` — which programme / request this upload is for. `P-395` took
      // it out of the hero; it heads the evidence it describes instead.
      meta={<bdi>{content.belongsTo(submission.programName, submission.requestReference)}</bdi>}
      footer={syncBar || undefined}
    >
      {submission.rounds.length > 0 && (
        <SubmissionRounds
          rounds={submission.rounds}
          content={content}
          locale={locale}
          showHeading={false}
        />
      )}
    </Panel>
  );

  return (
    // The brand record hero is a region named by the `<h1>`; the page takes
    // its document title, so the two regions do not share one name.
    <WorkspacePage label={copy.documentTitle}>
      <Breadcrumbs
        items={[
          { label: copy.breadcrumbQueue, href: expertHubPaths.internalSubmissions },
          { label: copy.detailTitle },
        ]}
        label={copy.breadcrumbLabel}
      />

      {actionFailed && (
        <Alert tone="error" surface="tinted" role="alert">
          {content.errors.actionFailed}
        </Alert>
      )}

      <RecordHead
        tone="brand"
        titleId="eh-submission-title"
        title={copy.detailTitle}
        icon="note-01"
        meta={[
          <bdi>{copy.submittedBy(submission.trainerName)}</bdi>,
          content.openedOn(dates.format(new Date(submission.openedAt))),
        ]}
        tags={
          <>
            <SubmissionStatusTag
              value={submission.status}
              label={content.statuses[submission.status]}
            />
            <Tag variant="onColor" size="sm">
              {content.kinds[submission.kind]}
            </Tag>
          </>
        }
      />

      {outcome === SUBMISSION_DECISION.approved && (
        <div className={styles.banner} role="status">
          <IconTile icon="task-done-01" tone="success" />
          <div className={styles.bannerText}>
            <Typography as="p" variant="text-md" weight="bold">
              {copy.approvedTitle}
            </Typography>
            <Typography as="p" variant="text-sm" color="muted">
              {/* F3/AC-1 vs F5/AC-5 — read off the union, not off a flag. */}
              {syncs ? copy.approvedSync : copy.approvedNoSync}
            </Typography>
          </div>
        </div>
      )}
      {outcome === SUBMISSION_DECISION.changesRequested && (
        <div className={styles.banner} role="status">
          <IconTile icon="note-edit" tone="info" />
          <div className={styles.bannerText}>
            <Typography as="p" variant="text-md" weight="bold">
              {copy.requestedTitle}
            </Typography>
            <Typography as="p" variant="text-sm" color="muted">
              {copy.requestedBody}
            </Typography>
          </div>
        </div>
      )}

      {awaiting ? (
        <div className={styles.split}>
          {/* ── F2/AC-3 + F5/AC-3 — the two decisions there are, first in the
              reading order; set in the side column beside the evidence. ── */}
          <div className={styles.side}>
            <Panel
              title={copy.decisionHeading}
              titleId="eh-submission-decision"
              icon="task-done-01"
            >
              <Typography as="p" variant="text-sm" color="muted" className={styles.flat}>
                {copy.decisionNote}
              </Typography>
              <Typography as="p" variant="text-xs" color="muted" className={styles.flat}>
                {copy.noSlaNote}
              </Typography>

              {composing ? (
                <>
                  <Textarea
                    label={copy.noteLabel}
                    helperText={copy.noteHint}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    errorText={noteError ? content.errors.noteRequired : undefined}
                    requiredField
                    rows={4}
                  />
                  <div className={styles.actions}>
                    <Button
                      variant="primary"
                      size="md"
                      disabled={busy}
                      onClick={() =>
                        decide({ decision: SUBMISSION_DECISION.changesRequested, note })
                      }
                    >
                      {copy.submitRequest}
                    </Button>
                    <Button
                      variant="tertiary"
                      size="md"
                      onClick={() => {
                        setComposing(false);
                        setNoteError(false);
                      }}
                    >
                      {copy.cancel}
                    </Button>
                  </div>
                </>
              ) : (
                <div className={styles.options}>
                  <Button
                    variant="primary"
                    size="md"
                    fullWidth
                    disabled={busy}
                    iconStart={<Icon name="task-done-01" size="sm" decorative />}
                    onClick={() => decide({ decision: SUBMISSION_DECISION.approved })}
                  >
                    {copy.approve}
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    fullWidth
                    iconStart={<Icon name="upload-01" size="sm" decorative />}
                    onClick={() => setComposing(true)}
                  >
                    {copy.requestNewUpload}
                  </Button>
                </div>
              )}
            </Panel>
          </div>
          <div className={styles.main}>{roundsCard}</div>
        </div>
      ) : (
        // Decided: one column, no side card.
        roundsCard
      )}

      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="md"
          href={expertHubPaths.internalSubmissions}
          iconStart={<Icon name="sidebar-right" size="sm" decorative />}
        >
          {content.errors.back}
        </Button>
      </div>
    </WorkspacePage>
  );
}
