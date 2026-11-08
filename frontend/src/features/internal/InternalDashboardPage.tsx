import { useEffect, useMemo, useRef, useState } from 'react';
import { Loading } from '@ds/composite';
import type { IconName } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { useExpertHubAuth } from '../../app/auth/AuthProvider';
import { expertHubPaths } from '../../app/router/paths';
import { getInternalService } from './internalService';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { getInternalContent } from './internal.content';
import type { InternalContent } from './internal.content';
import type { DashboardDto, DashboardMetricDto, DashboardMetricId } from './internal.types';
import { MetricTile } from './components/MetricTile';
import { SlaPerformance } from './components/SlaPerformance';
import { StageDistribution } from './components/StageDistribution';
import { DashboardWorkQueue } from './components/DashboardWorkQueue';
import { InterviewAgenda, RescheduleRequests } from './components/InterviewAgenda';
import { DeclinedOffers } from './components/DeclinedOffers';
import styles from './InternalDashboardPage.module.css';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { formatNumber } from '../../shared/formatting';

/**
 * EH-INT-01 — Internal Dashboard (`/expert-hub/internal`, staff). The operational
 * entry point: a role-scoped overview of the applications pipeline (derived
 * counts, `BR-0902/0904`) plus quick routes to the work queues. Read-only, no
 * state created (`§7`). Consumes **only** `internalService` (mock now, Expert Hub
 * API later).
 *
 * Composition (SR-Home-v2): the brand page hero — eyebrow, greeting, the open
 * summary and the five P-22 metric tiles as one joined strip — then a
 * two-column grid. The main column leads with «بانتظار إجرائك» (reschedules
 * waiting and declined offers, shown only when there are some), the filterable
 * work queue (the staff inbox peek, getInbox) and deadline performance as a
 * table; the side column holds stage distribution and the interviews ahead.
 * Metrics are derived counts; the management KPI set stays deferred
 * (`DM-GAP-09`/`G13`), charting too (`G9`).
 *
 * ⚠️ Owner decision (redesign plan, SR-Home): the filterable queue is kept, the
 * delta stays on the intake tile only, and the design's «روابط سريعة» are not
 * shown — they would duplicate the role-scoped header navigation.
 *
 * ⚠️ The head no longer offers «ترشيح متقدم» (J-02 internal nomination): with no
 * backend behind it, it opened the self-service form, which files under the
 * signed-in staff member's OWN identity. See `ApplicationInboxPage`.
 */

const METRIC_ICON: Record<DashboardMetricId, IconName> = {
  'awaiting-screening': 'note-add',
  'in-screening': 'search-list-01',
  interviews: 'co-present',
  'awaiting-decision': 'dashboard-circle',
  'materials-awaiting-approval': 'note-done',
};

/**
 * The week-on-week change, worded — or nothing at all.
 *
 * ⚠️ `null` means there is no earlier week to compare against, and it returns
 * `undefined` so the tile shows no line. Rendering «لا تغيّر» there would claim
 * a comparison that was never made.
 */
function deltaLabel(
  delta: number | null,
  dashboard: InternalContent['dashboard'],
  locale: Locale
): string | undefined {
  if (delta == null) {
    return undefined;
  }
  if (delta === 0) {
    return dashboard.delta.flat;
  }
  const count = formatCount(Math.abs(delta), locale);
  return delta > 0 ? dashboard.delta.up(count) : dashboard.delta.down(count);
}

function formatCount(value: number, locale: Locale): string {
  return formatNumber(value, locale);
}

