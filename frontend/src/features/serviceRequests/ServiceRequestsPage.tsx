import { useEffect, useMemo, useState } from 'react';
import { EmptyState, ErrorState, Loading, Table } from '@ds/composite';
import type { TableColumn } from '@ds/composite';
import { Avatar, Button, Icon, Link, Select, TextInput, Tag } from '@ds/primitives';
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
import {
  DEFAULT_SERVICE_REQUEST_FILTERS,
  hasActiveServiceRequestFilters,
  type ServiceRequestFilters,
  type ServiceRequestListDto,
  type ServiceRequestStatus,
  type ServiceRequestSummaryDto,
} from './serviceRequest.types';
import { getServiceRequestService } from './serviceRequestService';
import { getServiceRequestsContent } from './serviceRequests.content';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import styles from './ServiceRequestsPage.module.css';
import { formatDate as formatLocaleDate } from '../../shared/formatting';

/**
 * EH-INT-02b — Service Requests (`/expert-hub/internal/service-requests`, staff).
 * The decision-maker's queue for **journey J-03/F2**.
 *
 * **AC-2** names the three dimensions this page must offer — trainer name,
 * requested service, and status — so the Filter Bar has exactly those and no
 * invented fourth. Filtering is the *server's* job (the mock simulates it), so
 * the real endpoint drops in with no UI change.
 *
 * ⚠️ This screen has no entry in `04_PAGE_SPECIFICATIONS`; the page specs never
 * modelled the internal side of J-03. Built from the journey (P-20).
 */

const STATUS_VARIANT: Readonly<Record<ServiceRequestStatus, TagVariant>> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
};

