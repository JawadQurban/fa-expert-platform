import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ContentSwitcher, EmptyState, ErrorState, Loading, Pagination } from '@ds/composite';
import type { ContentSwitcherOption } from '@ds/composite';
import { Button, Icon, SearchBox, Tag } from '@ds/primitives';
import { formatNumber } from '../../shared/formatting';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { expertHubPaths } from '../../app/router/paths';
import { APPLICATION_STATUSES } from '../applications/application.types';
import type {
  ApplicationPresentationStatus,
  ApplicationStatus,
} from '../applications/application.types';
import { getInternalService } from './internalService';
import { getInternalContent, type InternalContent } from './internal.content';
import {
  DEFAULT_INBOX_FILTERS,
  hasActiveInboxFilters,
  type InboxFilters,
  type InboxListDto,
} from './internal.types';
import { InboxList } from './components/InboxList';
import {
  ActiveFilterChips,
  type ActiveFilterChip,
} from '../../shared/components/ActiveFilterChips';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import styles from './ApplicationInboxPage.module.css';

/**
 * EH-INT-02 — Application Inbox (`/expert-hub/internal/applications`, staff). The
 * triage queue: browse all incoming applications (role-scoped) and open one to
 * screen (EH-INT-03). Consumes **only** `internalService` (mock now, Expert
 * Hub API later). Sort/bulk are deferred (`G15`); search + status filter use the
 * approved P-11 pattern.
 *
 * Laid out as SR-Requests-v2: breadcrumb, the brand page hero with the
 * register action, the status filter as a tab strip (the same `filters.status`)
 * with the API's count on every tab (P-395), then ONE card
 * holding the search toolbar with the live count, the table and the paging row.
 * The toolbar is hidden when there is nothing to narrow: an empty inbox or a
 * load failure.
 *
 * ⚠️ No «ترشيح متقدم» action (J-02 internal nomination). It has no backend, and
 * the self-service form it used to open files the application under the SIGNED-IN
 * user's identity — a staff member would have applied as themselves. It returns
 * when J-02/F1 has an endpoint that records the nominee.
 *
 * Deep-linkable: the dashboard metric tiles pass a `?status=` that seeds the
 * status filter here.
 */

const PAGE_SIZE = 10;

/** Inbox statuses (drafts never reach the staff inbox). */
const INBOX_STATUSES = APPLICATION_STATUSES.filter((status) => status !== 'draft');

/**
 * SR-Requests-v2 (P-395) — the seven statuses the design's tabs show, always.
 * The other inbox statuses (agreement pending, active, closed) stay reachable:
 * each gets its own tab while it holds any application (or is the one a
 * dashboard link opened), and «الكل» lists them all.
 */
const TAB_STATUSES: readonly ApplicationStatus[] = [
  'submitted',
  'under-review',
  'interview-scheduled',
  'interview-completed',
  'approval-in-progress',
  'approved',
  'rejected',
];

function isInboxStatus(value: string | null): value is ApplicationStatus {
  return value != null && (INBOX_STATUSES as readonly string[]).includes(value);
}

function errorCopy(error: ExpertHubApiError, content: InternalContent) {
  if (error.status === 401) {
    return { title: content.inbox.errors.sessionTitle, body: content.inbox.errors.sessionBody };
  }
  if (error.status === 403) {
    return {
      title: content.inbox.errors.unauthorizedTitle,
      body: content.inbox.errors.unauthorizedBody,
    };
  }
  return { title: content.inbox.errors.loadTitle, body: content.inbox.errors.loadBody };
}

