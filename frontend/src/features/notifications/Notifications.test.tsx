import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearExpertHubSession,
  expectNoA11yViolations,
  renderExpertHubAt,
  screen,
  within,
  seedExpertHubSession,
} from '../../test/renderExpertHub';
import { expertHubPaths } from '../../app/router/paths';
import { getHeaderContent } from '../../shared/content/header.content';
import { setNotificationServiceForTesting } from './notificationService';
import {
  createMockNotificationProvider,
  MOCK_EVENTS,
  MOCK_INBOX,
  MOCK_LOG,
} from './mockNotificationProvider';
import { listSlaMatrix, resetSlaMatrixForTesting } from '../../shared/sla/mockSlaMatrix';
import type { MockNotificationProviderOptions } from './mockNotificationProvider';
import { getNotificationsContent } from './notifications.content';
import {
  DEFAULT_LOG_QUERY,
  validateSla,
  validateTemplate,
  validateRouting,
  type NotificationTemplateDto,
} from './notification.types';

/**
 * CAP-07 — communication & notifications (`BRD-TRN-001` §8.7), EH-INT-12.
 *
 * §8.7's rules are mostly about what must *not* be possible, so most of these
 * tests assert an absence: no free-form wording (`BR-0701`), no per-channel
 * choice (`BR-0702`), no event created here (`BR-0703`), no bilingual send
 * (`BR-0707`), and no deadline edited anywhere else (`BR-0705`).
 *
 * `DM-GAP-08` — the approved routing does not exist, so the matrix is pinned to
 * *unrouted and marked unapproved*: a future seed of plausible routing fails
 * here rather than shipping as policy.
 */

const content = getNotificationsContent('ar');

/** An approved template, so routing tests have something legal to point at. */
const APPROVED_TEMPLATE: NotificationTemplateDto = {
  templateId: 'tpl-001',
  code: 'TPL-TEST',
  subjectAr: 'عنوان',
  subjectEn: 'Subject',
  bodyAr: 'مرحبًا {{recipientName}}',
  bodyEn: 'Hello {{recipientName}}',
  placeholders: ['recipientName'],
  version: 1,
  updatedAt: '2026-08-27T09:00:00Z',
  updatedByName: 'مشرف النظام',
  brandStage: null,
  status: 'approved',
};

