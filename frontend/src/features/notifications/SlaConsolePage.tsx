import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Loading, Table } from '@ds/composite';
import type { TableColumn } from '@ds/composite';
import { Button, Icon, NumberInput, Select, Tag, TextInput, Typography } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import { getNotificationService } from './notificationService';
import { getNotificationsContent } from './notifications.content';
import { NotificationsAreaNav } from './NotificationsAreaNav';
import {
  SLA_UNITS,
  validateSla,
  type SlaInput,
  type SlaMatrixRowDto,
  type SlaUnit,
  type SlaValidationCode,
} from './notification.types';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { NoteList } from '../../shared/workspace/NoteList';
import styles from './NotificationsPage.module.css';
import { numberFormatter } from '../../shared/formatting';

/**
 * EH-INT-13 — the central deadline console (**CAP-07 / `F-0704`**), at
 * `/expert-hub/internal/sla`.
 *
 * `US-0704`: "a deadline-management screen gathering every deadline and reminder
 * used across the twelve capabilities, so I edit them from one place without
 * going back to each capability." `BR-0705` makes that exclusive: a deadline is
 * changed here or nowhere.
 *
 * ⚠️ `DM-GAP-10` is the deadline *durations*, and the honest answer is not an
 * empty table. Three deadlines are stated by approved journeys and the product
 * already runs them — shipping those blank would have discarded approved rules.
 * Three more are named by a journey that explicitly leaves the number open, and
 * they appear with **no duration**, which is the gap made visible rather than
 * described. Nothing is assumed in either direction.
 *
 * A row whose deadline lives on the record (J-12: the agreement's own expiry
 * date) configures only its reminders — there is no duration field to fill in,
 * because a fixed number there would have been invented.
 */

type Phase = 'loading' | 'error' | 'ready';

