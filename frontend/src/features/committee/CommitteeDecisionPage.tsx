import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading } from '@ds/composite';
import { Button, Typography } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import { getApplicationDetailContent } from '../applications/applicationDetail.content';
import { StatusTimeline } from '../applications/components/StatusTimeline';
import type { Result } from '@/types';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { expertHubPaths } from '../../app/router/paths';
import { getCommitteeContent } from './committee.content';
import { getCommitteeService } from './committeeService';
import { currentMember } from './committee.types';
import type {
  CommitteeDetailDto,
  FormCommitteeInput,
  MemberDecisionInput,
} from './committee.types';
import { ApprovalSequenceTimeline } from './components/ApprovalSequenceTimeline';
import { BankDataGateCard } from './components/BankDataGateCard';
import { CombinedResultsPanel } from './components/CombinedResultsPanel';
import { MemberDecisionPanel } from './components/MemberDecisionPanel';
import { SequenceFormation } from '../../shared/components/SequenceFormation';
import { buildCommitteeFormationCopy } from './committeeFormationCopy';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import styles from './CommitteeDecisionPage.module.css';

/**
 * EH-INT-05 — **Approval Committee Decision**
 * (`/expert-hub/internal/applications/:id/committee`, staff). Journey **J-09**.
 *
 * The page has two faces driven entirely by server state, not by a local wizard
 * step: before a sequence exists the creator forms one (F2); once it is running
 * everyone sees the same timeline, and only the member whose turn it is gets a
 * decision panel (F4/AC-2, P-J9 `viewer.canDecide`).
 *
 * Laid out as SR-Com-*-v2 (P-395): the applicant's head, then a main column
 * with the results from earlier stages the decision is taken against
 * (F3/AC-2) and the formation or running sequence, and a side column with the
 * member's decision and — for the creator — the bank-data gate (F6), the other
 * half of what unblocks agreement preparation (F5/AC-3). Evidence first in the
 * DOM; P-395 reverses the earlier action-first ruling.
 *
 * Consumes only `committeeService` (mock now, Expert Hub API later).
 */

type Phase = 'loading' | 'error' | 'not-found' | 'unauthorized' | 'session' | 'ready';

