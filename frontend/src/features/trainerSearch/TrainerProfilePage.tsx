import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Alert, Loading, Rating, Tabs } from '@ds/composite';
import { Button, Icon, Select, Tag, Textarea, Typography } from '@ds/primitives';
import type { TagVariant } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import { TRAINER_FILE_STATUSES } from './trainerSearch.types';
import type { FileStatusChoice, TrainerFileStatus, TrainerProfileDto } from './trainerSearch.types';
import { getTrainerSearchService } from './trainerSearchService';
import { getTrainerSearchContent } from './trainerSearch.content';
import type { TrainerSearchContent } from './trainerSearch.content';
import { IdentityCardPanel } from './components/IdentityCardPanel';
import { ApplicationSectionsReview } from '../screening/components/ApplicationSectionsReview';
import { ScreeningAttachments } from '../screening/components/ScreeningAttachments';
import { getScreeningContent } from '../screening/screening.content';
import { getProfileContent } from '../profile/profile.content';
import { BANK_DATA_FIELD_ORDER } from '../profile/profile.types';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { apiUrl } from '../../shared/services/apiClient';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import styles from './TrainerProfilePage.module.css';
import { formatDate as formatLocaleDate, formatNumber } from '../../shared/formatting';

/**
 * EH-INT-08 — Unified Trainer Profile (`/expert-hub/internal/trainers/:trainerId`,
 * staff). **J-15/F1/AC-1**: the trainer's complete data on one page.
 *
 * **Tabbed** (`P-395`, reversing J-15 AC-1's "one untabbed screen"): the owner
 * ruled for the redesign's tab strip — overview (bio, personal data, the
 * approved application, file status), record with the Academy, agreement,
 * evaluation, documents. The hero keeps the figures staff read first (file
 * status, classification, score, years, contact) above every tab, so the
 * picture before a call is still on screen whichever tab is open.
 *
 * A tab is deep-linkable as the URL hash (`#record`, `#agreement`,
 * `#evaluation`, `#documents`; anything else opens the overview).
 *
 * The identity card (F2) opens in a dialog from the hero (`P-395`).
 *
 * **The evaluation carries its last sync date** (AC-1, `02D` §9). Internal views
 * show the provenance the trainer's own view does not: a score with no idea how
 * stale it is invites a decision it cannot support.
 *
 * **File status is displayed** (AC-2, `BR-0408`) — the internal half of the rule
 * that keeps it off the trainer's own profile (J-13/AC-10, P-48).
 */

type Phase = 'loading' | 'error' | 'not-found' | 'ready';

/** The tabs, in the design's order; each id is also its URL hash. */
const PROFILE_TABS = ['overview', 'record', 'agreement', 'evaluation', 'documents'] as const;
type ProfileTab = (typeof PROFILE_TABS)[number];

