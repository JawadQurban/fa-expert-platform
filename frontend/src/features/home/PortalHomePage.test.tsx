import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearExpertHubSession,
  expectNoA11yViolations,
  renderExpertHubAt,
  screen,
  seedExpertHubSession,
  userEvent,
  within,
} from '../../test/renderExpertHub';
import { expertHubPaths } from '../../app/router/paths';
import { setHomeServiceForTesting } from './homeService';
import { setProfileServiceForTesting } from '../profile/profileService';
import { createMockProfileProvider, MOCK_PROFILE } from '../profile/mockProfileProvider';
import { createMockHomeProvider, MOCK_HOME, MOCK_HOME_EMPTY } from './mockHomeProvider';
import type { MockHomeProviderOptions } from './mockHomeProvider';
import { getHomeContent } from './home.content';
import type { PortalHomeDto } from './home.types';
import { getEngagementsContent } from '../engagements/engagements.content';
import { formatNumber } from '../../shared/formatting';

const content = getHomeContent('ar');
const NAME = MOCK_HOME.displayName;

function injectProvider(options: MockHomeProviderOptions = {}) {
  setHomeServiceForTesting(createMockHomeProvider({ latencyMs: 0, ...options }));
}

async function renderHome(name: string = NAME) {
  seedExpertHubSession(['trainer']);
  const result = renderExpertHubAt(expertHubPaths.home);
  await screen.findByRole('heading', { level: 1, name: content.greeting(name) });
  return result;
}