export default function CommitteeDecisionPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getCommitteeContent(locale), [locale]);
  /** «مراحل الطلب» — the applicant timeline's stage names, shared vocabulary. */
  const stageContent = useMemo(() => getApplicationDetailContent(locale), [locale]);
  const { id = '' } = useParams<{ id: string }>();

  const [phase, setPhase] = useState<Phase>('loading');
  const [detail, setDetail] = useState<CommitteeDetailDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  /** The refusal's ProblemDetails `detail` — some carry a code worth naming. */
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void getCommitteeService()
      .getCommitteeDetail(id)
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
    document.getElementById('eh-committee-title')?.focus();
  }, [detail?.applicationId]);

  /** Every mutation returns the refreshed detail — the server owns what changed. */
  const run = (action: Promise<Result<CommitteeDetailDto, ExpertHubApiError>>) => {
    setSubmitting(true);
    setSubmitError(null);
    void action.then((response) => {
      setSubmitting(false);
      if (!response.ok) {
        setSubmitError(response.error.message);
        return;
      }
      setDetail(response.value);
    });
  };

  const handleFormation = (input: FormCommitteeInput) => {
    run(getCommitteeService().formCommittee(id, input));
  };

  const handleDecision = (input: MemberDecisionInput) => {
    run(getCommitteeService().submitMemberDecision(id, input));
  };

  const handleResubmit = () => {
    run(getCommitteeService().resubmitAfterModification(id));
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

  const { viewer, outcome, sequence } = detail;
  const active = currentMember(sequence);
  const notFormed = sequence.length === 0;
  const modificationMember = sequence.find((member) => member.state === 'modification-requested');
  /** Drives the approve dialog's "this finalizes it" wording (F4/AC-5 + F6). */
  const isLastMandatory =
    active != null &&
    active.obligation === 'mandatory' &&
    !sequence.some(
      (member) =>
        member.obligation === 'mandatory' &&
        member.approverId !== active.approverId &&
        member.state !== 'approved'
    );

  /** F4/AC-2 + P-J9 — only the member whose turn it is decides. */
  const action =
    !notFormed && outcome.state === 'in-progress' ? (
      viewer.canDecide && active != null ? (
        <MemberDecisionPanel
          obligation={active.obligation}
          isLastMandatory={isLastMandatory}
          content={content}
          submitting={submitting}
          onSubmit={handleDecision}
        />
      ) : (
        /* SR-Com-NotTurn-v2 — «قرارك» as an empty state. */
        <Panel title={content.decision.heading} titleId="eh-committee-turn" icon="task-edit-01">
          <div className={styles.gate} role="status">
            <IconTile icon="task-daily-01" tone="info" size="lg" />
            <div className={styles.gateText}>
              <Typography as="p" variant="text-md" weight="bold">
                {content.decision.notYourTurnTitle}
              </Typography>
              <Typography as="p" variant="text-sm" color="muted">
                {content.decision.notYourTurnBody}
              </Typography>
            </div>
          </div>
        </Panel>
      )
    ) : null;
  /** The side column: the action, then (for the creator) the F6 + F5/AC-3 gate. */
  const side =
    action == null && !viewer.isCreator ? null : (
      <div className={styles.sideColumn}>
        {action}
        {viewer.isCreator && (
          <BankDataGateCard
            bankData={detail.bankData}
            outcome={outcome}
            applicationId={detail.applicationId}
            content={content}
            locale={locale}
          />
        )}
      </div>
    );

  return (
    // The brand hero is itself a region named by the <h1>; the page region
    // takes the stage name so the two landmarks stay distinct.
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
        titleId="eh-committee-title"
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

      {submitError != null && (
        <Alert tone="error" surface="tinted" title={content.errors.submitTitle} role="alert">
          {submitError === 'only-application-creator'
            ? content.errors.onlyApplicationCreator
            : content.errors.submitBody}
        </Alert>
      )}

      {/* Final outcomes lead — a halted or approved application is the headline. */}
      {outcome.state === 'approved' && (
        <Alert tone="success" surface="tinted" title={content.outcome.approvedTitle} role="status">
          {content.outcome.approvedBody}
        </Alert>
      )}
      {outcome.state === 'rejected' && (
        <Alert tone="error" surface="tinted" title={content.outcome.rejectedTitle} role="status">
          {content.outcome.rejectedBody(outcome.rejectedByName ?? '')}
          {outcome.rejectionReason != null &&
            ` · ${content.outcome.reasonLabel}: ${content.rejectionReasons[outcome.rejectionReason]}`}
        </Alert>
      )}

      {/* F7 — a live modification request pauses the sequence for everyone. */}
      {outcome.state === 'modification-requested' && modificationMember != null && (
        <Alert
          tone="warning"
          surface="tinted"
          title={content.modificationBanner.title}
          role="status"
          action={
            viewer.canResubmit ? (
              <Button variant="primary" size="md" onClick={handleResubmit} disabled={submitting}>
                {content.modificationBanner.resubmit}
              </Button>
            ) : undefined
          }
        >
          {content.modificationBanner.body(modificationMember.name)}
          {modificationMember.note != null && ` — «${modificationMember.note}»`}{' '}
          {content.modificationBanner.resumeNote}
        </Alert>
      )}

      {/*
        SR-Com-Form/Vote-v2 [P] — the evidence in the main column (the results
        the decision is taken against, then the formation or the running
        sequence), the member's action and the bank-data gate in a side column.
        P-395 reverses the earlier action-first ruling: evidence comes first in
        the DOM, so reading and focus order reach it before the action. No CSS
        reordering; the columns stack on a narrow screen.
      */}
      <div className={side == null ? styles.single : styles.split}>
        <div className={styles.mainColumn}>
          {/* F3 — the context every decision is made against. */}
          <CombinedResultsPanel context={detail.context} content={content} locale={locale} />

          {notFormed ? (
            /* F2 — no sequence yet: the creator forms one. */
            viewer.isCreator ? (
              <SequenceFormation
                approverPool={detail.approverPool}
                templates={detail.templates}
                copy={buildCommitteeFormationCopy(content)}
                locale={locale}
                submitting={submitting}
                onSubmit={handleFormation}
              />
            ) : (
              <Panel
                title={content.formation.heading}
                titleId="eh-committee-formation"
                icon="task-daily-01"
              >
                <div className={styles.gate} role="status">
                  <IconTile icon="task-daily-01" tone="info" size="lg" />
                  <Typography as="p" variant="text-sm" color="muted">
                    {content.decision.notYourTurnBody}
                  </Typography>
                </div>
              </Panel>
            )
          ) : (
            /* F4 — the running sequence, visible to everyone involved. */
            <Panel
              title={content.sequence.heading}
              titleId="eh-committee-sequence"
              icon="task-done-01"
            >
              <ApprovalSequenceTimeline
                sequence={sequence}
                viewerApproverId={viewer.approverId}
                content={content}
                locale={locale}
              />

              {outcome.optionalRejections.length > 0 && (
                <div className={styles.optionalRejections}>
                  <Typography as="h3" variant="text-sm" weight="bold">
                    {content.outcome.optionalRejectionsHeading}
                  </Typography>
                  <ul className={styles.optionalList}>
                    {outcome.optionalRejections.map((entry) => (
                      <li key={entry.approverId}>
                        {entry.name}
                        {entry.note != null && entry.note !== '' && ` — «${entry.note}»`}
                      </li>
                    ))}
                  </ul>
                  {/* `BR-0211` revised — dissent recorded, outcome unaffected. */}
                  <Typography as="p" variant="text-xs" color="muted">
                    {content.outcome.optionalRejectionsNote}
                  </Typography>
                </div>
              )}
            </Panel>
          )}
        </div>
        {side}
      </div>
    </WorkspacePage>
  );
}
