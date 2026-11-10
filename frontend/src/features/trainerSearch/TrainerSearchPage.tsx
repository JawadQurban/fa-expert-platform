import { useEffect, useMemo, useState } from 'react';
import { Alert, EmptyState, ErrorState, Loading, Table } from '@ds/composite';
import type { TableColumn } from '@ds/composite';
import { Avatar, Button, Icon, Link, Select, Tag, TextInput, Typography } from '@ds/primitives';
import type { TagVariant } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import {
  ActiveFilterChips,
  type ActiveFilterChip,
} from '../../shared/components/ActiveFilterChips';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { APPLICATION_SERVICES } from '../applications/application.types';
import { SPECIALIZATION_DOMAIN_OPTIONS } from '../../shared/content/specializationDomains';
import { activeDomains } from '../../shared/content/domainCatalogueStatus';
import {
  DEFAULT_TRAINER_SEARCH_FILTERS,
  hasActiveTrainerSearchFilters,
  TRAINER_FILE_STATUSES,
  type TrainerFileStatus,
  type TrainerSearchFilters,
  type TrainerSearchListDto,
  type TrainerSearchResultDto,
} from './trainerSearch.types';
import { getTrainerSearchService } from './trainerSearchService';
import { getTrainerAreaTabs, getTrainerSearchContent } from './trainerSearch.content';
import { usePendingBioCount } from './usePendingBioCount';
import { getSpeakersContent } from '../speakers/speakers.content';
import { speakerDisplayName, type SpeakerSummaryDto } from '../speakers/speaker.types';
import { apiUrl } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { SectionTabs } from '../../shared/workspace/SectionTabs';
import styles from './TrainerSearchPage.module.css';
import { formatNumber } from '../../shared/formatting';

/**
 * EH-INT-07 — Trainer Database (`/expert-hub/internal/trainers`, staff).
 * **J-15/F1/AC-3**.
 *
 * The scope note on this page is not decoration. J-15 says this is *"a look-up
 * and oversight tool, **not** a candidate-selection mechanism"* — so the page
 * says so, and offers no shortlist, rank or nominate action. Without that, a
 * filtered list of trainers reads exactly like a selection tool, and staff would
 * reasonably use it as one.
 *
 * **File status is shown here** (AC-2, `BR-0408`) precisely because it must not
 * be shown to the trainer (J-13/AC-10, P-48). The two rules are one rule seen
 * from either side.
 *
 * AC-3 also lists specialty, domain, evaluation and experience. The domain is
 * filterable (RUN-029): it is the «المجال» the trainer declared, from the
 * owner's list. The rest have no control: no separate specialty taxonomy
 * (`Q16`), no calculated rating (`DM-GAP-14`) and no numeric years source, so
 * each filter could only answer wrongly — the API refuses them.
 *
 * **Speakers appear here too** (J-04, owner ruling): after the trainer rows, in
 * the same table, tagged «متحدث» and linking to their own record. A speaker has
 * no specialty, file status, evaluation or experience (`BR-0413`), so those
 * cells say «—» ("not applicable") rather than a value that would be invented.
 */

/** One table row: a trainer, or a speaker record following the trainers. */
type ResultRow =
  | { readonly kind: 'trainer'; readonly trainer: TrainerSearchResultDto }
  | { readonly kind: 'speaker'; readonly speaker: SpeakerSummaryDto };

const FILE_STATUS_VARIANT: Readonly<Record<TrainerFileStatus, TagVariant>> = {
  active: 'success',
  // "Monitoring purposes only, with no effect on matching eligibility" — so a
  // neutral tone, not a warning. A warning would read as a restriction.
  idle: 'neutral',
  suspended: 'warning',
  expired: 'error',
};

/** `null` ⇒ no minimum. Kept as a helper so the "any" option round-trips. */
function toMin(value: string): number | null {
  return value === '' ? null : Number(value);
}

