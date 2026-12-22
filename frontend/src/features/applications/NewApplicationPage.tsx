import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { Alert, Card, ItemIcon, Loading, Modal, Steps } from '@ds/composite';
import type { UploadedFile } from '@ds/composite';
import { Button, Icon, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { Container, Section } from '@ds/layout';
import { useMediaQuery } from '@hooks/useMediaQuery';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { expertHubPaths, loginWithReturn } from '../../app/router/paths';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import type { ApplicationService } from './application.types';
import type {
  ApplicationAttachmentRule,
  ApplicationEntryDto,
  ApplicationFieldValue,
  ApplicationFormSchemaDto,
  ApplicationSectionSchema,
  DraftAttachmentDto,
  NewApplicationBlockReason,
  SubmitApplicationDto,
} from './applicationForm.types';
import {
  attachmentEntryId,
  entryAttachmentRules,
  entryAttachments,
  entryFieldKey,
  entryTitle,
  fieldLabel,
  formatsLabel,
  isAttachmentAccepted,
  isRuleRequired,
  normalizeEntries,
  orderedSections,
  ruleLabel,
  sectionTitle,
  splitEntryKey,
  validateAttachmentFile,
  judgedOnChange,
  liveFieldErrors,
  validateCompleteness,
  validateFieldValue,
  visibleAttachmentRules,
  visibleSectionFields,
} from './applicationValidation';
import { useExpertHubAuth } from '../../app/auth/AuthProvider';
import { IdentityGate } from '../identity/IdentityGate';
import { getIdentityContent } from '../identity/identity.content';
import type { IdentitySessionDto } from '../identity/identity.types';
import {
  getApplicationsService,
  getNominationService,
  type ApplicationFormService,
} from './applicationsService';
import { getMyApplicationsContent } from './myApplications.content';
import { getNewApplicationContent, type NewApplicationContent } from './newApplication.content';
import { focusFieldTarget } from './focusField';
import { planFormSteps, SECTION_STEP_PREFIX, type SectionStepPlan } from './applicationFormLayout';
import { ApplicationErrorSummary } from './components/ApplicationErrorSummary';
import type { ErrorSummaryItem } from './components/ApplicationErrorSummary';
import { ApplicationFormSection } from './components/ApplicationFormSection';
import { RepeatableSection } from './components/RepeatableSection';
import { ApplicationReview } from './components/ApplicationReview';
import { AttachmentSection } from './components/AttachmentSection';
import { ServiceSelection } from './components/ServiceSelection';
import styles from './NewApplicationPage.module.css';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { PageHead } from '../../shared/workspace/PageHead';
import { IconTile } from '../../shared/workspace/IconTile';
import { formatDate } from '../../shared/formatting';

/**
 * EH-TP-05 — New Application (`/expert-hub/applications/new`). A dynamic,
 * schema-driven, multi-step application form (P-20 Stepper Form):
 * Service Selection → **one step per schema section** → Attachments →
 * Review & Submit.
 *
 * The middle steps are DERIVED FROM THE SCHEMA, never listed here: a section
 * that the served map adds becomes a step on its own, and a section with no
 * visible field for the selected services is skipped entirely. Splitting the
 * old single "details" panel matters because that panel had grown to six
 * sections and 40+ fields — one scroll nobody finished.
 *
 * The form is **configuration, not code** (`BR-0103`): sections, fields,
 * required-by-service maps, and attachment rules all come from the versioned
 * form schema served by `applicationsService` — currently the clearly-marked
 * `G5` mock (`mockApplicationSchema.ts`), later the approved field map from the
 * Expert Hub API, with no page change. Rules honored here:
 * `BR-0101` (blocked when another application is un-decided; drafts resume),
 * `BR-0102` (basic profile reused/prefilled), `BR-0104` (required = union over
 * selected services, one unified form), `BR-0105` (step gates + review gate +
 * server re-check block incomplete submission), `BR-0106` (immediate attachment
 * validation), `BR-0107` (reference issued by the service at submit only —
 * drafts never have one), `BR-0113` (Speaker not self-service selectable).
 *
 * Draft saving is **explicit** (the docs specify save-draft-at-any-point and do
 * not document autosave — autosave is deferred). Unsaved changes warn before
 * navigation. No FAST/MTM/ERP/SSO calls; uploads flow through the service seam
 * (production storage/AV blocked by `G26`/`G27`).
 */

type PagePhase = 'loading' | 'error' | 'schema-unavailable' | 'blocked' | 'ready' | 'submitted';

/**
 * A step id: the three fixed ones, or `section:<sectionId>` for a schema
 * section. Ids rather than indices, because the list's length depends on the
 * service selection and an index would silently point at a different step.
 */
type StepId = string;

/** The upload map's key: application-level rules by id, per-entry by both. */
function attachmentKey(ruleId: string, entryId?: string): string {
  return entryId == null ? ruleId : `${ruleId}::${entryId}`;
}

function loadErrorCopy(error: ExpertHubApiError, locale: Locale, content: NewApplicationContent) {
  const shared = getMyApplicationsContent(locale).errors;
  if (error.status === 401) {
    return { title: shared.sessionExpiredTitle, body: shared.sessionExpiredBody };
  }
  if (error.status === 403) {
    return { title: shared.unauthorizedTitle, body: shared.unauthorizedBody };
  }
  return { title: content.errors.loadFailedTitle, body: content.errors.loadFailedBody };
}

type ResultTone = 'success' | 'info' | 'warning';

const RESULT_ICON: Record<ResultTone, IconName> = {
  success: 'task-done-01',
  info: 'information-circle',
  warning: 'alert-02',
};

/**
 * The page's outcome as a centred result card (redesign `.v2-result`): a
 * tinted icon in the outcome's tone, the `<h1>`, the body as text, optional
 * extra content (the reference) and the actions. Composed from DS Card,
 * ItemIcon, Typography; the halo ring waits for a DS variant (gap G8).
 */
function ResultCard({
  tone,
  titleId,
  title,
  body,
  children,
  actions,
}: {
  readonly tone: ResultTone;
  readonly titleId: string;
  readonly title: string;
  readonly body: string;
  readonly children?: ReactNode;
  readonly actions: ReactNode;
}) {
  return (
    <Section aria-labelledby={titleId}>
      <Container size="prose">
        <Card effect="shadow" className={styles.result}>
          <div className={styles.resultStack} data-tone={tone}>
            <ItemIcon
              contained
              className={styles.resultMark}
              icon={
                <Icon
                  name={RESULT_ICON[tone]}
                  size="featured"
                  tone={tone === 'info' ? 'information' : tone}
                  decorative
                />
              }
            />
            <Typography as="h1" id={titleId} variant="display-md" weight="bold">
              {title}
            </Typography>
            <Typography as="p" variant="text-md" color="muted" className={styles.resultBody}>
              {body}
            </Typography>
            {children}
            <div className={styles.resultActions}>{actions}</div>
          </div>
        </Card>
      </Container>
    </Section>
  );
}

/** J-02 — the existing user a staff member is filling the form for. */
export interface Nominee {
  readonly userId: string;
  readonly name: string;
}

export default function NewApplicationPage({ nominee }: { readonly nominee?: Nominee } = {}) {
  const { locale } = useLocale();
  const content = useMemo(() => getNewApplicationContent(locale), [locale]);
  const nomineeId = nominee?.userId;
  // J-02: the same form, on `/internal/nominations/{userId}` — the draft and
  // the application are the nominee's, never the staff member's.
  const service = useMemo<ApplicationFormService>(
    () =>
      nomineeId == null ? getApplicationsService() : getNominationService().formFor(nomineeId),
    [nomineeId]
  );

  /**
   * **J-01 Identity Linking** — the prerequisite layer. An authenticated
   * applicant skips it entirely (§3B row 1: "basic info auto-fills from the
   * authenticated account directly — no matching needed"); a guest must pass
   * through it before the form renders at all.
   */
  const { isAuthenticated } = useExpertHubAuth();
  const identityContent = useMemo(() => getIdentityContent(locale), [locale]);
  const [identitySession, setIdentitySession] = useState<IdentitySessionDto | null>(null);
  /** Governing rule 2 — a guest may fill the form but may not save a draft. */
  const canSaveDraft = isAuthenticated || identitySession?.canSaveDraft === true;
  const [draftBlocked, setDraftBlocked] = useState(false);

  const [phase, setPhase] = useState<PagePhase>('loading');
  const [loadError, setLoadError] = useState<ExpertHubApiError | null>(null);
  const [schema, setSchema] = useState<ApplicationFormSchemaDto | null>(null);
  /** Which fields the Academy filled in, so the form can say so. */
  const [prefilledFields, setPrefilledFields] = useState<readonly string[]>([]);
  const [blockedBy, setBlockedBy] = useState<string | null>(null);
  const [blockReason, setBlockReason] = useState<NewApplicationBlockReason | null>(null);
  const [resumed, setResumed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [services, setServices] = useState<readonly ApplicationService[]>([]);
  const [values, setValues] = useState<Record<string, ApplicationFieldValue>>({});
  /** Repeatable sections, keyed by section id (`normalizeEntries`). */
  const [entries, setEntries] = useState<Record<string, readonly ApplicationEntryDto[]>>({});
  const entryCounter = useRef(0);
  /**
   * P-395 — the one entry open for editing in each repeatable section; the
   * others read as one-line summaries. `null` = all collapsed.
   */
  const [openEntries, setOpenEntries] = useState<Readonly<Record<string, string | null>>>({});
  const [attachments, setAttachments] = useState<readonly DraftAttachmentDto[]>([]);
  const [uploadFiles, setUploadFiles] = useState<Record<string, readonly UploadedFile[]>>({});

  const [stepId, setStepId] = useState<StepId>('services');
  const [visited, setVisited] = useState<ReadonlySet<StepId>>(new Set(['services']));
  /** A container id to move focus into once React has rendered the change. */
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [servicesError, setServicesError] = useState<string | null>(null);
  const [summaryItems, setSummaryItems] = useState<readonly ErrorSummaryItem[]>([]);

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const [submitResult, setSubmitResult] = useState<SubmitApplicationDto | null>(null);

  const [liveMessage, setLiveMessage] = useState('');
  const localFileCounter = useRef(0);

  const documentTitle =
    nominee == null ? content.documentTitle : content.nomination.search.documentTitle;
  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);

  /* ── load: schema + start/resume draft ─────────────────────────────────── */
  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    setLoadError(null);
    void Promise.all([
      service.getApplicationFormSchema(),
      service.startOrResumeDraft(),
      service.getApplicationPrefill(),
    ]).then(async ([publishedResult, startResult, prefillResult]) => {
      // A draft keeps the form version it was started on, even after a newer
      // version is published — its saved answers belong to that version.
      const pinnedVersion = startResult.ok ? startResult.value.draft?.schemaVersion : undefined;
      const schemaResult =
        publishedResult.ok &&
        pinnedVersion != null &&
        pinnedVersion !== publishedResult.value.version
          ? await service.getApplicationFormSchema(pinnedVersion)
          : publishedResult;
      if (cancelled) {
        return;
      }
      if (!schemaResult.ok) {
        // `04` §11: Field-map-unavailable is an explicit blocked state (`G5`).
        if (schemaResult.error.status === 404) {
          setPhase('schema-unavailable');
        } else {
          setLoadError(schemaResult.error);
          setPhase('error');
        }
        return;
      }
      if (!startResult.ok) {
        setLoadError(startResult.error);
        setPhase('error');
        return;
      }
      /*
       * `P-392` — an identity field the Academy verified is FAST's, not the
       * applicant's: the server stores FAST's value whatever is sent, so the
       * form shows it read-only rather than accept an edit it will discard.
       * The prefill omits a value the form would refuse, so a locked field
       * is never one that blocks submission.
       */
      const suggested = prefillResult.ok ? prefillResult.value : {};
      const verified = Object.fromEntries(
        Object.entries(suggested).filter(
          ([id, value]) =>
            value !== '' &&
            schemaResult.value.fields.some(
              (field) => field.id === id && field.ownership === 'sso-profile'
            )
        )
      );
      setSchema({
        ...schemaResult.value,
        fields: schemaResult.value.fields.map((field) =>
          field.id in verified ? { ...field, readOnly: true } : field
        ),
      });
      const {
        draft,
        resumed: wasResumed,
        blockReason: reason,
        blockedByApplicationId,
      } = startResult.value;
      if (draft == null) {
        setBlockedBy(blockedByApplicationId);
        setBlockReason(reason);
        setPhase('blocked');
        return;
      }
      setServices(draft.services);
      /*
       * The draft first, then the Academy's suggestions UNDER it.
       *
       * ⚠️ Order matters and this is the whole rule: a value the applicant
       * typed and saved must never be replaced by one we suggested. Spreading
       * the prefill first and the draft second means a suggestion only ever
       * lands in a field the draft left empty.
       *
       * A failed prefill is not an error either — the form simply opens
       * blank, exactly as it did before, so the Academy's API being down
       * cannot stop somebody applying.
       *
       * The verified identity is the exception, and goes last: it replaces
       * anything a draft saved before the lock carries.
       */
      const filled = Object.fromEntries(
        Object.entries(suggested).filter(([field]) => {
          const existing = draft.values[field];
          return field in verified || existing == null || existing === '';
        })
      );
      const merged = { ...filled, ...draft.values, ...verified };
      setValues(merged);
      // A draft saved before `dm-gap-01.2026-09-21` carries no `entries`; the
      // adapter reads its flat values as exactly one entry per repeatable
      // section, so historical work opens intact and is never rewritten.
      const normalized = normalizeEntries(schemaResult.value, {
        values: merged,
        entries: draft.entries,
      });
      setEntries(normalized);
      setPrefilledFields(Object.keys(filled));
      setAttachments(draft.attachments);
      // Keyed the same way uploads are, so a per-entry file reopens inside the
      // entry that owns it — and a pre-`entryId` file keeps its old flat key.
      setUploadFiles(
        draft.attachments.reduce<Record<string, readonly UploadedFile[]>>((map, attachment) => {
          const key = attachmentKey(
            attachment.ruleId,
            attachmentEntryId(schemaResult.value, attachment, normalized)
          );
          // BUG-066 — a file the rule no longer accepts says so on the file
          // itself, so the applicant sees which one to replace.
          const rule = schemaResult.value.attachments.find(
            (candidate) => candidate.id === attachment.ruleId
          );
          const file: UploadedFile =
            rule == null || isAttachmentAccepted(schemaResult.value, attachment)
              ? { id: attachment.id, name: attachment.fileName, status: 'success' }
              : {
                  id: attachment.id,
                  name: attachment.fileName,
                  status: 'error',
                  errorMessage: content.validation.replaceAttachment(
                    ruleLabel(rule, locale),
                    attachment.fileName,
                    formatsLabel(rule, locale)
                  ),
                };
          return { ...map, [key]: [...(map[key] ?? []), file] };
        }, {})
      );
      setResumed(wasResumed);
      setLastSavedAt(wasResumed ? draft.updatedAt : null);
      setPhase('ready');
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  /* ── focus management ──────────────────────────────────────────────────── */
  const readyOnce = useRef(false);
  useEffect(() => {
    if (phase === 'ready' && !readyOnce.current) {
      readyOnce.current = true;
      document.getElementById('eh-new-application-title')?.focus();
    }
  }, [phase]);

  const stepChanged = useRef(false);
  useEffect(() => {
    if (stepChanged.current) {
      document.getElementById('eh-step-heading')?.focus();
    }
    stepChanged.current = true;
  }, [stepId]);

  /**
   * Adding or removing a repeatable entry moves focus deliberately: into the
   * new entry's first field, or onto the add control when an entry is gone.
   * Deferred through state so the node exists by the time it is focused.
   */
  useEffect(() => {
    if (pendingFocus == null) {
      return;
    }
    focusFieldTarget(pendingFocus);
    setPendingFocus(null);
  }, [pendingFocus]);

  /** The stepper stacks below the tablet breakpoint — 7 steps never fit a phone. */
  const compactStepper = useMediaQuery('(max-width: 47.98rem)');

  /* ── unsaved-changes guard ─────────────────────────────────────────────── */
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && phase === 'ready' && currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => {
    if (!dirty || phase !== 'ready') {
      return;
    }
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty, phase]);

  /**
   * **J-01 Identity Linking — the prerequisite layer.** The journey is explicit
   * that it "applies as a prerequisite layer **before form completion begins**",
   * so it renders instead of the form, not beside it.
   *
   * An authenticated applicant never sees it: §3B row 1 resolves them directly
   * from their account, with no matching needed.
   *
   * ⚠️ P-405: the route is behind `RequireAuth`, so a guest is sent to sign in
   * before this page mounts, and this branch is not reached today. It is kept
   * so the guest path can be re-enabled by moving the route back out of the
   * guard.
   */
  if (!isAuthenticated && identitySession == null) {
    return (
      <Section aria-labelledby="eh-identity-heading">
        <Container>
          {/* The page keeps its own H1 while the gate runs: the applicant is on
              "New application", and identity linking is its first step — not a
              separate page with a dangling H2. */}
          <div className={styles.hero}>
            <PageHead
              tone="brand"
              titleId="eh-new-application-title"
              title={content.title}
              lead={content.intro}
              breadcrumbs={
                <Breadcrumbs
                  items={[
                    { label: content.breadcrumbApplications, href: expertHubPaths.applications },
                    { label: content.title },
                  ]}
                  label={content.breadcrumbLabel}
                />
              }
            />
          </div>

          <IdentityGate onResolved={setIdentitySession} />
        </Container>
      </Section>
    );
  }

  if (phase === 'loading') {
    return (
      <Section aria-label={content.title}>
        <Container size="prose">
          <Loading variant="skeleton" lines={6} label={content.title} />
        </Container>
      </Section>
    );
  }

  if (phase === 'schema-unavailable') {
    // TODO(G5/DM-GAP-01): remove once the approved field map ships.
    return (
      // P-395 (J-Schema-Unavailable): a form that is not approved yet is
      // unavailable, not broken — a warning with one way out. Retrying cannot
      // approve a field map, so there is no retry.
      <PageLoadError
        kind="warning"
        title={content.schemaUnavailable.title}
        body={content.schemaUnavailable.body}
        retryLabel={content.actions.retry}
        action={
          nominee == null ? (
            <Button variant="primary" href={expertHubPaths.applications}>
              {content.actions.goToApplications}
            </Button>
          ) : (
            <Button variant="primary" href={expertHubPaths.internalNominations}>
              {content.nomination.backToSearch}
            </Button>
          )
        }
        size="prose"
      />
    );
  }

  if (phase === 'error') {
    const copy = loadErrorCopy(loadError ?? { status: 0, message: '' }, locale, content);
    return (
      <PageLoadError
        title={copy.title}
        body={copy.body}
        onRetry={() => setReloadKey((key) => key + 1)}
        retryLabel={content.actions.retry}
        size="prose"
      />
    );
  }

  if (phase === 'blocked' && nominee != null) {
    const nomination = content.nomination;
    return (
      <ResultCard
        tone="warning"
        titleId="eh-new-application-blocked-title"
        title={nomination.blockedTitle}
        body={
          blockReason === 'approved-trainer'
            ? nomination.blockedTrainer(nominee.name)
            : nomination.blockedOpen(nominee.name)
        }
        // P-395 (J-Nom-Blocked): one action, as designed.
        actions={
          <Button variant="primary" size="lg" href={expertHubPaths.internalNominations}>
            {nomination.backToSearch}
          </Button>
        }
      />
    );
  }

  if (phase === 'blocked') {
    // J-01 blocks for two reasons with two different exits: an open application
    // is *tracked*, whereas an already-accredited trainer is sent to add a
    // service (J-03) — a different journey entirely. One generic "blocked"
    // screen would send an accredited trainer to the wrong place.
    const approvedTrainer = blockReason === 'approved-trainer';
    const copy = approvedTrainer ? content.blockedTrainer : content.blocked;
    // An accredited trainer goes to the accredited application's add-service
    // form (J-03). `blockedBy` is null for a trainer accredited outside Expert
    // Hub: there is no form to open, so My Applications is the only exit.
    const blockedExit = approvedTrainer
      ? { href: expertHubPaths.applicationAddService, label: content.blockedTrainer.addService }
      : { href: expertHubPaths.applicationDetail, label: content.blocked.viewCurrent };
    return (
      <ResultCard
        tone={approvedTrainer ? 'info' : 'warning'}
        titleId="eh-new-application-blocked-title"
        title={copy.title}
        body={copy.body}
        // P-395 (J-Blocked, J-Blocked-Trainer): one action, as designed. With
        // nothing to open, My Applications is that action, never a dead end.
        actions={
          blockedBy != null ? (
            <Button variant="primary" size="lg" href={blockedExit.href(blockedBy)}>
              {blockedExit.label}
            </Button>
          ) : (
            <Button variant="primary" size="lg" href={expertHubPaths.applications}>
              {content.actions.goToApplications}
            </Button>
          )
        }
      />
    );
  }

  if (phase === 'submitted' && submitResult != null) {
    return (
      <ResultCard
        tone="success"
        titleId="eh-new-application-success-title"
        title={nominee == null ? content.success.title : content.nomination.successTitle}
        body={nominee == null ? content.success.body : content.nomination.successBody(nominee.name)}
        actions={
          nominee == null ? (
            <>
              <Button
                variant="primary"
                size="lg"
                href={expertHubPaths.applicationDetail(submitResult.applicationId)}
              >
                {content.actions.viewDetails}
              </Button>
              <Button variant="secondary" size="lg" href={expertHubPaths.applications}>
                {content.actions.goToApplications}
              </Button>
            </>
          ) : (
            <>
              {/* P-395 (J-Nom-Success): back to the join requests, where the
                  submitted application now waits in screening. */}
              <Button variant="primary" size="lg" href={expertHubPaths.internalApplications}>
                {content.nomination.joinRequests}
              </Button>
              <Button variant="secondary" size="lg" href={expertHubPaths.internalNominations}>
                {content.nomination.backToSearch}
              </Button>
            </>
          )
        }
      >
        {/* The reference row: icon, label, the number itself. */}
        <p className={styles.reference}>
          <Icon name="note-01" size="sm" tone="inherit" decorative />
          <span>{content.success.referenceLabel}</span>
          <bdi className={styles.referenceValue}>{submitResult.reference}</bdi>
        </p>
      </ResultCard>
    );
  }

  if (schema == null) {
    return null;
  }

  /* ── ready: derived state ──────────────────────────────────────────────── */
  const messages = content.validation;
  const completeness = validateCompleteness(
    schema,
    { services, values, entries, attachments },
    locale,
    messages
  );

  /*
   * THE STEP LIST — derived, never declared. `visibleSectionFields` decides
   * which sections exist for this selection, so a section the schema adds
   * appears on its own and one the selection empties disappears.
   *
   * P-395 — the sections are then LAID OUT into the design's seven steps
   * (`planFormSteps`): the certificates share the qualifications step, and
   * the application-level uploads sit inside the section they belong to. A
   * rule with no home keeps an attachments step, so nothing is ever lost.
   */
  const plan = planFormSteps(
    orderedSections(schema).filter(
      (section) => visibleSectionFields(schema, section.id, services, values).length > 0
    ),
    visibleAttachmentRules(schema, services)
  );
  const stepDefs: readonly { id: StepId; title: string; description?: string }[] = [
    {
      id: 'services',
      title: content.steps.services,
      description: content.stepDescriptions.services,
    },
    ...plan.steps.map((step) => ({
      id: step.id,
      title: content.joinStepTitles(step.sections.map((section) => sectionTitle(section, locale))),
    })),
    ...(plan.unhousedRules.length > 0
      ? [
          {
            id: 'attachments',
            title: content.steps.attachments,
            description: content.stepDescriptions.attachments,
          },
        ]
      : []),
    { id: 'review', title: content.steps.review, description: content.stepDescriptions.review },
  ];
  /**
   * Where a review link or an error leads: a section's or an upload's own
   * step, which may be shared (`section:certifications` → the qualifications
   * step, `attachment:cv` → the experience step).
   */
  const resolveStepId = (id: string): StepId => {
    if (id.startsWith(SECTION_STEP_PREFIX)) {
      return plan.stepOfSection[id.slice(SECTION_STEP_PREFIX.length)] ?? id;
    }
    if (id.startsWith('attachment:')) {
      return plan.stepOfRule[id.slice('attachment:'.length)] ?? 'attachments';
    }
    return id;
  };
  // Clamped: a selection change can retire the step the applicant is standing on.
  const stepIndex = Math.max(
    0,
    stepDefs.findIndex((candidate) => candidate.id === stepId)
  );
  const currentStep = stepDefs[stepIndex];
  /*
   * J-Personal-Errors — a step is marked in the stepper while it holds an
   * error: the services step on its group error, a section step on any field
   * error that belongs to its section (an entry's key carries the field id).
   */
  const stepsWithErrors = new Set<StepId>(
    [
      servicesError != null ? 'services' : null,
      ...Object.keys(fieldErrors).map((key) => {
        const sectionId = schema.fields.find(
          (field) => field.id === splitEntryKey(key).fieldId
        )?.sectionId;
        return sectionId == null ? null : (plan.stepOfSection[sectionId] ?? null);
      }),
    ].filter((id): id is StepId => id != null)
  );
  const currentPlanStep = plan.steps.find((step) => step.id === currentStep.id);

  const markDirty = () => {
    setDirty(true);
    setSaveFailed(false);
  };

  const handleToggleService = (toggled: ApplicationService) => {
    // Values are preserved when a service is deselected (nothing documents a
    // required removal); requiredness/visibility re-derive automatically.
    setServices((current) =>
      current.includes(toggled)
        ? current.filter((candidate) => candidate !== toggled)
        : [...current, toggled]
    );
    setServicesError(null);
    setSummaryItems([]);
    setLiveMessage(content.serviceStep.fieldsUpdated);
    markDirty();
  };

  const clearError = (key: string) =>
    setFieldErrors((current) => {
      if (current[key] == null) {
        return current;
      }
      const next = { ...current };
      delete next[key];
      return next;
    });

  /**
   * J-01/F1 AC-6 — flag a field the moment its value is final, not only when
   * the step is left: each judged field's message is set, or cleared.
   */
  const applyLiveErrors = (
    judged: Readonly<Record<string, string | null>>,
    keyOf: (fieldId: string) => string
  ) =>
    setFieldErrors((current) => {
      const next = { ...current };
      for (const [fieldId, message] of Object.entries(judged)) {
        if (message == null) {
          delete next[keyOf(fieldId)];
        } else {
          next[keyOf(fieldId)] = message;
        }
      }
      return next;
    });

  const isJudgedOnChange = (fieldId: string) => {
    const field = schema?.fields.find((candidate) => candidate.id === fieldId);
    return field != null && judgedOnChange(field);
  };

  const handleFieldChange = (fieldId: string, value: ApplicationFieldValue) => {
    const next = { ...values, [fieldId]: value };
    setValues(next);
    if (schema != null && isJudgedOnChange(fieldId)) {
      applyLiveErrors(
        liveFieldErrors(schema, fieldId, next, services, locale, messages),
        (id) => id
      );
    } else {
      clearError(fieldId);
    }
    markDirty();
  };

  const handleFieldBlur = (fieldId: string) => {
    if (schema != null) {
      applyLiveErrors(
        liveFieldErrors(schema, fieldId, values, services, locale, messages),
        (id) => id
      );
    }
  };

  /* ── repeatable entries ────────────────────────────────────────────────── */

  const handleEntryFieldChange = (
    sectionId: string,
    entryId: string,
    fieldId: string,
    value: ApplicationFieldValue
  ) => {
    setEntries((current) => ({
      ...current,
      [sectionId]: (current[sectionId] ?? []).map((entry) =>
        entry.entryId === entryId
          ? { entryId, values: { ...entry.values, [fieldId]: value } }
          : entry
      ),
    }));
    const entry = (entries[sectionId] ?? []).find((candidate) => candidate.entryId === entryId);
    if (schema != null && entry != null && isJudgedOnChange(fieldId)) {
      applyLiveErrors(
        liveFieldErrors(
          schema,
          fieldId,
          { ...entry.values, [fieldId]: value },
          services,
          locale,
          messages
        ),
        (id) => entryFieldKey(entryId, id)
      );
    } else {
      clearError(entryFieldKey(entryId, fieldId));
    }
    markDirty();
  };

  const handleEntryFieldBlur = (sectionId: string, entryId: string, fieldId: string) => {
    const entry = (entries[sectionId] ?? []).find((candidate) => candidate.entryId === entryId);
    if (schema != null && entry != null) {
      applyLiveErrors(
        liveFieldErrors(schema, fieldId, entry.values, services, locale, messages),
        (id) => entryFieldKey(entryId, id)
      );
    }
  };

  const handleAddEntry = (section: ApplicationSectionSchema) => {
    // `-n` keeps generated ids clear of the adapter's `<section>-1`, which a
    // historical draft's single entry already owns.
    // BUG-065 — the counter restarts on every load, so a reopened draft
    // already holds `-n1`, `-n2`…: skip every id an entry or a stored file
    // still owns. A reused id made the new entry share the old one's
    // certificate slot and hit its one-file limit.
    const taken = new Set([
      ...Object.values(entries).flatMap((list) => list.map((entry) => entry.entryId)),
      ...attachments.flatMap((attachment) => attachment.entryId ?? []),
    ]);
    let entryId: string;
    do {
      entryCounter.current += 1;
      entryId = `${section.id}-n${entryCounter.current}`;
    } while (taken.has(entryId));
    const index = (entries[section.id] ?? []).length;
    setEntries((current) => ({
      ...current,
      [section.id]: [...(current[section.id] ?? []), { entryId, values: {} }],
    }));
    setLiveMessage(content.repeatable.added(entryTitle(section, locale, index)));
    // The new entry is the one open; the one being edited folds to its summary.
    setOpenEntries((current) => ({ ...current, [section.id]: entryId }));
    setPendingFocus(`eh-entry-fields-${entryId}`);
    markDirty();
  };

  const handleRemoveEntry = (section: ApplicationSectionSchema, entryId: string) => {
    const index = (entries[section.id] ?? []).findIndex((entry) => entry.entryId === entryId);
    const ruleIds = new Set(entryAttachmentRules(schema, section.id, services).map((r) => r.id));
    // The entry's own files go with it — including a pre-`entryId` file, which
    // belongs to the first entry and would otherwise be inherited by the next.
    const doomed = attachments.filter(
      (attachment) =>
        attachment.entryId === entryId ||
        (attachment.entryId == null && index === 0 && ruleIds.has(attachment.ruleId))
    );
    setEntries((current) => ({
      ...current,
      [section.id]: (current[section.id] ?? []).filter((entry) => entry.entryId !== entryId),
    }));
    setAttachments((current) => current.filter((item) => !doomed.includes(item)));
    setUploadFiles((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => !key.endsWith(`::${entryId}`)))
    );
    for (const attachment of doomed) {
      void service.removeAttachment(attachment.id);
    }
    setLiveMessage(content.repeatable.removed(entryTitle(section, locale, Math.max(index, 0))));
    setOpenEntries((current) =>
      current[section.id] === entryId ? { ...current, [section.id]: null } : current
    );
    setPendingFocus(`eh-add-${section.id}`);
    markDirty();
  };

  /* ── step gates (`BR-0105` progressively) ──────────────────────────────── */
  const validateServicesStep = (): boolean => {
    if (services.length === 0) {
      setServicesError(content.serviceStep.noneSelectedError);
      setSummaryItems([
        { targetId: 'eh-field-services', message: content.serviceStep.noneSelectedError },
      ]);
      focusFieldTarget('eh-field-services');
      return false;
    }
    setServicesError(null);
    return true;
  };

  /**
   * The gate runs over THIS step's sections and uploads only: the summary
   * must never list a field the applicant cannot see from here.
   */
  const checkSection = (
    section: ApplicationSectionSchema,
    errors: Record<string, string>,
    items: ErrorSummaryItem[],
    toOpen: Record<string, string | null>
  ) => {
    if (section.repeatable != null) {
      const rules = entryAttachmentRules(schema, section.id, services);
      const start = items.length;
      /** Each item's entry, so items of a collapsed entry can be retargeted. */
      const owners: string[] = [];
      (entries[section.id] ?? []).forEach((entry, index) => {
        const before = items.length;
        const title = entryTitle(section, locale, index);
        for (const field of visibleSectionFields(schema, section.id, services, entry.values)) {
          const message = validateFieldValue(
            field,
            entry.values[field.id],
            services,
            locale,
            messages,
            entry.values
          );
          if (message != null) {
            const key = entryFieldKey(entry.entryId, field.id);
            errors[key] = message;
            items.push({
              targetId: `eh-field-${key}`,
              message: `${title} — ${fieldLabel(field, locale)}: ${message}`,
            });
          }
        }
        for (const rule of rules) {
          const gap = attachmentGap(rule, entry.entryId, index);
          if (gap != null) {
            items.push({
              targetId: `eh-field-attachment-${attachmentKey(rule.id, entry.entryId)}`,
              message: `${title} — ${gap}`,
            });
          }
        }
        owners.push(...items.slice(before).map(() => entry.entryId));
      });
      /*
       * P-395 — one entry open at a time: the first entry holding an error
       * opens, and an error in an entry left collapsed links to its «تعديل»,
       * which opens it. No error is ever out of reach of the summary.
       */
      const first = owners[0];
      if (first != null) {
        toOpen[section.id] = first;
        owners.forEach((owner, offset) => {
          if (owner !== first) {
            items[start + offset] = { ...items[start + offset], targetId: `eh-entry-${owner}` };
          }
        });
      }
    } else {
      for (const field of visibleSectionFields(schema, section.id, services, values)) {
        const message = validateFieldValue(
          field,
          values[field.id],
          services,
          locale,
          messages,
          values
        );
        if (message != null) {
          errors[field.id] = message;
          items.push({
            targetId: `eh-field-${field.id}`,
            message: `${fieldLabel(field, locale)}: ${message}`,
          });
        }
      }
    }
  };

  /**
   * What an upload slot still needs, or `null`: a file in a format the rule no
   * longer accepts is to be replaced (BUG-066 — a DOC/DOCX saved before the
   * join request became PDF-only), and a required slot with no file is to be
   * filled. Only an accepted file counts as the slot's file.
   */
  const attachmentGap = (
    rule: ApplicationAttachmentRule,
    entryId?: string,
    entryIndex = 0
  ): string | null => {
    const inSlot =
      entryId == null
        ? attachments.filter((attachment) => attachment.ruleId === rule.id)
        : entryAttachments(attachments, rule.id, entryId, entryIndex);
    const wrong = inSlot.find((attachment) => !isAttachmentAccepted(schema, attachment));
    if (wrong != null) {
      return content.validation.replaceAttachment(
        ruleLabel(rule, locale),
        wrong.fileName,
        formatsLabel(rule, locale)
      );
    }
    return isRuleRequired(rule, services) && inSlot.length === 0
      ? messages.missingAttachment(ruleLabel(rule, locale))
      : null;
  };

  /** The application-level uploads a step holds that still need a file. */
  const missingRuleItems = (
    rules: readonly ApplicationAttachmentRule[]
  ): readonly ErrorSummaryItem[] =>
    rules.flatMap((rule) => {
      const gap = attachmentGap(rule);
      return gap == null ? [] : [{ targetId: `eh-field-attachment-${rule.id}`, message: gap }];
    });

  const validateSectionStep = (step: SectionStepPlan): boolean => {
    const errors: Record<string, string> = {};
    // In the order the step shows them, so the first item is the first field.
    const items: ErrorSummaryItem[] = [...missingRuleItems(step.rulesBefore)];
    const toOpen: Record<string, string | null> = {};
    for (const section of step.sections) {
      checkSection(section, errors, items, toOpen);
    }
    items.push(...missingRuleItems(step.rulesAfter));

    setFieldErrors(errors);
    setSummaryItems(items);
    setOpenEntries((current) => ({ ...current, ...toOpen }));
    if (items.length > 0) {
      // Deferred: the entry that holds the first error may only now be opening.
      setPendingFocus(items[0].targetId);
      return false;
    }
    return true;
  };

  const validateAttachmentsStep = (): boolean => {
    const items: ErrorSummaryItem[] = [...missingRuleItems(plan.unhousedRules)];
    setSummaryItems(items);
    if (items.length > 0) {
      focusFieldTarget(items[0].targetId);
      return false;
    }
    return true;
  };

  /**
   * P-395 — arriving on a step opens, in each repeatable section, the first
   * entry that is not complete yet; a complete entry reads as its summary.
   * Decided on arrival, never while typing, so an entry does not fold away
   * under the applicant's hands the moment it becomes valid.
   */
  const firstIncompleteEntries = (step: StepId): Record<string, string | null> => {
    const opened: Record<string, string | null> = {};
    const target = plan.steps.find((candidate) => candidate.id === step);
    for (const section of target?.sections ?? []) {
      if (section.repeatable == null) {
        continue;
      }
      opened[section.id] =
        (entries[section.id] ?? []).find(
          (entry) =>
            Object.keys(completeness.fieldErrors).some((key) =>
              key.startsWith(`${entry.entryId}::`)
            ) ||
            completeness.missingAttachmentRuleIds.some((key) => key.endsWith(`::${entry.entryId}`))
        )?.entryId ?? null;
    }
    return opened;
  };

  const goToStep = (next: StepId) => {
    setSummaryItems([]);
    setStepId(next);
    setVisited((current) => new Set([...current, next]));
    setOpenEntries((current) => ({ ...current, ...firstIncompleteEntries(next) }));
  };

  const handleNext = () => {
    const passed =
      currentStep.id === 'services'
        ? validateServicesStep()
        : currentStep.id === 'attachments'
          ? validateAttachmentsStep()
          : currentPlanStep == null || validateSectionStep(currentPlanStep);
    if (!passed) {
      return;
    }
    goToStep(stepDefs[Math.min(stepIndex + 1, stepDefs.length - 1)].id);
  };

  /**
   * What to tell someone whose upload was refused.
   *
   * The server answers a rule breach with a sentence that names it — the
   * format, the size cap, the count. That sentence is the useful one, so it
   * is shown as-is; the page's own "try again" is kept for the cases where
   * there is nothing to say (a network drop, a 500), because retrying is
   * genuinely the right advice then and only then.
   */
  const uploadFailureMessage = (error: ExpertHubApiError, rule: ApplicationAttachmentRule) => {
    // The server says WHY with a `reason`, and the page says it in the
    // applicant's language — the problem's `detail` is English («This document
    // accepts 1 file(s).») and is never shown raw (RUN-020 / BUG-013).
    switch (error.reason) {
      case 'format':
        return messages.fileFormat(rule.acceptedFormats.join(', '));
      case 'size':
        return messages.fileSize(rule.maxSizeMb);
      case 'count':
        return messages.fileCount(rule.maxCount);
      default:
        break;
    }
    // 413 never reaches the API — a reverse proxy refused the body first. The
    // person cannot act on "try again", but they can act on "it is too big",
    // and support can act on knowing it was the proxy.
    if (error.status === 413) {
      return content.attachmentsStep.uploadTooLargeForServer;
    }
    // Anything else carries its status, so a screenshot is a diagnosis rather
    // than the start of one.
    return error.status > 0
      ? `${content.attachmentsStep.uploadFailed}${content.attachmentsStep.uploadFailureCode(error.status)}`
      : content.attachmentsStep.uploadFailed;
  };

  /* ── attachments (`BR-0106` immediate validation; `G26`/`G27` seam) ────── */
  const handleSelectFiles = (
    rule: ApplicationAttachmentRule,
    selected: File[],
    entryId?: string
  ) => {
    const key = attachmentKey(rule.id, entryId);
    for (const file of selected) {
      const existingCount = (uploadFiles[key] ?? []).filter(
        (entry) => entry.status !== 'error'
      ).length;
      const invalid = validateAttachmentFile(rule, file, existingCount, messages);
      localFileCounter.current += 1;
      const localId = `local-${localFileCounter.current}`;
      if (invalid != null) {
        setUploadFiles((current) => ({
          ...current,
          [key]: [
            ...(current[key] ?? []),
            { id: localId, name: file.name, status: 'error', errorMessage: invalid },
          ],
        }));
        setLiveMessage(invalid);
        continue;
      }
      setUploadFiles((current) => ({
        ...current,
        [key]: [...(current[key] ?? []), { id: localId, name: file.name, status: 'uploading' }],
      }));
      markDirty();
      void service.uploadAttachment(rule.id, file, entryId).then((result) => {
        setUploadFiles((current) => ({
          ...current,
          [key]: (current[key] ?? []).map((entry) =>
            entry.id !== localId
              ? entry
              : result.ok
                ? { id: result.value.id, name: entry.name, status: 'success' as const }
                : {
                    ...entry,
                    status: 'error' as const,
                    // The server explains a refusal — wrong format, too large,
                    // too many. Replacing that with "try again" hides the one
                    // thing the person needs in order to succeed.
                    errorMessage: uploadFailureMessage(result.error, rule),
                  }
          ),
        }));
        if (result.ok) {
          setAttachments((current) => [...current, result.value]);
        } else {
          setLiveMessage(uploadFailureMessage(result.error, rule));
        }
      });
    }
  };

  /** BUG-064 — where a stored file opens; the uploader's ids are the stored ones. */
  const storedFileUrl = (fileId: string) =>
    attachments.find((attachment) => attachment.id === fileId)?.url;

  const handleRemoveFile = (ruleId: string, fileId: string, entryId?: string) => {
    const key = attachmentKey(ruleId, entryId);
    const before = uploadFiles[key] ?? [];
    setUploadFiles((current) => ({
      ...current,
      [key]: (current[key] ?? []).filter((entry) => entry.id !== fileId),
    }));
    const stored = attachments.find((attachment) => attachment.id === fileId);
    if (stored != null) {
      setAttachments((current) => current.filter((attachment) => attachment.id !== fileId));
      markDirty();
      // ⚠️ A removal the server refused is NOT a removal: the file is still on
      // the draft, still counts against the rule's limit, and is submitted.
      // Pretending otherwise is how a deleted CV came back (RUN-020).
      void service.removeAttachment(fileId).then((result) => {
        if (result.ok) {
          return;
        }
        setAttachments((current) => [...current, stored]);
        setUploadFiles((current) => ({ ...current, [key]: before }));
        setLiveMessage(content.attachmentsStep.removeFailed);
      });
    }
  };

  /* ── draft save (explicit — autosave not documented, deferred) ─────────── */
  const handleSaveDraft = () => {
    // J-01 governing rule 2 + §5's last-but-one row: "Save Draft attempted (any
    // identity type, not logged in) → always redirected to login/account
    // creation first". The guest is told why rather than watching a button do
    // nothing, and their entered data stays on screen.
    if (!canSaveDraft) {
      setDraftBlocked(true);
      return;
    }
    setSaving(true);
    setSaveFailed(false);
    void service.saveDraft({ services, values, entries }).then((result) => {
      setSaving(false);
      if (result.ok) {
        setLastSavedAt(result.value.updatedAt);
        setDirty(false);
      } else {
        setSaveFailed(true);
      }
    });
  };

  /* ── submit (`BR-0105` gate + confirm + `BR-0107` reference) ───────────── */
  const handleConfirmSubmit = () => {
    setSubmitting(true);
    setSubmitFailed(false);
    void service.submitApplication({ services, values, entries }).then((result) => {
      setSubmitting(false);
      setConfirmOpen(false);
      if (result.ok) {
        setDirty(false);
        setSubmitResult(result.value);
        setPhase('submitted');
      } else {
        setSubmitFailed(true);
      }
    });
  };

  /**
   * J-Review-Guest — the guest who passed the identity gate. Their sign-in
   * comes back to this form (`returnUrl`); it does NOT bring back what they
   * typed — a guest cannot save a draft, and nothing identifying is kept in
   * the browser — so no copy here promises that it does.
   */
  const guestApplicant = nominee == null && !isAuthenticated;
  const signInHref = loginWithReturn(expertHubPaths.applicationsNew);

  const savedTime =
    lastSavedAt == null
      ? null
      : formatDate(new Date(lastSavedAt), locale, {
          timeStyle: 'short',
        });

  return (
    <Section aria-labelledby="eh-new-application-title">
      <Container>
        {/* Same tree as the identity gate's hero, so the `<h1>` node survives
            the gate resolving — focus and references to it stay valid. */}
        <div className={styles.hero}>
          <PageHead
            tone="brand"
            titleId="eh-new-application-title"
            title={nominee == null ? content.title : content.nomination.title}
            lead={nominee == null ? content.intro : undefined}
            breadcrumbs={
              <Breadcrumbs
                items={
                  nominee == null
                    ? [
                        {
                          label: content.breadcrumbApplications,
                          href: expertHubPaths.applications,
                        },
                        { label: content.title },
                      ]
                    : [
                        {
                          label: content.nomination.joinRequests,
                          href: expertHubPaths.internalApplications,
                        },
                        {
                          label: content.nomination.breadcrumbList,
                          href: expertHubPaths.internalNominations,
                        },
                        { label: nominee.name },
                      ]
                }
                label={content.breadcrumbLabel}
              />
            }
          />
        </div>

        {/* Banner rows above the steps (redesign `.v2-banner2`): who the form is
            for, a resumed draft, and what a guest cannot do. */}
        {nominee != null && (
          <div className={styles.banner} data-tone="info" role="note">
            <IconTile icon="information-circle" tone="info" />
            <Typography as="p" variant="text-md" className={styles.bannerText}>
              {content.nomination.onBehalf(nominee.name)}
            </Typography>
          </div>
        )}
        {resumed && (
          <div className={styles.banner} data-tone="success" role="note">
            <IconTile icon="task-done-01" tone="success" />
            <Typography as="p" variant="text-md" className={styles.bannerText}>
              {content.draft.resumedNotice}
            </Typography>
          </div>
        )}

        {/* J-01 governing rule 2 — a guest can fill the whole form, and is
            told up front what they cannot do, rather than discovering it when
            a button refuses. */}
        {!canSaveDraft && (
          <div className={styles.banner} data-tone="info" role="note">
            <IconTile icon="information-circle" tone="info" />
            <div className={styles.bannerText}>
              <Typography as="p" variant="text-md" weight="semibold">
                {identityContent.guest.bannerTitle}
              </Typography>
              <Typography as="p" variant="text-sm" color="muted">
                {identityContent.guest.bannerBody}
              </Typography>
            </div>
            <Button variant="primary" size="md" href={signInHref}>
              {identityContent.guest.signInAction}
            </Button>
          </div>
        )}

        <Card effect="stroke" className={styles.stepper}>
          <Steps
            steps={stepDefs.map(({ id, title, description }) => ({
              id,
              label: title,
              description,
              error: stepsWithErrors.has(id) || undefined,
            }))}
            currentId={currentStep.id}
            orientation={compactStepper ? 'vertical' : 'horizontal'}
            completedIds={[...visited].filter((id) => id !== currentStep.id)}
            onStepClick={(id) => {
              if (visited.has(id)) {
                goToStep(id);
              }
            }}
            label={content.stepperLabel}
          />
        </Card>

        {/* Announces dynamic field/upload changes to assistive tech. */}
        <div className={styles.visuallyHidden} aria-live="polite">
          {liveMessage}
        </div>

        <Card
          effect="stroke"
          as="section"
          aria-labelledby="eh-step-heading"
          className={styles.stepCard}
        >
          {/* One child, so the card body's own gap never opens between the
              header, body and footer bands. */}
          <div className={styles.stepFrame}>
            <div className={styles.stepHead}>
              <span className={styles.stepCounter}>
                {content.stepCounter(stepIndex + 1, stepDefs.length)}
              </span>
              <Typography
                as="h2"
                id="eh-step-heading"
                variant="display-md"
                weight="bold"
                tabIndex={-1}
                className={styles.stepTitle}
              >
                {currentStep.title}
              </Typography>
              {currentStep.id === 'services' && (
                <Typography as="p" id="eh-services-hint" variant="text-md" color="muted">
                  {content.serviceStep.hint}
                </Typography>
              )}
            </div>

            <div className={styles.stepBody}>
              <ApplicationErrorSummary title={messages.summaryTitle} items={summaryItems} />

              {/* §5 — "Save Draft attempted, not logged in → always redirected to
              login/account creation first". The entered data stays on screen. */}
              {draftBlocked && (
                <Alert
                  tone="warning"
                  role="alert"
                  title={identityContent.guest.saveDraftBlockedTitle}
                  action={
                    <Button variant="secondary" size="sm" href={signInHref}>
                      {identityContent.guest.signInAction}
                    </Button>
                  }
                >
                  {identityContent.guest.saveDraftBlockedBody}
                </Alert>
              )}

              {currentStep.id === 'services' && (
                <ServiceSelection
                  schema={schema}
                  selected={services}
                  onToggle={handleToggleService}
                  content={content}
                  error={servicesError}
                  describedBy="eh-services-hint"
                />
              )}

              {currentPlanStep != null && (
                <div className={styles.sections}>
                  {/*
                Said out loud when the Academy filled anything in — on the step
                that holds those fields, not on all of them. Silence would
                present its record as the applicant's own entry, and these are
                fields they are about to put their name to.
              */}
                  {prefilledFields.some((id) =>
                    currentPlanStep.sections.some(
                      (section) =>
                        schema.fields.find((field) => field.id === id)?.sectionId === section.id
                    )
                  ) && (
                    <Alert tone="info" title={content.prefill.title} role="status">
                      {content.prefill.body}
                    </Alert>
                  )}
                  {currentPlanStep.rulesBefore.length > 0 && (
                    <AttachmentSection
                      schema={schema}
                      rules={currentPlanStep.rulesBefore}
                      services={services}
                      files={uploadFiles}
                      locale={locale}
                      content={content}
                      onSelect={handleSelectFiles}
                      onRemove={handleRemoveFile}
                      fileUrl={storedFileUrl}
                    />
                  )}
                  {currentPlanStep.sections.map((currentSection) =>
                    currentSection.repeatable != null ? (
                      <RepeatableSection
                        key={currentSection.id}
                        schema={schema}
                        section={currentSection}
                        services={services}
                        entries={entries[currentSection.id] ?? []}
                        errors={fieldErrors}
                        files={uploadFiles}
                        locale={locale}
                        content={content}
                        onChange={(entryId, fieldId, value) =>
                          handleEntryFieldChange(currentSection.id, entryId, fieldId, value)
                        }
                        onBlur={(entryId, fieldId) =>
                          handleEntryFieldBlur(currentSection.id, entryId, fieldId)
                        }
                        onAdd={() => handleAddEntry(currentSection)}
                        onRemove={(entryId) => handleRemoveEntry(currentSection, entryId)}
                        onSelectFiles={(rule, entryId, selected) =>
                          handleSelectFiles(rule, selected, entryId)
                        }
                        openEntryId={openEntries[currentSection.id] ?? null}
                        onOpen={(entryId) => {
                          setOpenEntries((current) => ({
                            ...current,
                            [currentSection.id]: entryId,
                          }));
                          setPendingFocus(`eh-entry-fields-${entryId}`);
                        }}
                        onRemoveFile={(ruleId, entryId, fileId) =>
                          handleRemoveFile(ruleId, fileId, entryId)
                        }
                        fileUrl={storedFileUrl}
                      />
                    ) : (
                      <ApplicationFormSection
                        key={currentSection.id}
                        schema={schema}
                        section={currentSection}
                        services={services}
                        values={values}
                        errors={fieldErrors}
                        locale={locale}
                        content={content}
                        onChange={handleFieldChange}
                        onBlur={handleFieldBlur}
                      />
                    )
                  )}
                  {currentPlanStep.rulesAfter.length > 0 && (
                    <AttachmentSection
                      schema={schema}
                      rules={currentPlanStep.rulesAfter}
                      services={services}
                      files={uploadFiles}
                      locale={locale}
                      content={content}
                      onSelect={handleSelectFiles}
                      onRemove={handleRemoveFile}
                      fileUrl={storedFileUrl}
                    />
                  )}
                </div>
              )}

              {currentStep.id === 'attachments' && (
                <AttachmentSection
                  schema={schema}
                  rules={plan.unhousedRules}
                  intro
                  services={services}
                  files={uploadFiles}
                  locale={locale}
                  content={content}
                  onSelect={handleSelectFiles}
                  onRemove={handleRemoveFile}
                  fileUrl={storedFileUrl}
                />
              )}

              {currentStep.id === 'review' && (
                <>
                  {/*
                J-Review-Guest — a guest who passed the identity gate cannot
                submit: the submit endpoint needs a session. Said before they
                press the button, with the way to sign in.
              */}
                  {guestApplicant && (
                    <Alert
                      tone="warning"
                      role="note"
                      title={identityContent.guest.submitNeedsSignInTitle}
                      action={
                        <Button variant="secondary" size="sm" href={signInHref}>
                          {identityContent.guest.submitSignInAction}
                        </Button>
                      }
                    >
                      {identityContent.guest.submitNeedsSignInBody}
                    </Alert>
                  )}
                  {submitFailed && (
                    <Alert tone="error" title={content.errors.submitFailedTitle}>
                      {content.errors.submitFailedBody}
                    </Alert>
                  )}
                  <ApplicationReview
                    schema={schema}
                    services={services}
                    values={values}
                    attachments={attachments}
                    entries={entries}
                    completeness={completeness}
                    locale={locale}
                    content={content}
                    onEditStep={(id) => goToStep(resolveStepId(id))}
                  />
                </>
              )}
            </div>

            <div className={styles.actionsBar}>
              <div className={styles.actionsStart}>
                {stepIndex > 0 && (
                  <Button
                    variant="tertiary"
                    size="lg"
                    onClick={() => goToStep(stepDefs[stepIndex - 1].id)}
                  >
                    {content.actions.back}
                  </Button>
                )}
                <Button variant="secondary" size="lg" onClick={handleSaveDraft} disabled={saving}>
                  {content.actions.saveDraft}
                </Button>
                <Typography
                  as="p"
                  variant="text-sm"
                  color="muted"
                  aria-live="polite"
                  className={styles.saveNote}
                  data-failed={(!saving && saveFailed) || undefined}
                >
                  {!saving && saveFailed && (
                    <Icon name="alert-circle" size="sm" tone="inherit" decorative />
                  )}
                  <span>
                    {saving
                      ? content.draft.saving
                      : saveFailed
                        ? content.draft.saveFailed
                        : savedTime != null
                          ? `${content.draft.savedPrefix} ${savedTime}`
                          : ''}
                  </span>
                </Typography>
              </div>
              {currentStep.id !== 'review' ? (
                <Button variant="primary" size="lg" onClick={handleNext}>
                  {content.actions.nextStep(stepDefs[stepIndex + 1].title)}
                </Button>
              ) : guestApplicant ? (
                // P-395 (J-Review-Guest): a guest's submit can only fail (the
                // endpoint needs a session), so the primary action is the
                // sign-in that makes it possible.
                <Button variant="primary" size="lg" href={signInHref}>
                  {identityContent.guest.submitSignInAction}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => setConfirmOpen(true)}
                  disabled={!completeness.valid || submitting}
                >
                  {content.actions.submit}
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* `05` §0.5: submitting is state-changing → explicit confirmation. */}
        <Modal
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          title={content.confirm.title}
          icon={<IconTile icon="task-done-01" size="lg" />}
          dismissLabel={content.confirm.dismissLabel}
          footer={
            <div className={styles.modalActions}>
              <Button variant="secondary" size="md" onClick={() => setConfirmOpen(false)}>
                {content.confirm.cancelLabel}
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={handleConfirmSubmit}
                disabled={submitting}
              >
                {content.confirm.confirmLabel}
              </Button>
            </div>
          }
        >
          <Typography as="p" variant="text-md">
            {content.confirm.body}
          </Typography>
        </Modal>

        {/* Unsaved-changes warning before navigating away. */}
        <Modal
          open={blocker.state === 'blocked'}
          onClose={() => blocker.reset?.()}
          title={content.unsaved.title}
          icon={<IconTile icon="alert-02" tone="warning" size="lg" />}
          dismissLabel={content.unsaved.dismissLabel}
          footer={
            <div className={styles.modalActions}>
              <Button variant="secondary" size="md" onClick={() => blocker.proceed?.()}>
                {content.unsaved.leaveLabel}
              </Button>
              <Button variant="primary" size="md" onClick={() => blocker.reset?.()}>
                {content.unsaved.stayLabel}
              </Button>
            </div>
          }
        >
          <Typography as="p" variant="text-md">
            {content.unsaved.body}
          </Typography>
        </Modal>
      </Container>
    </Section>
  );
}