function tabFromHash(hash: string): ProfileTab {
  const id = hash.replace(/^#/, '');
  return (PROFILE_TABS as readonly string[]).includes(id) ? (id as ProfileTab) : 'overview';
}

/** The DS `Tabs` derives `…-tab` / `…-panel` element ids from this. */
const tabItemId = (tab: ProfileTab) => `eh-trainer-${tab}`;

const FILE_STATUS_VARIANT: Readonly<Record<TrainerFileStatus, TagVariant>> = {
  active: 'success',
  idle: 'neutral',
  suspended: 'warning',
  expired: 'error',
};

function formatDate(iso: string, locale: Locale): string {
  return formatLocaleDate(new Date(iso), locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatScore(value: number, locale: Locale): string {
  return formatNumber(value, locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

export default function TrainerProfilePage() {
  const { locale } = useLocale();
  const content = useMemo(() => getTrainerSearchContent(locale), [locale]);
  const screeningContent = useMemo(() => getScreeningContent(locale), [locale]);
  const profileContent = useMemo(() => getProfileContent(locale), [locale]);
  const { trainerId } = useParams();
  const { hash } = useLocation();
  const activeTab = tabFromHash(hash);
  const [cardOpen, setCardOpen] = useState(false);
  const service = getTrainerSearchService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [trainer, setTrainer] = useState<TrainerProfileDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    if (trainerId == null) {
      setPhase('not-found');
      return;
    }
    void service.getTrainerProfile(trainerId).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setTrainer(result.value);
        setPhase('ready');
      } else if (result.error.status === 404) {
        setPhase('not-found');
      } else {
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trainerId, reloadKey]);

  useEffect(() => {
    if (trainer != null) {
      document.title = content.profile.documentTitle(trainer.name);
    }
  }, [trainer, content]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-trainer-title')?.focus();
    }
  }, [phase]);

  if (phase === 'loading') {
    return (
      <WorkspacePage label={content.title}>
        <Loading variant="skeleton" lines={8} label={content.title} />
      </WorkspacePage>
    );
  }

  if (phase !== 'ready' || trainer == null) {
    const copy =
      phase === 'not-found'
        ? { title: content.errors.notFoundTitle, body: content.errors.notFoundBody }
        : { title: content.errors.loadTitle, body: content.errors.loadBody };
    return (
      <PageLoadError
        title={copy.title}
        body={copy.body}
        onRetry={phase === 'error' ? () => setReloadKey((key) => key + 1) : undefined}
        retryLabel={content.errors.retry}
        size="prose"
        kind={phase === 'not-found' ? 'notFound' : 'error'}
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: content.profile.breadcrumbSearch, href: expertHubPaths.internalTrainers },
            ]}
            label={content.profile.breadcrumbLabel}
          />
        }
        action={
          <Button variant="secondary" size="md" href={expertHubPaths.internalTrainers}>
            {content.errors.backToSearch}
          </Button>
        }
      />
    );
  }

  const copy = content.profile;

  const experienceValue =
    // The answered range (e.g. «من 1 إلى 5 سنوات») — no number exists.
    trainer.yearsExperience == null && trainer.identityCard.experience !== ''
      ? trainer.identityCard.experience
      : content.yearsValue(trainer.yearsExperience);
  const servicesLine = trainer.services
    .map((service) => content.services[service])
    .join(locale === 'ar' ? '، ' : ', ');

  return (
    // The brand record hero is itself a region named by the `<h1>`, so the page
    // takes its document title as its name — two regions may not share one.
    <WorkspacePage label={copy.documentTitle(trainer.name)}>
      <Breadcrumbs
        items={[
          { label: copy.breadcrumbSearch, href: expertHubPaths.internalTrainers },
          { label: trainer.name },
        ]}
        label={copy.breadcrumbLabel}
      />

      <RecordHead
        tone="brand"
        titleId="eh-trainer-title"
        title={trainer.name}
        person={trainer.name}
        personImage={trainer.avatarUrl == null ? undefined : apiUrl(trainer.avatarUrl)}
        tags={
          <>
            {/* AC-2 — internal-only (`BR-0408`). */}
            <Tag variant={FILE_STATUS_VARIANT[trainer.fileStatus]} size="sm">
              {content.fileStatuses[trainer.fileStatus]}
            </Tag>
            <Tag variant="onColor" size="sm">
              {content.classifications[trainer.classification]}
            </Tag>
            {trainer.fileStatusManual && (
              <Tag variant="onColor" size="sm">
                {copy.fileStatusControl.manualTag}
              </Tag>
            )}
          </>
        }
        end={
          // The two figures staff read first — the score only once there is one.
          <dl className={styles.heroStats}>
            {trainer.evaluation.overall != null && (
              <div className={styles.heroStat}>
                <dt>{copy.evaluationHeading}</dt>
                <dd>
                  <bdi>{formatScore(trainer.evaluation.overall, locale)}</bdi>
                </dd>
              </div>
            )}
            <div className={styles.heroStat}>
              <dt>{copy.experienceLabel}</dt>
              <dd>
                <bdi>{experienceValue}</bdi>
              </dd>
            </div>
          </dl>
        }
        facts={[
          { id: 'services', icon: 'co-present', label: copy.servicesLabel, value: servicesLine },
          {
            id: 'email',
            icon: 'notification-bubble',
            label: copy.emailLabel,
            value: <bdi>{trainer.email}</bdi>,
          },
          {
            id: 'phone',
            icon: 'notification-01',
            label: copy.phoneLabel,
            value: <bdi>{trainer.phone}</bdi>,
          },
          { id: 'city', icon: 'home-05', label: copy.cityLabel, value: <bdi>{trainer.city}</bdi> },
        ]}
        actions={
          // F2 — the identity card opens in a dialog (`P-395`).
          <Button
            variant="primary"
            size="md"
            onColor
            iconStart={<Icon name="co-present" size="sm" decorative />}
            aria-haspopup="dialog"
            onClick={() => setCardOpen(true)}
          >
            {content.identityCard.open}
          </Button>
        }
      />

      {/* J-13 — say what *Idle* does NOT mean, right under the record. */}
      {trainer.fileStatus === 'idle' && (
        <Alert tone="info" surface="tinted" role="note">
          {content.idleNote}
        </Alert>
      )}

      {/*
        P-395 — the design's tab strip. The overview carries what a call is made
        on; the record, agreement, evaluation and documents each get a tab.
        Keyed on the hash, so following a `#record` link switches the tab.
      */}
      <Tabs
        key={activeTab}
        label={copy.tabsLabel}
        defaultActiveId={tabItemId(activeTab)}
        items={[
          {
            id: tabItemId('overview'),
            label: copy.overviewTab,
            content: (
              <div className={styles.column}>
                {trainer.bio != null && (
                  <Panel title={copy.bioHeading} titleId="eh-trainer-bio" icon="note-01">
                    <Typography as="p" variant="text-md" className={styles.bio}>
                      {trainer.bio}
                    </Typography>
                  </Panel>
                )}

                <Panel title={copy.personalHeading} titleId="eh-trainer-personal" icon="task-01">
                  <dl className={styles.tiles}>
                    {(
                      [
                        ['email', 'notification-bubble', copy.emailLabel, trainer.email],
                        ['phone', 'notification-01', copy.phoneLabel, trainer.phone],
                        ['city', 'home-05', copy.cityLabel, trainer.city],
                        [
                          'classification',
                          'task-done-01',
                          copy.classificationLabel,
                          content.classifications[trainer.classification],
                        ],
                        ['experience', 'task-daily-01', copy.experienceLabel, experienceValue],
                        [
                          'qualification',
                          'presentation-01',
                          copy.qualificationLabel,
                          trainer.academicQualification,
                        ],
                      ] as const
                    ).map(([id, icon, label, value]) => (
                      <div key={id} className={styles.tile}>
                        <IconTile icon={icon} />
                        <dt className={styles.term}>{label}</dt>
                        <dd className={styles.value}>
                          <bdi>{value}</bdi>
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <dl className={styles.chipRows}>
                    <div className={styles.chipRow}>
                      <dt className={styles.term}>{copy.servicesLabel}</dt>
                      <dd>
                        <ul className={styles.tags}>
                          {trainer.services.map((service) => (
                            <li key={service}>
                              <Tag variant="success" size="sm">
                                {content.services[service]}
                              </Tag>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                    <div className={styles.chipRow}>
                      <dt className={styles.term}>{copy.specialtiesLabel}</dt>
                      <dd>
                        <ul className={styles.tags}>
                          {trainer.specialties.map((specialty) => (
                            <li key={specialty}>
                              <Tag variant="neutral" size="sm">
                                {content.specialties[specialty] ?? specialty}
                              </Tag>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                    <div className={styles.chipRow}>
                      <dt className={styles.term}>{copy.certificationsHeading}</dt>
                      <dd>
                        <ul className={styles.tags}>
                          {trainer.certifications.map((certification) => (
                            <li key={certification}>
                              <Tag variant="neutral" size="sm">
                                <bdi>{certification}</bdi>
                              </Tag>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  </dl>
                </Panel>

                {/*
                RUN-017 — the approved application in full: every section the trainer
                was accredited on, its attachments, and (F-0301 only) the bank data.
                The screening screen's own components, so one application reads the
                same wherever staff meet it.
              */}
                <Panel
                  title={copy.applicationHeading}
                  titleId="eh-trainer-application"
                  description={copy.applicationDescription}
                  icon="note-done"
                  shape="inline"
                >
                  {trainer.applicationSections.length === 0 ? (
                    <Typography as="p" variant="text-sm" color="muted">
                      {copy.applicationEmpty}
                    </Typography>
                  ) : (
                    <ApplicationSectionsReview
                      sections={trainer.applicationSections}
                      content={screeningContent}
                      locale={locale}
                    />
                  )}
                </Panel>

                {/* RUN-025 — F-0411, only for a viewer who holds it. */}
                {trainer.canSetFileStatus && (
                  <FileStatusControl trainer={trainer} content={content} onSaved={setTrainer} />
                )}
              </div>
            ),
          },
          {
            id: tabItemId('record'),
            label: copy.recordHeading,
            content: (
              <div className={styles.column}>
                {/* AC-1 — the record with the Academy. */}
                <Panel
                  title={copy.recordHeading}
                  titleId="eh-trainer-record"
                  icon="presentation-01"
                >
                  {trainer.record.length === 0 ? (
                    <Typography as="p" variant="text-sm" color="muted">
                      {copy.recordEmpty}
                    </Typography>
                  ) : (
                    <ol className={styles.record}>
                      {trainer.record.map((entry) => (
                        <li key={entry.id} className={styles.recordRow}>
                          <span className={styles.year}>
                            <bdi>{entry.year}</bdi>
                          </span>
                          <Typography
                            as="span"
                            variant="text-sm"
                            weight="bold"
                            className={styles.recordName}
                          >
                            {entry.name}
                          </Typography>
                          <Tag variant="neutral" size="sm">
                            {entry.role}
                          </Tag>
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
              </div>
            ),
          },
          {
            id: tabItemId('agreement'),
            label: copy.agreementHeading,
            content: (
              <div className={styles.column}>
                {/* AC-1 — the active agreement. */}
                <Panel title={copy.agreementHeading} titleId="eh-trainer-agreement" icon="note-01">
                  {trainer.agreement == null ? (
                    <Typography as="p" variant="text-sm" color="muted">
                      {copy.agreementNone}
                    </Typography>
                  ) : (
                    <dl className={styles.tiles} data-columns="3">
                      <div className={styles.tile}>
                        <IconTile icon="note-01" />
                        <dt className={styles.term}>{copy.agreementReferenceLabel}</dt>
                        <dd className={styles.value}>
                          <bdi>{trainer.agreement.reference}</bdi>
                        </dd>
                      </div>
                      <div className={styles.tile}>
                        <IconTile icon="task-done-01" />
                        <dt className={styles.term}>{copy.agreementStatusLabel}</dt>
                        <dd className={styles.value}>
                          <Tag
                            variant={trainer.agreement.status === 'active' ? 'success' : 'neutral'}
                            size="sm"
                          >
                            {content.agreementStatuses[trainer.agreement.status]}
                          </Tag>
                        </dd>
                      </div>
                      <div className={styles.tile}>
                        <IconTile icon="task-daily-01" />
                        <dt className={styles.term}>{copy.agreementTermLabel}</dt>
                        <dd className={styles.value}>
                          <bdi>
                            {copy.agreementTerm(
                              formatDate(trainer.agreement.startsAt, locale),
                              formatDate(trainer.agreement.endsAt, locale)
                            )}
                          </bdi>
                        </dd>
                      </div>
                    </dl>
                  )}
                </Panel>
              </div>
            ),
          },
          {
            id: tabItemId('evaluation'),
            label: copy.evaluationHeading,
            content: (
              <div className={styles.column}>
                {/* AC-1 — the evaluation, WITH its last sync date. */}
                <Panel
                  title={copy.evaluationHeading}
                  titleId="eh-trainer-evaluation"
                  icon="give-star"
                >
                  <div className={styles.rating}>
                    <div className={styles.ratingScore}>
                      {trainer.evaluation.overall == null ? (
                        <Typography as="p" variant="text-sm" color="muted">
                          {content.notEvaluated}
                        </Typography>
                      ) : (
                        <>
                          <span className={styles.bigScore}>
                            <bdi>{formatScore(trainer.evaluation.overall, locale)}</bdi>
                          </span>
                          <Rating value={trainer.evaluation.overall} size="sm" brand />
                        </>
                      )}
                      {/* Provenance — the internal view shows what the trainer's does not. */}
                      <Typography as="p" variant="text-xs" color="muted">
                        {trainer.evaluation.lastSyncedAt == null
                          ? copy.evaluationNeverSynced
                          : copy.evaluationSynced(
                              formatDate(trainer.evaluation.lastSyncedAt, locale)
                            )}
                      </Typography>
                    </div>
                    {trainer.evaluation.perProgram.length > 0 && (
                      <ul className={styles.programScores}>
                        {trainer.evaluation.perProgram.map((row) => (
                          <li key={row.program} className={styles.programRow}>
                            <Typography as="span" variant="text-sm">
                              {row.program}
                            </Typography>
                            <bdi className={styles.programScore}>
                              {formatScore(row.score, locale)}
                            </bdi>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Panel>
              </div>
            ),
          },
          {
            id: tabItemId('documents'),
            label: copy.documentsTab,
            content: (
              <div className={styles.column}>
                {/* Documents: the attachments and the bank data side by side. */}
                <div className={styles.split} data-single={trainer.bankData == null || undefined}>
                  <Panel
                    title={screeningContent.attachments.heading}
                    titleId="eh-trainer-attachments"
                    icon="download-01"
                  >
                    <ScreeningAttachments
                      attachments={trainer.attachments}
                      content={screeningContent}
                      locale={locale}
                    />
                  </Panel>

                  {trainer.bankData != null && (
                    <Panel
                      title={profileContent.bankData.heading}
                      titleId="eh-trainer-bank"
                      icon="zakat-bag-closed"
                    >
                      <dl className={styles.bank}>
                        {BANK_DATA_FIELD_ORDER.filter((id) => id === 'iban').map((id) => (
                          <div key={id} className={styles.iban}>
                            <dt>{profileContent.bankData.fields[id]}</dt>
                            <dd>
                              <bdi>{trainer.bankData?.[id] ?? ''}</bdi>
                            </dd>
                          </div>
                        ))}
                        {BANK_DATA_FIELD_ORDER.filter((id) => id !== 'iban').map((id) => (
                          <div key={id} className={styles.bankTile}>
                            <dt className={styles.term}>{profileContent.bankData.fields[id]}</dt>
                            <dd className={styles.value}>
                              <bdi>{trainer.bankData?.[id] ?? ''}</bdi>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </Panel>
                  )}
                </div>
              </div>
            ),
          },
        ]}
      />

      {/* F2 — the identity card, in a dialog opened from the hero. */}
      <IdentityCardPanel
        open={cardOpen}
        onClose={() => setCardOpen(false)}
        trainerId={trainer.trainerId}
        card={trainer.identityCard}
        content={content}
        locale={locale}
      />

      {/* J-15 scope, restated where a reader might reach for an action. */}
      <p className={styles.scopeNote} role="note">
        <Icon name="information-circle" size="sm" tone="inherit" decorative />
        {content.scopeNote}
      </p>
    </WorkspacePage>
  );
}

/** RUN-025 / `F-0411` — set the file status by hand, with a mandatory reason. */
function FileStatusControl({
  trainer,
  content,
  onSaved,
}: {
  readonly trainer: TrainerProfileDto;
  readonly content: TrainerSearchContent;
  readonly onSaved: (trainer: TrainerProfileDto) => void;
}) {
  const copy = content.profile.fileStatusControl;
  const [status, setStatus] = useState<FileStatusChoice>(
    trainer.fileStatusManual ? trainer.fileStatus : 'automatic'
  );
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const options = [
    { value: 'automatic', label: copy.automatic },
    ...TRAINER_FILE_STATUSES.map((value) => ({ value, label: content.fileStatuses[value] })),
  ];

  async function save() {
    if (reason.trim() === '') {
      setReasonError(copy.reasonRequired);
      return;
    }
    setReasonError(null);
    setBusy(true);
    const result = await getTrainerSearchService().setFileStatus(
      trainer.trainerId,
      status,
      reason.trim()
    );
    setBusy(false);
    if (result.ok) {
      setReason('');
      setFeedback({ ok: true, text: copy.saved });
      onSaved(result.value);
    } else {
      setFeedback({
        ok: false,
        text: result.error.status === 409 ? copy.conflict : copy.failed,
      });
    }
  }

  return (
    <Panel title={copy.heading} titleId="eh-trainer-file-status" icon="dashboard-circle-settings">
      <div className={styles.column}>
        <p className={styles.help}>
          <Icon name="information-circle" size="sm" tone="inherit" decorative />
          {copy.description}
        </p>
        {feedback != null && (
          <Alert tone={feedback.ok ? 'success' : 'error'} role={feedback.ok ? 'status' : 'alert'}>
            {feedback.text}
          </Alert>
        )}
        {/* Select, reason and save on one row; the reason stays multi-line
            (a required, audited sentence — not a one-word input). */}
        <div className={styles.statusRow}>
          <Select
            label={copy.statusLabel}
            value={status}
            onValueChange={(value) => setStatus(value as FileStatusChoice)}
            options={options}
            disabled={busy}
          />
          <Textarea
            label={copy.reasonLabel}
            errorText={reasonError ?? undefined}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            requiredField
            disabled={busy}
          />
          <Button variant="primary" size="md" disabled={busy} onClick={() => void save()}>
            {copy.submit}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
