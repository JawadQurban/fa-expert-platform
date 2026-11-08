import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading, Steps } from '@ds/composite';
import { Button, Typography } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import type { Result } from '@/types';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { SequenceFormation } from '../../shared/components/SequenceFormation';
import { expertHubPaths } from '../../app/router/paths';
import { getAgreementsContent } from './agreements.content';
import { getAgreementService } from './agreementService';
import { buildAgreementFormationCopy } from './agreementFormationCopy';
import { canEditAgreement, currentSigningMember } from './agreement.types';
import type {
  AgreementDetailDto,
  AgreementFieldValues,
  FormSigningSequenceInput,
  SigningDecisionInput,
} from './agreement.types';
import { AgreementDocumentView } from './components/AgreementDocumentView';
import { AgreementGateCard } from './components/AgreementGateCard';
import { AgreementPreparationForm } from './components/AgreementPreparationForm';
import type { AgreementFileRef } from './components/AgreementPreparationForm';
import { attachmentIdFromUrl } from './agreement.types';
import type { AgreementDocumentDto } from './agreement.types';
import { SendStatusCard } from './components/SendStatusCard';
import { SigningDecisionPanel } from './components/SigningDecisionPanel';
import { SigningSequenceTimeline } from './components/SigningSequenceTimeline';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { formatDate } from '../../shared/formatting';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import type { AgreementStage } from './agreement.types';
import styles from './AgreementPreparationPage.module.css';

/**
 * EH-INT-06a — **Agreement Preparation & Internal Approval**
 * (`/expert-hub/internal/applications/:id/agreement`, staff). Journey **J-10**.
 *
 * The page is a single surface that changes shape with the server's `stage`,
 * rather than a wizard holding its own step counter: blocked → preparation →
 * formation → in-progress → sent. That matters because the stage can advance
 * from someone else's action in another browser, and a local step index would
 * quietly disagree with reality.
 *
 * Laid out as SR-Agr-*-v2 within the owner's action-first ruling: the brand
 * record hero, the banners (sent, modification, the applicant's request), the
 * «خطوات الإعداد» steps, then whatever action this stage asks of the reader
 * (sign/approve, form the sequence, or fill the fields), then the document,
 * the signing sequence and the send gate. Stacked: the design's side column
 * would put the evidence before the action.
 *
 * ⚠️ The steps are derived ONLY from the server `stage` (see `setupStep`) —
 * never a local counter, for the reason above.
 *
 * Consumes only `agreementService` (mock now, Expert Hub API later).
 */

type Phase = 'loading' | 'error' | 'not-found' | 'unauthorized' | 'session' | 'ready';

type SetupStep = 'preparation' | 'formation' | 'approval';

/** «خطوات الإعداد» — read off the server stage; `null` while the gate is shut. */
function setupStep(stage: AgreementStage): SetupStep | null {
  switch (stage) {
    case 'blocked':
      return null;
    case 'preparation':
      return 'preparation';
    case 'formation':
      return 'formation';
    default:
      return 'approval';
  }
}

