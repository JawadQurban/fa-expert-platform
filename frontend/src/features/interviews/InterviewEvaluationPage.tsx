import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading } from '@ds/composite';
import { Button, Tag, Typography } from '@ds/primitives';
import type { TagVariant } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import { getApplicationDetailContent } from '../applications/applicationDetail.content';
import { StatusTimeline } from '../applications/components/StatusTimeline';
import { expertHubPaths } from '../../app/router/paths';
import { getInterviewsContent } from './interviews.content';
import { getInterviewService } from './interviewService';
import type {
  InterviewDetailDto,
  InterviewEvaluationInput,
  InterviewPhase,
  PostInterviewDecisionInput,
  RescheduleInput,
} from './interview.types';
import { SLOT_TOO_SOON } from './interview.types';
import { CommitteeResponseList } from './components/CommitteeResponseList';
import { InterviewEvaluationForm } from './components/InterviewEvaluationForm';
import { InterviewResultPanel } from './components/InterviewResultPanel';
import { PostInterviewDecisionPanel } from './components/PostInterviewDecisionPanel';
import { RescheduleDialog } from './components/RescheduleDialog';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { IconTile } from '../../shared/workspace/IconTile';
import { Panel } from '../../shared/workspace/Panel';
import styles from './InterviewEvaluationPage.module.css';
import { formatDate } from '../../shared/formatting';

/**
 * EH-INT-04 — **Interview Evaluation & Post-Interview Decision**
 * (`/expert-hub/internal/applications/:id/interview`, staff). Journey **J-07**,
 * plus the staff half of **J-06** (reschedule).
 *
 * The page is built around the ticket created in J-06/F2: committee members open
 * it to file their individual evaluation (or mark non-attendance), the result is
 * consolidated only once every assigned member has responded (`BR-0220`), and
 * the screening decision-maker then forwards to the approval committee or
 * rejects directly (`BR-0208`).
 *
 * Reading order (SR-Int-*-v2, P-395): the brand record hero, the banners that
 * need attention (your recorded evaluation, the applicant's reschedule
 * request, the meeting being over), then a main column with the «تذكرة
 * المقابلة» card (its number, the time, the services, the Teams link, the
 * phase and the reschedule action), *your* evaluation and the consolidated
 * result, and a side column with the decision and the other members'
 * responses — evidence first in the DOM.
 * Every capability boundary (`canEvaluate`, `canDecide`, `canReschedule`) is
 * **server-decided** and simply rendered — the frontend never infers authority
 * from a role string.
 *
 * Consumes only `interviewService` (mock now, Expert Hub API later); the Teams
 * meeting link is data on the ticket, never a call from this app (Teams is not
 * yet in the CAP-12 integration table).
 */

type Phase = 'loading' | 'error' | 'not-found' | 'unauthorized' | 'session' | 'ready';

/** BUG-032 — the derived interview state, by text + Tag variant, never colour alone. */
const PHASE_VARIANT: Readonly<Record<InterviewPhase, TagVariant>> = {
  'awaiting-selection': 'warning',
  scheduled: 'information',
  'in-progress': 'information',
  ended: 'neutral',
  completed: 'success',
};

/** What the viewer just did, so the page can confirm it in place. */
type Ack = 'evaluation' | 'non-attendance' | null;

