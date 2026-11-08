import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading, Modal } from '@ds/composite';
import { Button, Icon, Tag, Typography } from '@ds/primitives';
import type { TagVariant } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import type {
  ApplicantAgreementDecisionInput,
  ApplicationDetailDto,
  ServiceOutcome,
} from './applicationDetail.types';
import { normalizeEntries, orderedSections, sectionTitle } from './applicationValidation';
import { getApplicationsService } from './applicationsService';
import { getApplicationDetailContent } from './applicationDetail.content';
import { BankDataSection } from '../profile/components/BankDataSection';
import { ReadOnlyEntries } from '../profile/components/ReadOnlyEntries';
import { getProfileContent } from '../profile/profile.content';
import type { BankDataFields } from '../profile/profile.types';
import { ApplicationStatusBadge } from './components/ApplicationStatusBadge';
import { ApplicationActionPanel } from './components/ApplicationActionPanel';
import { InterviewPanel } from './components/InterviewPanel';
import { AgreementDecisionPanel } from './components/AgreementDecisionPanel';
import { AgreementPreviewCard } from './components/AgreementPreviewCard';
import { StatusTimeline } from './components/StatusTimeline';
import { SyncBanner } from './components/SyncBanner';
import styles from './ApplicationDetailPage.module.css';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import { apiUrl } from '../../shared/services/apiClient';
import { formatDate as formatLocaleDate } from '../../shared/formatting';

/**
 * EH-TP-03 — Application Details (`/expert-hub/applications/:applicationId`,
 * trainer render). Shows one owned application's full state/history and the one
 * stage-driven action available now, then re-renders into the resulting state.
 *
 * Two stages carry an action, and each turned out to be a decision with several
 * answers rather than a single button:
 *
 * - **The interview is journey J-06.** The applicant chooses one of the proposed
 *   times against a 3-business-day clock (F1/AC-4), *or* asks for different ones
 *   (F4/AC-1) — and may still ask after confirming (F4/AC-2). Before 2026-08-19
 *   the page offered only "confirm a slot", so an applicant no proposed time
 *   suited had no way forward (`DECISIONS.md` P-49/P-50).
 * - **The agreement is journey J-11.** The applicant reads the whole agreement
 *   (F1/AC-2) and takes one of three decisions — e-sign in-platform (AC-3),
 *   reject and permanently close (AC-4), or request a modification that returns
 *   to the J-10 preparer (AC-5). It replaced the page spec's single "upload a
 *   signed PDF" step on 2026-08-19 (`DECISIONS.md` P-42).
 *
 * Consumes **only** `applicationsService` (mock now, Expert Hub API later); no
 * FAST/MTM/ERP/SSO calls. Honors the business-vs-sync separation (`§0.9`): the
 * Status Badge and the post-sign `SyncBanner` are distinct elements, and a sync
 * problem never reverts the Approved badge. A foreign/unknown id resolves to a
 * not-found state (`§0.7`); the final signed PDF and attachment downloads remain
 * blocked by `G26`/`G27` (service seam in place, no fabricated links).
 */

type Phase = 'loading' | 'error' | 'not-found' | 'unauthorized' | 'session' | 'ready';

/**
 * Only the slot pick needs the page-owned confirmation dialog. The J-06
 * reschedule and each J-11 decision carry their own, because they need
 * materially different confirmations — a signature field, a permanence
 * acknowledgement, a mandatory note, an optional availability note — and one
 * shared dialog could not state any of them honestly.
 */
type PendingConfirm = { readonly kind: 'slot'; readonly slotId: string };

const OUTCOME_VARIANT: Readonly<Record<ServiceOutcome, TagVariant>> = {
  pending: 'neutral',
  accepted: 'success',
  rejected: 'error',
};

function formatDate(iso: string | null, locale: Locale, fallback: string): string {
  if (iso == null) {
    return fallback;
  }
  return formatLocaleDate(new Date(iso), locale, {
    dateStyle: 'medium',
  });
}

