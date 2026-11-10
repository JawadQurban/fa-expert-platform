import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading } from '@ds/composite';
import { Avatar, Button, Checkbox, Icon, Link, Tag, TextInput } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { useLocale } from '@i18n/LocaleProvider';
import { formatDate } from '../../shared/formatting';
import type { Result } from '@/types';
import { expertHubPaths } from '../../app/router/paths';
import type { ExpertHubApiError } from '../../shared/services/apiClient';
import { localized } from '../../shared/types/localizedText';
import {
  isFullRejection,
  poolSizeFor,
  validatePool,
  validatePoolDecision,
  type CandidateDecision,
  type MatchCandidateDto,
  type MatchingRunDto,
  type PoolValidationCode,
} from '../assignments/matching.types';
import { getReRoutingService } from './reRoutingService';
import { getReRoutingContent, type ReRoutingContent } from './reRouting.content';
import {
  RE_MATCH_HEADCOUNT,
  SLOT_CYCLE_STATUS,
  type PreviousOfferOutcome,
  type SlotActionErrorCode,
  type SlotCycleDto,
} from './reRouting.types';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { WorkspacePage } from '../../shared/workspace/WorkspacePage';
import { RecordHead } from '../../shared/workspace/RecordHead';
import { Panel } from '../../shared/workspace/Panel';
import { IconTile } from '../../shared/workspace/IconTile';
import { RankAnnouncer, RankMoveControls } from '../assignments/RankMoveControls';
import { RANK_ROW_ATTRIBUTE, useRankOrder } from '../assignments/rankOrder';
import styles from './SlotReRoutingPage.module.css';
import { formatNumber } from '../../shared/formatting';

/**
 * EH-INT-09d — slot re-routing (**journey J-19**), at
 * `/expert-hub/internal/assignments/:requestId/slots/:slotNumber`.
 *
 * J-19 is J-17 run again, narrowed to one slot, and the narrowing is what the
 * page is about:
 *
 * - **F2/AC-1** — every action on this page names the slot. There is no
 *   request-wide re-match here, because the contract has none.
 * - **F2/AC-2** — the request's other slots are shown, *stated as unaffected*,
 *   and carry no controls. A confirmed slot with a button beside it would invite
 *   exactly the reopening the AC forbids.
 * - **F2/AC-3** — the candidates who already refused are listed **with a note
 *   that they are not excluded**. Staff who see a familiar name come back in the
 *   ranking would otherwise report it as a bug.
 * - **F3/AC-3** — the page says the cycle repeats without limit, so a slot that
 *   exhausts twice does not read as a dead end. There is no escalation to offer.
 *
 * The approval half is J-17's own — same types, same validators, same
 * one-batch/one-decision-per-candidate rules (P-82).
 */

type Phase = 'loading' | 'error' | 'no-cycle' | 'ready';

const OUTCOME_TAG = {
  'awaiting-response': 'information',
  accepted: 'success',
  rejected: 'neutral',
  expired: 'warning',
  withdrawn: 'warning',
  delinked: 'neutral',
  cancelled: 'neutral',
} as const satisfies Record<PreviousOfferOutcome, string>;

/** A `409` means the slot moved on; a `400` names its rule; anything else is generic. */
function actionErrorText(error: ExpertHubApiError, content: ReRoutingContent): string {
  if (error.status === 409) {
    return content.errors.staleState;
  }
  const byCode: Readonly<Partial<Record<string, string>>> = content.errors.server;
  return byCode[error.message as SlotActionErrorCode] ?? content.errors.actionFailed;
}

