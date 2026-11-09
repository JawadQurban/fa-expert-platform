import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearExpertHubSession,
  expectNoA11yViolations,
  renderExpertHubAt,
  screen,
  seedExpertHubSession,
  waitFor,
  within,
} from '../../test/renderExpertHub';
import { expertHubPaths } from '../../app/router/paths';
import { getProfileContent } from '../profile/profile.content';
import type { ExpertHubApiClient } from '../../shared/services/apiClient';
import {
  createHttpTrainerSearchProvider,
  setTrainerSearchServiceForTesting,
} from './trainerSearchService';
import { createMockTrainerSearchProvider } from './mockTrainerSearchProvider';
import type { MockTrainerSearchProviderOptions } from './mockTrainerSearchProvider';
import { getTrainerSearchContent } from './trainerSearch.content';
import { DEFAULT_TRAINER_SEARCH_FILTERS } from './trainerSearch.types';
import { arNumber } from '../../shared/formatting';
import { getSpeakersContent } from '../speakers/speakers.content';
import { getBioReviewContent } from './bioReview.content';

/*
 * BUG-051 — the PDF libraries are mocked: jsdom cannot draw, and these tests
 * are about what the screen asks of them, not their output (that was checked
 * against a real browser; see `P-387`).
 */
const pdf = vi.hoisted(() => ({
  toPng: vi.fn<(node: HTMLElement, options?: unknown) => Promise<string>>(),
  addImage: vi.fn(),
  save: vi.fn(),
  jsPDF: vi.fn(),
}));
vi.mock('html-to-image', () => ({ toPng: pdf.toPng }));
vi.mock('jspdf', () => ({ jsPDF: pdf.jsPDF }));

function pdfSucceeds() {
  pdf.addImage.mockReset();
  pdf.save.mockReset();
  pdf.jsPDF.mockReset().mockImplementation(function () {
    return { addImage: pdf.addImage, save: pdf.save };
  });
}

const content = getTrainerSearchContent('ar');
const profileContent = getProfileContent('ar');
const bioContent = getBioReviewContent('ar');

function injectProvider(options: MockTrainerSearchProviderOptions = {}) {
  setTrainerSearchServiceForTesting(createMockTrainerSearchProvider({ latencyMs: 0, ...options }));
}

async function renderSearch() {
  seedExpertHubSession(['internal']);
  const result = renderExpertHubAt(expertHubPaths.internalTrainers);
  await screen.findByRole('heading', { level: 1, name: content.title });
  return result;
}

function renderTrainer(id: string, hash = '') {
  seedExpertHubSession(['internal']);
  return renderExpertHubAt(`${expertHubPaths.internalTrainer(id)}${hash}`);
}

type User = ReturnType<typeof renderTrainer>['user'];

/** `P-395` — the profile is tabbed; open one by its name. */
async function openTab(user: User, name: string) {
  await user.click(screen.getByRole('tab', { name }));
}

/** `P-395` — the identity card opens in a dialog from the hero. */
async function openCard(user: User) {
  await user.click(screen.getByRole('button', { name: content.identityCard.open }));
  return screen.findByRole('dialog', { name: content.identityCard.heading });
}

/**
 * ⚠️ Seeded trainers (see `mockTrainerSearchProvider`):
 *   trn-001  سارة   active   · 4.5 · 4 certs · 14y
 *   trn-002  خالد   idle     · 4.0 · 2 certs ·  9y
 *   trn-003  نورة   expired  · not evaluated · 1 cert · 6y
 *   trn-004  ريم    suspended· 3.5 · 3 certs · 11y
 */
const ACTIVE = 'trn-001';

/** The search refreshes asynchronously; wait until no speaker row remains. */
async function waitForSpeakerRowsGone(table: HTMLElement) {
  await waitFor(() =>
    expect(within(table).queryByText('فيصل عبدالله الحربي')).not.toBeInTheDocument()
  );
}
const IDLE = 'trn-002';
const UNRATED = 'trn-003';

