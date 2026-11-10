import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, EmptyState, ErrorState, Loading, Modal } from '@ds/composite';
import { Avatar, Button, Icon, Tag, Textarea, Typography } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { formatDate, formatNumber } from '../../shared/formatting';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import { SectionTabs } from '../../shared/workspace/SectionTabs';
import { getTrainerSearchService } from './trainerSearchService';
import { getTrainerAreaTabs, getTrainerSearchContent } from './trainerSearch.content';
import { getBioReviewContent } from './bioReview.content';
import type { BioDecision, PendingBioDto } from './trainerSearch.types';
import styles from './BioReviewPage.module.css';

/**
 * `P-331` — staff review of trainers' short bios (`F-0401`).
 *
 * Approve publishes the text exactly as shown here; return sends it back with a
 * reason the trainer reads on their profile. Each decision carries the revision
 * this page loaded, so a bio the trainer edited since then is refused (409) and
 * the list reloads, rather than approving words nobody read.
 *
 * The return reason is asked for in a DS `Modal` that names the trainer
 * (`P-395`); the call and its validation are the ones the inline form had.
 */
export default function BioReviewPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getBioReviewContent(locale), [locale]);
  const service = getTrainerSearchService();

  const [items, setItems] = useState<readonly PendingBioDto[] | null>(null);
  const [error, setError] = useState<ExpertHubApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ readonly ok: boolean; readonly text: string } | null>(
    null
  );
  /** The bio whose return dialog is open. */
  const [returning, setReturning] = useState<PendingBioDto | null>(null);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  /** A failed return, shown in the dialog that is still open. */
  const [dialogFailed, setDialogFailed] = useState(false);
  const bannerRef = useRef<HTMLDivElement>(null);

  /*
   * A decided bio leaves the list, and its buttons with it: focus goes to the
   * outcome rather than being dropped on the page. This runs after the dialog
   * has handed focus back to a trigger that no longer exists.
   */
  useEffect(() => {
    if (feedback?.ok === true) {
      bannerRef.current?.focus();
    }
  }, [feedback]);

  const closeReturn = () => {
    setReturning(null);
    setNoteError(null);
    setDialogFailed(false);
  };

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setError(null);
    void service.getPendingBios().then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setItems(result.value);
      } else {
        setError(result.error);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  const decide = async (bio: PendingBioDto, decision: BioDecision) => {
    if (decision === 'return' && note.trim() === '') {
      setNoteError(content.noteRequired);
      return;
    }
    setBusy(true);
    setFeedback(null);
    setDialogFailed(false);
    const result = await service.decideBio(bio.trainerId, decision, note.trim(), bio.revision);
    setBusy(false);
    if (result.ok) {
      setItems(result.value);
      setReturning(null);
      setNote('');
      setNoteError(null);
      setFeedback({
        ok: true,
        text:
          decision === 'approve'
            ? content.approved(bio.trainerName)
            : content.returned(bio.trainerName),
      });
      return;
    }
    if (result.error.status === 409) {
      setFeedback({ ok: false, text: content.conflict });
      closeReturn();
      setReloadKey((key) => key + 1);
      return;
    }
    if (decision === 'return') {
      setDialogFailed(true);
      return;
    }
    setFeedback({ ok: false, text: content.failed });
  };

  const failure = error == null ? null : describeLoadFailure(error, locale, content.loadError);

  return (
    <WorkspacePage labelledBy="eh-bio-review-title">
      <PageHead
        tone="brand"
        titleId="eh-bio-review-title"
        title={content.title}
        lead={content.lead}
      />

      {/* The pending count is known here, and only here (it is this page's list). */}
      <SectionTabs
        label={getTrainerSearchContent(locale).sectionNavLabel}
        current="bios"
        tabs={getTrainerAreaTabs(
          locale,
          items != null && items.length > 0 ? items.length : undefined
        )}
      />

      {feedback != null &&
        (feedback.ok ? (
          <div ref={bannerRef} className={styles.banner} role="status" tabIndex={-1}>
            <IconTile icon="task-done-01" tone="success" />
            <p className={styles.bannerText}>{feedback.text}</p>
          </div>
        ) : (
          <Alert tone="error" role="alert">
            {feedback.text}
          </Alert>
        ))}

      <Panel
        title={content.listLabel}
        titleId="eh-bio-review-list"
        icon="note-edit"
        actions={
          items != null && items.length > 0 ? (
            <Tag variant="warning" size="sm">
              {content.count(formatNumber(items.length, locale))}
            </Tag>
          ) : undefined
        }
        flush={failure == null && items != null && items.length > 0}
      >
        {failure != null ? (
          <ErrorState
            title={failure.title}
            description={failure.body}
            onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
            retryLabel={content.retry}
          />
        ) : items == null ? (
          <Loading variant="skeleton" lines={4} label={content.listLabel} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Icon name="task-done-01" size="featured" tone="primary" decorative />}
            title={content.empty.title}
            description={content.empty.body}
          />
        ) : (
          <ul className={styles.list} aria-label={content.listLabel}>
            {items.map((bio) => (
              <li key={bio.trainerId} className={styles.row}>
                {/* Who sent it, when, and where the text came from. */}
                <div className={styles.who}>
                  <Avatar name={bio.trainerName} size="md" decorative />
                  <div className={styles.whoText}>
                    <Typography as="h3" variant="text-sm" weight="bold" className={styles.name}>
                      {bio.trainerName}
                    </Typography>
                    {bio.submittedAt != null && (
                      <Typography as="p" variant="text-xs" color="muted" className={styles.date}>
                        {content.submittedAt(formatDate(bio.submittedAt, locale))}
                      </Typography>
                    )}
                    <div>
                      <Tag variant="neutral" size="sm">
                        {bio.draftSource === 'ai' ? content.sourceAi : content.sourceTrainer}
                      </Tag>
                    </div>
                  </div>
                </div>

                {/* The new text, and the one it would replace. */}
                <div className={styles.texts}>
                  <Typography as="p" variant="text-md" className={styles.draft}>
                    {bio.draft}
                  </Typography>
                  {bio.published != null && (
                    <div className={styles.published}>
                      <Typography as="h4" variant="text-xs" weight="bold" color="muted">
                        {content.publishedNow}
                      </Typography>
                      <Typography as="p" variant="text-sm" color="muted">
                        {bio.published}
                      </Typography>
                    </div>
                  )}
                </div>

                <div className={styles.decide}>
                  <Button
                    variant="primary"
                    size="md"
                    disabled={busy}
                    iconStart={<Icon name="task-done-01" size="sm" decorative />}
                    onClick={() => void decide(bio, 'approve')}
                  >
                    {content.approve}
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={busy}
                    iconStart={<Icon name="note-edit" size="sm" decorative />}
                    aria-haspopup="dialog"
                    onClick={() => {
                      setReturning(bio);
                      setNote('');
                      setNoteError(null);
                      setDialogFailed(false);
                    }}
                  >
                    {content.returnAction}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* P-395 — the return reason, in a dialog that names whose bio it is. */}
      <Modal
        open={returning != null}
        onClose={closeReturn}
        title={content.returnAction}
        dismissLabel={content.cancel}
        dismissOnScrimClick={!busy}
        footer={
          <div className={styles.actions}>
            <Button
              variant="primary"
              size="md"
              disabled={busy}
              onClick={() => returning != null && void decide(returning, 'return')}
            >
              {content.confirmReturn}
            </Button>
            <Button variant="tertiary" size="md" disabled={busy} onClick={closeReturn}>
              {content.cancel}
            </Button>
          </div>
        }
      >
        {returning != null && (
          <div className={styles.returnForm}>
            {/* The trainer chip: who, and where the text came from. */}
            <div className={styles.chip}>
              <Avatar name={returning.trainerName} size="sm" decorative />
              <Typography as="p" variant="text-sm" weight="bold" className={styles.name}>
                {returning.trainerName}
              </Typography>
              <Tag variant="neutral" size="sm">
                {returning.draftSource === 'ai' ? content.sourceAi : content.sourceTrainer}
              </Tag>
            </div>
            {dialogFailed && (
              <Alert tone="error" role="alert">
                {content.failed}
              </Alert>
            )}
            <Textarea
              label={content.noteLabel}
              helperText={content.noteHelper}
              errorText={noteError ?? undefined}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              requiredField
              disabled={busy}
            />
          </div>
        )}
      </Modal>
    </WorkspacePage>
  );
}