function formatDate(iso: string, locale: Locale): string {
  return formatLocaleDate(new Date(iso), locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function ServiceRequestsPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getServiceRequestsContent(locale), [locale]);

  const [filters, setFilters] = useState<ServiceRequestFilters>(DEFAULT_SERVICE_REQUEST_FILTERS);
  const [result, setResult] = useState<ServiceRequestListDto | null>(null);
  const [error, setError] = useState<ExpertHubApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  useEffect(() => {
    document.getElementById('eh-requests-title')?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void getServiceRequestService()
      .listServiceRequests(filters)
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

  const rows = [...(result?.items ?? [])];

  /*
    What the queue is currently narrowed BY, derived from the same `filters`
    state the controls own — so a chip can never disagree with its control.
  */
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
    ...(filters.status !== 'all'
      ? [
          {
            id: 'status',
            label: content.filters.statusLabel,
            value: content.statuses[filters.status],
          },
        ]
      : []),
  ];

  const columns: Array<TableColumn<ServiceRequestSummaryDto>> = [
    {
      key: 'reference',
      header: content.columns.reference,
      // The reference is the discernible link to the request (`05` §18).
      render: (row) => (
        <span className={styles.ref}>
          <IconTile icon="note-01" />
          <Link href={expertHubPaths.internalServiceRequest(row.id)}>
            <bdi>{row.reference}</bdi>
          </Link>
        </span>
      ),
    },
    {
      key: 'trainer',
      header: content.columns.trainer,
      render: (row) => (
        <span className={styles.who}>
          <Avatar name={row.trainerName} size="sm" decorative />
          <span className={styles.whoName}>{row.trainerName}</span>
        </span>
      ),
    },
    {
      key: 'service',
      header: content.columns.service,
      render: (row) => (
        <Tag variant="neutral" size="sm">
          {content.services[row.requestedService]}
        </Tag>
      ),
    },
    {
      key: 'status',
      header: content.columns.status,
      render: (row) => (
        <Tag variant={STATUS_VARIANT[row.status]} size="sm">
          {content.statuses[row.status]}
        </Tag>
      ),
    },
    {
      key: 'submitted',
      header: content.columns.submitted,
      render: (row) => (
        <span className={styles.date}>
          <Icon name="task-daily-01" size="sm" tone="inherit" decorative />
          {formatDate(row.submittedAt, locale)}
        </span>
      ),
    },
    {
      key: 'open',
      header: <span className="fads-visually-hidden">{content.columns.open}</span>,
      // A pending request is the queue's work, so its row leads with the primary.
      render: (row) => (
        <Button
          href={expertHubPaths.internalServiceRequest(row.id)}
          variant={row.status === 'pending' ? 'primary' : 'secondary'}
          size="sm"
        >
          {content.columns.open}
        </Button>
      ),
    },
  ];

  const clearFilters = () => setFilters(DEFAULT_SERVICE_REQUEST_FILTERS);

  // A denial is not a load failure: `P-190`'s gate answers 403 with the
  // feature it wanted, and telling someone their system broke sends them
  // to the wrong person for help.
  const failure = describeLoadFailure(error, locale, {
    title: content.errors.loadTitle,
    body: content.errors.loadBody,
  });

  const chipRow = (
    /* What the queue is narrowed BY — each piece removable on its own, and
       «مسح التصفية» at the end of the same band (SRQ-Filtered). */
    <ActiveFilterChips
      layout="band"
      chips={activeChips}
      heading={content.filters.activeHeading}
      removeLabel={(chip) => content.filters.removeFilter(chip.label, chip.value)}
      onRemove={(id) =>
        setFilters(
          id === 'search'
            ? { ...filters, search: '' }
            : id === 'service'
              ? { ...filters, service: 'all' }
              : { ...filters, status: 'all' }
        )
      }
      clearLabel={content.filters.clear}
      onClearAll={clearFilters}
    />
  );

  return (
    <WorkspacePage labelledBy="eh-requests-title">
      <PageHead
        tone="brand"
        titleId="eh-requests-title"
        title={content.listTitle}
        lead={content.listDescription}
      />

      <Panel
        label={content.resultsLabel}
        flush
        toolbar={
          <>
            {/* P-11 Filter Bar — exactly F2/AC-2's three dimensions. */}
            <div className={styles.filters} role="search" aria-label={content.filters.regionLabel}>
              <TextInput
                label={content.filters.searchLabel}
                placeholder={content.filters.searchPlaceholder}
                type="search"
                iconStart={<Icon name="search-01" size="sm" tone="inherit" decorative />}
                fieldClassName={styles.search}
                value={filters.search}
                onChange={(event) => setFilters({ ...filters, search: event.target.value })}
              />
              <Select
                label={content.filters.serviceLabel}
                value={filters.service}
                onValueChange={(value) =>
                  setFilters({ ...filters, service: value as ServiceRequestFilters['service'] })
                }
                options={[
                  { value: 'all', label: content.filters.allOption },
                  ...APPLICATION_SERVICES.map((service) => ({
                    value: service,
                    label: content.services[service],
                  })),
                ]}
              />
              <Select
                label={content.filters.statusLabel}
                value={filters.status}
                onValueChange={(value) =>
                  setFilters({ ...filters, status: value as ServiceRequestFilters['status'] })
                }
                options={[
                  { value: 'all', label: content.filters.allOption },
                  { value: 'pending', label: content.statuses.pending },
                  { value: 'approved', label: content.statuses.approved },
                  { value: 'rejected', label: content.statuses.rejected },
                ]}
              />
            </div>
            {/* The pending count, end-aligned. Announced politely: it changes as
                the filters change. */}
            <div className={styles.count} role="status">
              {result != null && (
                <Tag
                  variant="warning"
                  size="sm"
                  iconStart={<Icon name="alert-circle" size="sm" tone="inherit" decorative />}
                >
                  {content.pendingCount(result.pendingCount)}
                </Tag>
              )}
            </div>
          </>
        }
      >
        {chipRow}
        {error != null ? (
          <div className={styles.state}>
            <ErrorState
              title={failure.title}
              description={failure.body}
              onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
              retryLabel={content.errors.retry}
            />
          </div>
        ) : result == null ? (
          <div className={styles.state}>
            <Loading variant="skeleton" lines={5} label={content.resultsLabel} />
          </div>
        ) : rows.length === 0 ? (
          <div className={styles.state}>
            <EmptyState
              icon={<Icon name="search-remove" size="featured" tone="primary" decorative />}
              title={content.empty.title}
              description={content.empty.body}
              action={
                hasActiveServiceRequestFilters(filters) ? (
                  <Button
                    variant="secondary"
                    size="md"
                    iconStart={<Icon name="cancel-01" size="sm" tone="inherit" decorative />}
                    onClick={clearFilters}
                  >
                    {content.filters.clear}
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <Table
            columns={columns}
            rows={rows}
            getRowId={(row) => row.id}
            caption={content.resultsLabel}
            captionHidden
            density="compact"
            alternatingRows
          />
        )}
      </Panel>
    </WorkspacePage>
  );
}