describe('EH-TP-01 — Portal Home', () => {
  beforeEach(() => {
    clearExpertHubSession();
    injectProvider();
  });

  afterEach(() => {
    setHomeServiceForTesting(null);
  });

  it('never calls somebody an accredited trainer on no evidence', async () => {
    /*
     * Reported from the testing server: somebody who had never applied was
     * greeted as «مدرب معتمد», because the API answered `certified` for anyone
     * with no trainer file — the absence of evidence read as the evidence.
     * Only a trainer carries a classification now.
     */
    injectProvider({ seed: MOCK_HOME_EMPTY });
    await renderHome(MOCK_HOME_EMPTY.displayName);

    expect(screen.queryByText(content.classifications.certified)).not.toBeInTheDocument();
    expect(screen.queryByText(content.classifications.expert)).not.toBeInTheDocument();
    // Named by the role they actually hold, instead.
    expect(screen.getByText(content.individualStanding)).toBeInTheDocument();
  });

  it('greets the trainer, shows classification + the personal metric tiles', async () => {
    await renderHome();
    expect(screen.getByText(content.classifications.expert)).toBeInTheDocument();
    // Scoped to the stats: the footer's link set (P-396) also says «البرامج».
    const stats = await screen.findByRole('list', { name: content.metricsLabel });
    for (const label of Object.values(content.metrics)) {
      expect(within(stats).getByText(label)).toBeInTheDocument();
    }
  });

  it('BUG-057: one card per delivered service, each with its server count — a zero included', async () => {
    injectProvider({
      seed: {
        ...MOCK_HOME,
        services: { programs: 7, consultations: 2, contentDevelopment: 4, questionWriting: 0 },
      },
    });
    await renderHome();

    const services = await screen.findByRole('list', { name: content.services.heading });
    const cards = within(services).getAllByRole('listitem');
    expect(cards).toHaveLength(4);
    const expected: readonly [string, number][] = [
      [content.services.programs, 7],
      [content.services.consultations, 2],
      [content.services.contentDevelopment, 4],
      [content.services.questionWriting, 0],
    ];
    expected.forEach(([label, value], index) => {
      expect(within(cards[index]).getByText(label)).toBeInTheDocument();
      expect(within(cards[index]).getByText(formatNumber(value, 'ar'))).toBeInTheDocument();
    });
  });

  it('shows the calculated overall rating (P-06)', async () => {
    await renderHome();
    expect(
      await screen.findByRole('img', { name: content.rating.ariaLabel(4.5) })
    ).toBeInTheDocument();
  });

  it('surfaces a pending rating as a polite message, not a raw error', async () => {
    const seed: PortalHomeDto = { ...MOCK_HOME, ratingState: 'pending', overallRating: null };
    injectProvider({ seed });
    await renderHome();
    expect(await screen.findByText(content.rating.pending)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /من 5/ })).not.toBeInTheDocument();
  });

  it('previews recent notifications with an accessible unread marker', async () => {
    await renderHome();
    expect(await screen.findByText(content.notifications.heading)).toBeInTheDocument();
    // Unread items expose the text label (not colour-only).
    expect(screen.getAllByText(new RegExp(content.notifications.unread)).length).toBeGreaterThan(0);
  });

  it('BUG-028: shows the next interview with its reference and ticket', async () => {
    await renderHome();
    expect(await screen.findByText(content.interview.heading)).toBeInTheDocument();
    const interview = MOCK_HOME.upcomingInterview;
    expect(
      screen.getByText(content.interview.ticket(interview?.ticketNumber ?? ''))
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: content.interview.open })).toHaveAttribute(
      'href',
      expertHubPaths.applicationDetail(interview?.applicationId ?? '')
    );
    expect(screen.getByRole('link', { name: content.notifications.viewAll })).toHaveAttribute(
      'href',
      expertHubPaths.notifications
    );
  });

  it('BUG-028: a pending reschedule is said in words, with no time to show', async () => {
    injectProvider({
      seed: {
        ...MOCK_HOME,
        upcomingInterview: {
          applicationId: 'app-1',
          reference: 'EH-2026-00001',
          startsAt: null,
          ticketNumber: null,
          reschedulePending: true,
          state: 'reschedule-pending',
        },
      },
    });
    await renderHome();
    expect(await screen.findByText(content.interview.reschedulePending)).toBeInTheDocument();
  });

  it('BUG-028: times proposed and not yet picked still show, with picking one as the action', async () => {
    injectProvider({
      seed: {
        ...MOCK_HOME,
        upcomingInterview: {
          applicationId: 'app-7',
          reference: 'EH-2026-00007',
          startsAt: null,
          ticketNumber: null,
          reschedulePending: false,
          state: 'awaiting-selection',
        },
      },
    });
    await renderHome();
    expect(await screen.findByText(content.interview.heading)).toBeInTheDocument();
    expect(screen.getByText(content.interview.awaitingSelection)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: content.interview.choose })).toHaveAttribute(
      'href',
      expertHubPaths.applicationDetail('app-7')
    );
    expect(screen.queryByText(content.interview.reschedulePending)).not.toBeInTheDocument();
  });

  it('offers quick links to the trainer sub-areas', async () => {
    await renderHome();
    const region = await screen.findByRole('region', { name: content.shortcuts.heading });
    expect(
      within(region).getByRole('link', { name: new RegExp(content.shortcuts.newApplicationTitle) })
    ).toHaveAttribute('href', expertHubPaths.applicationsNew);
    expect(
      within(region).getByRole('link', { name: new RegExp(content.shortcuts.profileTitle) })
    ).toHaveAttribute('href', expertHubPaths.profile);
  });

  it('P-395: lists what waits on the trainer, each with the way to act on it', async () => {
    await renderHome();
    const region = await screen.findByRole('region', { name: content.todo.heading });
    const items = within(region).getAllByRole('listitem');
    expect(items).toHaveLength(4);

    // The offer: its countdown as the server phrased it, and the way to answer.
    expect(within(items[0]).getByText(content.todo.kinds.offer)).toBeInTheDocument();
    expect(within(items[0]).getByText('برنامج القيادة')).toBeInTheDocument();
    expect(
      within(items[0]).getByText(getEngagementsContent('ar').offers.slaRemaining(3))
    ).toBeInTheDocument();
    expect(within(items[0]).getByRole('link', { name: content.todo.offerCta })).toHaveAttribute(
      'href',
      expertHubPaths.engagements
    );
    expect(within(items[1]).getByRole('link', { name: content.todo.detailsCta })).toHaveAttribute(
      'href',
      expertHubPaths.applicationDetail('app-004')
    );
    expect(within(items[2]).getByRole('link', { name: content.todo.uploadCta })).toHaveAttribute(
      'href',
      expertHubPaths.submissions
    );
    expect(within(items[3]).getByRole('link', { name: content.todo.draftCta })).toHaveAttribute(
      'href',
      expertHubPaths.applicationsNew
    );
  });

  it('P-395: nothing waiting means no to-do card at all', async () => {
    injectProvider({ seed: { ...MOCK_HOME, todos: [] } });
    await renderHome();
    await screen.findByText(content.metrics.total);
    expect(screen.queryByRole('region', { name: content.todo.heading })).not.toBeInTheDocument();
  });

  it('shows the "no activity yet" empty state for a brand-new trainer', async () => {
    injectProvider({ seed: MOCK_HOME_EMPTY });
    seedExpertHubSession(['trainer']);
    renderExpertHubAt(expertHubPaths.home);
    await screen.findByRole('heading', {
      level: 1,
      name: content.greeting(MOCK_HOME_EMPTY.displayName),
    });
    expect(screen.getByText(content.empty.title)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: content.empty.cta })).toHaveAttribute(
      'href',
      expertHubPaths.applicationsNew
    );
    // No metric tiles in the empty state.
    expect(screen.queryByText(content.metrics.total)).not.toBeInTheDocument();
    // P-395 — and no quick links under it: its own action is the way forward.
    expect(
      screen.queryByRole('region', { name: content.shortcuts.heading })
    ).not.toBeInTheDocument();
  });

  it('shows an error state with retry on load failure, and recovers', async () => {
    injectProvider({ failWith: { status: 500, message: 'boom' } });
    seedExpertHubSession(['trainer']);
    const { user } = { user: userEvent.setup() };
    renderExpertHubAt(expertHubPaths.home);
    expect(await screen.findByText(content.errors.loadTitle)).toBeInTheDocument();
    injectProvider();
    await user.click(screen.getByRole('button', { name: content.errors.retry }));
    expect(
      await screen.findByRole('heading', { level: 1, name: content.greeting(NAME) })
    ).toBeInTheDocument();
  });

  it('switches language across the home page', async () => {
    const { user } = await renderHome();
    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: getHomeContent('en').greeting(NAME) })
    ).toBeInTheDocument();
  });

  it('renders RTL by default', async () => {
    await renderHome();
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });

  it('has no automatically-detectable accessibility violations', async () => {
    const { container } = await renderHome();
    await screen.findByText(content.metrics.total);
    await expectNoA11yViolations(container);
  });
});

