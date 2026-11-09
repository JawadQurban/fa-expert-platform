import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState, ErrorState, Loading, Table } from '@ds/composite';
import type { TableColumn } from '@ds/composite';
import { Avatar, Button, Icon, Switch, Tag, TextInput, Typography } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import { localized } from '../../shared/types/localizedText';
import { getEntitlementService } from './entitlementService';
import { getEntitlementsContent } from './entitlements.content';
import {
  DEFAULT_ENTITLEMENT_QUERY,
  hasActiveEntitlementQuery,
  isVisibleToTrainer,
  LINKAGE_STEPS,
  type LinkageStep,
  type EntitlementQuery,
  type StaffEntitlementDto,
} from './entitlement.types';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import styles from './EntitlementsPage.module.css';
import ownStyles from './InternalEntitlementsPage.module.css';
import { dateFormatter, numberFormatter } from '../../shared/formatting';

/**
 * EH-INT-17 — the staff entitlement register (**CAP-06 / `F-0602`**), at
 * `/expert-hub/internal/entitlements`.
 *
 * `US-0602` is a support screen, and its wording says so: staff want each
 * trainer's record "tied to their agreement and their programmes, so I can
 * answer their questions without going back to separate files". Everything here
 * serves the phone call.
 *
 * Which is why the **incompletely-linked records are the point, not an edge
 * case**. `BR-0603` hides them from the trainer, so "why can't I see my
 * payment?" is precisely the call this screen answers — the row shows the record
 * *and* names which hop of `BR-0602`'s chain is missing. A filter isolates them.
 *
 * Read-only throughout: `BR-0601` consumes every value from ERP, and the service
 * has no write operation for this page to reach.
 *
 * `P-395` (the redesign, owner's ruling): no ERP source note and no page-level
 * "hidden" alert. Each hidden record says it itself — «هذا السجل مخفي عن
 * المدرب», why, and what is missing — under its linkage chain. The design draws
 * that as a full-width sub-row; the DS `Table` has none (gap G13), so the note
 * sits in the linkage cell, the widest the table allows.
 */

type Phase = 'loading' | 'error' | 'ready';

/** The hops a record still lacks — none once its linkage is complete. */
function missingLinksOf(row: StaffEntitlementDto): readonly LinkageStep[] {
  return row.linkage === 'complete' ? [] : row.missingLinks;
}

