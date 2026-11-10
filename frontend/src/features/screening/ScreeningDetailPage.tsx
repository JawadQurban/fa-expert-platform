import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading, Tabs } from '@ds/composite';
import { Button, Typography } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import { getApplicationDetailContent } from '../applications/applicationDetail.content';
import { StatusTimeline } from '../applications/components/StatusTimeline';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import { ApplicationStatusBadge } from '../applications/components/ApplicationStatusBadge';
import { getScreeningContent } from './screening.content';
import { getScreeningService } from './screeningService';
import type {
  ScreeningDecisionInput,
  ScreeningDecisionSummaryDto,
  ScreeningDetailDto,
} from './screening.types';
import { ApplicationSectionsReview } from './components/ApplicationSectionsReview';
import { QualitativeInsightPanel } from './components/QualitativeInsightPanel';
import { slotInputToInstant } from '../interviews/components/InterviewSlotsField';
import { SLOT_TOO_SOON } from '../interviews/interview.types';
import { RecordedDecision } from './components/RecordedDecision';
import { ScreeningAttachments } from './components/ScreeningAttachments';
import { ScreeningDecisionPanel } from './components/ScreeningDecisionPanel';
import { ServiceScorePanel } from './components/ServiceScorePanel';
import { SlaBadge } from '../../shared/components/SlaBadge';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { Panel } from '../../shared/workspace/Panel';
import styles from './ScreeningDetailPage.module.css';
import { formatDate as formatLocaleDate } from '../../shared/formatting';

/**
 * EH-INT-03 — **Application Insight Page** (`/expert-hub/internal/applications/:id`,
 * screening manager). Journeys **J-05** (Screening & Initial Decision) and
 * **J-08** (Interview Exemption).
 *
 * J-05/F2 asks for one page consolidating everything needed to decide: the
 * requested services, the per-service objective score, the assistive AI reading
 * of the qualitative answers, the form section by section, the attachments, and
 * this application's SLA — with the decision itself taken here (AC-7).
 *
 * Laid out as SR-App-v2 (P-395): the brand record hero (stage eyebrow, status
 * and SLA beside the name, a labelled meta grid), then the evidence in one
 * tabbed card with the decision in a side column beside it. Evidence comes
 * first in the DOM (P-395 reverses the earlier action-first ruling); once a
 * decision is recorded the page is one column under the outcome banner.
 * The score and the AI reading are separate components consuming separate
 * contract fields, so `BR-0201`/`BR-0202` hold structurally rather than by
 * layout convention.
 *
 * Consumes **only** `screeningService` (mock now, Expert Hub API later); no
 * FAST / MTM / ERP / SSO calls. The evaluation model is configuration served to
 * the page (`BR-0203`), never logic in it — weights and thresholds stay open
 * under `DM-GAP-02`.
 */

type Phase = 'loading' | 'error' | 'not-found' | 'unauthorized' | 'session' | 'ready';