export default function AgreementPreparationPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getAgreementsContent(locale), [locale]);
  const { id = '' } = useParams<{ id: string }>();

  const [phase, setPhase] = useState<Phase>('loading');
  const [detail, setDetail] = useState<AgreementDetailDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void getAgreementService()
      .getAgreementDetail(id)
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
    document.getElementById('eh-agreement-title')?.focus();
  }, [detail?.applicationId]);

  const run = (action: Promise<Result<AgreementDetailDto, ExpertHubApiError>>) => {
    setSubmitting(true);
    setSubmitError(false);
    void action.then((response) => {
      setSubmitting(false);
      if (!response.ok) {
        setSubmitError(true);
        return;
      }
      setDetail(response.value);
    });
  };

  const handlePrepare = (values: AgreementFieldValues, documentAttachmentId: string) => {
    run(getAgreementService().prepareAgreement(id, { values, documentAttachmentId }));
  };

  const handleFormation = (input: FormSigningSequenceInput) => {
    run(getAgreementService().formSigningSequence(id, input));
  };

  const handleDecision = (input: SigningDecisionInput) => {
    run(getAgreementService().submitSigningDecision(id, input));
  };

  const handleResubmit = () => {
    run(getAgreementService().resubmitAgreement(id));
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

  const { viewer, stage, sequence } = detail;
  const active = currentSigningMember(sequence);
  const modificationMember = sequence.find((member) => member.state === 'modification-requested');
  const blocked = stage === 'blocked';
  const prepared = detail.mergedData.length > 0;
  const currentStep = setupStep(stage);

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
        titleId="eh-agreement-title"
        eyebrow={content.eyebrow}
        title={detail.applicantName}
        person={detail.applicantName}
        facts={[
          {
            id: 'reference',
            label: content.referenceLabel,
            value: <bdi>{detail.reference}</bdi>,
          },
          {
            id: 'services',
            label: content.servicesLabel,
            value: detail.approvedServices
              .map((service) => content.services[service])
              .join(locale === 'ar' ? '، ' : ', '),
          },
        ]}
      />

      {/* SR-Agr-Sent-v2 — the outcome leads the page once it is sent. */}
      {detail.sentToApplicantAt != null && (
        <Alert tone="success" surface="tinted" title={content.send.sentTitle} role="status">
          {content.send.sentBody}{' '}
          {content.send.sentAt(
            formatDate(new Date(detail.sentToApplicantAt), locale, {
              dateStyle: 'medium',
              timeStyle: 'short',
            })
          )}
        </Alert>
      )}

      {submitError && (
        <Alert tone="error" surface="tinted" title={content.errors.submitTitle} role="alert">
          {content.errors.submitBody}
        </Alert>
      )}

      {/* F4 — a live modification request pauses the sequence for everyone. */}
      {stage === 'modification-requested' && modificationMember != null && (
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
          {viewer.isCreator && ` ${content.modificationBanner.correctNote}`}
        </Alert>
      )}

      {/*
        UAT RUN-015 — J-11/F1/AC-5: the applicant's note goes back to the
        preparer, who otherwise cannot tell what to change. Shown until the
        agreement is sent to them again.
      */}
      {detail.applicantModificationRequest != null && stage !== 'sent-to-applicant' && (
        <Alert tone="warning" surface="tinted" title={content.applicantRequest.title} role="status">
          {content.applicantRequest.body(
            detail.applicantModificationRequest.requestedByName,
            formatDate(detail.applicantModificationRequest.requestedAt, locale)
          )}{' '}
          <bdi>«{detail.applicantModificationRequest.note}»</bdi>
        </Alert>
      )}

      {/* SR-Agr-Data-v2 — where the preparation is, from the server stage. */}
      {currentStep != null && (
        <Panel title={content.setupSteps.heading} titleId="eh-agreement-steps" icon="task-01">
          <Steps
            label={content.setupSteps.heading}
            currentId={currentStep}
            completedIds={
              detail.sentToApplicantAt != null
                ? ['preparation', 'formation', 'approval']
                : undefined
            }
            steps={[
              { id: 'preparation', label: content.setupSteps.preparation },
              { id: 'formation', label: content.setupSteps.formation },
              { id: 'approval', label: content.setupSteps.approval },
            ]}
          />
        </Panel>
      )}

      {/* F1/AC-1 — nothing else on the page matters while the gate is closed. */}
      {blocked ? (
        <AgreementGateCard gate={detail.gate} content={content} />
      ) : (
        <>
          {/*
            F3/AC-3+AC-4 — reviewer approves, designated signer signs.

            ⚠️ Action first: this sits ABOVE the data, the sequence and the send
            gate (owner ruling — a detail page's action belongs at the top). The
            sequence below is the context for the decision.
          */}
          {stage === 'in-progress' &&
            (viewer.canDecide && active != null ? (
              <SigningDecisionPanel
                isSigner={active.isSigner}
                content={content}
                submitting={submitting}
                onSubmit={handleDecision}
              />
            ) : (
              <Panel
                title={content.decision.heading}
                titleId="eh-agreement-turn"
                icon="task-edit-01"
              >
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
            ))}

          {/* F2 — form the signing sequence once the data is saved. */}
          {prepared && sequence.length === 0 && viewer.isCreator && (
            <SequenceFormation
              approverPool={detail.approverPool}
              templates={detail.templates}
              copy={buildAgreementFormationCopy(content)}
              locale={locale}
              submitting={submitting}
              designateSigners
              onSubmit={handleFormation}
            />
          )}

          {/*
            F1 — editable fields first, merged data after. Editable only where
            the server accepts a preparation — including while an internal
            modification request is pending (F4), before re-submitting.
          */}
          {viewer.isCreator && canEditAgreement(stage) && (
            <AgreementPreparationForm
              schema={detail.fieldSchema}
              initialValues={detail.fieldValues}
              initialDocument={currentDocument(detail.document)}
              approvedServices={detail.approvedServices}
              saved={prepared}
              content={content}
              locale={locale}
              submitting={submitting}
              onSave={handlePrepare}
            />
          )}

          {/*
            F3/AC-2 — the complete frozen document, for EVERY reader: the
            creator, and each reviewer and signer before they decide.
          */}
          {detail.document != null ? (
            <Panel
              shape="inline"
              title={content.document.heading}
              titleId="eh-agreement-document"
              description={content.document.description}
              icon="note-01"
            >
              <AgreementDocumentView document={detail.document} locale={locale} />
            </Panel>
          ) : (
            !viewer.isCreator && (
              <Panel
                title={content.document.heading}
                titleId="eh-agreement-document"
                icon="note-01"
              >
                <div className={styles.gate} role="status">
                  <IconTile icon="note-01" tone="info" size="lg" />
                  <Typography as="p" variant="text-sm" color="muted">
                    {content.document.notPrepared}
                  </Typography>
                </div>
              </Panel>
            )
          )}

          {/* F3 — the running sequence, visible to everyone involved. */}
          {sequence.length > 0 && (
            <Panel
              title={content.sequence.heading}
              titleId="eh-agreement-sequence"
              icon="task-done-01"
            >
              <SigningSequenceTimeline
                sequence={sequence}
                viewerApproverId={viewer.approverId}
                content={content}
                locale={locale}
              />
            </Panel>
          )}

          {/* UAT RUN-015 — the cancelled chains, as the evidence they are. */}
          {detail.previousSequences.length > 0 && (
            <Panel
              title={content.previousSequences.heading}
              titleId="eh-agreement-previous-sequences"
              icon="task-done-01"
            >
              {detail.previousSequences.map((previous) => (
                <section key={previous.id} aria-label={content.previousSequences.heading}>
                  {previous.voidedAt != null && (
                    <Typography as="p" variant="text-sm" color="muted">
                      {content.previousSequences.voidedAt(formatDate(previous.voidedAt, locale))}
                    </Typography>
                  )}
                  <SigningSequenceTimeline
                    sequence={previous.members}
                    viewerApproverId={null}
                    content={content}
                    locale={locale}
                  />
                </section>
              ))}
            </Panel>
          )}

          {/* F3/AC-5 — the send gate: sequence complete AND signature attached. */}
          {sequence.length > 0 && (
            <SendStatusCard
              sequenceComplete={detail.sequenceComplete}
              signaturesAttached={detail.signaturesAttached}
              sentAt={detail.sentToApplicantAt}
              content={content}
              locale={locale}
            />
          )}
        </>
      )}
    </WorkspacePage>
  );
}

/** The file the saved version names, so re-editing the fields does not force a re-upload. */
function currentDocument(document: AgreementDocumentDto | null): AgreementFileRef | null {
  const attachmentId = attachmentIdFromUrl(document?.documentUrl ?? null);
  return attachmentId == null
    ? null
    : { attachmentId, fileName: document?.documentFileName ?? attachmentId };
}
