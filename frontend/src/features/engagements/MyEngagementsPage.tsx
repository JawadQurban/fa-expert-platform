import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Card, EmptyState, Loading, Table, Tabs } from '@ds/composite';
import type { TabItem, TableColumn } from '@ds/composite';
import { Button, Icon, Tag, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../app/router/paths';
import { getEngagementService } from './engagementService';
import { getEngagementsContent } from './engagements.content';
import {
  ENGAGEMENT_STATUS_TAG,
  engagementStatusLabel,
  isActive,
} from '../../contracts/engagementStatus';
import { formatDate, formatNumber } from '../../shared/formatting';
import type { AssignmentOfferDto, MyEngagementDto, OfferResponse } from './offer.types';
import { OfferCard } from './components/OfferCard';
import { EngagementCard } from './components/EngagementCard';
import styles from './MyEngagementsPage.module.css';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { PageHead } from '../../shared/workspace/PageHead';
import { IconTile } from '../../shared/workspace/IconTile';

/**
 * EH-TP-07 — the trainer's side of **J-18**, at `/expert-hub/engagements`.
 *
 * Three tabs, in the order the journey puts them (P-395): the offers waiting on
 * this trainer (F2), **"My Engagements"** (F3/AC-2 — the journey names the
 * section, so the page does too), and the past ones (J-21/F5/AC-2) as a table.
 *
 * Things the page deliberately cannot do:
 *
 * - **It cannot send an offer**, because `EngagementService` has no such
 *   operation (F1/AC-1 makes sending automatic).
 * - **It cannot expire one.** The countdown is rendered from the server's SLA;
 *   an offer that lapsed while the page was open comes back `409`, and the page
 *   says so rather than pretending the answer landed.
 * - **It cannot decide whether the trainer may upload material.** F5/AC-3's rule
 *   arrives as `canUploadMaterial`, server-decided.
 */

type Phase = 'loading' | 'error' | 'ready';

type TabKey = 'offers' | 'confirmed' | 'past';

/** DOM ids for the tabs (the DS derives `-tab` / `-panel` from them). */
const TAB_IDS: Readonly<Record<TabKey, string>> = {
  offers: 'eh-engagements-offers',
  confirmed: 'eh-engagements-confirmed',
  past: 'eh-engagements-past',
};

export default function MyEngagementsPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getEngagementsContent(locale), [locale]);
  const service = getEngagementService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [offers, setOffers] = useState<readonly AssignmentOfferDto[]>([]);
  const [engagements, setEngagements] = useState<readonly MyEngagementDto[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<OfferResponse | null>(null);
  const [gone, setGone] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  /** The tab to open on; `null` until the first load decides it. */
  const [tab, setTab] = useState<TabKey | null>(null);
  /** Bumped to re-open `tab` after an answer, whatever tab the trainer was on. */
  const [tabEpoch, setTabEpoch] = useState(0);

  const loadedOnce = useRef(false);
  /** The heading to focus once an answer has landed, then cleared. */
  const justResponded = useRef<string | null>(null);

  useEffect(() => {
    document.title = content.documentTitle;
  }, [content.documentTitle]);

  useEffect(() => {
    let cancelled = false;
    /*
      Responding to an offer bumps `reloadKey`, so this effect runs on an action
      and not only on arrival. Showing the skeleton then replaced the whole page
      — including the `role="status"` outcome the trainer had just produced —
      for the length of the reload, then built it back.

      Focus still arrived: `justResponded` survives the loading phase, because
      the focus effect returns early rather than consuming the flag while
      `phase !== 'ready'`. What the blank cost was the outcome being visibly
      torn down and remounted at the moment of the answer.

      Only a first arrival has nothing to preserve.
    */
    if (!loadedOnce.current) {
      setPhase('loading');
    }
    void Promise.all([service.listMyOffers(), service.listMyEngagements()]).then(
      ([offersResult, engagementsResult]) => {
        if (cancelled) {
          return;
        }
        if (!offersResult.ok || !engagementsResult.ok) {
          setPhase('error');
          return;
        }
        setOffers(offersResult.value);
        setEngagements(engagementsResult.value);
        // First arrival: open where there is something — offers waiting win,
        // then live engagements; an empty page opens on the offers.
        setTab(
          (current) =>
            current ??
            (offersResult.value.length === 0 &&
            engagementsResult.value.some((engagement) => isActive(engagement.lifecycle))
              ? 'confirmed'
              : 'offers')
        );
        setPhase('ready');
      }
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => {
    if (phase !== 'ready') {
      return;
    }
    if (justResponded.current != null) {
      const target = justResponded.current;
      justResponded.current = null;
      document.getElementById(target)?.focus();
    } else if (!loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-engagements-title')?.focus();
    }
  }, [phase, engagements]);

  const respond = (offerId: string, response: OfferResponse) => {
    setBusy(true);
    setGone(false);
    setActionFailed(false);
    void service.respondToOffer(offerId, { response }).then((result) => {
      setBusy(false);
      if (result.ok) {
        // The trainer is taken to the tab the result landed in: an accepted
        // offer is now a confirmed engagement; a refused one leaves the offers.
        justResponded.current =
          response === 'accept' ? 'eh-engagements-heading' : 'eh-offers-heading';
        setTab(response === 'accept' ? 'confirmed' : 'offers');
        setTabEpoch((epoch) => epoch + 1);
        setEngagements(result.value);
        setOutcome(response);
        // The answered offer is gone and the slot may have advanced, so the
        // list is re-read rather than patched locally.
        setReloadKey((key) => key + 1);
      } else if (result.error.status === 409) {
        // F2/AC-3 — "The response window has closed." or "Already answered.":
        // it lapsed or was answered while this page was open. Nothing was lost;
        // the offer simply moved on, and saying so beats a generic failure.
        setGone(true);
        setReloadKey((key) => key + 1);
      } else {
        setActionFailed(true);
      }
    });
  };

  if (phase === 'loading') {
    return (
      <Section aria-label={content.title}>
        <Container>
          <Loading variant="skeleton" lines={6} label={content.title} />
        </Container>
      </Section>
    );
  }

  /* Redesign (`TR-Eng-*`): every state opens on the same brand hero. */
  const hero = (
    <PageHead
      tone="brand"
      titleId="eh-engagements-title"
      title={content.title}
      lead={content.intro}
    />
  );

  // TR-Eng-Error-v2 — the hero stays; the failure is a card under it.
  if (phase === 'error') {
    return (
      <Section aria-labelledby="eh-engagements-title">
        <Container>
          <div className={styles.page}>
            {hero}
            <PageLoadError
              inPage
              title={content.errors.loadTitle}
              body={content.errors.loadBody}
              onRetry={() => setReloadKey((key) => key + 1)}
              retryLabel={content.errors.retry}
            />
          </div>
        </Container>
      </Section>
    );
  }

  // J-21/F5/AC-2 — the move is a consequence of the server-derived status, not
  // of anything a person did. `isActive` is the central predicate, so the list
  // and the detail page cannot disagree about what "active" means.
  const active = engagements.filter((engagement) => isActive(engagement.lifecycle));
  const past = engagements.filter((engagement) => !isActive(engagement.lifecycle));

  const range = (engagement: MyEngagementDto) => {
    const from = engagement.details?.dateFrom;
    const to = engagement.details?.dateTo;
    const format = (iso: string) => formatDate(new Date(iso), locale, { dateStyle: 'medium' });
    if (from == null && to == null) {
      return '—';
    }
    return [from, to]
      .filter((value): value is string => value != null)
      .map(format)
      .join(' – ');
  };

  const pastColumns: Array<TableColumn<MyEngagementDto>> = [
    {
      key: 'programme',
      header: content.sections.pastTable.programme,
      render: (engagement) => (
        <span className={styles.programmeCell}>
          <IconTile icon="note-done" />
          <span className={styles.programmeText}>
            <Typography as="span" variant="text-md" weight="semibold">
              <bdi>
                {engagement.details?.programName ??
                  engagement.details?.reference ??
                  engagement.requestId}
              </bdi>
            </Typography>
            <Typography as="span" variant="text-sm" color="muted">
              <bdi>{`${engagement.details?.reference ?? engagement.requestId} — ${content.offers.slotLabel(engagement.slotNumber)}`}</bdi>
            </Typography>
          </span>
        </span>
      ),
    },
    {
      key: 'status',
      header: content.sections.pastTable.status,
      render: (engagement) => (
        <Tag variant={ENGAGEMENT_STATUS_TAG[engagement.lifecycle]} size="sm">
          {engagementStatusLabel(engagement.lifecycle, locale)}
        </Tag>
      ),
    },
    {
      key: 'schedule',
      header: content.sections.pastTable.schedule,
      render: range,
    },
    {
      key: 'action',
      header: content.sections.pastTable.action,
      render: (engagement) => (
        <Button
          variant="tertiary"
          size="sm"
          href={expertHubPaths.engagementDetail(engagement.engagementId)}
        >
          {content.engagements.followUpAction}
        </Button>
      ),
    },
  ];

  /** The tab's own intro: an icon-led heading and its line (`.v2-intro`). */
  const intro = (
    id: string,
    icon: IconName,
    heading: string,
    description: string,
    focusable = false
  ) => (
    <div className={styles.blockHead}>
      <IconTile icon={icon} />
      <div className={styles.blockText}>
        <Typography
          as="h2"
          id={id}
          variant="text-lg"
          weight="bold"
          tabIndex={focusable ? -1 : undefined}
          className={focusable ? styles.focusTarget : undefined}
        >
          {heading}
        </Typography>
        <Typography as="p" variant="text-sm" color="muted">
          {description}
        </Typography>
      </div>
    </div>
  );

  const tabLabel = (label: string, count: number) => (
    <span className={styles.tabLabel}>
      {label}
      <Tag variant="neutral" size="sm">
        {formatNumber(count, locale)}
      </Tag>
    </span>
  );

  const tabs: TabItem[] = [
    {
      id: TAB_IDS.offers,
      label: tabLabel(content.offers.heading, offers.length),
      icon: <Icon name="notification-01" size="sm" decorative />,
      content: (
        /* ── F2 — the offers awaiting an answer ─────────────────────────── */
        <section className={styles.block} aria-labelledby="eh-offers-heading">
          {intro(
            'eh-offers-heading',
            'notification-01',
            content.offers.heading,
            content.offers.description,
            true
          )}
          {offers.length === 0 ? (
            <Card effect="stroke" className={styles.emptyCard}>
              <EmptyState
                icon={<Icon name="note-01" size="featured" tone="neutral" decorative />}
                title={content.offers.emptyTitle}
                description={content.offers.emptyBody}
              />
            </Card>
          ) : (
            <ul className={styles.list}>
              {offers.map((offer, index) => (
                <li key={offer.offerId}>
                  <OfferCard
                    offer={offer}
                    content={content}
                    locale={locale}
                    busy={busy}
                    onRespond={respond}
                    position={index + 1}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ),
    },
    {
      id: TAB_IDS.confirmed,
      label: tabLabel(content.engagements.heading, active.length),
      icon: <Icon name="note-done" size="sm" decorative />,
      content: (
        /* ── F3/AC-2 — "My Engagements" ─────────────────────────────────── */
        <section className={styles.block} aria-labelledby="eh-engagements-heading">
          {intro(
            'eh-engagements-heading',
            'note-done',
            content.engagements.heading,
            content.engagements.description,
            true
          )}
          {active.length === 0 ? (
            <Card effect="stroke" className={styles.emptyCard}>
              <EmptyState
                icon={<Icon name="note-done" size="featured" tone="neutral" decorative />}
                title={content.engagements.emptyTitle}
                description={content.engagements.emptyBody}
              />
            </Card>
          ) : (
            <ul className={styles.list}>
              {active.map((engagement) => (
                <li key={engagement.engagementId}>
                  <EngagementCard engagement={engagement} content={content} locale={locale} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ),
    },
    {
      id: TAB_IDS.past,
      label: tabLabel(content.engagements.pastHeading, past.length),
      icon: <Icon name="task-done-02" size="sm" decorative />,
      content: (
        /* ── J-21/F5/AC-2 — "Past engagements", as a table (P-395) ──────── */
        <section className={styles.block} aria-labelledby="eh-past-engagements-heading">
          {intro(
            'eh-past-engagements-heading',
            'task-done-02',
            content.engagements.pastHeading,
            content.engagements.pastDescription
          )}
          {past.length === 0 ? (
            <Card effect="stroke" className={styles.emptyCard}>
              <EmptyState
                icon={<Icon name="note-01" size="featured" tone="neutral" decorative />}
                title={content.engagements.pastEmptyTitle}
                description={content.engagements.pastEmptyBody}
              />
            </Card>
          ) : (
            <Card effect="stroke" className={styles.tableCard}>
              <Table
                columns={pastColumns}
                rows={[...past]}
                getRowId={(engagement) => engagement.engagementId}
                caption={content.sections.pastTable.caption}
                captionHidden
              />
            </Card>
          )}
        </section>
      ),
    },
  ];

  /*
   * P-395 — offers / confirmed / past as DS `Tabs` with counts (the pill look
   * waits for DS gap G4), past engagements as a DS `Table`. The tabs are keyed
   * by `tab`, so answering an offer can bring the trainer to the tab the result
   * landed in; the outcome alerts stay above the tabs, seen from any of them.
   */
  return (
    <Section aria-labelledby="eh-engagements-title">
      <Container>
        <div className={styles.page}>
          {hero}

          {outcome != null && (
            <Alert
              tone={outcome === 'accept' ? 'success' : 'info'}
              role="status"
              title={
                outcome === 'accept' ? content.offers.acceptedTitle : content.offers.rejectedTitle
              }
            >
              {outcome === 'accept' ? content.offers.acceptedBody : content.offers.rejectedBody}
            </Alert>
          )}
          {gone && (
            <Alert tone="warning" role="alert" title={content.offers.goneTitle}>
              {content.offers.goneBody}
            </Alert>
          )}
          {actionFailed && (
            <Alert tone="error" role="alert">
              {content.errors.actionFailed}
            </Alert>
          )}

          <Tabs
            key={tabEpoch}
            items={tabs}
            defaultActiveId={TAB_IDS[tab ?? 'offers']}
            label={content.sections.tabsLabel}
          />
        </div>
      </Container>
    </Section>
  );
}