export default function InternalDashboardPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getInternalContent(locale), [locale]);
  const dashboard = content.dashboard;
  const { session } = useExpertHubAuth();
  const staffName = session?.displayName ?? '';

  const [data, setData] = useState<DashboardDto | null>(null);
  const [loadError, setLoadError] = useState<ExpertHubApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    document.title = dashboard.documentTitle;
  }, [dashboard.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    setData(null);
    void getInternalService()
      .getDashboard()
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (result.ok) {
          setData(result.value);
        } else {
          setLoadError(result.error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (data != null && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-dashboard-title')?.focus();
    }
  }, [data]);

  const inboxWithStatus = (status: string) =>
    `${expertHubPaths.internalApplications}?status=${status}`;

  /** Each tile drills where its own target says — never where its id implies. */
  const metricHref = (metric: DashboardMetricDto) =>
    metric.target.queue === 'submissions'
      ? expertHubPaths.internalSubmissions
      : inboxWithStatus(metric.target.status);

  // A denial is not a load failure: `P-190`'s gate answers 403 with the
  // feature it wanted, and telling someone their system broke sends them to
  // the wrong person for help. SR-Home-Error-v2: the hero stays, and the
  // failure is a card under it rather than a replacement for the page.
  const failure =
    loadError != null
      ? describeLoadFailure(loadError, locale, {
          title: dashboard.errors.loadTitle,
          body: dashboard.errors.loadBody,
        })
      : null;

  const hasActions =
    data != null && (data.rescheduleRequests.length > 0 || data.declinedOffers.length > 0);

  return (
    <WorkspacePage labelledBy="eh-dashboard-title">
      <PageHead
        tone="brand"
        titleId="eh-dashboard-title"
        eyebrow={dashboard.eyebrow}
        title={dashboard.greeting(staffName)}
        lead={dashboard.subtitle}
        summary={data != null ? dashboard.openSummary(data.totalOpen) : undefined}
        strip={
          data != null && (
            // P-22 metric tiles — drill into the inbox.
            <ul className={styles.metrics} aria-label={dashboard.metricsLabel}>
              {data.metrics.map((metric) => (
                <li key={metric.id} className={styles.metricItem}>
                  <MetricTile
                    icon={METRIC_ICON[metric.id]}
                    value={formatCount(metric.value, locale)}
                    label={dashboard.metrics[metric.id]}
                    href={metricHref(metric)}
                    // ⚠️ Only the intake tile carries it. The delta measures
                    // applications ARRIVING; hanging it off «قيد الفرز» would
                    // read as a change in that queue, which it is not.
                    delta={
                      metric.id === 'awaiting-screening'
                        ? deltaLabel(data.submissionDelta, dashboard, locale)
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          )
        }
      />

      {failure != null ? (
        <PageLoadError
          inPage
          title={failure.title}
          body={failure.body}
          onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
          retryLabel={dashboard.errors.retry}
        />
      ) : data == null ? (
        <Loading variant="skeleton" lines={8} label={dashboard.documentTitle} />
      ) : (
        <div className={styles.working}>
          <div className={styles.primary}>
            {/* BUG-029 / BUG-047 — what is waiting on staff: reschedule
                requests, then declined offers and where the seat went. */}
            {hasActions && (
              <Panel title={dashboard.actionQueue.heading} icon="task-01" flush>
                <RescheduleRequests
                  reschedules={data.rescheduleRequests}
                  content={content}
                  locale={locale}
                />
                <DeclinedOffers rows={data.declinedOffers} content={content} locale={locale} />
              </Panel>
            )}

            {/* Work queue — a filterable peek into the staff inbox (getInbox),
                with the same rows + per-row "open" action as EH-INT-02. */}
            <DashboardWorkQueue content={content} locale={locale} />

            <Panel title={dashboard.sla.heading} icon="dashboard-speed-01">
              <SlaPerformance rows={data.sla} content={content} locale={locale} />
            </Panel>
          </div>

          <div className={styles.secondary}>
            <Panel title={dashboard.distribution.heading} icon="dashboard-square-01">
              <StageDistribution rows={data.distribution} content={content} locale={locale} />
            </Panel>
            {/* BUG-028 — the interviews ahead. */}
            <InterviewAgenda
              interviews={data.upcomingInterviews}
              content={content}
              locale={locale}
            />
          </div>
        </div>
      )}
    </WorkspacePage>
  );
}
