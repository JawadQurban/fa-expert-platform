import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { EmptyState, ErrorState, Loading, Table } from '@ds/composite';
import type { TableColumn } from '@ds/composite';
import { Button, Icon, Link, Tag } from '@ds/primitives';
import type { TagVariant } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import { localized } from '../../shared/types/localizedText';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import {
  isMultiHeadcount,
  type AssignmentRequestStatus,
  type AssignmentRequestSummaryDto,
} from './assignment.types';
import { getAssignmentService } from './assignmentService';
import { getAssignmentsContent } from './assignments.content';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import styles from './AssignmentRequestsPage.module.css';
import { formatDate as formatLocaleDate } from '../../shared/formatting';

/**
 * EH-INT-09 — Assignment Requests (`/expert-hub/internal/assignments`, staff).
 *
 * ⚠️ **Scope note.** J-16 ends at submission and does not itself ask for a list.
 * This page exists because a create-only screen leaves a submitted request
 * nowhere to be seen, and because **J-17 needs exactly this shell** to hang
 * matching and nomination from. It shows what J-16 produces and nothing more —
 * no matching, no shortlist, no nomination, all of which are J-17's.
 *
 * **F4/AC-2 is surfaced here**: a request for more than one person is marked as
 * such, because it changes what J-17 may do against it.
 */

const STATUS_VARIANT: Readonly<Record<AssignmentRequestStatus, TagVariant>> = {
  matching: 'information',
  nominated: 'success',
  closed: 'neutral',
};

function formatDate(iso: string, locale: Locale): string {
  return formatLocaleDate(new Date(iso), locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function AssignmentRequestsPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getAssignmentsContent(locale), [locale]);

  const [requests, setRequests] = useState<readonly AssignmentRequestSummaryDto[] | null>(null);
  const [error, setError] = useState<ExpertHubApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  useEffect(() => {
    document.getElementById('eh-assignments-title')?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void getAssignmentService()
      .listRequests()
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (result.ok) {
          setRequests(result.value);
        } else {
          setError(result.error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const rows = [...(requests ?? [])];

  /* A closed request is history: its row reads muted (no row hook on the DS
     Table yet — G13 — so each cell's text carries it). */
  const cell = (row: AssignmentRequestSummaryDto, children: ReactNode) => (
    <span className={styles.cell} data-closed={row.status === 'closed' || undefined}>
      {children}
    </span>
  );

  const columns: Array<TableColumn<AssignmentRequestSummaryDto>> = [
    {
      key: 'reference',
      header: content.columns.reference,
      // The reference is the discernible link into J-17's matching workspace.
      render: (row) => (
        <span className={styles.ref}>
          <IconTile icon="note-01" />
          <Link href={expertHubPaths.internalAssignmentMatching(row.requestId)}>
            <bdi>{row.reference}</bdi>
          </Link>
        </span>
      ),
    },
    {
      key: 'service',
      header: content.columns.service,
      render: (row) => (
        <Tag variant="neutral" size="sm">
          {content.form.services[row.serviceType]}
        </Tag>
      ),
    },
    {
      key: 'program',
      header: content.columns.program,
      render: (row) =>
        cell(
          row,
          <span className={styles.wrap}>
            {row.programName == null ? '—' : localized(row.programName, locale)}
          </span>
        ),
    },
    {
      key: 'headcount',
      header: content.columns.headcount,
      // F4/AC-2 — a multi-person request is marked, because J-17 treats it
      // differently: several nominations may be made against one request.
      render: (row) =>
        cell(
          row,
          <span className={styles.headcount}>
            <span className={styles.count}>{content.headcountValue(row.requiredHeadcount)}</span>
            {isMultiHeadcount(row) && (
              <span className={styles.multiNote}>
                <Icon name="information-circle" size="sm" tone="inherit" decorative />
                {content.multiHeadcountNote}
              </span>
            )}
          </span>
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
      key: 'created',
      header: content.columns.created,
      render: (row) =>
        cell(
          row,
          <span className={styles.date}>
            <Icon name="task-daily-01" size="sm" tone="inherit" decorative />
            {formatDate(row.createdAt, locale)}
          </span>
        ),
    },
  ];

  // A denial is not a load failure: `P-190`'s gate answers 403 with the
  // feature it wanted, and telling someone their system broke sends them
  // to the wrong person for help.
  const failure = describeLoadFailure(error, locale, {
    title: content.errors.loadTitle,
    body: content.errors.loadBody,
  });

  const hasRows = error == null && requests != null && rows.length > 0;
  // AS-Empty — a loaded, empty list hands its one action to the empty state.
  const isEmpty = error == null && requests != null && rows.length === 0;

  const createIcon = <Icon name="add-01" size="sm" tone="inherit" decorative />;

  return (
    <WorkspacePage labelledBy="eh-assignments-title">
      <PageHead
        tone="brand"
        titleId="eh-assignments-title"
        title={content.listTitle}
        lead={content.listDescription}
        actions={
          isEmpty ? undefined : (
            <Button
              variant="primary"
              size="md"
              onColor
              href={expertHubPaths.internalAssignmentNew}
              iconStart={createIcon}
            >
              {content.create}
            </Button>
          )
        }
      />

      <Panel flush={hasRows} label={content.resultsLabel}>
        {error != null ? (
          <ErrorState
            title={failure.title}
            description={failure.body}
            onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
            retryLabel={content.errors.retry}
          />
        ) : requests == null ? (
          <Loading variant="skeleton" lines={4} label={content.resultsLabel} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Icon name="add-circle" size="featured" tone="primary" decorative />}
            title={content.empty.title}
            description={content.empty.body}
            action={
              <Button
                variant="primary"
                size="md"
                href={expertHubPaths.internalAssignmentNew}
                iconStart={createIcon}
              >
                {content.create}
              </Button>
            }
          />
        ) : (
          <Table
            columns={columns}
            rows={rows}
            getRowId={(row) => row.requestId}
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
