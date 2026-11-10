import { useEffect, useState } from 'react';
import { ErrorState, Loading } from '@ds/composite';
import { Button } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import type { Locale } from '@/types';
import type { ExpertHubApiError } from '../../../shared/services/apiClient';
import { expertHubPaths } from '../../../app/router/paths';
import { getInternalService } from '../internalService';
import type { InternalContent } from '../internal.content';
import type { DashboardQuickLinkId, InboxApplicationDto, InboxListDto } from '../internal.types';
import { Panel } from '../../../shared/workspace/Panel';
import { IconTile } from '../../../shared/workspace/IconTile';
import { formatDate } from '../../../shared/formatting';
import pageStyles from '../InternalDashboardPage.module.css';
import styles from './DashboardWorkQueue.module.css';

/**
 * SR-Home-v2 (P-395) — the dashboard's fixed queues, replacing the filterable
 * inbox peek: «بانتظار الفرز» rows inside «بانتظار إجرائك», «أحدث الطلبات»,
 * and «روابط سريعة». All three only read (`§7`).
 */

/** How many awaiting-screening rows «بانتظار إجرائك» shows; the inbox has the rest. */
const AWAITING_ROWS = 5;

function serviceLabels(
  item: InboxApplicationDto,
  content: InternalContent,
  locale: Locale
): string {
  return item.services
    .map((service) => content.services[service])
    .join(locale === 'ar' ? '، ' : ', ');
}

/**
 * «بانتظار الفرز» — the applications submitted and not yet screened, oldest
 * first as the inbox serves them, read through the same `getInbox` contract
 * as EH-INT-02 (status `submitted`). Renders nothing when none wait; reports
 * how many it shows so the card can say when the whole queue is empty.
 */
export function AwaitingScreening({
  content,
  locale,
  onCount,
}: {
  readonly content: InternalContent;
  readonly locale: Locale;
  readonly onCount: (count: number) => void;
}) {
  const [result, setResult] = useState<InboxListDto | null>(null);
  const [error, setError] = useState<ExpertHubApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setResult(null);
    void getInternalService()
      .getInbox({ page: 1, pageSize: AWAITING_ROWS, search: '', status: 'submitted' })
      .then((response) => {
        if (cancelled) {
          return;
        }
        if (response.ok) {
          setResult(response.value);
          onCount(response.value.items.length);
        } else {
          setError(response.error);
          onCount(0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, onCount]);

  const kind = content.dashboard.metrics['awaiting-screening'];
  if (error != null) {
    return (
      <ErrorState
        title={content.inbox.errors.loadTitle}
        description={content.inbox.errors.loadBody}
        onRetry={() => setReloadKey((key) => key + 1)}
        retryLabel={content.inbox.errors.retry}
      />
    );
  }
  if (result == null) {
    return <Loading variant="skeleton" lines={3} label={kind} />;
  }
  if (result.items.length === 0) {
    return null;
  }
  return (
    <ul className={pageStyles.actionList} aria-label={kind}>
      {result.items.map((item) => (
        <li key={item.id} className={pageStyles.actionRow}>
          <IconTile icon="note-add" tone="warning" size="lg" />
          <div className={pageStyles.actionText}>
            <span className={pageStyles.actionKind}>{kind}</span>
            <span className={pageStyles.actionName}>
              <bdi>{item.applicantName}</bdi> — <bdi>{item.reference}</bdi>
            </span>
            <span className={pageStyles.actionMeta}>
              {serviceLabels(item, content, locale)}
              <span aria-hidden="true"> · </span>
              {content.dashboard.recent.submitted(
                formatDate(item.submittedAt, locale, { dateStyle: 'long' })
              )}
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className={pageStyles.actionButton}
            href={expertHubPaths.internalApplicationDetail(item.id)}
          >
            {content.inbox.list.open}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** «أحدث الطلبات» — the newest submissions the dashboard already carries. */
export function RecentApplications({
  rows,
  content,
  locale,
}: {
  readonly rows: readonly InboxApplicationDto[];
  readonly content: InternalContent;
  readonly locale: Locale;
}) {
  const copy = content.dashboard.recent;
  return (
    <Panel
      title={copy.heading}
      icon="note-01"
      actions={
        <Button variant="tertiary" size="sm" href={expertHubPaths.internalApplications}>
          {copy.viewAll}
        </Button>
      }
    >
      {rows.length === 0 ? (
        <p className={pageStyles.recentMeta}>{copy.empty}</p>
      ) : (
        <ul className={pageStyles.recentList} aria-label={copy.heading}>
          {rows.map((item) => (
            <li key={item.id} className={pageStyles.recentRow}>
              <div className={pageStyles.recentMain}>
                <a
                  className={styles.recentLink}
                  href={expertHubPaths.internalApplicationDetail(item.id)}
                >
                  <bdi>{item.applicantName}</bdi> — <bdi>{item.reference}</bdi>
                </a>
                <span className={pageStyles.recentMeta}>
                  {copy.submitted(formatDate(item.submittedAt, locale, { dateStyle: 'long' }))}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const QUICK_LINKS: Readonly<
  Record<
    DashboardQuickLinkId,
    {
      readonly href: string;
      readonly icon: IconName;
      readonly copy: (
        links: InternalContent['dashboard']['quickLinks']
      ) => readonly [string, string];
    }
  >
> = {
  inbox: {
    href: expertHubPaths.internalApplications,
    icon: 'note-01',
    copy: (links) => [links.inboxTitle, links.inboxDesc],
  },
  'service-requests': {
    href: expertHubPaths.internalServiceRequests,
    icon: 'note-add',
    copy: (links) => [links.serviceRequestsTitle, links.serviceRequestsDesc],
  },
  assignments: {
    href: expertHubPaths.internalAssignments,
    icon: 'task-01',
    copy: (links) => [links.assignmentsTitle, links.assignmentsDesc],
  },
  submissions: {
    href: expertHubPaths.internalSubmissions,
    icon: 'note-done',
    copy: (links) => [links.submissionsTitle, links.submissionsDesc],
  },
  agreements: {
    href: expertHubPaths.internalAgreements,
    icon: 'task-done-01',
    copy: (links) => [links.agreementsTitle, links.agreementsDesc],
  },
  trainers: {
    href: expertHubPaths.internalTrainers,
    icon: 'search-list-01',
    copy: (links) => [links.trainersTitle, links.trainersDesc],
  },
  directory: {
    href: expertHubPaths.directory,
    icon: 'co-present',
    copy: (links) => [links.directoryTitle, links.directoryDesc],
  },
};

/**
 * «روابط سريعة» — the design's seven pages, each shown only when the API says
 * this caller's features open it (`DashboardDto.quickLinks`), so no link leads
 * to a 403. Nothing renders when none is open.
 */
export function QuickLinks({
  ids,
  content,
}: {
  readonly ids: readonly DashboardQuickLinkId[];
  readonly content: InternalContent;
}) {
  const links = content.dashboard.quickLinks;
  if (ids.length === 0) {
    return null;
  }
  return (
    <Panel title={links.heading} icon="dashboard-square-01">
      <ul className={styles.quickLinks} aria-label={links.heading}>
        {ids.map((id) => {
          const link = QUICK_LINKS[id];
          const [title, description] = link.copy(links);
          return (
            <li key={id}>
              <a className={styles.quickLink} href={link.href}>
                <IconTile icon={link.icon} />
                <span className={styles.quickText}>
                  <span className={styles.quickTitle}>{title}</span>
                  <span className={styles.quickDesc}>{description}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
