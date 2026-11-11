import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { UserEvent } from '@testing-library/user-event';
import {
  clearExpertHubSession,
  expectNoA11yViolations,
  fireEvent,
  renderExpertHubAt,
  screen,
  seedExpertHubSession,
  userEvent,
  within,
} from '../../test/renderExpertHub';
import { expertHubPaths, loginWithReturn } from '../../app/router/paths';
import type { ApplicationSummaryDto } from './application.types';
import { setApplicationsServiceForTesting } from './applicationsService';
import { setFormOptionsServiceForTesting } from './formOptionsService';
import {
  createMockApplicationsProvider,
  MOCK_APPLICATIONS,
  MOCK_DRAFT,
} from './mockApplicationsProvider';
import type { MockApplicationsProviderOptions } from './mockApplicationsProvider';
import { getNewApplicationContent } from './newApplication.content';
import { getIdentityContent } from '../identity/identity.content';
import { setIdentityServiceForTesting } from '../identity/identityService';
import { createMockIdentityProvider } from '../identity/mockIdentityProvider';

const content = getNewApplicationContent('ar');

/** Decided-only history: no draft, no un-decided → fresh draft allowed (BR-0101). */
const DECIDED_ONLY: readonly ApplicationSummaryDto[] = MOCK_APPLICATIONS.filter((item) =>
  ['approved', 'active', 'rejected', 'closed'].includes(item.status)
);

function injectProvider(options: MockApplicationsProviderOptions = {}) {
  setApplicationsServiceForTesting(createMockApplicationsProvider({ latencyMs: 0, ...options }));
}

async function renderPage() {
  seedExpertHubSession(['trainer']);
  const result = renderExpertHubAt(expertHubPaths.applicationsNew);
  await screen.findByRole('heading', { level: 1, name: content.title });
  return result;
}

/** Fresh-draft render (no existing draft, creation allowed). */
async function renderFresh() {
  injectProvider({ seed: DECIDED_ONLY, draftSeed: null });
  return renderPage();
}

/** `key` is a rule id, or `ruleId::entryId` for a per-entry attachment. */
function fileInputFor(container: HTMLElement, key: string): HTMLInputElement {
  // Attribute selector, not `#id`: a per-entry id contains `::`.
  const input = container
    .querySelector(`[id="eh-field-attachment-${key}"]`)
    ?.querySelector<HTMLInputElement>('input[type="file"]');
  if (input == null) {
    throw new Error(`no file input for ${key}`);
  }
  return input;
}

/** The upload slot itself — its uploader and the files listed under it. */
function fileSlot(container: HTMLElement, key: string): HTMLElement {
  return container.querySelector<HTMLElement>(`[id="eh-field-attachment-${key}"]`)!;
}

function pdf(name: string, sizeBytes = 1024): File {
  const file = new File(['x'], name, { type: 'application/pdf' });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
}

async function selectService(user: UserEvent, label: string) {
  await user.click(screen.getByRole('checkbox', { name: label }));
}

async function pickOption(user: UserEvent, comboboxName: RegExp, optionName: string) {
  await user.click(screen.getByRole('combobox', { name: comboboxName }));
  await user.click(await screen.findByRole('option', { name: optionName }));
}

/** DS DatePicker: the trigger carries the label; "today" completes the pick. */
async function pickToday(user: UserEvent, triggerName: RegExp) {
  await user.click(screen.getByRole('button', { name: triggerName }));
  await user.click(await screen.findByRole('button', { name: /^اليوم/ }));
}

/**
 * `fireEvent.change` for text on purpose: keystroke-by-keystroke typing across
 * ~20 inputs re-renders the step each key, which jsdom pays for in seconds
 * (the P-143 lesson). The assertions are about values, not typing.
 */
function setText(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

/** «التالي: <next step>» — the button names the step it leads to. */
const nextName = new RegExp(`^${content.actions.next}`);
const next = (user: UserEvent) => user.click(screen.getByRole('button', { name: nextName }));
const back = (user: UserEvent) =>
  user.click(screen.getByRole('button', { name: content.actions.back }));

/** The step's own H2 — the stepper repeats the same words as plain text. */
const stepHeading = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name });

/** Toggle a checkbox ON without un-ticking one a resumed draft already set. */
async function ensureChecked(user: UserEvent, name: string) {
  const box = screen.getByRole('checkbox', { name });
  if (!(box as HTMLInputElement).checked) {
    await user.click(box);
  }
}

/**
 * Since `dm-gap-01.2026-09-21` every schema section is its own step, so the
 * walk is one filler per step. Each filler fills only what the selected
 * services actually show — the per-service split of Section 5 means a
 * consultant and a trainer see different questions.
 */
async function fillPersonal(user: UserEvent) {
  setText(/الاسم الأول \(بالعربية\)/, 'خالد');
  setText(/الاسم الثاني \(بالعربية\)/, 'بن');
  setText(/الاسم الثالث \(بالعربية\)/, 'سعد');
  setText(/الاسم الأخير \(بالعربية\)/, 'العتيبي');
  setText(/الاسم الأول \(بالإنجليزية\)/, 'Khalid');
  setText(/الاسم الثاني \(بالإنجليزية\)/, 'Bin');
  setText(/الاسم الثالث \(بالإنجليزية\)/, 'Saad');
  setText(/الاسم الأخير \(بالإنجليزية\)/, 'AlOtaibi');
  setText(/رقم الهوية الوطنية/, '1000000001');
  await pickToday(user, /تاريخ الميلاد/);
  await pickOption(user, /الجنسية/, 'السعودية');
  await pickOption(user, /^الجنس(\s\*)?$/, 'ذكر');
  await pickOption(user, /^القطاع(\s\*)?$/, 'التمويل');
  await pickOption(user, /^المجال(\s\*)?$/, 'التحليل المالي والتمويل');
}

/** One qualification entry, certificate included (the file is per entry now). */
async function fillQualification(
  user: UserEvent,
  container: HTMLElement,
  entryId = 'education-1',
  fileName = 'degree.pdf'
) {
  const inEntry = (id: string) =>
    container.querySelector(`[id="eh-field-${entryId}::${id}"]`) as HTMLElement;
  await user.click(inEntry('qualificationType').querySelector('button')!);
  await user.click(await screen.findByRole('option', { name: 'بكالوريوس' }));
  // BUG-060 — a searchable list since dm-gap-01.2026-11-10.
  await user.click(inEntry('generalSpecialization').querySelector('[role="combobox"]')!);
  await user.click(await screen.findByRole('option', { name: 'الاقتصاد' }));
  await user.click(inEntry('specializationDetail').querySelector('[role="combobox"]')!);
  await user.click(await screen.findByRole('option', { name: 'المحاسبة' }));
  await user.click(inEntry('universityName').querySelector('[role="combobox"]')!);
  await user.click(await screen.findByRole('option', { name: 'جامعة الملك سعود' }));
  await user.click(inEntry('qualificationDate').querySelector('button')!);
  await user.click(await screen.findByRole('button', { name: /^اليوم/ }));
  await user.upload(
    fileInputFor(container, `qualification-certificate::${entryId}`),
    pdf(fileName)
  );
  expect(await screen.findByText(fileName)).toBeInTheDocument();
}

async function fillEducation(user: UserEvent, container: HTMLElement) {
  await fillQualification(user, container);
}

/** «الشهادات المهنية» is optional end to end — zero entries is a valid answer. */
async function fillCertifications() {
  /* nothing to fill */
}

