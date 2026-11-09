import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Accordion, Alert, Loading, Modal, Tabs } from '@ds/composite';
import type { TabItem } from '@ds/composite';
import { Button, Icon, Tag, TextInput, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import type { Result } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import type { MyProfileDto } from './profile.types';
import { BIO_MAX_LENGTH } from './profile.types';
import { getProfileService } from './profileService';
import { fieldLabel } from '../applications/applicationValidation';
import { getProfileContent } from './profile.content';
import type { ProfileContent } from './profile.content';
import { ProfileHeader } from './components/ProfileHeader';
import { ProfileSection } from './components/ProfileSection';
import { ProfileFieldsForm } from './components/ProfileFieldsForm';
import { BankDataSection } from './components/BankDataSection';
import { LockedFactsSection } from './components/LockedFactsSection';
import { AcademyContracts } from './components/AcademyContracts';
import { AcademyRecordList } from './components/AcademyRecordList';
import { CertificatesSection } from './components/CertificatesSection';
import { RatingsSection } from './components/RatingsSection';
import { VisibilityConsent } from './components/VisibilityConsent';
import { BioSection } from './components/BioSection';
import styles from './MyProfilePage.module.css';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { PageHead } from '../../shared/workspace/PageHead';
import { IconTile } from '../../shared/workspace/IconTile';
import { formatNumber } from '../../shared/formatting';

/**
 * EH-TP-04 — My Profile (`/expert-hub/profile`, trainer). The authoritative
 * trainer record: view everything, edit only what's owned.
 *
 * **Conformed to journey J-14 on 2026-08-19** (`DECISIONS.md` P-52/P-53). AC-1
 * (`BR-0404`) requires self-service editing to use "the exact same
 * fields/sections as the original application form — no separate update form is
 * created". The page previously carried a bespoke three-field form; it now
 * renders `profile.formSchema` — the *same* schema EH-TP-05 renders — through
 * the same `DynamicFieldRenderer` and the same validation.
 *
 * **Editability is per field and server-decided** (P-16, P-J9): editable fields
 * save directly and reflect immediately (AC-4); FAST-owned fields are
 * request-change only and show the confirmed value with a "change pending"
 * marker beside it until FAST confirms (`BR-0404`); locked fields are visible,
 * never editable, and always state why (F2, `BR-0411`).
 *
 * The three **Locked Fields matrix** rows — classification, evaluation, and the
 * **agreement status**, which was previously not shown at all — render together
 * in `LockedFactsSection`. Ratings remain the calculated indicator only (`02D`,
 * P-06). The visibility consent toggle publishes/hides the trainer in the public
 * directory (`BR-1002/1007`, J-23).
 *
 * Consumes **only** `profileService` (mock now, Expert Hub API later); no direct
 * FAST/MTM/SSO calls. The page owns the confirmation dialogs (§0.5) + the service
 * calls; success is announced via a `role="status"` live region. No breadcrumb:
 * profile is a top-level trainer route (`05` §0.3).
 */

type Phase = 'loading' | 'error' | 'session' | 'ready';

/**
 * TR-Profile-v2 (P-395) — one overview section as a DS `Accordion` of one item,
 * so each opens and closes on its own (`.v2-acc`). The trigger carries the icon
 * tile and the title; the one-line description opens the body.
 */
function SectionAccordion({
  id,
  icon,
  title,
  description,
  open,
  children,
}: {
  readonly id: string;
  readonly icon: IconName;
  readonly title: string;
  readonly description?: string;
  /** Expanded on arrival — the section the trainer most likely came for. */
  readonly open: boolean;
  readonly children: ReactNode;
}) {
  return (
    <Accordion
      className={styles.accordion}
      label={title}
      defaultExpandedId={open ? id : ''}
      items={[
        {
          id,
          title: (
            <span className={styles.accordionTitle}>
              <IconTile icon={icon} />
              <span>{title}</span>
            </span>
          ),
          content: (
            <div className={styles.accordionBody}>
              {description != null && (
                <Typography as="p" variant="text-sm" color="muted">
                  {description}
                </Typography>
              )}
              {children}
            </div>
          ),
        },
      ]}
    />
  );
}

export default function MyProfilePage() {
  const { locale } = useLocale();
  const content = useMemo(() => getProfileContent(locale), [locale]);
  const service = getProfileService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [profile, setProfile] = useState<MyProfileDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [actionFailed, setActionFailed] = useState(false);

  const [pendingRequest, setPendingRequest] = useState<{ readonly fieldId: string } | null>(null);
  const [requestValue, setRequestValue] = useState('');
  const [pendingConsent, setPendingConsent] = useState<{ readonly next: boolean } | null>(null);

  const loadedOnce = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void service.getMyProfile().then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setProfile(result.value);
        setPhase('ready');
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
  }, [reloadKey]);

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-profile-title')?.focus();
    }
  }, [phase]);

  const retry = () => setReloadKey((key) => key + 1);

  /** Run a service mutation, reflect the result, announce success/failure. */
  const run = (op: Promise<Result<MyProfileDto, ExpertHubApiError>>, successMessage: string) => {
    setBusy(true);
    setActionFailed(false);
    setFeedback('');
    void op.then((result) => {
      setBusy(false);
      if (result.ok) {
        setProfile(result.value);
        setFeedback(successMessage);
      } else {
        setActionFailed(true);
      }
    });
  };

  /**
   * J-14/F1/AC-2 — store a certificate (or, RUN-027, replace the CV). The
   * refusal is shown on the file row itself, so this answers the copy for it
   * (or `null` once stored) instead of raising the page-level failure.
   */
  const uploadFile = async (
    op: Promise<Result<MyProfileDto, ExpertHubApiError>>,
    copy: ProfileContent['certificates']
  ): Promise<string | null> => {
    setBusy(true);
    setActionFailed(false);
    setFeedback('');
    const result = await op;
    setBusy(false);
    if (result.ok) {
      setProfile(result.value);
      setFeedback(copy.uploaded);
      return null;
    }
    const { status } = result.error;
    return status === 422
      ? copy.refused
      : status === 409
        ? copy.ruleUnavailable
        : status === 404
          ? copy.noProfile
          : status === 400
            ? copy.emptyFile
            : copy.failed;
  };

  /**
   * `P-331` — a bio action. Its refusal is shown under the bio field, so this
   * answers the copy for it (or `null` once saved), as the upload does.
   */
  const bioAction = async (
    op: Promise<Result<MyProfileDto, ExpertHubApiError>>,
    successMessage: string
  ): Promise<string | null> => {
    setBusy(true);
    setActionFailed(false);
    setFeedback('');
    const result = await op;
    setBusy(false);
    if (result.ok) {
      setProfile(result.value);
      setFeedback(successMessage);
      return null;
    }
    const { status, message } = result.error;
    if (status === 409) {
      return message === 'ai-unavailable'
        ? content.bio.aiOff
        : message === 'no-cv'
          ? content.bio.noCv
          : content.bio.conflict;
    }
    return status === 400 ? content.bio.lengthError(BIO_MAX_LENGTH) : content.bio.failed;
  };

  const submitRequest = () => {
    if (pendingRequest == null) {
      return;
    }
    const { fieldId } = pendingRequest;
    const value = requestValue.trim();
    if (value === '') {
      return;
    }
    setPendingRequest(null);
    run(service.requestFastFieldChange(fieldId, value), content.requestModal.submitted);
  };

  const confirmConsent = () => {
    if (pendingConsent == null) {
      return;
    }
    const { next } = pendingConsent;
    setPendingConsent(null);
    run(
      service.setVisibilityConsent(next),
      next ? content.consentModal.enabled : content.consentModal.disabled
    );
  };

  /* ── non-ready states ──────────────────────────────────────────────────── */
  if (phase === 'loading') {
    return (
      <Section aria-label={content.title}>
        <Container>
          <Loading variant="skeleton" lines={8} label={content.title} />
        </Container>
      </Section>
    );
  }

  if (phase !== 'ready' || profile == null) {
    const copy =
      phase === 'session'
        ? { title: content.errors.sessionTitle, body: content.errors.sessionBody }
        : { title: content.errors.loadTitle, body: content.errors.loadBody };
    /*
     * TR-Profile-Error-v2 — the hero's title and lead only (there is no
     * profile to draw an identity strip from), then the error card under it.
     */
    return (
      <Section aria-labelledby="eh-profile-title">
        <Container>
          <div className={styles.page}>
            <PageHead
              tone="brand"
              titleId="eh-profile-title"
              title={content.title}
              lead={content.subtitle}
            />
            <PageLoadError
              inPage
              title={copy.title}
              body={copy.body}
              onRetry={phase === 'error' ? retry : undefined}
              retryLabel={content.errors.retry}
              action={
                <Button variant="secondary" size="md" href={expertHubPaths.applications}>
                  {content.errors.homeLabel}
                </Button>
              }
            />
          </div>
        </Container>
      </Section>
    );
  }

  // The label comes from the shared schema, not from a profile-specific list —
  // J-14/F1/AC-1 means the same field carries the same words on both pages.
  const requestFieldLabel =
    pendingRequest == null
      ? ''
      : (() => {
          const field = profile.formSchema.fields.find((f) => f.id === pendingRequest.fieldId);
          return field == null ? pendingRequest.fieldId : fieldLabel(field, locale);
        })();

  /*
   * TR-Profile-Programs-v2 — the programmes grouped by year, newest group as
   * the API orders them (insertion order is kept; nothing is re-sorted).
   */
  const programYears = profile.programs.reduce<Map<string, (typeof profile.programs)[number][]>>(
    (groups, program) => {
      const key = String(program.year);
      groups.set(key, [...(groups.get(key) ?? []), program]);
      return groups;
    },
    new Map()
  );

  const records = profile.academyRecords;
  const hasAcademyRecords =
    records != null && records.education.length + records.certifications.length > 0;
  const hasAcademyContracts = records != null && records.contracts.length > 0;

  const tabItems: TabItem[] = [
    {
      id: 'overview',
      label: content.tabs.overview,
      content: (
        <div className={styles.stack}>
          {/*
           * ⚠️ Somebody with the trainer role but no Expert Hub trainer file.
           * The page renders either way — the Academy's record fills what it
           * can and the rest shows empty, which is what «highlight the
           * information missing» means here. Said once, for the whole tab.
           */}
          {!profile.establishedInExpertHub && (
            <Alert
              tone="info"
              surface="tinted"
              role="note"
              title={content.header.notAccreditedTitle}
            >
              {content.header.notAccreditedPageBody}
            </Alert>
          )}

          {/* Redesign: the editable sections in the main column as
              accordions (P-395) — the data and the bank card open, the rest
              a click away — and the read-only facts in a sticky side card.
              The visually hidden h2 keeps the outline whole: the DS
              accordion headings are h3. */}
          <h2 className={styles.srOnly}>{content.tabs.overview}</h2>
          <div className={styles.split}>
            <div className={styles.mainColumn}>
              {/* J-09/F6 — appears only once preliminary approval requested
                  it, and leads because it is the one thing blocking the
                  agreement. */}
              {profile.bankData.state !== 'not-requested' && (
                <SectionAccordion
                  id="eh-bank-data"
                  icon="task-done-01"
                  title={content.bankData.heading}
                  open
                >
                  <BankDataSection
                    bankData={profile.bankData}
                    content={content}
                    locale={locale}
                    saving={busy}
                    agreementSigned={profile.lockedFacts.agreementStatus != null}
                    onSave={(fields) =>
                      run(service.saveBankData(fields), content.bankData.savedToast)
                    }
                  />
                </SectionAccordion>
              )}

              {/* J-14/F1 — the SAME fields and sections as the application form. */}
              <SectionAccordion
                id="eh-fields"
                icon="note-edit"
                title={content.fields.heading}
                description={content.fields.description}
                open
              >
                {!profile.fastAvailable && (
                  <Alert
                    tone="warning"
                    surface="tinted"
                    role="note"
                    title={content.fields.unavailableTitle}
                  >
                    {content.fields.unavailableBody}
                  </Alert>
                )}
                <ProfileFieldsForm
                  profile={profile}
                  content={content}
                  locale={locale}
                  busy={busy}
                  onSave={(values) => run(service.saveProfileFields(values), content.fields.saved)}
                  onRequestChange={(fieldId) => {
                    setRequestValue('');
                    setPendingRequest({ fieldId });
                  }}
                />
              </SectionAccordion>

              {profile.bio != null && (
                <SectionAccordion
                  id="eh-bio"
                  icon="note-edit"
                  title={content.bio.heading}
                  description={content.bio.description}
                  open={false}
                >
                  <BioSection
                    bio={profile.bio}
                    content={content}
                    busy={busy}
                    onDraft={() =>
                      bioAction(
                        service.requestBioDraft(profile.bio?.revision ?? 0),
                        content.bio.draftRequested
                      )
                    }
                    onSubmit={(text) =>
                      bioAction(
                        service.submitBio(text, profile.bio?.revision ?? 0),
                        content.bio.submitted
                      )
                    }
                    onRefresh={retry}
                  />
                </SectionAccordion>
              )}

              <SectionAccordion
                id="eh-certs"
                icon="note-01"
                title={content.certificates.heading}
                description={content.certificates.description}
                open={false}
              >
                <CertificatesSection
                  certificates={profile.certificates}
                  rule={
                    profile.formSchema.attachments.find(
                      (rule) => rule.id === 'professional-certificate'
                    ) ?? null
                  }
                  copy={content.certificates}
                  busy={busy}
                  onUpload={(file) =>
                    uploadFile(service.uploadCertificate(file), content.certificates)
                  }
                  onRemove={(id) =>
                    run(service.removeCertificate(id), content.certificates.removed)
                  }
                />
              </SectionAccordion>

              {/* RUN-027 — the CV is its own slot, replaced under J-01's `cv`
                  rule; before this a new CV could only be added as a
                  certificate. */}
              {profile.establishedInExpertHub && (
                <SectionAccordion
                  id="eh-cv"
                  icon="note-01"
                  title={content.cv.heading}
                  description={content.cv.description}
                  open={false}
                >
                  <CertificatesSection
                    certificates={profile.cv == null ? [] : [profile.cv]}
                    rule={profile.formSchema.attachments.find((rule) => rule.id === 'cv') ?? null}
                    copy={content.cv}
                    busy={busy}
                    onUpload={(file) => uploadFile(service.replaceCv(file), content.cv)}
                  />
                </SectionAccordion>
              )}
            </div>

            <aside className={styles.sideColumn} aria-label={content.lockedFacts.heading}>
              {/* J-14/F2 — the Locked Fields matrix: visible, never editable. */}
              <ProfileSection
                id="eh-locked"
                icon="dashboard-circle"
                title={content.lockedFacts.heading}
                className={styles.sticky}
              >
                <LockedFactsSection facts={profile.lockedFacts} content={content} locale={locale} />
              </ProfileSection>
            </aside>
          </div>
        </div>
      ),
    },
    {
      id: 'services',
      label: content.tabs.services,
      content: (
        <ProfileSection id="eh-scope" icon="co-present" title={content.scope.heading}>
          {/* TR-Profile-Services-v2 — two sub-blocks, each with its count. */}
          <div className={styles.scope}>
            <div className={styles.scopeGroup}>
              <div className={styles.scopeHead}>
                <Typography as="h3" variant="text-md" weight="bold">
                  {content.scope.servicesHeading}
                </Typography>
                <span className={styles.count}>
                  {formatNumber(profile.services.length, locale)}
                </span>
              </div>
              <ul className={styles.tags}>
                {profile.services.map((serviceKey) => (
                  <li key={serviceKey}>
                    <Tag variant="information" size="sm">
                      {content.services[serviceKey]}
                    </Tag>
                  </li>
                ))}
              </ul>
            </div>
            <div className={styles.scopeGroup}>
              <div className={styles.scopeHead}>
                <Typography as="h3" variant="text-md" weight="bold">
                  {content.scope.specialtiesHeading}
                </Typography>
                <span className={styles.count}>
                  {formatNumber(profile.specialties.length, locale)}
                </span>
              </div>
              <ul className={styles.tags}>
                {profile.specialties.map((specialty) => (
                  <li key={specialty}>
                    <Tag variant="neutral" size="sm">
                      {content.specialties[specialty] ?? specialty}
                    </Tag>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </ProfileSection>
      ),
    },
    {
      id: 'programs',
      label: content.tabs.programs,
      content: (
        <div className={styles.stack}>
          <ProfileSection id="eh-programs" icon="task-done-01" title={content.programs.heading}>
            {profile.programs.length === 0 ? (
              <Typography as="p" variant="text-md" color="muted">
                {content.programs.empty}
              </Typography>
            ) : (
              <ol className={styles.timeline}>
                {[...programYears.entries()].map(([year, programs]) => (
                  <li key={year} className={styles.timelineYear}>
                    <span className={styles.yearLabel}>{year}</span>
                    <ul className={styles.programs}>
                      {programs.map((program) => (
                        <li key={program.id} className={styles.programRow}>
                          <span className={styles.programDot} aria-hidden="true" />
                          <span className={styles.programText}>
                            <span className={styles.programName}>{program.name}</span>
                            <span className={styles.programMeta}>
                              {program.role} · {program.year}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            )}
          </ProfileSection>

          {/*
          TR-Profile-Programs-v2 (P-395, reversing P-266's placement) — the
          Academy's other records and its own training contracts sit with the
          programmes, each in its own card and only when there is something to
          show. The contracts still say, before anything is read, that they are
          not the Expert Hub agreement.
        */}
          {(hasAcademyRecords || hasAcademyContracts) && (
            <div className={styles.academyGrid}>
              {hasAcademyRecords && profile.academyRecords != null && (
                <ProfileSection
                  id="eh-academy-records"
                  icon="notebook"
                  title={content.academyRecords.heading}
                >
                  <AcademyRecordList
                    education={profile.academyRecords.education}
                    certifications={profile.academyRecords.certifications}
                    syncedAt={profile.academyRecords.syncedAt}
                    content={content}
                    locale={locale}
                    titled={false}
                  />
                </ProfileSection>
              )}
              {hasAcademyContracts && profile.academyRecords != null && (
                <ProfileSection
                  id="eh-academy-contracts"
                  icon="task-edit-01"
                  title={content.academyRecords.contractsHeading}
                >
                  <AcademyContracts
                    contracts={profile.academyRecords.contracts}
                    content={content}
                    locale={locale}
                    titled={false}
                  />
                </ProfileSection>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'ratings',
      label: content.tabs.ratings,
      content: (
        <ProfileSection id="eh-ratings" icon="give-star" title={content.ratings.heading}>
          <RatingsSection ratings={profile.ratings} content={content} locale={locale} />
        </ProfileSection>
      ),
    },
    {
      id: 'visibility',
      label: content.tabs.visibility,
      content: (
        <ProfileSection
          id="eh-visibility"
          icon="discover-circle"
          title={content.visibility.heading}
          description={content.visibility.description}
        >
          <VisibilityConsent
            consent={profile.visibilityConsent}
            established={profile.establishedInExpertHub}
            listed={profile.listedInDirectory}
            content={content}
            busy={busy}
            onRequestToggle={(next) => setPendingConsent({ next })}
          />
        </ProfileSection>
      ),
    },
  ];

  return (
    <Section aria-labelledby="eh-profile-title">
      <Container>
        <div className={styles.page}>
          <ProfileHeader profile={profile} content={content} locale={locale} />

          {feedback !== '' && (
            <Alert tone="success" role="status">
              {feedback}
            </Alert>
          )}
          {actionFailed && (
            <Alert tone="error" role="alert">
              {content.errors.actionFailed}
            </Alert>
          )}

          <Tabs items={tabItems} defaultActiveId="overview" label={content.title} />
        </div>

        {/* FAST change-request dialog (§0.5) — clarifies it's pending, not official. */}
        <Modal
          open={pendingRequest != null}
          onClose={() => setPendingRequest(null)}
          title={content.requestModal.title(requestFieldLabel)}
          dismissLabel={content.requestModal.dismiss}
          icon={<Icon name="task-edit-01" size="sm" decorative />}
          footer={
            <div className={styles.modalActions}>
              <Button variant="secondary" size="md" onClick={() => setPendingRequest(null)}>
                {content.requestModal.cancel}
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={submitRequest}
                disabled={busy || requestValue.trim() === ''}
              >
                {content.requestModal.submit}
              </Button>
            </div>
          }
        >
          <div className={styles.modalBody}>
            <TextInput
              label={content.requestModal.inputLabel(requestFieldLabel)}
              value={requestValue}
              onChange={(event) => setRequestValue(event.target.value)}
            />
            <Typography as="p" variant="text-sm" color="muted">
              {content.requestModal.hint}
            </Typography>
          </div>
        </Modal>

        {/* Consent confirm (§0.5) — clarifies the immediate public effect. */}
        <Modal
          open={pendingConsent != null}
          onClose={() => setPendingConsent(null)}
          title={content.consentModal.title}
          dismissLabel={content.consentModal.dismiss}
          icon={<Icon name="discover-circle" size="sm" decorative />}
          footer={
            <div className={styles.modalActions}>
              <Button variant="secondary" size="md" onClick={() => setPendingConsent(null)}>
                {content.consentModal.cancel}
              </Button>
              <Button variant="primary" size="md" onClick={confirmConsent} disabled={busy}>
                {content.consentModal.confirm}
              </Button>
            </div>
          }
        >
          <Typography as="p" variant="text-md">
            {pendingConsent?.next === true
              ? content.consentModal.enableBody
              : content.consentModal.disableBody}
          </Typography>
        </Modal>
      </Container>
    </Section>
  );
}