function parseOffsets(text: string): readonly number[] {
  return text
    .split(/[,،\s]+/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((part) => Number(part))
    .filter((value) => Number.isFinite(value));
}

export default function SlaConsolePage() {
  const { locale } = useLocale();
  const content = useMemo(() => getNotificationsContent(locale), [locale]);
  const copy = content.sla;
  const service = getNotificationService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<ExpertHubApiError | null>(null);
  const [rows, setRows] = useState<readonly SlaMatrixRowDto[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | undefined>(undefined);
  const [unit, setUnit] = useState<SlaUnit>('days');
  const [reminders, setReminders] = useState('');
  const [issues, setIssues] = useState<readonly SlaValidationCode[]>([]);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    document.title = copy.documentTitle;
  }, [copy.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void service.listSlaRows().then((result) => {
      if (cancelled) {
        return;
      }
      if (!result.ok) {
        setLoadError(result.error);
        setPhase('error');
        return;
      }
      setRows(result.value);
      setPhase('ready');
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-sla-title')?.focus();
    }
  }, [phase]);

  if (phase === 'loading') {
    return (
      <WorkspacePage label={copy.title}>
        <Loading variant="skeleton" lines={5} label={copy.title} />
      </WorkspacePage>
    );
  }

  // A denial is not a load failure: `P-190`'s gate answers 403 with the
  // feature it wanted, and telling someone their system broke sends them
  // to the wrong person for help.
  const failure = describeLoadFailure(loadError, locale, {
    title: content.errors.loadTitle,
    body: content.errors.loadBody,
  });

  // A load failure keeps the hero and the area tabs, like the other three
  // screens of the area (ADM-SLA, error state).
  const head = (
    <>
      <PageHead tone="brand" titleId="eh-sla-title" title={copy.title} lead={copy.intro} />
      <NotificationsAreaNav content={content} current="sla" />
    </>
  );

  if (phase === 'error') {
    return (
      <WorkspacePage labelledBy="eh-sla-title">
        {head}
        <PageLoadError
          inPage
          title={failure.title}
          body={failure.body}
          onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
          retryLabel={content.errors.retry}
        />
      </WorkspacePage>
    );
  }

  const numbers = numberFormatter(locale);
  const withDuration = rows.filter((row) => row.status !== 'undefined-duration').length;
  const nameOf = (row: SlaMatrixRowDto) => (locale === 'ar' ? row.nameAr : row.nameEn);
  const editingRow = rows.find((row) => row.slaId === editing);

  const openEditor = (row: SlaMatrixRowDto) => {
    setIssues([]);
    setEditing(row.slaId);
    setDuration(row.status === 'fixed' ? row.duration : undefined);
    setUnit(row.status === 'fixed' ? row.unit : 'days');
    setReminders(
      row.status === 'undefined-duration' ? '' : row.reminderOffsets.map(String).join(', ')
    );
  };

  const save = (row: SlaMatrixRowDto) => {
    const offsets = parseOffsets(reminders);
    // A record-derived deadline keeps its shape: it configures reminders only,
    // because the deadline itself is the record's date (J-12).
    const input: SlaInput =
      row.status === 'record-derived'
        ? { kind: 'reminders-only', reminderOffsets: offsets }
        : { kind: 'fixed', duration: duration ?? 0, unit, reminderOffsets: offsets };
    const found = validateSla(input);
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    setFailed(false);
    void service.setSla(row.slaId, input).then((result) => {
      if (!result.ok) {
        setFailed(true);
        return;
      }
      setRows(result.value);
      setEditing(null);
    });
  };

  const columns: TableColumn<SlaMatrixRowDto>[] = [
    {
      key: 'name',
      header: copy.columns.deadline,
      render: (row) => (
        <Typography as="span" variant="text-sm" weight="semibold">
          {nameOf(row)}
        </Typography>
      ),
    },
    {
      key: 'capability',
      header: copy.capabilityLabel,
      // The requirements document's code, as the design shows it (P-395
      // reverses `P-205`).
      render: (row) =>
        row.capabilityCode == null ? (
          <span className={styles.muted}>{copy.noCapability}</span>
        ) : (
          <Tag variant="neutral" size="xs">
            <bdi>{row.capabilityCode}</bdi>
          </Tag>
        ),
    },
    {
      key: 'source',
      header: copy.sourceLabel,
      render: (row) => <bdi className={styles.code}>{row.source}</bdi>,
    },
    {
      key: 'duration',
      header: copy.durationLabel,
      render: (row) =>
        row.status === 'undefined-duration' ? (
          <Tag variant="warning" size="sm">
            {copy.undefinedDuration}
          </Tag>
        ) : row.status === 'fixed' ? (
          <span className={styles.metaLine} data-tone="strong">
            <Icon name="dashboard-speed-01" size="sm" tone="primary" decorative />
            {copy.durationValue(row.duration, content.sla.units[row.unit])}
          </span>
        ) : (
          <span className={styles.muted}>{copy.recordDerived}</span>
        ),
    },
    {
      key: 'reminders',
      header: copy.columns.reminders,
      render: (row) =>
        row.status !== 'undefined-duration' && row.reminderOffsets.length > 0 ? (
          <span className={styles.metaLine} data-tone="strong">
            <Icon name="notification-snooze-01" size="sm" tone="primary" decorative />
            {copy.remindersValue(
              row.reminderOffsets.map((offset) => numbers.format(offset)).join('، ')
            )}
          </span>
        ) : (
          <span className={styles.muted}>{copy.noReminders}</span>
        ),
    },
    {
      key: 'onBreach',
      header: copy.onBreachLabel,
      render: (row) => <bdi>{locale === 'ar' ? row.onBreachAr : row.onBreachEn}</bdi>,
    },
    {
      key: 'action',
      header: copy.columns.action,
      // P-395 (reverses the `BR-0705` reading that every row is editable): a
      // deadline the journey left without a number has nothing to edit until
      // the number is decided, so its action cell stays empty, as designed.
      render: (row) =>
        row.status === 'undefined-duration' ? null : (
          <Button
            variant="secondary"
            size="sm"
            aria-label={copy.edit(nameOf(row))}
            onClick={() => openEditor(row)}
          >
            {copy.editShort}
          </Button>
        ),
    },
  ];

  return (
    <WorkspacePage labelledBy="eh-sla-title">
      {head}

      {failed && (
        <Alert tone="error" surface="tinted" role="alert">
          {content.errors.actionFailed}
        </Alert>
      )}

      <NoteList
        label={copy.notesLabel}
        notes={[
          /* `DM-GAP-10` — stated as a count, so the gap is a number not a mood. */
          {
            id: 'coverage',
            icon: 'alert-02',
            text: copy.coverageNote(withDuration, rows.length),
            warn: true,
          },
          /* `BR-0705` — why this screen is the only place a deadline changes. */
          { id: 'central', icon: 'information-circle', text: copy.centralNote },
        ]}
      />

      <div className={styles.split} data-open={editingRow != null || undefined}>
        <Panel flush>
          <Table
            columns={columns}
            rows={[...rows]}
            getRowId={(row) => row.slaId}
            caption={content.nav.sla}
            captionHidden
            density="compact"
          />
        </Panel>

        {editingRow != null && (
          <Panel
            title={copy.editorHeading(nameOf(editingRow))}
            titleId="eh-sla-editor"
            icon="dashboard-speed-01"
            footer={
              <div className={styles.actions}>
                <Button variant="primary" size="md" onClick={() => save(editingRow)}>
                  {copy.save}
                </Button>
                <Button variant="tertiary" size="md" onClick={() => setEditing(null)}>
                  {copy.cancel}
                </Button>
              </div>
            }
          >
            <div className={styles.editor}>
              {/* No duration field for a record-derived deadline: the record
                  carries the date, and only the reminders are set here. */}
              {editingRow.status === 'record-derived' ? (
                <p className={styles.metaLine}>
                  <Icon name="information-circle" size="sm" tone="inherit" decorative />
                  {copy.recordDerived}
                </p>
              ) : (
                <div className={styles.pair}>
                  <NumberInput
                    label={copy.durationLabel}
                    min={1}
                    value={duration}
                    onValueChange={setDuration}
                    errorText={
                      issues.includes('duration-positive')
                        ? content.errors.durationPositive
                        : undefined
                    }
                  />
                  <Select
                    label={copy.unitLabel}
                    value={unit}
                    onValueChange={(value) => setUnit(value as SlaUnit)}
                    options={SLA_UNITS.map((value) => ({
                      value,
                      label: content.sla.units[value],
                    }))}
                  />
                </div>
              )}
              <TextInput
                label={copy.remindersLabel}
                helperText={copy.remindersHelp}
                value={reminders}
                onChange={(event) => setReminders(event.target.value)}
                errorText={
                  issues.includes('reminder-positive')
                    ? content.errors.reminderPositive
                    : issues.includes('reminder-within-duration')
                      ? content.errors.reminderWithinDuration
                      : undefined
                }
              />
            </div>
          </Panel>
        )}
      </div>
    </WorkspacePage>
  );
}
