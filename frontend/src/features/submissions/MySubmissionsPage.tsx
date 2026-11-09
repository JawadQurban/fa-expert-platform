import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Card, EmptyState, FileUploader, Loading } from '@ds/composite';
import { Button, Icon, Typography } from '@ds/primitives';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import { getSubmissionService } from './submissionService';
import { getSubmissionsContent } from './submissions.content';
import {
  canUpload,
  SUBMISSION_FILE_RULE,
  SUBMISSION_STATUS,
  validateSubmissionFile,
  type SubmissionDto,
} from './submission.types';
import { SubmissionRounds, SubmissionStatusTag } from './components/SubmissionRounds';
import styles from './MySubmissionsPage.module.css';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { PageHead } from '../../shared/workspace/PageHead';
import { IconTile } from '../../shared/workspace/IconTile';
import { dateFormatter } from '../../shared/formatting';

/**
 * EH-TP-08 — the submitter's side of **J-20**, at `/expert-hub/submissions`.
 *
 * One page for both of the journey's paths, because they are the same act: the
 * training material a trainer owes when the plan has none (F1), and the
 * service-linked content a content developer owes from confirmation (F4).
 *
 * What the page is careful about:
 *
 * - **It says why the slot is open**, and the reason differs per path. An upload
 *   box that appears on one engagement and not another is otherwise arbitrary.
 * - **A rejected file is never a dead end.** The only decision that is not
 *   approval is a note asking for another upload (F2/AC-3), so a
 *   `changes-requested` submission shows the note *and* the upload control
 *   together — the note is what the next upload has to answer.
 * - **The file itself is stored** (RUN-004), under J-01's approved document
 *   rule (PDF/DOC/DOCX, 1 MB): a refused file is refused the moment it is
 *   picked, with the reason in the person's language, and the server re-checks
 *   the bytes.
 * - **No reference or programme name** is on the wire, so the card names the
 *   date the slot opened instead of inventing either.
 * - **No deadline is shown**, because open item 1 defines none. Inventing one
 *   would invent a rule.
 */

type Phase = 'loading' | 'error' | 'ready';

