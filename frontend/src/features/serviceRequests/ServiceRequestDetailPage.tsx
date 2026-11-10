import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading } from '@ds/composite';
import { Button, Icon, Link, Tag } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import { localized } from '../../shared/types/localizedText';
import { apiUrl } from '../../shared/services/apiClient';
import type { ServiceRequestDecisionInput, ServiceRequestDetailDto } from './serviceRequest.types';
import { getServiceRequestService } from './serviceRequestService';
import { getServiceRequestsContent } from './serviceRequests.content';
import { TrainerContextCard } from './components/TrainerContextCard';
import { ServiceRequestDecisionPanel } from './components/ServiceRequestDecisionPanel';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { IconTile } from '../../shared/workspace/IconTile';
import { Panel } from '../../shared/workspace/Panel';
import styles from './ServiceRequestDetailPage.module.css';
import { formatDate as formatLocaleDate } from '../../shared/formatting';

/**
 * EH-INT-02b detail — **journey J-03/F2 + F3**. The decision-maker reads the
 * request *and* the trainer's full approved profile (F2/AC-1), then takes the
 * one administrative decision (F3).
 *
 * The redesign (`SRQ-Detail-v2`) reads the request first — submitted data with
 * its files in one card — and the trainer's approved profile directly under it,
 * in the same column: F2's point is that the request is judged in the context
 * of who is asking, so both stay in view. The decision sits in the narrow
 * column beside both.
 *
 * Consumes **only** `serviceRequestService`. ⚠️ No entry in
 * `04_PAGE_SPECIFICATIONS` — built from the journey (P-20).
 */

type Phase = 'loading' | 'error' | 'not-found' | 'unauthorized' | 'ready';