export default function TrainerSearchPage() {
  const { locale } = useLocale();
  const pendingBios = usePendingBioCount();
  const content = useMemo(() => getTrainerSearchContent(locale), [locale]);
  const speakersContent = useMemo(() => getSpeakersContent(locale), [locale]);

  const [filters, setFilters] = useState<TrainerSearchFilters>(DEFAULT_TRAINER_SEARCH_FILTERS);
  const [result, setResult] = useState<TrainerSearchListDto | null>(null);
  const [error, setError] = useState<ExpertHubApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  useEffect(() => {
    document.getElementById('eh-trainers-title')?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void getTrainerSearchService()
      .searchTrainers(filters)
      .then((response) => {
        if (cancelled) {
          return;
        }
        if (response.ok) {
          setResult(response.value);
        } else {
          setError(response.error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [filters, reloadKey]);

  const trainers = result?.items ?? [];
  // `?? []` — a server predating J-04 serves no `speakers` at all.
  const speakers = result?.speakers ?? [];
  const rows: ResultRow[] = [
    ...trainers.map((trainer) => ({ kind: 'trainer' as const, trainer })),
    ...speakers.map((speaker) => ({ kind: 'speaker' as const, speaker })),
  ];
  const showIdleNote = trainers.some((row) => row.fileStatus === 'idle');
  const hasRows = error == null && result != null && rows.length > 0;

  /*
    Four dimensions can be narrowing this list at once, and the controls sit in
    a grid a reader has to re-scan to answer "why so few results?". The chip row
    answers it in one line, and lets one dimension be dropped without resetting
    the other three.
  */
  const num = (value: number) => formatNumber(value, locale);

  const activeChips: ActiveFilterChip[] = [
    ...(filters.search.trim() !== ''
      ? [{ id: 'search', label: content.filters.searchLabel, value: filters.search.trim() }]
      : []),
    ...(filters.service !== 'all'
      ? [
          {
            id: 'service',
            label: content.filters.serviceLabel,
            value: content.services[filters.service],
          },
        ]
      : []),
    ...(filters.fileStatus !== 'all'
      ? [
          {
            id: 'fileStatus',
            label: content.filters.fileStatusLabel,
            value: content.fileStatuses[filters.fileStatus],
          },
        ]
      : []),
    ...(filters.domain !== 'all'
      ? [
          {
            id: 'domain',
            label: content.filters.domainLabel,
            value: content.specialties[filters.domain] ?? filters.domain,
          },
        ]
      : []),
    ...(filters.minCertifications != null
      ? [
          {
            id: 'minCertifications',
            label: content.filters.minCertificationsLabel,
            value: content.filters.atLeast(num(filters.minCertifications)),
          },
        ]
      : []),
  ];

  /** Each chip drops exactly its own dimension, back to that field's default. */
  const CHIP_RESET: Readonly<Record<string, Partial<TrainerSearchFilters>>> = {
    search: { search: '' },
    service: { service: 'all' },
    fileStatus: { fileStatus: 'all' },
    domain: { domain: 'all' },
    minCertifications: { minCertifications: null },
  };

  /** A trainer-only cell on a speaker row: «—», named for a screen reader. */
  const notApplicable = (
    <Typography as="span" variant="text-sm" color="muted">
      <span aria-hidden="true">—</span>
      <span className="fads-visually-hidden">{content.notApplicableToSpeaker}</span>
    </Typography>
  );

  const columns: Array<TableColumn<ResultRow>> = [
    {
      key: 'name',
      header: content.columns.name,
      // The person, not just the name (FADS kit, EH-INT-07). Staff scan this
      // table looking for somebody, and a face — even initials — is faster to
      // find again than a line of text.
      render: (row) => {
        if (row.kind === 'speaker') {
          const name = speakerDisplayName(row.speaker, locale);
          return (
            <span className={styles.nameCell}>
              <Avatar
                name={name}
                src={row.speaker.photoUrl == null ? undefined : apiUrl(row.speaker.photoUrl)}
                size="sm"
                decorative
              />
              <span className={styles.who}>
                <Link
                  href={expertHubPaths.internalSpeaker(row.speaker.speakerId)}
                  className={styles.whoName}
                >
                  {name}
                </Link>
                {/* The speaker's title, where a trainer shows a classification. */}
                {row.speaker.title != null && row.speaker.title !== '' && (
                  <span className={styles.whoSub}>{row.speaker.title}</span>
                )}
              </span>
            </span>
          );
        }
        return (
          <span className={styles.nameCell}>
            <Avatar name={row.trainer.name} size="sm" decorative />
            <span className={styles.who}>
              <Link
                href={expertHubPaths.internalTrainer(row.trainer.trainerId)}
                className={styles.whoName}
              >
                {row.trainer.name}
              </Link>
              <span className={styles.whoSub}>
                {content.classifications[row.trainer.classification]}
              </span>
            </span>
          </span>
        );
      },
    },
    {
      key: 'services',
      header: content.columns.services,
      render: (row) =>
        row.kind === 'speaker' ? (
          // J-04 — the approved service label, so «متحدث» means one thing.
          <Tag variant="information" size="sm">
            {content.services.speaker}
          </Tag>
        ) : (
          <span className={styles.serviceTags}>
            {row.trainer.services.map((service) => (
              <Tag key={service} variant="neutral" size="sm">
                {content.services[service]}
              </Tag>
            ))}
          </span>
        ),
    },
    {
      key: 'specialties',
      header: content.columns.specialties,
      render: (row) =>
        row.kind === 'speaker'
          ? notApplicable
          : row.trainer.specialties
              .map((specialty) => content.specialties[specialty] ?? specialty)
              .join(locale === 'ar' ? '، ' : ', '),
    },
    {
      key: 'fileStatus',
      header: content.columns.fileStatus,
      render: (row) =>
        row.kind === 'speaker' ? (
          notApplicable
        ) : (
          <Tag variant={FILE_STATUS_VARIANT[row.trainer.fileStatus]} size="sm">
            {content.fileStatuses[row.trainer.fileStatus]}
          </Tag>
        ),
    },
    {
      key: 'evaluation',
      header: content.columns.evaluation,
      render: (row) =>
        row.kind === 'speaker' ? (
          notApplicable
        ) : row.trainer.evaluationOverall == null ? (
          <Typography as="span" variant="text-sm" color="muted">
            {content.notEvaluated}
          </Typography>
        ) : (
          <span className={styles.score}>
            <Icon name="give-star" size="sm" tone="inherit" decorative />
            <bdi>{formatScore(row.trainer.evaluationOverall, locale)}</bdi>
          </span>
        ),
    },
    {
      key: 'experience',
      header: content.columns.experience,
      render: (row) =>
        row.kind === 'speaker' ? notApplicable : content.yearsValue(row.trainer.yearsExperience),
    },
  ];

  /* Both counts once speakers follow the trainers; only the non-empty ones. */
  const summary =
    result == null
      ? undefined
      : speakers.length === 0
        ? content.resultsCount(result.totalCount)
        : trainers.length === 0
          ? speakersContent.list.resultsCount(speakers.length)
          : content.resultsWithSpeakers(
              content.resultsCount(result.totalCount),
              speakersContent.list.resultsCount(speakers.length)
            );

  // A denial is not a load failure: `P-190`'s gate answers 403 with the
  // feature it wanted, and telling someone their system broke sends them
  // to the wrong person for help.
  const failure = describeLoadFailure(error, locale, {
    title: content.errors.loadTitle,
    body: content.errors.loadBody,
  });

  return (
    <WorkspacePage labelledBy="eh-trainers-title">
      <PageHead
        tone="brand"
        titleId="eh-trainers-title"
        title={content.title}
        lead={content.description}
      />

      {/* The trainer base, its speakers and its bios — one area, three screens.
          J-04: speakers have their own record screen too (owner ruling). */}
      <SectionTabs
        label={content.sectionNavLabel}
        current="trainers"
        tabs={getTrainerAreaTabs(locale, pendingBios)}
      />

      {/* J-15 scope — oversight, not candidate selection. */}
      <Alert tone="info" surface="tinted" role="note">
        {content.scopeNote}
      </Alert>

      <Panel
        flush={hasRows}
        footer={
          // J-13 — say what *Idle* does NOT mean, wherever it appears.
          showIdleNote && hasRows ? (
            <p className={styles.footNote} role="note">
              <Icon name="information-circle" size="sm" tone="inherit" decorative />
              {content.idleNote}
            </p>
          ) : undefined
        }
        toolbar={
          <div className={styles.filters} role="search" aria-label={content.filters.regionLabel}>
            <TextInput
              label={content.filters.searchLabel}
              placeholder={content.filters.searchPlaceholder}
              type="search"
              value={filters.search}
              onChange={(event) => setFilters({ ...filters, search: event.target.value })}
            />
            <Select
              label={content.filters.serviceLabel}
              value={filters.service}
              onValueChange={(value) =>
                setFilters({ ...filters, service: value as TrainerSearchFilters['service'] })
              }
              options={[
                { value: 'all', label: content.filters.allOption },
                ...APPLICATION_SERVICES.map((service) => ({
                  value: service,
                  label: content.services[service],
                })),
              ]}
            />
            {/* RUN-029 — the declared «المجال», from the owner's domain list. */}
            <Select
              label={content.filters.domainLabel}
              value={filters.domain}
              onValueChange={(value) => setFilters({ ...filters, domain: value })}
              options={[
                { value: 'all', label: content.filters.allOption },
                ...activeDomains(SPECIALIZATION_DOMAIN_OPTIONS).map((option) => ({
                  value: option.value,
                  label: content.specialties[option.value] ?? option.value,
                })),
              ]}
            />
            <Select
              label={content.filters.fileStatusLabel}
              value={filters.fileStatus}
              onValueChange={(value) =>
                setFilters({
                  ...filters,
                  fileStatus: value as TrainerSearchFilters['fileStatus'],
                })
              }
              options={[
                { value: 'all', label: content.filters.allOption },
                ...TRAINER_FILE_STATUSES.map((status) => ({
                  value: status,
                  label: content.fileStatuses[status],
                })),
              ]}
            />
            <TextInput
              label={content.filters.minCertificationsLabel}
              type="number"
              inputMode="numeric"
              value={filters.minCertifications == null ? '' : String(filters.minCertifications)}
              onChange={(event) =>
                setFilters({ ...filters, minCertifications: toMin(event.target.value) })
              }
            />
            {/* No minimum-evaluation filter — no rating is calculated (`DM-GAP-14`). */}
            {hasActiveTrainerSearchFilters(filters) && (
              <Button
                variant="tertiary"
                size="md"
                onClick={() => setFilters(DEFAULT_TRAINER_SEARCH_FILTERS)}
              >
                {content.filters.clear}
              </Button>
            )}

            {/* What the database is narrowed BY — each dimension removable alone. */}
            <div className={styles.activeChips}>
              <ActiveFilterChips
                layout="band"
                chips={activeChips}
                heading={content.filters.activeHeading}
                removeLabel={(chip) => content.filters.removeFilter(chip.label, chip.value)}
                onRemove={(id) => setFilters({ ...filters, ...CHIP_RESET[id] })}
              />
            </div>
          </div>
        }
      >
        {error != null ? (
          <ErrorState
            title={failure.title}
            description={failure.body}
            onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
            retryLabel={content.errors.retry}
          />
        ) : result == null ? (
          <Loading variant="skeleton" lines={5} label={content.resultsLabel} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Icon name="search-remove" size="featured" tone="primary" decorative />}
            title={content.empty.title}
            description={content.empty.body}
            action={
              hasActiveTrainerSearchFilters(filters) ? (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setFilters(DEFAULT_TRAINER_SEARCH_FILTERS)}
                >
                  {content.filters.clear}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* The count, moved from the page head to the head of the results. */}
            <div className={styles.resultsHead}>
              <p className={styles.resultsTitle}>
                <Icon name="search-focus" size="sm" tone="inherit" decorative />
                {content.filters.regionLabel}
              </p>
              <p className={styles.resultsCount} role="status">
                {summary}
              </p>
            </div>
            <Table
              columns={columns}
              rows={rows}
              getRowId={(row) =>
                row.kind === 'speaker' ? `speaker-${row.speaker.speakerId}` : row.trainer.trainerId
              }
              caption={content.resultsLabel}
              captionHidden
              density="compact"
              alternatingRows
            />
          </>
        )}
      </Panel>
    </WorkspacePage>
  );
}

function formatScore(value: number, locale: Locale): string {
  return formatNumber(value, locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}