export default function ApplicationInboxPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getInternalContent(locale), [locale]);
  const inbox = content.inbox;
  const [searchParams] = useSearchParams();

  const seededStatus = searchParams.get('status');
  const [filters, setFilters] = useState<InboxFilters>({
    ...DEFAULT_INBOX_FILTERS,
    status: isInboxStatus(seededStatus) ? seededStatus : 'all',
  });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<InboxListDto | null>(null);
  const [error, setError] = useState<ExpertHubApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    document.title = inbox.documentTitle;
  }, [inbox.documentTitle]);

  useEffect(() => {
    document.getElementById('eh-inbox-title')?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void getInternalService()
      .getInbox({ page, pageSize: PAGE_SIZE, search: filters.search, status: filters.status })
      .then((response) => {
        if (cancelled) {
          return;
        }
        if (response.ok) {
          setResult(response.value);
        } else {
          setError(response.error);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, filters, reloadKey]);

  const handleFiltersChange = (next: InboxFilters) => {
    setFilters(next);
    setPage(1);
  };

  /** The API's per-status counts; `null` until the first answer arrives. */
  const counts =
    result == null
      ? null
      : new Map(result.statusCounts.map((entry) => [entry.status, entry.count] as const));
  const tabLabel = (label: string, count: number | null) =>
    count == null ? (
      label
    ) : (
      <span className={styles.tabLabel}>
        {label} <span className={styles.tabCount}>{formatNumber(count, locale)}</span>
      </span>
    );
  const tabStatuses = INBOX_STATUSES.filter(
    (status) =>
      TAB_STATUSES.includes(status) || status === filters.status || (counts?.get(status) ?? 0) > 0
  );
  const statusOptions: ContentSwitcherOption[] = [
    {
      value: 'all',
      label: tabLabel(
        inbox.filters.allOption,
        counts == null ? null : [...counts.values()].reduce((sum, count) => sum + count, 0)
      ),
    },
    ...tabStatuses.map((status) => ({
      value: status,
      label: tabLabel(content.statuses[status], counts == null ? null : (counts.get(status) ?? 0)),
    })),
  ];

  /*
    What the list is currently narrowed BY, not what it could be narrowed by.
    Derived from the same `filters` state the controls own, so a chip can never
    disagree with the control above it, and removing one goes through the same
    `handleFiltersChange` (which also resets to page 1 — a filter change that
    left you on page 3 of a shorter result set would show an empty list).
  */
  const activeChips: ActiveFilterChip[] = [
    ...(filters.search.trim() !== ''
      ? [{ id: 'search', label: inbox.filters.searchLabel, value: filters.search.trim() }]
      : []),
    ...(filters.status !== 'all'
      ? [
          {
            id: 'status',
            label: inbox.filters.statusLabel,
            value: content.statuses[filters.status as ApplicationPresentationStatus],
          },
        ]
      : []),
  ];

  const removeChip = (id: string) => {
    handleFiltersChange(
      id === 'search' ? { ...filters, search: '' } : { ...filters, status: 'all' }
    );
  };

  const hasRows = error == null && result != null && result.items.length > 0;

  const listRegion = () => {
    if (error != null) {
      const copy = errorCopy(error, content);
      return (
        <ErrorState
          title={copy.title}
          description={copy.body}
          onRetry={() => setReloadKey((key) => key + 1)}
          retryLabel={inbox.errors.retry}
        />
      );
    }
    if (result == null) {
      return <Loading variant="skeleton" lines={6} label={inbox.list.caption} />;
    }
    if (result.items.length === 0) {
      return hasActiveInboxFilters(filters) ? (
        <EmptyState
          icon={<Icon name="search-remove" size="featured" tone="neutral" decorative />}
          title={inbox.noResults.title}
          description={inbox.noResults.body}
          action={
            <Button
              variant="secondary"
              size="md"
              onClick={() => handleFiltersChange(DEFAULT_INBOX_FILTERS)}
            >
              {inbox.filters.clear}
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={<Icon name="note-01" size="featured" tone="primary" decorative />}
          title={inbox.empty.title}
          description={inbox.empty.body}
        />
      );
    }
    return (
      <div aria-busy={loading || undefined}>
        <InboxList items={result.items} content={content} locale={locale} />
      </div>
    );
  };

  const pagingRow =
    hasRows && result != null ? (
      <>
        <span className={styles.range}>
          {inbox.pagination.range(
            (result.page - 1) * result.pageSize + 1,
            Math.min(result.page * result.pageSize, result.totalCount),
            result.totalCount
          )}
        </span>
        {result.pageCount > 1 && (
          <div className={styles.pager}>
            <Pagination
              page={result.page}
              pageCount={result.pageCount}
              onPageChange={setPage}
              label={inbox.pagination.label}
              previousLabel={inbox.pagination.previous}
              nextLabel={inbox.pagination.next}
              size="sm"
            />
          </div>
        )}
      </>
    ) : undefined;

  /* Nothing to narrow: the toolbar would offer a search over an empty inbox,
     or over a list that failed to load (SR-Requests-Empty / -Error). */
  const showToolbar =
    error == null && (result == null || result.items.length > 0 || hasActiveInboxFilters(filters));

  return (
    <WorkspacePage labelledBy="eh-inbox-title">
      <PageHead
        tone="brand"
        titleId="eh-inbox-title"
        title={inbox.title}
        lead={inbox.subtitle}
        actions={
          <Button
            variant="primary"
            onColor
            size="md"
            href={expertHubPaths.internalNominations}
            iconStart={<Icon name="add-circle" size="sm" decorative />}
          >
            {inbox.registerApplicant}
          </Button>
        }
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: inbox.breadcrumbRoot, href: expertHubPaths.internal },
              { label: inbox.title },
            ]}
            label={inbox.breadcrumbLabel}
          />
        }
      />

      {/* The status filter as a tab strip — the same `filters.status`. */}
      <div className={styles.statusTabs}>
        <ContentSwitcher
          label={inbox.filters.statusLabel}
          options={statusOptions}
          value={filters.status}
          onValueChange={(value) =>
            handleFiltersChange({ ...filters, status: value as InboxFilters['status'] })
          }
        />
      </div>

      <Panel
        label={inbox.list.caption}
        flush={hasRows}
        footer={pagingRow}
        toolbar={
          showToolbar ? (
            /* P-11 Filter Bar. */
            <div className={styles.filters} role="search" aria-label={inbox.filters.regionLabel}>
              <div className={styles.search}>
                <SearchBox
                  label={inbox.filters.searchLabel}
                  placeholder={inbox.filters.searchPlaceholder}
                  size="md"
                  value={filters.search}
                  onChange={(event) =>
                    handleFiltersChange({ ...filters, search: event.target.value })
                  }
                />
              </div>
              {result != null && (
                <span className={styles.count} role="status">
                  <Tag
                    variant="neutral"
                    size="md"
                    iconStart={<Icon name="note-01" size="sm" decorative />}
                  >
                    {inbox.countSummary(result.totalCount)}
                  </Tag>
                </span>
              )}

              {/* What the list is narrowed BY — each piece removable on its own. */}
              <div className={styles.activeChips}>
                <ActiveFilterChips
                  chips={activeChips}
                  heading={inbox.filters.activeHeading}
                  removeLabel={(chip) => inbox.filters.removeFilter(chip.label, chip.value)}
                  onRemove={removeChip}
                  clearLabel={inbox.filters.clear}
                  onClearAll={() => handleFiltersChange(DEFAULT_INBOX_FILTERS)}
                  layout="band"
                />
              </div>
            </div>
          ) : undefined
        }
      >
        {listRegion()}
      </Panel>
    </WorkspacePage>
  );
}