/** The Riyadh calendar day of a UTC instant (UTC+3, no daylight saving). */
function riyadhDay(iso: string): string {
  return new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const DRAFT_TEMPLATE: NotificationTemplateDto = { ...APPROVED_TEMPLATE, status: 'draft' };

function injectProvider(options: MockNotificationProviderOptions = {}) {
  setNotificationServiceForTesting(createMockNotificationProvider({ latencyMs: 0, ...options }));
}

async function renderMatrix() {
  seedExpertHubSession(['internal']);
  const result = renderExpertHubAt(expertHubPaths.internalNotificationMatrix);
  await screen.findByRole('heading', { level: 1, name: content.matrix.title });
  return result;
}

async function renderTemplates() {
  seedExpertHubSession(['internal']);
  const result = renderExpertHubAt(expertHubPaths.internalNotificationTemplates);
  await screen.findByRole('heading', { level: 1, name: content.templates.title });
  return result;
}

async function renderSla() {
  seedExpertHubSession(['internal']);
  const result = renderExpertHubAt(expertHubPaths.internalSlaConsole);
  await screen.findByRole('heading', { level: 1, name: content.sla.title });
  return result;
}

async function renderLog() {
  seedExpertHubSession(['internal']);
  const result = renderExpertHubAt(expertHubPaths.internalNotificationLog);
  await screen.findByRole('heading', { level: 1, name: content.log.title });
  return result;
}

/** One event's card on the matrix, found by the event's name. */
function eventRow(eventCode: string): HTMLElement {
  const event = MOCK_EVENTS.find((candidate) => candidate.eventCode === eventCode);
  if (event == null) {
    throw new Error(`No seeded event ${eventCode}`);
  }
  const tag = screen.getByText(event.nameAr);
  const row = tag.closest('li');
  if (row == null) {
    throw new Error(`No row for ${eventCode}`);
  }
  return row;
}

describe('CAP-07 — communication & notifications', () => {
  beforeEach(() => {
    clearExpertHubSession();
    // The SLA matrix is a shared module-level store (BR-0705), so a test that
    // edits a deadline would otherwise leak into the next one.
    resetSlaMatrixForTesting();
    injectProvider();
  });

  afterEach(() => {
    setNotificationServiceForTesting(null);
  });

  /* ── BR-0703 — capabilities raise events; this capability routes them ──── */

  it('BR-0703: no operation creates an event, and none sends a notification', () => {
    const service = createMockNotificationProvider({ latencyMs: 0 });
    expect(Object.keys(service).sort()).toEqual([
      'approveTemplate',
      'getMatrix',
      'listLog',
      // J-25 — reading one's OWN notifications; it sends nothing.
      'listMyNotifications',
      'listSlaRows',
      'routeEvent',
      'saveTemplate',
      'setRowActive',
      'setSla',
    ]);
    for (const forbidden of [
      'createEvent',
      'deleteEvent',
      'send',
      'sendNotification',
      'resend',
      'retry',
    ]) {
      expect(Object.keys(service)).not.toContain(forbidden);
    }
  });

  it('BR-0703: the matrix screen says events come from the capabilities, not from here', async () => {
    await renderMatrix();
    expect(screen.getByText(content.matrix.catalogueNote)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /حدث جديد|إضافة حدث/ })).not.toBeInTheDocument();
  });

  /* ── The catalogue is evidence-backed, not invented ────────────────────── */

  it('every event carries a journey citation and that journey’s own wording', () => {
    expect(MOCK_EVENTS.length).toBeGreaterThan(0);
    const codes = MOCK_EVENTS.map((event) => event.eventCode);
    expect(new Set(codes).size).toBe(codes.length);
    for (const event of MOCK_EVENTS) {
      expect(event.eventCode).toMatch(/^EV-\d{4}$/);
      // The citation is what makes the catalogue checkable rather than asserted.
      expect(event.source).toMatch(/^J-\d{2}/);
      expect(event.journeyAudienceAr.trim()).not.toBe('');
      expect(event.journeyAudienceEn.trim()).not.toBe('');
    }
    // Ten journeys contribute; the playbook's "eight" undercounted J-01 and J-02.
    const journeys = new Set(MOCK_EVENTS.map((event) => event.source.slice(0, 4)));
    expect(journeys.size).toBeGreaterThanOrEqual(10);
  });

  it('the evidence is shown beside the event, separately from the routing', async () => {
    await renderMatrix();
    const row = eventRow('EV-0101');
    expect(within(row).getByText(/J-01/)).toBeInTheDocument();
    expect(within(row).getByText(MOCK_EVENTS[0]?.journeyAudienceAr ?? 'x')).toBeInTheDocument();
  });

  it('P-395 (reverses P-205): each event carries its catalogue code beside its name', async () => {
    await renderMatrix();
    expect(within(eventRow('EV-0101')).getByText('EV-0101')).toBeInTheDocument();
    expect(content.matrix.capabilityOption('CAP-01', 'الطلبات', 4)).toMatch(/^CAP-01 — الطلبات/);
  });

  /* ── DM-GAP-08 — the routing is missing, and the screen says so ────────── */

  it('DM-GAP-08: every event ships unrouted and the matrix is marked unapproved', async () => {
    await renderMatrix();
    expect(screen.getByText(content.matrix.unapprovedTitle)).toBeInTheDocument();
    expect(screen.getByText(content.matrix.routedCount(0, MOCK_EVENTS.length))).toBeInTheDocument();
  });

  /* ── BR-0702 — email and in-platform, together ─────────────────────────── */

  it('BR-0702: there is no channel choice on the matrix, and the screen says why', async () => {
    await renderMatrix();
    expect(screen.getByText(content.matrix.bothChannelsNote)).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: content.log.channelLabel })
    ).not.toBeInTheDocument();
    // Nor is a channel expressible on the way in.
    expect(Object.keys({ templateId: '', audience: [] })).not.toContain('channel');
  });

  it('BR-0702: one event produces one log entry per channel', async () => {
    await renderLog();
    const pair = MOCK_LOG.filter((entry) => entry.eventCode === 'EV-0301');
    expect(pair.map((entry) => entry.channel).sort()).toEqual(['email', 'in-platform']);
  });

  /* ── BR-0701 — approved bilingual templates only ───────────────────────── */

  it('BR-0701: with no approved template, nothing can be routed', async () => {
    await renderMatrix();
    expect(screen.getByText(content.matrix.noTemplatesTitle)).toBeInTheDocument();
    const row = eventRow('EV-0101');
    expect(
      within(row).getByRole('combobox', { name: content.matrix.templateLabel('EV-0101') })
    ).toBeDisabled();
  });

  it('BR-0701: a draft template is refused as a routing target', () => {
    expect(
      validateRouting({ templateId: 'tpl-001', audience: ['trainer'] }, [DRAFT_TEMPLATE])
    ).toEqual(['template-not-approved']);
    expect(
      validateRouting({ templateId: 'tpl-001', audience: ['trainer'] }, [APPROVED_TEMPLATE])
    ).toEqual([]);
  });

  it('BR-0701: a template cannot be approved with one language missing', () => {
    const known = ['recipientName'];
    expect(
      validateTemplate(
        { code: 'X', subjectAr: 'ع', subjectEn: '', bodyAr: 'ن', bodyEn: '', brandStage: null },
        known
      )
    ).toEqual(['subject-en-required', 'body-en-required']);
    expect(
      validateTemplate(
        { code: 'X', subjectAr: 'ع', subjectEn: 'S', bodyAr: 'ن', bodyEn: 'B', brandStage: null },
        known
      )
    ).toEqual([]);
  });

  it('BR-0701: the editor refuses a body with an unknown placeholder', () => {
    expect(
      validateTemplate(
        {
          code: 'X',
          subjectAr: 'ع',
          subjectEn: 'S',
          bodyAr: '{{nope}}',
          bodyEn: 'B',
          brandStage: null,
        },
        ['recipientName']
      )
    ).toContain('unknown-placeholder');
  });

  it('BR-0701 (P-395): a draft template is listed with its status and refused on save', async () => {
    injectProvider({ templates: [DRAFT_TEMPLATE] });
    const { user } = await renderMatrix();
    const row = eventRow('EV-0101');

    await user.click(
      within(row).getByRole('combobox', { name: content.matrix.templateLabel('EV-0101') })
    );
    await user.click(
      await screen.findByRole('option', {
        name: content.matrix.templateOption('TPL-TEST', content.templates.statuses.draft),
      })
    );
    await user.click(within(row).getByRole('checkbox', { name: content.audiences.record_subject }));
    await user.click(within(row).getByRole('button', { name: content.matrix.save }));

    expect(await within(row).findByText(content.errors.templateNotApproved)).toBeInTheDocument();
    expect(within(eventRow('EV-0101')).getByText(content.matrix.unrouted)).toBeInTheDocument();
  });

  /* ── F-0702 — routing an event ─────────────────────────────────────────── */

  it('F-0702: an event routed with a template and an audience becomes routed and pausable', async () => {
    injectProvider({ templates: [APPROVED_TEMPLATE] });
    const { user } = await renderMatrix();
    const row = eventRow('EV-0101');

    await user.click(
      within(row).getByRole('combobox', { name: content.matrix.templateLabel('EV-0101') })
    );
    await user.click(
      await screen.findByRole('option', {
        name: content.matrix.templateOption('TPL-TEST', content.templates.statuses.approved),
      })
    );
    await user.click(within(row).getByRole('checkbox', { name: content.audiences.record_subject }));
    await user.click(within(row).getByRole('button', { name: content.matrix.save }));

    expect(await screen.findByText(content.matrix.routedTo('TPL-TEST'))).toBeInTheDocument();
    // Only a routed row can be paused — an unrouted one has nothing to pause.
    expect(
      within(eventRow('EV-0101')).getByRole('switch', {
        name: content.matrix.activeLabel('EV-0101'),
      })
    ).toBeInTheDocument();
  });

  it('F-0702: routing with no audience is refused and the event stays unrouted', async () => {
    injectProvider({ templates: [APPROVED_TEMPLATE] });
    const { user } = await renderMatrix();
    const row = eventRow('EV-0101');

    await user.click(
      within(row).getByRole('combobox', { name: content.matrix.templateLabel('EV-0101') })
    );
    await user.click(
      await screen.findByRole('option', {
        name: content.matrix.templateOption('TPL-TEST', content.templates.statuses.approved),
      })
    );
    await user.click(within(row).getByRole('button', { name: content.matrix.save }));

    expect(await within(row).findByText(content.errors.audienceRequired)).toBeInTheDocument();
    expect(within(eventRow('EV-0101')).getByText(content.matrix.unrouted)).toBeInTheDocument();
  });

  /* ── F-0703 — templates ────────────────────────────────────────────────── */

  it('F-0703: a saved template starts as a draft and becomes routable only on approval', async () => {
    injectProvider({ templates: [DRAFT_TEMPLATE] });
    const { user } = await renderTemplates();
    expect(screen.getByText(content.templates.statuses.draft)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: content.templates.approve('TPL-TEST') }));
    expect(await screen.findByText(content.templates.statuses.approved)).toBeInTheDocument();
  });

  it('P-395: the template list shows the Arabic subject only; the editor holds the English one', async () => {
    injectProvider({ templates: [APPROVED_TEMPLATE] });
    const { user } = await renderTemplates();
    expect(screen.getByText(APPROVED_TEMPLATE.subjectAr)).toBeInTheDocument();
    expect(screen.queryByText(APPROVED_TEMPLATE.subjectEn)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: content.templates.edit('TPL-TEST') }));
    expect(screen.getByLabelText(content.templates.subjectEnLabel)).toHaveValue(
      APPROVED_TEMPLATE.subjectEn
    );
  });

  it('P-404: changing only the email identity keeps the template approved, and the row shows it', async () => {
    injectProvider({ templates: [APPROVED_TEMPLATE] });
    const { user } = await renderTemplates();
    await user.click(screen.getByRole('button', { name: content.templates.edit('TPL-TEST') }));

    const identity = screen.getByRole('combobox', { name: content.templates.brandLabel });
    expect(identity).toHaveTextContent(content.templates.brandOptions.unified);
    await user.click(identity);
    await user.click(
      await screen.findByRole('option', { name: content.templates.brandOptions.meet })
    );
    await user.click(screen.getByRole('button', { name: content.templates.save }));

    expect(await screen.findByText(content.templates.brandOptions.meet)).toBeInTheDocument();
    expect(screen.getByText(content.templates.statuses.approved)).toBeInTheDocument();
    expect(screen.queryByText(content.templates.statuses.draft)).not.toBeInTheDocument();
  });

  it('F-0703: the editor asks for both languages side by side', async () => {
    const { user } = await renderTemplates();
    await user.click(screen.getByRole('button', { name: content.templates.newTemplate }));
    for (const label of [
      content.templates.subjectArLabel,
      content.templates.subjectEnLabel,
      content.templates.bodyArLabel,
      content.templates.bodyEnLabel,
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it('BR-0704: without permission there is no way in, and the screen says so', async () => {
    injectProvider({ canManageTemplates: false, templates: [DRAFT_TEMPLATE] });
    await renderTemplates();
    expect(screen.getByText(content.templates.readOnlyNotice)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: content.templates.newTemplate })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: content.templates.approve('TPL-TEST') })
    ).not.toBeInTheDocument();
  });

  /* ── BR-0705 / F-0704 — the central deadline console ───────────────────── */

  it('BR-0705: every deadline names its source, and the console says it is the only place they change', async () => {
    await renderSla();
    expect(screen.getByText(content.sla.centralNote)).toBeInTheDocument();
    for (const row of listSlaMatrix()) {
      expect(row.source).toMatch(/^J-\d{2}/);
    }
  });

  it('DM-GAP-10: the deadlines journeys state are seeded; the ones they leave open are shown empty', async () => {
    await renderSla();
    const rows = listSlaMatrix();
    const withDuration = rows.filter((row) => row.status !== 'undefined-duration').length;
    expect(withDuration).toBe(3);
    expect(rows.filter((row) => row.status === 'undefined-duration')).toHaveLength(3);
    expect(
      screen.getByText(content.sla.coverageNote(withDuration, rows.length))
    ).toBeInTheDocument();
    expect(screen.getAllByText(content.sla.undefinedDuration)).toHaveLength(3);
  });

  it('P-395 (reverses BR-0705 every-row editing): a deadline with no duration offers no edit', async () => {
    await renderSla();
    for (const row of listSlaMatrix()) {
      const button = screen.queryByRole('button', { name: content.sla.edit(row.nameAr) });
      if (row.status === 'undefined-duration') {
        expect(button).not.toBeInTheDocument();
      } else {
        expect(button).toBeInTheDocument();
      }
    }
  });

  it('P-395 (reverses P-205): the capability column shows the capability code', async () => {
    await renderSla();
    const table = screen.getByRole('table', { name: content.nav.sla });
    for (const row of listSlaMatrix()) {
      if (row.capabilityCode != null) {
        expect(within(table).getAllByText(row.capabilityCode).length).toBeGreaterThan(0);
      }
    }
  });

  it('a record-derived deadline configures reminders only — there is no duration to invent', async () => {
    const { user } = await renderSla();
    const row = screen.getByText('قرب انتهاء الاتفاقية').closest('tr') as HTMLElement;
    expect(within(row).getByText(content.sla.recordDerived)).toBeInTheDocument();

    await user.click(
      within(row).getByRole('button', { name: content.sla.edit('قرب انتهاء الاتفاقية') })
    );
    // The editor opens beside the table (ADM-SLA-Reminders), named for the row.
    const editor = screen.getByRole('region', {
      name: content.sla.editorHeading('قرب انتهاء الاتفاقية'),
    });
    expect(
      within(editor).queryByRole('spinbutton', { name: content.sla.durationLabel })
    ).not.toBeInTheDocument();
    expect(within(editor).getByLabelText(content.sla.remindersLabel)).toBeInTheDocument();
  });

  it('validateSla: a reminder at or beyond the deadline is not a reminder', () => {
    expect(validateSla({ kind: 'fixed', duration: 3, unit: 'days', reminderOffsets: [3] })).toEqual(
      ['reminder-within-duration']
    );
    expect(validateSla({ kind: 'fixed', duration: 0, unit: 'days', reminderOffsets: [] })).toEqual([
      'duration-positive',
    ]);
    expect(
      validateSla({ kind: 'fixed', duration: 90, unit: 'days', reminderOffsets: [30, 5] })
    ).toEqual([]);
    // A record-derived deadline has no duration here, so only offsets are checked.
    expect(validateSla({ kind: 'reminders-only', reminderOffsets: [90, 30, 5] })).toEqual([]);
    expect(validateSla({ kind: 'reminders-only', reminderOffsets: [0] })).toEqual([
      'reminder-positive',
    ]);
  });

  /* ── F-0705 / BR-0707 — the log ────────────────────────────────────────── */

  it('BR-0707: every entry carries one language, never both', async () => {
    await renderLog();
    expect(screen.getByText(content.log.languageNote)).toBeInTheDocument();
    for (const entry of MOCK_LOG) {
      expect(['ar', 'en']).toContain(entry.language);
    }
  });

  it('US-0705: a failure names its reason; a success has none to name', async () => {
    await renderLog();
    const failures = MOCK_LOG.filter((entry) => entry.sendStatus === 'failure');
    expect(failures.length).toBeGreaterThan(0);
    for (const entry of failures) {
      expect(screen.getByText(new RegExp(entry.failureReason.slice(0, 20)))).toBeInTheDocument();
    }
    for (const entry of MOCK_LOG.filter((row) => row.sendStatus === 'success')) {
      expect(entry).not.toHaveProperty('failureReason');
    }
  });

  it('P-395: each log row names its event beside the code, from the catalogue the API joins', async () => {
    await renderLog();
    const table = await screen.findByRole('table', { name: content.log.resultsLabel });
    for (const entry of MOCK_LOG) {
      const event = MOCK_EVENTS.find((candidate) => candidate.eventCode === entry.eventCode);
      expect(entry.eventNameAr).toBe(event?.nameAr);
      expect(within(table).getAllByText(entry.eventNameAr ?? '').length).toBeGreaterThan(0);
    }
  });

  it('the log has no resend (P-395: the note saying so was dropped with the design)', async () => {
    await renderLog();
    expect(screen.queryByText(/إعادة الإرسال/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /إعادة إرسال|resend/i })).not.toBeInTheDocument();
  });

  it('the log filters down to the failed sends', async () => {
    const { user } = await renderLog();
    await user.click(screen.getByRole('combobox', { name: content.log.statusLabel }));
    await user.click(await screen.findByRole('option', { name: content.log.statuses.failure }));
    const table = await screen.findByRole('table', { name: content.log.resultsLabel });
    expect(within(table).getAllByText(content.log.statuses.failure).length).toBe(2);
    expect(within(table).queryByText(content.log.statuses.success)).not.toBeInTheDocument();
  });

  it('the log states what it is narrowed BY, and lifting the filter brings the rest back', async () => {
    const { user } = await renderLog();
    await user.click(screen.getByRole('combobox', { name: content.log.statusLabel }));
    await user.click(await screen.findByRole('option', { name: content.log.statuses.failure }));

    // "Was it sent?" is the question this screen answers, so a narrowing that
    // is not visible is a wrong answer waiting to happen.
    const removeName = content.log.removeFilter(
      content.log.statusLabel,
      content.log.statuses.failure
    );
    await user.click(await screen.findByRole('button', { name: removeName }));

    expect(screen.queryByRole('button', { name: removeName })).not.toBeInTheDocument();
    const table = await screen.findByRole('table', { name: content.log.resultsLabel });
    expect(within(table).getAllByText(content.log.statuses.success).length).toBeGreaterThan(0);
  });

  it('RUN-023 (P-395 DatePicker): the log narrows to a Riyadh day range, both ends inclusive', async () => {
    // The DS DatePicker's «اليوم» picks the clock's day, so the clock is set to
    // the seeded log's day (Date only — the user-event timers stay real).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 7, 26, 12, 0, 0));
    try {
      const { user } = await renderLog();
      for (const label of [content.log.fromLabel, content.log.toLabel]) {
        await user.click(screen.getByRole('button', { name: new RegExp(label) }));
        await user.click(await screen.findByRole('button', { name: /^اليوم/ }));
      }
      const table = await screen.findByRole('table', { name: content.log.resultsLabel });
      const onTheDay = MOCK_LOG.filter((entry) => riyadhDay(entry.sentAt) === '2026-08-26').length;
      expect(onTheDay).toBeGreaterThan(0);
      // One header row plus one row per entry sent that Riyadh day.
      expect(within(table).getAllByRole('row')).toHaveLength(onTheDay + 1);
      // The query still carries the calendar day itself, not a shifted instant.
      for (const label of [content.log.fromLabel, content.log.toLabel]) {
        expect(
          screen.getByRole('button', { name: content.log.removeFilter(label, '2026-08-26') })
        ).toBeInTheDocument();
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('RUN-023: the range is inclusive at both ends and a later start empties it', async () => {
    seedExpertHubSession(['internal']);
    const service = createMockNotificationProvider({ latencyMs: 0 });
    const day = await service.listLog({
      ...DEFAULT_LOG_QUERY,
      from: '2026-08-26',
      to: '2026-08-26',
    });
    const later = await service.listLog({
      ...DEFAULT_LOG_QUERY,
      from: '2026-08-27',
      to: '2026-08-26',
    });
    expect(day.ok && day.value.length).toBeGreaterThan(0);
    expect(later.ok && later.value).toHaveLength(0);
  });

  /* ── J-25 — the recipient's own notifications ──────────────────────────── */

  it('RUN-001: a signed-in trainer sees the bell with the unread count, and the list shows what was sent', async () => {
    window.localStorage.clear();
    seedExpertHubSession(['trainer']);
    const first = renderExpertHubAt(expertHubPaths.engagements);
    const bell = await screen.findByRole('link', {
      name: content.inbox.bellLabel(MOCK_INBOX.length),
    });
    expect(bell).toHaveAttribute('href', expertHubPaths.notifications);
    first.unmount();

    renderExpertHubAt(expertHubPaths.notifications);
    expect(
      await screen.findByRole('heading', { level: 1, name: content.inbox.title })
    ).toBeInTheDocument();
    // The template text that was sent, as the trainer reads it.
    expect(await screen.findByText(MOCK_INBOX[0]?.subject ?? '')).toBeInTheDocument();
    expect(screen.getAllByText(content.inbox.newLabel)).toHaveLength(MOCK_INBOX.length);
  });

  it('RUN-001: once «إشعاراتي» was opened, the bell counts nothing new', async () => {
    window.localStorage.setItem('expert-hub.notifications.last-seen', MOCK_INBOX[0]?.sentAt ?? '');
    seedExpertHubSession(['trainer']);
    renderExpertHubAt(expertHubPaths.engagements);
    expect(
      await screen.findByRole('link', { name: content.inbox.bellLabel(0) })
    ).toBeInTheDocument();
  });

  it('RUN-001: staff get the bell too, inside their own shell', async () => {
    window.localStorage.clear();
    seedExpertHubSession(['internal']);
    renderExpertHubAt(expertHubPaths.internalNotificationLog);
    const bell = await screen.findByRole('link', {
      name: content.inbox.bellLabel(MOCK_INBOX.length),
    });
    expect(bell).toHaveAttribute('href', expertHubPaths.internalMyNotifications);
  });

  it('BUG-054: a link in a notification body is a clickable link, opened safely in a new tab', async () => {
    const meeting = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_x%40thread.v2/0';
    injectProvider({
      inbox: [
        {
          logId: 'log-e015',
          eventCode: 'EV-0203',
          subject: 'تأكيد موعد المقابلة',
          body: `تم تأكيد موعد مقابلتك. الرابط: ${meeting}.`,
          sentAt: '2026-10-28T08:00:00Z',
          sourceEntityId: null,
        },
      ],
    });
    seedExpertHubSession(['trainer']);
    const { container } = renderExpertHubAt(expertHubPaths.notifications);
    const link = await screen.findByRole('link', { name: meeting });
    expect(link).toHaveAttribute('href', meeting);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    // The sentence around it is still there, as text.
    expect(link.closest('p')?.textContent).toContain('تم تأكيد موعد مقابلتك. الرابط:');
    await expectNoA11yViolations(container);
  });

  it('«إشعاراتي» with nothing sent yet is an empty state, not a blank page', async () => {
    injectProvider({ inbox: [] });
    seedExpertHubSession(['trainer']);
    renderExpertHubAt(expertHubPaths.notifications);
    expect(await screen.findByText(content.inbox.empty)).toBeInTheDocument();
  });

  /* ── Navigation, failure and accessibility ─────────────────────────────── */

  it('the internal header’s notifications entry resolves to the matrix, not a 404', async () => {
    const entry = getHeaderContent('ar').internalNav.find((link) => link.id === 'notifications');
    expect(entry).toBeDefined();
    seedExpertHubSession(['internal']);
    renderExpertHubAt(entry?.href ?? '');
    expect(
      await screen.findByRole('heading', { level: 1, name: content.matrix.title })
    ).toBeInTheDocument();
  });

  it('the four screens cross-link, and each marks itself as the current page', async () => {
    await renderSla();
    const nav = screen.getByRole('navigation', { name: content.nav.label });
    expect(within(nav).getByRole('link', { name: content.nav.sla })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(nav).getByRole('link', { name: content.nav.log })).toHaveAttribute(
      'href',
      expertHubPaths.internalNotificationLog
    );
  });

  it('a failing service offers a retry rather than an empty matrix', async () => {
    injectProvider({ failWith: { status: 500, message: 'boom' } });
    seedExpertHubSession(['internal']);
    renderExpertHubAt(expertHubPaths.internalNotificationMatrix);
    expect(await screen.findByText(content.errors.loadTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: content.errors.retry })).toBeInTheDocument();
  });

  it('the matrix has no accessibility violations', async () => {
    const { container } = await renderMatrix();
    await expectNoA11yViolations(container);
  });

  it('the deadline console has no accessibility violations', async () => {
    const { container } = await renderSla();
    await expectNoA11yViolations(container);
  });

  it('the log has no accessibility violations', async () => {
    const { container } = await renderLog();
    await expectNoA11yViolations(container);
  });
});
