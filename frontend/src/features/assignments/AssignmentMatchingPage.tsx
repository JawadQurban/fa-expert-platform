import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading } from '@ds/composite';
import { Avatar, Button, Checkbox, Icon, Link, Tag, TextInput, Tooltip } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../app/router/paths';
import { localized } from '../../shared/types/localizedText';
import type { AssignmentRequestDetailDto } from './assignment.types';
import {
  candidatesGoingForward,
  isFullRejection,
  poolSizeFor,
  validatePool,
  validatePoolDecision,
  type CandidateDecision,
  type CandidatePoolDto,
  type ManualSearchResultDto,
  type MatchCandidateDto,
  type MatchingRunDto,
  type MatchingViewerDto,
  type PoolValidationCode,
  type RequestedNomineeDto,
} from './matching.types';
import { SlotTrackingPanel } from '../engagements/components/SlotTrackingPanel';
import { RequestDetailsPanel } from './RequestDetailsPanel';
import { ProspectiveTrainersPanel } from './ProspectiveTrainersPanel';
import { RankAnnouncer, RankMoveControls } from './RankMoveControls';
import { RANK_ROW_ATTRIBUTE, useRankOrder } from './rankOrder';
import { getAssignmentService } from './assignmentService';
import { getAssignmentsContent } from './assignments.content';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { describeLoadFailure } from '../../shared/errors/loadFailure';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { IconTile } from '../../shared/workspace/IconTile';
import { Panel } from '../../shared/workspace/Panel';
import styles from './AssignmentMatchingPage.module.css';
import { formatNumber } from '../../shared/formatting';

/**
 * EH-INT-09 matching workspace — **journey J-17**.
 *
 * The page has two halves because J-17 has two actors, and which half you see is
 * **server-decided** (`viewer`, P-J9): Trainer Management staff build the pool
 * (F1–F3), the requesting party decides on it (F4). J-26 has no document, so
 * nothing here reads a role.
 *
 * The journey's rules that shape this page rather than merely sit behind it:
 *
 * - **F1/AC-2 — an exclusion is not a low rank.** Excluded candidates render in
 *   a separate list *with their reasons*, never mixed into the ranking. Staff
 *   need to see why someone they expected is absent; hiding them entirely would
 *   look like the engine missed them.
 * - **F1/AC-3 — the weighted breakdown is shown.** A ranked list with no visible
 *   reason for the order is a black box, and the weights are unapproved
 *   (`DM-GAP-05`) — so the page names the model version too.
 * - **F2/AC-2 — exactly three per slot.** The send action stays disabled until
 *   the selection is that size, and the count is always visible.
 * - **F3/AC-1 — one batch.** There is one send action for the whole pool and no
 *   per-candidate send anywhere.
 * - **F4/AC-1 — a decision per candidate**, never one verdict on the pool. There
 *   is deliberately no "approve all" control.
 *
 * Laid out as the redesign's matching workspace (AS-Match-*, AS-Pool-*):
 * a brand record hero states the request and the pool arithmetic; the request
 * details collapse under it; one ranked card carries the manual search in its
 * head; and a sticky bar at the foot holds the selection — named and
 * removable (BUG-039) — and the one send action. The requesting party's
 * decision has the same bar, with its progress and the one submit.
 */

type Phase = 'loading' | 'error' | 'not-found' | 'ready';

