import { describe, expect, it } from 'vitest';
import type { ApplicationFieldSchema } from './applicationForm.types';
import {
  entryAttachmentRules,
  entryAttachments,
  entryFieldKey,
  isFieldRequired,
  isFieldVisible,
  isAttachmentAccepted,
  isOtherTextField,
  liveFieldErrors,
  multiSelectValue,
  normalizeEntries,
  otherAnswerText,
  splitEntryKey,
  toggleChoice,
  validateAttachmentFile,
  validateCompleteness,
  validateFieldValue,
  visibleAttachmentRules,
  wrongFormatAttachments,
  type ValidationMessages,
} from './applicationValidation';
import {
  APPLICATION_FORM_SCHEMA,
  OTHER_DOMAIN_OPTION,
  OTHER_UNIVERSITY_VALUE,
} from './applicationSchema';
import { isSearchableSelect as isSearchableSelectField } from './applicationFormLayout';
import { ACADEMIC_SPECIALIZATION_OPTIONS } from '../../shared/content/academicSpecializations';
import { UNIVERSITY_OPTIONS } from '../../shared/content/universities';
import { choiceLabel, decodeChoice, encodeChoice } from './fieldChoices';
import { FAST_CITIES, SAUDI_ARABIA_COUNTRY_ID } from '../../shared/content/fastCountriesAndCities';
import { INACTIVE_DOMAIN_CODES } from '../../shared/content/domainCatalogueStatus';
import { SPECIALIZATION_DOMAIN_OPTIONS } from '../../shared/content/specializationDomains';

const messages: ValidationMessages = {
  required: 'required',
  maxLength: (max) => `max:${max}`,
  invalidValue: 'invalid',
  dateNotFuture: 'future',
  dateNotPast: 'past',
  dateBeforeStart: 'before-start',
  dateTooEarly: (year) => `too-early:${year}`,
  fileFormat: (formats) => `format:${formats}`,
  fileSize: (maxMb) => `size:${maxMb}`,
  fileCount: (max) => `count:${max}`,
};

/**
 * Engine-rule fixtures. The supplied `DM-GAP-01` matrix is **uniform** — every
 * starred field is required for all four services — so the union/visibility/
 * dependency machinery (`BR-0104`) is asserted against constructed fields, the
 * way `addServiceRules.test.ts` already does. The engine still must honour
 * them: the schema is a served payload and a later version may differ.
 */
const fixture = (overrides: Partial<ApplicationFieldSchema>): ApplicationFieldSchema => ({
  id: 'fixture',
  type: 'text',
  sectionId: 'personal',
  labelAr: 'حقل',
  labelEn: 'Field',
  requiredFor: [],
  ownership: 'expert-hub',
  order: 1,
  ...overrides,
});

