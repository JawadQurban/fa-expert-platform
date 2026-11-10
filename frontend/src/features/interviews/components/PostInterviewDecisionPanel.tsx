import { useId, useState } from 'react';
import { Alert, Modal } from '@ds/composite';
import { Button, Select, Textarea, Typography } from '@ds/primitives';
import type { SelectOption } from '@ds/primitives';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../../app/router/paths';
import type { ApplicationService } from '../../applications/application.types';
import { REJECTION_REASONS } from '../../screening/screening.types';
import type { RejectionReasonId } from '../../screening/screening.types';
import type { InterviewsContent } from '../interviews.content';
import { forwardEveryService, noServicePassed, rejectEveryService } from '../interview.types';
import type {
  PostInterviewDecisionInput,
  PostInterviewDecisionSummaryDto,
  ServiceInterviewResultDto,
} from '../interview.types';
import { Panel } from '../../../shared/workspace/Panel';
import styles from './PostInterviewDecisionPanel.module.css';
import { formatDate } from '../../../shared/formatting';

/**
 * J-07/F3 — the post-interview decision, taken for the **whole request**
 * (SR-Int-Result-v2, P-395): two buttons, «تحويل إلى لجنة الاعتماد» and «رفض
 * مباشر», each with its own confirmation dialog, the reason inside the reject
 * one. The server still records the decision per covered service (P-384), so
 * the one decision is sent as the same decision for every service, in one call;
 * services exempted from the interview (J-08) still go on to the committee, so
 * a direct rejection with exempted services is a partial outcome and the
 * dialog and the recorded banner say so.
 * The constraints the journey sets are honoured here:
 *
 * - **Authority is server-decided** (`BR-0208`, AC-1): the page renders this
 *   panel only when `viewer.canDecide` (or, after a no-show reschedule,
 *   `viewer.canReject`) is true, and the panel states that restriction.
 * - **The decision waits for the result** (`BR-0220`): while the result is still
 *   `null`, the choices render disabled with a named reason instead of
 *   disappearing, so the blocker is legible.
 * - **A rejection needs a reason** from the *platform-wide unified* list
 *   (AC-2, `BR-0219`), imported from screening.
 * - **The pass mark is advisory** (P-355): a service below it may still be
 *   forwarded; the confirmation names it.
 * - **After a no-show reschedule** (AC-4) only rejection is open, so forwarding
 *   is disabled.
 * - **A full no-show** (AC-3, SR-Int-NoShow-v2) offers «رفض مباشر» and
 *   «إعادة الجدولة» instead of forwarding.
 */