export default function InterviewEvaluationPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getInterviewsContent(locale), [locale]);
  /** «مراحل الطلب» — the applicant timeline's stage names, shared vocabulary. */
  const stageContent = useMemo(() => getApplicationDetailContent(locale), [locale]);
  const { id = '' } = useParams<{ id: string }>();

  const [phase, setPhase] = useState<Phase>('loading');
  const [detail, setDetail] = useState<InterviewDetailDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [ack, setAck] = useState<Ack>(null);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void getInterviewService()
      .getInterviewDetail(id)
      .then((response) => {
        if (cancelled) {
          return;
        }
        if (response.ok) {
          setDetail(response.value);
          setPhase('ready');
          return;
        }
        const status = response.error.status;
        setPhase(
          status === 404
            ? 'not-found'
            : status === 401
              ? 'session'
              : status === 403
                ? 'unauthorized'
                : 'error'
        );
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  useEffect(() => {
    if (detail != null) {
      document.title = content.documentTitle(detail.reference);
    }
  }, [content, detail]);

  useEffect(() => {
    document.getElementById('eh-interview-title')?.focus();
  }, [detail?.applicationId]);

  const handleEvaluation = (input: InterviewEvaluationInput) => {
    setSubmitting(true);
    setSubmitError(false);
    void getInterviewService()
      .submitEvaluation(id, input)
      .then((response) => {
        setSubmitting(false);
        if (!response.ok) {
          setSubmitError(true);
          return;
        }
        // The server returns the refreshed state — a submission may be the one
        // that completes the committee and produces the result (`BR-0220`).
        setDetail(response.value);
        setAck(input.kind === 'did-not-attend' ? 'non-attendance' : 'evaluation');
      });
  };

  const handleDecision = (input: PostInterviewDecisionInput) => {
    setSubmitting(true);
    setSubmitError(false);
    void getInterviewService()
      .submitDecision(id, input)
      .then((response) => {
        setSubmitting(false);
        if (!response.ok) {
          setSubmitError(true);
          return;
        }
        setDetail((current) =>
          current == null ? current : { ...current, decision: response.value }
        );
      });
  };

  const handleReschedule = (input: RescheduleInput) => {
    setSubmitting(true);
    setSubmitError(false);
    setRescheduleError(null);
    void getInterviewService()
      .requestReschedule(id, input)
      .then((response) => {
        setSubmitting(false);
        if (!response.ok) {
          // Said inside the dialog the person is still looking at — the page
          // alert sits behind the modal. BUG-056's refusal is named exactly.
          setRescheduleError(
            response.error.message === SLOT_TOO_SOON
              ? content.rescheduleDialog.slotTooSoon
              : content.errors.submitBody
          );
          return;
        }
        setDetail(response.value);
        setRescheduleOpen(false);
      });
  };

  if (phase === 'loading') {
    return (
      <WorkspacePage label={content.eyebrow}>
        <Loading variant="skeleton" lines={8} label={content.eyebrow} />
      </WorkspacePage>
    );
  }

  if (phase !== 'ready' || detail == null) {
    const copy =
      phase === 'not-found'
        ? { title: content.errors.notFoundTitle, body: content.errors.notFoundBody }
        : phase === 'unauthorized'
          ? { title: content.errors.unauthorizedTitle, body: content.errors.unauthorizedBody }
          : phase === 'session'
            ? { title: content.errors.sessionTitle, body: content.errors.sessionBody }
            : { title: content.errors.loadTitle, body: content.errors.loadBody };
    return (
      <PageLoadError
        title={copy.title}
        body={copy.body}
        kind={phase === 'not-found' ? 'notFound' : 'error'}
        onRetry={phase === 'error' ? () => setReloadKey((key) => key + 1) : undefined}
        retryLabel={content.errors.retry}
        action={
          <Button variant="secondary" size="md" href={expertHubPaths.internalApplications}>
            {content.backToInbox}
          </Button>
        }
      />
    );
  }

  const { viewer, ticket } = detail;
  const resultReady = detail.result != null;
  const formatSlot = (iso: string) =>
    formatDate(new Date(iso), locale, { dateStyle: 'full', timeStyle: 'short' });
  // RUN-021 — a proposal is not a fixed time: until the applicant picks, the
  // head says so and lists what was proposed, exactly as entered.
  const scheduled =
    ticket.scheduledAt != null
      ? formatSlot(ticket.scheduledAt)
      : content.ticket.awaitingSelection(
          ticket.proposedSlots.map(formatSlot).join(locale === 'ar' ? '، ' : ', ')
        );
  // BUG-053 — once the time is over, nobody is offered a way into the
  // meeting: the link goes for every viewer, and the head says why.
  const meetingOver = detail.status === 'ended' || detail.status === 'completed';
  const joinUrl = meetingOver ? null : ticket.meetingUrl;
  const blocked =
    viewer.evaluationBlockedReason == null || viewer.evaluationBlockedReason === 'not-member'
      ? null
      : content.evaluation.blocked[viewer.evaluationBlockedReason];

  const decisionPanel = (viewer.canDecide || viewer.canReject === true) && (
    <PostInterviewDecisionPanel
      services={detail.acceptedServices}
      fullNoShow={viewer.fullNoShow === true}
      rejectOnly={!viewer.canDecide && viewer.canReject === true}
      resultReady={resultReady}
      result={detail.result}
      exemptedServices={detail.exemptedServices}
      decision={detail.decision}
      applicationId={detail.applicationId}
      content={content}
      locale={locale}
      submitting={submitting}
      onSubmit={handleDecision}
      onReschedule={viewer.canReschedule ? () => setRescheduleOpen(true) : undefined}
    />
  );

  return (
    <>
      {/* The brand hero is itself a region named by the <h1>; the page region
          takes the stage name so the two landmarks stay distinct. */}
      <WorkspacePage label={content.eyebrow}>
        <Breadcrumbs
          items={[
            { label: content.inboxCrumb, href: expertHubPaths.internalApplications },
            {
              label: detail.reference,
              href: expertHubPaths.internalApplicationDetail(detail.applicationId),
            },
            { label: content.eyebrow },
          ]}
          label={content.backToInbox}
        />

        <RecordHead
          tone="brand"
          titleId="eh-interview-title"
          eyebrow={content.eyebrow}
          title={detail.applicantName}
          person={detail.applicantName}
          facts={[
            {
              id: 'reference',
              label: content.referenceLabel,
              value: <bdi>{detail.reference}</bdi>,
            },
          ]}
        />

        {/* «مراحل الطلب» (P-395) — the stages as the server derives them. */}
        <Panel>
          <StatusTimeline timeline={detail.timeline} content={stageContent} />
        </Panel>

        {/* SR-Int-Forwarded-v2 — a recorded decision is the page's outcome:
            its banner leads, with the onward step in it. */}
        {detail.decision != null && decisionPanel}

        {/* SR-Int-Submitted-v2 — what the viewer just did, confirmed at the top. */}
        {ack != null && (
          <Alert
            tone="success"
            surface="tinted"
            title={
              ack === 'non-attendance'
                ? content.evaluation.nonAttendanceRecordedTitle
                : content.evaluation.submittedTitle
            }
            role="status"
          >
            {ack === 'non-attendance'
              ? content.evaluation.nonAttendanceRecordedBody
              : content.evaluation.submittedBody}
          </Alert>
        )}

        {/* SR-Int-ReschedReq-v2 — the applicant asked for other times; the
            reschedule action is on the ticket card right under it. */}
        {detail.rescheduleRequest != null && (
          <Alert
            tone="warning"
            surface="tinted"
            title={content.ticket.rescheduleRequestedTitle}
            role="status"
          >
            {content.ticket.rescheduleRequestedBody(detail.rescheduleRequest.note)}
          </Alert>
        )}

        {meetingOver && (
          <Alert tone="info" surface="tinted" role="note" title={content.ticket.endedTitle}>
            {content.ticket.endedBody}
          </Alert>
        )}

        {submitError && (
          <Alert tone="error" surface="tinted" title={content.errors.submitTitle} role="alert">
            {content.errors.submitBody}
          </Alert>
        )}

        {/*
          SR-Int-*-v2 [P] — the ticket, your evaluation and the result in the
          main column; the decision and the committee's responses in a side
          column on the end side. Evidence first in the DOM (P-395): reading and
          focus order reach the result before the decision taken on it. No CSS
          reordering; the columns stack on a narrow screen.
        */}
        <div className={styles.split}>
          <div className={styles.mainColumn}>
            {/* J-06/F2 — the ticket every evaluation is filed against: its number,
                the confirmed time, the services, and the Teams link or its pending
                state. A `null` link is stated, never faked. */}
            <Panel
              title={content.ticket.heading}
              titleId="eh-interview-ticket"
              icon="co-present"
              actions={
                <>
                  <Tag variant={PHASE_VARIANT[detail.status]} size="sm">
                    {content.ticket.phases[detail.status]}
                  </Tag>
                  {ticket.rescheduleCount > 0 && (
                    <Tag variant="information" size="sm">
                      {content.ticket.rescheduledCount(ticket.rescheduleCount)}
                    </Tag>
                  )}
                  {viewer.canReschedule && (
                    <Button variant="secondary" size="sm" onClick={() => setRescheduleOpen(true)}>
                      {content.ticket.reschedule}
                    </Button>
                  )}
                </>
              }
            >
              <dl className={styles.ticketFacts}>
                <div className={styles.ticketFact}>
                  <IconTile icon="note-01" />
                  <dt>{content.ticket.numberLabel}</dt>
                  <dd>
                    <bdi>{ticket.number}</bdi>
                  </dd>
                </div>
                <div className={styles.ticketFact}>
                  <IconTile icon="task-daily-01" />
                  <dt>{content.ticket.scheduledLabel}</dt>
                  <dd>{ticket.scheduledAt != null ? scheduled : '—'}</dd>
                </div>
                <div className={styles.ticketFact}>
                  <IconTile icon="task-done-01" />
                  <dt>{content.ticket.servicesLabel}</dt>
                  <dd>
                    {detail.acceptedServices
                      .map((service) => content.services[service])
                      .join(locale === 'ar' ? '، ' : ', ')}
                  </dd>
                </div>
                <div className={styles.ticketFact}>
                  <IconTile icon="presentation-online" />
                  <dt>{content.ticket.meetingLabel}</dt>
                  <dd>
                    {joinUrl != null ? (
                      <Button variant="secondary" size="sm" href={joinUrl}>
                        {content.ticket.join}
                      </Button>
                    ) : ticket.meetingUrl == null && !meetingOver ? (
                      <span className={styles.muted}>{content.ticket.meetingPending}</span>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
              </dl>
              {ticket.scheduledAt == null && <p className={styles.ticketNote}>{scheduled}</p>}
            </Panel>

            {/* J-07/F1 — your own independent evaluation. */}
            {ack != null ? null : viewer.canEvaluate ? (
              <InterviewEvaluationForm
                services={detail.acceptedServices}
                model={detail.model}
                content={content}
                locale={locale}
                submitting={submitting}
                onSubmit={handleEvaluation}
              />
            ) : (
              /* RUN-002 — the server says WHY; «not a member» only when it is true.
                 SR-Int-Awaiting/Scheduled-v2: a gate, drawn as an empty state. */
              <Panel
                title={content.evaluation.heading}
                titleId="eh-interview-own"
                icon="task-edit-01"
              >
                <div className={styles.gate} role="status">
                  <IconTile icon="task-daily-01" tone="info" size="lg" />
                  <div className={styles.gateText}>
                    <Typography as="p" variant="text-md" weight="bold">
                      {blocked?.title ?? content.evaluation.notAMemberTitle}
                    </Typography>
                    <Typography as="p" variant="text-sm" color="muted">
                      {blocked?.body(scheduled) ?? content.evaluation.notAMemberBody}
                    </Typography>
                  </div>
                </div>
              </Panel>
            )}

            {/* J-07/F2 — consolidated result, or a named pending state. */}
            <InterviewResultPanel
              result={detail.result}
              committee={detail.committee}
              content={content}
              locale={locale}
            />
          </div>
          <div className={styles.sideColumn}>
            {/* J-07/F3 — restricted to the screening decision-maker (`BR-0208`). */}
            {detail.decision == null && decisionPanel}
            {/*
              J-07/F2/AC-1 — who is still outstanding, and why nothing is calculated.

              The other members' responses are reference material, so they sit
              behind a disclosure under your own evaluation rather than above it.
              It shows names and response states only — never another member's
              scores — so `BR-0203`'s independent judgement is not at stake.
            */}
            {/* RUN-036 — open by default: a closed card read as an empty section.
                It lists who responded, never a score, so BR-0203 is unaffected. */}
            <details className={styles.committeeDisclosure} open>
              <summary className={styles.committeeSummary}>
                <IconTile icon="co-present" />
                <Typography as="span" variant="text-md" weight="bold">
                  {content.committee.heading}
                </Typography>
              </summary>
              <div className={styles.committeeBody}>
                <CommitteeResponseList
                  committee={detail.committee}
                  viewerMemberId={viewer.memberId}
                  content={content}
                  locale={locale}
                />
              </div>
            </details>
          </div>
        </div>
      </WorkspacePage>

      <RescheduleDialog
        open={rescheduleOpen}
        content={content}
        locale={locale}
        submitting={submitting}
        serverError={rescheduleError}
        onClose={() => {
          setRescheduleOpen(false);
          setRescheduleError(null);
        }}
        onSubmit={handleReschedule}
      />
    </>
  );
}
