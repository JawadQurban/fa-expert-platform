import { useEffect, useMemo, useState } from 'react';
import { Alert, EmptyState, ErrorState, Loading, Pagination } from '@ds/composite';
import { Button, Icon } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import {
  DEFAULT_APPLICATIONS_FILTERS,
  hasActiveFilters,
  type ApplicationsFilters,
  type MyApplicationsListDto,
} from './application.types';
import { getApplicationsService } from './applicationsService';
import { getMyApplicationsContent, type MyApplicationsContent } from './myApplications.content';
import { ApplicationsFilterBar } from './components/ApplicationsFilterBar';
import { ApplicationsList } from './components/ApplicationsList';
import { MyServiceRequests } from './components/MyServiceRequests';
import styles from './MyApplicationsPage.module.css';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { formatNumber } from '../../shared/formatting';

/**
 * EH-TP-02 — My Applications (`/expert-hub/applications`, trainer render).
 * The first authenticated Trainer Portal page: track every join application and
 * its live aggregated status (`P-05` 11-value vocabulary, `BR-0108`), resume
 * drafts, open details, and start a compliant new application (`BR-0101`).
 *
 * Renders inside the Expert Hub authenticated shell (never the Hackathon
 * shell) and consumes **only** `applicationsService` (`CAP-API-01`) — the
 * versioned mock today, the Expert Hub ASP.NET Core API later, with no UI
 * change. No FAST / MTM / ERP / SSO calls; FAST-sync state is never shown on
 * this page (`04` EH-TP-02 §11).
 *
 * Regions (per `05` EH-TP-02 §6 + product-owner additions): page title +
 * description → primary action bar (New Application, `BR-0101`-gated with an
 * accessible inline explanation) → summary cards (derived counts) → Filter Bar
 * (P-11) → application list (P-01) → pagination → empty/loading/error states.
 * No breadcrumb: `05` §0.3 omits breadcrumbs on top-level list routes.
 */

/** Fixed page size (`05` §0.15 — "a fixed default per page"). */
const PAGE_SIZE = 8;

interface SummaryCardModel {
  readonly id: string;
  readonly icon: IconName;
  readonly value: number;
  readonly label: string;
}

/**
 * Summary-card figures — presentation groupings **derived** from the documented
 * `P-05` status vocabulary (no invented business metrics): totals and per-group
 * counts computed by the service from the same list data. Grouping definitions:
 * in-progress = submitted…approval-in-progress; approved = approved + active;
 * requires action = draft + agreement-pending (the two states where the trainer
 * must act). Backed by mock data until the real API ships.
 */
function buildSummaryCards(
  result: MyApplicationsListDto,
  content: MyApplicationsContent
): readonly SummaryCardModel[] {
  const counts = result.statusCounts;
  const total = result.totalApplications;
  const inProgress =
    counts.submitted +
    counts['under-review'] +
    counts['interview-scheduled'] +
    counts['interview-completed'] +
    counts['approval-in-progress'];
  return [
    { id: 'total', icon: 'note-01', value: total, label: content.summary.total },
    { id: 'draft', icon: 'note-edit', value: counts.draft, label: content.summary.draft },
    {
      id: 'in-progress',
      icon: 'search-list-01',
      value: inProgress,
      label: content.summary.underReview,
    },
    {
      id: 'approved',
      icon: 'task-done-01',
      value: counts.approved + counts.active,
      label: content.summary.approved,
    },
    {
      id: 'requires-action',
      icon: 'alert-circle',
      value: counts.draft + counts['agreement-pending'] + (result.awaitingSlotSelection ?? 0),
      label: content.summary.requiresAction,
    },
  ];
}

function formatCount(value: number, locale: Locale): string {
  return formatNumber(value, locale);
}

function errorCopy(error: ExpertHubApiError, content: MyApplicationsContent) {
  if (error.status === 401) {
    return { title: content.errors.sessionExpiredTitle, body: content.errors.sessionExpiredBody };
  }
  if (error.status === 403) {
    return { title: content.errors.unauthorizedTitle, body: content.errors.unauthorizedBody };
  }
  return { title: content.errors.loadFailedTitle, body: content.errors.loadFailedBody };
}