export default function MySubmissionsPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getSubmissionsContent(locale), [locale]);
  const service = getSubmissionService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [submissions, setSubmissions] = useState<readonly SubmissionDto[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Record<string, File>>({});
  const [fileErrors, setFileErrors] = useState<Record<string, string>>({});
  const [uploadedId, setUploadedId] = useState<string | null>(null);
  const [actionFailed, setActionFailed] = useState(false);
  const loadedOnce = useRef(false);

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    /*
      A successful upload bumps `reloadKey`, so this effect runs on an action
      and not only on arrival. Showing the skeleton then blanked the whole list
      the moment the trainer uploaded, and the success Alert only appeared once
      the reload resolved. Only a first arrival has nothing to preserve.
    */
    if (!loadedOnce.current) {
      setPhase('loading');
    }
    void service.listMySubmissions().then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setSubmissions(result.value);
        setPhase('ready');
      } else {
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
      document.getElementById('eh-submissions-title')?.focus();
    }
  }, [phase]);

  const dates = dateFormatter(locale, {
    dateStyle: 'medium',
  });

  const problemMessage = (reason: string | undefined): string | null =>
    reason === 'format' ? content.fileFormat : reason === 'size' ? content.fileSize : null;

  const setFileError = (submissionId: string, message: string | null) =>
    setFileErrors((current) => {
      const next = { ...current };
      if (message == null) {
        delete next[submissionId];
      } else {
        next[submissionId] = message;
      }
      return next;
    });

  const pick = (submission: SubmissionDto, files: File[]) => {
    const file = files[0];
    if (file == null) {
      return;
    }
    const problem = problemMessage(validateSubmissionFile(file) ?? undefined);
    setFileError(submission.submissionId, problem);
    setPicked((current) => {
      const next = { ...current };
      if (problem == null) {
        next[submission.submissionId] = file;
      } else {
        delete next[submission.submissionId];
      }
      return next;
    });
  };

  const upload = (submission: SubmissionDto) => {
    const file = picked[submission.submissionId];
    if (file == null) {
      return;
    }
    setBusy(true);
    setActionFailed(false);
    void service.uploadSubmission(submission.submissionId, { file }).then((result) => {
      setBusy(false);
      if (result.ok) {
        setUploadedId(submission.submissionId);
        setPicked((current) => {
          const next = { ...current };
          delete next[submission.submissionId];
          return next;
        });
        setReloadKey((key) => key + 1);
      } else {
        const refused = problemMessage(result.error.reason);
        if (refused == null) {
          setActionFailed(true);
        } else {
          setFileError(submission.submissionId, refused);
        }
      }
    });
  };

  if (phase === 'loading') {
    return (
      <Section aria-label={content.title}>
        <Container>
          <Loading variant="skeleton" lines={6} label={content.title} />
        </Container>
      </Section>
    );
  }

  /* Redesign (`TR-Subs-*`): every state opens on the same brand hero. */
  const hero = (
    <PageHead
      tone="brand"
      titleId="eh-submissions-title"
      title={content.title}
      lead={content.intro}
    />
  );

  if (phase === 'error') {
    return (
      <Section aria-labelledby="eh-submissions-title">
        <Container>
          <div className={styles.page}>
            {hero}
            <PageLoadError
              inPage
              title={content.errors.loadTitle}
              body={content.errors.loadBody}
              onRetry={() => setReloadKey((key) => key + 1)}
              retryLabel={content.errors.retry}
            />
          </div>
        </Container>
      </Section>
    );
  }

  return (
    <Section aria-labelledby="eh-submissions-title">
      <Container>
        <div className={styles.page}>
          {hero}

          {actionFailed && (
            <Alert tone="error" role="alert">
              {content.errors.actionFailed}
            </Alert>
          )}

          {submissions.length === 0 ? (
            <Card effect="stroke" className={styles.emptyCard}>
              <EmptyState
                icon={<Icon name="upload-01" size="featured" tone="neutral" decorative />}
                title={content.emptyTitle}
                description={content.emptyBody}
              />
            </Card>
          ) : (
            <ul className={styles.list}>
              {submissions.map((submission) => {
                const chosen = picked[submission.submissionId];
                const fileError = fileErrors[submission.submissionId];
                const titleId = `eh-submission-${submission.submissionId}`;
                return (
                  <li key={submission.submissionId}>
                    <section className={styles.card} aria-labelledby={titleId}>
                      {/* Header row: what is owed, for which programme, since when. */}
                      <div className={styles.head}>
                        <IconTile icon="note-01" size="lg" />
                        <div className={styles.headings}>
                          <Typography as="h2" id={titleId} variant="text-lg" weight="bold">
                            {content.kinds[submission.kind]}
                          </Typography>
                          {/* `BUG-049` — which programme / request this upload is for. */}
                          <Typography as="p" variant="text-md" weight="medium">
                            <bdi>
                              {content.belongsTo(
                                submission.programName,
                                submission.requestReference
                              )}
                            </bdi>
                          </Typography>
                          <Typography as="p" variant="text-sm" color="muted">
                            {content.openedOn(dates.format(new Date(submission.openedAt)))}
                          </Typography>
                        </div>
                        <SubmissionStatusTag
                          value={submission.status}
                          label={content.statuses[submission.status]}
                        />
                      </div>

                      <div className={styles.body}>
                        {/* F1/AC-1 vs F4/AC-1 — why this slot is open at all. */}
                        <Typography as="p" variant="text-sm" color="muted">
                          {content.kindReason[submission.kind]}
                        </Typography>

                        {/* The state, as an inline box (`.v2-alert-box`). */}
                        {submission.status === SUBMISSION_STATUS.pendingApproval && (
                          <StateBox tone="info" title={content.uploadedTitle}>
                            {content.uploadedBody}
                          </StateBox>
                        )}
                        {submission.status === SUBMISSION_STATUS.changesRequested && (
                          <StateBox tone="warning" title={content.changesRequestedTitle}>
                            {content.changesRequestedBody}
                          </StateBox>
                        )}
                        {/* F2/AC-4 — what was asked for, beside the new upload
                            control, even with the log folded (P-395). */}
                        {submission.status === SUBMISSION_STATUS.changesRequested &&
                          latestNote(submission) != null && (
                            <div className={styles.reviewerNote}>
                              <Typography as="p" variant="text-sm" weight="bold">
                                {content.coordinatorNote}
                              </Typography>
                              <Typography as="p" variant="text-sm">
                                <bdi>{latestNote(submission)}</bdi>
                              </Typography>
                            </div>
                          )}
                        {submission.status === SUBMISSION_STATUS.approved && (
                          <StateBox tone="success" title={content.approvedTitle}>
                            {/* F3/AC-1 vs F5/AC-5 — the two destinations, named. */}
                            {content.approvedBody[submission.kind]}
                          </StateBox>
                        )}
                        {uploadedId === submission.submissionId && (
                          <StateBox tone="success">{content.uploadedBody}</StateBox>
                        )}

                        {/* P-395 — the review log folds under «سجل المراجعة». */}
                        <SubmissionRounds
                          rounds={submission.rounds}
                          content={content}
                          locale={locale}
                          collapsible
                        />

                        {/* F1/AC-1 + F2/AC-4 — open on the first pass, and
                            reopened by a note. The same control serves both. */}
                        {canUpload(submission) && (
                          <div className={styles.upload}>
                            <div className={styles.uploadHead}>
                              <Icon name="upload-01" size="sm" tone="primary" decorative />
                              <Typography as="h3" variant="text-md" weight="bold">
                                {content.uploadHeading}
                              </Typography>
                            </div>
                            <div className={styles.uploadBody}>
                              <FileUploader
                                variant="single"
                                label={content.uploadLabel}
                                hint={content.uploadHint}
                                accept={SUBMISSION_FILE_RULE.acceptedFormats
                                  .map((format) => `.${format}`)
                                  .join(',')}
                                onFilesSelected={(files) => pick(submission, files)}
                              />
                              {chosen != null && (
                                <Typography as="p" variant="text-sm">
                                  <bdi>{chosen.name}</bdi>
                                </Typography>
                              )}
                              {fileError != null && (
                                <ul className={styles.errors} role="alert">
                                  <li>
                                    <Icon name="alert-circle" size="sm" tone="error" decorative />
                                    {fileError}
                                  </li>
                                </ul>
                              )}
                              <div className={styles.actions}>
                                <Button
                                  variant="primary"
                                  size="md"
                                  disabled={busy || chosen == null}
                                  onClick={() => upload(submission)}
                                  iconStart={<Icon name="upload-01" size="sm" decorative />}
                                >
                                  {content.uploadAction}
                                </Button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </section>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Container>
    </Section>
  );
}

const STATE_ICON = {
  info: 'information-circle',
  warning: 'alert-02',
  success: 'task-done-01',
} as const;

/**
 * A submission's state as an inline tinted box (`.v2-alert-box`) rather than
 * a full Alert — it is part of the card, not a page message. Announced
 * politely, as the Alerts it replaces were.
 */
/** The note on the newest round that carries one — the changes last asked for. */
function latestNote(submission: SubmissionDto): string | null {
  return [...submission.rounds].reverse().find((round) => round.note != null)?.note ?? null;
}

function StateBox({
  tone,
  title,
  children,
}: {
  readonly tone: 'info' | 'warning' | 'success';
  readonly title?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.stateBox} data-tone={tone} role="status">
      <Icon
        name={STATE_ICON[tone]}
        size="sm"
        tone={tone === 'info' ? 'information' : tone}
        decorative
      />
      <div className={styles.stateText}>
        {title != null && (
          <Typography as="p" variant="text-sm" weight="bold">
            {title}
          </Typography>
        )}
        <Typography as="p" variant="text-sm">
          {children}
        </Typography>
      </div>
    </div>
  );
}