/** P-395 — the CV is asked on the experience step, above the roles. */
async function uploadCv(user: UserEvent, container: HTMLElement, name = 'cv.pdf') {
  await user.upload(fileInputFor(container, 'cv'), pdf(name));
  expect(await screen.findByText(name)).toBeInTheDocument();
}

async function fillExperience(user: UserEvent, container?: HTMLElement) {
  if (container != null) {
    await uploadCv(user, container);
  }
  setText(/المسمى الوظيفي/, 'مستشار مالي');
  setText(/جهة العمل/, 'الأكاديمية المالية');
  await pickToday(user, /تاريخ البدء/);
  setText(/المسؤوليات/, 'تقديم الاستشارات المالية');
  // Mandatory since `dm-gap-01.2026-10-19` (RUN-019) while not working there.
  await pickToday(user, /تاريخ الانتهاء/);
  await pickOption(user, /عدد سنوات الخبرة/, 'من 1 إلى 5 سنوات');
}

async function fillTraining(user: UserEvent) {
  await ensureChecked(user, 'ورش عمل متخصصة');
  await ensureChecked(user, 'القيادات التنفيذية والعليا');
  const perService: readonly [RegExp, string][] = [
    // Mandatory for the Trainer since 2026-10-07 (`P-342`).
    [/هل سبق لك التدريب أو التحدث في فعاليات/, 'لا'],
    [/هل لديك مواد أو حقائب تدريبية جاهزة/, 'نعم'],
    [/نمط التقديم/, 'حضوري'],
    [/سنوات الخبرة التدريبية/, 'أقل من سنتين'],
    [/سنوات خبرة استشارات/, 'أقل من سنتين'],
    [/هل لديك مواد أو استشارات جاهزة/, 'نعم'],
    [/الخبرة في تطوير المحتوى أو كتابة الأسئلة/, 'أقل من سنتين'],
  ];
  for (const [name, option] of perService) {
    if (screen.queryByRole('combobox', { name }) != null) {
      await pickOption(user, name, option);
    }
  }
}

async function fillAvailability(user: UserEvent) {
  await pickOption(user, /نمط التعامل/, 'تفرغ جزئي');
  await pickOption(user, /مدى التوفر/, 'طوال العام');
  await pickOption(user, /عدد المشاركات الممكنة سنويًا/, '1–3 مشاركات');
  // BUG-005 — a dropdown of the Kingdom's cities, several picks.
  await pickOption(user, /المدن المتاح/, 'الرياض');
  await pickOption(user, /المدن المتاح/, 'جدة');
  await ensureChecked(user, 'ورش عمل مكثفة');
}

/** P-395 — the certificates share the qualifications step (7 steps, not 9). */
const QUALIFICATIONS = 'المؤهلات العلمية والشهادات المهنية';

/** The section steps, in the order the schema puts them. */
const SECTION_STEPS: readonly [string, (u: UserEvent, c: HTMLElement) => Promise<void>][] = [
  ['المعلومات الأساسية', (u) => fillPersonal(u)],
  [
    QUALIFICATIONS,
    async (u, c) => {
      await fillEducation(u, c);
      await fillCertifications();
    },
  ],
  ['الخبرة العملية', (u, c) => fillExperience(u, c)],
  ['الخبرة التدريبية والمحتوى', (u) => fillTraining(u)],
  ['الجاهزية والإتاحة', (u) => fillAvailability(u)],
];

/** Walk forward from the services step, filling each section, up to `target`. */
async function walkTo(user: UserEvent, container: HTMLElement, target?: string) {
  for (const [heading, fill] of SECTION_STEPS) {
    await stepHeading(heading);
    if (heading === target) {
      return;
    }
    await fill(user, container);
    await next(user);
  }
}

/** Walk a valid trainer application up to the review step. */
async function completeToReview(user: UserEvent, container: HTMLElement) {
  await selectService(user, 'مدرب');
  await next(user);
  // P-395 — no attachments step: the CV was uploaded on the experience step,
  // the certificates inside their entries, the photo (optional) on step 2.
  await walkTo(user, container);
  await screen.findByText(content.review.intro);
}

