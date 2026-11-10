import { useEffect, useMemo, useState } from 'react';
import { EmptyState, ErrorState, Loading } from '@ds/composite';
import { Button, Icon, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import {
  DEFAULT_DIRECTORY_FILTERS,
  hasActiveDirectoryFilters,
  type DirectoryFilters,
  type DirectoryListDto,
} from './directory.types';
import { getDirectoryService } from './directoryService';
import { getDirectoryContent } from './directory.content';
import { DirectoryFilterBar } from './components/DirectoryFilterBar';
import { TrainerCard } from './components/TrainerCard';
import styles from './TrainerDirectoryPage.module.css';
import { formatNumber } from '../../shared/formatting';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';

/**
 * EH-PUB-02 — Trainer Directory (`/expert-hub/directory`, public). Browse the
 * accredited experts who consented to appear (J-24/F1/AC-1, `BR-1002`) and search
 * them by name, over the exhaustive public projection only (`BR-1004` corrected)
 * — no rating, no bio.
 *
 * F1/AC-2's specialization filter is live (RUN-031): the specialty `Select`
 * sends the declared «المجال» code and `GET v1/directory` filters on it
 * (`DirectoryEndpoints.cs`). The 400 `specialty-filter-unavailable` belongs to
 * the *internal* trainer search, not to this public directory.
 *
 * Public: no auth, no state creation, no audit (`04` EH-PUB-02 §7/§10). Consumes
 * **only** `directoryService` (mock now, the public Expert Hub API later); the
 * consent gate + filtering + paging are the *server's* job — the mock simulates
 * them so the real endpoint drops in with no UI change.
 *
 * Composition (`TR-Directory-v2`; no new DS parts, tokens, or colors): a
 * rounded brand hero with the derived highlight counts as icon tiles → one
 * directory card holding the P-11 Filter Bar (toolbar band), the results grid
 * with its Loading / Empty / Error states, and a footer band with the count and
 * a simple «السابق / التالي» pager. `P-395` adopts the redesign's 4 × 8 grid
 * and simple pager (the first pass kept 9 per page and the numbered DS
 * `Pagination`).
 */

/**
 * Fixed page size (`05` §0.15 — a fixed default per page): two rows of the
 * 4-column grid (`P-395`). The API clamps `pageSize` to 1–100, so 8 is sent
 * as-is (`DirectoryEndpoints.cs`).
 */
const PAGE_SIZE = 8;

function formatCount(value: number, locale: Locale): string {
  return formatNumber(value, locale);
}

export default function TrainerDirectoryPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getDirectoryContent(locale), [locale]);

  const [filters, setFilters] = useState<DirectoryFilters>(DEFAULT_DIRECTORY_FILTERS);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<DirectoryListDto | null>(null);
  const [error, setError] = useState<ExpertHubApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  // Focus lands on the page heading on load (`04` EH-PUB-02 §13 / `05` §0.18).
  useEffect(() => {
    document.getElementById('eh-directory-title')?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void getDirectoryService()
      .listDirectory({
        page,
        pageSize: PAGE_SIZE,
        search: filters.search,
        specialty: filters.specialty,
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

  const handleFiltersChange = (next: DirectoryFilters) => {
    setFilters(next);
    setPage(1);
  };

  const retry = () => setReloadKey((key) => key + 1);

  const stats: { id: string; icon: IconName; value: number; label: string }[] | null =
    result == null
      ? null
      : [
          {
            id: 'experts',
            icon: 'co-present',
            value: result.totalConsented,
            label: content.stats.experts,
          },
          {
            id: 'specialties',
            icon: 'dashboard-square-01',
            value: result.specialtiesRepresented,
            label: content.stats.specialties,
          },
          {
            id: 'programs',
            icon: 'presentation-01',
            value: result.programsDelivered,
            label: content.stats.programs,
          },
        ];

  const resultsRegion = () => {
    if (error != null) {
      // Public page — no 401/403 surface (unauthenticated by design); every
      // failure maps to the one generic, retryable load error.
      return (
        <ErrorState
          title={content.errors.loadTitle}
          description={content.errors.loadBody}
          onRetry={retry}
          retryLabel={content.errors.retry}
        />
      );
    }
    if (result == null) {
      return <Loading variant="skeleton" lines={6} label={content.resultsLabel} />;
    }
    if (result.items.length === 0) {
      return (
        <EmptyState
          icon={<Icon name="search-remove" size="featured" tone="neutral" decorative />}
          title={content.empty.title}
          description={content.empty.body}
          action={
            hasActiveDirectoryFilters(filters) ? (
              <Button
                variant="secondary"
                size="md"
                onClick={() => handleFiltersChange(DEFAULT_DIRECTORY_FILTERS)}
              >
                {content.filters.clear}
              </Button>
            ) : undefined
          }
        />
      );
    }
    return (
      <div aria-busy={loading || undefined}>
        <ul className={styles.grid} aria-label={content.resultsLabel}>
          {result.items.map((trainer) => (
            <li key={trainer.id} className={styles.gridItem}>
              <TrainerCard trainer={trainer} content={content} locale={locale} />
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <Section aria-labelledby="eh-directory-title">
      <Container className={styles.stack}>
        {/* Rounded brand hero: title on the start side, the derived highlight
            counts as icon tiles on the end side (`.v2-dhero`). */}
        <div className={styles.hero}>
          <div className={styles.heroText}>
            <span className={styles.eyebrow}>{content.eyebrow}</span>
            <Typography
              as="h1"
              id="eh-directory-title"
              variant="display-lg"
              color="inverse"
              tabIndex={-1}
              className={styles.title}
            >
              {content.title}
            </Typography>
            <Typography as="p" variant="text-md" className={styles.heroLead}>
              {content.description}
            </Typography>
          </div>
          {stats != null && (
            <dl className={styles.stats}>
              {stats.map((stat) => (
                <div key={stat.id} className={styles.stat}>
                  <IconTile icon={stat.icon} tone="onBrand" />
                  {/* The number reads first and the label second, but the
                      definition list keeps `dt` before `dd` in the DOM —
                      `order` moves them visually without lying to a screen
                      reader about which is the term. */}
                  <dt className={styles.statLabel}>{stat.label}</dt>
                  <dd className={styles.statValue}>{formatCount(stat.value, locale)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {/* One directory card: filters (toolbar band) → results → count and
            pager (footer band). The footer is absent while loading or on error. */}
        <Panel
          label={content.resultsLabel}
          toolbar={
            <DirectoryFilterBar
              content={content}
              filters={filters}
              onFiltersChange={handleFiltersChange}
            />
          }
          footer={
            error == null && result != null ? (
              <div className={styles.footer}>
                <Typography as="p" variant="text-sm" color="muted" role="status">
                  {content.resultsCount(result.items.length, result.totalCount)}
                </Typography>
                {result.pageCount > 1 && (
                  <nav aria-label={content.pagination.label} className={styles.pager}>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={result.page <= 1}
                      onClick={() => setPage(result.page - 1)}
                    >
                      {content.pagination.previous}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={result.page >= result.pageCount}
                      onClick={() => setPage(result.page + 1)}
                    >
                      {content.pagination.next}
                    </Button>
                  </nav>
                )}
              </div>
            ) : undefined
          }
        >
          <div className={styles.resultsRegion}>{resultsRegion()}</div>
        </Panel>
      </Container>
    </Section>
  );
}
