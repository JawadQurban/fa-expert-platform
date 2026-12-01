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
import { setAssignmentServiceForTesting } from './assignmentService';
import { createMockAssignmentProvider } from './mockAssignmentProvider';
import type { MockAssignmentProviderOptions } from './mockAssignmentProvider';
import { getAssignmentsContent } from './assignments.content';
import { moveItem } from './rankOrder';
import type { ProspectiveTrainerDto } from './prospectiveTrainer.types';
import {
  CANDIDATES_PER_SLOT,
  candidatesGoingForward,
  isFullRejection,
  poolSizeFor,
  validatePool,
  validatePoolDecision,
  type PoolMemberDto,
} from './matching.types';

const content = getAssignmentsContent('ar');
const copy = content.matching;

function injectProvider(options: MockAssignmentProviderOptions = {}) {
  setAssignmentServiceForTesting(createMockAssignmentProvider({ latencyMs: 0, ...options }));
}

/** The seeded request: 2 trainers needed → a pool of exactly 6. */
const REQUEST = 'asg-001';

async function renderMatching(options: MockAssignmentProviderOptions = {}) {
  if (Object.keys(options).length > 0) {
    setAssignmentServiceForTesting(null);
    injectProvider(options);
  }
  seedExpertHubSession(['internal']);
  const result = renderExpertHubAt(expertHubPaths.internalAssignmentMatching(REQUEST));
  await screen.findByRole('heading', { level: 1, name: copy.heading });
  return result;
}

/** Run the engine and select the first `count` ranked candidates. */
async function runAndSelect(
  user: Awaited<ReturnType<typeof renderMatching>>['user'],
  count: number
) {
  await user.click(screen.getByRole('button', { name: copy.runEngine }));
  await screen.findByText(/نسخة مبدئية/);
  const boxes = screen.getAllByRole('checkbox');
  for (let index = 0; index < count; index += 1) {
    await user.click(boxes[index]);
  }
}