describe('applicationValidation (schema engine)', () => {
  it('BR-0104: a field is required when ≥1 selected service requires it (union)', () => {
    const field = fixture({ requiredFor: ['trainer', 'consultant'] });
    expect(isFieldRequired(field, ['content-developer'])).toBe(false);
    expect(isFieldRequired(field, ['content-developer', 'trainer'])).toBe(true);
    expect(isFieldRequired(field, ['consultant'])).toBe(true);
  });

  it('visibility follows the selected services (visibleFor)', () => {
    const field = fixture({ visibleFor: ['trainer'] });
    expect(isFieldVisible(field, ['consultant'], {})).toBe(false);
    expect(isFieldVisible(field, ['consultant', 'trainer'], {})).toBe(true);
  });

  it('conditional dependency shows a field only when its controller matches', () => {
    const field = fixture({ dependsOn: { fieldId: 'controller', equals: true } });
    expect(isFieldVisible(field, ['trainer'], {})).toBe(false);
    expect(isFieldVisible(field, ['trainer'], { controller: true })).toBe(true);
  });

  it('maxDate today accepts today’s own date and rejects tomorrow, in local time', () => {
    const field = fixture({
      type: 'date',
      requiredFor: ['trainer'],
      validation: { maxDate: 'today' },
    });
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const today = new Date();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    expect(validateFieldValue(field, iso(today), ['trainer'], 'ar', messages)).toBeNull();
    expect(validateFieldValue(field, iso(tomorrow), ['trainer'], 'ar', messages)).toBe('future');
  });

  it('BUG-063: the qualification date has a fixed floor, named by its year', () => {
    const field = APPLICATION_FORM_SCHEMA.fields.find((f) => f.id === 'qualificationDate');
    expect(field?.validation).toEqual({ minDate: '1950-01-01', maxDate: 'today' });
    const qualification = field as ApplicationFieldSchema;
    expect(validateFieldValue(qualification, '1949-12-31', ['trainer'], 'ar', messages)).toBe(
      'too-early:1950'
    );
    expect(validateFieldValue(qualification, '1950-01-01', ['trainer'], 'ar', messages)).toBeNull();
  });

  it('a notEquals dependency hides a field only while its controller has that value', () => {
    const field = fixture({ dependsOn: { fieldId: 'controller', notEquals: true } });
    // Never touched, or switched off → shown.
    expect(isFieldVisible(field, ['trainer'], {})).toBe(true);
    expect(isFieldVisible(field, ['trainer'], { controller: false })).toBe(true);
    expect(isFieldVisible(field, ['trainer'], { controller: true })).toBe(false);
  });

  it('a required multi-select is empty until at least one option is chosen', () => {
    const field = fixture({ type: 'multi-select', requiredFor: ['trainer'] });
    expect(validateFieldValue(field, undefined, ['trainer'], 'ar', messages)).toBe('required');
    expect(validateFieldValue(field, [], ['trainer'], 'ar', messages)).toBe('required');
    expect(validateFieldValue(field, ['a'], ['trainer'], 'ar', messages)).toBeNull();
  });

  it('a required date behaves like a required value; a filled one passes', () => {
    const field = fixture({ type: 'date', requiredFor: ['trainer'] });
    expect(validateFieldValue(field, undefined, ['trainer'], 'ar', messages)).toBe('required');
    expect(validateFieldValue(field, '2026-08-30', ['trainer'], 'ar', messages)).toBeNull();
  });

  it('BR-0106: rejects wrong format, oversized files, and over-count uploads', () => {
    // The CV rule of the supplied map — J-01's APPROVED table: pdf/doc/docx, 1 MB.
    const cvRule = APPLICATION_FORM_SCHEMA.attachments.find((rule) => rule.id === 'cv')!;
    expect(validateAttachmentFile(cvRule, { name: 'cv.exe', size: 100 }, 0, messages)).toMatch(
      /^format:/
    );
    expect(
      validateAttachmentFile(cvRule, { name: 'cv.pdf', size: 2 * 1024 * 1024 }, 0, messages)
    ).toMatch(/^size:/);
    expect(validateAttachmentFile(cvRule, { name: 'cv.pdf', size: 100 }, 1, messages)).toMatch(
      /^count:/
    );
    expect(validateAttachmentFile(cvRule, { name: 'cv.pdf', size: 100 }, 0, messages)).toBeNull();
  });

  it('BR-0105: completeness reports missing required fields and attachments', () => {
    const incomplete = validateCompleteness(
      APPLICATION_FORM_SCHEMA,
      { services: ['question-writer'], values: {}, attachments: [] },
      'ar',
      messages
    );
    expect(incomplete.valid).toBe(false);
    // The supplied map's first starred field.
    expect(Object.keys(incomplete.fieldErrors)).toContain('firstNameAr');
    expect(incomplete.missingAttachmentRuleIds).toContain('cv');
    // The profile picture is the workbook's one Optional attachment.
    expect(incomplete.missingAttachmentRuleIds).not.toContain('photo');
  });

  /* ── the supplied DM-GAP-01 map itself ─────────────────────────────────── */

  const fieldById = (id: string) => APPLICATION_FORM_SCHEMA.fields.find((f) => f.id === id)!;

  it.each([
    ['trainer', true],
    ['consultant', false],
    ['content-developer', false],
    ['question-writer', false],
  ] as const)(
    'preferredDeliveryMode is required by exactly the services that see it (%s)',
    (service, expected) => {
      // Business decision 2026-09-29. `requiredFor` used to name all four
      // services while `visibleFor` named only the trainer — inert, because a
      // hidden field is never validated, but unreadable. The two now agree, and
      // this must match the backend's own assertion of the same rule.
      const field = fieldById('preferredDeliveryMode');

      expect(isFieldRequired(field, [service])).toBe(expected);
      expect(isFieldVisible(field, [service], {})).toBe(expected);
      expect(field.requiredFor).toEqual(field.visibleFor);

      // Completeness agrees: a non-trainer is never asked for it.
      const incomplete = validateCompleteness(
        APPLICATION_FORM_SCHEMA,
        { services: [service], values: {}, attachments: [] },
        'ar',
        messages
      );
      expect('preferredDeliveryMode' in incomplete.fieldErrors).toBe(expected);

      // The meaning and the options are untouched by the correction.
      expect(field.options?.map((o) => o.value)).toEqual(['online', 'onsite', 'blended']);
    }
  );

  it('the served schema is the supplied field map, not the retired mock', () => {
    expect(APPLICATION_FORM_SCHEMA.version).toBe('dm-gap-01.2026-11-10');
    // The six J-01 sections, in the workbook's own order.
    expect(APPLICATION_FORM_SCHEMA.sections.map((s) => s.id)).toEqual([
      'personal',
      'education',
      'certifications',
      'experience',
      'training-content',
      'availability',
    ]);
    // Spot checks straight from the sheets: the four-part Arabic name…
    for (const id of ['firstNameAr', 'middleNameAr', 'thirdNameAr', 'lastNameAr']) {
      expect(APPLICATION_FORM_SCHEMA.fields.some((f) => f.id === id)).toBe(true);
    }
    // …the supplied qualification types…
    const qualification = APPLICATION_FORM_SCHEMA.fields.find((f) => f.id === 'qualificationType');
    expect(qualification?.options?.map((o) => o.labelAr)).toEqual([
      'دبلوم',
      'بكالوريوس',
      'ماجستير',
      'دكتوراه',
    ]);
    // …and the owner-supplied domain list, minus the 13 values the business
    // ruled are not domains at all (approved policy, 2026-09-28). The master
    // list keeps all 147 so historical applications stay readable.
    const domain = APPLICATION_FORM_SCHEMA.fields.find((f) => f.id === 'domain');
    expect(SPECIALIZATION_DOMAIN_OPTIONS).toHaveLength(147);
    expect(INACTIVE_DOMAIN_CODES).toHaveLength(13);
    // …plus «أخرى» (2026-10-07, `P-342`).
    expect(domain?.options?.length).toBe(135);
    // The retired mock's invented rows are gone (the `bio` lesson, §2.3).
    for (const id of ['fullName', 'email', 'phone', 'yearsExperience', 'noticePeriod']) {
      expect(APPLICATION_FORM_SCHEMA.fields.some((f) => f.id === id)).toBe(false);
    }
  });

  /* ── the business decisions of 2026-09-16 (dm-gap-01.2026-09-16) ────────── */

  it('previously trained / spoken is Yes/No and opens its details only for Yes', () => {
    const trained = APPLICATION_FORM_SCHEMA.fields.find((f) => f.id === 'hasTrainedBefore')!;
    expect(trained.options?.map((o) => o.labelAr)).toEqual(['نعم', 'لا']);
    const details = APPLICATION_FORM_SCHEMA.fields.find((f) => f.id === 'trainedBeforeDetails')!;
    expect(isFieldVisible(details, ['trainer'], {})).toBe(false);
    expect(isFieldVisible(details, ['trainer'], { hasTrainedBefore: 'no' })).toBe(false);
    expect(isFieldVisible(details, ['trainer'], { hasTrainedBefore: 'yes' })).toBe(true);
  });

  it('weekday availability offers the seven days as a multi-select', () => {
    const days = APPLICATION_FORM_SCHEMA.fields.find((f) => f.id === 'weekdayAvailability')!;
    expect(days.type).toBe('multi-select');
    expect(days.options?.map((o) => o.labelAr)).toEqual([
      'الأحد',
      'الاثنين',
      'الثلاثاء',
      'الأربعاء',
      'الخميس',
      'الجمعة',
      'السبت',
    ]);
  });

  it('hours per day is a whole number from 1 to 24', () => {
    const hours = APPLICATION_FORM_SCHEMA.fields.find((f) => f.id === 'dailyTrainingHours')!;
    expect(hours.type).toBe('number');
    for (const valid of ['1', '8', '24', '']) {
      expect(validateFieldValue(hours, valid, ['trainer'], 'ar', messages)).toBeNull();
    }
    for (const invalid of ['0', '25', '7.5', 'abc']) {
      expect(validateFieldValue(hours, invalid, ['trainer'], 'ar', messages)).not.toBeNull();
    }
  });

  it('general specialization is the specialization list (BUG-060) and the qualification label is «المؤهل»', () => {
    // Free text from 2026-09-16; the owner's list since 2026-11-10.
    expect(fieldById('generalSpecialization').type).toBe('select');
    expect(fieldById('generalSpecialization').options).toBe(
      fieldById('specializationDetail').options
    );
    expect(isSearchableSelectField(fieldById('generalSpecialization'))).toBe(true);
    expect(fieldById('qualificationType').labelAr).toBe('المؤهل');
    expect(fieldById('qualificationType').labelEn).toBe('Qualification');
  });

  /* ── the Notion Application Form Matrix (dm-gap-01.2026-09-14) ─────────── */

  const optionValues = (id: string) => fieldById(id).options?.map((o) => o.value);

  it('End date shows only while «I currently work in this position» is off', () => {
    const endDate = fieldById('experienceEndDate');
    expect(endDate.labelAr).toBe('تاريخ الانتهاء');
    expect(isFieldVisible(endDate, ['trainer'], {})).toBe(true);
    expect(isFieldVisible(endDate, ['trainer'], { currentlyEmployed: false })).toBe(true);
    expect(isFieldVisible(endDate, ['trainer'], { currentlyEmployed: true })).toBe(false);
  });

  it('carries the matrix’s approved values', () => {
    expect(optionValues('preferredDeliveryMode')).toEqual(['online', 'onsite', 'blended']);
    expect(optionValues('annualAvailability')).toEqual([
      'throughout-year',
      'specific-months',
      'specific-periods',
      'upon-request',
    ]);
    expect(optionValues('trainingLanguages')).toEqual(['ar', 'en', 'bilingual']);
    expect(fieldById('preferredPeriods').options?.map((o) => o.labelAr)).toEqual([
      'صباحًا',
      'ظهرًا',
      'مساءً',
      // BUG-069 (2026-11-10) — «نهاية الأسبوع» replaced.
      'جميع الفترات المذكورة',
    ]);
    expect(fieldById('yearsOfExperience').options?.map((o) => o.labelEn)).toEqual([
      '1 to 5 years',
      '5 to 10 years',
      '11 to 15 years',
      '16+ years',
    ]);
    expect(optionValues('trainingDaysFinancialSector')).toEqual(['10-20', '21-45', '46-75', '76+']);
    expect(optionValues('trainingDaysSameTopics')).toEqual([
      'less-than-10',
      '11-20',
      '21-45',
      '45+',
    ]);
    // BUG-004 — FAST's programmes arrive at runtime; «أخرى» is the static one.
    expect(optionValues('preferredPrograms')).toEqual(['other']);
    expect(fieldById('jobTitle').labelAr).toBe('المسمى الوظيفي');
    expect(fieldById('qualificationType').options?.map((o) => o.labelEn)).toEqual([
      'Diploma',
      'Bachelor',
      'Master',
      'PhD',
    ]);
  });

  it('adds nothing mandatory: the matrix has no required column', () => {
    // `hasTrainedBefore` left this list on 2026-10-07: Notion's «Application
    // Fields by Service» makes it mandatory for the Trainer (`P-342`).
    expect(fieldById('hasTrainedBefore').requiredFor).toEqual(['trainer']);
    const added = [
      'trainedBeforeDetails',
      'weekdayAvailability',
      'dailyTrainingHours',
      // `experienceEndDate` and `yearsOfExperience` left this list on
      // 2026-10-19 (RUN-019) — see the experience rules test.
      'trainingLanguages',
      // `trainingExperienceYears` left this list on 2026-09-21: it became
      // required FOR TRAINERS by the approved per-service split below.
      'trainingDaysFinancialSector',
      'preferredPrograms',
      'trainingDaysSameTopics',
      'preferredPeriods',
    ];
    for (const id of added) {
      expect(fieldById(id).requiredFor).toEqual([]);
    }
    const referrals = APPLICATION_FORM_SCHEMA.attachments.find((a) => a.id === 'client-referrals');
    expect(referrals?.requiredFor).toEqual([]);
  });

  /* ── dm-gap-01.2026-09-21 — the reference lists ────────────────────────── */

  it('specialization, university and certificate name are dropdowns over the delivered lists', () => {
    // The predecessor's «has not reached this repository» note is closed.
    expect(fieldById('specializationDetail').type).toBe('select');
    // The sheet's 25 rows minus its footnote (`spec-025`), since 2026-10-28.
    expect(fieldById('specializationDetail').options?.length).toBe(24);
    expect(fieldById('universityName').type).toBe('select');
    // 517 sheet rows minus the footnote row (BUG-062, since 2026-11-10).
    expect(fieldById('universityName').options?.length).toBe(516);
    expect(fieldById('certificateName').type).toBe('select');
    // The delivered 228, plus «أخرى» (BUG-007, 2026-10-19).
    expect(fieldById('certificateName').options?.length).toBe(229);
    expect(fieldById('certificateName').options?.at(-1)?.value).toBe('other');
  });

  it('never carries a scoring column into the browser', () => {
    // `relevant` / `isGlobal` belong to the Evaluation Matrix, server-side. A
    // weight that reaches the page is a weight an applicant can read.
    for (const id of ['specializationDetail', 'certificateName']) {
      for (const option of fieldById(id).options ?? []) {
        expect(Object.keys(option).sort()).toEqual(['labelAr', 'labelEn', 'value']);
      }
    }
  });

  /* ── dm-gap-01.2026-09-21 — the per-service split ──────────────────────── */

  it('splits years-of-experience and readiness per service', () => {
    const training = fieldById('trainingExperienceYears');
    expect(training.labelAr).toBe('سنوات الخبرة التدريبية');
    expect(training.requiredFor).toEqual(['trainer']);
    expect(training.visibleFor).toEqual(['trainer']);

    const consulting = fieldById('consultingExperienceYears');
    expect(consulting.requiredFor).toEqual(['consultant']);
    expect(consulting.options?.map((o) => o.value)).toEqual(training.options?.map((o) => o.value));

    // EVAL-GAP-09 — distinct from `hasReadyMaterials`, which excludes consultants.
    expect(fieldById('readyConsultingMaterials').visibleFor).toEqual(['consultant']);
    expect(fieldById('hasReadyMaterials').visibleFor).toEqual([
      'trainer',
      'content-developer',
      'question-writer',
    ]);

    expect(fieldById('contentQuestionExperienceYears').requiredFor).toEqual([
      'content-developer',
      'question-writer',
    ]);

    // EVAL-GAP-06 — the only Section 6 field that applies to all four services.
    const engagement = fieldById('engagementMode');
    expect(engagement.requiredFor).toEqual([
      'trainer',
      'consultant',
      'content-developer',
      'question-writer',
    ]);
    expect(engagement.options?.map((o) => o.value)).toEqual(['full-time', 'part-time']);
  });

  it('a field required but not visible for a service never blocks that service', () => {
    // `preferredDeliveryMode` is Training-only yet still required-for-all.
    const consultantOnly = validateCompleteness(
      APPLICATION_FORM_SCHEMA,
      { services: ['consultant'], values: {}, attachments: [] },
      'ar',
      messages
    );
    expect(Object.keys(consultantOnly.fieldErrors)).not.toContain('preferredDeliveryMode');
    expect(Object.keys(consultantOnly.fieldErrors)).toContain('consultingExperienceYears');
  });

  /* ── dm-gap-01.2026-09-21 — repeatable sections ────────────────────────── */

  const sectionById = (id: string) => APPLICATION_FORM_SCHEMA.sections.find((s) => s.id === id)!;

  it('education, certifications and experience are repeatable; no maximum is invented', () => {
    expect(sectionById('education').repeatable?.minEntries).toBe(1);
    expect(sectionById('experience').repeatable?.minEntries).toBe(1);
    // PM, 2026-09-18: «an applicant may have zero professional certifications».
    expect(sectionById('certifications').repeatable?.minEntries).toBe(0);
    expect(sectionById('personal').repeatable).toBeUndefined();
    for (const id of ['education', 'certifications', 'experience']) {
      expect(sectionById(id).repeatable).not.toHaveProperty('maxEntries');
    }
    // The whole certifications section is optional, for all four services.
    // (`certificateNameOther` shows only for «أخرى», naming a certificate the
    // applicant DID add — it never makes the section itself mandatory.)
    for (const field of APPLICATION_FORM_SCHEMA.fields.filter(
      (f) => f.sectionId === 'certifications' && f.dependsOn == null
    )) {
      expect(field.requiredFor).toEqual([]);
    }
  });

  it('«المجال» is the controlled field the evaluation matrix scores', () => {
    // Evaluation-Matrix criterion #3 (10%). Notion renamed the criterion to
    // «المجال» on 2026-09-22, and the owner confirmed Practical Experience
    // carries no field of its own — so #3 reads THIS field, which Section 1
    // has offered all along. No second domain field exists.
    const field = APPLICATION_FORM_SCHEMA.fields.find((c) => c.id === 'domain');
    expect(field?.type).toBe('select');
    expect(field?.sectionId).toBe('personal');
    /*
     * It offers the approved «مجال التخصص» master MINUS the 13 values the
     * business classified as master-data problems on 2026-09-28 — tools,
     * certifications, methodologies, programmes, service types and a
     * catch-all. The master itself still holds all 147, and every earlier
     * schema version still offers them, so a historical application that
     * selected one stays readable.
     */
    // …plus «أخرى» (2026-10-07), which criterion #3 pays 0 for (`P-342`).
    expect(field?.options).toHaveLength(135);
    expect(field?.options?.at(-1)).toEqual(OTHER_DOMAIN_OPTION);
    expect(fieldById('domainOther').dependsOn).toEqual({ fieldId: 'domain', equals: 'other' });
    // «القطاع» — the owner's four sectors, mandatory for all four services.
    expect(fieldById('sector').requiredFor).toHaveLength(4);
    expect(fieldById('sector').options?.map((option) => option.labelAr)).toEqual([
      'التمويل',
      'التأمين',
      'البنوك',
      'الأوراق المالية',
    ]);
    expect(SPECIALIZATION_DOMAIN_OPTIONS).toHaveLength(147);
    expect(field?.options?.[0]?.value).toBe('dom-001');
    const offered = field?.options?.map((option) => option.value) ?? [];
    expect(INACTIVE_DOMAIN_CODES).toHaveLength(13);
    for (const hidden of INACTIVE_DOMAIN_CODES) {
      expect(offered).not.toContain(hidden);
    }
    // No scoring column reaches the browser (the weights are the backend's).
    expect(Object.keys(field?.options?.[0] ?? {})).toEqual(['value', 'labelAr', 'labelEn']);
    // …and there is exactly ONE domain field on the whole form.
    expect(APPLICATION_FORM_SCHEMA.fields.filter((c) => c.options === field?.options)).toHaveLength(
      1
    );
  });

  it('the certificate attachments belong to an entry, not to the application', () => {
    const attachmentById = (id: string) =>
      APPLICATION_FORM_SCHEMA.attachments.find((a) => a.id === id)!;
    expect(attachmentById('qualification-certificate').perEntryOf).toBe('education');
    expect(attachmentById('professional-certificate').perEntryOf).toBe('certifications');
    // …so the attachments STEP no longer offers them.
    const stepRules = visibleAttachmentRules(APPLICATION_FORM_SCHEMA, ['trainer']).map((r) => r.id);
    expect(stepRules).toEqual(['photo', 'cv', 'client-referrals']);
    expect(
      entryAttachmentRules(APPLICATION_FORM_SCHEMA, 'education', ['trainer']).map((r) => r.id)
    ).toEqual(['qualification-certificate']);
  });

  it('client referrals accept enough files for criterion #5 to reach its top bucket', () => {
    // The matrix scores the NUMBER OF FILES: 0 / 1–3 / 4–7 / 8+.
    const referrals = APPLICATION_FORM_SCHEMA.attachments.find((a) => a.id === 'client-referrals')!;
    expect(referrals.maxCount).toBeGreaterThanOrEqual(8);
    expect(
      validateAttachmentFile(referrals, { name: 'ref.pdf', size: 100 }, 7, messages)
    ).toBeNull();
  });

  /* ── the historical-data adapter ───────────────────────────────────────── */

  it('a draft with no entries renders as exactly ONE entry per repeatable section', () => {
    // Exactly the shape every draft saved before 2026-09-21 has on disk.
    const historical = {
      values: {
        firstNameAr: 'خالد',
        qualificationType: 'bachelor',
        universityName: 'uni-001',
        jobTitle: 'مستشار مالي',
        certificateName: 'cert-001',
      },
    };
    const entries = normalizeEntries(APPLICATION_FORM_SCHEMA, historical);
    expect(entries.education).toHaveLength(1);
    expect(entries.education[0].values.qualificationType).toBe('bachelor');
    expect(entries.education[0].values.universityName).toBe('uni-001');
    expect(entries.experience).toHaveLength(1);
    expect(entries.experience[0].values.jobTitle).toBe('مستشار مالي');
    expect(entries.certifications).toHaveLength(1);
    expect(entries.certifications[0].values.certificateName).toBe('cert-001');
    // A repeatable section's values are NOT stolen from another section.
    expect(entries.education[0].values.firstNameAr).toBeUndefined();
    // And the flat values are left exactly as they were — never rewritten.
    expect(historical.values.qualificationType).toBe('bachelor');
  });

  it('an empty historical draft still yields minEntries, and none where none is required', () => {
    const entries = normalizeEntries(APPLICATION_FORM_SCHEMA, { values: {} });
    expect(entries.education).toHaveLength(1);
    expect(entries.experience).toHaveLength(1);
    expect(entries.education[0].values).toEqual({});
    // «zero professional certifications» is a real answer, not a gap.
    expect(entries.certifications).toHaveLength(0);
  });

  it('an explicitly emptied section stays empty, and supplied entries win', () => {
    const entries = normalizeEntries(APPLICATION_FORM_SCHEMA, {
      values: { certificateName: 'cert-001', qualificationType: 'diploma' },
      entries: {
        certifications: [],
        education: [
          { entryId: 'e1', values: { qualificationType: 'master' } },
          { entryId: 'e2', values: { qualificationType: 'doctorate' } },
        ],
      },
    });
    expect(entries.certifications).toHaveLength(0);
    expect(entries.education.map((e) => e.values.qualificationType)).toEqual([
      'master',
      'doctorate',
    ]);
  });

  it('completeness keys a repeatable field by its entry, and checks every entry', () => {
    const result = validateCompleteness(
      APPLICATION_FORM_SCHEMA,
      {
        services: ['trainer'],
        values: {},
        entries: {
          education: [
            { entryId: 'e1', values: {} },
            { entryId: 'e2', values: {} },
          ],
        },
        attachments: [],
      },
      'ar',
      messages
    );
    expect(result.fieldErrors[entryFieldKey('e1', 'qualificationType')]).toBe('required');
    expect(result.fieldErrors[entryFieldKey('e2', 'qualificationType')]).toBe('required');
    expect(splitEntryKey(entryFieldKey('e2', 'qualificationType'))).toEqual({
      entryId: 'e2',
      fieldId: 'qualificationType',
    });
    // Each entry misses its own certificate.
    expect(result.missingAttachmentRuleIds).toContain('qualification-certificate::e1');
    expect(result.missingAttachmentRuleIds).toContain('qualification-certificate::e2');
  });

  it('a historical attachment with no entryId still satisfies the first entry', () => {
    // The file was uploaded when the rule was application-level. Losing it
    // would make a complete application read as incomplete.
    const legacy = [
      { id: 'att-1', ruleId: 'qualification-certificate', fileName: 'degree.pdf', sizeBytes: 10 },
    ];
    expect(entryAttachments(legacy, 'qualification-certificate', 'education-1', 0)).toHaveLength(1);
    expect(entryAttachments(legacy, 'qualification-certificate', 'education-2', 1)).toHaveLength(0);

    const result = validateCompleteness(
      APPLICATION_FORM_SCHEMA,
      {
        services: ['trainer'],
        values: {},
        entries: { education: [{ entryId: 'education-1', values: {} }] },
        attachments: legacy,
      },
      'ar',
      messages
    );
    expect(result.missingAttachmentRuleIds).not.toContain('qualification-certificate::education-1');
  });

  it('RUN-019 / BUG-014: the experience end date is mandatory while shown, and never before the start', () => {
    const fields = APPLICATION_FORM_SCHEMA.fields.filter((f) => f.sectionId === 'experience');
    const check = (values: Record<string, string | boolean>) =>
      Object.fromEntries(
        fields
          .filter((f) => isFieldVisible(f, ['consultant'], values))
          .map((f) => [
            f.id,
            validateFieldValue(f, values[f.id], ['consultant'], 'ar', messages, values),
          ])
      );
    expect(check({ currentlyEmployed: false }).experienceEndDate).toBe(messages.required);
    expect(check({ currentlyEmployed: true })).not.toHaveProperty('experienceEndDate');
    // «عدد سنوات الخبرة» follows the same switch — but stays visible (ruling 2026-10-20).
    expect(check({ currentlyEmployed: false }).yearsOfExperience).toBe(messages.required);
    expect(check({}).yearsOfExperience).toBe(messages.required);
    expect(check({ currentlyEmployed: true }).yearsOfExperience).toBeNull();
    expect(
      check({ experienceStartDate: '2020-05-01', experienceEndDate: '2019-12-31' })
        .experienceEndDate
    ).toBe(messages.dateBeforeStart);
    expect(
      check({ experienceStartDate: '2020-05-01', experienceEndDate: '2020-05-01' })
        .experienceEndDate
    ).toBeNull();
    expect(check({ experienceStartDate: '01/05/2020' }).experienceStartDate).toBe(
      messages.invalidValue
    );
  });

  it('BUG-006 / BUG-007: «أخرى» opens a mandatory name', () => {
    const named = (id: string, values: Record<string, string>) => {
      const field = fieldById(id);
      return isFieldVisible(field, ['trainer'], values)
        ? validateFieldValue(field, values[id], ['trainer'], 'ar', messages, values)
        : 'hidden';
    };
    expect(named('specializationOther', { specializationDetail: 'spec-024' })).toBe(
      messages.required
    );
    expect(named('specializationOther', { specializationDetail: 'spec-001' })).toBe('hidden');
    expect(named('certificateNameOther', { certificateName: 'other' })).toBe(messages.required);
    expect(
      named('certificateNameOther', { certificateName: 'other', certificateNameOther: 'CMA' })
    ).toBeNull();
  });

  /* ── dm-gap-01.2026-10-28 — the UAT re-test of 2026-10-28 ─────────────── */

  it('BUG-006: «التخصص» offers «أخرى» once, and never the workbook footnote', () => {
    const options = fieldById('specializationDetail').options ?? [];
    expect(options.map((o) => o.value)).not.toContain('spec-025');
    expect(options.find((o) => o.value === 'spec-024')).toEqual({
      value: 'spec-024',
      labelAr: 'أخرى',
      labelEn: 'Others',
    });
    expect(options.some((o) => o.labelAr.includes('*'))).toBe(false);
  });

  /* ── dm-gap-01.2026-11-10 — UAT round 1 of 2026-11 ──────────────────────── */

  it('BUG-062: no reference list offers a workbook footnote, or a «*» marker', () => {
    // At source: the extraction drops the footnote rows, so the lists themselves are clean.
    for (const list of [UNIVERSITY_OPTIONS, ACADEMIC_SPECIALIZATION_OPTIONS]) {
      expect(list.some((o) => o.labelAr.includes('*') || o.labelEn.includes('*'))).toBe(false);
      expect(list.some((o) => o.labelAr.includes('عند اختيار'))).toBe(false);
    }
    const universities = fieldById('universityName').options ?? [];
    expect(universities.map((o) => o.value)).not.toContain('uni-517');
    expect(universities.find((o) => o.value === OTHER_UNIVERSITY_VALUE)).toEqual({
      value: 'uni-516',
      labelAr: 'أخرى',
      labelEn: 'Others',
    });
  });

  it('BUG-062: «أخرى» in «اسم الجامعة» must be named', () => {
    const other = fieldById('universityNameOther');
    expect(isOtherTextField(APPLICATION_FORM_SCHEMA, other)).toBe(true);
    const named = (values: Record<string, string>) =>
      isFieldVisible(other, ['trainer'], values)
        ? validateFieldValue(other, values.universityNameOther, ['trainer'], 'ar', messages, values)
        : 'hidden';
    expect(named({ universityName: 'uni-001' })).toBe('hidden');
    expect(named({ universityName: OTHER_UNIVERSITY_VALUE })).toBe(messages.required);
    expect(
      named({ universityName: OTHER_UNIVERSITY_VALUE, universityNameOther: 'جامعة المستقبل' })
    ).toBeNull();
  });
  it('BUG-066: the join request takes PDF only, and a stored Word file must be replaced', () => {
    for (const rule of APPLICATION_FORM_SCHEMA.attachments.filter((r) => r.id !== 'photo')) {
      expect(rule.acceptedFormats).toEqual(['pdf']);
    }
    const cv = APPLICATION_FORM_SCHEMA.attachments.find((r) => r.id === 'cv')!;
    expect(validateAttachmentFile(cv, { name: 'cv.docx', size: 10 }, 0, messages)).toBe(
      messages.fileFormat('pdf')
    );

    // A draft that kept the DOC/DOCX it was given before the change.
    const attachments = [
      { id: 'a-1', ruleId: 'cv', fileName: 'cv.docx', sizeBytes: 10 },
      { id: 'a-2', ruleId: 'client-referrals', fileName: 'ref.doc', sizeBytes: 10 },
      { id: 'a-3', ruleId: 'photo', fileName: 'me.png', sizeBytes: 10 },
    ];
    expect(isAttachmentAccepted(APPLICATION_FORM_SCHEMA, attachments[0])).toBe(false);
    expect(isAttachmentAccepted(APPLICATION_FORM_SCHEMA, attachments[2])).toBe(true);
    expect(Object.keys(wrongFormatAttachments(APPLICATION_FORM_SCHEMA, attachments, {}))).toEqual([
      'cv',
      'client-referrals',
    ]);
    const result = validateCompleteness(
      APPLICATION_FORM_SCHEMA,
      { services: ['trainer'], values: {}, attachments },
      'ar',
      messages
    );
    // The Word CV does not count as the CV, and the optional referrals slot
    // holding a Word file blocks submission all the same.
    expect(result.missingAttachmentRuleIds).toContain('cv');
    expect(result.missingAttachmentRuleIds).toContain('client-referrals');
    expect(result.valid).toBe(false);
  });
  it('BUG-069: «الفترات المفضلة» takes several periods, or «جميع الفترات المذكورة» alone', () => {
    const periods = fieldById('preferredPeriods');
    expect(periods.type).toBe('multi-select');
    expect(periods.options?.map((o) => o.labelAr)).toEqual([
      'صباحًا',
      'ظهرًا',
      'مساءً',
      'جميع الفترات المذكورة',
    ]);
    // Several periods at once.
    expect(toggleChoice(periods, ['morning'], 'evening')).toEqual(['morning', 'evening']);
    // «all» replaces the picks, and a pick replaces «all».
    expect(toggleChoice(periods, ['morning', 'evening'], 'all-periods')).toEqual(['all-periods']);
    expect(toggleChoice(periods, ['all-periods'], 'noon')).toEqual(['noon']);
    expect(toggleChoice(periods, ['all-periods'], 'all-periods')).toEqual([]);
    const judge = (value: readonly string[]) =>
      validateFieldValue(periods, value, ['trainer'], 'ar', messages);
    expect(judge(['all-periods'])).toBeNull();
    expect(judge(['morning', 'noon', 'evening'])).toBeNull();
    expect(judge(['all-periods', 'morning'])).toBe(messages.invalidValue);
    expect(judge(['weekend'])).toBe(messages.invalidValue);
    // An answer from the single-choice days reads as a list — or as none.
    expect(multiSelectValue(periods, 'evening')).toEqual(['evening']);
    expect(multiSelectValue(periods, 'weekend')).toEqual([]);
  });
  it('BUG-060: «التخصص العام» offers the specialization list, and «أخرى» must be named', () => {
    const other = fieldById('generalSpecializationOther');
    expect(isOtherTextField(APPLICATION_FORM_SCHEMA, other)).toBe(true);
    const named = (values: Record<string, string>) =>
      isFieldVisible(other, ['trainer'], values)
        ? validateFieldValue(
            other,
            values.generalSpecializationOther,
            ['trainer'],
            'ar',
            messages,
            values
          )
        : 'hidden';
    expect(named({ generalSpecialization: 'spec-002' })).toBe('hidden');
    expect(named({ generalSpecialization: 'spec-024' })).toBe(messages.required);
    expect(
      named({ generalSpecialization: 'spec-024', generalSpecializationOther: 'الهندسة المالية' })
    ).toBeNull();
  });
  it('BUG-006: a select answered «أخرى» reads as what the applicant wrote', () => {
    const select = fieldById('specializationDetail');
    expect(isOtherTextField(APPLICATION_FORM_SCHEMA, fieldById('specializationOther'))).toBe(true);
    expect(isOtherTextField(APPLICATION_FORM_SCHEMA, fieldById('certificateNameOther'))).toBe(true);
    expect(isOtherTextField(APPLICATION_FORM_SCHEMA, fieldById('domainOther'))).toBe(true);
    expect(isOtherTextField(APPLICATION_FORM_SCHEMA, fieldById('trainedBeforeDetails'))).toBe(
      false
    );
    expect(
      otherAnswerText(APPLICATION_FORM_SCHEMA, select, {
        specializationDetail: 'spec-024',
        specializationOther: ' الهندسة المالية ',
      })
    ).toBe('الهندسة المالية');
    // A listed value is not overridden by a stale «other» text.
    expect(
      otherAnswerText(APPLICATION_FORM_SCHEMA, select, {
        specializationDetail: 'spec-001',
        specializationOther: 'stale',
      })
    ).toBeNull();
    expect(
      otherAnswerText(APPLICATION_FORM_SCHEMA, fieldById('certificateName'), {
        certificateName: 'other',
        certificateNameOther: 'CMA',
      })
    ).toBe('CMA');
  });

  it('BUG-005: «المدن المتاح فيها الحضور الشخصي» is a list of the Kingdom’s cities, by FAST id', () => {
    const cities = fieldById('inPersonCities');
    expect(cities.type).toBe('multi-select');
    expect(cities.display).toBe('dropdown');
    expect(cities.requiredFor).toEqual([
      'trainer',
      'consultant',
      'content-developer',
      'question-writer',
    ]);
    const saudi = FAST_CITIES.filter((city) => city.countryId === SAUDI_ARABIA_COUNTRY_ID);
    expect(saudi).toHaveLength(74);
    expect(cities.options).toHaveLength(74);
    expect(cities.options?.[0]).toEqual({ value: 'city-1', labelAr: 'الرياض', labelEn: 'Riyadh' });
    // No city abroad, and FAST's «Unknown» placeholder is not a city.
    expect(cities.options?.some((o) => o.labelEn === 'London' || o.labelEn === 'Unknown')).toBe(
      false
    );

    const check = (value: readonly string[]) =>
      validateFieldValue(cities, value, ['trainer'], 'ar', messages);
    expect(check(['city-1', 'city-2'])).toBeNull();
    expect(check([])).toBe(messages.required);
    // A city abroad (London, city-19) or a typed name is not one of the options.
    expect(check(['city-19'])).toBe(messages.invalidValue);
    expect(check(['الرياض'])).toBe(messages.invalidValue);
    expect(choiceLabel(cities, 'city-2', 'ar')).toBe('جدة');
    expect(choiceLabel(cities, 'city-2', 'en')).toBe('Jeddah');
  });

  it('BUG-004: the programmes field takes FAST snapshots and «أخرى», and names «أخرى» in place', () => {
    const programmes = fieldById('preferredPrograms');
    expect(programmes.type).toBe('multi-select');
    expect(programmes.optionsSource).toBe('fast-programmes');
    expect(programmes.requiredFor).toEqual([]);

    const leadership = encodeChoice({
      value: 'fast:7c1f9a2b-0000-4000-8000-0000000000b2',
      labelAr: 'برنامج القيادة | المالية',
      labelEn: 'Financial Leadership',
    });
    // The separator never survives inside a name, so a snapshot always splits in three.
    expect(leadership).toBe(
      'fast:7c1f9a2b-0000-4000-8000-0000000000b2|برنامج القيادة / المالية|Financial Leadership'
    );
    expect(decodeChoice(leadership).value).toBe('fast:7c1f9a2b-0000-4000-8000-0000000000b2');
    expect(choiceLabel(programmes, leadership, 'en')).toBe('Financial Leadership');
    expect(choiceLabel(programmes, 'other', 'ar')).toBe('أخرى');

    const check = (value: readonly string[]) =>
      validateFieldValue(programmes, value, ['trainer'], 'ar', messages);
    expect(check([leadership, 'other'])).toBeNull();
    expect(check([])).toBeNull();
    // A bare id carries no name, and a made-up value is neither option nor snapshot.
    expect(check(['fast:7c1f9a2b-0000-4000-8000-0000000000b2'])).toBe(messages.invalidValue);
    expect(check(['fa-programs'])).toBe(messages.invalidValue);

    // «أخرى» among the choices opens its text — required then — and only then.
    const other = fieldById('preferredProgramsOther');
    expect(isOtherTextField(APPLICATION_FORM_SCHEMA, other)).toBe(true);
    expect(isFieldVisible(other, ['trainer'], { preferredPrograms: [leadership] })).toBe(false);
    expect(isFieldVisible(other, ['trainer'], { preferredPrograms: [leadership, 'other'] })).toBe(
      true
    );
    expect(isFieldRequired(other, ['consultant'])).toBe(true);
    expect(
      otherAnswerText(
        APPLICATION_FORM_SCHEMA,
        programmes,
        { preferredPrograms: [leadership, 'other'], preferredProgramsOther: ' ملتقى التمويل ' },
        'ar'
      )
    ).toBe('برنامج القيادة / المالية، ملتقى التمويل');
    // Nothing named — the list reads as stored, through the ordinary display.
    expect(
      otherAnswerText(APPLICATION_FORM_SCHEMA, programmes, { preferredPrograms: [leadership] })
    ).toBeNull();
  });

  it('BUG-014: a date obtained or started cannot be in the future', () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const iso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    for (const id of [
      'qualificationDate',
      'certificateDate',
      'experienceStartDate',
      'dateOfBirth',
    ]) {
      expect(validateFieldValue(fieldById(id), iso, ['trainer'], 'ar', messages), id).toBe(
        messages.dateNotFuture
      );
      expect(
        validateFieldValue(fieldById(id), '2020-01-01', ['trainer'], 'ar', messages),
        id
      ).toBeNull();
    }
  });

  it('BUG-014 / AC-6: the end date is flagged the moment the start moves past it', () => {
    const values = { experienceStartDate: '2021-01-01', experienceEndDate: '2020-06-30' };
    const judged = liveFieldErrors(
      APPLICATION_FORM_SCHEMA,
      'experienceStartDate',
      values,
      ['trainer'],
      'ar',
      messages
    );
    expect(judged).toEqual({
      experienceStartDate: null,
      experienceEndDate: messages.dateBeforeStart,
    });
    // An empty field is never flagged live — completeness is the step gate's (AC-3).
    expect(
      liveFieldErrors(APPLICATION_FORM_SCHEMA, 'jobTitle', {}, ['trainer'], 'ar', messages)
    ).toEqual({ jobTitle: null });
    // A hidden end date (currently employed) is never flagged.
    expect(
      liveFieldErrors(
        APPLICATION_FORM_SCHEMA,
        'experienceStartDate',
        { ...values, currentlyEmployed: true },
        ['trainer'],
        'ar',
        messages
      ).experienceEndDate
    ).toBeNull();
  });

  it('BUG-015 / AC-6: every typed field checks the kind of input it holds', () => {
    const check = (id: string, value: string) =>
      validateFieldValue(fieldById(id), value, ['trainer'], 'ar', messages);
    const invalid = (id: string, value: string) =>
      expect(check(id, value), `${id}=${value}`).not.toBeNull();
    const valid = (id: string, value: string) =>
      expect(check(id, value), `${id}=${value}`).toBeNull();

    valid('firstNameAr', 'عبدالله');
    valid('lastNameAr', 'آل سعود');
    invalid('firstNameAr', 'Abdullah');
    invalid('firstNameAr', 'عبدالله1');
    valid('firstNameEn', 'Abdullah');
    valid('lastNameEn', "O'Brien-Smith");
    invalid('firstNameEn', 'عبدالله');
    invalid('firstNameEn', 'Abd3');
    invalid('firstNameEn', 'A'.repeat(51));

    valid('idNumber', '1012345678');
    invalid('idNumber', '3012345678');

    valid('linkedin', 'https://www.linkedin.com/in/someone');
    invalid('linkedin', 'https://example.com/someone');
    valid('personalWebsite', 'https://example.com');
    invalid('personalWebsite', 'https://x');
    invalid('personalWebsite', 'example.com');
    valid('portfolioLinks', 'http://example.com/talk?id=1');

    for (const id of [
      // BUG-060 — «التخصص العام» is a list since 2026-11-10; its «أخرى» is typed.
      'generalSpecializationOther',
      'jobTitle',
      'organization',
      'issuingInstitution',
      'specializationOther',
      'certificateNameOther',
      'domainOther',
      'responsibilities',
      'trainedBeforeDetails',
    ]) {
      invalid(id, '12345');
      invalid(id, '---');
      valid(id, 'Finance 101');
    }
    invalid('jobTitle', 'م'.repeat(201));

    valid('dailyTrainingHours', '8');
    invalid('dailyTrainingHours', '25');
  });
});