function formatDate(iso: string, locale: Locale): string {
  return formatLocaleDate(new Date(iso), locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function ServiceRequestDetailPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getServiceRequestsContent(locale), [locale]);
  const { requestId } = useParams();
  const service = getServiceRequestService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [detail, setDetail] = useState<ServiceRequestDetailDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const loadedOnce = useRef(false);
  const justDecided = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    if (requestId == null) {
      setPhase('not-found');
      return;
    }
    void service.getServiceRequest(requestId).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setDetail(result.value);
        setPhase('ready');
      } else if (result.error.status === 404) {
        setPhase('not-found');
      } else if (result.error.status === 403) {
        setPhase('unauthorized');
      } else {
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId, reloadKey]);

  useEffect(() => {
    if (detail != null) {
      document.title = content.detail.documentTitle(detail.reference);
    }
  }, [detail, content]);

  useEffect(() => {
    if (phase !== 'ready') {
      return;
    }
    if (justDecided.current) {
      justDecided.current = false;
      document.getElementById('eh-decision-heading')?.focus();
    } else if (!loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-request-title')?.focus();
    }
  }, [phase, detail]);

  const decide = (input: ServiceRequestDecisionInput) => {
    if (requestId == null) {
      return;
    }
    setBusy(true);
    setActionFailed(false);
    void service.decideServiceRequest(requestId, input).then((result) => {
      setBusy(false);
      if (result.ok) {
        justDecided.current = true;
        setDetail(result.value);
        setSuccessMessage(
          input.kind === 'approve' ? content.success.approved : content.success.rejected
        );
      } else {
        setActionFailed(true);
      }
    });
  };

  if (phase === 'loading') {
    return (
      <WorkspacePage label={content.detail.heading}>
        <Loading variant="skeleton" lines={6} label={content.detail.heading} />
      </WorkspacePage>
    );
  }

  if (phase !== 'ready' || detail == null) {
    const copy =
      phase === 'not-found'
        ? { title: content.errors.notFoundTitle, body: content.errors.notFoundBody }
        : phase === 'unauthorized'
          ? { title: content.errors.unauthorizedTitle, body: content.errors.unauthorizedBody }
          : { title: content.errors.loadTitle, body: content.errors.loadBody };
    return (
      <PageLoadError
        title={copy.title}
        body={copy.body}
        kind={phase === 'not-found' ? 'notFound' : 'error'}
        onRetry={phase === 'error' ? () => setReloadKey((key) => key + 1) : undefined}
        retryLabel={content.errors.retry}
        size="prose"
        // SRQ-NotFound — the way back is the list, so the trail names only it.
        breadcrumbs={
          phase === 'not-found' ? (
            <Breadcrumbs
              items={[
                {
                  label: content.detail.breadcrumbList,
                  href: expertHubPaths.internalServiceRequests,
                },
              ]}
              label={content.detail.breadcrumbLabel}
            />
          ) : undefined
        }
        action={
          <Button
            variant={phase === 'not-found' ? 'primary' : 'secondary'}
            size="md"
            href={expertHubPaths.internalServiceRequests}
          >
            {content.errors.backToList}
          </Button>
        }
      />
    );
  }

  const decision = detail.decision;

  return (
    // The brand record hero is itself a region named by the `<h1>`; naming the
    // page frame by the same heading would make two landmarks of one name.
    <WorkspacePage>
      <Breadcrumbs
        items={[
          {
            label: content.detail.breadcrumbList,
            href: expertHubPaths.internalServiceRequests,
          },
          { label: detail.reference },
        ]}
        label={content.detail.breadcrumbLabel}
      />

      {/* SRQ-Approved — the flash leads the page, above the record. */}
      {successMessage !== '' && (
        <Alert tone="success" surface="tinted" role="status">
          {successMessage}
        </Alert>
      )}

      <RecordHead
        tone="brand"
        titleId="eh-request-title"
        title={content.detail.heading}
        meta={[
          <span className={styles.metaFact}>
            <Icon name="note-01" size="sm" tone="inherit" decorative />
            <bdi>{detail.reference}</bdi>
          </span>,
          <span className={styles.metaFact}>
            <Icon name="co-present" size="sm" tone="inherit" decorative />
            {detail.trainerName}
          </span>,
          <span className={styles.metaFact}>
            <Icon name="presentation-01" size="sm" tone="inherit" decorative />
            {`${content.detail.requestedServiceLabel}: ${content.services[detail.requestedService]}`}
          </span>,
          <span className={styles.metaFact}>
            <Icon name="task-daily-01" size="sm" tone="inherit" decorative />
            {`${content.detail.submittedAtLabel}: ${formatDate(detail.submittedAt, locale)}`}
          </span>,
        ]}
        tags={
          <Tag
            variant={
              detail.status === 'approved'
                ? 'success'
                : detail.status === 'rejected'
                  ? 'error'
                  : 'warning'
            }
            size="sm"
          >
            {content.statuses[detail.status]}
          </Tag>
        }
      />

      <div className={styles.grid}>
        <div className={styles.mainColumn}>
          {/* What the trainer submitted, with its files as a sub-section of
              the same card (SRQ-Detail-v2). */}
          <Panel
            title={content.detail.submittedHeading}
            titleId="eh-request-submitted"
            icon="note-edit"
          >
            {detail.submittedFields.length === 0 ? (
              <p className={styles.emptyLine}>
                <Icon name="information-circle" size="sm" tone="inherit" decorative />
                {content.detail.submittedEmpty}
              </p>
            ) : (
              <div className={styles.submitted}>
                {/* Each tile is its own one-term list: the icon sits beside
                    the pair, and a `dl` may hold only its groups. */}
                {detail.submittedFields.map((field) => (
                  <div key={localized(field.label, locale)} className={styles.submittedItem}>
                    <IconTile icon="task-01" />
                    <dl className={styles.submittedText}>
                      <dt className={styles.metaTerm}>{localized(field.label, locale)}</dt>
                      <dd className={styles.metaValue}>
                        <bdi>{field.value}</bdi>
                      </dd>
                    </dl>
                  </div>
                ))}
              </div>
            )}

            <h3 id="eh-request-attachments" className={styles.subHeading}>
              <Icon name="note-01" size="sm" tone="inherit" decorative />
              {content.detail.attachmentsHeading}
            </h3>
            {detail.submittedAttachments.length === 0 ? (
              <p className={styles.emptyLine}>
                <Icon name="information-circle" size="sm" tone="inherit" decorative />
                {content.detail.attachmentsEmpty}
              </p>
            ) : (
              <ul className={styles.attachments} aria-labelledby="eh-request-attachments">
                {detail.submittedAttachments.map((attachment) => (
                  <li key={attachment.id} className={styles.attachmentRow}>
                    <IconTile icon="note-01" />
                    <span className={styles.attachmentText}>
                      <span className={styles.attachmentName}>
                        {localized(attachment.label, locale)}
                      </span>
                      <bdi className={styles.fileName}>{attachment.fileName}</bdi>
                    </span>
                    {/* P-395 — only a file the request stored has a route. */}
                    {attachment.downloadUrl != null && (
                      <Button
                        variant="secondary"
                        size="sm"
                        className={styles.attachmentAction}
                        href={apiUrl(attachment.downloadUrl)}
                        aria-label={content.detail.downloadLabel(attachment.fileName)}
                        iconStart={<Icon name="download-01" size="sm" tone="inherit" decorative />}
                      >
                        {content.detail.download}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* F2/AC-1 — the request is judged in the context of who is asking. */}
          <TrainerContextCard trainer={detail.trainerContext} content={content} locale={locale} />
        </div>

        <div className={styles.sideColumn}>
          {decision == null ? (
            <ServiceRequestDecisionPanel
              viewer={detail.viewer}
              reasons={detail.rejectionReasons}
              content={content}
              busy={busy}
              onDecide={decide}
              failure={actionFailed ? content.errors.actionFailed : undefined}
            />
          ) : (
            /* The recorded outcome. The rejection reason shows here because
               F3/AC-3 requires it on the internal record — and F3/AC-7 keeps
               it off whatever the trainer is told. */
            <Panel
              title={content.decision.heading}
              titleId="eh-decision-heading"
              icon="task-edit-01"
              focusableTitle
            >
              {decision.kind === 'approve' ? (
                <Alert
                  tone="success"
                  surface="tinted"
                  title={content.decision.outcome.approvedTitle}
                >
                  {content.decision.outcome.approvedBody(content.services[detail.requestedService])}
                </Alert>
              ) : (
                <Alert
                  tone="error"
                  surface="tinted"
                  title={content.decision.outcome.rejectedTitle}
                />
              )}

              <dl className={styles.outcome}>
                <div className={styles.outcomeRow}>
                  <dt className={styles.metaTerm}>{content.decision.outcome.decidedByLabel}</dt>
                  <dd className={styles.metaValue}>
                    {content.decision.outcome.decidedBy(
                      decision.decidedByName,
                      formatDate(decision.decidedAt, locale)
                    )}
                  </dd>
                </div>

                {decision.kind === 'approve' && decision.addendumFileName != null && (
                  <div className={styles.outcomeRow}>
                    <dt className={styles.metaTerm}>{content.decision.outcome.addendumLabel}</dt>
                    <dd className={styles.metaValue}>
                      <span className={styles.addendumRow}>
                        <Icon name="note-01" size="sm" tone="primary" decorative />
                        {/* The stored document opens; a decision recorded before
                            the upload existed has a name and nothing to open. */}
                        {decision.addendumUrl == null ? (
                          <bdi>{decision.addendumFileName}</bdi>
                        ) : (
                          <Link
                            href={apiUrl(decision.addendumUrl)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <bdi>{decision.addendumFileName}</bdi>
                          </Link>
                        )}
                      </span>
                    </dd>
                  </div>
                )}

                {decision.kind === 'approve' && decision.note != null && decision.note !== '' && (
                  <div className={styles.outcomeRow}>
                    <dt className={styles.metaTerm}>{content.decision.outcome.noteLabel}</dt>
                    <dd className={styles.metaValue}>
                      <bdi>{decision.note}</bdi>
                    </dd>
                  </div>
                )}

                {decision.kind === 'reject' && (
                  <div className={styles.outcomeRow}>
                    <dt className={styles.metaTerm}>{content.decision.outcome.reasonLabel}</dt>
                    <dd className={styles.metaValue}>
                      {reasonLabel(detail, locale)}
                      {decision.reasonText != null && (
                        <span className={styles.reasonText}>
                          <bdi>{decision.reasonText}</bdi>
                        </span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>

              {/* F3/AC-7 — the trainer is told the outcome, never the reason. */}
              {decision.kind === 'reject' && (
                <p className={styles.footNote}>{content.decision.rejectDialog.reasonPrivacyNote}</p>
              )}

              <p className={styles.footNote}>
                <Icon name="task-done-01" size="sm" tone="inherit" decorative />
                {content.decision.blocked['already-decided']}
              </p>
            </Panel>
          )}
        </div>
      </div>
    </WorkspacePage>
  );
}

function reasonLabel(detail: ServiceRequestDetailDto, locale: Locale): string {
  const reason = detail.rejectionReasons.find(
    (candidate) => candidate.id === detail.decision?.reasonId
  );
  return reason == null ? '—' : localized(reason.label, locale);
}
