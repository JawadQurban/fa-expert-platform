import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Loading, Modal, Tabs } from '@ds/composite';
import { Avatar, Button, Icon, Link, Tag, Typography } from '@ds/primitives';
import { Breadcrumbs } from '@ds/shell';
import { Container, Section } from '@ds/layout';
import { useLocale } from '@i18n/LocaleProvider';
import { expertHubPaths } from '../../app/router/paths';
import {
  canTerminate,
  ENGAGEMENT_STATUS_TAG,
  engagementStatusLabel,
} from '../../contracts/engagementStatus';
import { getEngagementsContent } from '../engagements/engagements.content';
import { PlanDetailsList } from '../engagements/components/PlanDetailsList';
import { ProspectusFile } from '../engagements/components/ProspectusFile';
import { RequestDescription } from '../engagements/components/RequestDescription';
import { getWithdrawalService } from '../withdrawal/withdrawalService';
import { getWithdrawalContent, terminationErrorText } from '../withdrawal/withdrawal.content';
import { TerminationPanel } from '../withdrawal/components/TerminationPanel';
import { TerminationSummary } from '../withdrawal/components/TerminationSummary';
import {
  TRAINER_WITHDRAWAL_REASONS,
  type WithdrawFromEngagementInput,
} from '../withdrawal/withdrawal.types';
import { getExecutionService } from './executionService';
import { getExecutionContent } from './execution.content';
import type { EngagementDetailDto } from './engagementDetail.types';
import styles from './EngagementDetailPage.module.css';
import { PageLoadError } from '../../shared/components/PageLoadError';
import { PageHead } from '../../shared/workspace/PageHead';
import { Panel } from '../../shared/workspace/Panel';
import { dateFormatter, numberFormatter } from '../../shared/formatting';

/**
 * EH-TP-07c — one engagement, followed through execution (**journey J-21**), at
 * `/expert-hub/engagements/:engagementId`.
 *
 * The page reads; the only action on it is J-22's withdrawal. What it is careful
 * about:
 *
 * - **The status explains itself.** F5/AC-1 completes an engagement by date
 *   alone, "regardless of any later administrative action", so a trainer whose
 *   engagement moved is told what moved it.
 * - **A missing source is named, never zeroed.** Enrolment and attendance
 *   (`Q20`) and evaluations (`Q29`) arrive as `available: false`; the venue and
 *   the meeting link do not reach the API at all. Each says so.
 * - **Names only**, and the page says why (F3/AC-2).
 * - **Evaluations render regardless of status** (F6/AC-4).
 *
 * **J-22/F1** hangs here too, because that is where its user flow puts it: the
 * trainer opens the engagement from "My Engagements", *then* withdraws. The
 * action is offered only while the engagement is upcoming — the server refuses
 * anything else — and once an engagement has ended, this page shows **why**
 * instead (F3/AC-6).
 */

type Phase = 'loading' | 'error' | 'not-found' | 'ready';

