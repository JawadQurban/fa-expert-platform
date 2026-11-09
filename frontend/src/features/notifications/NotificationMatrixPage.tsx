import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Loading } from '@ds/composite';
import { Button, Checkbox, Icon, Select, Switch, Tag, Typography } from '@ds/primitives';
import { useLocale } from '@i18n/LocaleProvider';
import { getNotificationService } from './notificationService';
import { getNotificationsContent } from './notifications.content';
import { getAccessContent } from '../access/access.content';
import { NotificationsAreaNav } from './NotificationsAreaNav';
import {
  AUDIENCE_CODES,
  rowFor,
  validateRouting,
  type AudienceCode,
  type NotificationMatrixDto,
  type RoutingValidationCode,
} from './notification.types';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { NoteList } from '../../shared/workspace/NoteList';
import { IconTile } from '../../shared/workspace/IconTile';
import { expertHubPaths } from '../../app/router/paths';
import styles from './NotificationsPage.module.css';

/**
 * EH-INT-12 — the central notification matrix (**CAP-07 / `F-0702`**), at
 * `/expert-hub/internal/notifications/matrix`.
 *
 * `US-0702`: "manage a matrix binding every event from any capability to its
 * template and its target audience, so who is notified of what is set centrally."
 *
 * Four things the page states rather than leaves to be inferred:
 *
 * - **The routing is a draft.** `DM-GAP-08` has not arrived, so every event
 *   starts unrouted *deliberately*.
 * - **There is no channel choice**, because `BR-0702` fires email and
 *   in-platform together. An administrator hunting for the toggle is told why.
 * - **The event list is not editable here.** `BR-0703` — capabilities raise
 *   their own events; this screen decides recipient and template.
 * - **A draft template cannot be routed to** (`BR-0701`). The picker lists
 *   every template with its status (P-395, as designed), so a draft is visible
 *   and refused on save with `templateNotApproved` — by the screen first, and
 *   by the server, which answers 400 for a draft whatever the screen does.
 *
 * Beside each event sits the **journey's own wording** about who is notified.
 * That is evidence, not routing: it is why the event exists, and it lets the
 * System Administrator route it without opening ten journey documents.
 */

type Phase = 'loading' | 'error' | 'ready';

interface RoutingDraft {
  readonly templateId: string;
  readonly audience: readonly AudienceCode[];
}

