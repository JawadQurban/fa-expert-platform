import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearExpertHubSession,
  expectNoA11yViolations,
  renderExpertHubAt,
  screen,
  seedExpertHubSession,
  within,
} from '../../test/renderExpertHub';
import { expertHubPaths } from '../../app/router/paths';
import { setInterviewServiceForTesting } from './interviewService';
import { createMockInterviewProvider } from './mockInterviewProvider';
import type { MockInterviewProviderOptions } from './mockInterviewProvider';
import type { PostInterviewDecisionInput } from './interview.types';
import { fillSlot } from './slotTestUtils';
import { getInterviewsContent } from './interviews.content';
import { MOCK_INTERVIEW_MODEL } from './mockInterviewModel';
import { arNumber, numberFormatter } from '../../shared/formatting';

/**
 * EH-INT-04 — Interview Evaluation & Post-Interview Decision (J-07) and the
 * staff-side reschedule (J-06/F4). The tests target the journey's acceptance
 * criteria: per-service independent scoring, non-attendance exclusion, the
 * "all members must respond" gate (`BR-0220`), reason-gated direct rejection,
 * and ticket retention across a reschedule.
 */

const content = getInterviewsContent('ar');

/** A multi-service application (trainer + consultant) with an interview. */
const APPLICATION_ID = 'app-3001';

function injectProvider(options: MockInterviewProviderOptions = {}) {
  setInterviewServiceForTesting(createMockInterviewProvider({ latencyMs: 0, ...options }));
}

/** SR-Int-Result-v2 (P-395) — the two whole-request decision buttons. */
function forwardButton() {
  return screen.getByRole('button', { name: content.decision.forward });
}

function rejectButton() {
  return screen.getByRole('button', { name: content.decision.rejectDirect });
}

async function renderInterview() {
  seedExpertHubSession(['internal']);
  const result = renderExpertHubAt(expertHubPaths.internalApplicationInterview(APPLICATION_ID));
  // The page chunk loads lazily; the first render in a file can pass 1s under load.
  await screen.findByRole('heading', { level: 1 }, { timeout: 5000 });
  return result;
}