/**
 * The answers the applicant submitted, as the schema they were given.
 *
 * ⚠️ **THE SEAM, and the only one.** `GET v1/applications/{id}` does NOT serve
 * them today: `ApplicationDetailWire`
 * (`backend/src/ExpertHub.Api/Applications/ApplicationEndpoints.cs`)
 * carries the reference, services, status, dates, timeline, per-service
 * outcomes, rejection reason, attachments, action, bank data, interview,
 * agreement and sync — and no `FormSchema`, no `Values`, no `Entries`. So this
 * returns `null` on every response the API sends, and the section does not
 * render at all rather than showing an invented or half-guessed answer.
 *
 * When the endpoint serves them it serves the shape the draft wire already
 * uses — `values` plus an optional `entries`, `dm-gap-01.2026-09-21` — beside
 * the schema version the applicant filled in, which is what the read below
 * expects. Promoting it is three optional fields on `ApplicationDetailDto`
 * (`applicationDetail.types.ts`, outside this change's ownership); until then
 * the narrow read lives here so exactly one function has to change.
 */
function submittedForm(detail: ApplicationDetailDto): ApplicationDetailDto | null {
  // An application always answers a form, but a provider written before the
  // detail carried one may not send it — so this stays a guard rather than an
  // assumption, and the section simply does not render.
  return detail.formSchema == null ? null : detail;
}