describe('EH-TP-05 — New Application', () => {
  beforeEach(() => {
    clearExpertHubSession();
    injectProvider();
  });

  afterEach(() => {
    setApplicationsServiceForTesting(null);
    setFormOptionsServiceForTesting(null);
  });

  it('offers exactly the 4 contractual services — Speaker is excluded (BR-0113) with a note', async () => {
    await renderFresh();
    for (const label of ['مدرب', 'مستشار', 'مطوّر محتوى', 'كاتب أسئلة']) {
      expect(screen.getByRole('checkbox', { name: label })).toBeInTheDocument();
    }
    expect(screen.queryByRole('checkbox', { name: 'متحدث' })).not.toBeInTheDocument();
    expect(screen.getByText(content.serviceStep.speakerNote)).toBeInTheDocument();
  });

  it('BUG-063: «تاريخ الحصول على المؤهل» offers years up to this one, opened on this year', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await stepHeading('المعلومات الأساسية');
    await fillPersonal(user);
    await next(user);
    await stepHeading(QUALIFICATIONS);

    const field = container.querySelector('[id="eh-field-education-1::qualificationDate"]');
    await user.click(field!.querySelector('button')!);
    const thisYear = new Date().getFullYear();
    await user.click(
      screen.getByRole('button', {
        name: `${content.datePicker.yearDropdownLabel}: ${thisYear}`,
      })
    );
    const years = screen.getAllByRole('option').map((option) => Number(option.textContent));
    // The field's `maxDate: 'today'` bounds the list: no future year.
    expect(years.at(-1)).toBe(thisYear);
    expect(screen.getByRole('option', { name: String(thisYear) })).toHaveFocus();
  });

  it('a fresh draft renders the supplied DM-GAP-01 fields, with nothing fabricated as prefill', async () => {
    const { user } = await renderFresh();
    expect(screen.queryByText(content.draft.resumedNotice)).not.toBeInTheDocument();
    await selectService(user, 'مدرب');
    await next(user);
    await stepHeading('المعلومات الأساسية');
    // The workbook's four-part Arabic name — empty: the session's single
    // display name is never split into fabricated parts.
    expect(await screen.findByLabelText(/الاسم الأول \(بالعربية\)/)).toHaveValue('');
    // The retired mock's SSO email row is gone — the matrix carries no email.
    expect(screen.queryByLabelText(/البريد الإلكتروني/)).not.toBeInTheDocument();
    // No reference number exists pre-submission (BR-0107).
    expect(screen.queryByText(content.success.referenceLabel)).not.toBeInTheDocument();
  });

  it('resumes the existing draft with saved services and values restored', async () => {
    // `MOCK_DRAFT` is a **historical** draft: flat values, no `entries`.
    const { user, container } = await renderPage();
    expect(await screen.findByText(content.draft.resumedNotice)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'مطوّر محتوى' })).toBeChecked();
    await next(user);
    // Text comes back on the personal step…
    expect(await screen.findByLabelText(/الاسم الأول \(بالعربية\)/)).toHaveValue('خبير');
    // …the textarea on the (repeatable) experience step…
    await walkTo(user, container, 'الخبرة العملية');
    expect(screen.getByLabelText(/المسؤوليات/)).toHaveValue('مسؤولية محفوظة في المسودة.');
    await fillExperience(user, container);
    await next(user);
    // …and the multi-select on the training step.
    await stepHeading('الخبرة التدريبية والمحتوى');
    expect(screen.getByRole('checkbox', { name: 'ورش عمل متخصصة' })).toBeChecked();
  }, 30000);

  it('a draft started on an older form version keeps rendering that version', async () => {
    const provider = createMockApplicationsProvider({
      latencyMs: 0,
      draftSeed: { ...MOCK_DRAFT, schemaVersion: 'older-version' },
    });
    const requested: (string | undefined)[] = [];
    setApplicationsServiceForTesting({
      ...provider,
      async getApplicationFormSchema(version) {
        requested.push(version);
        const result = await provider.getApplicationFormSchema();
        return version === 'older-version' && result.ok
          ? {
              ok: true,
              value: {
                ...result.value,
                version,
                fields: result.value.fields.filter((f) => f.id !== 'experienceEndDate'),
              },
            }
          : result;
      },
    });
    const { user, container } = await renderPage();
    await next(user);
    expect(await screen.findByLabelText(/الاسم الأول \(بالعربية\)/)).toHaveValue('خبير');
    expect(requested).toEqual([undefined, 'older-version']);
    // The retired field is gone from the step that would have carried it.
    await walkTo(user, container, 'الخبرة العملية');
    expect(screen.queryByRole('button', { name: /تاريخ الانتهاء/ })).not.toBeInTheDocument();
  }, 30000);

  it('End date shows until «I currently work in this position» is ticked', async () => {
    // Also proves a `dependsOn` resolves INSIDE its own repeatable entry.
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, 'الخبرة العملية');
    expect(screen.getByRole('button', { name: /تاريخ الانتهاء/ })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /أنا أعمل حاليًا في هذا المنصب/ }));
    expect(screen.queryByRole('button', { name: /تاريخ الانتهاء/ })).not.toBeInTheDocument();
  }, 30000);

  it('BUG-006: «أخرى» in «التخصص» opens a box to write it, and the footnote is no option', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, QUALIFICATIONS);
    const entry = (id: string) => container.querySelector(`[id="eh-field-education-1::${id}"]`);
    expect(entry('specializationOther')).toBeNull();
    await user.click(entry('specializationDetail')!.querySelector('[role="combobox"]')!);
    expect(screen.queryByRole('option', { name: /عند اختيار اخرى/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'أخرى' }));
    const box = entry('specializationOther')!.querySelector('input')!;
    fireEvent.change(box, { target: { value: 'الهندسة المالية' } });
    expect(box).toHaveValue('الهندسة المالية');
  }, 30000);

  it('BUG-004/BUG-005: programmes and cities are dropdowns, and the review shows their names', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, 'الخبرة التدريبية والمحتوى');
    await fillTraining(user);
    // The Academy's published programmes (the demo list), then «أخرى».
    const programmes = /أبرز البرامج التدريبية/;
    expect(container.querySelector('[id="eh-field-preferredProgramsOther"]')).toBeNull();
    await pickOption(user, programmes, 'برنامج القيادة المالية');
    await pickOption(user, programmes, 'أخرى');
    // A chosen value leaves the list and can be removed again.
    await user.click(screen.getByRole('combobox', { name: programmes }));
    expect(
      screen.queryByRole('option', { name: 'برنامج القيادة المالية' })
    ).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(
      screen.getByRole('button', { name: 'إزالة برنامج القيادة المالية' })
    ).toBeInTheDocument();
    setText(/البرامج أو الفعاليات \(أخرى\)/, 'ملتقى التمويل السنوي');
    await next(user);

    await stepHeading('الجاهزية والإتاحة');
    await fillAvailability(user);
    await user.click(screen.getByRole('button', { name: 'إزالة جدة' }));
    await pickOption(user, /المدن المتاح/, 'الدمام');
    await expectNoA11yViolations(container);
    await next(user);
    await screen.findByText(content.review.intro);
    // Names, never `city-1` or `fast:…`; «أخرى» reads as what was written.
    expect(screen.getByText('الرياض، الدمام')).toBeInTheDocument();
    expect(screen.getByText('برنامج القيادة المالية، ملتقى التمويل السنوي')).toBeInTheDocument();
    expect(screen.queryByText(/city-\d|fast:/)).not.toBeInTheDocument();
  }, 40000);

  it('BUG-068: a long programme name, once chosen, wraps inside the field instead of a one-line Tag', async () => {
    const long =
      'برنامج الشهادة المهنية المتقدمة في إدارة المخاطر المالية والامتثال التنظيمي للمؤسسات المالية';
    setFormOptionsServiceForTesting({
      listOptions: () =>
        Promise.resolve({
          ok: true,
          value: { available: true, items: [{ value: 'fast:p-1', labelAr: long, labelEn: long }] },
        }),
    });
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, 'الخبرة التدريبية والمحتوى');
    await pickOption(user, /أبرز البرامج التدريبية/, long);
    const chosen = screen.getByRole('list', { name: /ما اخترته في/ });
    const text = within(chosen).getByText(long);
    // The DS Tag is one line by design (`white-space: nowrap`), so a sentence-long
    // programme ran out of the field; the chosen value is wrapping text now.
    expect(text.closest('[data-rounded]')).toBeNull();
    expect(within(chosen).getByRole('button', { name: `إزالة ${long}` })).toBeInTheDocument();
  }, 30000);

  it('BUG-004: with the programme list unavailable, «أخرى» and its text still work', async () => {
    setFormOptionsServiceForTesting({
      listOptions: () => Promise.resolve({ ok: true, value: { available: false, items: [] } }),
    });
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, 'الخبرة التدريبية والمحتوى');
    expect(
      await screen.findByText(content.multiSelect.runtimeUnavailable, { exact: false })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /أبرز البرامج التدريبية/ }));
    expect(await screen.findAllByRole('option')).toHaveLength(1);
    await user.click(screen.getByRole('option', { name: 'أخرى' }));
    setText(/البرامج أو الفعاليات \(أخرى\)/, 'ملتقى التمويل السنوي');
    await fillTraining(user);
    await next(user);
    // The step is not held back by the missing list.
    await stepHeading('الجاهزية والإتاحة');
  }, 30000);

  it('J-01/F1 AC-6: a wrongly typed field is flagged when it is left, before «التالي»', async () => {
    const { user } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await stepHeading('المعلومات الأساسية');
    const firstName = screen.getByLabelText(/الاسم الأول \(بالعربية\)/);
    fireEvent.change(firstName, { target: { value: 'Khalid1' } });
    fireEvent.blur(firstName);
    expect(
      await screen.findByText('اكتب الاسم بحروف عربية فقط، دون أرقام أو رموز.')
    ).toBeInTheDocument();
    // Corrected → the flag clears as the applicant types.
    fireEvent.change(firstName, { target: { value: 'خالد' } });
    expect(
      screen.queryByText('اكتب الاسم بحروف عربية فقط، دون أرقام أو رموز.')
    ).not.toBeInTheDocument();
    // An empty field left alone is not shouted at — completeness is the step gate's.
    const website = screen.getByLabelText(/الموقع الشخصي/);
    fireEvent.blur(website);
    expect(screen.queryByText(content.validation.required)).not.toBeInTheDocument();
    fireEvent.change(website, { target: { value: 'https://x' } });
    fireEvent.blur(website);
    expect(await screen.findByText(/أدخل رابطًا صحيحًا/)).toBeInTheDocument();
  }, 30000);

  it('hours per day is a 1–24 number, and «نعم» opens the training details', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);

    await walkTo(user, container, 'الخبرة التدريبية والمحتوى');
    expect(
      screen.queryByLabelText(/تفاصيل الخبرات السابقة في التدريب أو التحدث في الفعاليات/)
    ).not.toBeInTheDocument();
    await pickOption(user, /هل سبق لك التدريب أو التحدث في فعاليات/, 'نعم');
    expect(
      screen.getByLabelText(/تفاصيل الخبرات السابقة في التدريب أو التحدث في الفعاليات/)
    ).toBeInTheDocument();

    await fillTraining(user);
    await next(user);
    await stepHeading('الجاهزية والإتاحة');
    const hours = screen.getByRole('spinbutton', { name: /متاح لعدد من ساعات التدريب/ });
    await user.type(hours, '30');
    await user.tab();
    // The DS NumberInput holds the schema's own bounds.
    expect(hours).toHaveValue('24');
    expect(screen.getByRole('checkbox', { name: 'الخميس' })).toBeInTheDocument();
  }, 30000);

  it('a multi-select stores toggled options and clears them on a second click', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, 'الخبرة التدريبية والمحتوى');
    const option = screen.getByRole('checkbox', { name: 'محاضرات أكاديمية' });
    expect(option).not.toBeChecked();
    await user.click(option);
    expect(screen.getByRole('checkbox', { name: 'محاضرات أكاديمية' })).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'محاضرات أكاديمية' }));
    expect(screen.getByRole('checkbox', { name: 'محاضرات أكاديمية' })).not.toBeChecked();
  }, 30000);

  it('validates ONE step at a time, summarizes it, and focuses the first invalid field', async () => {
    const { user } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await stepHeading('المعلومات الأساسية');
    await next(user);
    // Summary appears; focus lands on the first invalid field (the workbook's
    // first starred row — the Arabic first name).
    expect(await screen.findByText(content.validation.summaryTitle)).toBeInTheDocument();
    const firstName = document.getElementById('eh-field-firstNameAr');
    expect(firstName?.contains(document.activeElement)).toBe(true);
    // Still on this step, and the summary names THIS step's fields only — a
    // later step's «اسم الجامعة» must not be listed from here.
    expect(
      screen.getByRole('heading', { level: 2, name: 'المعلومات الأساسية' })
    ).toBeInTheDocument();
    const summary = document.getElementById('eh-application-error-summary')!;
    expect(summary.textContent).toContain('الاسم الأول (بالعربية)');
    expect(summary.textContent).not.toContain('اسم الجامعة');
  });

  it('saves an explicit draft and shows the last-saved status (no reference issued)', async () => {
    const { user } = await renderFresh();
    await selectService(user, 'مستشار');
    await user.click(screen.getByRole('button', { name: content.actions.saveDraft }));
    expect(await screen.findByText(new RegExp(content.draft.savedPrefix))).toBeInTheDocument();
    expect(screen.queryByText(/EH-2026-9/)).not.toBeInTheDocument();
  });

  it('BR-0106: rejects a wrong-format file and an oversized file immediately', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, 'الخبرة العملية');

    // A permissive userEvent instance bypasses the input's `accept` filter —
    // the page must still validate the format defensively (`BR-0106`).
    const permissiveUser = userEvent.setup({ applyAccept: false });
    const wrongFormat = new File(['x'], 'virus.exe', { type: 'application/octet-stream' });
    await permissiveUser.upload(fileInputFor(container, 'cv'), wrongFormat);
    // Appears both inline on the file entry AND in the aria-live announcement.
    expect((await screen.findAllByText(/صيغة الملف غير مقبولة/)).length).toBeGreaterThanOrEqual(1);

    // J-01's approved attachment table caps every document at 1 MB, so a 2 MB
    // file must be refused — the workbook's own size row is still undefined.
    await user.upload(fileInputFor(container, 'cv'), pdf('big.pdf', 2 * 1024 * 1024));
    expect(
      (await screen.findAllByText(/حجم الملف يتجاوز الحد الأقصى/)).length
    ).toBeGreaterThanOrEqual(1);
  }, 40000);

  it('RUN-038 / BUG-003: the date of birth is picked on the Gregorian calendar', async () => {
    const { user } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await pickToday(user, /تاريخ الميلاد/);
    const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    const year = new Date().getFullYear();
    const trigger = screen.getByRole('button', { name: /تاريخ الميلاد/ });
    // The Gregorian year, in whichever digits the locale renders — not 14xx هـ.
    expect(trigger.textContent).toMatch(new RegExp(`${year}|${toArabicDigits(year)}`));
  }, 20000);

  it('RUN-020: a server refusal is shown in Arabic, never as the API English', async () => {
    // Only the CV is refused — the per-entry certificates on the way must upload.
    const base = createMockApplicationsProvider({
      latencyMs: 0,
      seed: DECIDED_ONLY,
      draftSeed: null,
    });
    setApplicationsServiceForTesting({
      ...base,
      uploadAttachment: (ruleId, file, entryId) =>
        ruleId === 'cv'
          ? Promise.resolve({
              ok: false,
              error: { status: 422, message: 'This document accepts 1 file(s).', reason: 'count' },
            })
          : base.uploadAttachment(ruleId, file, entryId),
    });
    const { user, container } = await renderPage();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, 'الخبرة العملية');

    await user.upload(fileInputFor(container, 'cv'), pdf('cv.pdf'));
    expect(
      (await screen.findAllByText(content.validation.fileCount(1))).length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/accepts 1 file/)).not.toBeInTheDocument();
  }, 40000);

  it('RUN-020: a removal the server refused keeps the file, and says so', async () => {
    injectProvider({
      seed: DECIDED_ONLY,
      draftSeed: null,
      removeFailWith: { status: 404, message: 'Attachment not found.' },
    });
    const { user, container } = await renderPage();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, 'الخبرة العملية');

    await user.upload(fileInputFor(container, 'cv'), pdf('cv.pdf'));
    await user.click(
      await screen.findByRole('button', { name: `${content.attachmentsStep.removeLabel} cv.pdf` })
    );
    // The file is still on the draft — the page must not pretend otherwise.
    expect(await screen.findByText(content.attachmentsStep.removeFailed)).toBeInTheDocument();
    expect(screen.getByText('cv.pdf')).toBeInTheDocument();
  }, 40000);

  it('J-01/F3/AC-4: an accredited trainer is sent to add a service, not to re-apply', async () => {
    injectProvider({ hasApprovedTrainerRole: true });
    seedExpertHubSession(['trainer']);
    renderExpertHubAt(expertHubPaths.applicationsNew);

    expect(
      await screen.findByRole('heading', { level: 1, name: content.blockedTrainer.title })
    ).toBeInTheDocument();
    expect(screen.getByText(content.blockedTrainer.body)).toBeInTheDocument();

    // The exit is the add-service form of the accredited application (J-03),
    // not My Profile (which has no add-service entry) and not "track your
    // open application". The demo seed's accredited application is app-004.
    const addService = screen.getByRole('link', { name: content.blockedTrainer.addService });
    expect(addService).toHaveAttribute('href', expertHubPaths.applicationAddService('app-004'));
    expect(
      screen.queryByRole('link', { name: content.blocked.viewCurrent })
    ).not.toBeInTheDocument();
    // P-395 (J-Blocked-Trainer): one action, as designed.
    expect(
      screen.queryByRole('link', { name: content.actions.goToApplications })
    ).not.toBeInTheDocument();
  });

  it('J-01/F3/AC-4: a trainer accredited outside Expert Hub gets no dead-end add-service link', async () => {
    injectProvider({ hasApprovedTrainerRole: true, seed: [] });
    seedExpertHubSession(['trainer']);
    renderExpertHubAt(expertHubPaths.applicationsNew);

    expect(
      await screen.findByRole('heading', { level: 1, name: content.blockedTrainer.title })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: content.blockedTrainer.addService })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: content.actions.goToApplications })
    ).toBeInTheDocument();
  });

  it('lays the schema sections out as the design’s seven steps, in schema order', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    // The stepper is the derived list, not a hardcoded one.
    const steps = screen.getByRole('list', { name: content.stepperLabel }).querySelectorAll('li');
    // `<marker><label><description>`; a section step takes its name from the
    // schema and carries no description of its own.
    // P-395: the certificates share the qualifications step, and every
    // application-level upload has a home section, so there is no attachments step.
    expect([...steps].map((item) => item.textContent)).toEqual([
      `1${content.steps.services}${content.stepDescriptions.services}`,
      '2المعلومات الأساسية',
      `3${QUALIFICATIONS}`,
      '4الخبرة العملية',
      '5الخبرة التدريبية والمحتوى',
      '6الجاهزية والإتاحة',
      `7${content.steps.review}${content.stepDescriptions.review}`,
    ]);
    // …and each one is its own panel: section 2's fields are not on step 2.
    await next(user);
    await stepHeading('المعلومات الأساسية');
    expect(screen.getByText(content.stepCounter(2, 7))).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'المؤهل 1' })).not.toBeInTheDocument();
    // The photo is asked here, with the basic information.
    expect(container.querySelector('[id="eh-field-attachment-photo"]')).not.toBeNull();
  });

  it('blocks the experience step while the CV it houses is missing', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'كاتب أسئلة');
    await next(user);
    await walkTo(user, container, 'الخبرة العملية');
    await fillExperience(user);
    await next(user);
    await screen.findByText(content.validation.summaryTitle);
    const summary = document.getElementById('eh-application-error-summary')!;
    expect(summary.textContent).toContain(content.validation.missingAttachment('السيرة الذاتية'));
    // Still on the experience step, which the stepper marks…
    expect(screen.getByRole('heading', { level: 2, name: 'الخبرة العملية' })).toBeInTheDocument();
    // …and focus went to the upload that is missing.
    expect(
      document.getElementById('eh-field-attachment-cv')?.contains(document.activeElement)
    ).toBe(true);
  }, 40000);

  it('review shows grouped data; Edit returns to the section; incomplete review blocks submit', async () => {
    const { user, container } = await renderFresh();
    await completeToReview(user, container);
    // Grouped review content.
    expect(screen.getByText(content.review.servicesTitle)).toBeInTheDocument();
    expect(screen.getByText('cv.pdf')).toBeInTheDocument();
    expect(screen.getByText('1000000001')).toBeInTheDocument();
    // A multi-select renders its chosen option labels, not raw codes.
    expect(screen.getByText('ورش عمل متخصصة')).toBeInTheDocument();

    // Edit → the step for THAT section opens, not a 36-field panel.
    await user.click(
      screen.getByRole('button', { name: `${content.review.editSection} — المعلومات الأساسية` })
    );
    await stepHeading('المعلومات الأساسية');
    const firstName = await screen.findByLabelText(/الاسم الأول \(بالعربية\)/);
    await user.clear(firstName);

    // Jump forward to the (visited) review step from the stepper.
    await user.click(screen.getByRole('button', { name: /المراجعة والتقديم/ }));
    await screen.findByText(content.review.intro);
    // BR-0105: missing panel + disabled submit.
    expect(screen.getByText(content.review.missingTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: content.actions.submit })).toBeDisabled();
  }, 40000);

  it('submits after confirmation; the service issues the reference (BR-0107) with navigation links', async () => {
    const { user, container } = await renderFresh();
    await completeToReview(user, container);
    await user.click(screen.getByRole('button', { name: content.actions.submit }));
    // Explicit confirmation dialog (§0.5).
    expect(await screen.findByText(content.confirm.body)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: content.confirm.confirmLabel }));

    expect(
      await screen.findByRole('heading', { level: 1, name: content.success.title })
    ).toBeInTheDocument();
    // Reference generated by the provider, shown with the success state.
    expect(screen.getByText(/EH-2026-9\d{4}/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: content.actions.goToApplications })).toHaveAttribute(
      'href',
      expertHubPaths.applications
    );
    expect(
      screen.getByRole('link', { name: content.actions.viewDetails }).getAttribute('href')
    ).toMatch(/^\/expert-hub\/applications\//);
  }, 40000);

  it('warns about unsaved changes before the page is left, and stands down after saving', async () => {
    // Shell links are plain anchors (full-page navigations), so the unsaved
    // guard is the `beforeunload` protection; the in-router `useBlocker` modal
    // covers future router-link navigations with the same dirty flag.
    const { user } = await renderFresh();
    await selectService(user, 'مدرب'); // dirty
    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);

    // Saving the draft clears the dirty flag — leaving no longer warns.
    await user.click(screen.getByRole('button', { name: content.actions.saveDraft }));
    await screen.findByText(new RegExp(content.draft.savedPrefix));
    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);
  });

  it('shows the approved loading placeholder, then the form', async () => {
    injectProvider({ seed: DECIDED_ONLY, draftSeed: null, latencyMs: 150 });
    seedExpertHubSession(['trainer']);
    renderExpertHubAt(expertHubPaths.applicationsNew);
    expect(await screen.findByRole('status', { name: content.title })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: content.title })
    ).toBeInTheDocument();
  });

  it('maps API failures to the error state with retry, and 401 to session-expired copy', async () => {
    injectProvider({ failWith: { status: 500, message: 'boom' } });
    seedExpertHubSession(['trainer']);
    const first = renderExpertHubAt(expertHubPaths.applicationsNew);
    expect(await screen.findByText(content.errors.loadFailedTitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: content.actions.retry })).toBeInTheDocument();
    first.unmount();

    injectProvider({ failWith: { status: 401, message: '' } });
    renderExpertHubAt(expertHubPaths.applicationsNew);
    expect(await screen.findByText('انتهت الجلسة')).toBeInTheDocument();
  });

  it('an unapproved field map is a warning with one way out — My Applications', async () => {
    // P-395 (J-Schema-Unavailable): retrying cannot approve a field map.
    injectProvider({ failWith: { status: 404, message: '' } });
    seedExpertHubSession(['trainer']);
    renderExpertHubAt(expertHubPaths.applicationsNew);
    expect(
      await screen.findByRole('heading', { level: 1, name: content.schemaUnavailable.title })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: content.actions.retry })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: content.actions.goToApplications })).toHaveAttribute(
      'href',
      expertHubPaths.applications
    );
  });

  it('J-Review-Guest: a guest’s primary action is signing in, not a submit that cannot work', async () => {
    // P-395 — `nominee == null && !isAuthenticated`: the submit endpoint needs
    // a session, so the footer offers the sign-in instead.
    const identity = getIdentityContent('ar');
    setIdentityServiceForTesting(createMockIdentityProvider({ latencyMs: 0 }));
    injectProvider({ seed: DECIDED_ONLY, draftSeed: null });
    clearExpertHubSession();
    const { user, container } = renderExpertHubAt(expertHubPaths.applicationsNew);
    try {
      await user.click(
        await screen.findByRole('radio', { name: identity.idTypes['citizen-resident'] })
      );
      fireEvent.change(screen.getByLabelText(identity.yaqeen.nationalIdLabel, { exact: false }), {
        target: { value: '1000000004' },
      });
      await pickToday(user, new RegExp(identity.yaqeen.dobLabel));
      await user.click(screen.getByRole('button', { name: identity.yaqeen.submit }));
      await user.click(
        await screen.findByRole('button', { name: identity.outcomes.continueToForm })
      );
      await completeToReview(user, container);

      const signIn = loginWithReturn(expertHubPaths.applicationsNew);
      expect(screen.getByText(identity.guest.submitNeedsSignInTitle)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: content.actions.submit })
      ).not.toBeInTheDocument();
      const footerSignIn = screen.getAllByRole('link', {
        name: identity.guest.submitSignInAction,
      });
      expect(footerSignIn.length).toBeGreaterThanOrEqual(1);
      for (const link of footerSignIn) {
        expect(link).toHaveAttribute('href', signIn);
      }
    } finally {
      setIdentityServiceForTesting(null);
    }
  }, 60000);

  it('switches language across the schema-driven form', async () => {
    const { user } = await renderFresh();
    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: getNewApplicationContent('en').title,
      })
    ).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Trainer' })).toBeInTheDocument();
  });

  it('renders RTL by default (Arabic-first)', async () => {
    await renderFresh();
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });

  it('has no automatically-detectable accessibility violations', async () => {
    const { container } = await renderFresh();
    await expectNoA11yViolations(container);
  });

  /* ── The Academy's own record, offered to the form ─────────────────────── */

  it('fills what the Academy already knows, and says it did', async () => {
    /*
      Owner ruling, 2026-09-09: «the main data if he is logged in it should
      appear directly, no need to write it again».
    */
    injectProvider({
      seed: DECIDED_ONLY,
      draftSeed: null,
      prefill: { idNumber: '1105419996' },
    });
    const { user } = await renderPage();

    await selectService(user, 'مدرب');
    await next(user);

    // P-395 (J-Personal-Verified): a verified identity number is not an
    // input — it reads in the «بيانات موثّقة» card.
    const card = (
      await screen.findByRole('heading', { level: 3, name: content.verified.title })
    ).closest('section')!;
    expect(within(card).getByText('1105419996')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('1105419996')).not.toBeInTheDocument();
    // Said out loud: silence would present the Academy's record as the
    // applicant's own entry, on fields they are about to put their name to.
    expect(screen.getByText(content.prefill.title)).toBeInTheDocument();
  });

  /* ── the step-per-section wizard (dm-gap-01.2026-09-21) ───────────────── */

  it('moves forward and back through the section steps, keeping what was typed', async () => {
    const { user } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await stepHeading('المعلومات الأساسية');
    await fillPersonal(user);
    await next(user);
    await stepHeading(QUALIFICATIONS);

    // Back never gates — only Continue does.
    await back(user);
    await stepHeading('المعلومات الأساسية');
    expect(screen.getByLabelText(/الاسم الأول \(بالعربية\)/)).toHaveValue('خالد');
    await back(user);
    expect(await stepHeading(content.steps.services)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'مدرب' })).toBeChecked();
  }, 30000);

  it('offers Back / Continue / Save draft on a section step', async () => {
    const { user } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await stepHeading('المعلومات الأساسية');
    for (const label of [content.actions.back, content.actions.saveDraft]) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(
      screen.getByRole('button', { name: content.actions.nextStep(QUALIFICATIONS) })
    ).toBeInTheDocument();
  });

  it('gates a repeatable step on its own entries, naming the entry that is short', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, QUALIFICATIONS);
    await next(user);
    expect(await screen.findByText(content.validation.summaryTitle)).toBeInTheDocument();
    const summary = document.getElementById('eh-application-error-summary')!;
    // «المؤهل 1 — المؤهل: هذا الحقل مطلوب» — the entry, then the field.
    expect(summary.textContent).toContain('المؤهل 1');
    expect(summary.textContent).toContain(content.validation.required);
    // The per-entry certificate is part of the same gate.
    expect(summary.textContent).toContain(
      content.validation.missingAttachment('شهادة التأهيل العلمي')
    );
    expect(screen.getByRole('heading', { level: 2, name: QUALIFICATIONS })).toBeInTheDocument();
  }, 30000);

  /* ── repeatable entries ───────────────────────────────────────────────── */

  it('adds, edits and removes a qualification in place', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, QUALIFICATIONS);

    // `minEntries: 1` — the floor is not removable.
    expect(screen.getByRole('group', { name: 'المؤهل 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'إزالة المؤهل 1' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ إضافة مؤهل' }));
    expect(screen.getByRole('group', { name: 'المؤهل 2' })).toBeInTheDocument();
    // Focus lands in the new entry's first field, and the change is announced.
    expect(
      document.getElementById('eh-entry-fields-education-n1')?.contains(document.activeElement)
    ).toBe(true);
    expect(screen.getByText(content.repeatable.added('المؤهل 2'))).toBeInTheDocument();

    // Edited in place, and entries do not share values. P-395: one entry is
    // open at a time — the first folded to its one-line summary.
    await user.click(
      container.querySelector('[id="eh-field-education-n1::generalSpecialization"] input')!
    );
    await user.click(await screen.findByRole('option', { name: 'الاقتصاد' }));
    const first = screen.getByRole('group', { name: 'المؤهل 1' });
    expect(within(first).getByText(content.repeatable.noAnswers)).toBeInTheDocument();
    expect(within(first).queryByText(/الاقتصاد/)).not.toBeInTheDocument();
    expect(
      container.querySelector('[id="eh-field-education-1::generalSpecialization"]')
    ).toBeNull();

    await user.click(screen.getByRole('button', { name: 'إزالة المؤهل 2' }));
    expect(screen.queryByRole('group', { name: 'المؤهل 2' })).not.toBeInTheDocument();
    expect(screen.getByText(content.repeatable.removed('المؤهل 2'))).toBeInTheDocument();
    // Focus goes somewhere sensible — the control that put it there.
    expect(document.getElementById('eh-add-education')?.contains(document.activeElement)).toBe(
      true
    );
  }, 30000);

  it('carries several qualifications to the review, one line each, and submits', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, QUALIFICATIONS);
    await fillQualification(user, container, 'education-1', 'degree-1.pdf');
    await user.click(screen.getByRole('button', { name: '+ إضافة مؤهل' }));
    await fillQualification(user, container, 'education-n1', 'degree-2.pdf');
    // Zero certificates is a valid answer (PM, 2026-09-18) — same step.
    await next(user);

    await stepHeading('الخبرة العملية');
    await fillExperience(user, container);
    await next(user);
    await stepHeading('الخبرة التدريبية والمحتوى');
    await fillTraining(user);
    await next(user);
    await stepHeading('الجاهزية والإتاحة');
    await fillAvailability(user);
    await next(user);

    await screen.findByText(content.review.intro);
    // EVERY entry — not "1 qualification" — each condensed to one line
    // (P-395, J-Review): «المؤهل 1 — بكالوريوس · الاقتصاد · المحاسبة».
    expect(screen.getByText('المؤهل 1')).toBeInTheDocument();
    expect(screen.getByText('المؤهل 2')).toBeInTheDocument();
    expect(screen.getAllByText('بكالوريوس · الاقتصاد · المحاسبة')).toHaveLength(2);
    // The entries' certificates are listed with the other files.
    expect(screen.getByText('degree-1.pdf')).toBeInTheDocument();
    expect(screen.getByText('degree-2.pdf')).toBeInTheDocument();
    // BUG-064 — and each opens from the review, to be checked before submitting.
    expect(
      screen.getByRole('link', { name: content.attachmentsStep.openFileLabel('degree-2.pdf') })
    ).toHaveAttribute('href', expect.stringMatching(/\/v1\/attachments\/att-\d+$/));
    // The empty optional section says so rather than vanishing.
    expect(screen.getByText(content.repeatable.empty)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: content.actions.submit }));
    await user.click(await screen.findByRole('button', { name: content.confirm.confirmLabel }));
    expect(
      await screen.findByRole('heading', { level: 1, name: content.success.title })
    ).toBeInTheDocument();
  }, 60000);

  it('a historical draft with no entries opens as exactly ONE qualification', async () => {
    /*
      The shape every draft saved before `dm-gap-01.2026-09-21` has: flat
      values, no `entries`. It must open as one entry, with its answers intact
      — losing them, or showing two, would both be data loss.
    */
    injectProvider({
      draftSeed: {
        ...MOCK_DRAFT,
        services: ['trainer'],
        values: {
          ...MOCK_DRAFT.values,
          qualificationType: 'master',
          generalSpecialization: 'spec-008',
          specializationDetail: 'spec-002',
          universityName: 'uni-001',
          qualificationDate: '2020-05-01',
        },
      },
    });
    const { user, container } = await renderPage();
    await next(user);
    await walkTo(user, container, QUALIFICATIONS);

    expect(screen.getByRole('group', { name: 'المؤهل 1' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'المؤهل 2' })).not.toBeInTheDocument();
    // The saved answers came across, dropdowns included.
    expect(
      container.querySelector('[id="eh-field-education-1::generalSpecialization"] input')
    ).toHaveValue('الاقتصاد');
    expect(screen.getByRole('combobox', { name: /^المؤهل/ })).toHaveTextContent('ماجستير');
    // Searchable since BUG-067, so the pick reads as the box's value.
    expect(screen.getByRole('combobox', { name: /اسم الجامعة/ })).toHaveValue('جامعة الملك سعود');
  }, 30000);

  it('saves a draft mid-wizard and brings the entries back on reload', async () => {
    // One provider instance across both renders — it is the "server" here.
    setApplicationsServiceForTesting(
      createMockApplicationsProvider({ latencyMs: 0, seed: DECIDED_ONLY, draftSeed: null })
    );
    const first = await renderPage();
    await selectService(first.user, 'مدرب');
    await next(first.user);
    await walkTo(first.user, first.container, 'الخبرة العملية');
    await first.user.click(screen.getByRole('button', { name: content.actions.saveDraft }));
    await screen.findByText(new RegExp(content.draft.savedPrefix));
    first.unmount();

    const second = await renderPage();
    expect(await screen.findByText(content.draft.resumedNotice)).toBeInTheDocument();
    await next(second.user);
    await stepHeading('المعلومات الأساسية');
    expect(screen.getByLabelText(/الاسم الأول \(بالعربية\)/)).toHaveValue('خالد');
    await next(second.user);
    await stepHeading(QUALIFICATIONS);
    // P-395: a complete saved entry reads as one line, its file included…
    const saved = screen.getByRole('group', { name: 'المؤهل 1' });
    expect(saved.textContent).toContain('بكالوريوس');
    expect(saved.textContent).toContain(content.repeatable.attached('شهادة التأهيل العلمي'));
    // …and «تعديل» opens it, answers and certificate intact.
    await second.user.click(within(saved).getByRole('button', { name: 'تعديل المؤهل 1' }));
    expect(screen.getByRole('combobox', { name: /^المؤهل/ })).toHaveTextContent('بكالوريوس');
    expect(screen.getByText('degree.pdf')).toBeInTheDocument();
  }, 40000);

  it('BUG-062: the university list shows no footnote, and «أخرى» opens a box to name it', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, QUALIFICATIONS);
    const university = screen.getByRole('combobox', { name: /اسم الجامعة/ });
    await user.click(university);
    await user.type(university, 'عند اختيار');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    await user.clear(university);
    await user.type(university, 'أخرى');
    expect(container.querySelector('[id="eh-field-education-1::universityNameOther"]')).toBeNull();
    await user.click(await screen.findByRole('option', { name: 'أخرى' }));
    expect(
      container.querySelector('[id="eh-field-education-1::universityNameOther"]')
    ).not.toBeNull();
    expect(screen.getByLabelText(/اسم الجامعة \(أخرى\)/)).toBeInTheDocument();
  }, 30000);

  it('BUG-066: a Word CV saved on a draft is to be replaced with a PDF before moving on', async () => {
    injectProvider({
      draftSeed: {
        ...MOCK_DRAFT,
        services: ['trainer'],
        attachments: [{ id: 'att-old', ruleId: 'cv', fileName: 'old-cv.docx', sizeBytes: 1000 }],
      },
    });
    const { user, container } = await renderPage();
    await next(user);
    await walkTo(user, container, 'الخبرة العملية');
    const replace = content.validation.replaceAttachment('السيرة الذاتية', 'old-cv.docx', 'PDF');
    // Said on the file itself…
    expect(within(fileSlot(container, 'cv')).getByRole('alert')).toHaveTextContent(replace);
    await fillExperience(user);
    await next(user);
    // …and the step does not let it through.
    expect(await screen.findByRole('link', { name: replace })).toBeInTheDocument();
    await stepHeading('الخبرة العملية');

    await user.click(screen.getByRole('button', { name: 'إزالة old-cv.docx' }));
    await uploadCv(user, container, 'cv.pdf');
    await next(user);
    await stepHeading('الخبرة التدريبية والمحتوى');
  }, 40000);

  it('BUG-069: several preferred periods, or «جميع الفترات المذكورة» alone', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, 'الجاهزية والإتاحة');
    const box = (name: string) => screen.getByRole('checkbox', { name });
    expect(screen.queryByRole('checkbox', { name: 'نهاية الأسبوع' })).not.toBeInTheDocument();
    await user.click(box('صباحًا'));
    await user.click(box('مساءً'));
    expect(box('صباحًا')).toBeChecked();
    expect(box('مساءً')).toBeChecked();
    await user.click(box('جميع الفترات المذكورة'));
    expect(box('جميع الفترات المذكورة')).toBeChecked();
    expect(box('صباحًا')).not.toBeChecked();
    expect(box('مساءً')).not.toBeChecked();
    await user.click(box('ظهرًا'));
    expect(box('جميع الفترات المذكورة')).not.toBeChecked();
    expect(box('ظهرًا')).toBeChecked();
  }, 30000);

  it('BUG-067: the long dropdowns can be searched by typing', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, QUALIFICATIONS);
    const university = screen.getByRole('combobox', { name: /اسم الجامعة/ });
    // A text box to type into, not a button to scroll 516 rows from.
    expect(university.tagName).toBe('INPUT');
    await user.click(university);
    await user.type(university, 'الملك سعود');
    const options = await screen.findAllByRole('option');
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((option) => option.textContent?.includes('الملك سعود'))).toBe(true);
    await user.click(screen.getByRole('option', { name: 'جامعة الملك سعود' }));
    expect(university).toHaveValue('جامعة الملك سعود');
    // A short list stays a plain pick list.
    expect(screen.getByRole('combobox', { name: /^المؤهل/ }).tagName).toBe('BUTTON');
  }, 30000);

  it('BUG-064: an uploaded file opens to be checked — right away, and after a reload', async () => {
    setApplicationsServiceForTesting(
      createMockApplicationsProvider({ latencyMs: 0, seed: DECIDED_ONLY, draftSeed: null })
    );
    const first = await renderPage();
    await selectService(first.user, 'مدرب');
    await next(first.user);
    await walkTo(first.user, first.container, 'الخبرة العملية');
    await uploadCv(first.user, first.container, 'my-cv.pdf');
    const open = await screen.findByRole('link', {
      name: content.attachmentsStep.openFileLabel('my-cv.pdf'),
    });
    expect(open.getAttribute('href')).toMatch(/\/v1\/attachments\/att-\d+$/);
    expect(open).toHaveAttribute('target', '_blank');
    await first.user.click(screen.getByRole('button', { name: content.actions.saveDraft }));
    await screen.findByText(new RegExp(content.draft.savedPrefix));
    first.unmount();

    // A reopened draft's file opens too, from the route the server gave it.
    const second = await renderPage();
    for (const heading of ['المعلومات الأساسية', QUALIFICATIONS, 'الخبرة العملية']) {
      await next(second.user);
      await stepHeading(heading);
    }
    expect(
      screen.getByRole('link', { name: content.attachmentsStep.openFileLabel('my-cv.pdf') })
    ).toHaveAttribute('href', open.getAttribute('href'));
  }, 60000);

  it('BUG-065: a qualification added after reopening a draft takes its own certificate', async () => {
    /*
      The page numbered new entries from 1 on every load, so after a reload
      «+ إضافة مؤهل» handed out `education-n1` again — the id the saved second
      qualification already owns. The new qualification then shared that
      entry's certificate slot and refused its own file: «الحد الأقصى لعدد
      الملفات هو 1».
    */
    setApplicationsServiceForTesting(
      createMockApplicationsProvider({ latencyMs: 0, seed: DECIDED_ONLY, draftSeed: null })
    );
    const first = await renderPage();
    await selectService(first.user, 'مدرب');
    await next(first.user);
    await walkTo(first.user, first.container, QUALIFICATIONS);
    await fillQualification(first.user, first.container, 'education-1', 'degree-1.pdf');
    await first.user.click(screen.getByRole('button', { name: '+ إضافة مؤهل' }));
    await fillQualification(first.user, first.container, 'education-n1', 'degree-2.pdf');
    await first.user.click(screen.getByRole('button', { name: content.actions.saveDraft }));
    await screen.findByText(new RegExp(content.draft.savedPrefix));
    first.unmount();

    const second = await renderPage();
    await next(second.user);
    await stepHeading('المعلومات الأساسية');
    await next(second.user);
    await stepHeading(QUALIFICATIONS);
    await second.user.click(screen.getByRole('button', { name: '+ إضافة مؤهل' }));
    const third = screen.getByRole('group', { name: 'المؤهل 3' });
    // Its own, empty slot — not the second qualification's file…
    expect(within(third).queryByText('degree-2.pdf')).not.toBeInTheDocument();
    const input = third.querySelector<HTMLInputElement>('input[type="file"]');
    await second.user.upload(input!, pdf('degree-3.pdf'));
    // …and the upload is accepted, not refused at the one-file limit.
    expect(await within(third).findByText('degree-3.pdf')).toBeInTheDocument();
    expect(screen.queryByText(content.validation.fileCount(1))).not.toBeInTheDocument();
  }, 60000);

  it('opens the first entry with an error; an error in a folded entry links to its «تعديل»', async () => {
    // P-395 (J-Education): one entry open at a time, no error out of reach.
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, QUALIFICATIONS);
    await user.click(screen.getByRole('button', { name: '+ إضافة مؤهل' }));
    // Both empty: the gate opens the first and folds the second, marked.
    await next(user);
    await screen.findByText(content.validation.summaryTitle);
    expect(
      container.querySelector('[id="eh-field-education-1::qualificationType"]')
    ).not.toBeNull();
    const second = screen.getByRole('group', { name: 'المؤهل 2' });
    expect(within(second).getByText(content.fieldGroup.needsFix)).toBeInTheDocument();
    // The summary's line for the folded entry lands on its «تعديل»…
    const summary = document.getElementById('eh-application-error-summary')!;
    const link = within(summary)
      .getAllByRole('link')
      .find((candidate) => candidate.textContent?.startsWith('المؤهل 2'))!;
    await user.click(link);
    expect(document.activeElement).toBe(
      within(second).getByRole('button', { name: 'تعديل المؤهل 2' })
    );
    // …which opens it, its errors shown, and folds the first.
    await user.click(document.activeElement as HTMLElement);
    expect(
      container.querySelector('[id="eh-field-education-n1::qualificationType"]')
    ).not.toBeNull();
    expect(container.querySelector('[id="eh-field-education-1::qualificationType"]')).toBeNull();
    await expectNoA11yViolations(container);
  }, 40000);

  it('has no accessibility violations on a repeatable step with two entries', async () => {
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await walkTo(user, container, QUALIFICATIONS);
    await user.click(screen.getByRole('button', { name: '+ إضافة مؤهل' }));
    await expectNoA11yViolations(container);
  }, 40000);

  it('never overwrites what the applicant already saved', async () => {
    /*
      ⚠️ The rule the whole design turns on. The draft saved a LinkedIn
      address; a suggestion must not replace it. The draft is their work,
      the prefill is only our guess at what would have saved them typing.
    */
    injectProvider({
      draftSeed: {
        ...MOCK_DRAFT,
        values: { ...MOCK_DRAFT.values, linkedin: 'https://linkedin.com/in/saved' },
      },
      prefill: { linkedin: 'https://linkedin.com/in/academy' },
    });
    const { user } = await renderPage();

    await next(user);
    await screen.findByLabelText(/حساب LinkedIn/);

    expect(screen.getByDisplayValue('https://linkedin.com/in/saved')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('https://linkedin.com/in/academy')).not.toBeInTheDocument();
    // Nothing was filled, so the form does not claim it filled anything.
    expect(screen.queryByText(content.prefill.title)).not.toBeInTheDocument();
  });

  it('shows the identity the Academy verified read-only, over a value the draft saved', async () => {
    /*
      `P-392` — security test, Identity Spoofing. `MOCK_DRAFT` saved «خبير»
      as the first name; the Academy's verified name is what the server
      stores, so the form shows it and does not offer an edit it would discard.
    */
    injectProvider({ prefill: { firstNameAr: 'جواد' } });
    const { user } = await renderPage();

    await next(user);
    // P-395 (J-Personal-Verified): the verified value is a summary card, not
    // a field — no input to edit, and the draft's «خبير» nowhere.
    const card = (
      await screen.findByRole('heading', { level: 3, name: content.verified.title })
    ).closest('section')!;
    expect(within(card).getByText('جواد')).toBeInTheDocument();
    expect(within(card).getByText(content.verified.note)).toBeInTheDocument();
    // The card names no source it cannot vouch for.
    expect(card.textContent).not.toContain('يقين');
    expect(screen.queryByLabelText(/الاسم الأول \(بالعربية\)/)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('خبير')).not.toBeInTheDocument();
    // A field FAST did not supply stays the applicant's to answer.
    expect(screen.getByLabelText(/الاسم الأخير \(بالعربية\)/)).not.toHaveAttribute('readonly');
  });

  it('splits the basic information into its sub-groups, each with a status', async () => {
    // P-395 (J-Personal): names, identity, sector, links — then the photo.
    const { user, container } = await renderFresh();
    await selectService(user, 'مدرب');
    await next(user);
    await stepHeading('المعلومات الأساسية');
    for (const title of Object.values(content.fieldGroup.titles).filter(
      (title) => title !== content.fieldGroup.titles.other
    )) {
      expect(screen.getByRole('group', { name: title })).toBeInTheDocument();
    }
    // A field lives in its own group.
    expect(
      within(screen.getByRole('group', { name: content.fieldGroup.titles.identity })).getByRole(
        'combobox',
        { name: /الجنسية/ }
      )
    ).toBeInTheDocument();
    // Nothing required among the links: optional, said so.
    expect(
      within(screen.getByRole('group', { name: content.fieldGroup.titles.links })).getByText(
        content.fieldGroup.optional
      )
    ).toBeInTheDocument();
    await fillPersonal(user);
    expect(
      within(screen.getByRole('group', { name: content.fieldGroup.titles.name })).getByText(
        content.fieldGroup.complete
      )
    ).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });
});