describe('EH-INT-07/08 — Trainer Search & Unified Profile (J-15)', () => {
  beforeEach(() => {
    clearExpertHubSession();
    injectProvider();
  });

  afterEach(() => {
    setTrainerSearchServiceForTesting(null);
  });

  /* ── F1/AC-2 — file status is internal, and internal is HERE ───────────── */

  it('J-15/F1/AC-2: shows the file status staff need — the same one J-13/AC-10 hides from the trainer', async () => {
    await renderSearch();
    const table = await screen.findByRole('table', { name: content.resultsLabel });
    expect(within(table).getByText(content.fileStatuses.active)).toBeInTheDocument();
    expect(within(table).getByText(content.fileStatuses.idle)).toBeInTheDocument();
    expect(within(table).getByText(content.fileStatuses.suspended)).toBeInTheDocument();
    expect(within(table).getByText(content.fileStatuses.expired)).toBeInTheDocument();
  });

  it('the trainer’s OWN profile still shows none of it (P-48 holds)', () => {
    // The internal vocabulary must not have leaked into EH-TP-04 while adding it here.

    expect(Object.keys(profileContent)).not.toContain('fileStatuses');
  });

  it('J-13: “no recent engagements” is presented as monitoring, not a restriction', async () => {
    await renderSearch();
    expect(await screen.findByText(content.idleNote)).toBeInTheDocument();
  });

  /* ── F1/AC-3 — the filters ─────────────────────────────────────────────── */

  it('J-15/F1/AC-3: filters by file status', async () => {
    const { user } = await renderSearch();
    await user.click(screen.getByRole('combobox', { name: content.filters.fileStatusLabel }));
    await user.click(await screen.findByRole('option', { name: content.fileStatuses.suspended }));
    const table = await screen.findByRole('table', { name: content.resultsLabel });
    expect(within(table).getByText('أ. ريم القحطاني')).toBeInTheDocument();
    expect(within(table).queryByText('د. سارة العتيبي')).not.toBeInTheDocument();
  });

  it('states what the database is narrowed BY, and drops one dimension without resetting the rest', async () => {
    const { user } = await renderSearch();

    // Two of the four dimensions at once — the case the chip row exists for.
    await user.click(screen.getByRole('combobox', { name: content.filters.fileStatusLabel }));
    await user.click(await screen.findByRole('option', { name: content.fileStatuses.suspended }));
    await user.type(
      screen.getByLabelText(content.filters.minCertificationsLabel, { exact: false }),
      '3'
    );

    const certsValue = content.filters.atLeast(arNumber(3));
    expect(
      await screen.findByRole('button', {
        name: content.filters.removeFilter(
          content.filters.fileStatusLabel,
          content.fileStatuses.suspended
        ),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: content.filters.removeFilter(content.filters.minCertificationsLabel, certsValue),
      })
    ).toBeInTheDocument();

    // Dropping the status must leave the certification floor standing — the
    // whole point of per-chip removal over a single "clear all".
    await user.click(
      screen.getByRole('button', {
        name: content.filters.removeFilter(
          content.filters.fileStatusLabel,
          content.fileStatuses.suspended
        ),
      })
    );
    expect(
      screen.queryByRole('button', {
        name: content.filters.removeFilter(
          content.filters.fileStatusLabel,
          content.fileStatuses.suspended
        ),
      })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: content.filters.removeFilter(content.filters.minCertificationsLabel, certsValue),
      })
    ).toBeInTheDocument();

    // ريم (3 certs) stays; خالد (2 certs) is still held out by the floor.
    const table = await screen.findByRole('table', { name: content.resultsLabel });
    expect(within(table).getByText('أ. ريم القحطاني')).toBeInTheDocument();
    expect(within(table).queryByText('أ. خالد الدوسري')).not.toBeInTheDocument();
  });

  it('J-15/F1/AC-3: filters by a minimum number of certifications', async () => {
    const { user } = await renderSearch();
    await user.type(
      screen.getByLabelText(content.filters.minCertificationsLabel, { exact: false }),
      '4'
    );
    const table = await screen.findByRole('table', { name: content.resultsLabel });
    expect(within(table).getAllByRole('row')).toHaveLength(2); // header + سارة
  });

  it('offers no minimum-years filter and shows unknown years as «—», never as 0', async () => {
    await renderSearch();
    // No numeric years source exists (the form's experience answers are
    // ranges), so the filter that matched nobody is gone rather than broken.
    expect(screen.queryByLabelText(/الحد الأدنى لسنوات الخبرة/)).not.toBeInTheDocument();
    expect(
      screen.getByLabelText(content.filters.minCertificationsLabel, { exact: false })
    ).toBeInTheDocument();
    expect(content.yearsValue(null)).toBe('—');
    expect(screen.queryByText(content.yearsValue(0))).not.toBeInTheDocument();
  });

  it('offers a domain filter but no minimum-evaluation filter, and still shows an un-rated trainer', async () => {
    await renderSearch();
    // RUN-029 — the declared «المجال» is filterable; there is still no
    // calculated rating (`DM-GAP-14`), so no evaluation floor is offered.
    expect(screen.getByRole('combobox', { name: content.filters.domainLabel })).toBeInTheDocument();
    expect(screen.queryByLabelText(/الحد الأدنى للتقييم/)).not.toBeInTheDocument();
    // Service, file status and domain, and the certification floor.
    expect(screen.getAllByRole('combobox')).toHaveLength(3);
    expect(screen.getAllByRole('spinbutton')).toHaveLength(1);
    // The evaluation is still displayed — only the filter went.
    const table = await screen.findByRole('table', { name: content.resultsLabel });
    expect(within(table).getByText(content.notEvaluated)).toBeInTheDocument();
    // «التخصصات» carries the declared domain's label — it was empty for everyone.
    expect(
      within(table).getAllByText(new RegExp(content.specialties['dom-001'])).length
    ).toBeGreaterThan(0);
  });

  it('RUN-029: a two-word name search finds the trainer, in either word order', async () => {
    const service = createMockTrainerSearchProvider({ latencyMs: 0 });
    const found = await service.searchTrainers({
      ...DEFAULT_TRAINER_SEARCH_FILTERS,
      search: 'العتيبي سارة',
    });
    expect(found.ok && found.value.items.map((t) => t.name)).toEqual(['د. سارة العتيبي']);
    const byDomain = await service.searchTrainers({
      ...DEFAULT_TRAINER_SEARCH_FILTERS,
      domain: 'dom-015',
    });
    expect(
      byDomain.ok && byDomain.value.items.every((t) => t.specialties.includes('dom-015'))
    ).toBe(true);
  });

  /* ── P-395 — the pending-bio badge on the section tabs ─────────────────── */

  it('P-395: the bios tab carries the pending count, from the count endpoint — not the drafts', async () => {
    const base = createMockTrainerSearchProvider({ latencyMs: 0 });
    let listed = false;
    setTrainerSearchServiceForTesting({
      ...base,
      getPendingBios: () => {
        listed = true;
        return base.getPendingBios();
      },
      getPendingBioCount: () => Promise.resolve({ ok: true, value: { count: 3 } }),
    });
    await renderSearch();
    const nav = screen.getByRole('navigation', { name: content.sectionNavLabel });
    const bios = within(nav).getByRole('link', { name: new RegExp(bioContent.openLink) });
    await waitFor(() => expect(bios).toHaveTextContent('3'));
    expect(listed).toBe(false);
  });

  it('P-395: no badge for a viewer the count is refused to (F-0401), and no error either', async () => {
    const base = createMockTrainerSearchProvider({ latencyMs: 0 });
    let asked = false;
    setTrainerSearchServiceForTesting({
      ...base,
      getPendingBioCount: () => {
        asked = true;
        return Promise.resolve({ ok: false, error: { status: 403, message: 'Forbidden.' } });
      },
    });
    await renderSearch();
    await waitFor(() => expect(asked).toBe(true));
    const nav = screen.getByRole('navigation', { name: content.sectionNavLabel });
    expect(within(nav).getByRole('link', { name: bioContent.openLink })).toHaveTextContent(
      /^[^0-9]*$/
    );
  });

  it('P-395: the count is read from its own endpoint', async () => {
    const paths: string[] = [];
    const client: ExpertHubApiClient = {
      get: <T,>(path: string) => {
        paths.push(path);
        return Promise.resolve({ ok: true as const, value: { count: 2 } as T });
      },
      post: () => Promise.reject(new Error('No POST expected.')),
    };
    const result = await createHttpTrainerSearchProvider(client).getPendingBioCount();
    expect(paths).toEqual(['v1/internal/trainer-bios/count']);
    expect(result.ok && result.value.count).toBe(2);
  });

  it('sends only the filters the API answers — the domain, never specialty or minEvaluation', async () => {
    const paths: string[] = [];
    const client: ExpertHubApiClient = {
      get: <T,>(path: string) => {
        paths.push(path);
        return Promise.resolve({ ok: true as const, value: { items: [], totalCount: 0 } as T });
      },
      post: () => Promise.reject(new Error('No POST expected.')),
    };
    await createHttpTrainerSearchProvider(client).searchTrainers({
      search: 'سارة',
      service: 'trainer',
      fileStatus: 'active',
      minCertifications: 2,
      domain: 'dom-003',
      // A stale state object still carrying the removed keys must not leak them.
      ...({ specialty: 'finance', minEvaluation: 4 } as object),
    });
    const params = new URLSearchParams(paths[0].split('?')[1]);
    expect(params.get('domain')).toBe('dom-003');
    expect([...params.keys()].sort()).toEqual([
      'domain',
      'fileStatus',
      'minCertifications',
      'search',
      'service',
    ]);
  });

  /* ── J-04 — speakers in the same search, tagged «متحدث» ─────────────────── */

  it('J-04: lists speaker records after the trainers, tagged «متحدث» and linking to their record', async () => {
    const { container } = await renderSearch();
    const table = await screen.findByRole('table', { name: content.resultsLabel });
    const link = within(table).getByRole('link', { name: 'فيصل عبدالله الحربي' });
    expect(link).toHaveAttribute('href', expertHubPaths.internalSpeaker('spk-001'));

    const row = link.closest('tr') as HTMLElement;
    expect(within(row).getByText(content.services.speaker)).toBeInTheDocument();
    // Trainer-only cells say «—», never a value a speaker cannot have.
    expect(within(row).getAllByText(content.notApplicableToSpeaker)).toHaveLength(4);
    expect(within(row).queryByText(content.notEvaluated)).not.toBeInTheDocument();

    // After every trainer row.
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.indexOf(row)).toBeGreaterThan(
      rows.findIndex((candidate) => within(candidate).queryByText('د. سارة العتيبي') != null)
    );
    await expectNoA11yViolations(container);
  });

  it('J-04: counts the speakers in the summary, and opens the speaker records', async () => {
    await renderSearch();
    const speakers = getSpeakersContent('ar');
    await screen.findByRole('table', { name: content.resultsLabel });
    expect(
      screen.getByText(
        content.resultsWithSpeakers(content.resultsCount(4), speakers.list.resultsCount(3))
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: speakers.openLink })).toHaveAttribute(
      'href',
      expertHubPaths.internalSpeakers
    );
  });

  it('J-04: a trainer-only filter leaves the speakers out, as the server does', async () => {
    const { user } = await renderSearch();
    await user.click(screen.getByRole('combobox', { name: content.filters.fileStatusLabel }));
    await user.click(await screen.findByRole('option', { name: content.fileStatuses.active }));
    const table = await screen.findByRole('table', { name: content.resultsLabel });
    await waitForSpeakerRowsGone(table);
    expect(within(table).getByText('د. سارة العتيبي')).toBeInTheDocument();
  });

  it('J-04: a name search that matches only a speaker still shows a result, not the empty state', async () => {
    const { user } = await renderSearch();
    await user.type(screen.getByRole('searchbox', { name: content.filters.searchLabel }), 'هيفاء');
    const table = await screen.findByRole('table', { name: content.resultsLabel });
    expect(await within(table).findByRole('link', { name: 'هيفاء الزهراني' })).toBeInTheDocument();
    expect(screen.queryByText(content.empty.title)).not.toBeInTheDocument();
  });

  /* ── J-15 scope — oversight, not candidate selection ───────────────────── */

  it('J-15 scope: offers no shortlist/nominate action — sourcing is J-17', async () => {
    await renderSearch();
    expect(screen.getByText(content.scopeNote)).toBeInTheDocument();
    const buttons = screen.getAllByRole('button').map((b) => b.textContent ?? '');
    for (const word of [/ترشيح/, /إسناد/, /قائمة مختصرة/]) {
      expect(buttons.some((label) => word.test(label))).toBe(false);
    }
  });

  /* ── F1/AC-1 — the unified profile ─────────────────────────────────────── */

  it('J-15/F1/AC-1 (P-395): shows everything the AC enumerates, one tab at a time', async () => {
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    // The file status sits in the hero, above every tab.
    expect(screen.getByText(content.fileStatuses.active)).toBeInTheDocument();
    // P-395 reverses "one untabbed screen": the design's five tabs, overview first.
    const tablist = screen.getByRole('tablist', { name: content.profile.tabsLabel });
    expect(
      within(tablist)
        .getAllByRole('tab')
        .map((tab) => tab.textContent)
    ).toEqual([
      content.profile.overviewTab,
      content.profile.recordHeading,
      content.profile.agreementHeading,
      content.profile.evaluationHeading,
      content.profile.documentsTab,
    ]);
    expect(
      screen.getByRole('heading', { level: 2, name: content.profile.personalHeading })
    ).toBeInTheDocument();
    // Record · agreement · evaluation — each a tab, with its card heading.
    // As section headings — the hero also labels its score «التقييم».
    for (const heading of [
      content.profile.recordHeading,
      content.profile.agreementHeading,
      content.profile.evaluationHeading,
    ]) {
      await openTab(user, heading);
      expect(screen.getByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { level: 2, name: content.profile.personalHeading })
      ).not.toBeInTheDocument();
    }
  });

  it('P-395: a tab is deep-linkable through the URL hash', async () => {
    renderTrainer(ACTIVE, '#agreement');
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    expect(screen.getByRole('tab', { name: content.profile.agreementHeading })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(
      screen.getByRole('heading', { level: 2, name: content.profile.agreementHeading })
    ).toBeInTheDocument();
  });

  it('P-395: an unknown hash opens the overview', async () => {
    renderTrainer(ACTIVE, '#nothing');
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    expect(screen.getByRole('tab', { name: content.profile.overviewTab })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  it('J-15/F1/AC-1: the evaluation carries its last sync date', async () => {
    renderTrainer(ACTIVE, '#evaluation');
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    expect(screen.getByText(/آخر مزامنة للتقييم/)).toBeInTheDocument();
  });

  it('an un-synced evaluation says so rather than showing a bare number', async () => {
    renderTrainer(UNRATED, '#evaluation');
    await screen.findByRole('heading', { level: 1, name: 'م. نورة الشمري' });
    expect(screen.getByText(content.profile.evaluationNeverSynced)).toBeInTheDocument();
    expect(screen.getByText(content.notEvaluated)).toBeInTheDocument();
  });

  it('an idle trainer’s profile repeats that it is monitoring only', async () => {
    renderTrainer(IDLE);
    await screen.findByRole('heading', { level: 1, name: 'أ. خالد المطيري' });
    expect(screen.getByText(content.idleNote)).toBeInTheDocument();
  });

  /* ── F2 — the identity card ────────────────────────────────────────────── */

  it('J-15/F2/AC-1: the card carries the matrix rows and nothing else', async () => {
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    const card = await openCard(user);
    for (const label of [
      // Notion «Identity Card Template Fields», 2026-09-29: front cover + the
      // inner panel's four groups.
      content.identityCard.sections.overview,
      content.identityCard.sections.experience,
      content.identityCard.sections.academic,
      content.identityCard.sections.relatedFields,
      content.identityCard.fields.sector,
      content.identityCard.fields.participationTypes,
      content.identityCard.fields.experience,
      content.identityCard.fields.recentRoles,
      content.identityCard.fields.academicQualifications,
      content.identityCard.fields.relatedFields,
      content.identityCard.fields.certifications,
      content.identityCard.fields.socialAccounts,
    ]) {
      expect(within(card).getByText(label)).toBeInTheDocument();
    }
  });

  it('P-395: the card is a dialog that traps focus and hands it back to the hero button', async () => {
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    // Not on the page until asked for.
    expect(screen.queryByText(content.identityCard.sections.academic)).not.toBeInTheDocument();
    const opener = screen.getByRole('button', { name: content.identityCard.open });
    const dialog = await openCard(user);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    // The design's «export unavailable» note is obsolete since P-387.
    expect(within(dialog).queryByText(/غير متاح/)).not.toBeInTheDocument();
    await expectNoA11yViolations(dialog);
    await user.click(
      within(dialog).getAllByRole('button', { name: content.identityCard.close })[1]
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it('J-15 matrix: related fields and social accounts come from the profile, so no row is reported missing', async () => {
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    await openCard(user);
    expect(screen.getByText('القيادة وإدارة الأعمال العالمية')).toBeInTheDocument();
    expect(screen.getByText('https://www.linkedin.com/in/example')).toBeInTheDocument();
    expect(screen.queryByText(content.identityCard.missingSource)).not.toBeInTheDocument();
  });

  it('RUN-017: the comprehensive profile carries the approved application, its files and (F-0301) the bank data', async () => {
    const base = createMockTrainerSearchProvider({ latencyMs: 0 });
    setTrainerSearchServiceForTesting({
      ...base,
      async getTrainerProfile(id) {
        const result = await base.getTrainerProfile(id);
        return result.ok
          ? { ok: true, value: { ...result.value, bankData: { iban: 'SA0380000000608010167519' } } }
          : result;
      },
    });
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    const application = screen.getByRole('region', { name: content.profile.applicationHeading });
    // The identity data the profile never showed — from the application.
    expect(within(application).getByText('1012345678')).toBeInTheDocument();
    expect(within(application).getByText('سعودي')).toBeInTheDocument();
    // The files and the bank data are on the documents tab (P-395).
    await openTab(user, content.profile.documentsTab);
    expect(screen.getByText('cv.pdf')).toBeInTheDocument();
    const bank = screen.getByRole('region', { name: profileContent.bankData.heading });
    expect(within(bank).getByText('SA0380000000608010167519')).toBeInTheDocument();
  });

  it('RUN-017: no bank-data panel for a viewer the server withheld it from', async () => {
    renderTrainer(ACTIVE, '#documents');
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    expect(screen.getByText('cv.pdf')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: profileContent.bankData.heading })
    ).not.toBeInTheDocument();
  });

  it('RUN-025: a viewer holding F-0411 sets the file status by hand, with a mandatory reason', async () => {
    const copy = content.profile.fileStatusControl;
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    const panel = screen.getByRole('region', { name: copy.heading });

    await user.click(within(panel).getByRole('combobox', { name: copy.statusLabel }));
    await user.click(await screen.findByRole('option', { name: content.fileStatuses.suspended }));
    // No reason, no change.
    await user.click(within(panel).getByRole('button', { name: copy.submit }));
    expect(await within(panel).findByText(copy.reasonRequired)).toBeInTheDocument();

    // P-395 — one line, inline with the select and save; still required.
    const reasonField = within(panel).getByLabelText(copy.reasonLabel, { exact: false });
    expect(reasonField.tagName).toBe('INPUT');
    await user.type(reasonField, 'مخالفة');
    await user.click(within(panel).getByRole('button', { name: copy.submit }));
    expect(await within(panel).findByText(copy.saved)).toBeInTheDocument();
    expect(screen.getByText(copy.manualTag)).toBeInTheDocument();
    expect(screen.getAllByText(content.fileStatuses.suspended).length).toBeGreaterThan(0);
    await expectNoA11yViolations(document.body);
  });

  it('RUN-025: no file-status control for a viewer without F-0411', async () => {
    const base = createMockTrainerSearchProvider({ latencyMs: 0 });
    setTrainerSearchServiceForTesting({
      ...base,
      async getTrainerProfile(id) {
        const result = await base.getTrainerProfile(id);
        return result.ok
          ? { ok: true, value: { ...result.value, canSetFileStatus: false } }
          : result;
      },
    });
    renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    expect(
      screen.queryByRole('region', { name: content.profile.fileStatusControl.heading })
    ).not.toBeInTheDocument();
  });

  it('shows free-text experience as written, never as "NaN"', async () => {
    renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    expect(screen.getAllByText('من 11 إلى 15 سنة').length).toBeGreaterThan(0);
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  });

  it('the card shows the overview, the two most recent roles, and degree / university / year', async () => {
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    await openCard(user);
    expect(screen.getByText('البنوك')).toBeInTheDocument();
    expect(screen.getByText('ورش عمل متخصصة')).toBeInTheDocument();
    // A role still held reads «حتى الآن»; years go through the formatter.
    expect(
      screen.getByText('مدير التطوير المهني — الأكاديمية المالية (2020–حتى الآن)')
    ).toBeInTheDocument();
    expect(screen.getByText('مستشار تدريب — بنك محلي (2014–2019)')).toBeInTheDocument();
    expect(screen.getByText(/جامعة الملك سعود، 2012$/)).toBeInTheDocument();
  });

  it('BUG-051: the card is exported as a PDF of the card itself, named after the trainer', async () => {
    pdfSucceeds();
    pdf.toPng.mockReset().mockResolvedValue('data:image/png;base64,AAAA');
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    await openCard(user);
    const button = screen.getByRole('button', { name: content.identityCard.export });
    expect(button).toBeEnabled();

    await user.click(button);

    await waitFor(() => expect(pdf.save).toHaveBeenCalledWith('trainer-card-د-سارة-العتيبي.pdf'));
    // The captured node is the card — its rows, not the dialog's chrome — and it
    // is drawn outside the dialog (P-395), so nothing of the dialog's box is inherited.
    const captured = pdf.toPng.mock.calls[0][0];
    expect(captured.closest('[role="dialog"]')).toBeNull();
    expect(within(captured).getByText(content.identityCard.fields.certifications)).toBeTruthy();
    expect(within(captured).queryByText(content.identityCard.heading)).toBeNull();
    expect(within(captured).queryByRole('button')).toBeNull();
    expect(pdf.addImage).toHaveBeenCalledWith(
      'data:image/png;base64,AAAA',
      'PNG',
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      undefined,
      'FAST'
    );
    expect(screen.queryByText(content.identityCard.exportFailed)).not.toBeInTheDocument();
    await waitFor(() => expect(button).toBeEnabled());
  });

  it('BUG-051: a failed export says so, and the button can be used again', async () => {
    pdfSucceeds();
    pdf.toPng.mockReset().mockRejectedValue(new Error('canvas tainted'));
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    await openCard(user);
    const button = screen.getByRole('button', { name: content.identityCard.export });

    await user.click(button);

    expect(await screen.findByText(content.identityCard.exportFailed)).toBeInTheDocument();
    expect(pdf.save).not.toHaveBeenCalled();
    await waitFor(() => expect(button).toBeEnabled());
    expect(button).not.toHaveAttribute('aria-busy');
    await expectNoA11yViolations(document.body);
  });

  it('BUG-051: the button is busy and disabled while the PDF is drawn', async () => {
    pdfSucceeds();
    let finish: (value: string) => void = () => undefined;
    pdf.toPng.mockReset().mockReturnValue(
      new Promise<string>((resolve) => {
        finish = resolve;
      })
    );
    const { user } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    await openCard(user);
    const button = screen.getByRole('button', { name: content.identityCard.export });

    await user.click(button);

    await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'));
    expect(button).toBeDisabled();
    finish('data:image/png;base64,AAAA');
    await waitFor(() => expect(pdf.save).toHaveBeenCalled());
    await waitFor(() => expect(button).toBeEnabled());
  });

  /* ── states ────────────────────────────────────────────────────────────── */

  it('routes an unknown trainer id to the not-found state, and that state is a page with a heading', async () => {
    renderTrainer('does-not-exist');
    expect(await screen.findByText(content.errors.notFoundTitle)).toBeInTheDocument();

    /*
      These branches used to be `<Section aria-label>` → `<ErrorState>` and
      nothing else. `ErrorState` composes `Alert`, which renders its title as
      text — so the page carried **no heading element at all**, and a reader
      navigating by heading found nothing here. `PageLoadError` promotes the
      title to a real `<h1>`; this is what stops that regressing.
    */
    expect(
      screen.getByRole('heading', { level: 1, name: content.errors.notFoundTitle })
    ).toBeInTheDocument();
  });

  it('shows a retryable error state on a transport failure', async () => {
    injectProvider({ failWith: { status: 500, message: 'boom' } });
    seedExpertHubSession(['internal']);
    const { user } = renderExpertHubAt(expertHubPaths.internalTrainers);
    expect(await screen.findByText(content.errors.loadTitle)).toBeInTheDocument();
    injectProvider();
    await user.click(screen.getByRole('button', { name: content.errors.retry }));
    expect(await screen.findByText('د. سارة العتيبي')).toBeInTheDocument();
  });

  it('reaches the database from the internal dashboard', async () => {
    seedExpertHubSession(['internal']);
    renderExpertHubAt(expertHubPaths.internal);
    const link = await screen.findByRole('link', { name: /قاعدة المدربين/ });
    expect(link).toHaveAttribute('href', expertHubPaths.internalTrainers);
  });

  it('renders RTL by default and has no automatically-detectable a11y violations', async () => {
    const { container } = renderTrainer(ACTIVE);
    await screen.findByRole('heading', { level: 1, name: 'د. سارة العتيبي' });
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    await expectNoA11yViolations(container);
  });
});