export default function EngagementDetailPage() {
  const { locale } = useLocale();
  const content = useMemo(() => getExecutionContent(locale), [locale]);
  // F1/AC-1 — the request block is the same renderer J-18's offer used, over
  // the same payload, so what was accepted and what is delivered cannot drift.
  const sharedContent = useMemo(() => getEngagementsContent(locale), [locale]);
  const { engagementId } = useParams();
  const service = getExecutionService();
  const withdrawalService = getWithdrawalService();
  const withdrawalCopy = useMemo(() => getWithdrawalContent(locale), [locale]);

  const [phase, setPhase] = useState<Phase>('loading');
  const [engagement, setEngagement] = useState<EngagementDetailDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawn, setWithdrawn] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  /**
   * Set on the first `ready` render. Two duties, both keyed to the same moment:
   * the title takes focus once, and from then on a reload keeps the view
   * standing instead of replacing it with a skeleton.
   */
  const loadedOnce = useRef(false);

  useEffect(() => {
    let cancelled = false;
    /*
      Withdrawing bumps `reloadKey`, so this effect also runs on an action.
      Showing the skeleton then blanked the page the moment the trainer
      confirmed, and tore down the `role="status"` confirmation before it had
      reliably been announced — only to rebuild it a tick later. A first
      arrival has nothing to preserve; a reload behind an action does.
    */
    if (!loadedOnce.current) {
      setPhase('loading');
    }
    if (engagementId == null) {
      setPhase('not-found');
      return;
    }
    void service.getEngagement(engagementId).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setEngagement(result.value);
        setPhase('ready');
      } else if (result.error.status === 404) {
        setPhase('not-found');
      } else {
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engagementId, reloadKey]);

  const reference = engagement?.details?.reference ?? engagement?.requestId ?? '';

  useEffect(() => {
    if (reference !== '') {
      document.title = content.documentTitle(reference);
    }
  }, [reference, content]);

  useEffect(() => {
    if (phase === 'ready' && !loadedOnce.current) {
      loadedOnce.current = true;
      document.getElementById('eh-engagement-detail-title')?.focus();
    }
  }, [phase]);

  /**
   * J-22/F1 — end this engagement, and only this one (AC-3). The slot goes back
   * to re-matching (AC-5), which the confirmation says so the trainer knows the
   * seat is not being held for them.
   */
  const withdraw = (reason: string, note: string) => {
    if (engagementId == null) {
      return;
    }
    const input =
      reason === 'other'
        ? ({ reason: 'other', note } as WithdrawFromEngagementInput)
        : ({ reason } as WithdrawFromEngagementInput);
    setWithdrawBusy(true);
    setWithdrawError(null);
    void withdrawalService.withdrawFromEngagement(engagementId, input).then((result) => {
      setWithdrawBusy(false);
      if (result.ok) {
        setWithdrawing(false);
        setWithdrawn(true);
        setReloadKey((key) => key + 1);
        return;
      }
      setWithdrawError(terminationErrorText(withdrawalCopy, 'withdraw', result.error));
      if (result.error.status === 409) {
        // The engagement moved on (started, ended, or past its notice period):
        // re-read it, so the page stops offering what the server refused.
        setWithdrawing(false);
        setReloadKey((key) => key + 1);
      }
    });
  };

  if (phase === 'loading') {
    return (
      <Section aria-label={content.heading}>
        <Container>
          <Loading variant="skeleton" lines={6} label={content.heading} />
        </Container>
      </Section>
    );
  }

  // TR-Eng-Detail-NotFound-v2 — the trail back, then the card; no hero.
  if (phase !== 'ready' || engagement == null) {
    const messages =
      phase === 'not-found'
        ? { title: content.errors.notFoundTitle, body: content.errors.notFoundBody }
        : { title: content.errors.loadTitle, body: content.errors.loadBody };
    return (
      <PageLoadError
        title={messages.title}
        body={messages.body}
        onRetry={phase === 'error' ? () => setReloadKey((key) => key + 1) : undefined}
        retryLabel={content.errors.retry}
        size="prose"
        kind={phase === 'not-found' ? 'notFound' : 'error'}
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: content.breadcrumbEngagements, href: expertHubPaths.engagements },
              { label: content.heading },
            ]}
            label={content.breadcrumbLabel}
          />
        }
        action={
          <Button variant="secondary" size="md" href={expertHubPaths.engagements}>
            {content.errors.back}
          </Button>
        }
      />
    );
  }

  const dates = dateFormatter(locale, {
    dateStyle: 'medium',
  });
  const decimals = numberFormatter(locale, {
    maximumFractionDigits: 1,
  });
  const { details, enrolment, attendance, evaluations } = engagement;
  const remote =
    details?.deliveryMechanism === 'online' || details?.deliveryMechanism === 'live-stream';

  /*
   * Redesign (`TR-Eng-Detail-*`): breadcrumbs above a brand hero holding the
   * title and the lifecycle tag, a meta strip (programme, index, «تأكَّد في»)
   * and a "now" line saying what moved the status (F5/AC-1). The sections
   * follow as DS Tabs in the journey's order (P-395) — plan (with the venue
   * and the prospectus), enrolment, attendance, evaluations — each a card with
   * an icon header; the withdrawal card closes the page under them and opens
   * its form in a dialog (P-395).
   */
  return (
    <Section aria-labelledby="eh-engagement-detail-title">
      <Container>
        <div className={styles.page}>
          <PageHead
            tone="brand"
            titleId="eh-engagement-detail-title"
            title={content.heading}
            breadcrumbs={
              <Breadcrumbs
                items={[
                  { label: content.breadcrumbEngagements, href: expertHubPaths.engagements },
                  { label: reference },
                ]}
                label={content.breadcrumbLabel}
              />
            }
            actions={
              <Tag variant={ENGAGEMENT_STATUS_TAG[engagement.status]} size="md">
                {engagementStatusLabel(engagement.status, locale)}
              </Tag>
            }
            strip={
              <div className={styles.heroStrip}>
                <dl className={styles.meta}>
                  {details?.programName != null && (
                    <div className={styles.metaItem}>
                      <dt className={styles.metaTerm}>{sharedContent.fields.programName}</dt>
                      {/* Single-language data from the request — rendered as given. */}
                      <dd className={styles.metaValue}>
                        <bdi>{details.programName}</bdi>
                      </dd>
                    </div>
                  )}
                  <div className={styles.metaItem}>
                    <dt className={styles.metaTerm}>{sharedContent.fields.reference}</dt>
                    <dd className={styles.metaValue}>
                      <bdi>{`${reference} — ${sharedContent.offers.slotLabel(engagement.slotNumber)}`}</bdi>
                    </dd>
                  </div>
                  <div className={styles.metaItem}>
                    <dt className={styles.metaTerm}>{content.confirmedLabel}</dt>
                    <dd className={styles.metaValue}>
                      {dates.format(new Date(engagement.confirmedAt))}
                    </dd>
                  </div>
                </dl>
                {/* F5/AC-1 — say what moved it, so nobody assumes someone did. */}
                <p className={styles.now}>
                  <Icon name="information-circle" size="sm" tone="inherit" decorative />
                  {content.statusExplanation[engagement.status]}
                </p>
              </div>
            }
          />

          {/* J-22/F3/AC-6 — an engagement that ended early carries its reason
              here, where the trainer will look, rather than only in a notice. */}
          {engagement.termination != null && (
            <TerminationSummary
              termination={engagement.termination}
              content={withdrawalCopy}
              locale={locale}
            />
          )}
          {withdrawn && engagement.termination == null && (
            <Alert tone="info" role="status" title={withdrawalCopy.withdraw.doneTitle}>
              {withdrawalCopy.withdraw.doneBody}
            </Alert>
          )}
          {withdrawError != null && !withdrawing && (
            <Alert tone="error" role="alert">
              {withdrawError}
            </Alert>
          )}

          {/* F1/AC-3 — FAST moved the dates; the new ones are what is shown. */}
          {engagement.scheduleChangedAt != null && (
            <Alert tone="warning" role="status" title={content.scheduleChangedTitle}>
              {content.scheduleChangedBody(dates.format(new Date(engagement.scheduleChangedAt)))}
            </Alert>
          )}

          {/* P-395 — the four sections as DS Tabs, in the journey's order; the
              withdrawal card stays below them, reachable from any tab. */}
          <Tabs
            label={content.tabsLabel}
            items={[
              {
                id: 'eh-engagement-tab-plan',
                label: content.detailsHeading,
                icon: <Icon name="presentation-01" size="sm" decorative />,
                content: (
                  <div className={styles.tabPanel}>
                    {/* ── F1/AC-1 — the request detail, unchanged ──────────────────── */}
                    <Panel
                      title={content.detailsHeading}
                      titleId="eh-engagement-plan"
                      icon="presentation-01"
                    >
                      <PlanDetailsList
                        details={details}
                        content={sharedContent}
                        locale={locale}
                        columns={4}
                      />
                      {/* BUG-042 — the prospectus lives here since the confirmed card
                went compact (P-395). */}
                      {details?.prospectus != null && (
                        <ProspectusFile
                          prospectus={details.prospectus}
                          content={sharedContent}
                          answered
                        />
                      )}
                      {/* UAT `BUG-079` — or the request, described in writing. */}
                      {details?.requestDescription != null && (
                        <RequestDescription
                          text={details.requestDescription}
                          content={sharedContent}
                        />
                      )}
                    </Panel>

                    {/* ── F2 — the link, or the venue ──────────────────────────────── */}
                    <Panel
                      title={content.locationHeading}
                      titleId="eh-engagement-location"
                      icon={remote ? 'presentation-online' : 'home-01'}
                    >
                      {remote ? (
                        <div className={styles.location}>
                          <Typography as="p" variant="text-md" weight="bold">
                            {content.onlineLabel}
                          </Typography>
                          {details?.meetingUrl == null ? (
                            <Typography as="p" variant="text-sm" color="muted">
                              {content.meetingUnavailable}
                            </Typography>
                          ) : (
                            <Link href={details.meetingUrl}>{content.joinAction}</Link>
                          )}
                        </div>
                      ) : (
                        <div className={styles.location}>
                          <Typography as="p" variant="text-md" weight="bold">
                            {content.venueLabel}
                          </Typography>
                          {details?.city != null && (
                            <Typography as="p" variant="text-md">
                              <bdi>{details.city}</bdi>
                            </Typography>
                          )}
                          <Typography as="p" variant="text-sm" color="muted">
                            {content.venueUnavailable}
                          </Typography>
                        </div>
                      )}
                    </Panel>
                  </div>
                ),
              },
              {
                id: 'eh-engagement-tab-enrolment',
                label: content.enrolmentHeading,
                icon: <Icon name="co-present" size="sm" decorative />,
                content: (
                  <div className={styles.tabPanel}>
                    {/* ── F3 — the enrollees ───────────────────────────────────────── */}
                    <Panel
                      title={content.enrolmentHeading}
                      titleId="eh-engagement-enrolment"
                      icon="co-present"
                      meta={
                        enrolment.available
                          ? content.enrolmentCount(enrolment.takers.length)
                          : undefined
                      }
                    >
                      {enrolment.available ? (
                        <>
                          {/* F3/AC-2 — the restriction is deliberate, and says so. */}
                          <Typography as="p" variant="text-sm" color="muted">
                            {content.namesOnlyNote}
                          </Typography>
                          {enrolment.takers.length === 0 ? (
                            <Typography as="p" variant="text-sm" color="muted">
                              {content.enrolmentEmpty}
                            </Typography>
                          ) : (
                            <ul className={styles.enrollees}>
                              {enrolment.takers.map((taker, index) => {
                                const name = locale === 'en' ? taker.nameEn : taker.nameAr;
                                return (
                                  // F3/AC-2 — keyed positionally: there is no identifier on
                                  // this type, and adding one just to key a list would be
                                  // adding data about a person the journey says we may not hold.
                                  <li
                                    key={`${String(index)}-${taker.nameAr}`}
                                    className={styles.enrollee}
                                  >
                                    <Avatar name={name} size="sm" decorative />
                                    <Typography as="span" variant="text-sm">
                                      <bdi>{name}</bdi>
                                    </Typography>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          <Typography as="p" variant="text-xs" color="muted">
                            {content.sourceNote}
                          </Typography>
                        </>
                      ) : (
                        <Typography as="p" variant="text-sm" color="muted">
                          {content.enrolmentUnavailable}
                        </Typography>
                      )}
                    </Panel>
                  </div>
                ),
              },
              {
                id: 'eh-engagement-tab-attendance',
                label: content.attendanceHeading,
                icon: <Icon name="task-daily-01" size="sm" decorative />,
                content: (
                  <div className={styles.tabPanel}>
                    {/* ── F4 — the attendance, per day ─────────────────────────────── */}
                    <Panel
                      title={content.attendanceHeading}
                      titleId="eh-engagement-attendance"
                      icon="task-daily-01"
                      flush={attendance.available && attendance.days.length > 0}
                    >
                      {!attendance.available ? (
                        <Typography as="p" variant="text-sm" color="muted">
                          {content.attendanceUnavailable}
                        </Typography>
                      ) : attendance.days.length === 0 ? (
                        <Typography as="p" variant="text-sm" color="muted">
                          {content.attendanceEmpty}
                        </Typography>
                      ) : (
                        <ul className={styles.rows}>
                          {attendance.days.map((day) => (
                            <li key={day.date} className={styles.row}>
                              <Typography as="span" variant="text-md">
                                {content.attendanceDay(
                                  dates.format(new Date(`${day.date}T00:00:00`)),
                                  decimals.format(day.present),
                                  decimals.format(day.absent)
                                )}
                              </Typography>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Panel>
                  </div>
                ),
              },
              {
                id: 'eh-engagement-tab-evaluations',
                label: content.evaluationsHeading,
                icon: <Icon name="give-star" size="sm" decorative />,
                content: (
                  <div className={styles.tabPanel}>
                    {/* ── F6 — MTM evaluations, whatever the status ────────────────── */}
                    <Panel
                      title={content.evaluationsHeading}
                      titleId="eh-engagement-evaluations"
                      icon="give-star"
                    >
                      {/* `02D` — raw MTM values, never presented as the calculated rating. */}
                      <div className={styles.infoBox}>
                        <Icon name="information-circle" size="sm" tone="information" decorative />
                        <Typography as="p" variant="text-sm">
                          {content.evaluationsNote}
                        </Typography>
                      </div>
                      {evaluations.available && evaluations.rating?.overall != null && (
                        <Typography as="p" variant="text-md" weight="bold">
                          {content.evaluationRating(
                            decimals.format(evaluations.rating.overall),
                            decimals.format(evaluations.rating.responseCount)
                          )}
                        </Typography>
                      )}
                      {!evaluations.available ? (
                        <Typography as="p" variant="text-sm" color="muted">
                          {content.evaluationsUnavailable}
                        </Typography>
                      ) : evaluations.items.length === 0 ? (
                        <Typography as="p" variant="text-sm" color="muted">
                          {content.evaluationsEmpty}
                        </Typography>
                      ) : (
                        <ul className={styles.evaluations}>
                          {evaluations.items.map((evaluation) => (
                            <li key={evaluation.evaluationId} className={styles.evaluation}>
                              <Typography as="span" variant="text-md" weight="bold">
                                {content.evaluationValue(
                                  decimals.format(evaluation.rawValue),
                                  decimals.format(evaluation.scaleLow),
                                  decimals.format(evaluation.scaleHigh)
                                )}
                              </Typography>
                              {/* F6/AC-3 — the programme is on the record, not inferred. */}
                              <Typography as="span" variant="text-sm" color="muted">
                                <bdi>{content.evaluationProgram(evaluation.programName)}</bdi>
                              </Typography>
                              <Typography as="span" variant="text-xs" color="muted">
                                {content.evaluationReceived(
                                  dates.format(new Date(evaluation.receivedAt))
                                )}
                              </Typography>
                              {evaluation.comment != null && (
                                <Typography as="p" variant="text-sm">
                                  <bdi>{evaluation.comment}</bdi>
                                </Typography>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </Panel>
                  </div>
                ),
              },
            ]}
          />

          {/* ── J-22/F1 — withdrawing, while there is still time ─────────── */}
          <Panel
            title={withdrawalCopy.withdraw.heading}
            titleId="eh-engagement-withdraw"
            icon="logout-03"
            tone="warning"
            actions={
              canTerminate(engagement.status) ? (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setWithdrawError(null);
                    setWithdrawing(true);
                  }}
                >
                  {withdrawalCopy.withdraw.action}
                </Button>
              ) : undefined
            }
          >
            <Typography as="p" variant="text-sm" color="muted">
              {canTerminate(engagement.status)
                ? withdrawalCopy.withdraw.intro
                : withdrawalCopy.withdraw.unavailable}
            </Typography>
          </Panel>

          {/* P-395 — the withdrawal is a DS dialog (focus trapped, returned to
              the card's button on close). The panel inside is the one staff
              de-linking uses inline, in its opt-in dialog layout. */}
          <Modal
            open={canTerminate(engagement.status) && withdrawing}
            onClose={() => setWithdrawing(false)}
            title={withdrawalCopy.withdraw.heading}
            dismissLabel={withdrawalCopy.withdraw.cancel}
            icon={<Icon name="logout-03" size="sm" decorative />}
          >
            <TerminationPanel
              layout="dialog"
              heading={withdrawalCopy.withdraw.heading}
              intro={withdrawalCopy.withdraw.intro}
              /* A failure the dialog stays open for is said inside it. */
              before={
                withdrawError != null ? (
                  <Alert tone="error" role="alert">
                    {withdrawError}
                  </Alert>
                ) : undefined
              }
              reasonLegend={withdrawalCopy.withdraw.reasonLegend}
              reasons={TRAINER_WITHDRAWAL_REASONS.map((reason) => ({
                value: reason,
                label: withdrawalCopy.withdraw.reasons[reason],
              }))}
              otherValue="other"
              noteLabel={withdrawalCopy.withdraw.noteLabel}
              noteHint={withdrawalCopy.withdraw.noteHint}
              warning={withdrawalCopy.withdraw.warning}
              confirmLabel={withdrawalCopy.withdraw.confirm}
              cancelLabel={withdrawalCopy.withdraw.cancel}
              errors={{
                'reason-required': withdrawalCopy.errors.reasonRequired,
                'note-required': withdrawalCopy.errors.noteRequired,
              }}
              busy={withdrawBusy}
              onConfirm={withdraw}
              onCancel={() => setWithdrawing(false)}
            />
          </Modal>

          <div className={styles.actions}>
            <Button
              variant="secondary"
              size="md"
              href={expertHubPaths.engagements}
              iconStart={<Icon name="sidebar-right" size="sm" decorative />}
            >
              {content.errors.back}
            </Button>
          </div>
        </div>
      </Container>
    </Section>
  );
}