describe('EH-INT-09 — Matching & Nomination (J-17)', () => {
  beforeEach(() => {
    clearExpertHubSession();
    injectProvider();
  });

  afterEach(() => {
    setAssignmentServiceForTesting(null);
  });

  /* ── the pool-size rule, stated and enforced ───────────────────────────── */

  it('J-17/F2/AC-2: three candidates per required slot — the arithmetic is stated up front', async () => {
    await renderMatching();
    expect(screen.getByText(copy.poolSizeNote(2, 6))).toBeInTheDocument();
  });

  it('J-17/F2/AC-2: exactly that many — no fewer, no more, on either path', () => {
    expect(CANDIDATES_PER_SLOT).toBe(3);
    expect(poolSizeFor(2)).toBe(6);
    expect(validatePool(['a', 'b', 'c', 'd', 'e'], 2)).toContain('pool-size-wrong');
    expect(validatePool(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 2)).toContain('pool-size-wrong');
    expect(validatePool(['a', 'b', 'c', 'd', 'e', 'f'], 2)).toEqual([]);
  });

  it('the send action stays unavailable until the pool is exactly the right size', async () => {
    const { user } = await renderMatching();
    await runAndSelect(user, 5);
    expect(screen.getByRole('button', { name: copy.sendPool })).toBeDisabled();
    const boxes = screen.getAllByRole('checkbox');
    await user.click(boxes[5]);
    expect(screen.getByRole('button', { name: copy.sendPool })).toBeEnabled();
  });

  /* ── F2/AC-1 — UAT BUG-039: find ONE specific trainer by name, and pick them ── */

  it('BUG-039: a name typed without its exact spelling is found, picked under the search box, and stays named', async () => {
    const { user } = await renderMatching();
    const search = screen.getByRole('searchbox', { name: copy.manualSearchLabel });

    // «ساره» with a ha, no honorific — the stored name is «د. سارة العتيبي».
    await user.type(search, 'ساره العتيبي');
    const results = await screen.findByRole('list', { name: copy.manualResultsLabel });
    await user.click(within(results).getByRole('checkbox', { name: 'د. سارة العتيبي' }));
    const selection = screen.getByRole('list', { name: copy.selectedHeading });
    expect(within(selection).getByText('د. سارة العتيبي')).toBeInTheDocument();
    expect(screen.getByText(copy.selectedCount(1, 6))).toBeInTheDocument();

    // `P-388` — a match the rules rule out is shown with its reason, and staff
    // may still pick them.
    await user.clear(search);
    await user.type(search, 'عبير');
    await screen.findByText(copy.manualExcludedNote);
    expect(screen.getByText(copy.exclusionReasons['file-status'])).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'أ. عبير الشهري' }));
    expect(within(selection).getByText('أ. عبير الشهري')).toBeInTheDocument();
    expect(screen.getByText(copy.selectedCount(2, 6))).toBeInTheDocument();
    await user.click(
      within(selection).getByRole('button', { name: copy.removeSelected('أ. عبير الشهري') })
    );
    // ...except someone already booked on those dates.
    await user.clear(search);
    await user.type(search, 'طارق');
    await screen.findByText(copy.exclusionReasons['schedule-conflict']);
    expect(screen.getByRole('checkbox', { name: 'أ. طارق الزهراني' })).toBeDisabled();
    // The earlier pick is still named in the selection after the new search.
    expect(within(selection).getByText('د. سارة العتيبي')).toBeInTheDocument();

    // Nobody by that name: said, not left blank.
    await user.clear(search);
    await user.type(search, 'لا أحد');
    expect(await screen.findByText(copy.manualNoResults('لا أحد'))).toBeInTheDocument();

    // And the pick can be undone from the selection itself.
    await user.click(
      within(selection).getByRole('button', { name: copy.removeSelected('د. سارة العتيبي') })
    );
    expect(screen.getByText(copy.selectedCount(0, 6))).toBeInTheDocument();
    await expectNoA11yViolations(document.body);
  });

  /* ── F1 — the engine ───────────────────────────────────────────────────── */

  it('J-17/F1/AC-2: a candidate failing ANY exclusionary criterion is excluded entirely, with the reason shown', async () => {
    const { user } = await renderMatching();
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    await screen.findByText(copy.excludedHeading);

    // Both exclusionary rows are demonstrated by the seed — and only those two
    // exist (owner ruling, UAT `BUG-038`).
    expect(screen.getByText(copy.exclusionReasons['schedule-conflict'])).toBeInTheDocument();
    expect(screen.getByText(copy.exclusionReasons['file-status'])).toBeInTheDocument();
    expect(Object.keys(copy.exclusionReasons)).toEqual([
      'schedule-conflict',
      'file-status',
      'not-accredited',
    ]);

    // An excluded candidate is NOT selectable — not merely ranked last.
    const excluded = screen.getByText(copy.excludedHeading).closest('div') as HTMLElement;
    expect(within(excluded).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('UAT BUG-038: a different specialization or city lowers the score and never excludes', async () => {
    const { user } = await renderMatching();
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    await screen.findByText(copy.excludedHeading);
    const excluded = screen.getByText(copy.excludedHeading).closest('div') as HTMLElement;
    // The seed's cyber-security specialist and its Jeddah-based trainer are
    // ranked, selectable candidates.
    for (const name of ['أ. ماجد الحربي', 'د. لمياء السالم']) {
      expect(screen.getByRole('checkbox', { name })).toBeInTheDocument();
      expect(within(excluded).queryByText(name)).not.toBeInTheDocument();
    }
  });

  it('J-17/F1/AC-3: the weighted breakdown behind each rank is visible, and no weight excludes anyone', async () => {
    const { user } = await renderMatching();
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    await screen.findByText(/نسخة مبدئية/);
    // Every weighted criterion is named beside the candidates it ranked.
    for (const criterion of [
      'specialization',
      'location',
      'language',
      'delivery-mode',
      'evaluation',
      'availability',
    ] as const) {
      expect(screen.getAllByText(new RegExp(copy.criteria[criterion])).length).toBeGreaterThan(0);
    }
    // A trainer who delivers in neither the plan's language nor its mode — or
    // in another specialization or city — still appears: a weighted criterion
    // cannot remove anyone on its own.
    expect(screen.getAllByRole('checkbox').length).toBe(8);
  });

  it('DM-GAP-05: the matching model is named as unapproved configuration', async () => {
    const { user } = await renderMatching();
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    expect(await screen.findByText(copy.modelVersion(''))).toBeInTheDocument();
  });

  it('J-17/F1/AC-4: one cycle produces one pool sized to the headcount, not one per slot', async () => {
    const { user } = await renderMatching();
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    await screen.findByText(/نسخة مبدئية/);
    // A single ranked list (every eligible trainer), not two lists of three.
    expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    expect(screen.getByText(copy.selectedCount(0, 6))).toBeInTheDocument();
  });

  /* ── F3 — sending ──────────────────────────────────────────────────────── */

  it('J-17/F3/AC-1: the pool is sent as one batch — there is no per-candidate send', async () => {
    const { user } = await renderMatching();
    await runAndSelect(user, 6);
    expect(screen.getByText(copy.sendNote)).toBeInTheDocument();
    // Exactly one send control, for the whole pool.
    expect(screen.getAllByRole('button', { name: copy.sendPool })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: copy.sendPool }));
    expect(await screen.findByText(copy.poolSentTitle)).toBeInTheDocument();
  });

  it('J-17/F3/AC-2: each candidate carries their price and a link to their identity card', async () => {
    const { user } = await renderMatching();
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    await screen.findByText(/نسخة مبدئية/);
    expect(screen.getAllByText(new RegExp(copy.priceLabel)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/AGR-2026-/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: copy.identityCardLink }).length).toBeGreaterThan(0);
  });

  it('UAT BUG-073: the agreement line is labelled «تفاصيل الاتفاقية», not «السعر»', async () => {
    const { user } = await renderMatching();
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    await screen.findByText(/نسخة مبدئية/);
    expect(
      screen.getAllByText(`تفاصيل الاتفاقية: ${copy.priceUnavailable}`).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/^السعر:/)).not.toBeInTheDocument();
    expect(getAssignmentsContent('en').matching.priceLabel).toBe('Agreement details');
  });

  it('UAT BUG-081: the centre’s chosen trainer is flagged and pre-selected for staff review, not offered', async () => {
    const provider = createMockAssignmentProvider({ latencyMs: 0 });
    const ranked = await provider.runMatching(REQUEST);
    if (!ranked.ok) {
      throw new Error('no run');
    }
    const chosen = ranked.value.ranked[2];
    const sent: string[][] = [];
    setAssignmentServiceForTesting({
      ...provider,
      getMatching: async (requestId) => {
        const result = await provider.getMatching(requestId);
        return result.ok
          ? {
              ok: true,
              value: {
                ...result.value,
                requestedNominees: [
                  { trainerId: chosen.trainerId, name: chosen.name, reasons: [] },
                ],
              },
            }
          : result;
      },
      sendPool: (requestId, input) => {
        sent.push([...input.trainerIds]);
        return provider.sendPool(requestId, input);
      },
    });
    seedExpertHubSession(['internal']);
    const { user } = renderExpertHubAt(expertHubPaths.internalAssignmentMatching(REQUEST));
    await screen.findByRole('heading', { level: 1, name: copy.heading });

    // Said up front, and already in the selection — removable like any pick.
    expect(screen.getByText(copy.requestedNominees.title)).toBeInTheDocument();
    // Nobody here fails a rule, so there is no note about rules.
    expect(screen.queryByText(copy.requestedNominees.reasonsNote)).not.toBeInTheDocument();
    const selection = screen.getByRole('list', { name: copy.selectedHeading });
    expect(
      within(selection).getByRole('button', { name: copy.removeSelected(chosen.name) })
    ).toBeInTheDocument();
    expect(screen.getByText(copy.selectedCount(1, 6))).toBeInTheDocument();

    // Flagged beside their name in the ranking.
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    await screen.findByText(/نسخة مبدئية/);
    const row = screen
      .getAllByRole('listitem')
      .find((item) => within(item).queryByText(copy.requestedNominees.tag) != null);
    expect(row).toBeDefined();
    expect(within(row as HTMLElement).getByRole('checkbox', { name: chosen.name })).toBeChecked();

    // Nothing was sent: the pool still goes out by hand, the normal way.
    expect(sent).toHaveLength(0);
    expect(copy.requestedNominees.tag).toBe('اختيار الجهة الطالبة');
    await expectNoA11yViolations(document.body);
  });

  it('BUG-081 follow-up: a named person who fails a rule is a note to staff, and a double booking is not pre-selected', async () => {
    const provider = createMockAssignmentProvider({ latencyMs: 0 });
    setAssignmentServiceForTesting({
      ...provider,
      getMatching: async (requestId) => {
        const result = await provider.getMatching(requestId);
        return result.ok
          ? {
              ok: true,
              value: {
                ...result.value,
                requestedNominees: [
                  { trainerId: 'named-inactive', name: 'أ. منى الحربي', reasons: ['file-status'] },
                  {
                    trainerId: 'named-booked',
                    name: 'أ. فهد القحطاني',
                    reasons: ['schedule-conflict'],
                  },
                ],
              },
            }
          : result;
      },
    });
    seedExpertHubSession(['internal']);
    renderExpertHubAt(expertHubPaths.internalAssignmentMatching(REQUEST));
    await screen.findByRole('heading', { level: 1, name: copy.heading });

    // The reasons are stated beside each name, in the note.
    expect(screen.getByText(copy.requestedNominees.reasonsNote)).toBeInTheDocument();
    expect(screen.getByText(copy.exclusionReasons['file-status'])).toBeInTheDocument();
    expect(screen.getByText(copy.exclusionReasons['schedule-conflict'])).toBeInTheDocument();

    // The inactive file is kept as an override; the double booking cannot be sent.
    const selection = screen.getByRole('list', { name: copy.selectedHeading });
    expect(
      within(selection).getByRole('button', { name: copy.removeSelected('أ. منى الحربي') })
    ).toBeInTheDocument();
    expect(
      within(selection).queryByRole('button', { name: copy.removeSelected('أ. فهد القحطاني') })
    ).not.toBeInTheDocument();
    await expectNoA11yViolations(document.body);
  });

  it('UAT BUG-080: staff see the new trainers named by CV, contact them, link them and start their nomination', async () => {
    const provider = createMockAssignmentProvider({ latencyMs: 0 });
    let rows: readonly ProspectiveTrainerDto[] = [
      {
        prospectiveId: 'pt-1',
        fullName: 'خالد الجديد',
        email: 'khaled@example.com',
        mobile: null,
        cv: { fileName: 'cv.pdf', url: '/v1/attachments/att-cv-001' },
        status: 'new',
        linkedUserId: null,
        linkedUserName: null,
        applicationId: null,
        applicationReference: null,
        applicationStatus: null,
        createdAt: '2026-11-11T09:00:00Z',
      },
    ];
    const linked: string[] = [];
    setAssignmentServiceForTesting({
      ...provider,
      listProspectiveTrainers: () => Promise.resolve({ ok: true, value: rows }),
      setProspectiveStatus: (_requestId, _id, status) => {
        rows = rows.map((row) => ({ ...row, status }));
        return Promise.resolve({ ok: true, value: rows });
      },
      linkProspectiveTrainer: (_requestId, _id, userId) => {
        linked.push(userId);
        rows = rows.map((row) => ({
          ...row,
          status: 'registered' as const,
          linkedUserId: userId,
          linkedUserName: 'خالد الجديد',
        }));
        return Promise.resolve({ ok: true, value: rows });
      },
    });
    seedExpertHubSession(['internal']);
    const { user } = renderExpertHubAt(expertHubPaths.internalAssignmentMatching(REQUEST));
    const heading = await screen.findByRole('heading', { name: copy.prospective.heading });
    const panel = heading.closest('section') as HTMLElement;

    // The CV opens from the API's attachment route.
    const cv = within(panel).getByRole('link', { name: copy.prospective.cvLink('cv.pdf') });
    expect(cv.getAttribute('href')).toMatch(/\/v1\/attachments\/att-cv-001$/);
    expect(within(panel).getByText(copy.prospective.statuses.new)).toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: copy.prospective.markContacted }));
    expect(await within(panel).findByText(copy.prospective.statuses.contacted)).toBeInTheDocument();

    await user.type(
      within(panel).getByRole('textbox', { name: new RegExp(copy.prospective.userIdLabel) }),
      'usr-777'
    );
    await user.click(within(panel).getByRole('button', { name: copy.prospective.link }));
    expect(linked).toEqual(['usr-777']);
    const nominate = await within(panel).findByRole('link', { name: copy.prospective.nominate });
    expect(nominate.getAttribute('href')).toMatch(/internal\/nominations\/usr-777$/);
    await expectNoA11yViolations(document.body);
  });

  it('UAT BUG-074: someone offered this request before says how it ended, beside their name', async () => {
    const provider = createMockAssignmentProvider({ latencyMs: 0 });
    setAssignmentServiceForTesting({
      ...provider,
      runMatching: async (requestId) => {
        const result = await provider.runMatching(requestId);
        if (!result.ok) {
          return result;
        }
        const [declined, lapsed, ...rest] = result.value.ranked;
        const [excludedFirst, ...excludedRest] = result.value.excluded;
        return {
          ok: true,
          value: {
            ...result.value,
            ranked: [
              { ...declined, previousOffer: 'rejected' as const },
              { ...lapsed, previousOffer: 'expired' as const },
              ...rest,
            ],
            excluded: [{ ...excludedFirst, previousOffer: 'rejected' as const }, ...excludedRest],
          },
        };
      },
    });
    seedExpertHubSession(['internal']);
    const { user } = renderExpertHubAt(expertHubPaths.internalAssignmentMatching(REQUEST));
    await screen.findByRole('heading', { level: 1, name: copy.heading });
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    await screen.findByText(/نسخة مبدئية/);

    expect(copy.previousOffer.rejected).toBe('سبق ترشيحه — رفض العرض');
    expect(copy.previousOffer.expired).toBe('سبق ترشيحه — انتهاء المدة دون رد');
    const rows = screen.getAllByRole('listitem');
    const rowOf = (text: string) => rows.filter((row) => within(row).queryByText(text) != null);
    // On the ranked row of each, beside the name — not only at the foot.
    expect(rowOf(copy.previousOffer.rejected).length).toBe(2); // ranked + excluded
    expect(rowOf(copy.previousOffer.expired)).toHaveLength(1);
    // Nobody else is flagged.
    expect(screen.getAllByText(copy.previousOffer.rejected)).toHaveLength(2);
    expect(getAssignmentsContent('en').matching.previousOffer.expired).toBe(
      'Nominated before — the offer expired unanswered'
    );
    await expectNoA11yViolations(document.body);
  });

  /* ── F4 — the requesting party ─────────────────────────────────────────── */

  it('J-17/F4/AC-1: each candidate is decided individually — there is no group verdict', async () => {
    const { user } = await renderMatching();
    await runAndSelect(user, 6);
    await user.click(screen.getByRole('button', { name: copy.sendPool }));
    await screen.findByText(copy.decisionHeading);

    // One approve and one reject per candidate; no "approve all".
    expect(screen.getAllByRole('button', { name: copy.approve })).toHaveLength(6);
    const buttons = screen.getAllByRole('button').map((b) => b.textContent ?? '');
    expect(buttons.some((label) => /قبول الكل|رفض الكل/.test(label))).toBe(false);
  });

  it('UAT BUG-041: the requesting party can open each nominated candidate’s full profile', async () => {
    const { user } = await renderMatching({ viewer: { canMatch: true, canApprove: true } });
    await runAndSelect(user, 6);
    await user.click(screen.getByRole('button', { name: copy.sendPool }));
    const decision =
      (await screen.findByText(copy.decisionHeading)).closest('section') ?? document.body;
    const links = within(decision).getAllByRole('link', {
      name: copy.identityCardLink,
    });
    expect(links).toHaveLength(6);
    expect(links[0].getAttribute('href')).toMatch(/internal\/trainers\/trn-/);
  });

  it('UAT BUG-040: the whole request is shown where its candidates are matched', async () => {
    await renderMatching();
    const panel = screen.getByRole('heading', { name: copy.requestDetailsHeading });
    expect(panel).toBeInTheDocument();
    expect(screen.getByText(content.form.serviceTypeLabel)).toBeInTheDocument();
    expect(screen.getByText(content.form.fields.requiredHeadcount)).toBeInTheDocument();
  });

  it('J-17/F4: an undecided candidate blocks the decision', () => {
    const members: PoolMemberDto[] = ['a', 'b'].map((id) => ({
      trainerId: id,
      name: id,
      price: { inClass: 1, online: 1, currency: 'SAR', agreementReference: 'AGR' },
      decision: 'pending',
      preferenceRank: null,
      overrideReasons: [],
    }));
    const issues = validatePoolDecision(
      { decisions: [{ trainerId: 'a', decision: 'approved' }], preferenceOrder: ['a'] },
      members
    );
    expect(issues).toContain('decisions-incomplete');
  });

  it('J-17/F4/AC-2: the preference order must be exactly the approved candidates', () => {
    const members: PoolMemberDto[] = ['a', 'b'].map((id) => ({
      trainerId: id,
      name: id,
      price: { inClass: 1, online: 1, currency: 'SAR', agreementReference: 'AGR' },
      decision: 'pending',
      preferenceRank: null,
      overrideReasons: [],
    }));
    const issues = validatePoolDecision(
      {
        decisions: [
          { trainerId: 'a', decision: 'approved' },
          { trainerId: 'b', decision: 'rejected' },
        ],
        // 'b' was rejected, so ranking it is a mismatch.
        preferenceOrder: ['a', 'b'],
      },
      members
    );
    expect(issues).toContain('ranking-mismatch');
  });

  it('J-17/F4/AC-3: rejecting every candidate restarts the cycle', () => {
    const members: PoolMemberDto[] = ['a', 'b'].map((id) => ({
      trainerId: id,
      name: id,
      price: { inClass: 1, online: 1, currency: 'SAR', agreementReference: 'AGR' },
      decision: 'rejected',
      preferenceRank: null,
      overrideReasons: [],
    }));
    expect(isFullRejection(members)).toBe(true);
    // A mixed pool is not a full rejection.
    expect(isFullRejection([{ ...members[0], decision: 'approved' }, members[1]])).toBe(false);
  });

  it('J-17/F4/AC-4: the top-ranked go forward per slot; the rest are ranked backups', () => {
    const members: PoolMemberDto[] = [1, 2, 3].map((rank) => ({
      trainerId: `t${rank}`,
      name: `t${rank}`,
      price: { inClass: 1, online: 1, currency: 'SAR', agreementReference: 'AGR' },
      decision: 'approved',
      preferenceRank: rank,
      overrideReasons: [],
    }));
    const forward = candidatesGoingForward(members, 2);
    expect(forward.map((member) => member.trainerId)).toEqual(['t1', 't2']);
  });

  it('J-17/F4: approving and ranking produces a decided pool with the outcome shown', async () => {
    const { user } = await renderMatching();
    await runAndSelect(user, 6);
    await user.click(screen.getByRole('button', { name: copy.sendPool }));
    await screen.findByText(copy.decisionHeading);

    const approveButtons = screen.getAllByRole('button', { name: copy.approve });
    const rejectButtons = screen.getAllByRole('button', { name: copy.reject });
    // Approve the first two, reject the rest.
    await user.click(approveButtons[0]);
    await user.click(approveButtons[1]);
    for (let index = 2; index < rejectButtons.length; index += 1) {
      await user.click(rejectButtons[index]);
    }
    // The rows' order is the preference: the two approved rank 1 and 2.

    await user.click(screen.getByRole('button', { name: copy.submitDecision }));
    expect(await screen.findByText(copy.decidedHeading)).toBeInTheDocument();
    expect(screen.getAllByText(copy.goingForward).length).toBe(2);
  });

  it('P-395 drag-to-rank: a drop moves the row to the one it is over, in either direction', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 'a', 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 'd', 0)).toEqual(['d', 'a', 'b', 'c']);
    // Out of range is clamped; an unknown id changes nothing.
    expect(moveItem(['a', 'b'], 'a', 9)).toEqual(['b', 'a']);
    expect(moveItem(['a', 'b'], 'z', 0)).toEqual(['a', 'b']);
  });

  it('P-395 drag-to-rank: reordering the rows sets the preference order, by button as well as by drag', async () => {
    const provider = createMockAssignmentProvider({ latencyMs: 0 });
    const sent: { preferenceOrder: readonly string[] }[] = [];
    setAssignmentServiceForTesting({
      ...provider,
      decidePool: (id, input) => {
        sent.push(input);
        return provider.decidePool(id, input);
      },
    });
    const { user } = await renderMatching();
    await runAndSelect(user, 6);
    await user.click(screen.getByRole('button', { name: copy.sendPool }));
    await screen.findByText(copy.decisionHeading);

    const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-rank-id]'));
    const [first, second] = rows().map((row) => row.getAttribute('data-rank-id')!);
    const approveButtons = screen.getAllByRole('button', { name: copy.approve });
    const rejectButtons = screen.getAllByRole('button', { name: copy.reject });
    await user.click(approveButtons[0]);
    await user.click(approveButtons[1]);
    for (let index = 2; index < rejectButtons.length; index += 1) {
      await user.click(rejectButtons[index]);
    }
    const moveUp = (row: HTMLElement) => within(row).getByRole('button', { name: /إلى أعلى$/ });
    // The first row cannot go further up; the second moves above it.
    expect(moveUp(rows()[0])).toBeDisabled();
    await user.click(moveUp(rows()[1]));
    expect(rows()[0]).toHaveAttribute('data-rank-id', second);
    // Said in the live region, not only shown.
    const announcer = document.querySelector('p[role="status"][aria-live="polite"]');
    expect(announcer?.textContent).toContain(copy.rankOrder.movedTo('', 1, 6).trim());
    await expectNoA11yViolations(document.body);

    await user.click(screen.getByRole('button', { name: copy.submitDecision }));
    await screen.findByText(copy.decidedHeading);
    expect(sent[0].preferenceOrder).toEqual([second, first]);
  });

  it('AS-Pool-Rejected (P-395): a whole list rejected links each slot the API names to its re-routing', async () => {
    const { user } = await renderMatching();
    await runAndSelect(user, 6);
    await user.click(screen.getByRole('button', { name: copy.sendPool }));
    await screen.findByText(copy.decisionHeading);
    for (const reject of screen.getAllByRole('button', { name: copy.reject })) {
      await user.click(reject);
    }
    await user.click(screen.getByRole('button', { name: copy.submitDecision }));
    expect(await screen.findByText(copy.fullRejectionTitle)).toBeInTheDocument();
    // The seeded request needs two people: two slots, one way in each.
    expect(screen.getByRole('link', { name: copy.reMatchSlot(1) })).toHaveAttribute(
      'href',
      expertHubPaths.internalSlotReRouting(REQUEST, 1)
    );
    expect(screen.getByRole('link', { name: copy.reMatchSlot(2) })).toHaveAttribute(
      'href',
      expertHubPaths.internalSlotReRouting(REQUEST, 2)
    );
  });

  it('sends focus to the outcome after deciding, not back up to the page title', async () => {
    const { user } = await renderMatching();
    await runAndSelect(user, 6);
    await user.click(screen.getByRole('button', { name: copy.sendPool }));
    await screen.findByText(copy.decisionHeading);

    const approveButtons = screen.getAllByRole('button', { name: copy.approve });
    const rejectButtons = screen.getAllByRole('button', { name: copy.reject });
    await user.click(approveButtons[0]);
    for (let index = 1; index < rejectButtons.length; index += 1) {
      await user.click(rejectButtons[index]);
    }

    await user.click(screen.getByRole('button', { name: copy.submitDecision }));
    const outcome = await screen.findByRole('heading', { name: copy.decidedHeading });

    /*
      Deciding bumps `reloadKey`, so `phase` cycles ready → loading → ready.
      An unguarded focus effect sent the reader back to the page title from the
      bottom of a ~1340px page — a focus move they never asked for. Focus
      belongs on the thing their decision produced.
    */
    expect(outcome).toHaveFocus();
    expect(screen.getByRole('heading', { level: 1, name: copy.heading })).not.toHaveFocus();
  });

  /* ── P-J9 — two actors ─────────────────────────────────────────────────── */

  it('P-J9: a viewer who may not match is told so, rather than shown a broken workspace', async () => {
    await renderMatching({ viewer: { canMatch: false, canApprove: false } });
    expect(screen.getByText(copy.notAuthorized)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: copy.runEngine })).not.toBeInTheDocument();
  });

  /* ── navigation + a11y ─────────────────────────────────────────────────── */

  it('the list links each request into the matching workspace', async () => {
    seedExpertHubSession(['internal']);
    renderExpertHubAt(expertHubPaths.internalAssignments);
    const link = await screen.findByRole('link', { name: 'EH-ASG-2026-0018' });
    expect(link).toHaveAttribute('href', expertHubPaths.internalAssignmentMatching('asg-001'));
  });

  it('renders RTL by default and has no automatically-detectable a11y violations', async () => {
    const { container, user } = await renderMatching();
    await user.click(screen.getByRole('button', { name: copy.runEngine }));
    await screen.findByText(/نسخة مبدئية/);
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    await expectNoA11yViolations(container);
  });
});