export default function MyApplicationsPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getMyApplicationsContent(locale), [locale]);

  const [filters, setFilters] = useState<ApplicationsFilters>(DEFAULT_APPLICATIONS_FILTERS);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<MyApplicationsListDto | null>(null);
  const [error, setError] = useState<ExpertHubApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  // Focus lands on the page heading on load (`04` EH-TP-02 §13 / `05` §0.18).
  useEffect(() => {
    document.getElementById('eh-my-applications-title')?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void getApplicationsService()
      .listMyApplications({
        page,
        pageSize: PAGE_SIZE,
        search: filters.search,
        status: filters.status,
        service: filters.service,
      })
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

  const handleFiltersChange = (next: ApplicationsFilters) => {
    setFilters(next);
    setPage(1);
  };

  const retry = () => setReloadKey((key) => key + 1);

  const blocked = result != null && !result.canCreateNew;
  const summaryCards = result == null ? null : buildSummaryCards(result, content);

  const listRegion = () => {
    if (error != null) {
      const copy = errorCopy(error, content);
      return (
        <div className={styles.state}>
          <ErrorState
            title={copy.title}
            description={copy.body}
            onRetry={retry}
            retryLabel={content.actions.retry}
          />
        </div>
      );
    }
    if (result == null) {
      // First load — the action bar above renders immediately (`05` §12).
      return (
        <div className={styles.state}>
          <Loading variant="skeleton" lines={6} label={content.list.caption} />
        </div>
      );
    }
    if (result.items.length === 0) {
      return hasActiveFilters(filters) ? (
        <div className={styles.state}>
          <EmptyState
            icon={<Icon name="search-remove" size="featured" tone="primary" decorative />}
            title={content.empty.noResultsTitle}
            description={content.empty.noResultsBody}
            action={
              <Button
                variant="secondary"
                size="md"
                onClick={() => handleFiltersChange(DEFAULT_APPLICATIONS_FILTERS)}
              >
                {content.actions.clearFilters}
              </Button>
            }
          />
        </div>
      ) : (
        <div className={styles.state}>
          <EmptyState
            icon={<Icon name="note-add" size="featured" tone="primary" decorative />}
            title={content.empty.noApplicationsTitle}
            description={content.empty.noApplicationsBody}
            /*
              ⚠️ No action here, although TR-Applications-v2-Empty draws one:
              P-339 keeps exactly one «تقديم طلب جديد» on the page, and the
              hero already carries it.
            */
          />
        </div>
      );
    }
    return (
      <div aria-busy={loading || undefined}>
        <ApplicationsList items={result.items} content={content} locale={locale} />
      </div>
    );
  };

  const showPagination =
    error == null && result != null && result.items.length > 0 && result.pageCount > 1;
  // The counts sit in the hero only when there is something to count.
  const showKpis = error == null && result != null && result.totalApplications > 0;

  return (
    <Section aria-labelledby="eh-my-applications-title">
      <Container>
        <div className={styles.page}>
          {/* Brand hero: title, lead, the primary action, the counts (`05` §0.4). */}
          <PageHead
            tone="brand"
            titleId="eh-my-applications-title"
            title={content.title}
            lead={content.description}
            actions={
              <Button
                variant="primary"
                size="md"
                onColor
                href={blocked ? undefined : expertHubPaths.applicationsNew}
                disabled={blocked}
                aria-describedby={blocked ? 'eh-new-application-blocked' : undefined}
                iconStart={<Icon name="add-circle" size="md" decorative />}
              >
                {content.actions.newApplication}
              </Button>
            }
            strip={
              showKpis && summaryCards != null ? (
                /* Summary figures — derived counts (see buildSummaryCards). */
                <ul className={styles.kpis} aria-label={content.summary.sectionLabel}>
                  {summaryCards.map((cardModel) => (
                    <li key={cardModel.id} className={styles.kpi}>
                      <span className={styles.kpiValue}>
                        {formatCount(cardModel.value, locale)}
                      </span>
                      <span className={styles.kpiLabel}>{cardModel.label}</span>
                    </li>
                  ))}
                </ul>
              ) : undefined
            }
          />

          {/* BR-0101 block: inline explanation + link, not a modal (`05` §15). */}
          {blocked && (
            <Alert
              id="eh-new-application-blocked"
              tone="info"
              action={
                result?.activeApplicationId != null ? (
                  <Button
                    variant="tertiary"
                    size="sm"
                    href={expertHubPaths.applicationDetail(result.activeApplicationId)}
                  >
                    {content.actions.blockedLinkLabel}
                  </Button>
                ) : undefined
              }
            >
              {content.actions.blockedExplanation}
            </Alert>
          )}

          {/* One card: the heading, the P-11 filter tools, the list, its pages. */}
          <Panel
            title={content.list.caption}
            titleId="eh-my-applications-list"
            toolbar={
              <ApplicationsFilterBar
                content={content}
                filters={filters}
                onFiltersChange={handleFiltersChange}
              />
            }
            flush
            footer={
              showPagination ? (
                <div className={styles.pagination}>
                  <Pagination
                    page={result.page}
                    pageCount={result.pageCount}
                    onPageChange={setPage}
                    label={content.pagination.label}
                    previousLabel={content.pagination.previous}
                    nextLabel={content.pagination.next}
                  />
                </div>
              ) : undefined
            }
          >
            {listRegion()}
          </Panel>

          {/* BUG-019 / BUG-021 — add a service, and follow every request by its number. */}
          <MyServiceRequests content={content} locale={locale} />
        </div>
      </Container>
    </Section>
  );
}