export default function AssignmentMatchingPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getAssignmentsContent(locale), [locale]);
  const copy = content.matching;
  const { requestId } = useParams();
  const service = getAssignmentService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<ExpertHubApiError | null>(null);
  const [request, setRequest] = useState<AssignmentRequestDetailDto | null>(null);
  const [pool, setPool] = useState<CandidatePoolDto | null>(null);
  const [viewer, setViewer] = useState<MatchingViewerDto | null>(null);
  /** UAT `BUG-081` — the people the centre or client named, for staff review. */
  const [requested, setRequested] = useState<readonly RequestedNomineeDto[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  /** Has a load ever succeeded? Gates the skeleton — see the load effect. */
  const loadedOnce = useRef(false);
  /** Has the title taken focus on arrival yet? */
  const titleFocused = useRef(false);
  /** Did the last reload follow a decision, rather than an arrival? */
  const justDecided = useRef(false);

  const [run, setRun] = useState<MatchingRunDto | null>(null);
  const [running, setRunning] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [manualResults, setManualResults] = useState<ManualSearchResultDto | null>(null);
  /** The latest manual search sent; earlier answers are stale. */
  const searchSequence = useRef(0);
  /**
   * UAT `BUG-039` — every candidate the page has shown, by id. A trainer picked
   * from one search stays named in the selection after the next search
   * replaces the results, instead of becoming an invisible tick in the count.
   */
  const [known, setKnown] = useState<Readonly<Record<string, { name: string }>>>({});
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [decisions, setDecisions] = useState<Record<string, CandidateDecision>>({});
  /** F4/AC-2 — the rows' order is the preference order (drag-to-rank, P-395). */
  const rankOrder = useRankOrder(pool?.members.map((member) => member.trainerId) ?? []);
  const [issues, setIssues] = useState<readonly PoolValidationCode[]>([]);
  const [busy, setBusy] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    /*
      Deciding bumps `reloadKey`, so this effect also runs on an action — not
      only on arrival. Showing the skeleton then tore down the whole workspace
      the reader was standing in and rebuilt it, which blanked the page right
      after they nominated and threw their focus to `<body>`. Only a first
      arrival has nothing to preserve, so only a first arrival shows it.
    */
    if (!loadedOnce.current) {
      setPhase('loading');
    }
    if (requestId == null) {
      setPhase('not-found');
      return;
    }
    void Promise.all([service.getRequest(requestId), service.getMatching(requestId)]).then(
      ([requestResult, matchingResult]) => {
        if (cancelled) {
          return;
        }
        if (!requestResult.ok || !matchingResult.ok) {
          setLoadError(
            !requestResult.ok
              ? requestResult.error
              : !matchingResult.ok
                ? matchingResult.error
                : null
          );
          setPhase(requestResult.ok ? 'error' : 'not-found');
          return;
        }
        setRequest(requestResult.value);
        setPool(matchingResult.value.pool);
        setViewer(matchingResult.value.viewer);
        const named = matchingResult.value.requestedNominees ?? [];
        setRequested(named);
        // UAT `BUG-081` — on arrival, the centre's choice starts in the
        // selection, for staff to review and keep or remove. A rule they fail
        // travels with them as an override (`P-388`); a double booking cannot
        // be sent at all, so that person is listed but not pre-selected.
        if (
          !loadedOnce.current &&
          named.length > 0 &&
          matchingResult.value.pool.status === 'not-built' &&
          matchingResult.value.viewer.canMatch
        ) {
          setSelected(
            named
              .filter((nominee) => !nominee.reasons.includes('schedule-conflict'))
              .map((nominee) => nominee.trainerId)
          );
          remember(named);
        }
        loadedOnce.current = true;
        setPhase('ready');
      }
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId, reloadKey]);

  useEffect(() => {
    if (request != null) {
      document.title = copy.documentTitle(request.reference);
    }
  }, [request, copy]);

  /*
    The title takes focus **once, on arrival**. After a decision, focus goes to
    the outcome that decision produced — not back up to the page title, which
    is a move the reader never asked for and, from the bottom of a ~1340px
    page, one a keyboard user then has to undo by hand.

    Keyed on the outcome *appearing* (`pool.status`) rather than on a phase
    bounce: the skeleton no longer runs on an action-triggered reload, so
    `phase` may never leave `ready` for focus to hang off.
  */
  useEffect(() => {
    if (phase !== 'ready') {
      return;
    }
    if (justDecided.current && pool?.status === 'decided') {
      justDecided.current = false;
      document.getElementById('eh-decided-heading')?.focus();
    } else if (!titleFocused.current) {
      titleFocused.current = true;
      document.getElementById('eh-matching-title')?.focus();
    }
  }, [phase, pool?.status]);

  const runEngine = () => {
    if (requestId == null) {
      return;
    }
    setRunning(true);
    void service.runMatching(requestId).then((result) => {
      setRunning(false);
      if (result.ok) {
        setRun(result.value);
        remember(result.value.ranked);
      }
    });
  };

  const remember = (candidates: readonly { trainerId: string; name: string }[]) =>
    setKnown((current) => {
      const next = { ...current };
      for (const candidate of candidates) {
        next[candidate.trainerId] = candidate;
      }
      return next;
    });

  const searchManual = (query: string) => {
    setManualQuery(query);
    // UAT `BUG-039` — one search per keystroke, and the answers can land out
    // of order: only the latest query may write the results, or a slower
    // answer for «أحمد» overwrites the one for «أحمد العتيبي». An empty box
    // clears the results rather than listing everyone.
    const sequence = ++searchSequence.current;
    if (requestId == null || query.trim() === '') {
      setManualResults(null);
      return;
    }
    void service.searchCandidates(requestId, query).then((result) => {
      if (sequence !== searchSequence.current) {
        return;
      }
      if (result.ok) {
        setManualResults(result.value);
        remember([...result.value.ranked, ...result.value.excluded]);
      } else {
        setManualResults({ ranked: [], excluded: [] });
      }
    });
  };

  const toggle = (trainerId: string) => {
    setIssues([]);
    setSelected((current) =>
      current.includes(trainerId)
        ? current.filter((id) => id !== trainerId)
        : [...current, trainerId]
    );
  };

  const send = () => {
    if (requestId == null || pool == null) {
      return;
    }
    // The pool is for the slots still open — `pool.requiredHeadcount`, served
    // by the API — not always the request's whole headcount.
    const found = validatePool(selected, pool.requiredHeadcount);
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    setBusy(true);
    setActionFailed(false);
    void service.sendPool(requestId, { trainerIds: selected }).then((result) => {
      setBusy(false);
      if (result.ok) {
        setPool(result.value);
        setSelected([]);
      } else {
        setActionFailed(true);
      }
    });
  };

  const submitDecision = () => {
    if (requestId == null || pool == null) {
      return;
    }
    const entries = pool.members.map((member) => ({
      trainerId: member.trainerId,
      decision: decisions[member.trainerId] ?? 'pending',
    }));
    const decided = entries.filter(
      (entry): entry is { trainerId: string; decision: 'approved' | 'rejected' } =>
        entry.decision !== 'pending'
    );
    const approvedIds = decided
      .filter((entry) => entry.decision === 'approved')
      .map((entry) => entry.trainerId);
    // F4/AC-2 — the preference order: the approved, in the rows' order.
    const preferenceOrder = rankOrder.order.filter((id) => approvedIds.includes(id));

    const input = { decisions: decided, preferenceOrder };
    const found = validatePoolDecision(input, pool.members);
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    setBusy(true);
    setActionFailed(false);
    void service.decidePool(requestId, input).then((result) => {
      setBusy(false);
      if (result.ok) {
        setPool(result.value);
        setDecisions({});
        rankOrder.reset();
        justDecided.current = true;
        setReloadKey((key) => key + 1);
      } else {
        setActionFailed(true);
      }
    });
  };

  // A denial is not a load failure: `P-190`'s gate answers 403 with the
  // feature it wanted, and telling someone their system broke sends them
  // to the wrong person for help.
  const failure = describeLoadFailure(loadError, locale, {
    title: content.errors.loadTitle,
    body: content.errors.loadBody,
  });

  if (phase === 'loading') {
    return (
      <WorkspacePage label={copy.heading}>
        <Loading variant="skeleton" lines={6} label={copy.heading} />
      </WorkspacePage>
    );
  }

  if (phase !== 'ready' || request == null || pool == null || viewer == null) {
    /*
      ⚠️ This branch used to ignore `failure` and print the generic load wording
      with a retry button — so a 403 told the reader their system had broken and
      offered to try again, which produces the same 403. `describeLoadFailure`
      was already computed above and simply went unused.
    */
    return (
      <PageLoadError
        title={failure.title}
        body={failure.body}
        onRetry={failure.canRetry ? () => setReloadKey((key) => key + 1) : undefined}
        retryLabel={content.errors.retry}
        size="prose"
        action={
          <Button variant="secondary" size="md" href={expertHubPaths.internalAssignments}>
            {content.form.backToList}
          </Button>
        }
      />
    );
  }

  const requiredPool = poolSizeFor(pool.requiredHeadcount);
  const deliveryMode = request.pulled?.plan.deliveryMode ?? 'in-class';

  /** F3/AC-2 — the price for the mode this plan actually needs. */
  const priceFor = (candidate: { price: MatchCandidateDto['price'] }) => {
    const value = deliveryMode === 'online' ? candidate.price.online : candidate.price.inClass;
    return value == null
      ? copy.priceUnavailable
      : `${formatNumber(value, locale)} ${candidate.price.currency}`;
  };

  /**
   * UAT `BUG-074` — someone offered THIS request before says how it ended,
   * beside their name, on every list — not only in the slot history below.
   */
  const previousOfferTag = (outcome: MatchCandidateDto['previousOffer']) =>
    outcome == null ? null : (
      <Tag variant="information" size="xs">
        {copy.previousOffer[outcome]}
      </Tag>
    );

  /** UAT `BUG-081` — flags the centre's (or client's) own choice beside the name. */
  const requestedIds = new Set(requested.map((nominee) => nominee.trainerId));
  const requestedTag = (trainerId: string) =>
    requestedIds.has(trainerId) ? (
      <Tag variant="success" size="xs">
        {copy.requestedNominees.tag}
      </Tag>
    ) : null;

  /** Price, its source and the identity card — the same block on every row. */
  const renderPrice = (candidate: MatchCandidateDto) => (
    <div className={styles.price}>
      <span className={styles.priceValue}>{`${copy.priceLabel}: ${priceFor(candidate)}`}</span>
      <span className={styles.priceSource}>
        {copy.priceSource(candidate.price.agreementReference)}
      </span>
      {/* F3/AC-2 — the identity card travels with the candidate. */}
      <Link href={expertHubPaths.internalTrainer(candidate.trainerId)}>
        {copy.identityCardLink}
      </Link>
    </div>
  );

  /**
   * One selectable candidate — the same ranked row on the engine and manual
   * paths (`AS-Match-Ranked`): pick, rank, who, the weighted breakdown, the
   * total, then price.
   */
  const renderCandidate = (candidate: MatchCandidateDto, index: number) => {
    const picked = selected.includes(candidate.trainerId);
    return (
      <li
        key={candidate.trainerId}
        className={styles.candidate}
        data-selected={picked || undefined}
      >
        <div className={styles.pick}>
          <Checkbox
            label={<span className="fads-visually-hidden">{candidate.name}</span>}
            checked={picked}
            onChange={() => toggle(candidate.trainerId)}
          />
          <span className={styles.rank} aria-hidden="true">
            {formatNumber(index + 1, locale)}
          </span>
        </div>
        <div className={styles.who}>
          <Avatar name={candidate.name} size="md" decorative />
          <span className={styles.whoText}>
            <span className={styles.whoName} aria-hidden="true">
              {candidate.name}
            </span>
            <span className={styles.whoSub}>
              {`${copy.classifications[candidate.classification]} · ${copy.evaluationShort} ${
                candidate.evaluationOverall == null
                  ? '—'
                  : formatNumber(candidate.evaluationOverall, locale, {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    })
              }`}
            </span>
            {requestedTag(candidate.trainerId)}
            {previousOfferTag(candidate.previousOffer)}
          </span>
        </div>
        {/* F1/AC-3 — the breakdown behind the rank. */}
        <dl className={styles.criteria}>
          {candidate.scores.map((score) => (
            <div key={score.criterion} className={styles.criterion}>
              <dt>{copy.criteria[score.criterion]}</dt>
              <dd>
                <span className={styles.criterionValue}>{score.weighted.toFixed(2)}</span>
                <span className={styles.track} aria-hidden="true">
                  <span
                    className={styles.fill}
                    style={{
                      inlineSize: `${Math.round(Math.min(1, Math.max(0, score.rawScore)) * 100)}%`,
                    }}
                  />
                </span>
              </dd>
            </div>
          ))}
        </dl>
        <div className={styles.total}>
          <span className={styles.totalLabel}>{copy.scoreLabel}</span>
          <span className={styles.totalValue}>{candidate.totalScore.toFixed(2)}</span>
        </div>
        {renderPrice(candidate)}
      </li>
    );
  };

  const searching = manualQuery.trim() !== '';

  /** `P-388` — the pips show how far the selection is from a sendable pool. */
  const pips = (filled: number, total: number) => (
    <span className={styles.pips} aria-hidden="true">
      {Array.from({ length: total }, (_value, index) => (
        <span key={index} className={styles.pip} data-on={index < filled || undefined} />
      ))}
    </span>
  );

  /* F2/AC-1 — the manual path: the search box and its results, selectable here. */
  const manualTool = (
    <div className={styles.manual}>
      <div className={styles.manualHead}>
        <IconTile icon="search-01" />
        <div className={styles.manualText}>
          <h3 id="eh-matching-manual" className={styles.manualTitle}>
            {copy.manualHeading}
          </h3>
          <p className={styles.help}>{copy.manualDescription}</p>
        </div>
      </div>
      <TextInput
        label={copy.manualSearchLabel}
        type="search"
        iconStart={<Icon name="search-01" size="sm" tone="inherit" decorative />}
        value={manualQuery}
        onChange={(event) => searchManual(event.target.value)}
      />
      {/* `BUG-039` — the results sit under the box that asked for them,
          selectable right here. `P-388` — so are matches the rules rule
          out: staff may pick anyone, seeing the reasons, except someone
          already booked on those dates. */}
      {searching && manualResults != null && (
        <div aria-live="polite" className={styles.results}>
          {manualResults.ranked.length === 0 && manualResults.excluded.length === 0 ? (
            <p className={styles.help}>{copy.manualNoResults(manualQuery.trim())}</p>
          ) : (
            <>
              {manualResults.ranked.length > 0 && (
                <ul className={styles.candidates} aria-label={copy.manualResultsLabel}>
                  {manualResults.ranked.map(renderCandidate)}
                </ul>
              )}
              {manualResults.excluded.length > 0 && (
                <>
                  <p className={styles.help}>{copy.manualExcludedNote}</p>
                  <ul className={styles.excluded}>
                    {manualResults.excluded.map((candidate) => (
                      <li key={candidate.trainerId} className={styles.excludedRow}>
                        <Checkbox
                          label={candidate.name}
                          checked={selected.includes(candidate.trainerId)}
                          disabled={candidate.reasons.includes('schedule-conflict')}
                          onChange={() => toggle(candidate.trainerId)}
                        />
                        <span className={styles.tags}>
                          {requestedTag(candidate.trainerId)}
                          {previousOfferTag(candidate.previousOffer)}
                          {candidate.reasons.map((reason) => (
                            <Tag key={reason} variant="error" size="xs">
                              {copy.exclusionReasons[reason]}
                            </Tag>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );

  /* AS-Pool (P-395) — rows in the working order; the accepted rows' order is
     the preference order. */
  const membersById = new Map(pool.members.map((member) => [member.trainerId, member]));
  const orderedMembers = rankOrder.order.flatMap((id) => {
    const member = membersById.get(id);
    return member == null ? [] : [member];
  });
  const approvedInOrder = orderedMembers
    .filter((member) => decisions[member.trainerId] === 'approved')
    .map((member) => member.trainerId);
  const announceAt = (order: readonly string[], id: string) => {
    const name = membersById.get(id)?.name ?? id;
    rankOrder.announce(copy.rankOrder.movedTo(name, order.indexOf(id) + 1, order.length));
  };
  const moveMember = (id: string, toIndex: number, announce: boolean) => {
    const next = rankOrder.moveTo(id, toIndex);
    if (announce) {
      announceAt(next, id);
    }
  };
  const announceMember = (id: string) => announceAt(rankOrder.order, id);

  const decidedSoFar = pool.members.filter(
    (member) => (decisions[member.trainerId] ?? 'pending') !== 'pending'
  ).length;

  return (
    // The brand record hero is itself a region named by the `<h1>`; naming the
    // page frame by the same heading would make two landmarks of one name.
    <WorkspacePage>
      <Breadcrumbs
        items={[
          { label: content.form.breadcrumbList, href: expertHubPaths.internalAssignments },
          { label: request.reference },
        ]}
        label={content.form.breadcrumbLabel}
      />

      <RecordHead
        tone="brand"
        titleId="eh-matching-title"
        title={copy.heading}
        tags={
          <Tag variant="information" size="sm">
            {content.statuses[request.status]}
          </Tag>
        }
        cells={[
          { id: 'reference', icon: 'note-01', value: <bdi>{request.reference}</bdi> },
          {
            id: 'service',
            icon: 'presentation-01',
            value: content.form.services[request.serviceType],
          },
          ...(request.programName == null
            ? []
            : [
                {
                  id: 'program',
                  icon: 'presentation-podium' as const,
                  value: localized(request.programName, locale),
                },
              ]),
          {
            id: 'headcount',
            icon: 'co-present',
            value: content.headcountValue(request.requiredHeadcount),
          },
        ]}
        /* F2/AC-2 — the arithmetic, stated before anyone selects anything. */
        rule={copy.poolSizeNote(pool.requiredHeadcount, requiredPool)}
      />

      {/* AS-Match-Returned — the reason the page is open again leads it. */}
      {pool.returnedToMatching === true && (
        <Alert tone="warning" surface="tinted" role="status" title={copy.returnedTitle}>
          {copy.returnedBody}
        </Alert>
      )}
      {actionFailed && (
        <Alert tone="error" surface="tinted" role="alert">
          {content.errors.submitFailed}
        </Alert>
      )}

      <RequestDetailsPanel request={request} content={content} locale={locale} />

      {/* UAT `BUG-080` — new trainers named by their CV; the slot does not wait. */}
      {requestId != null && (
        <ProspectiveTrainersPanel
          requestId={requestId}
          content={content}
          canTrack={viewer.canMatch}
        />
      )}

      {/* ── F1–F3: building the pool ─────────────────────────────────── */}
      {pool.status === 'not-built' &&
        (viewer.canMatch ? (
          <>
            {/* UAT `BUG-081` — the centre's choice is reviewed here, not offered directly. */}
            {requested.length > 0 && (
              <Alert
                tone="info"
                surface="tinted"
                role="status"
                title={copy.requestedNominees.title}
              >
                {copy.requestedNominees.body(
                  requested.map((nominee) => nominee.name).join(locale === 'en' ? ', ' : '، ')
                )}
                {/* Owner ruling 2026-11-12 — a rule a named person fails is
                    said here, not refused at submission. */}
                {requested.some((nominee) => nominee.reasons.length > 0) && (
                  <>
                    <p className={styles.help}>{copy.requestedNominees.reasonsNote}</p>
                    <ul className={styles.excluded}>
                      {requested
                        .filter((nominee) => nominee.reasons.length > 0)
                        .map((nominee) => (
                          <li key={nominee.trainerId} className={styles.excludedRow}>
                            <span className={styles.whoName}>{nominee.name}</span>
                            <span className={styles.tags}>
                              {nominee.reasons.map((reason) => (
                                <Tag key={reason} variant="error" size="xs">
                                  {copy.exclusionReasons[reason]}
                                </Tag>
                              ))}
                            </span>
                          </li>
                        ))}
                    </ul>
                  </>
                )}
              </Alert>
            )}
            {run == null ? (
              /* AS-Match — two ways to build the pool, side by side. */
              <Panel label={copy.rankedHeading}>
                <div className={styles.paths}>
                  <div className={styles.path}>
                    <div className={styles.manualHead}>
                      <IconTile icon="presentation-bar-chart-01" />
                      <h2 id="eh-matching-ranked" className={styles.manualTitle}>
                        {copy.rankedHeading}
                      </h2>
                    </div>
                    <div>
                      <Button variant="primary" size="md" disabled={running} onClick={runEngine}>
                        {running ? copy.running : copy.runEngine}
                      </Button>
                    </div>
                  </div>
                  <div className={styles.path}>{manualTool}</div>
                </div>
              </Panel>
            ) : (
              <>
                {/* AS-Match-Ranked — one ranked card, the manual tool in its head. */}
                <Panel
                  title={copy.rankedHeading}
                  titleId="eh-matching-ranked"
                  icon="presentation-bar-chart-01"
                  /* `DM-GAP-05` — name the model, since its weights are not approved. */
                  meta={
                    <Tag variant="warning" size="sm">
                      {copy.modelVersion(run.model.version)}
                    </Tag>
                  }
                  actions={
                    <Button variant="secondary" size="sm" disabled={running} onClick={runEngine}>
                      {running ? copy.running : copy.runEngine}
                    </Button>
                  }
                  toolbar={manualTool}
                  flush
                >
                  <ul className={styles.legend} aria-hidden="true">
                    {(Object.keys(copy.criteria) as (keyof typeof copy.criteria)[]).map(
                      (criterion) => (
                        <li key={criterion}>{copy.criteria[criterion]}</li>
                      )
                    )}
                  </ul>
                  {run.model.tieBreakNote != null && (
                    <p className={styles.tieBreak}>
                      <Icon name="information-circle" size="sm" tone="inherit" decorative />
                      {localized(run.model.tieBreakNote, locale)}
                    </p>
                  )}
                  {run.ranked.length > 0 && (
                    <ul className={styles.candidates}>{run.ranked.map(renderCandidate)}</ul>
                  )}
                </Panel>

                {/* F1/AC-2 — exclusions, with reasons, never mixed into the ranking. */}
                {run.excluded.length > 0 && (
                  <Panel
                    title={copy.excludedHeading}
                    titleId="eh-matching-excluded"
                    icon="remove-circle"
                    tone="error"
                  >
                    <p className={styles.help}>{copy.excludedNote}</p>
                    <ul className={styles.excluded}>
                      {run.excluded.map((candidate) => (
                        <li key={candidate.trainerId} className={styles.excludedRow}>
                          <span className={styles.who}>
                            <Avatar name={candidate.name} size="sm" decorative />
                            <span className={styles.whoName}>{candidate.name}</span>
                          </span>
                          <span className={styles.tags}>
                            {requestedTag(candidate.trainerId)}
                            {previousOfferTag(candidate.previousOffer)}
                            {candidate.reasons.map((reason) => (
                              <Tag key={reason} variant="error" size="xs">
                                {copy.exclusionReasons[reason]}
                              </Tag>
                            ))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
              </>
            )}

            {/* F2/AC-2 + F3/AC-1 — the selection bar: how far the pool is from
                sendable, who is in it (BUG-039: named and removable), and the
                one send action for the whole pool. */}
            <div className={styles.bar}>
              <div className={styles.barStatus}>
                <span className={styles.barCount}>
                  {copy.selectedCount(selected.length, requiredPool)}
                </span>
                {pips(selected.length, requiredPool)}
              </div>
              {selected.length > 0 && (
                <ul className={styles.selection} aria-label={copy.selectedHeading}>
                  {/* AS-Match-Ranked (P-395) — avatars, as the design draws them,
                      and still BUG-039's named, removable selection: each avatar
                      is a remove button named «إزالة …», and the name shows on
                      hover and focus. */}
                  {selected.map((trainerId) => {
                    const name = known[trainerId]?.name ?? trainerId;
                    return (
                      <li key={trainerId} className={styles.selectionRow}>
                        <Tooltip content={name} icon={false} placement="top">
                          <Button
                            variant="tertiary"
                            size="sm"
                            className={styles.avatarButton}
                            aria-label={copy.removeSelected(name)}
                            iconStart={<Avatar name={name} size="sm" decorative />}
                            onClick={() => toggle(trainerId)}
                          />
                        </Tooltip>
                      </li>
                    );
                  })}
                </ul>
              )}
              {issues.length > 0 && (
                <Alert tone="error" surface="tinted" role="alert">
                  {issues.map((issue) => copy.errors[issue]).join(' ')}
                </Alert>
              )}
              <div className={styles.barEnd}>
                <span className={styles.help}>{copy.sendNote}</span>
                <Button
                  variant="primary"
                  size="md"
                  disabled={busy || selected.length !== requiredPool}
                  onClick={send}
                >
                  {copy.sendPool}
                </Button>
              </div>
            </div>
          </>
        ) : (
          /* AS-Match-NoAuth — a neutral block, not an information alert. */
          <Alert tone="neutral" surface="tinted" role="status">
            {copy.notAuthorized}
          </Alert>
        ))}

      {/* ── F4: the requesting party decides ─────────────────────────── */}
      {pool.status === 'sent' && (
        <>
          <Alert tone="success" surface="tinted" role="status" title={copy.poolSentTitle}>
            {copy.poolSentBody}
          </Alert>
          {viewer.canApprove ? (
            <>
              <Panel
                title={copy.decisionHeading}
                titleId="eh-matching-decision"
                icon="task-edit-01"
                meta={
                  <Tag variant="neutral" size="sm">
                    {copy.candidateCount(pool.members.length)}
                  </Tag>
                }
              >
                {/* F4/AC-1 — per candidate, never one verdict on the pool. */}
                <p className={styles.help}>{copy.decisionDescription}</p>
                {/* AS-Pool-Errors — every refusal, in the card it is about. */}
                {issues.length > 0 && (
                  <Alert tone="error" surface="tinted" role="alert">
                    {issues.length === 1 ? (
                      copy.errors[issues[0]]
                    ) : (
                      <ul className={styles.issueList}>
                        {issues.map((issue) => (
                          <li key={issue}>{copy.errors[issue]}</li>
                        ))}
                      </ul>
                    )}
                  </Alert>
                )}
                <ul className={styles.members}>
                  {orderedMembers.map((member, index) => {
                    const decision = decisions[member.trainerId] ?? 'pending';
                    const missing =
                      decision === 'pending' && issues.includes('decisions-incomplete');
                    const rank = approvedInOrder.indexOf(member.trainerId);
                    return (
                      <li
                        key={member.trainerId}
                        className={styles.member}
                        data-decision={decision}
                        data-missing={missing || undefined}
                        {...{ [RANK_ROW_ATTRIBUTE]: member.trainerId }}
                      >
                        <RankMoveControls
                          id={member.trainerId}
                          name={member.name}
                          index={index}
                          total={orderedMembers.length}
                          labels={copy.rankOrder}
                          onMove={moveMember}
                          onMoved={announceMember}
                        />
                        {/* The rank badge: the place among the accepted rows. */}
                        <span className={styles.rank} aria-hidden="true">
                          {rank < 0 ? '—' : formatNumber(rank + 1, locale)}
                        </span>
                        <div className={styles.who}>
                          <Avatar name={member.name} size="md" decorative />
                          <span className={styles.whoText}>
                            <span className={styles.whoName}>{member.name}</span>
                            {requestedTag(member.trainerId)}
                            <span className={styles.whoSub}>
                              {`${copy.priceLabel}: ${priceFor(member)}`}
                            </span>
                            {/* UAT `BUG-041` / F3/AC-2 — the full profile, to decide on. */}
                            <Link href={expertHubPaths.internalTrainer(member.trainerId)}>
                              {copy.identityCardLink}
                            </Link>
                          </span>
                        </div>
                        {/* `P-388` — the approver sees what the manual pick overrode. */}
                        {member.overrideReasons.length > 0 && (
                          <div className={styles.tags}>
                            <span className={styles.help}>{copy.overrideNote}</span>
                            {member.overrideReasons.map((reason) => (
                              <Tag key={reason} variant="error" size="xs">
                                {copy.exclusionReasons[reason]}
                              </Tag>
                            ))}
                          </div>
                        )}
                        <div className={styles.memberEnd}>
                          <div className={styles.segment} role="group" aria-label={member.name}>
                            <Button
                              variant={decision === 'approved' ? 'primary' : 'secondary'}
                              size="sm"
                              selected={decision === 'approved'}
                              onClick={() =>
                                setDecisions((current) => ({
                                  ...current,
                                  [member.trainerId]: 'approved',
                                }))
                              }
                            >
                              {copy.approve}
                            </Button>
                            <Button
                              variant={decision === 'rejected' ? 'primary' : 'secondary'}
                              size="sm"
                              selected={decision === 'rejected'}
                              onClick={() =>
                                setDecisions((current) => ({
                                  ...current,
                                  [member.trainerId]: 'rejected',
                                }))
                              }
                            >
                              {copy.reject}
                            </Button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className={styles.tieBreak}>
                  <Icon name="information-circle" size="sm" tone="inherit" decorative />
                  {copy.rankHint}
                </p>
                <RankAnnouncer message={rankOrder.announcement} />
              </Panel>

              {/* The decision bar: progress, then the one submit. */}
              <div className={styles.bar}>
                <div className={styles.barStatus}>
                  <span className={styles.barCount}>
                    {copy.decidedCount(decidedSoFar, pool.members.length)}
                  </span>
                  {pips(decidedSoFar, pool.members.length)}
                </div>
                <div className={styles.barEnd}>
                  <Button variant="primary" size="md" disabled={busy} onClick={submitDecision}>
                    {copy.submitDecision}
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <Alert tone="neutral" surface="tinted" role="status">
              {copy.notAuthorized}
            </Alert>
          )}
        </>
      )}

      {/* ── the outcome ──────────────────────────────────────────────── */}
      {pool.status === 'decided' && (
        <Panel
          title={copy.decidedHeading}
          titleId="eh-decided-heading"
          icon="task-done-01"
          tone="success"
          focusableTitle
        >
          {/* F4/AC-3 — zero approvals restarts the cycle (J-19). */}
          {isFullRejection(pool.members) ? (
            <>
              <Alert tone="error" surface="tinted" role="status" title={copy.fullRejectionTitle}>
                {copy.fullRejectionBody}
              </Alert>
              {/* AS-Pool-Rejected «إعادة المطابقة» (P-395) — re-routing is per
                  slot (`P-95`), so each slot the API names gets its own way in. */}
              {viewer.canMatch && requestId != null && (pool.reRoutingSlots ?? []).length > 0 && (
                <div className={styles.actions}>
                  {(pool.reRoutingSlots ?? []).map((slot, _index, slots) => (
                    <Button
                      key={slot}
                      variant="primary"
                      size="md"
                      href={expertHubPaths.internalSlotReRouting(requestId, slot)}
                    >
                      {slots.length === 1 ? copy.reMatch : copy.reMatchSlot(slot)}
                    </Button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <ul className={styles.tiles}>
              {[
                ...pool.members
                  .filter((member) => member.decision === 'approved')
                  .sort((a, b) => (a.preferenceRank ?? 0) - (b.preferenceRank ?? 0)),
                ...pool.members.filter((member) => member.decision === 'rejected'),
              ].map((member) => {
                // F4/AC-4 — the top-ranked per slot go forward; the rest are
                // ranked backups, which is a real state and is named.
                const approved = member.decision === 'approved';
                const forward =
                  approved &&
                  candidatesGoingForward(pool.members, pool.requiredHeadcount).some(
                    (candidate) => candidate.trainerId === member.trainerId
                  );
                return (
                  <li key={member.trainerId} className={styles.tile}>
                    <Avatar name={member.name} size="md" decorative />
                    <span className={styles.whoText}>
                      <span className={styles.whoName}>
                        {approved ? `${member.preferenceRank ?? '—'}. ${member.name}` : member.name}
                      </span>
                      <Tag
                        variant={forward ? 'success' : approved ? 'information' : 'error'}
                        size="sm"
                      >
                        {forward ? copy.goingForward : approved ? copy.backups : copy.reject}
                      </Tag>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      {/* ── J-18 — what the approval set in motion ───────────────────── */}
      {((pool.status === 'decided' && !isFullRejection(pool.members)) ||
        pool.returnedToMatching === true) &&
        requestId != null && <SlotTrackingPanel requestId={requestId} />}

      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="md"
          href={expertHubPaths.internalAssignments}
          iconStart={<Icon name="sidebar-right" size="sm" decorative />}
        >
          {content.form.backToList}
        </Button>
      </div>
    </WorkspacePage>
  );
}