export function PostInterviewDecisionPanel({
  services,
  resultReady,
  result,
  exemptedServices = [],
  decision,
  applicationId,
  content,
  locale,
  submitting,
  onSubmit,
  fullNoShow = false,
  rejectOnly = false,
  onReschedule,
}: {
  /** The services the one interview covers — each is decided on its own. */
  readonly services: readonly ApplicationService[];
  readonly resultReady: boolean;
  readonly result: readonly ServiceInterviewResultDto[] | null;
  /** Exempted services keep the application forwardable (J-08). */
  readonly exemptedServices?: readonly ApplicationService[];
  readonly decision: PostInterviewDecisionSummaryDto | null;
  /** Used to link on to EH-INT-05 once the application is forwarded. */
  readonly applicationId: string | null;
  readonly content: InterviewsContent;
  readonly locale: Locale;
  readonly submitting: boolean;
  readonly onSubmit: (input: PostInterviewDecisionInput) => void;
  /** J-07/F3/AC-3 — every member marked «did not attend». */
  readonly fullNoShow?: boolean;
  /** J-07/F3/AC-4 — the rescheduled interview has not happened: reject only. */
  readonly rejectOnly?: boolean;
  /** SR-Int-NoShow-v2 — offered beside rejection when every member was absent. */
  readonly onReschedule?: () => void;
}) {
  const copy = content.decision;
  const panelId = useId();
  const [referOpen, setReferOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState<RejectionReasonId | ''>('');
  const [reasonOther, setReasonOther] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const separator = locale === 'ar' ? '، ' : ', ';
  const names = (list: readonly ApplicationService[]) =>
    list.map((service) => content.services[service]).join(separator);

  if (decision != null) {
    const forwarded = decision.kind === 'forward';
    return (
      // SR-Int-Forwarded-v2 — the outcome as one banner, the onward step in it.
      <section aria-labelledby="eh-interview-decision">
        <Typography as="h2" id="eh-interview-decision" className="fads-visually-hidden">
          {copy.heading}
        </Typography>
        <Alert
          tone={forwarded ? 'success' : 'error'}
          surface="tinted"
          title={forwarded ? content.recorded.forwardTitle : content.recorded.rejectTitle}
          role="status"
          action={
            /* A forwarded application continues at EH-INT-05 (J-09) — linked so
               the chain stays walkable rather than ending at a confirmation. */
            forwarded && applicationId != null ? (
              <Button
                variant="primary"
                size="md"
                href={expertHubPaths.internalApplicationCommittee(applicationId)}
              >
                {content.recorded.goToCommittee}
              </Button>
            ) : undefined
          }
        >
          <div className={styles.recordedBody}>
            <Typography as="p" variant="text-sm">
              {forwarded ? content.recorded.forwardBody : content.recorded.rejectBody}
            </Typography>
            {decision.services.length > 0 && (
              <>
                <Typography as="h3" variant="text-sm" weight="bold" id={`${panelId}-recorded`}>
                  {content.recorded.servicesLabel}
                </Typography>
                <ul className={styles.recordedList} aria-labelledby={`${panelId}-recorded`}>
                  {decision.services.map((entry) => (
                    <li key={entry.service}>
                      {entry.kind === 'forward'
                        ? content.recorded.serviceForwarded(content.services[entry.service])
                        : content.recorded.serviceRejected(
                            content.services[entry.service],
                            entry.rejectionReason === 'other' && entry.rejectionReasonText != null
                              ? entry.rejectionReasonText
                              : entry.rejectionReason != null
                                ? content.rejectionReasons[entry.rejectionReason]
                                : '—'
                          )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {forwarded && exemptedServices.length > 0 && (
              <Typography as="p" variant="text-sm">
                {content.recorded.exemptedForwarded(names(exemptedServices))}
              </Typography>
            )}
            <Typography as="p" variant="text-xs" color="muted">
              {content.recorded.decidedBy(
                decision.decidedByName,
                formatDate(new Date(decision.decidedAt), locale, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })
              )}
            </Typography>
          </div>
        </Alert>
      </section>
    );
  }

  const locked = (!resultReady && !rejectOnly) || submitting;
  const nonePassed = noServicePassed(result, exemptedServices);
  const reasonOptions: SelectOption[] = REJECTION_REASONS.map((id) => ({
    value: id,
    label: content.rejectionReasons[id],
  }));

  const forwardedBelowMark = (result ?? [])
    .filter((entry) => entry.passed === false && services.includes(entry.service))
    .map((entry) => entry.service);
  /** J-08 — exempted services still go on, so a rejection is then partial. */
  const partialRejection = exemptedServices.length > 0;

  const openReject = () => {
    setReason('');
    setReasonOther('');
    setReasonError(null);
    setRejectOpen(true);
  };

  const confirmReject = () => {
    if (reason === '') {
      setReasonError(content.rejectDialog.reasonRequired);
      return;
    }
    if (reason === 'other' && reasonOther.trim() === '') {
      setReasonError(content.rejectDialog.otherRequired);
      return;
    }
    setRejectOpen(false);
    onSubmit(rejectEveryService(services, reason, reasonOther));
  };

  return (
    <Panel
      shape="inline"
      title={copy.heading}
      titleId="eh-interview-decision"
      description={copy.description}
      icon="task-edit-01"
    >
      <Typography as="p" variant="text-xs" color="muted">
        {copy.authorityNote}
      </Typography>

      {/* `BR-0220` — a named blocker beats a vanished control. */}
      {!resultReady && !rejectOnly && (
        <Alert tone="info" surface="tinted" title={copy.blockedTitle} role="status">
          {copy.blockedBody}
        </Alert>
      )}
      {fullNoShow ? (
        <Alert tone="warning" surface="tinted" title={copy.noShowTitle} role="status">
          {copy.noShowBody}
        </Alert>
      ) : (
        nonePassed && (
          <Alert tone="warning" surface="tinted" title={copy.noPassTitle} role="status">
            {copy.noPassBody}
          </Alert>
        )
      )}
      {rejectOnly && (
        <Alert tone="info" surface="tinted" title={copy.rejectOnlyTitle} role="status">
          {copy.rejectOnlyBody}
        </Alert>
      )}

      {/* SR-Int-Result-v2 — one decision for the whole request. */}
      <div className={styles.actions}>
        {fullNoShow && onReschedule != null ? (
          <Button
            variant="secondary"
            size="md"
            fullWidth
            onClick={onReschedule}
            disabled={submitting}
          >
            {content.ticket.reschedule}
          </Button>
        ) : (
          !fullNoShow && (
            <Button
              variant="primary"
              size="md"
              fullWidth
              onClick={() => setReferOpen(true)}
              disabled={locked || rejectOnly}
            >
              {copy.forward}
            </Button>
          )
        )}
        <Button
          variant="secondary"
          destructive
          size="md"
          fullWidth
          onClick={openReject}
          disabled={locked}
        >
          {copy.rejectDirect}
        </Button>
      </div>

      {/* SR-Int-Refer-v2 — «تأكيد التحويل إلى لجنة الاعتماد». */}
      <Modal
        open={referOpen}
        onClose={() => setReferOpen(false)}
        title={content.referDialog.title}
        dismissLabel={content.referDialog.cancel}
        footer={
          <>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setReferOpen(false);
                onSubmit(forwardEveryService(services));
              }}
            >
              {content.referDialog.confirm}
            </Button>
            <Button variant="tertiary" size="md" onClick={() => setReferOpen(false)}>
              {content.referDialog.cancel}
            </Button>
          </>
        }
      >
        <Typography as="p" variant="text-md">
          {content.referDialog.body}
        </Typography>
        {/* P-355 — the pass mark is advisory; the dialog names who is below it. */}
        {forwardedBelowMark.length > 0 && (
          <Alert tone="warning" surface="tinted" role="status">
            {content.referDialog.notPassedNote(names(forwardedBelowMark))}
          </Alert>
        )}
      </Modal>

      {/* SR-Int-Reject-v2 — «تأكيد الرفض المباشر», the reason inside it. */}
      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title={content.rejectDialog.title}
        dismissLabel={content.rejectDialog.cancel}
        footer={
          <>
            <Button variant="primary" destructive size="md" onClick={confirmReject}>
              {content.rejectDialog.confirm}
            </Button>
            <Button variant="tertiary" size="md" onClick={() => setRejectOpen(false)}>
              {content.rejectDialog.cancel}
            </Button>
          </>
        }
      >
        {partialRejection ? (
          /* J-08 — the exempted services keep the application going: a partial
             outcome, said as such rather than as a whole rejection. */
          <>
            <Typography as="p" variant="text-md">
              {content.rejectDialog.rejected(names(services))}
            </Typography>
            <Typography as="p" variant="text-md">
              {content.rejectDialog.exemptedStay(names(exemptedServices))}
            </Typography>
          </>
        ) : (
          <Alert tone="error" role="alert">
            {content.rejectDialog.body}
          </Alert>
        )}
        <div className={styles.dialogField}>
          <Select
            label={content.rejectDialog.reasonLabel}
            placeholder={content.rejectDialog.reasonPlaceholder}
            options={reasonOptions}
            value={reason}
            onValueChange={(value) => {
              setReason(value as RejectionReasonId);
              setReasonError(null);
            }}
            requiredField
            errorText={reason === '' ? (reasonError ?? undefined) : undefined}
          />
        </div>
        {reason === 'other' && (
          <div className={styles.dialogField}>
            <Textarea
              label={content.rejectDialog.otherLabel}
              value={reasonOther}
              onChange={(event) => {
                setReasonOther(event.target.value);
                setReasonError(null);
              }}
              requiredField
              rows={3}
              errorText={reasonError ?? undefined}
            />
          </div>
        )}
      </Modal>
    </Panel>
  );
}
