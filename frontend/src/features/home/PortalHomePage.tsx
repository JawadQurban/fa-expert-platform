import { useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState, Loading } from '@ds/composite';
import { Button, Icon, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import type { Locale } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import { useExpertHubAuth } from '../../app/auth/AuthProvider';
import { getHomeService } from './homeService';
import { getHomeContent } from './home.content';
import type { HomeContent } from './home.content';
import type { PortalHomeDto } from './home.types';
import { HomeMetricCard } from './components/HomeMetricCard';
import { RatingSummary } from './components/RatingSummary';
import { NotificationsPreview } from './components/NotificationsPreview';
import { CompleteProfilePrompt } from './components/CompleteProfilePrompt';
import { TodoList } from './components/TodoList';
import styles from './PortalHomePage.module.css';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { PageHead } from '../../shared/workspace/PageHead';
import type { PageHeadStat } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { formatDate, formatNumber } from '../../shared/formatting';

/**
 * EH-TP-01 — Portal Home (`/expert-hub/home`, trainer). A read-only, **own-scope**
 * (`BR-0902`) personal overview: derived application metrics + the calculated
 * overall rating (P-06) + quick links + a notifications preview (P-09). Consumes
 * **only** `homeService` (mock now, Expert Hub summary API later). No writes.
 *
 * Redesign (`TR-Home-v2`): the brand page hero carries the greeting, the
 * in-progress line and a status strip (classification · rating · directory
 * visibility). Under it a two-column grid — the stats and the notifications in
 * the main column, the next interview and the rating at the side — and the
 * quick links as a full-width tile card last.
 *
 * The «بانتظارك» to-do list (P-395) leads the main column: offers, an agreement
 * awaiting the trainer's decision, interview times to pick, material to upload
 * and a draft to finish, each from `PortalHomeDto.todos` — the server reads them
 * under the same ownership as the pages they link to. An empty home shows the
 * empty state alone, without the quick links (P-395).
 *
 * Role note: the spec role-resolves `/expert-hub` (trainer → this, staff →
 * EH-INT-01); implemented at `/expert-hub/home` behind the trainer guard for now
 * — the same-URL render is a later routing reconciliation (`05` §0.3).
 */
function formatCount(value: number, locale: Locale): string {
  return formatNumber(value, locale);
}

const TITLE_ID = 'eh-home-title';

/** The hero's status strip — what a trainer opens this page to check. */
function statusStrip(home: PortalHomeDto, content: HomeContent): PageHeadStat[] {
  const rated = home.ratingState === 'calculated';
  return [
    {
      id: 'classification',
      icon: 'task-done-02',
      label: content.band.classification,
      /*
        ⚠️ A classification is shown ONLY to a trainer. Everybody else is named
        by the role they actually hold. Telling a person their standing with a
        government body is something it is not was the bug this replaced — the
        page used to greet anyone without a trainer file as «مدرب معتمد».
      */
      value:
        home.classification == null
          ? content.individualStanding
          : content.classifications[home.classification],
    },
    {
      id: 'rating',
      icon: 'give-star',
      label: content.band.rating,
      value:
        rated && home.overallRating != null
          ? content.rating.outOf(home.overallRating)
          : content.band.notRated,
    },
    {
      id: 'visibility',
      icon: 'discover-circle',
      label: content.visibility.heading,
      value: (
        <>
          {home.visibilityConsent ? content.visibility.on : content.visibility.off}
          {' · '}
          <a href={expertHubPaths.profile}>{content.visibility.manage}</a>
        </>
      ),
    },
  ];
}

export default function PortalHomePage() {
  const { locale } = useLocale();
  const content = useMemo(() => getHomeContent(locale), [locale]);
  const service = getHomeService();
  const { session } = useExpertHubAuth();

  const [home, setHome] = useState<PortalHomeDto | null>(null);
  const [phase, setPhase] = useState<'loading' | 'error' | 'session' | 'ready'>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    void service.getPortalHome().then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setHome(result.value);
        setPhase('ready');
      } else if (result.error.status === 401) {
        setPhase('session');
      } else {
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById(TITLE_ID)?.focus();
    }
  }, [phase]);

  const shortcuts = [
    {
      id: 'applications',
      icon: 'note-01' as IconName,
      title: content.shortcuts.applicationsTitle,
      desc: content.shortcuts.applicationsDesc,
      href: expertHubPaths.applications,
    },
    {
      id: 'new',
      icon: 'add-circle' as IconName,
      title: content.shortcuts.newApplicationTitle,
      desc: content.shortcuts.newApplicationDesc,
      href: expertHubPaths.applicationsNew,
    },
    {
      id: 'profile',
      icon: 'note-edit' as IconName,
      title: content.shortcuts.profileTitle,
      desc: content.shortcuts.profileDesc,
      href: expertHubPaths.profile,
    },
    {
      // J-18/F3/AC-2 — the confirmed engagement is meant to be reachable from
      // the dashboard, so the dashboard carries the way in.
      id: 'engagements',
      icon: 'note-done' as IconName,
      title: content.shortcuts.engagementsTitle,
      desc: content.shortcuts.engagementsDesc,
      href: expertHubPaths.engagements,
    },
    {
      id: 'directory',
      icon: 'co-present' as IconName,
      title: content.shortcuts.directoryTitle,
      desc: content.shortcuts.directoryDesc,
      href: expertHubPaths.directory,
    },
  ];

  /* Quick links — a full-width tile card (`.v2-tiles.is-wide`). */
  const renderShortcuts = () => (
    <Panel title={content.shortcuts.heading} titleId="eh-home-shortcuts" headingLevel={2}>
      <ul className={styles.shortcutGrid}>
        {shortcuts.map((link) => (
          <li key={link.id} className={styles.shortcutItem}>
            <a className={styles.shortcutCard} href={link.href}>
              <span className={styles.shortcutIcon} aria-hidden="true">
                <Icon name={link.icon} size="sm" tone="inherit" decorative />
              </span>
              <span className={styles.shortcutTitle}>{link.title}</span>
              <span className={styles.shortcutDesc}>{link.desc}</span>
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  );

  if (phase === 'loading') {
    return (
      <Section aria-label={content.eyebrow}>
        <Container>
          <Loading variant="skeleton" lines={8} label={content.eyebrow} />
        </Container>
      </Section>
    );
  }

  if (phase !== 'ready' || home == null) {
    const copy =
      phase === 'session'
        ? { title: content.errors.sessionTitle, body: content.errors.sessionBody }
        : { title: content.errors.loadTitle, body: content.errors.loadBody };
    /*
      TR-Home-v2-Error — the hero stays (eyebrow and greeting, the name from
      the session the person signed in with, no new fetch) and the failure is
      a card under it. With no session there is no name to greet.
    */
    if (session == null) {
      return (
        <PageLoadError
          title={copy.title}
          body={copy.body}
          onRetry={phase === 'error' ? () => setReloadKey((key) => key + 1) : undefined}
          retryLabel={content.errors.retry}
          size="prose"
        />
      );
    }
    return (
      <Section aria-labelledby={TITLE_ID}>
        <Container>
          <div className={styles.page}>
            <PageHead
              tone="brand"
              titleId={TITLE_ID}
              eyebrow={content.eyebrow}
              title={content.greeting(session.displayName)}
              lead={content.subtitle}
            />
            <PageLoadError
              inPage
              title={copy.title}
              body={copy.body}
              onRetry={phase === 'error' ? () => setReloadKey((key) => key + 1) : undefined}
              retryLabel={content.errors.retry}
            />
          </div>
        </Container>
      </Section>
    );
  }

  const metrics = [
    {
      id: 'total',
      icon: 'note-01' as IconName,
      value: home.applications.total,
      label: content.metrics.total,
    },
    {
      id: 'in-progress',
      icon: 'search-list-01' as IconName,
      value: home.applications.inProgress,
      label: content.metrics.inProgress,
    },
    {
      id: 'approved',
      icon: 'task-done-01' as IconName,
      value: home.applications.approved,
      label: content.metrics.approved,
    },
  ];

  /*
    BUG-057 (J-27) — one card per service the trainer delivers for the
    Academy, each with the count the server read. A zero is shown as a zero:
    «none yet» is a fact about the service, not a reason to hide its card.
    The glyphs are the ones the application's service picker uses.
  */
  const serviceCards = [
    {
      id: 'programs',
      icon: 'presentation-podium' as IconName,
      value: home.services.programs,
      label: content.services.programs,
    },
    {
      id: 'consultations',
      icon: 'co-present' as IconName,
      value: home.services.consultations,
      label: content.services.consultations,
    },
    {
      id: 'content-development',
      icon: 'note-edit' as IconName,
      value: home.services.contentDevelopment,
      label: content.services.contentDevelopment,
    },
    {
      id: 'question-writing',
      icon: 'task-edit-01' as IconName,
      value: home.services.questionWriting,
      label: content.services.questionWriting,
    },
  ];

  const interview = home.upcomingInterview;
  const todos = home.todos ?? [];

  return (
    <Section aria-labelledby={TITLE_ID}>
      {/*
        ⚠️ Only ever opens when the server says the data is owed (BUG-072):
        a trainer whose role came from the Academy, with no Expert Hub file
        and no submitted application. Everybody else gets nothing at all.
      */}
      <CompleteProfilePrompt
        required={home.profileCompletionRequired}
        userId={session?.userId ?? home.displayName}
      />

      <Container>
        <div className={styles.page}>
          <PageHead
            tone="brand"
            titleId={TITLE_ID}
            eyebrow={content.eyebrow}
            title={content.greeting(home.displayName)}
            lead={content.subtitle}
            stats={statusStrip(home, content)}
            statsLayout="status"
            summary={
              home.hasActivity ? (
                <>
                  {content.summaryLine(home.applications.inProgress)}{' '}
                  <a href={expertHubPaths.applications}>{content.primaryCta}</a>
                </>
              ) : undefined
            }
          />

          {home.hasActivity ? (
            <>
              <div className={styles.grid}>
                <div className={styles.mainColumn}>
                  {/* «بانتظارك» (P-395) — the server's list of moves owed; no
                      card at all when nothing is waiting. */}
                  {todos.length > 0 && (
                    <Panel title={content.todo.heading} titleId="eh-home-todo" flush>
                      <TodoList todos={todos} content={content} locale={locale} />
                    </Panel>
                  )}

                  <Panel label={content.metricsLabel} flush>
                    <ul className={styles.metrics} aria-label={content.metricsLabel}>
                      {metrics.map((metric) => (
                        <li key={metric.id} className={styles.metricItem}>
                          <HomeMetricCard
                            icon={metric.icon}
                            value={formatCount(metric.value, locale)}
                            label={metric.label}
                          />
                        </li>
                      ))}
                    </ul>
                  </Panel>

                  <Panel title={content.services.heading} titleId="eh-home-services" flush>
                    <ul className={styles.metrics} aria-labelledby="eh-home-services">
                      {serviceCards.map((card) => (
                        <li key={card.id} className={styles.metricItem}>
                          <HomeMetricCard
                            icon={card.icon}
                            value={formatCount(card.value, locale)}
                            label={card.label}
                          />
                        </li>
                      ))}
                    </ul>
                  </Panel>

                  <Panel
                    title={content.notifications.heading}
                    titleId="eh-home-notifications"
                    flush
                    actions={
                      <Button variant="tertiary" size="sm" href={expertHubPaths.notifications}>
                        {content.notifications.viewAll}
                      </Button>
                    }
                  >
                    <NotificationsPreview
                      notifications={home.notifications}
                      content={content}
                      locale={locale}
                    />
                  </Panel>
                </div>

                <div className={styles.sideColumn}>
                  {/* BUG-028 — the next interview, first: it is the one dated commitment. */}
                  {interview != null && (
                    <Panel
                      title={content.interview.heading}
                      titleId="eh-home-interview"
                      headingLevel={3}
                      actions={
                        /* Picking a time is the one thing the applicant must do,
                           so the card says it as the action. */
                        <Button
                          variant={
                            interview.state === 'awaiting-selection' ? 'secondary' : 'tertiary'
                          }
                          size="sm"
                          href={expertHubPaths.applicationDetail(interview.applicationId)}
                        >
                          {interview.state === 'awaiting-selection'
                            ? content.interview.choose
                            : content.interview.open}
                        </Button>
                      }
                    >
                      <div className={styles.next}>
                        {interview.startsAt != null && (
                          <span className={styles.dateTile} aria-hidden="true">
                            <span className={styles.dateDay}>
                              {formatDate(interview.startsAt, locale, { day: 'numeric' })}
                            </span>
                            <span className={styles.dateMonth}>
                              {formatDate(interview.startsAt, locale, { month: 'long' })}
                            </span>
                          </span>
                        )}
                        <div className={styles.nextText}>
                          <Typography as="p" variant="text-md" weight="semibold">
                            <bdi>{content.interview.reference(interview.reference)}</bdi>
                          </Typography>
                          {interview.startsAt != null ? (
                            <Typography as="p" variant="text-sm" color="muted">
                              <time dateTime={interview.startsAt}>
                                {formatDate(interview.startsAt, locale, {
                                  dateStyle: 'full',
                                  timeStyle: 'short',
                                })}
                              </time>
                            </Typography>
                          ) : (
                            <Typography as="p" variant="text-sm">
                              {interview.state === 'awaiting-selection'
                                ? content.interview.awaitingSelection
                                : content.interview.reschedulePending}
                            </Typography>
                          )}
                          {interview.state === 'in-progress' && (
                            <Typography as="p" variant="text-sm" weight="bold">
                              {content.interview.inProgress}
                            </Typography>
                          )}
                          {interview.ticketNumber != null && (
                            <Typography as="p" variant="text-sm" color="muted">
                              <bdi>{content.interview.ticket(interview.ticketNumber)}</bdi>
                            </Typography>
                          )}
                        </div>
                      </div>
                    </Panel>
                  )}

                  <Panel title={content.rating.heading} titleId="eh-home-rating" headingLevel={3}>
                    <RatingSummary home={home} content={content} locale={locale} />
                  </Panel>
                </div>
              </div>

              {renderShortcuts()}
            </>
          ) : (
            /* TR-Home-v2-Empty (P-395) — the empty state alone: its one action
               is the way forward, and the quick links no longer sit under it. */
            <Panel label={content.empty.title}>
              <EmptyState
                icon={<Icon name="note-add" size="featured" tone="primary" decorative />}
                title={content.empty.title}
                description={content.empty.body}
                action={
                  <Button variant="primary" size="md" href={expertHubPaths.applicationsNew}>
                    {content.empty.cta}
                  </Button>
                }
              />
            </Panel>
          )}
        </div>
      </Container>
    </Section>
  );
}