export default function InternalEntitlementsPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getEntitlementsContent(locale), [locale]);
  const copy = content.internal;
  const service = getEntitlementService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<ExpertHubApiError | null>(null);
  const [rows, setRows] = useState<readonly StaffEntitlementDto[]>([]);
  const [query, setQuery] = useState<EntitlementQuery>(DEFAULT_ENTITLEMENT_QUERY);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    document.title = copy.documentTitle;
  }, [copy.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void service.listEntitlements(query).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setRows(result.value);
        setPhase('ready');
      } else {
        setLoadError(result.error);
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, reloadKey]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-internal-entitlements-title')?.focus();
    }
  }, [phase]);

  const money = numberFormatter(locale);
  const dates = dateFormatter(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  /** A hop of the chain not linked yet — «غير مربوط», quietly. */
  const notSet = <span className={styles.notSet}>{content.notLinkedYet}</span>;

  // Column order: who, what for, the two references, then the money and the chain.
  const columns: Array<TableColumn<StaffEntitlementDto>> = [
    {
      key: 'trainer',
      header: content.columns.trainer,
      render: (row) => (
        <span className={styles.who}>
          <Avatar name={row.trainerName} size="sm" decorative />
          <bdi>{row.trainerName}</bdi>
        </span>
      ),
    },
    {
      key: 'program',
      header: content.columns.program,
      render: (row) =>
        row.programName == null ? notSet : <bdi>{localized(row.programName, locale)}</bdi>,
    },
    {
      key: 'purchaseOrder',
      header: content.columns.purchaseOrder,
      render: (row) =>
        row.purchaseOrderNumber == null ? notSet : <bdi>{row.purchaseOrderNumber}</bdi>,
    },
    {
      key: 'agreement',
      header: content.columns.agreement,
      render: (row) =>
        row.agreementReference == null ? notSet : <bdi>{row.agreementReference}</bdi>,
    },
    {
      key: 'status',
      header: content.columns.status,
      render: (row) => (
        <Tag variant="neutral" size="sm">
          {localized(row.status.label, locale)}
        </Tag>
      ),
    },
    {
      key: 'amount',
      header: content.columns.amount,
      render: (row) => (
        <bdi className={styles.amount}>
          {content.amountValue(money.format(row.amount.value), row.amount.currency)}
        </bdi>
      ),
    },
    {
      key: 'date',
      header: content.columns.date,
      render: (row) =>
        row.disbursementDate == null ? (
          <span className={styles.notSet}>{content.noDate}</span>
        ) : (
          dates.format(new Date(row.disbursementDate))
        ),
    },
    {
      // `BR-0603` — the column that answers the support call: the chain
      // PO → agreement → programme, each hop linked or missing. The state is
      // carried by the glyph and by text, never by the tint alone.
      key: 'linkage',
      header: content.columns.linkage,
      render: (row) => (
        <>
          <span className={styles.chain}>
            {LINKAGE_STEPS.map((step, index) => {
              const missing = missingLinksOf(row).includes(step);
              return (
                <Fragment key={step}>
                  {index > 0 && (
                    // Points along the reading direction (decorative).
                    <span className={styles.chainSeparator} aria-hidden="true">
                      {locale === 'ar' ? '←' : '→'}
                    </span>
                  )}
                  <span className={styles.chainStep} data-state={missing ? 'missing' : 'ok'}>
                    <Icon
                      name={missing ? 'cancel-circle' : 'task-done-01'}
                      size="sm"
                      tone="inherit"
                      decorative
                    />
                    {missing && (
                      <span className="fads-visually-hidden">{`${copy.missingLabel}: `}</span>
                    )}
                    {content.linkageSteps[step]}
                  </span>
                </Fragment>
              );
            })}
          </span>
          {/* `BR-0603` — said on the record itself, where the support call needs it. */}
          {!isVisibleToTrainer(row) && (
            <div className={ownStyles.hiddenNote}>
              <Typography as="p" variant="text-xs" weight="bold" className={ownStyles.hiddenTitle}>
                <Icon name="alert-circle" size="sm" tone="inherit" decorative />
                {copy.hiddenTitle}
              </Typography>
              <Typography as="p" variant="text-xs" color="muted">
                {copy.hiddenBody}
              </Typography>
              <Typography
                as="p"
                variant="text-xs"
                weight="semibold"
                className={ownStyles.hiddenMissing}
              >
                {`${copy.missingLabel}: ${missingLinksOf(row)
                  .map((step) => content.linkageSteps[step])
                  .join(locale === 'ar' ? '، ' : ', ')}`}
              </Typography>
            </div>
          )}
        </>
      ),
    },
  ];

  const hasRows = phase === 'ready' && rows.length > 0;

  // A denial is not a load failure: `P-190`'s gate answers 403 with the
  // feature it wanted, and telling someone their system broke sends them
  // to the wrong person for help.
  const failure = describeLoadFailure(loadError, locale, {
    title: content.errors.loadTitle,
    body: content.errors.loadBody,
  });

  return (
    <WorkspacePage labelledBy="eh-internal-entitlements-title">
      <PageHead
        tone="brand"
        titleId="eh-internal-entitlements-title"
        title={copy.title}
        lead={copy.intro}
      />

      <Panel
        flush={hasRows}
        toolbar={
          <div className={styles.toolbar}>
            <TextInput
              label={copy.searchLabel}
              type="search"
              placeholder={copy.searchPlaceholder}
              value={query.trainer}
              onChange={(event) => setQuery({ ...query, trainer: event.target.value })}
            />
            <Switch
              label={copy.onlyIncompleteLabel}
              checked={query.onlyIncomplete}
              onCheckedChange={(checked) => setQuery({ ...query, onlyIncomplete: checked })}
            />
            {hasActiveEntitlementQuery(query) && (
              <Button
                variant="tertiary"
                size="md"
                onClick={() => setQuery(DEFAULT_ENTITLEMENT_QUERY)}
              >
                {copy.clear}
              </Button>
            )}
            {/* The count, moved from the page head to the end of the toolbar. */}
            {hasRows && (
              <p className={styles.toolbarCount} role="status">
                {copy.resultsCount(rows.length)}
              </p>
            )}
          </div>
        }
      >
        {phase === 'loading' ? (
          <Loading variant="skeleton" lines={5} label={copy.resultsLabel} />
        ) : phase === 'error' ? (
          <ErrorState
            title={failure.title}
            description={failure.body}
            onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
            retryLabel={content.errors.retry}
          />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Icon name="search-remove" size="featured" tone="primary" decorative />}
            title={copy.emptyTitle}
            description={copy.emptyBody}
            action={
              hasActiveEntitlementQuery(query) ? (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setQuery(DEFAULT_ENTITLEMENT_QUERY)}
                >
                  {copy.clear}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table
            columns={columns}
            rows={[...rows]}
            getRowId={(row) => row.entitlementId}
            caption={copy.resultsLabel}
            captionHidden
            density="compact"
            alternatingRows
          />
        )}
      </Panel>
    </WorkspacePage>
  );
}