export default function NotificationMatrixPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getNotificationsContent(locale), [locale]);
  const copy = content.matrix;
  // The capability is named, with its code beside the name (P-395 reverses
  // `P-205`) — the same names as the permission matrix and the deadline console.
  const capabilityNames = getAccessContent(locale).matrix.capabilityNames;
  const service = getNotificationService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<ExpertHubApiError | null>(null);
  const [matrix, setMatrix] = useState<NotificationMatrixDto | null>(null);
  const [capability, setCapability] = useState('');
  const [drafts, setDrafts] = useState<Readonly<Record<string, RoutingDraft>>>({});
  const [issues, setIssues] = useState<Readonly<Record<string, readonly RoutingValidationCode[]>>>(
    {}
  );
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    document.title = copy.documentTitle;
  }, [copy.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void service.getMatrix().then((result) => {
      if (cancelled) {
        return;
      }
      if (!result.ok) {
        setLoadError(result.error);
        setPhase('error');
        return;
      }
      setMatrix(result.value);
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
      document.getElementById('eh-notification-matrix-title')?.focus();
    }
  }, [phase]);

  if (phase === 'loading') {
    return (
      <WorkspacePage label={copy.title}>
        <Loading variant="skeleton" lines={6} label={copy.title} />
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

  // The page keeps its hero and its area tabs when the matrix cannot load
  // (ADM-NMatrix-Error), so the other screens of the area are one step away.
  const head = (
    <>
      <PageHead
        tone="brand"
        titleId="eh-notification-matrix-title"
        title={copy.title}
        lead={copy.intro}
      />
      <NotificationsAreaNav content={content} current="matrix" />
    </>
  );

  if (phase === 'error' || matrix == null) {
    return (
      <WorkspacePage labelledBy="eh-notification-matrix-title">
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

  const served = matrix;
  const approvedTemplates = served.templates.filter((template) => template.status === 'approved');
  const capabilities = [...new Set(served.events.map((event) => event.capabilityCode))];
  const activeCapability = capabilities.includes(capability) ? capability : (capabilities[0] ?? '');
  const visible = served.events.filter((event) => event.capabilityCode === activeCapability);
  const routedCount = served.rows.filter((row) => row.status === 'routed').length;

  const draftFor = (eventCode: string): RoutingDraft => {
    const existing = drafts[eventCode];
    if (existing != null) {
      return existing;
    }
    const row = rowFor(served.rows, eventCode);
    return row.status === 'routed'
      ? { templateId: row.templateId, audience: row.audience }
      : { templateId: '', audience: [] };
  };

  const setDraft = (eventCode: string, next: RoutingDraft) => {
    setDrafts((current) => ({ ...current, [eventCode]: next }));
  };

  const save = (eventCode: string) => {
    const draft = draftFor(eventCode);
    const found = validateRouting(draft, served.templates);
    setIssues((current) => ({ ...current, [eventCode]: found }));
    if (found.length > 0) {
      return;
    }
    setFailed(false);
    void service.routeEvent(eventCode, draft).then((result) => {
      if (result.ok) {
        setMatrix(result.value);
      } else {
        setFailed(true);
      }
    });
  };

  const toggleActive = (eventCode: string, isActive: boolean) => {
    setFailed(false);
    void service.setRowActive(eventCode, isActive).then((result) => {
      if (result.ok) {
        setMatrix(result.value);
      } else {
        setFailed(true);
      }
    });
  };

  return (
    <WorkspacePage labelledBy="eh-notification-matrix-title">
      {head}

      {/* `DM-GAP-08` — say it is a draft first, before anything else. */}
      {served.modelStatus === 'unapproved' && (
        <Alert tone="warning" surface="tinted" role="note" title={copy.unapprovedTitle}>
          {copy.unapprovedBody}
        </Alert>
      )}
      {/* `BR-0701` — with no approved template, nothing here can be routed;
          the way forward is the templates screen. */}
      {approvedTemplates.length === 0 && (
        <Alert
          tone="info"
          surface="tinted"
          role="note"
          title={copy.noTemplatesTitle}
          action={
            <Button
              variant="secondary"
              size="sm"
              href={expertHubPaths.internalNotificationTemplates}
            >
              {content.nav.templates}
            </Button>
          }
        >
          {copy.noTemplatesBody}
        </Alert>
      )}
      {failed && (
        <Alert tone="error" surface="tinted" role="alert">
          {content.errors.actionFailed}
        </Alert>
      )}

      {/* `BR-0702` and `BR-0703` — why two things a reader might look for are
          absent: a channel choice, and a way to add an event. */}
      <NoteList
        label={copy.notesLabel}
        notes={[
          { id: 'both-channels', icon: 'notification-02', text: copy.bothChannelsNote },
          { id: 'catalogue', icon: 'information-circle', text: copy.catalogueNote },
        ]}
      />

      <Panel>
        <div className={styles.capabilityBar}>
          <div className={styles.capabilityField}>
            <Select
              label={copy.capabilityLabel}
              value={activeCapability}
              onValueChange={setCapability}
              options={capabilities.map((code) => ({
                value: code,
                label: copy.capabilityOption(
                  code,
                  capabilityNames[code] ?? code,
                  served.events.filter((event) => event.capabilityCode === code).length
                ),
              }))}
            />
          </div>
          {/* The live count — announced politely, it changes with each route. */}
          <span role="status">
            <Tag
              variant="information"
              size="sm"
              iconStart={<Icon name="git-branch" size="sm" tone="inherit" decorative />}
            >
              {copy.routedCount(routedCount, served.events.length)}
            </Tag>
          </span>
        </div>
      </Panel>

      <ul className={styles.events}>
        {visible.map((event) => {
          const row = rowFor(served.rows, event.eventCode);
          const draft = draftFor(event.eventCode);
          const found = issues[event.eventCode] ?? [];
          const audienceMissing = found.includes('audience-required');
          const routedTemplate =
            row.status === 'routed'
              ? served.templates.find((template) => template.templateId === row.templateId)
              : undefined;
          const live = row.status === 'routed' && row.isActive;
          return (
            <li key={event.eventCode} className={styles.eventCard} data-live={live || undefined}>
              <div className={styles.eventHead}>
                <IconTile icon="notification-01" tone={live ? 'primary' : 'info'} />
                <span className={styles.eventName}>
                  <Typography as="h2" variant="text-md" weight="bold" className={styles.eventTitle}>
                    {locale === 'ar' ? event.nameAr : event.nameEn}
                  </Typography>
                  {/* The catalogue's code, beside the name (P-395 reverses P-205). */}
                  <Tag variant="neutral" size="xs">
                    <bdi>{event.eventCode}</bdi>
                  </Tag>
                </span>
                <span className={styles.rowStatus}>
                  {row.status === 'routed' ? (
                    <Tag
                      variant={row.isActive ? 'success' : 'warning'}
                      size="sm"
                      iconStart={
                        row.isActive ? (
                          <Icon name="task-done-01" size="sm" tone="inherit" decorative />
                        ) : undefined
                      }
                    >
                      {copy.routedTo(routedTemplate?.code ?? row.templateId)}
                    </Tag>
                  ) : (
                    <Tag variant="neutral" size="sm">
                      {copy.unrouted}
                    </Tag>
                  )}
                </span>
              </div>

              <div className={styles.eventBody}>
                {/* Evidence, deliberately separated from the decision. */}
                <div className={styles.eventEvidence}>
                  <Typography as="span" variant="text-xs" weight="semibold" color="muted">
                    {copy.evidenceLabel}
                  </Typography>
                  <Typography as="p" variant="text-sm">
                    <bdi>{locale === 'ar' ? event.journeyAudienceAr : event.journeyAudienceEn}</bdi>
                  </Typography>
                  <Typography as="span" variant="text-xs" color="muted" className={styles.source}>
                    <bdi>{event.source}</bdi>
                  </Typography>
                </div>

                <div className={styles.eventConfig}>
                  <div className={styles.templateField}>
                    <Select
                      label={copy.templateLabel(event.eventCode)}
                      // `BR-0701` — every template is listed with its status
                      // (P-395); a draft is refused on save, never routed.
                      options={served.templates.map((template) => ({
                        value: template.templateId,
                        label: copy.templateOption(
                          template.code,
                          content.templates.statuses[template.status]
                        ),
                      }))}
                      value={draft.templateId}
                      onValueChange={(value) =>
                        setDraft(event.eventCode, { ...draft, templateId: value })
                      }
                      disabled={served.templates.length === 0}
                      errorText={
                        found.includes('template-required')
                          ? content.errors.templateRequired
                          : found.includes('template-not-approved')
                            ? content.errors.templateNotApproved
                            : undefined
                      }
                    />
                  </div>

                  <fieldset
                    className={styles.audience}
                    data-invalid={audienceMissing || undefined}
                    aria-describedby={
                      audienceMissing ? `${event.eventCode}-audience-error` : undefined
                    }
                  >
                    {/* The visible word, and the full name for a screen reader. */}
                    <legend className={styles.audienceLegend}>
                      <span aria-hidden="true">{copy.audienceHeading}</span>
                      <span className="fads-visually-hidden">
                        {copy.audienceLegend(event.eventCode)}
                      </span>
                    </legend>
                    <div className={styles.audienceGrid}>
                      {AUDIENCE_CODES.map((code) => (
                        <Checkbox
                          key={code}
                          label={content.audiences[code]}
                          checked={draft.audience.includes(code)}
                          onChange={(changeEvent) =>
                            setDraft(event.eventCode, {
                              ...draft,
                              audience: changeEvent.target.checked
                                ? [...draft.audience, code]
                                : draft.audience.filter((entry) => entry !== code),
                            })
                          }
                        />
                      ))}
                    </div>
                  </fieldset>
                  {audienceMissing && (
                    <p
                      id={`${event.eventCode}-audience-error`}
                      className={styles.groupError}
                      role="alert"
                    >
                      {content.errors.audienceRequired}
                    </p>
                  )}

                  <div className={styles.eventFoot}>
                    {/* Only a routed row can be paused — an unrouted one has
                        nothing to pause, which is what the union says. */}
                    {row.status === 'routed' && (
                      <Switch
                        label={copy.activeLabel(event.eventCode)}
                        checked={row.isActive}
                        onCheckedChange={(checked) => toggleActive(event.eventCode, checked)}
                      />
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      className={styles.footEnd}
                      onClick={() => save(event.eventCode)}
                    >
                      {copy.save}
                    </Button>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </WorkspacePage>
  );
}