export default function ApplicationDetailPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getApplicationDetailContent(locale), [locale]);
  const { applicationId } = useParams();
  const service = getApplicationsService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [detail, setDetail] = useState<ApplicationDetailDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [busy, setBusy] = useState(false);
  // The bank-data section is the profile's, reused verbatim — same eight
  // mandatory fields, same wording, so an applicant who later opens their
  // profile sees the section they already filled in.
  const profileContent = getProfileContent(locale);
  const [actionFailed, setActionFailed] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const loadedOnce = useRef(false);
  const justActed = useRef(false);

  /* ── load ──────────────────────────────────────────────────────────────── */
  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    if (applicationId == null) {
      setPhase('not-found');
      return;
    }
    void service.getApplication(applicationId).then((result) => {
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
      } else if (result.error.status === 401) {
        setPhase('session');
      } else {
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId, reloadKey]);

  useEffect(() => {
    if (detail != null) {
      document.title = content.documentTitle(detail.reference ?? content.summary.draftReference);
    }
  }, [detail, content]);

  /* ── focus: h1 on first load; action heading after an action changes it ── */
  useEffect(() => {
    if (phase !== 'ready') {
      return;
    }
    if (justActed.current) {
      justActed.current = false;
      document.getElementById('eh-action-heading')?.focus();
    } else if (!loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-detail-title')?.focus();
    }
  }, [phase, detail]);

  const retry = () => setReloadKey((key) => key + 1);

  /** Shared tail for every action: swap in the new detail, or report failure. */
  const applyResult = (
    request: Promise<Awaited<ReturnType<typeof service.getApplication>>>,
    message: string
  ) => {
    setBusy(true);
    setActionFailed(false);
    void request.then((result) => {
      setBusy(false);
      setPending(null);
      if (result.ok) {
        justActed.current = true;
        setDetail(result.value);
        setSuccessMessage(message);
      } else {
        setActionFailed(true);
      }
    });
  };

  const runAction = () => {
    if (pending == null || applicationId == null) {
      return;
    }
    applyResult(service.selectInterviewSlot(applicationId, pending.slotId), content.success.slot);
  };

  /** J-06/F4 — ask for different times; the F1 flow then repeats (AC-4). */
  const requestReschedule = (note: string) => {
    if (applicationId == null) {
      return;
    }
    applyResult(
      service.requestInterviewReschedule(applicationId, { note }),
      content.success.rescheduleRequested
    );
  };

  /** J-11/F1 — one endpoint, three mutually exclusive answers. */
  const decideOnAgreement = (input: ApplicantAgreementDecisionInput) => {
    if (applicationId == null) {
      return;
    }
    const message =
      input.kind === 'sign'
        ? content.success.signed
        : input.kind === 'reject'
          ? content.success.rejected
          : content.success.modificationRequested;
    applyResult(service.decideOnAgreement(applicationId, input), message);
  };

  /**
   * `J-09/F6/AC-4` — saving is what unblocks the creator, so the application
   * is re-read afterwards and the required action moves on by itself.
   */
  const saveBankData = (fields: BankDataFields) => {
    if (applicationId == null) {
      return;
    }
    applyResult(service.saveBankData(applicationId, fields), content.success.bankDataSaved);
  };

  /* ── non-ready states ──────────────────────────────────────────────────── */
  if (phase === 'loading') {
    return (
      <Section aria-label={content.summary.heading}>
        <Container>
          <Loading variant="skeleton" lines={6} label={content.summary.heading} />
        </Container>
      </Section>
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
    // TR-App-NotFound-v2 — the trail back, then the missing-record card; no hero.
    return (
      <PageLoadError
        title={copy.title}
        body={copy.body}
        onRetry={phase === 'error' ? retry : undefined}
        retryLabel={content.errors.retry}
        size="prose"
        kind={phase === 'not-found' ? 'notFound' : 'error'}
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: content.breadcrumbApplications, href: expertHubPaths.applications },
              { label: content.summary.heading },
            ]}
            label={content.breadcrumbLabel}
          />
        }
        action={
          <Button variant="secondary" size="md" href={expertHubPaths.applications}>
            {content.errors.homeLabel}
          </Button>
        }
      />
    );
  }

  const referenceText = detail.reference ?? content.summary.draftReference;

  /*
   * Every repeatable section's entries, read through the application form's own
   * adapter — a served `entries` map wins, and its absence means exactly one
   * entry built from the flat `values`, which is what every application saved
   * before `dm-gap-01.2026-09-21` looks like. Three qualifications therefore
   * show as three, and a historical one as one.
   */
  const submitted = submittedForm(detail);
  const submittedEntries =
    submitted == null ? {} : normalizeEntries(submitted.formSchema, submitted);

  const servicesText = detail.services
    .map((service_) => content.services[service_])
    .join(locale === 'ar' ? '، ' : ', ');

  /*
   * The action card. The interview, the agreement decision and the bank data
   * are decisions, drawn as the emphasised action card; every other stage is a
   * banner saying where the application rests — no action due, a draft to
   * finish, not accepted (with the reviewer's reason), closed, or a
   * modification asked for.
   */
  const actionCard = () => {
    if (detail.action === 'decide-agreement') {
      return (
        <div className={styles.actionCard}>
          <AgreementDecisionPanel content={content} busy={busy} onDecide={decideOnAgreement} />
        </div>
      );
    }
    if (detail.action === 'provide-bank-data' && detail.bankData != null) {
      /*
       * `J-09/F6/AC-2` — «new fields open in their profile». The applicant has
       * no profile page yet (it exists only once they are an accredited
       * trainer), so the section opens HERE, on the application they are being
       * approved for. Same component, same eight mandatory fields, same
       * endpoint.
       */
      return (
        <section className={styles.actionCard} aria-labelledby="eh-action-heading">
          <div className={styles.actionHead}>
            <span className={styles.actionLabel}>
              <span className={styles.actionDot} aria-hidden="true" />
              {content.action.heading}
            </span>
            <Typography
              as="h2"
              id="eh-action-heading"
              variant="text-lg"
              weight="bold"
              tabIndex={-1}
            >
              {profileContent.bankData.heading}
            </Typography>
          </div>
          <div className={styles.actionBody}>
            <BankDataSection
              bankData={detail.bankData}
              content={profileContent}
              locale={locale}
              saving={busy}
              onSave={saveBankData}
            />
          </div>
        </section>
      );
    }
    if (detail.action === 'manage-interview' && detail.interview != null) {
      return (
        <div className={styles.actionCard}>
          <InterviewPanel
            interview={detail.interview}
            content={content}
            busy={busy}
            formatSlot={content.formatSlot}
            onSelectSlot={(slotId) => setPending({ kind: 'slot', slotId })}
            onRequestReschedule={requestReschedule}
          />
        </div>
      );
    }
    /* Rejection reason — a decision is never a bare status. `role="note"`
       (not an assertive alert): persistent state, not a load-time event. The
       reason is reviewer-authored Arabic content, marked with lang/dir and
       bidi-isolated so it reads correctly even in the English UI. */
    if (detail.rejectionReason != null) {
      return (
        <ApplicationActionPanel
          content={content}
          role="note"
          tone="error"
          icon="cancel-circle"
          title={content.rejection.heading}
          body={
            <Typography as="p" variant="text-md">
              <bdi lang="ar" dir="rtl">
                {detail.rejectionReason}
              </bdi>
            </Typography>
          }
        />
      );
    }
    /* The resting states after a J-11 decision. */
    if (detail.agreementState === 'declined') {
      return (
        <ApplicationActionPanel
          content={content}
          role="note"
          tone="neutral"
          icon="cancel-circle"
          title={content.agreementDecision.declinedNotice}
        />
      );
    }
    if (detail.agreementState === 'modification-requested') {
      return (
        <ApplicationActionPanel
          content={content}
          role="note"
          tone="info"
          icon="task-edit-01"
          title={content.agreementDecision.modificationNotice}
          body={
            detail.agreement?.decision?.note != null ? (
              <div className={styles.noteBox}>
                <Typography as="p" variant="text-sm" weight="bold">
                  {content.agreementDecision.yourNoteLabel}
                </Typography>
                <Typography as="p" variant="text-md">
                  <bdi>{detail.agreement.decision.note}</bdi>
                </Typography>
              </div>
            ) : undefined
          }
        />
      );
    }
    /* TR-App-Draft-v2 — reachable only if the list ever links a draft here
       (owner decision); the draft's one action is to finish it. */
    if (detail.status === 'draft') {
      return (
        <ApplicationActionPanel
          content={content}
          tone="primary"
          icon="note-edit"
          title={content.action.draftTitle}
          actions={
            <Button variant="primary" size="md" href={expertHubPaths.applicationsNew}>
              {content.action.draftCta}
            </Button>
          }
        />
      );
    }
    return <ApplicationActionPanel content={content} />;
  };

  return (
    <Section aria-labelledby="eh-detail-title">
      <Container>
        <div className={styles.page}>
          {/* Brand hero: the title and the business Status Badge (P-02), then
              the four labelled facts. */}
          <PageHead
            tone="brand"
            titleId="eh-detail-title"
            title={content.summary.heading}
            breadcrumbs={
              <Breadcrumbs
                items={[
                  { label: content.breadcrumbApplications, href: expertHubPaths.applications },
                  { label: referenceText },
                ]}
                label={content.breadcrumbLabel}
              />
            }
            actions={
              <>
                <ApplicationStatusBadge
                  status={detail.status}
                  label={content.statuses[detail.status]}
                />
                {/* EH-TP-06 entry — widen scope on an accredited application
                    (BR-0110). «معتمد» is shown from final committee approval
                    (RUN-014), but a service can only be added under a signed
                    agreement. Kept, though the design drops it (owner decision). */}
                {(detail.status === 'approved' || detail.status === 'active') &&
                  detail.agreementState === 'signed' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onColor
                      href={expertHubPaths.applicationAddService(detail.id)}
                      iconStart={<Icon name="add-circle" size="sm" decorative />}
                    >
                      {content.summary.addService}
                    </Button>
                  )}
              </>
            }
            strip={
              <dl className={styles.meta}>
                <div className={styles.metaItem}>
                  <dt className={styles.metaTerm}>{content.summary.referenceLabel}</dt>
                  <dd className={styles.metaValue}>
                    {detail.reference != null ? (
                      <bdi>{detail.reference}</bdi>
                    ) : (
                      content.summary.draftReference
                    )}
                  </dd>
                </div>
                <div className={styles.metaItem}>
                  <dt className={styles.metaTerm}>{content.summary.servicesLabel}</dt>
                  <dd className={styles.metaValue}>{servicesText}</dd>
                </div>
                <div className={styles.metaItem}>
                  <dt className={styles.metaTerm}>{content.summary.submittedLabel}</dt>
                  <dd className={styles.metaValue}>
                    {formatDate(detail.submittedAt, locale, content.summary.notSubmitted)}
                  </dd>
                </div>
                <div className={styles.metaItem}>
                  <dt className={styles.metaTerm}>{content.summary.updatedLabel}</dt>
                  <dd className={styles.metaValue}>{formatDate(detail.updatedAt, locale, '—')}</dd>
                </div>
              </dl>
            }
          />

          {successMessage !== '' && (
            <Alert tone="success" role="status">
              {successMessage}
            </Alert>
          )}
          {actionFailed && (
            <Alert tone="error" role="alert">
              {content.errors.actionFailed}
            </Alert>
          )}

          <StatusTimeline timeline={detail.timeline} content={content} />

          {actionCard()}

          {/* Post-sign sync — SEPARATE from the business status (§0.9), so it
              stays its own element under the action card (owner decision). */}
          <SyncBanner sync={detail.sync} content={content} />

          {/* J-11/F1/AC-2 — the full agreement, readable before any decision. */}
          {detail.agreement != null && (
            <AgreementPreviewCard
              agreement={detail.agreement}
              content={content}
              formatDate={(iso) => formatDate(iso, locale, '—')}
            />
          )}

          <div className={styles.grid}>
            {detail.perServiceOutcomes.length > 0 && (
              <Panel
                title={content.perService.heading}
                titleId="eh-perservice-heading"
                headingLevel={2}
                flush
              >
                <ul className={styles.sideList}>
                  {detail.perServiceOutcomes.map((row) => (
                    <li key={row.service} className={styles.sideRow}>
                      <Typography as="span" variant="text-md" weight="semibold">
                        {content.services[row.service]}
                      </Typography>
                      <Tag variant={OUTCOME_VARIANT[row.outcome]} size="sm">
                        {content.perService.outcomes[row.outcome]}
                      </Tag>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            {/* Attachments (P-15). View-only list — download wires up with real
                file storage (`G26`); no fabricated download of a mock file. */}
            <Panel
              title={content.attachments.heading}
              titleId="eh-attachments-heading"
              flush={detail.attachments.length > 0}
            >
              {detail.attachments.length === 0 ? (
                <Typography as="p" variant="text-md" color="muted">
                  {content.attachments.empty}
                </Typography>
              ) : (
                <ul className={styles.sideList}>
                  {detail.attachments.map((attachment) => (
                    <li key={attachment.id} className={styles.sideRow}>
                      <span className={styles.attachmentName}>
                        <IconTile icon="note-01" />
                        <span className={styles.attachmentText}>
                          {/* Openable, and labelled by WHICH document it is —
                              several uploads can share a filename, which left
                              three indistinguishable rows on this page. */}
                          {attachment.url == null ? (
                            <bdi>{attachment.name}</bdi>
                          ) : (
                            <a href={apiUrl(attachment.url)} target="_blank" rel="noreferrer">
                              <bdi>{attachment.name}</bdi>
                            </a>
                          )}
                          <Typography as="span" variant="text-xs" color="muted">
                            {attachment.label != null
                              ? (attachment.label[locale] ?? attachment.label.ar)
                              : content.attachments.kinds[attachment.kind]}
                          </Typography>
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          {/*
            What the applicant actually submitted, for the repeatable
            sections — their qualifications, certificates and past roles, one
            Card each, in the order they were entered. Driven by the served
            schema's own `repeatable` marker and titled with its own words,
            so a new repeatable section appears here with no change.
          */}
          {submitted != null &&
            orderedSections(submitted.formSchema)
              .filter((section) => section.repeatable != null)
              .map((section) => (
                <Panel
                  key={section.id}
                  title={sectionTitle(section, locale)}
                  titleId={`eh-entries-${section.id}`}
                  icon="note-01"
                >
                  <ReadOnlyEntries
                    schema={submitted.formSchema}
                    section={section}
                    services={detail.services}
                    entries={submittedEntries[section.id] ?? []}
                    locale={locale}
                  />
                </Panel>
              ))}
        </div>

        {/* Confirmation dialog (§0.5) — the slot pick. The J-11 decisions carry
            their own dialogs, each stating what that specific decision does. */}
        <Modal
          open={pending != null}
          onClose={() => setPending(null)}
          title={content.confirmSlot.title}
          dismissLabel={content.confirmSlot.dismiss}
          icon={<Icon name="task-daily-01" size="sm" decorative />}
          footer={
            <div className={styles.modalActions}>
              <Button variant="secondary" size="md" onClick={() => setPending(null)}>
                {content.confirmSlot.cancel}
              </Button>
              <Button variant="primary" size="md" onClick={runAction} disabled={busy}>
                {content.confirmSlot.confirm}
              </Button>
            </div>
          }
        >
          <Typography as="p" variant="text-md">
            {pending == null
              ? ''
              : content.confirmSlot.body(
                  content.formatSlot(
                    detail.interview?.proposedSlots.find((slot) => slot.id === pending.slotId)
                      ?.startsAt ?? ''
                  )
                )}
          </Typography>
        </Modal>
      </Container>
    </Section>
  );
}