export default function SlotReRoutingPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getReRoutingContent(locale), [locale]);
  const { requestId, slotNumber } = useParams();
  const slot = Number(slotNumber);
  const service = getReRoutingService();

  const [phase, setPhase] = useState<Phase>('loading');
  const [cycle, setCycle] = useState<SlotCycleDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [run, setRun] = useState<MatchingRunDto | null>(null);
  const [running, setRunning] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [manualResults, setManualResults] = useState<readonly MatchCandidateDto[]>([]);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [decisions, setDecisions] = useState<Record<string, CandidateDecision>>({});
  /** F3 — the rows' order is the preference order (drag-to-rank, P-395). */
  const rankOrder = useRankOrder(cycle?.pool.members.map((member) => member.trainerId) ?? []);
  const [issues, setIssues] = useState<readonly PoolValidationCode[]>([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<ExpertHubApiError | null>(null);

  const applyCycle = (result: Result<SlotCycleDto, ExpertHubApiError>) => {
    if (!result.ok) {
      setPhase(result.error.status === 404 ? 'no-cycle' : 'error');
      return;
    }
    setCycle(result.value);
    // F2/AC-2 — a slot that never ran out has no re-routing cycle to open.
    setPhase(result.value.status == null && !result.value.exhausted ? 'no-cycle' : 'ready');
  };

  /** The pool actions answer with the pool, so the cycle is always re-read. */
  const refreshCycle = (id: string) => service.getSlotCycle(id, slot).then(applyCycle);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    if (requestId == null || !Number.isInteger(slot)) {
      setPhase('no-cycle');
      return;
    }
    void service.getSlotCycle(requestId, slot).then((result) => {
      if (!cancelled) {
        applyCycle(result);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId, slotNumber, reloadKey]);

  useEffect(() => {
    if (cycle != null) {
      document.title = content.documentTitle(cycle.reference, cycle.slotNumber);
    }
  }, [cycle, content]);

  useEffect(() => {
    if (phase === 'ready') {
      document.getElementById('eh-rerouting-title')?.focus();
    }
  }, [phase]);

  const runEngine = () => {
    if (requestId == null) {
      return;
    }
    setRunning(true);
    void service.runSlotMatching(requestId, slot).then((result) => {
      setRunning(false);
      if (result.ok) {
        setRun(result.value);
      }
    });
  };

  const searchManual = (query: string) => {
    setManualQuery(query);
    if (requestId == null) {
      return;
    }
    void service.searchSlotCandidates(requestId, slot, query).then((result) => {
      if (result.ok) {
        setManualResults(result.value);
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
    if (requestId == null) {
      return;
    }
    const found = validatePool(selected, RE_MATCH_HEADCOUNT);
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    setBusy(true);
    setActionError(null);
    void service
      .sendSlotPool(requestId, slot, { trainerIds: selected })
      .then(async (result) => {
        if (result.ok) {
          setSelected([]);
          setRun(null);
        } else {
          setActionError(result.error);
        }
        if (result.ok || result.error.status === 409) {
          await refreshCycle(requestId);
        }
      })
      .finally(() => setBusy(false));
  };

  const submitDecision = () => {
    if (requestId == null || cycle == null) {
      return;
    }
    const entries = cycle.pool.members.map((member) => ({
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
    // The approved, in the rows' order.
    const preferenceOrder = rankOrder.order.filter((id) => approvedIds.includes(id));

    const input = { decisions: decided, preferenceOrder };
    const found = validatePoolDecision(input, cycle.pool.members);
    setIssues(found);
    if (found.length > 0) {
      return;
    }
    setBusy(true);
    setActionError(null);
    void service
      .decideSlotPool(requestId, slot, input)
      .then(async (result) => {
        if (result.ok) {
          setDecisions({});
          rankOrder.reset();
        } else {
          setActionError(result.error);
        }
        if (result.ok || result.error.status === 409) {
          await refreshCycle(requestId);
        }
      })
      .finally(() => setBusy(false));
  };

  if (phase === 'loading') {
    return (
      <WorkspacePage label={content.heading}>
        <Loading variant="skeleton" lines={6} label={content.heading} />
      </WorkspacePage>
    );
  }

  if (phase !== 'ready' || cycle == null || requestId == null) {
    const copy =
      phase === 'no-cycle'
        ? { title: content.errors.noCycleTitle, body: content.errors.noCycleBody }
        : { title: content.errors.loadTitle, body: content.errors.loadBody };
    return (
      <PageLoadError
        title={copy.title}
        body={copy.body}
        kind={phase === 'no-cycle' ? 'notFound' : 'error'}
        onRetry={phase === 'error' ? () => setReloadKey((key) => key + 1) : undefined}
        retryLabel={content.errors.retry}
        size="prose"
        // AS-Slot-NoCycle — the trail back: list › request › this slot.
        breadcrumbs={
          phase === 'no-cycle' ? (
            <Breadcrumbs
              items={[
                { label: content.breadcrumbList, href: expertHubPaths.internalAssignments },
                ...(requestId == null
                  ? []
                  : [
                      {
                        label: content.breadcrumbRequest,
                        href: expertHubPaths.internalAssignmentMatching(requestId),
                      },
                    ]),
                ...(Number.isInteger(slot) ? [{ label: content.slotLabel(slot) }] : []),
              ]}
              label={content.breadcrumbLabel}
            />
          ) : undefined
        }
        action={
          <Button
            variant={phase === 'no-cycle' ? 'primary' : 'secondary'}
            size="md"
            href={
              requestId == null
                ? expertHubPaths.internalAssignments
                : expertHubPaths.internalAssignmentMatching(requestId)
            }
          >
            {content.errors.backToRequest}
          </Button>
        }
      />
    );
  }

  // A slot exhausted before cycles were recorded has no status yet, and is
  // exactly as exhausted as one that has.
  const status = cycle.status ?? SLOT_CYCLE_STATUS.exhausted;
  const needsCandidates = status === SLOT_CYCLE_STATUS.exhausted;
  const dateOf = (iso: string) => formatDate(iso, locale);
  const requiredPool = poolSizeFor(RE_MATCH_HEADCOUNT);
  const refusedIds = new Set(cycle.previouslyOffered.map((entry) => entry.trainerId));
  const selectable = run == null ? manualResults : [...run.ranked, ...manualResults];
  const deduped = selectable.filter(
    (candidate, index, all) =>
      all.findIndex((other) => other.trainerId === candidate.trainerId) === index
  );

  const priceFor = (candidate: { price: MatchCandidateDto['price'] }) => {
    const value = candidate.price.inClass ?? candidate.price.online;
    return value == null
      ? content.priceUnavailable
      : `${formatNumber(value, locale)} ${candidate.price.currency}`;
  };

  const issueText = (issue: PoolValidationCode) =>
    issue === 'pool-size-wrong'
      ? content.errors.poolSizeWrong
      : issue === 'decisions-incomplete'
        ? content.errors.decisionsIncomplete
        : content.errors.rankingMismatch;

  /** How far a selection or a decision is from complete. */
  const pips = (filled: number, total: number) => (
    <span className={styles.pips} aria-hidden="true">
      {Array.from({ length: total }, (_value, index) => (
        <span key={index} className={styles.pip} data-on={index < filled || undefined} />
      ))}
    </span>
  );

  /* AS-Slot-Awaiting (P-395) — rows in the working order; the accepted rows'
     order is the preference order. */
  const membersById = new Map(cycle.pool.members.map((member) => [member.trainerId, member]));
  const orderedMembers = rankOrder.order.flatMap((id) => {
    const member = membersById.get(id);
    return member == null ? [] : [member];
  });
  const approvedInOrder = orderedMembers
    .filter((member) => decisions[member.trainerId] === 'approved')
    .map((member) => member.trainerId);
  const announceAt = (order: readonly string[], id: string) => {
    const name = membersById.get(id)?.name ?? id;
    rankOrder.announce(content.rankOrder.movedTo(name, order.indexOf(id) + 1, order.length));
  };
  const moveMember = (id: string, toIndex: number, announce: boolean) => {
    const next = rankOrder.moveTo(id, toIndex);
    if (announce) {
      announceAt(next, id);
    }
  };
  const announceMember = (id: string) => announceAt(rankOrder.order, id);

  const decidedSoFar = cycle.pool.members.filter(
    (member) => (decisions[member.trainerId] ?? 'pending') !== 'pending'
  ).length;

  /** AS-Slot-Stale — the slot moved on under the reader: a warning, not a failure. */
  const stale = actionError != null && actionError.status === 409;

  /* ── the context: other slots, who was offered, every pass ─────────── */
  const context = (cycle.siblings.length > 0 ||
    cycle.previouslyOffered.length > 0 ||
    cycle.cycles.length > 0) && (
    <div className={styles.context}>
      {/* F2/AC-2 — the other slots, visible and untouchable. */}
      {cycle.siblings.length > 0 && (
        <Panel
          title={content.siblingsHeading}
          titleId="eh-rerouting-siblings"
          icon="dashboard-square-01"
        >
          <p className={styles.help}>{content.siblingsNote}</p>
          <ul className={styles.rows}>
            {cycle.siblings.map((sibling) => (
              <li key={sibling.slotNumber} className={styles.row}>
                <span className={styles.rowLead}>
                  <IconTile icon="note-01" />
                  <span className={styles.rowText}>{content.siblingRow(sibling.slotNumber)}</span>
                </span>
                <Tag variant={sibling.state === 'confirmed' ? 'success' : 'neutral'} size="sm">
                  {content.siblingStates[sibling.state]}
                </Tag>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* F2/AC-3 — who was already offered this slot, and may return. */}
      {cycle.previouslyOffered.length > 0 && (
        <Panel title={content.historyHeading} titleId="eh-rerouting-history" icon="co-present">
          <p className={styles.help}>{content.historyNote}</p>
          <ul className={styles.rows}>
            {cycle.previouslyOffered.map((entry) => (
              <li key={entry.offerId} className={styles.row}>
                <span className={styles.rowLead}>
                  <Avatar name={entry.trainerName} size="sm" decorative />
                  <span className={styles.who}>
                    <span className={styles.rowText}>{entry.trainerName}</span>
                    <span className={styles.sub}>
                      {content.historySentOn(dateOf(entry.sentAt))}
                    </span>
                  </span>
                </span>
                <Tag variant={OUTCOME_TAG[entry.outcome]} size="sm">
                  {content.historyOutcomes[entry.outcome]}
                </Tag>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* F3/AC-3 — every pass through the cycle, counted not capped. */}
      {cycle.cycles.length > 0 && (
        <Panel
          title={content.cyclesHeading}
          titleId="eh-rerouting-cycles"
          icon="task-daily-01"
          footer={<p className={styles.footNote}>{content.noLimitNote}</p>}
        >
          <ol className={styles.timeline}>
            {cycle.cycles.map((entry) => {
              const done = entry.status === SLOT_CYCLE_STATUS.decided;
              return (
                <li
                  key={entry.cycleNumber}
                  className={styles.step}
                  data-state={done ? 'done' : 'current'}
                >
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.stepText}>
                    {content.cycleRow(entry.cycleNumber, dateOf(entry.openedAt))}
                  </span>
                  <Tag variant={done ? 'success' : 'neutral'} size="sm">
                    {content.statuses[entry.status]}
                  </Tag>
                </li>
              );
            })}
          </ol>
        </Panel>
      )}
    </div>
  );

  return (
    // The brand record hero is itself a region named by the `<h1>`; naming the
    // page frame by the same heading would make two landmarks of one name.
    <WorkspacePage>
      <Breadcrumbs
        items={[
          { label: content.breadcrumbList, href: expertHubPaths.internalAssignments },
          {
            label: content.breadcrumbRequest,
            href: expertHubPaths.internalAssignmentMatching(requestId),
          },
          { label: content.slotLabel(cycle.slotNumber) },
        ]}
        label={content.breadcrumbLabel}
      />

      <RecordHead
        tone="brand"
        titleId="eh-rerouting-title"
        title={content.heading}
        tags={
          <>
            <Tag variant={status === SLOT_CYCLE_STATUS.decided ? 'success' : 'warning'} size="sm">
              {content.statuses[status]}
            </Tag>
            {cycle.confirmed && (
              <Tag variant="success" size="sm">
                {content.siblingStates.confirmed}
              </Tag>
            )}
          </>
        }
        cells={[
          { id: 'reference', icon: 'note-01', value: <bdi>{cycle.reference}</bdi> },
          { id: 'slot', icon: 'dashboard-square-01', value: content.slotLabel(cycle.slotNumber) },
          ...(cycle.cycleNumber > 0
            ? [
                {
                  id: 'cycle',
                  icon: 'task-daily-01' as const,
                  value: content.cycleLabel(cycle.cycleNumber),
                },
              ]
            : []),
        ]}
        /* F2/AC-1 — the scope of every action here, and the pool arithmetic. */
        rule={
          <>
            <b>{content.matchHeading}</b> — {content.matchNote}{' '}
            <span>{content.poolSizeNote(requiredPool)}</span>
          </>
        }
      />

      {/* ── F3/AC-2 — approved, so J-18 restarts for this slot ────────── */}
      {status === SLOT_CYCLE_STATUS.decided && (
        <Alert tone="success" surface="tinted" role="status" title={content.decidedTitle}>
          {content.decidedBody}
        </Alert>
      )}

      {actionError != null && (
        <Alert tone={stale ? 'warning' : 'error'} surface="tinted" role="alert">
          {actionErrorText(actionError, content)}
        </Alert>
      )}

      {/* ── F1 — why this page exists ──────────────────────────────────── */}
      {needsCandidates && (
        <Alert tone="warning" surface="tinted" role="status" title={content.exhaustedTitle}>
          {content.exhaustedBody}
        </Alert>
      )}

      {/* ── F3/AC-3 — exhausted again is not a dead end ───────────────── */}
      {needsCandidates &&
        cycle.pool.status === 'decided' &&
        isFullRejection(cycle.pool.members) && (
          <Alert tone="error" surface="tinted" role="status" title={content.fullRejectionTitle}>
            {content.fullRejectionBody}
          </Alert>
        )}

      {context}
      {/* With no cycles card to carry it, the no-limit rule stands alone. */}
      {cycle.cycles.length === 0 && <p className={styles.footNote}>{content.noLimitNote}</p>}

      {/* ── F2/AC-1 — the slot-scoped run ──────────────────────────────── */}
      {needsCandidates &&
        (cycle.viewer.canMatch ? (
          <>
            <Panel
              title={content.matchHeading}
              titleId="eh-rerouting-match"
              icon="search-focus"
              className={styles.runCard}
              meta={
                run != null ? (
                  /* `DM-GAP-05` — the weights are unapproved; name the model. */
                  <Tag variant="warning" size="sm">
                    {content.modelVersion(run.model.version)}
                  </Tag>
                ) : undefined
              }
              actions={
                <Button
                  variant={run == null ? 'primary' : 'secondary'}
                  size={run == null ? 'md' : 'sm'}
                  disabled={running}
                  onClick={runEngine}
                >
                  {running ? content.running : content.runEngine}
                </Button>
              }
              toolbar={
                <TextInput
                  label={content.manualSearchLabel}
                  type="search"
                  iconStart={<Icon name="search-01" size="sm" tone="inherit" decorative />}
                  value={manualQuery}
                  onChange={(event) => searchManual(event.target.value)}
                />
              }
            >
              <p className={styles.help}>{content.matchNote}</p>
              {run != null && run.model.tieBreakNote != null && (
                <p className={styles.tieBreak}>
                  <Icon name="information-circle" size="sm" tone="inherit" decorative />
                  {localized(run.model.tieBreakNote, locale)}
                </p>
              )}

              {deduped.length > 0 && (
                <ul className={styles.candidates}>
                  {deduped.map((candidate, index) => {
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
                        <div className={styles.whoRow}>
                          <Avatar name={candidate.name} size="md" decorative />
                          <span className={styles.who}>
                            <span className={styles.rowText} aria-hidden="true">
                              {candidate.name}
                            </span>
                            <span className={styles.sub}>
                              {`${content.classifications[candidate.classification]} · ${content.evaluationShort} ${
                                candidate.evaluationOverall == null
                                  ? '—'
                                  : formatNumber(candidate.evaluationOverall, locale, {
                                      minimumFractionDigits: 1,
                                      maximumFractionDigits: 1,
                                    })
                              }`}
                            </span>
                            {/* F2/AC-3 — flagged, never filtered. UAT `BUG-074` —
                                with how their offer on this request ended. */}
                            {(candidate.previousOffer != null ||
                              refusedIds.has(candidate.trainerId)) && (
                              <Tag
                                variant="information"
                                size="xs"
                                iconStart={
                                  <Icon
                                    name="information-circle"
                                    size="sm"
                                    tone="inherit"
                                    decorative
                                  />
                                }
                              >
                                {candidate.previousOffer != null
                                  ? content.previousOffer[candidate.previousOffer]
                                  : content.returningCandidate}
                              </Tag>
                            )}
                          </span>
                        </div>
                        <dl className={styles.criteria}>
                          {candidate.scores.map((score) => (
                            <div key={score.criterion} className={styles.criterion}>
                              <dt>{content.criteria[score.criterion]}</dt>
                              <dd>
                                <span className={styles.criterionValue}>
                                  {score.weighted.toFixed(2)}
                                </span>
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
                          <span className={styles.sub}>{content.scoreLabel}</span>
                          <span className={styles.totalValue}>
                            {candidate.totalScore.toFixed(2)}
                          </span>
                        </div>
                        <div className={styles.price}>
                          <span className={styles.rowText}>
                            {`${content.priceLabel}: ${priceFor(candidate)}`}
                          </span>
                          <span className={styles.sub}>
                            {content.priceSource(candidate.price.agreementReference)}
                          </span>
                          <Link href={expertHubPaths.internalTrainer(candidate.trainerId)}>
                            {content.identityCardLink}
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            {run != null && run.excluded.length > 0 && (
              <Panel
                title={content.excludedHeading}
                titleId="eh-rerouting-excluded"
                icon="remove-circle"
                tone="error"
              >
                <p className={styles.help}>{content.excludedNote}</p>
                <ul className={styles.rows}>
                  {run.excluded.map((candidate) => (
                    <li key={candidate.trainerId} className={styles.row}>
                      <span className={styles.rowLead}>
                        <Avatar name={candidate.name} size="sm" decorative />
                        <span className={styles.rowText}>{candidate.name}</span>
                      </span>
                      <span className={styles.tags}>
                        {candidate.previousOffer != null && (
                          <Tag variant="information" size="xs">
                            {content.previousOffer[candidate.previousOffer]}
                          </Tag>
                        )}
                        {candidate.reasons.map((reason) => (
                          <Tag key={reason} variant="error" size="xs">
                            {content.exclusionReasons[reason]}
                          </Tag>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            {/* The selection bar: progress, then the one send for this slot. */}
            <div className={styles.bar}>
              <div className={styles.barStatus}>
                <span className={styles.barCount}>
                  {content.selectedCount(selected.length, requiredPool)}
                </span>
                {pips(selected.length, requiredPool)}
              </div>
              {issues.length > 0 && (
                <Alert tone="error" surface="tinted" role="alert">
                  {issues.map(issueText).join(' ')}
                </Alert>
              )}
              <div className={styles.barEnd}>
                <Button
                  variant="primary"
                  size="md"
                  disabled={busy || selected.length !== requiredPool}
                  onClick={send}
                >
                  {content.sendPool}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <Alert tone="neutral" surface="tinted" role="status">
            {content.notAuthorized}
          </Alert>
        ))}

      {/* ── F3/AC-1 — the fresh approval cycle, exactly as J-17/F4 ────── */}
      {status === SLOT_CYCLE_STATUS.awaitingApproval &&
        cycle.pool.status === 'sent' &&
        (cycle.viewer.canApprove ? (
          <>
            <Panel
              title={content.decisionHeading}
              titleId="eh-rerouting-decision"
              icon="task-edit-01"
              meta={
                <Tag variant="neutral" size="sm">
                  {content.candidateCount(cycle.pool.members.length)}
                </Tag>
              }
            >
              <p className={styles.help}>{content.decisionNote}</p>
              {issues.length > 0 && (
                <Alert tone="error" surface="tinted" role="alert">
                  {issues.length === 1 ? (
                    issueText(issues[0])
                  ) : (
                    <ul className={styles.issueList}>
                      {issues.map((issue) => (
                        <li key={issue}>{issueText(issue)}</li>
                      ))}
                    </ul>
                  )}
                </Alert>
              )}
              <ul className={styles.members}>
                {orderedMembers.map((member, index) => {
                  const decision = decisions[member.trainerId] ?? 'pending';
                  const missing = decision === 'pending' && issues.includes('decisions-incomplete');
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
                        labels={content.rankOrder}
                        onMove={moveMember}
                        onMoved={announceMember}
                      />
                      {/* The rank badge: the place among the accepted rows. */}
                      <span className={styles.rank} aria-hidden="true">
                        {rank < 0 ? '—' : formatNumber(rank + 1, locale)}
                      </span>
                      <div className={styles.whoRow}>
                        <Avatar name={member.name} size="md" decorative />
                        <span className={styles.who}>
                          <span className={styles.rowText}>{member.name}</span>
                          <span className={styles.sub}>
                            {`${content.priceLabel}: ${priceFor(member)}`}
                          </span>
                          <Link href={expertHubPaths.internalTrainer(member.trainerId)}>
                            {content.identityCardLink}
                          </Link>
                        </span>
                      </div>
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
                            {content.approve}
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
                            {content.reject}
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className={styles.tieBreak}>
                <Icon name="information-circle" size="sm" tone="inherit" decorative />
                {content.rankHint}
              </p>
              <RankAnnouncer message={rankOrder.announcement} />
            </Panel>

            <div className={styles.bar}>
              <div className={styles.barStatus}>
                <span className={styles.barCount}>
                  {content.decidedCount(decidedSoFar, cycle.pool.members.length)}
                </span>
                {pips(decidedSoFar, cycle.pool.members.length)}
              </div>
              <div className={styles.barEnd}>
                <Button variant="primary" size="md" disabled={busy} onClick={submitDecision}>
                  {content.submitDecision}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <Alert tone="neutral" surface="tinted" role="status">
            {content.notAuthorized}
          </Alert>
        ))}

      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="md"
          href={expertHubPaths.internalAssignmentMatching(requestId)}
          iconStart={<Icon name="sidebar-right" size="sm" decorative />}
        >
          {content.errors.backToRequest}
        </Button>
      </div>
    </WorkspacePage>
  );
}