function formatDate(iso: string, locale: Locale): string {
  return formatLocaleDate(new Date(iso), locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function ScreeningDetailPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getScreeningContent(locale), [locale]);
  /** «مراحل الطلب» — the applicant timeline's stage names, shared vocabulary. */
  const stageContent = useMemo(() => getApplicationDetailContent(locale), [locale]);
  const { id = '' } = useParams<{ id: string }>();

  const [phase, setPhase] = useState<Phase>('loading');
  const [detail, setDetail] = useState<ScreeningDetailDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  // `slot-too-soon` (BUG-056) is named; anything else is the generic failure.
  const [submitError, setSubmitError] = useState<false | 'generic' | 'slot-too-soon'>(false);
  /** Set once a decision is recorded in this session — replaces the panel. */
  const [recorded, setRecorded] = useState<ScreeningDecisionSummaryDto | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void getScreeningService()
      .getScreeningDetail(id)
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
    document.getElementById('eh-screening-title')?.focus();
  }, [detail?.id]);

  const handleSubmit = (decision: ScreeningDecisionInput) => {
    setSubmitting(true);
    setSubmitError(false);
    /*
     * D-03 — the slot picker yields local wall-clock with no offset. Sent as
     * written, 09:00 in Riyadh was stored as 09:00 UTC and shown back to the
     * applicant as 12:00. The browser is the only layer that knows which
     * timezone the person meant, so the conversion belongs here and the API
     * only ever receives instants.
     */
    const withInstants: ScreeningDecisionInput =
      decision.kind === 'accept'
        ? {
            ...decision,
            // P-384 — the slots belong to the application's one interview.
            interview:
              decision.interview == null
                ? null
                : {
                    ...decision.interview,
                    slots: decision.interview.slots.map(slotInputToInstant),
                  },
          }
        : decision;
    void getScreeningService()
      .submitDecision(id, withInstants)
      .then((response) => {
        setSubmitting(false);
        if (!response.ok) {
          setSubmitError(response.error.message === SLOT_TOO_SOON ? 'slot-too-soon' : 'generic');
          return;
        }
        const result = response.value;
        setRecorded({
          kind: decision.kind,
          decidedAt: result.decidedAt,
          // Attributed server-side to the acting user; the mock echoes the role.
          decidedByName: content.eyebrow,
          acceptedServices: result.acceptedServices,
          autoRejectedServices: result.autoRejectedServices,
          exemptedServices: result.exemptedServices,
          rejectionReason: decision.kind === 'reject' ? decision.reason : null,
        });
        // The decision moved the application to another stage, and the reply
        // says WHICH — J-08's exemption path goes straight to the committee,
        // everything else to the interview. Taking the server's answer keeps
        // the onward link right without this component re-deriving the rule.
        setDetail((current) => (current == null ? current : { ...current, status: result.status }));
      });
  };

  /**
   * Where this application actually is now. Screening is the first internal
   * stage and the inbox lands here for every application, so a decided one
   * has to point onward. Null while screening is still the current stage —
   * there is nowhere else to be yet.
   */
  const nextStage = ((): { readonly href: string; readonly label: string } | null => {
    if (detail == null) {
      return null;
    }
    switch (detail.status) {
      case 'interview-scheduled':
      case 'interview-completed':
        return {
          href: expertHubPaths.internalApplicationInterview(detail.id),
          label: content.goToInterview,
        };
      // Once the committee approved, the agreement is the live stage: its
      // signers need not hold the committee feature (F-0204) to reach it.
      case 'approval-in-progress':
        if (detail.committeeApproved) {
          return {
            href: expertHubPaths.internalApplicationAgreement(detail.id),
            label: content.goToAgreement,
          };
        }
        return {
          href: expertHubPaths.internalApplicationCommittee(detail.id),
          label: content.goToCommittee,
        };
      // Approved, waiting on the agreement, or already active: J-10 is the
      // page that prepares it and the one that shows what was prepared.
      case 'approved':
      case 'agreement-pending':
      case 'active':
        return {
          href: expertHubPaths.internalApplicationAgreement(detail.id),
          label: content.goToAgreement,
        };
      default:
        return null;
    }
  })();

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
    const notFound = phase === 'not-found';
    return (
      <PageLoadError
        title={copy.title}
        body={copy.body}
        kind={notFound ? 'notFound' : 'error'}
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: content.inboxCrumb, href: expertHubPaths.internalApplications }]}
            label={content.backToInbox}
          />
        }
        onRetry={phase === 'error' ? () => setReloadKey((key) => key + 1) : undefined}
        retryLabel={content.errors.retry}
        action={
          // SR-App-NotFound-v2: with nothing to retry, the way back is the
          // page's one action, so it is the primary.
          <Button
            variant={notFound ? 'primary' : 'secondary'}
            size="md"
            href={expertHubPaths.internalApplications}
          >
            {content.backToInbox}
          </Button>
        }
      />
    );
  }

  // ⚠️ `null` while `SLA-0202` has no duration — J-05 never states one, and the
  // deadline console is where it would be set (`BR-0705`). The page says the
  // deadline is unconfigured rather than showing a number nobody approved.
  const slaCopy =
    detail.sla == null
      ? null
      : detail.sla.state === 'breached'
        ? content.sla.overdue(Math.abs(detail.sla.daysRemaining))
        : content.sla.remaining(Math.max(detail.sla.daysRemaining, 0));

  const decisionSummary = recorded ?? detail.decision;
  const showDecisionPanel = decisionSummary == null && detail.decisionPending;
  /** An interview exists only once screening scheduled one (J-05/F5/AC-5). */
  const onward =
    nextStage != null ? (
      <Button variant="primary" size="md" href={nextStage.href}>
        {nextStage.label}
      </Button>
    ) : undefined;
  const hasInterview =
    detail.status === 'interview-scheduled' || detail.status === 'interview-completed';

  /*
   * The review material, tabbed inside one card. Read end to end this page ran
   * past 3,300px; the review sections become panels so the evidence stays
   * compact. Each panel keeps its section heading for the outline; the tab
   * already names it on screen.
   */
  const evidence = (
    <Panel flush>
      <Tabs
        label={content.reviewTabsLabel}
        className={styles.reviewTabs}
        items={[
          {
            id: 'eh-screening-tab-assessment',
            label: content.scores.heading,
            content: (
              <>
                {/* J-05/F3 — the official score, one block per service (never combined). */}
                <section className={styles.block} aria-labelledby="eh-screening-scores">
                  <Typography as="h2" id="eh-screening-scores" className="fads-visually-hidden">
                    {content.scores.heading}
                  </Typography>
                  <Typography as="p" variant="text-xs" color="muted">
                    {content.scores.description} {content.scores.perServiceNote}
                  </Typography>
                  <div className={styles.scoreGrid}>
                    {detail.scores.map((score) => (
                      <ServiceScorePanel
                        key={score.service}
                        score={score}
                        content={content}
                        locale={locale}
                      />
                    ))}
                  </div>
                </section>

                {/* J-05/F4 — assistive only, structurally separate from the score above. */}
                <section className={styles.block} aria-labelledby="eh-screening-insight">
                  <Typography as="h2" id="eh-screening-insight" className="fads-visually-hidden">
                    {content.insight.heading}
                  </Typography>
                  <QualitativeInsightPanel
                    insight={detail.insight}
                    sections={detail.sections}
                    content={content}
                    locale={locale}
                  />
                </section>
              </>
            ),
          },
          {
            id: 'eh-screening-tab-form',
            label: content.form.heading,
            content: (
              /* J-05/F2/AC-2 — the form, section by section, field by field. */
              <section className={styles.block} aria-labelledby="eh-screening-form">
                <Typography as="h2" id="eh-screening-form" className="fads-visually-hidden">
                  {content.form.heading}
                </Typography>
                <Typography as="p" variant="text-xs" color="muted">
                  {content.form.description}
                </Typography>
                <ApplicationSectionsReview
                  sections={detail.sections}
                  content={content}
                  locale={locale}
                />
              </section>
            ),
          },
          {
            id: 'eh-screening-tab-attachments',
            label: content.attachments.heading,
            content: (
              /* J-05/F2/AC-8 — attachments browsable from this page. */
              <section className={styles.block} aria-labelledby="eh-screening-attachments">
                <Typography as="h2" id="eh-screening-attachments" className="fads-visually-hidden">
                  {content.attachments.heading}
                </Typography>
                <Typography as="p" variant="text-xs" color="muted">
                  {content.attachments.description}
                </Typography>
                <ScreeningAttachments
                  attachments={detail.attachments}
                  content={content}
                  locale={locale}
                />
              </section>
            ),
          },
        ]}
      />
    </Panel>
  );

  return (
    // The brand record hero is itself a region named by the <h1>; the page
    // region takes the stage name so the two landmarks stay distinct.
    <WorkspacePage label={content.eyebrow}>
      <Breadcrumbs
        items={[
          { label: content.inboxCrumb, href: expertHubPaths.internalApplications },
          { label: detail.reference },
        ]}
        label={content.backToInbox}
      />

      {/* Identity — applicant, reference, submission, services, source, SLA (F2/AC-1, AC-6). */}
      <RecordHead
        tone="brand"
        titleId="eh-screening-title"
        eyebrow={content.eyebrow}
        title={detail.applicantName}
        person={detail.applicantName}
        meta={[
          detail.sla == null || slaCopy == null
            ? content.sla.notConfigured
            : `${slaCopy} · ${content.sla.dueOn(formatDate(detail.sla.dueAt, locale))}`,
        ]}
        facts={[
          { id: 'reference', label: content.referenceLabel, value: <bdi>{detail.reference}</bdi> },
          {
            id: 'services',
            label: content.servicesLabel,
            value: detail.services
              .map((service) => content.services[service])
              .join(locale === 'ar' ? '، ' : ', '),
          },
          {
            id: 'submitted',
            label: content.submittedLabel,
            value: formatDate(detail.submittedAt, locale),
          },
          { id: 'source', label: content.sourceLabel, value: content.sources[detail.source] },
        ]}
        tags={
          <ApplicationStatusBadge status={detail.status} label={content.statuses[detail.status]} />
        }
        end={
          detail.sla != null && (
            <SlaBadge state={detail.sla.state} label={content.sla.labels[detail.sla.state]} />
          )
        }
        actions={
          /* Once screening has produced an interview, EH-INT-04 is the next
             stop — linked from here so the accreditation chain is walkable
             rather than reachable only by typing a URL. */
          hasInterview ? (
            <Button
              variant="secondary"
              onColor
              size="md"
              href={expertHubPaths.internalApplicationInterview(detail.id)}
            >
              {content.goToInterview}
            </Button>
          ) : undefined
        }
      />

      {/* «مراحل الطلب» (P-395) — the stages as the server derives them. */}
      <Panel>
        <StatusTimeline timeline={detail.timeline} content={stageContent} />
      </Panel>

      {decisionSummary != null ? (
        /*
         * SR-App-Recorded-v2 — the outcome banner above the evidence, single
         * column. The inbox opens THIS page for an application at any stage,
         * so once screening is behind it the reader is handed on: the onward
         * step sits in the banner (reported from the testing server: bank data
         * was complete and nothing led to J-10).
         */
        <RecordedDecision
          decision={decisionSummary}
          content={content}
          locale={locale}
          action={onward}
        />
      ) : (
        !showDecisionPanel && (
          /* SR-App-Later-v2 — the notice and the onward step as one banner. */
          <section aria-labelledby="eh-screening-decision">
            <Typography as="h2" id="eh-screening-decision" className="fads-visually-hidden">
              {content.decision.heading}
            </Typography>
            <Alert tone="info" surface="tinted" role="status" action={onward}>
              {content.recorded.alreadyScreened}
              {nextStage != null && <> {content.currentStageNote}</>}
            </Alert>
          </section>
        )
      )}

      {showDecisionPanel ? (
        /*
         * J-05/F5 + J-08/F1 — SR-App-v2 [P]: the evidence in the main column
         * and the decision in a side column beside it. P-395 reverses the
         * earlier action-first ruling: the evidence comes first in the DOM, so
         * reading and focus order reach it before the decision it supports.
         * No CSS reordering; the columns stack on a narrow screen.
         */
        <div className={styles.split}>
          <div className={styles.mainColumn}>{evidence}</div>
          <div className={styles.sideColumn}>
            {submitError !== false && (
              <Alert tone="error" surface="tinted" title={content.errors.submitTitle} role="alert">
                {submitError === 'slot-too-soon'
                  ? content.errors.slotTooSoonBody
                  : content.errors.submitBody}
              </Alert>
            )}
            <ScreeningDecisionPanel
              services={detail.services}
              committeePool={detail.committeePool}
              content={content}
              locale={locale}
              submitting={submitting}
              onSubmit={handleSubmit}
            />
          </div>
        </div>
      ) : (
        evidence
      )}
    </WorkspacePage>
  );
}