describe('EH-INT-04 — Interview Evaluation & Post-Interview Decision', () => {
  beforeEach(() => {
    clearExpertHubSession();
    injectProvider();
  });

  afterEach(() => {
    setInterviewServiceForTesting(null);
  });

  it('shows the interview ticket with its number and the accepted services (J-06/F2)', async () => {
    await renderInterview();
    expect(await screen.findByText(/INT-/)).toBeInTheDocument();
    // The ticket lists the accepted services as one joined value.
    expect(
      screen.getByText(`${content.services.trainer}، ${content.services.consultant}`)
    ).toBeInTheDocument();
  });

  it('shows staff the applicant’s request for other times, with its note (J-06/F1/AC-3)', async () => {
    const base = createMockInterviewProvider({ latencyMs: 0 });
    setInterviewServiceForTesting({
      ...base,
      getInterviewDetail: async (applicationId) => {
        const result = await base.getInterviewDetail(applicationId);
        return result.ok
          ? {
              ok: true,
              value: {
                ...result.value,
                rescheduleRequest: { requestedAt: '2026-07-27T09:00:00Z', note: 'مساءً فقط' },
              },
            }
          : result;
      },
    });
    await renderInterview();
    expect(await screen.findByText(content.ticket.rescheduleRequestedTitle)).toBeInTheDocument();
    expect(
      screen.getByText(content.ticket.rescheduleRequestedBody('مساءً فقط'))
    ).toBeInTheDocument();
  });

  it('does not fabricate a Teams link while the integration is undefined (J-06 open item)', async () => {
    // Before the interview: once it is over there is no link to wait for
    // (BUG-053), so the pending note is not shown either.
    injectProvider({ now: new Date('2026-07-20T09:00:00Z').getTime() });
    await renderInterview();
    expect(await screen.findByText(content.ticket.meetingPending)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: content.ticket.join })).not.toBeInTheDocument();
  });

  it('lists committee responses and names who is still outstanding (BR-0220)', async () => {
    await renderInterview();
    const list = await screen.findByRole('list', { name: content.committee.heading });
    expect(within(list).getByText(content.committee.states.submitted)).toBeInTheDocument();
    // The seeded committee has one member who did not attend and one pending.
    expect(within(list).getByText(content.committee.states['did-not-attend'])).toBeInTheDocument();
    expect(within(list).getByText(content.committee.states.pending)).toBeInTheDocument();
  });

  it('withholds the result entirely until every member has responded (F2/AC-1)', async () => {
    await renderInterview();
    expect(await screen.findByText(content.result.pendingTitle)).toBeInTheDocument();
    // No average is rendered — not even a partial one.
    expect(screen.queryByText(content.result.description)).not.toBeInTheDocument();
  });

  it('blocks the post-interview decision while the result is pending (BR-0220)', async () => {
    await renderInterview();
    expect(await screen.findByText(content.decision.blockedTitle)).toBeInTheDocument();
    expect(forwardButton()).toBeDisabled();
    expect(rejectButton()).toBeDisabled();
  });

  it('requires every axis before submitting, but not a recommendation (F1/AC-1, AC-2)', async () => {
    const { user } = await renderInterview();
    await user.click(await screen.findByRole('button', { name: content.evaluation.submit }));

    const errors = await screen.findByRole('alert');
    const firstAxis = MOCK_INTERVIEW_MODEL.axes[0];
    expect(
      within(errors).getAllByText(
        content.evaluation.errors['axis-score-missing'](firstAxis.label.ar)
      )
    ).not.toHaveLength(0);
    expect(within(errors).queryByText(/التوصية/)).not.toBeInTheDocument();
  });

  it('offers the approved named 1–5 levels inline for every criterion (J-07 rating scale, P-395)', async () => {
    const { user } = await renderInterview();
    const trainerBlock = await screen.findByRole('region', {
      name: content.evaluation.serviceHeading(content.services.trainer),
    });
    const firstAxis = MOCK_INTERVIEW_MODEL.axes[0];
    // SR-Int-Evaluate-v2 — a radio row per criterion, not a dropdown.
    const group = within(trainerBlock).getByRole('group', {
      name: new RegExp(content.evaluation.axisScoreLabel(firstAxis.label.ar)),
    });
    const digits = numberFormatter('ar');
    const levels = MOCK_INTERVIEW_MODEL.ratingScale ?? [];
    expect(within(group).getAllByRole('radio')).toHaveLength(levels.length);
    for (const level of levels) {
      expect(
        within(group).getByRole('radio', {
          name: content.evaluation.ratingOption(digits.format(level.score), level.label.ar),
        })
      ).toBeInTheDocument();
    }
    const top = levels[levels.length - 1];
    const choice = within(group).getByRole('radio', {
      name: content.evaluation.ratingOption(digits.format(top.score), top.label.ar),
    });
    await user.click(choice);
    expect(choice).toBeChecked();
  });

  it('marks each service Passed at the 70% pass mark, and forwarding stays available', async () => {
    injectProvider({ allResponded: true, viewer: { canEvaluate: false } });
    await renderInterview();
    const threshold = arNumber(70);
    // trainer (84 + 80) / 2 = 82 and consultant (76 + 64) / 2 = 70 — both pass.
    expect(await screen.findAllByText(content.result.thresholdMet(threshold))).toHaveLength(2);
    expect(screen.getByText(content.result.thresholdNote)).toBeInTheDocument();
    // P-395 — one decision for the whole request.
    expect(forwardButton()).toBeEnabled();
  });

  it('BUG-033: the pass mark is advisory — forwarding stays open when no service passed', async () => {
    // trainer (84 + 40) / 2 = 62 and consultant (76 + 50) / 2 = 63 — neither passes.
    injectProvider({
      allResponded: true,
      lastScores: { trainer: 40, consultant: 50 },
      viewer: { canEvaluate: false },
    });
    await renderInterview();
    const threshold = arNumber(70);
    expect(await screen.findAllByText(content.result.thresholdNotMet(threshold))).toHaveLength(2);
    expect(screen.getByText(content.decision.noPassTitle)).toBeInTheDocument();
    expect(forwardButton()).toBeEnabled();
    expect(rejectButton()).toBeEnabled();
  });

  it('names the services forwarded below the pass mark', async () => {
    // trainer (84 + 80) / 2 = 82 passes; consultant (76 + 50) / 2 = 63 does not.
    injectProvider({
      allResponded: true,
      lastScores: { trainer: 80, consultant: 50 },
      viewer: { canEvaluate: false },
    });
    const { user } = await renderInterview();
    await user.click(await screen.findByRole('button', { name: content.decision.forward }));
    const dialog = await screen.findByRole('dialog', { name: content.referDialog.title });
    expect(
      within(dialog).getByText(content.referDialog.notPassedNote(content.services.consultant))
    ).toBeInTheDocument();
  });

  it('scores each accepted service in its own block (F1/AC-2)', async () => {
    await renderInterview();
    expect(
      await screen.findByRole('heading', {
        name: content.evaluation.serviceHeading(content.services.trainer),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: content.evaluation.serviceHeading(content.services.consultant),
      })
    ).toBeInTheDocument();
  });

  it('records non-attendance as an exclusion, not a zero (F1/AC-3, F2/AC-2)', async () => {
    const { user } = await renderInterview();

    await user.click(await screen.findByRole('button', { name: content.evaluation.didNotAttend }));
    const dialog = await screen.findByRole('dialog', { name: content.didNotAttendDialog.title });
    expect(within(dialog).getByText(content.didNotAttendDialog.body)).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: content.didNotAttendDialog.confirm })
    );

    expect(
      await screen.findByText(content.evaluation.nonAttendanceRecordedTitle)
    ).toBeInTheDocument();
    // That was the last outstanding member, so the result now exists and states
    // the exclusion explicitly rather than hiding it.
    expect(await screen.findByText(content.result.excludedNote)).toBeInTheDocument();
  });

  it('SR-Int-Refer-v2: forwards the whole request, sending every service as forwarded (F3/AC-1, P-395)', async () => {
    const base = createMockInterviewProvider({
      latencyMs: 0,
      allResponded: true,
      viewer: { canEvaluate: false },
    });
    const sent: PostInterviewDecisionInput[] = [];
    setInterviewServiceForTesting({
      ...base,
      submitDecision: (applicationId, input) => {
        sent.push(input);
        return base.submitDecision(applicationId, input);
      },
    });
    const { user } = await renderInterview();
    await user.click(await screen.findByRole('button', { name: content.decision.forward }));

    const dialog = await screen.findByRole('dialog', { name: content.referDialog.title });
    expect(within(dialog).getByText(content.referDialog.body)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: content.referDialog.confirm }));

    expect(await screen.findByText(content.recorded.forwardTitle)).toBeInTheDocument();
    // P-384 still holds on the server: one entry per covered service, in one call.
    expect(sent).toEqual([
      {
        services: [
          { service: 'trainer', kind: 'forward' },
          { service: 'consultant', kind: 'forward' },
        ],
      },
    ]);
    expect(
      screen.getByText(content.recorded.serviceForwarded(content.services.trainer))
    ).toBeInTheDocument();
    expect(
      screen.getByText(content.recorded.serviceForwarded(content.services.consultant))
    ).toBeInTheDocument();
  });

  it('SR-Int-Reject-v2: rejects the whole request with the reason chosen inside the dialog (BR-0219)', async () => {
    injectProvider({ allResponded: true, viewer: { canEvaluate: false } });
    const { user } = await renderInterview();
    await user.click(await screen.findByRole('button', { name: content.decision.rejectDirect }));

    const dialog = await screen.findByRole('dialog', { name: content.rejectDialog.title });
    expect(within(dialog).getByText(content.rejectDialog.body)).toBeInTheDocument();
    // The reason is required before anything is sent.
    await user.click(within(dialog).getByRole('button', { name: content.rejectDialog.confirm }));
    expect(
      await within(dialog).findByText(content.rejectDialog.reasonRequired)
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('combobox', { name: /سبب الرفض/ }));
    await user.click(
      await screen.findByRole('option', {
        name: content.rejectionReasons['insufficient-experience'],
      })
    );
    await user.click(within(dialog).getByRole('button', { name: content.rejectDialog.confirm }));

    expect(await screen.findByText(content.recorded.rejectTitle)).toBeInTheDocument();
    for (const service of ['trainer', 'consultant'] as const) {
      expect(
        screen.getByText(
          content.recorded.serviceRejected(
            content.services[service],
            content.rejectionReasons['insufficient-experience']
          )
        )
      ).toBeInTheDocument();
    }
  });

  it('SR-Int-Reject-v2: with an exempted service the rejection is partial, and the dialog says so (J-08)', async () => {
    const base = createMockInterviewProvider({
      latencyMs: 0,
      allResponded: true,
      viewer: { canEvaluate: false },
    });
    setInterviewServiceForTesting({
      ...base,
      getInterviewDetail: async (applicationId) => {
        const result = await base.getInterviewDetail(applicationId);
        return result.ok
          ? {
              ok: true,
              value: {
                ...result.value,
                acceptedServices: ['trainer'],
                exemptedServices: ['consultant'],
              },
            }
          : result;
      },
    });
    const { user } = await renderInterview();
    await user.click(await screen.findByRole('button', { name: content.decision.rejectDirect }));
    const dialog = await screen.findByRole('dialog', { name: content.rejectDialog.title });
    expect(
      within(dialog).getByText(content.rejectDialog.rejected(content.services.trainer))
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(content.rejectDialog.exemptedStay(content.services.consultant))
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(content.rejectDialog.body)).not.toBeInTheDocument();
  });

  it('hides the decision panel from a member who is not the decision-maker (BR-0208)', async () => {
    injectProvider({ allResponded: true, viewer: { canDecide: false, canEvaluate: false } });
    await renderInterview();
    await screen.findByRole('heading', { level: 1 });
    expect(
      screen.queryByRole('button', { name: content.decision.forward })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: content.decision.rejectDirect })
    ).not.toBeInTheDocument();
  });

  it('J-07/F3/AC-3: a full committee no-show says so, and offers reschedule and rejection', async () => {
    injectProvider({
      allResponded: true,
      viewer: { canDecide: true, canReject: true, canReschedule: true, fullNoShow: true },
    });
    await renderInterview();
    expect(await screen.findByText(content.decision.noShowTitle)).toBeInTheDocument();
    // SR-Int-NoShow-v2 — the decision card offers «رفض مباشر» + «إعادة الجدولة».
    const card = screen.getByRole('region', { name: content.decision.heading });
    expect(
      within(card).getByRole('button', { name: content.ticket.reschedule })
    ).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: content.decision.rejectDirect })).toBeEnabled();
    expect(
      within(card).queryByRole('button', { name: content.decision.forward })
    ).not.toBeInTheDocument();
  });

  it('J-07/F3/AC-4: before the rescheduled interview, rejection stays available and forwarding does not', async () => {
    injectProvider({ viewer: { canDecide: false, canReject: true, canEvaluate: false } });
    await renderInterview();
    expect(await screen.findByText(content.decision.rejectOnlyTitle)).toBeInTheDocument();
    expect(forwardButton()).toBeDisabled();
    expect(rejectButton()).toBeEnabled();
  });

  it('keeps the same interview number after a staff reschedule (J-06/F4/AC-6)', async () => {
    const { user } = await renderInterview();
    const ticketNumber = (await screen.findByText(/INT-/)).textContent;

    await user.click(screen.getByRole('button', { name: content.ticket.reschedule }));
    const dialog = await screen.findByRole('dialog', { name: content.rescheduleDialog.title });
    expect(within(dialog).getByText(content.rescheduleDialog.ticketRetained)).toBeInTheDocument();

    // Confirming with no slot is refused.
    await user.click(
      within(dialog).getByRole('button', { name: content.rescheduleDialog.confirm })
    );
    expect(await screen.findByText(content.rescheduleDialog.slotRequired)).toBeInTheDocument();

    await fillSlot(user, dialog, {
      slot: content.rescheduleDialog.slotLabel(1),
      date: content.rescheduleDialog.slotDateLabel,
      time: content.rescheduleDialog.slotTimeLabel,
    });
    await user.click(
      within(dialog).getByRole('button', { name: content.rescheduleDialog.confirm })
    );

    expect(await screen.findByText(content.ticket.rescheduledCount(1))).toBeInTheDocument();
    expect(screen.getByText(/INT-/).textContent).toBe(ticketNumber);
  });

  it('RUN-021: proposes the time as entered and leaves it for the applicant to pick', async () => {
    const base = createMockInterviewProvider({ latencyMs: 0 });
    const sent: string[][] = [];
    setInterviewServiceForTesting({
      ...base,
      requestReschedule: (applicationId, input) => {
        sent.push([...input.slots]);
        return base.requestReschedule(applicationId, input);
      },
    });
    const { user } = await renderInterview();
    await user.click(await screen.findByRole('button', { name: content.ticket.reschedule }));
    const dialog = await screen.findByRole('dialog', { name: content.rescheduleDialog.title });
    // P-395 — the DS DatePicker's day plus the time: the same local value as before.
    const local = await fillSlot(user, dialog, {
      slot: content.rescheduleDialog.slotLabel(1),
      date: content.rescheduleDialog.slotDateLabel,
      time: content.rescheduleDialog.slotTimeLabel,
    });
    await user.click(
      within(dialog).getByRole('button', { name: content.rescheduleDialog.confirm })
    );

    // The wall-clock 09:00 the person typed, as the instant they meant —
    // never the bare value the server would read as 09:00 UTC.
    await screen.findByText(content.ticket.phases['awaiting-selection']);
    expect(sent).toEqual([[new Date(local).toISOString()]]);
    // Proposed, not fixed: the head says the applicant has yet to pick.
    expect(
      screen.getByText((text) => text.startsWith(content.ticket.awaitingSelection('')))
    ).toBeInTheDocument();
    // RUN-002 — the member is told why they cannot evaluate, not that they
    // are off the panel.
    expect(
      screen.getByText(content.evaluation.blocked['awaiting-selection'].title)
    ).toBeInTheDocument();
    expect(screen.queryByText(content.evaluation.notAMemberTitle)).not.toBeInTheDocument();
  });

  it('RUN-002: a member who already evaluated is told so, not that they are not a member', async () => {
    injectProvider({ viewer: { memberId: 'stf-01' } });
    await renderInterview();
    expect(
      await screen.findByText(content.evaluation.blocked['already-responded'].title)
    ).toBeInTheDocument();
    expect(screen.queryByText(content.evaluation.notAMemberTitle)).not.toBeInTheDocument();
  });

  it('RUN-036: the evaluation waits for the interview to start', async () => {
    injectProvider({ now: new Date('2026-07-20T09:00:00Z').getTime() });
    await renderInterview();
    expect(
      await screen.findByText(content.evaluation.blocked['not-started'].title)
    ).toBeInTheDocument();
    expect(screen.getByText(content.ticket.phases.scheduled)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: content.evaluation.submit })
    ).not.toBeInTheDocument();
  });

  it('BUG-032: an interview whose time has passed reads as ended', async () => {
    await renderInterview();
    expect(await screen.findByText(content.ticket.phases.ended)).toBeInTheDocument();
  });

  it('BUG-053: an ended interview offers no way into the meeting, and says it ended', async () => {
    injectProvider({ meetingUrl: 'https://teams.microsoft.com/l/meetup-join/ended' });
    await renderInterview();
    expect(await screen.findByText(content.ticket.endedTitle)).toBeInTheDocument();
    expect(screen.getByText(content.ticket.endedBody)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: content.ticket.join })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: content.ticket.join })).not.toBeInTheDocument();
  });

  it('BUG-053: before the interview the meeting link is offered as usual', async () => {
    injectProvider({
      now: new Date('2026-07-20T09:00:00Z').getTime(),
      meetingUrl: 'https://teams.microsoft.com/l/meetup-join/ahead',
    });
    await renderInterview();
    expect(await screen.findByRole('link', { name: content.ticket.join })).toHaveAttribute(
      'href',
      'https://teams.microsoft.com/l/meetup-join/ahead'
    );
    expect(screen.queryByText(content.ticket.endedTitle)).not.toBeInTheDocument();
  });

  it('BUG-056: a reschedule slot inside the next hour is refused with a clear message', async () => {
    const sent: string[][] = [];
    const base = createMockInterviewProvider({ latencyMs: 0 });
    setInterviewServiceForTesting({
      ...base,
      requestReschedule: (applicationId, input) => {
        sent.push([...input.slots]);
        return base.requestReschedule(applicationId, input);
      },
    });
    const { user } = await renderInterview();
    await user.click(await screen.findByRole('button', { name: content.ticket.reschedule }));
    const dialog = await screen.findByRole('dialog', { name: content.rescheduleDialog.title });
    // Twenty minutes from now, as the picker's local wall-clock value.
    const soon = new Date(Date.now() + 20 * 60_000);
    // Today, at that time (still too soon past 23:00 when the clock would wrap).
    const time =
      soon.getDate() === new Date().getDate()
        ? `${String(soon.getHours()).padStart(2, '0')}:${String(soon.getMinutes()).padStart(2, '0')}`
        : '23:59';
    await fillSlot(
      user,
      dialog,
      {
        slot: content.rescheduleDialog.slotLabel(1),
        date: content.rescheduleDialog.slotDateLabel,
        time: content.rescheduleDialog.slotTimeLabel,
      },
      { time, today: true }
    );
    // Said next to the slot as soon as it is entered…
    expect(within(dialog).getAllByText(content.rescheduleDialog.slotTooSoon)).toHaveLength(1);
    await user.click(
      within(dialog).getByRole('button', { name: content.rescheduleDialog.confirm })
    );
    // …again in the dialog's own error on sending, and the request never leaves.
    expect(within(dialog).getAllByText(content.rescheduleDialog.slotTooSoon)).toHaveLength(2);
    expect(sent).toEqual([]);
  });

  it('BUG-056: the server refusing a slot as too soon is named in the dialog', async () => {
    const base = createMockInterviewProvider({ latencyMs: 0 });
    setInterviewServiceForTesting({
      ...base,
      requestReschedule: () =>
        Promise.resolve({ ok: false, error: { status: 400, message: 'slot-too-soon' } }),
    });
    const { user } = await renderInterview();
    await user.click(await screen.findByRole('button', { name: content.ticket.reschedule }));
    const dialog = await screen.findByRole('dialog', { name: content.rescheduleDialog.title });
    await fillSlot(user, dialog, {
      slot: content.rescheduleDialog.slotLabel(1),
      date: content.rescheduleDialog.slotDateLabel,
      time: content.rescheduleDialog.slotTimeLabel,
    });
    await user.click(
      within(dialog).getByRole('button', { name: content.rescheduleDialog.confirm })
    );
    expect(
      await within(dialog).findByText(content.rescheduleDialog.slotTooSoon)
    ).toBeInTheDocument();
  });

  it('RUN-036: shows each member’s response without having to open anything', async () => {
    await renderInterview();
    const list = await screen.findByRole('list', { name: content.committee.heading });
    expect(list.closest('details')).toHaveAttribute('open');
  });

  it('tells a non-member they cannot evaluate rather than showing an inert form', async () => {
    injectProvider({ viewer: { canEvaluate: false, memberId: null } });
    await renderInterview();
    expect(await screen.findByText(content.evaluation.notAMemberTitle)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: content.evaluation.submit })
    ).not.toBeInTheDocument();
  });

  it('renders a not-found state for an application with no interview', async () => {
    seedExpertHubSession(['internal']);
    renderExpertHubAt(expertHubPaths.internalApplicationInterview('app-does-not-exist'));
    expect(await screen.findByText(content.errors.notFoundTitle)).toBeInTheDocument();
  });

  it('surfaces a load failure with a retry affordance', async () => {
    injectProvider({ failWith: { status: 500, message: 'boom' } });
    seedExpertHubSession(['internal']);
    renderExpertHubAt(expertHubPaths.internalApplicationInterview(APPLICATION_ID));
    expect(await screen.findByText(content.errors.loadTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: content.errors.retry })).toBeInTheDocument();
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = await renderInterview();
    await expectNoA11yViolations(container);
  });
});