describe('J-14 — the completion prompt, only for a trainer who came from FAST', () => {
  // ⚠️ The prompt remembers a dismissal in `sessionStorage`, which survives
  // between tests in one file. Without this, «never appears» could pass
  // because an earlier test dismissed it — a green test proving nothing.
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    setProfileServiceForTesting(null);
    sessionStorage.clear();
  });

  const owed: PortalHomeDto = { ...MOCK_HOME, profileCompletionRequired: true };

  it('asks when the server says the data is owed', async () => {
    /*
     * Owner ruling, 2026-09-10: «it should pop up to complete the data when it
     * logs in, this only for the trainer come from the FAST».
     *
     * BUG-072 — the decision is the server's. The profile here says the
     * person HAS a file, and the prompt must not care: it reads the home.
     */
    injectProvider({ seed: owed });
    setProfileServiceForTesting(
      createMockProfileProvider({
        latencyMs: 0,
        seed: { ...MOCK_PROFILE, establishedInExpertHub: true },
      })
    );

    await renderHome();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(content.completeProfile.title)).toBeInTheDocument();

    // ⚠️ It says what is ALREADY filled, so the ask reads as «finish this»
    // rather than «start again» — they have given the Academy this data once.
    expect(within(dialog).getByText(content.completeProfile.fromAcademy)).toBeInTheDocument();

    // A person owed this prompt has no trainer file, so the profile is locked
    // for them: the action leads to the prefilled application instead.
    expect(
      within(dialog).getByRole('link', { name: content.completeProfile.complete })
    ).toHaveAttribute('href', expertHubPaths.applicationsNew);
  });

  it('BUG-072: never asks when nothing is owed, even with no Expert Hub file', async () => {
    // The defect: «no trainer file» was read as «data incomplete», so a person
    // holding only the baseline role — or a trainer whose application was
    // already under review — was asked on every visit.
    injectProvider({ seed: { ...MOCK_HOME, profileCompletionRequired: false } });
    setProfileServiceForTesting(
      createMockProfileProvider({
        latencyMs: 0,
        seed: { ...MOCK_PROFILE, establishedInExpertHub: false },
      })
    );

    await renderHome();
    // Let any profile read the page might still make settle before asserting.
    await screen.findByRole('list', { name: content.metricsLabel });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('BUG-072: «لاحقًا» hides it for the rest of the session; a new session asks again', async () => {
    injectProvider({ seed: owed });

    const first = await renderHome();
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: content.completeProfile.later })
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    first.unmount();

    // Back on the home in the same session: not asked again.
    const second = await renderHome();
    await screen.findByRole('list', { name: content.metricsLabel });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    second.unmount();

    // A new browser session, data still owed: asked again.
    sessionStorage.clear();
    await renderHome();
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});
