import { ACADEMIC_SPECIALIZATION_OPTIONS } from '../../shared/content/academicSpecializations';
import { PROFESSIONAL_CERTIFICATION_OPTIONS } from '../../shared/content/professionalCertifications';
import { activeDomains } from '../../shared/content/domainCatalogueStatus';
import { FAST_CITIES, SAUDI_ARABIA_COUNTRY_ID } from '../../shared/content/fastCountriesAndCities';
import { SPECIALIZATION_DOMAIN_OPTIONS } from '../../shared/content/specializationDomains';
import { UNIVERSITY_OPTIONS } from '../../shared/content/universities';
import type {
  ApplicationFormSchemaDto,
  ApplicationFieldOption,
  ApplicationFieldSchema,
} from './applicationForm.types';
import type { ApplicationService } from './application.types';

/**
 * THE APPLICATION FIELD MAP — version `dm-gap-01.2026-11-10`: the Notion
 * «Application Form Matrix» (Matrices) applied on top of `DM-GAP-01`, the
 * workbook delivered 2026-08-30 as
 * `docs/inputs/trainer-application-form.xlsx`, plus the
 * business decisions of 2026-09-16, the PM confirmations of 2026-09-18 and the
 * Evaluation-Matrix alignment of 2026-09-19/2026-09-20.
 *
 * The API seeds this object as `ApplicationSeedData.Current*`; every previous
 * version stays seeded unchanged, and every draft or application keeps the
 * version it was started on.
 *
 * `dm-gap-01.2026-09-14` added: the conditional «تاريخ الانتهاء», the two
 * «years of experience» ranges, «اللغة», the three training-days/programmes
 * dropdowns, «الفترات المفضلة», the client-referrals attachment, the approved
 * values of delivery mode and annual availability, and label wording.
 *
 * `dm-gap-01.2026-09-16` (business decisions) added: «هل سبق لك التدريب أو
 * التحدث في فعاليات؟» (Yes/No) with conditional details, weekday availability,
 * hours per day (a number, 1–24), «التخصص العام» as free text, and the
 * «المؤهل / Qualification» label.
 *
 * `dm-gap-01.2026-09-21` closes the two biggest open items the
 * predecessors recorded — the missing reference lists, and repeatable entries:
 *
 * - **Repeatable groups.** `education`, `certifications` and `experience` are
 *   now `repeatable` sections (PM-confirmed 2026-09-18 — an applicant «may add
 *   multiple qualifications», «may have zero professional certifications»,
 *   holds «multiple past roles»). `education`/`experience` require at least one
 *   entry with every field inside it mandatory; `certifications` requires none
 *   and is **optional for all four services** end to end. This is the
 *   follow-up the previous version named («multi-entry groups are a named
 *   follow-up, not silently dropped»), not a new mechanism.
 * - **The reference lists arrived** (2026-09-21) and three free-text fields
 *   become dropdowns over them: «التخصص» → the 25-value academic-specialization
 *   list, «اسم الجامعة» → the 517-institution list, «اسم الشهادة» → the
 *   228-entry classified certification list. The lists' scoring columns
 *   (`relevant`, `isGlobal`) are deliberately **dropped** on the way into the
 *   schema: the form collects, the Evaluation Matrix scores, and the frontend
 *   must never carry a weight.
 * - **Evaluation-Matrix alignment**: «عدد سنوات الخبرة» takes the workbook's own
 *   buckets (2026-09-19), «ثنائي اللغة» and «حضوري وعن بعد» join their option
 *   lists (EVAL-GAP-08), and the per-service experience/readiness fields
 *   (`trainingExperienceYears`, `consultingExperienceYears`,
 *   `readyConsultingMaterials` — EVAL-GAP-09 —, `contentQuestionExperienceYears`)
 *   and «نمط التعامل» (`engagementMode` — EVAL-GAP-06) are split per service.
 *
 * `dm-gap-01.2026-09-28` changes ONE option list. The business
 * classified the «مجال التخصص» master on 2026-09-28 and found 13 of its 147
 * values are not professional domains at all — tools, certifications,
 * methodologies, programmes, service types and a catch-all. They are kept in
 * the master and in every earlier schema version, so historical applications
 * stay readable; this version simply stops offering them to new applicants.
 * No field was added, removed or re-labelled.
 *
 * `dm-gap-01.2026-09-29` corrects ONE declaration. Business
 * decision 2026-09-29: «نمط التقديم المفضل لديك» (`preferredDeliveryMode`)
 * applies to the Trainer only, so its `requiredFor` now matches its
 * `visibleFor` instead of naming all four services. The change is INERT —
 * both validators skip a hidden field, so no application's outcome differs
 * either way — but a schema that says a consultant must answer a question
 * they never see is a schema that cannot be read literally. Nothing else
 * changed: same fields, same options, same labels, same attachment rules.
 *
 * `dm-gap-01.2026-10-07` follows the Notion review of
 * 2026-10-07 (`P-342`):
 * - «المجال» offers «أخرى», with «المجال (أخرى)» to name it. The Evaluation
 *   Matrix comment of 2026-09-29: «ذات صلة المعتمدة في اللستة، ليست ذو صلة اي
 *   مجال يضاف كـ"أخرى"» — criterion #3 pays 0 for it.
 * - Section 6 stays as it was, for all four services — the owner's ruling
 *   of 2026-10-07, over the Notion matrix's «Training only» marks.
 * - «هل سبق لك التدريب أو التحدث في فعاليات؟» is mandatory for the Trainer.
 * - «القطاع» (Form 1 #15) arrives, mandatory for all four services, with the
 *   four sectors the owner supplied: التمويل، التأمين، البنوك، الأوراق المالية.
 *
 * Mandatory flags: the matrix has no required column and J-01's «Application
 * Fields by Service» is still «?», so every existing flag is kept as it was
 * and every field this version adds is optional — REQUIRES REVIEW.
 *
 * `dm-gap-01.2026-10-19` answers the UAT round of 2026-10:
 * - «الخبرة العملية»: with «أعمل حاليًا» off, «تاريخ الانتهاء» is mandatory and
 *   may not precede «تاريخ البدء» (`validation.notBefore`) — RUN-019,
 *   BUG-014/BUG-015. «عدد سنوات الخبرة» is mandatory under the same
 *   condition (`requiredWhen`) and optional while «أعمل حاليًا» is on — the
 *   user's ruling of 2026-10-20; criterion #4 scores a missing value as 0.
 * - «التخصص» = «أخرى» opens «التخصص (أخرى)» to name it (BUG-006); the stored
 *   code stays `spec-024`, which criterion #2 already pays 0.
 * - «اسم الشهادة» offers «أخرى», with «اسم الشهادة (أخرى)» to name it
 *   (BUG-007). ⚠️ Criteria #7/#8 have no weight for it, so it scores as
 *   unresolved until the business decides — REQUIRES REVIEW.
 * Nothing else changed; every earlier version keeps exactly what it published.
 *
 * `dm-gap-01.2026-10-28` answers the UAT re-test of 2026-10-28,
 * which still marked BUG-006/007/014/015 open:
 * - «التخصص» no longer offers the workbook's footnote row as a value
 *   (`spec-025`, «*عند اختيار اخرى تتيح للخبير أو المدرب كتابة التخصص» — the
 *   requirement itself, extracted as an option), and «أخرى*» loses its
 *   footnote asterisk. Both stay in the master list and in every earlier
 *   version, so nothing already answered becomes unreadable (BUG-006).
 * - J-01/F1 AC-6 («fields with a defined format … the field is flagged»):
 *   names are Arabic or English letters as their label says, free text must
 *   contain letters, links must be real web addresses (LinkedIn a LinkedIn
 *   one), cities are a list of names, every text has a length ceiling, and a
 *   date obtained or started cannot be in the future (BUG-014/BUG-015).
 *   ⚠️ The length ceilings are technical, not approved — REQUIRES REVIEW.
 * Same sections, same attachment rules, same requiredness.
 *
 * Corrected IN PLACE before it was ever deployed (the `M46` precedent; the
 * delta ships as migration `M57`), for the same UAT re-test:
 * - «المدن المتاح فيها الحضور الشخصي» is a multi-select dropdown of the
 *   Kingdom's cities (BUG-005, `P-385`) — FAST's own city table, delivered
 *   2026-10-28 (`shared/content/fastCountriesAndCities.ts`), stored as
 *   `city-<FAST id>`. Every earlier version keeps its free text.
 * - «… أبرز البرامج التدريبية أو الورش أو الفعاليات …» is a multi-select
 *   dropdown of the Academy's PUBLISHED programmes, fetched from FAST when the
 *   form renders (`optionsSource: 'fast-programmes'`), plus «أخرى» with
 *   «البرامج أو الفعاليات (أخرى)» to name anything else — events included,
 *   until an events list exists (BUG-004, owner ruling 2026-10-28, `P-386`).
 *   A chosen programme is stored with its names (`fieldChoices.ts`), so the
 *   answer stays readable if FAST changes. With FAST unreachable, «أخرى» and
 *   its text still work — submission never waits on FAST.
 *
 * `dm-gap-01.2026-11-10` (this version) answers UAT round 1 of 2026-11
 * (lead-approved, migration `M60`):
 * - BUG-062: the workbook's footnote rows are no longer options. The
 *   extraction drops them at source (`tools/data/extract-reference-lists.py`)
 *   with their «*» markers, so «اسم الجامعة» loses `uni-517` and its «أخرى»
 *   (`uni-516`) opens «اسم الجامعة (أخرى)» to name it, as «التخصص» already does.
 *
 * - BUG-060 (owner ruling 2026-11-10): «التخصص العام» is a searchable dropdown
 *   over the «جميع التخصصات» list «التخصص» uses, with «أخرى» named in
 *   «التخصص العام (أخرى)». A draft's typed answer is carried over (P-381).
 * - BUG-066: the join request's documents (CV, both certificates, client
 *   referrals) are PDF only. A draft still holding a DOC/DOCX is asked to
 *   replace it, and the API refuses to submit it.
 * - BUG-069: «الفترات المفضلة» is a multi-select of صباحًا، ظهرًا، مساءً and
 *   «جميع الفترات المذكورة» (exclusive); «نهاية الأسبوع» is gone.
 *
 * Corrected IN PLACE before it was ever deployed (the `M46` precedent; the
 * delta ships as migration `M61`): «تاريخ الحصول على المؤهل» is no earlier
 * than 1950-01-01 (BUG-063 follow-up, owner ruling 2026-11-12, `P-402`).
 *
 * Every earlier version keeps exactly what it published.
 *
 * `TEMPORARY_TRANSLATION_REQUIRES_BUSINESS_REVIEW` marks option labels the
 * matrix gives in one language only; the other language is a working
 * translation.
 *
 * ## What the matrix leaves open — flagged, not resolved (REQUIRES REVIEW)
 *
 * - **ID routing**: one form field, several DB columns (national ID / iqama /
 *   passport / gulf ID) — «needs a routing mechanism based on the selected ID
 *   type».
 * - **Sector → Field/Domain cascade, nationality**: FAST exposes no list
 *   Expert Hub can call for a form (see
 *   `docs/specification/20_FAST_API_STUDY.md`) — the existing controls stay.
 *   ✅ Cities RESOLVED 2026-10-28: FAST's own city table (BUG-005).
 *   ✅ RESOLVED 2026-09-21 for specialization, university and certificate name:
 *   the owner's own lists arrived and now back those three dropdowns. Their
 *   codes (`spec-NNN` / `uni-NNN` / `cert-NNN`) are the list modules' own,
 *   pending real FAST lookup ids.
 * - **«عدد المشاركات الممكنة سنويًا»**: named without values — keeps its
 *   provisional list (business decision: unchanged until replaced).
 * - **Experience ranges** skip «2 to 3 years» and the training-day ranges do
 *   not meet — kept exactly as approved, BUSINESS_REVIEW_REQUIRED.
 * - **Profile picture, CV, client referrals** sit inside sections in the
 *   matrix; the form renders every file in its attachments step.
 * - **The 3-year qualification-date rule** is «suggested … needs confirmation»
 *   — not enforced.
 * - **Repeatable entries**: ✅ RESOLVED — the workbook's note («قد يكون المتقدم
 *   لديه عدة شهادات فلابد من وضع ذلك عند تصميم المنصة») is implemented by the
 *   `repeatable` sections below. No **maximum** entry count is approved, so
 *   none is declared.
 * - **⚠️ PROVISIONAL OPTION LISTS**: where no approved values exist
 *   (nationality, general specialization, ready-materials, engagements/year),
 *   the options below are placeholders marked on each field. The
 *   specializations / universities / certifications lists — «تم تسليمها
 *   للزميلة مي سابقًا» — arrived 2026-09-21 and are no longer provisional.
 * - **Multi-select option wording**: the workbook lists those options in
 *   English only; the Arabic option labels are working translations pending
 *   the approved Arabic wording. The option *codes* follow the English list.
 *
 * `email`/`phone` are deliberately **absent**: the workbook's field list does
 * not carry them (identity arrives via INT-01), and inventing rows the matrix
 * dropped would repeat the `bio` mistake this file's predecessor documents.
 *
 * File attachments (profile picture, CV, qualification certificate,
 * professional certificate) live in `attachments` below — the workbook marks
 * their formats/sizes as «still need to be defined», so the values reuse
 * J-01's **approved** attachment-validation table unchanged (1 MB ceilings).
 */

const ALL_SERVICES: readonly ApplicationService[] = [
  'trainer',
  'consultant',
  'content-developer',
  'question-writer',
];

/*
 * ── Input-type rules (`dm-gap-01.2026-10-28`, J-01/F1 AC-6, BUG-015) ──────
 * Every pattern is run by BOTH engines — the browser's `RegExp` and the API's
 * .NET `Regex` — so it uses `\uXXXX` escapes and plain classes only: no
 * `\p{…}`, no flags, no look-behind.
 *
 * ⚠️ The `maxLength` ceilings are technical (a name, a title, a link, a
 * paragraph); no approved length exists for any of them. REQUIRES REVIEW.
 */

/** Arabic letters with their diacritics and tatweel, plus the extended letters (پ چ گ ی). */
const ARABIC_LETTERS = '\\u0621-\\u0652\\u0640\\u0671-\\u06D3';
/** Any letter a name or a title is written with, in either language. */
const ANY_LETTER = `[A-Za-z${ARABIC_LETTERS}]`;

/** «الاسم … (بالعربية)» — Arabic letters, words joined by a space or a hyphen. */
const ARABIC_NAME_VALIDATION: ApplicationFieldSchema['validation'] = {
  maxLength: 50,
  pattern: `^[${ARABIC_LETTERS}]+(?:[ -]+[${ARABIC_LETTERS}]+)*$`,
  patternMessageAr: 'اكتب الاسم بحروف عربية فقط، دون أرقام أو رموز.',
  patternMessageEn: 'Write the name in Arabic letters only, without digits or symbols.',
};

/** «الاسم … (بالإنجليزية)» — Latin letters; words joined by spaces, hyphens, apostrophes or dots. */
const ENGLISH_NAME_VALIDATION: ApplicationFieldSchema['validation'] = {
  maxLength: 50,
  pattern: "^[A-Za-z]+(?:[ '.-]+[A-Za-z]+)*\\.?$",
  patternMessageAr: 'اكتب الاسم بحروف إنجليزية فقط، دون أرقام أو رموز.',
  patternMessageEn: 'Write the name in English letters only, without digits or symbols.',
};

/** Free text that names something: at least one letter, never digits or symbols alone. */
const textValidation = (maxLength: number): ApplicationFieldSchema['validation'] => ({
  maxLength,
  pattern: ANY_LETTER,
  patternMessageAr: 'يجب أن يحتوي النص على حروف، لا أرقام أو رموز فقط.',
  patternMessageEn: 'The text must contain letters, not only digits or symbols.',
});

/**
 * Shared URL shape for the workbook's `Text (URL)` fields: a scheme, then a
 * host with at least one dot — `https://x` passed until 2026-10-28.
 */
const URL_VALIDATION: ApplicationFieldSchema['validation'] = {
  maxLength: 500,
  pattern: '^https?://[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)+(?::[0-9]{1,5})?(?:[/?#]\\S*)?$',
  patternMessageAr: 'أدخل رابطًا صحيحًا يبدأ بـ http:// أو https://، مثل https://example.com',
  patternMessageEn:
    'Enter a valid link starting with http:// or https://, e.g. https://example.com',
};

/** «حساب LinkedIn» — a LinkedIn address, not any link. */
const LINKEDIN_VALIDATION: ApplicationFieldSchema['validation'] = {
  maxLength: 500,
  pattern: '^https?://(?:[A-Za-z0-9-]+\\.)?[Ll][Ii][Nn][Kk][Ee][Dd][Ii][Nn]\\.[Cc][Oo][Mm]/\\S+$',
  patternMessageAr: 'أدخل رابط حسابك في LinkedIn، مثل https://www.linkedin.com/in/name',
  patternMessageEn: 'Enter your LinkedIn profile link, e.g. https://www.linkedin.com/in/name',
};

/**
 * «المدن المتاح فيها الحضور الشخصي» — the Kingdom's cities from FAST's own
 * table (BUG-005), in FAST's order. Value `city-<FAST city id>`.
 */
const SAUDI_CITY_OPTIONS: readonly ApplicationFieldOption[] = FAST_CITIES.filter(
  (city) => city.countryId === SAUDI_ARABIA_COUNTRY_ID
).map(({ value, labelAr, labelEn }) => ({ value, labelAr, labelEn }));

/** «أخرى» among the Academy's programmes — events and anything else (BUG-004). */
export const OTHER_PROGRAMME_OPTION: ApplicationFieldOption = {
  value: 'other',
  labelAr: 'أخرى',
  labelEn: 'Other',
};

/**
 * BUG-066 — «طلب الانضمام يقبل DOC و DOCX»: the join request's documents are
 * PDF only (lead-approved 2026-11-10). The service request keeps its own rules.
 */
const PDF_ONLY: readonly string[] = ['pdf'];

/** A date that has already happened — obtained, or started (AC-6, BUG-014). */
const PAST_DATE_VALIDATION: ApplicationFieldSchema['validation'] = { maxDate: 'today' };

/**
 * BUG-063 (owner ruling 2026-11-12) — «تاريخ الحصول على المؤهل» has an
 * earliest year as well. 1950 is the lead's working floor: older than any
 * applicant's qualification, and recorded in `P-402` for the owner to change.
 */
const QUALIFICATION_DATE_VALIDATION: ApplicationFieldSchema['validation'] = {
  minDate: '1950-01-01',
  maxDate: 'today',
};

/**
 * The reference lists carry scoring columns (`relevant` on specializations and
 * certifications, `isGlobal` on certifications). They are **dropped here on
 * purpose**: they belong to the Evaluation Matrix, which is the backend's, and
 * a weight that reaches the browser is a weight an applicant can read.
 */
const asOptions = (
  list: readonly { value: string; labelAr: string; labelEn: string }[]
): readonly ApplicationFieldOption[] =>
  list.map(({ value, labelAr, labelEn }) => ({ value, labelAr, labelEn }));

/**
 * «الخبرة … بالسنوات» — one option set, three fields (training / consulting /
 * content-and-questions). The four codes and labels are the approved weight
 * table's own; the services differ, the buckets do not.
 */
const EXPERIENCE_YEAR_OPTIONS: readonly ApplicationFieldOption[] = [
  { value: 'less-than-2', labelAr: 'أقل من سنتين', labelEn: 'Less than 2 years' },
  { value: '3-5', labelAr: '3–5 سنوات', labelEn: '3–5 years' },
  { value: '6-10', labelAr: '6–10 سنوات', labelEn: '6–10 years' },
  { value: 'more-than-10', labelAr: 'أكثر من 10 سنوات', labelEn: 'More than 10 years' },
];

/** «أخرى» in «المجال» — not one of the master list's `dom-###` codes. */
export const OTHER_DOMAIN_OPTION: ApplicationFieldOption = {
  value: 'other',
  labelAr: 'أخرى',
  labelEn: 'Other',
};

/** «أخرى» in «التخصص» — the owner's own list already carries it as `spec-024`. */
export const OTHER_SPECIALIZATION_VALUE = 'spec-024';

/**
 * «التخصص»'s options. Since `dm-gap-01.2026-11-10` the master list itself no
 * longer carries the workbook's footnote row or «أخرى*»'s asterisk — the
 * extraction drops them at source (BUG-062) — so it is used as it is. Every
 * earlier version keeps the list it published, in its own seed.
 */
const SPECIALIZATION_OPTIONS: readonly ApplicationFieldOption[] = asOptions(
  ACADEMIC_SPECIALIZATION_OPTIONS
);

/**
 * «أخرى» in «اسم الجامعة» — the owner's own list carries it as `uni-516`; its
 * footnote («**عند اختياراخرى تتيح للخبيرأوالمدرب كتابة التخصص», once
 * `uni-517`) asks for exactly what «اسم الجامعة (أخرى)» does (BUG-062).
 */
export const OTHER_UNIVERSITY_VALUE = 'uni-516';

/** «أخرى» in «اسم الشهادة» — not one of the master list's `cert-###` codes. */
export const OTHER_CERTIFICATE_OPTION: ApplicationFieldOption = {
  value: 'other',
  labelAr: 'أخرى',
  labelEn: 'Other',
};

const YES_NO_OPTIONS: readonly ApplicationFieldOption[] = [
  { value: 'yes', labelAr: 'نعم', labelEn: 'Yes' },
  { value: 'no', labelAr: 'لا', labelEn: 'No' },
];

export const APPLICATION_FORM_SCHEMA: ApplicationFormSchemaDto = {
  version: 'dm-gap-01.2026-11-10',
  // Speaker intentionally absent (`BR-0113`) — and the workbook's own `*`
  // legend confirms the form is for the four contractual services. The
  // workbook's «الخدمة | Service Type» row IS the service-selection step the
  // page already opens with; it is not duplicated as a schema field.
  selectableServices: ['trainer', 'consultant', 'content-developer', 'question-writer'],
  sections: [
    { id: 'personal', titleAr: 'المعلومات الأساسية', titleEn: 'Basic information', order: 1 },
    {
      // Repeatable, ≥1 entry (PM, 2026-09-18): «an applicant may add multiple
      // qualifications; at least one entry is required, and every field inside
      // an entry is mandatory».
      id: 'education',
      titleAr: 'المؤهلات العلمية',
      titleEn: 'Educational qualifications',
      order: 2,
      repeatable: {
        minEntries: 1,
        addLabelAr: '+ إضافة مؤهل',
        addLabelEn: '+ Add qualification',
        entryLabelAr: 'المؤهل',
        entryLabelEn: 'Qualification',
      },
    },
    {
      // Repeatable and entirely OPTIONAL (PM, 2026-09-18): «an applicant may
      // have zero professional certifications» — hence `minEntries: 0` and
      // `requiredFor: []` on every field of the section, for all 4 services.
      id: 'certifications',
      titleAr: 'الشهادات المهنية',
      titleEn: 'Professional certifications',
      order: 3,
      repeatable: {
        minEntries: 0,
        addLabelAr: '+ إضافة شهادة',
        addLabelEn: '+ Add certificate',
        entryLabelAr: 'الشهادة',
        entryLabelEn: 'Certificate',
      },
    },
    {
      // Repeatable, ≥1 entry (PM, 2026-09-18): «multiple past roles».
      id: 'experience',
      titleAr: 'الخبرة العملية',
      titleEn: 'Practical experience',
      order: 4,
      repeatable: {
        minEntries: 1,
        addLabelAr: '+ إضافة خبرة',
        addLabelEn: '+ Add experience',
        entryLabelAr: 'الخبرة',
        entryLabelEn: 'Experience',
      },
    },
    {
      id: 'training-content',
      titleAr: 'الخبرة التدريبية والمحتوى',
      titleEn: 'Training experience & content',
      order: 5,
    },
    {
      id: 'availability',
      titleAr: 'الجاهزية والإتاحة',
      titleEn: 'Availability & readiness',
      order: 6,
    },
  ],
  fields: [
    /* ── 1 · Basic Information ──────────────────────────────────────────
     * Names/ID/DOB/nationality/gender map to FAST base-profile tables in the
     * workbook (`dbo.AspNetUsers` / `profile.UserProfile`), so they carry
     * `sso-profile` ownership: entered here at application time, but
     * change-request-only later on the profile (`BR-0404`, P-134/P-135). */
    {
      id: 'firstNameAr',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'الاسم الأول (بالعربية)',
      labelEn: 'First name (Arabic)',
      requiredFor: ALL_SERVICES,
      validation: ARABIC_NAME_VALIDATION,
      ownership: 'sso-profile',
      order: 1,
    },
    {
      id: 'middleNameAr',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'الاسم الثاني (بالعربية)',
      labelEn: 'Middle name (Arabic)',
      requiredFor: ALL_SERVICES,
      validation: ARABIC_NAME_VALIDATION,
      ownership: 'sso-profile',
      order: 2,
    },
    {
      id: 'thirdNameAr',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'الاسم الثالث (بالعربية)',
      labelEn: 'Third name (Arabic)',
      requiredFor: ALL_SERVICES,
      validation: ARABIC_NAME_VALIDATION,
      ownership: 'sso-profile',
      order: 3,
    },
    {
      id: 'lastNameAr',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'الاسم الأخير (بالعربية)',
      labelEn: 'Last name (Arabic)',
      requiredFor: ALL_SERVICES,
      validation: ARABIC_NAME_VALIDATION,
      ownership: 'sso-profile',
      order: 4,
    },
    {
      id: 'firstNameEn',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'الاسم الأول (بالإنجليزية)',
      labelEn: 'First name (English)',
      requiredFor: ALL_SERVICES,
      validation: ENGLISH_NAME_VALIDATION,
      ownership: 'sso-profile',
      order: 5,
    },
    {
      id: 'middleNameEn',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'الاسم الثاني (بالإنجليزية)',
      labelEn: 'Middle name (English)',
      requiredFor: ALL_SERVICES,
      validation: ENGLISH_NAME_VALIDATION,
      ownership: 'sso-profile',
      order: 6,
    },
    {
      id: 'thirdNameEn',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'الاسم الثالث (بالإنجليزية)',
      labelEn: 'Third name (English)',
      requiredFor: ALL_SERVICES,
      validation: ENGLISH_NAME_VALIDATION,
      ownership: 'sso-profile',
      order: 7,
    },
    {
      id: 'lastNameEn',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'الاسم الأخير (بالإنجليزية)',
      labelEn: 'Last name (English)',
      requiredFor: ALL_SERVICES,
      validation: ENGLISH_NAME_VALIDATION,
      ownership: 'sso-profile',
      order: 8,
    },
    {
      // ⚠️ One form field, several DB columns (IdNumber / ResidencyNumber /
      // PassportNumber / GulfIdNumber) — the workbook says the ID-type routing
      // mechanism «needs a defined mechanism». One field, as the form shows;
      // the routing stays an open backend question, not a client guess.
      id: 'idNumber',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'رقم الهوية الوطنية / هوية مقيم / جواز السفر',
      labelEn: 'National ID / Iqama / passport number',
      requiredFor: ALL_SERVICES,
      ownership: 'sso-profile',
      // The API's rule, mirrored so the mock rejects what the API rejects.
      validation: {
        maxLength: 20,
        pattern: '^(?:[12][0-9]{9}|[A-Za-z][A-Za-z0-9]{5,19})$',
        patternMessageAr:
          'أدخل رقم هوية أو إقامة من 10 أرقام يبدأ بـ 1 أو 2، أو رقم جواز سفر صحيحًا.',
        patternMessageEn:
          'Enter a 10-digit National ID or Iqama starting with 1 or 2, or a valid passport number.',
      },
      order: 9,
    },
    {
      id: 'dateOfBirth',
      type: 'date',
      sectionId: 'personal',
      labelAr: 'تاريخ الميلاد',
      labelEn: 'Date of birth',
      requiredFor: ALL_SERVICES,
      ownership: 'sso-profile',
      validation: { maxDate: 'today' },
      order: 10,
    },
    {
      id: 'nationality',
      type: 'select',
      sectionId: 'personal',
      labelAr: 'الجنسية',
      labelEn: 'Nationality',
      requiredFor: ALL_SERVICES,
      // ⚠️ PROVISIONAL — the workbook names a dropdown but supplies no country
      // list; replaced by the approved lookup when it arrives.
      options: [
        { value: 'sa', labelAr: 'السعودية', labelEn: 'Saudi Arabia' },
        { value: 'gcc', labelAr: 'دول مجلس التعاون', labelEn: 'GCC countries' },
        { value: 'other', labelAr: 'أخرى', labelEn: 'Other' },
      ],
      ownership: 'sso-profile',
      order: 11,
    },
    {
      id: 'gender',
      type: 'select',
      sectionId: 'personal',
      labelAr: 'الجنس',
      labelEn: 'Gender',
      requiredFor: ALL_SERVICES,
      options: [
        { value: 'male', labelAr: 'ذكر', labelEn: 'Male' },
        { value: 'female', labelAr: 'أنثى', labelEn: 'Female' },
      ],
      ownership: 'sso-profile',
      order: 12,
    },
    {
      // «القطاع» — Form 1 #15, mandatory for all four services (PM, 2026-09-18).
      // The four sectors: owner's ruling, 2026-10-07 (`P-342`). Notion names
      // FAST's `cmpt.Sector` and a Sector → «المجال» cascade; no sector-to-domain
      // mapping exists yet, so «المجال» is not filtered by it — REQUIRES REVIEW.
      id: 'sector',
      type: 'select',
      sectionId: 'personal',
      labelAr: 'القطاع',
      labelEn: 'Sector',
      requiredFor: ALL_SERVICES,
      options: [
        { value: 'finance', labelAr: 'التمويل', labelEn: 'Finance' },
        { value: 'insurance', labelAr: 'التأمين', labelEn: 'Insurance' },
        { value: 'banking', labelAr: 'البنوك', labelEn: 'Banking' },
        { value: 'capital-market', labelAr: 'الأوراق المالية', labelEn: 'Capital market' },
      ],
      ownership: 'expert-hub',
      order: 12.5,
    },
    {
      /*
       * «المجال» — the applicant's general field, and the source of
       * Evaluation-Matrix criterion #3. Options: the owner-supplied
       * «مجال التخصص» list, MINUS the 13 values the business classified as
       * master-data problems (tools, certifications, methodologies,
       * programmes, service types, a catch-all) on 2026-09-28.
       *
       * ⚠️ Nothing is removed from the master list. Every earlier schema
       * version keeps its own frozen copy of all 147, so an application that
       * selected one of them stays readable forever — only NEW applications
       * stop being offered them. Related open item: `Q16`.
       */
      id: 'domain',
      type: 'select',
      sectionId: 'personal',
      labelAr: 'المجال',
      labelEn: 'Field / domain',
      helpAr: 'المجال العام للمتقدم (مالية، تدريب، تقنية...).',
      helpEn: 'The applicant’s general field (finance, training, technical…).',
      requiredFor: ALL_SERVICES,
      // «أخرى» (2026-10-07): a domain outside the approved list. Criterion #3
      // scores it 0 — «ليست ذو صلة اي مجال يضاف كـ"أخرى"».
      options: [...activeDomains(SPECIALIZATION_DOMAIN_OPTIONS), OTHER_DOMAIN_OPTION],
      ownership: 'expert-hub',
      order: 13,
    },
    {
      id: 'domainOther',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'المجال (أخرى)',
      labelEn: 'Field / domain (other)',
      helpAr: 'اكتب مجالك إن لم يكن في القائمة.',
      helpEn: 'Name your field if it is not in the list.',
      requiredFor: ALL_SERVICES,
      dependsOn: { fieldId: 'domain', equals: OTHER_DOMAIN_OPTION.value },
      validation: textValidation(200),
      ownership: 'expert-hub',
      order: 13.1,
    },
    {
      id: 'linkedin',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'حساب LinkedIn',
      labelEn: 'LinkedIn profile',
      requiredFor: [],
      validation: LINKEDIN_VALIDATION,
      ownership: 'expert-hub',
      order: 14,
    },
    {
      id: 'personalWebsite',
      type: 'text',
      sectionId: 'personal',
      labelAr: 'الموقع الشخصي',
      labelEn: 'Personal website',
      requiredFor: [],
      validation: URL_VALIDATION,
      ownership: 'expert-hub',
      order: 15,
    },

    /* ── 2 · Educational Qualifications ─────────────────────────────────── */
    {
      id: 'qualificationType',
      type: 'select',
      sectionId: 'education',
      labelAr: 'المؤهل',
      labelEn: 'Qualification',
      requiredFor: ALL_SERVICES,
      // The matrix's four values (English wording); codes unchanged.
      options: [
        { value: 'diploma', labelAr: 'دبلوم', labelEn: 'Diploma' },
        { value: 'bachelor', labelAr: 'بكالوريوس', labelEn: 'Bachelor' },
        { value: 'master', labelAr: 'ماجستير', labelEn: 'Master' },
        { value: 'doctorate', labelAr: 'دكتوراه', labelEn: 'PhD' },
      ],
      ownership: 'expert-hub',
      order: 1,
    },
    {
      // BUG-060 (owner ruling 2026-11-10): «التخصص العام» is a dropdown over
      // the SAME «جميع التخصصات» list «التخصص» uses, «أخرى» included, named in
      // «التخصص العام (أخرى)». Searchable (a long list, BUG-067). Free text
      // from 2026-09-16 until this version; a draft's typed answer is carried
      // over (P-381): an exact option name becomes that option, anything else
      // becomes «أخرى» with the text kept in `generalSpecializationOther`.
      id: 'generalSpecialization',
      type: 'select',
      sectionId: 'education',
      labelAr: 'التخصص العام',
      labelEn: 'General specialization',
      requiredFor: ALL_SERVICES,
      options: SPECIALIZATION_OPTIONS,
      ownership: 'expert-hub',
      order: 2,
    },
    {
      // BUG-060 — «أخرى» named. Shown, and then mandatory, only for `spec-024`.
      id: 'generalSpecializationOther',
      type: 'text',
      sectionId: 'education',
      labelAr: 'التخصص العام (أخرى)',
      labelEn: 'General specialization (other)',
      helpAr: 'اكتب تخصصك العام إن لم يكن في القائمة.',
      helpEn: 'Name your general specialization if it is not in the list.',
      requiredFor: ALL_SERVICES,
      dependsOn: { fieldId: 'generalSpecialization', equals: OTHER_SPECIALIZATION_VALUE },
      validation: textValidation(200),
      ownership: 'expert-hub',
      order: 2.1,
    },
    {
      // The owner's «جميع التخصصات» list, delivered 2026-09-21 — this closes
      // the predecessor's «has not reached this repository» note. The list's
      // own «مدى الصلة» column is NOT carried: the frontend collects, it
      // never scores.
      id: 'specializationDetail',
      type: 'select',
      sectionId: 'education',
      labelAr: 'التخصص',
      labelEn: 'Specialization',
      requiredFor: ALL_SERVICES,
      // BUG-006 re-test: without the footnote row and «أخرى*»'s asterisk.
      options: SPECIALIZATION_OPTIONS,
      ownership: 'expert-hub',
      order: 3,
    },
    {
      // BUG-006 — «أخرى» named, not just flagged. Shown only for `spec-024`.
      id: 'specializationOther',
      type: 'text',
      sectionId: 'education',
      labelAr: 'التخصص (أخرى)',
      labelEn: 'Specialization (other)',
      helpAr: 'اكتب تخصصك إن لم يكن في القائمة.',
      helpEn: 'Name your specialization if it is not in the list.',
      requiredFor: ALL_SERVICES,
      dependsOn: { fieldId: 'specializationDetail', equals: OTHER_SPECIALIZATION_VALUE },
      validation: textValidation(200),
      ownership: 'expert-hub',
      order: 3.1,
    },
    {
      // The owner's «جميع الجامعات» list, delivered 2026-09-21 (517 entries).
      id: 'universityName',
      type: 'select',
      sectionId: 'education',
      labelAr: 'اسم الجامعة',
      labelEn: 'University name',
      requiredFor: ALL_SERVICES,
      // BUG-062 — without the workbook's footnote row since 2026-11-10.
      options: asOptions(UNIVERSITY_OPTIONS),
      ownership: 'expert-hub',
      order: 4,
    },
    {
      // BUG-062 — «أخرى» named, as the list's own footnote asks. Shown, and
      // then mandatory, only for `uni-516`.
      id: 'universityNameOther',
      type: 'text',
      sectionId: 'education',
      labelAr: 'اسم الجامعة (أخرى)',
      labelEn: 'University name (other)',
      helpAr: 'اكتب اسم جامعتك إن لم تكن في القائمة.',
      helpEn: 'Name your university if it is not in the list.',
      requiredFor: ALL_SERVICES,
      dependsOn: { fieldId: 'universityName', equals: OTHER_UNIVERSITY_VALUE },
      validation: textValidation(200),
      ownership: 'expert-hub',
      order: 4.1,
    },
    {
      // ⚠️ The «at least 3 years old» rule from the earlier reference form is
      // marked «needs confirmation» in the workbook — NOT enforced here.
      id: 'qualificationDate',
      type: 'date',
      sectionId: 'education',
      labelAr: 'تاريخ الحصول على المؤهل',
      labelEn: 'Date obtained',
      requiredFor: ALL_SERVICES,
      validation: QUALIFICATION_DATE_VALIDATION,
      ownership: 'expert-hub',
      order: 5,
    },

    /* ── 3 · Professional Certifications ────────────────────────────────
     * REPEATABLE and entirely OPTIONAL for all four services (PM, 2026-09-18:
     * «an applicant may have zero professional certifications»). Every field
     * below therefore carries `requiredFor: []` — the section as a whole is
     * what became optional, not one row of it. */
    {
      // The classified certification master list, delivered 2026-09-21 (228
      // entries). Its `relevant` / `isGlobal` columns are NOT carried: the
      // Evaluation Matrix reads them server-side, the form only collects.
      id: 'certificateName',
      type: 'select',
      sectionId: 'certifications',
      labelAr: 'اسم الشهادة',
      labelEn: 'Certificate name',
      requiredFor: [],
      // BUG-007 — «أخرى» for a certificate outside the master list.
      options: [...asOptions(PROFESSIONAL_CERTIFICATION_OPTIONS), OTHER_CERTIFICATE_OPTION],
      ownership: 'expert-hub',
      order: 1,
    },
    {
      // Shown only for «أخرى», and then it must be named — the section stays
      // optional; a certificate the applicant DOES claim is identified.
      id: 'certificateNameOther',
      type: 'text',
      sectionId: 'certifications',
      labelAr: 'اسم الشهادة (أخرى)',
      labelEn: 'Certificate name (other)',
      requiredFor: ALL_SERVICES,
      dependsOn: { fieldId: 'certificateName', equals: OTHER_CERTIFICATE_OPTION.value },
      validation: textValidation(200),
      ownership: 'expert-hub',
      order: 1.1,
    },
    {
      id: 'issuingInstitution',
      type: 'text',
      sectionId: 'certifications',
      labelAr: 'الجهة المانحة',
      labelEn: 'Issuing institution',
      requiredFor: [],
      validation: textValidation(200),
      ownership: 'expert-hub',
      order: 2,
    },
    {
      id: 'certificateDate',
      type: 'date',
      sectionId: 'certifications',
      labelAr: 'تاريخ الحصول',
      labelEn: 'Date obtained',
      requiredFor: [],
      validation: PAST_DATE_VALIDATION,
      ownership: 'expert-hub',
      order: 3,
    },
    {
      id: 'certificateAttachmentName',
      type: 'text',
      sectionId: 'certifications',
      labelAr: 'اسم المرفق',
      labelEn: 'Attachment name',
      requiredFor: [],
      validation: textValidation(200),
      ownership: 'expert-hub',
      order: 4,
    },

    /* ── 4 · Practical Experience ─────────────────────────────────────── */
    {
      id: 'jobTitle',
      type: 'text',
      sectionId: 'experience',
      labelAr: 'المسمى الوظيفي',
      labelEn: 'Job title',
      requiredFor: ALL_SERVICES,
      validation: textValidation(200),
      ownership: 'expert-hub',
      order: 1,
    },
    {
      id: 'organization',
      type: 'text',
      sectionId: 'experience',
      labelAr: 'جهة العمل',
      labelEn: 'Organization name',
      requiredFor: ALL_SERVICES,
      validation: textValidation(200),
      ownership: 'expert-hub',
      order: 2,
    },
    {
      id: 'currentlyEmployed',
      type: 'checkbox',
      sectionId: 'experience',
      labelAr: 'أنا أعمل حاليًا في هذا المنصب',
      labelEn: 'I currently work in this position',
      requiredFor: [],
      ownership: 'expert-hub',
      order: 3,
    },
    {
      id: 'partTimeRole',
      type: 'checkbox',
      sectionId: 'experience',
      labelAr: 'هل العمل بدوام جزئي؟',
      labelEn: 'Is this a part-time role?',
      requiredFor: [],
      ownership: 'expert-hub',
      order: 4,
    },
    {
      id: 'experienceStartDate',
      type: 'date',
      sectionId: 'experience',
      labelAr: 'تاريخ البدء',
      labelEn: 'Start date',
      requiredFor: ALL_SERVICES,
      validation: PAST_DATE_VALIDATION,
      ownership: 'expert-hub',
      order: 5,
    },
    {
      id: 'responsibilities',
      type: 'textarea',
      sectionId: 'experience',
      labelAr: 'المسؤوليات',
      labelEn: 'Responsibilities',
      helpAr: 'أدخل كل مسؤولية في سطر مستقل.',
      helpEn: 'Enter each item on a new line.',
      requiredFor: ALL_SERVICES,
      validation: textValidation(2000),
      ownership: 'expert-hub',
      order: 6,
    },
    {
      // Confirmed rule: shown only while «أنا أعمل حاليًا في هذا المنصب» is off,
      // and then mandatory, never before the start (RUN-019, BUG-014/015).
      id: 'experienceEndDate',
      type: 'date',
      sectionId: 'experience',
      labelAr: 'تاريخ الانتهاء',
      labelEn: 'End date',
      requiredFor: ALL_SERVICES,
      dependsOn: { fieldId: 'currentlyEmployed', notEquals: true },
      validation: { notBefore: 'experienceStartDate' },
      ownership: 'expert-hub',
      order: 7,
    },
    {
      // Option set REPLACED 2026-09-19 to match the Evaluation Matrix
      // (Notion, Form 4 #8). ⚠️ The buckets are the workbook's own and they
      // skip 10→11 — «5 to 10» is followed by «11 to 15», so a 10.5-year
      // career falls between two buckets. Kept verbatim rather than rounded
      // into something nobody approved: BUSINESS_REVIEW_REQUIRED.
      id: 'yearsOfExperience',
      type: 'select',
      sectionId: 'experience',
      labelAr: 'عدد سنوات الخبرة',
      labelEn: 'Years of experience',
      // RUN-019 (`dm-gap-01.2026-10-19`): mandatory while «أعمل حاليًا» is
      // off, optional while it is on — visible either way.
      requiredFor: ALL_SERVICES,
      requiredWhen: { fieldId: 'currentlyEmployed', notEquals: true },
      options: [
        { value: '1-5', labelAr: 'من 1 إلى 5 سنوات', labelEn: '1 to 5 years' },
        { value: '5-10', labelAr: 'من 5 إلى 10 سنوات', labelEn: '5 to 10 years' },
        { value: '11-15', labelAr: 'من 11 إلى 15 سنة', labelEn: '11 to 15 years' },
        { value: '16-plus', labelAr: '16 سنة فأكثر', labelEn: '16+ years' },
      ],
      ownership: 'expert-hub',
      order: 8,
    },

    /* ── 5 · Training Experience & Content ──────────────────────────────
     * The workbook marks the two multi-selects «Mandatory (assumed)» — kept
     * required, with the assumption recorded here rather than silently. Their
     * Arabic option labels are working translations of the matrix's
     * English-only option lists (TEMPORARY_TRANSLATION_REQUIRES_BUSINESS_REVIEW). */
    {
      id: 'participationTypes',
      type: 'multi-select',
      sectionId: 'training-content',
      labelAr: 'أنواع المشاركات السابقة',
      labelEn: 'Previous participation types',
      helpAr: 'اختر كل ما ينطبق.',
      helpEn: 'Select all that apply.',
      requiredFor: ALL_SERVICES,
      options: [
        {
          value: 'official-programs',
          labelAr: 'برامج تدريبية رسمية',
          labelEn: 'Official training programs',
        },
        { value: 'workshops', labelAr: 'ورش عمل متخصصة', labelEn: 'Specialized workshops' },
        { value: 'academic-lectures', labelAr: 'محاضرات أكاديمية', labelEn: 'Academic lectures' },
        {
          value: 'conferences',
          labelAr: 'مؤتمرات وملتقيات مهنية',
          labelEn: 'Conferences & professional forums',
        },
        { value: 'panels', labelAr: 'حلقات نقاش', labelEn: 'Panel discussions' },
        {
          value: 'mentoring',
          labelAr: 'إرشاد وتوجيه فردي',
          labelEn: 'Individual mentoring/coaching',
        },
        {
          value: 'writing-research',
          labelAr: 'كتابة متخصصة ونشر أوراق بحثية',
          labelEn: 'Specialized writing & research paper publishing',
        },
        {
          value: 'digital-content',
          labelAr: 'محتوى رقمي / بودكاست / يوتيوب',
          labelEn: 'Digital content / podcast / YouTube',
        },
      ],
      ownership: 'expert-hub',
      order: 1,
    },
    {
      id: 'audiences',
      type: 'multi-select',
      sectionId: 'training-content',
      labelAr: 'الفئات التي يمكنك مخاطبتها بفعالية',
      labelEn: 'Audiences you can effectively address',
      helpAr: 'اختر كل ما ينطبق.',
      helpEn: 'Select all that apply.',
      requiredFor: ALL_SERVICES,
      options: [
        { value: 'university-students', labelAr: 'طلاب الجامعات', labelEn: 'University students' },
        { value: 'new-graduates', labelAr: 'الخريجون الجدد', labelEn: 'New graduates' },
        {
          value: 'mid-career',
          labelAr: 'المهنيون في منتصف المسار',
          labelEn: 'Mid-career professionals',
        },
        {
          value: 'executives',
          labelAr: 'القيادات التنفيذية والعليا',
          labelEn: 'Executive & senior leadership',
        },
        { value: 'general-public', labelAr: 'عموم الجمهور', labelEn: 'General public' },
      ],
      ownership: 'expert-hub',
      order: 2,
    },
    {
      // «اللغة». The id is the one matching already reads (`AssignmentEndpoints`),
      // and the codes are the centre request's language codes, so the two meet.
      // Arabic option labels: the approved Assignment Matrix's wording for the
      // same `lookup.Language` values («عربي، إنجليزي»); English: this matrix's
      // own «Arabic, English». Codes unchanged. Optional — REQUIRES REVIEW.
      id: 'trainingLanguages',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'اللغة',
      labelEn: 'Language',
      // «ثنائي اللغة» added 2026-09-21: «Application Fields by Service» lists
      // Arabic / English / Bilingual, and the Evaluation Matrix scores
      // «ثنائي اللغة» at 0.02 — a value the form could not previously produce.
      requiredFor: [],
      options: [
        { value: 'ar', labelAr: 'عربي', labelEn: 'Arabic' },
        { value: 'en', labelAr: 'إنجليزي', labelEn: 'English' },
        { value: 'bilingual', labelAr: 'ثنائي اللغة', labelEn: 'Bilingual' },
      ],
      ownership: 'expert-hub',
      order: 3,
    },
    {
      // Business decision (2026-09-16): Yes / No. Mandatory for the Trainer
      // since 2026-10-07 (Notion «Application Fields by Service»).
      id: 'hasTrainedBefore',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'هل سبق لك التدريب أو التحدث في فعاليات؟',
      labelEn: 'Have you previously trained or spoken at events?',
      requiredFor: ['trainer'],
      options: [
        { value: 'yes', labelAr: 'نعم', labelEn: 'Yes' },
        { value: 'no', labelAr: 'لا', labelEn: 'No' },
      ],
      ownership: 'expert-hub',
      order: 4,
    },
    {
      // Shown only for «نعم». The same one-item-per-line text the form already
      // uses for «المسؤوليات», the closest existing experience structure.
      // Label wording: business decision of 2026-09-16 (final). Optional.
      id: 'trainedBeforeDetails',
      type: 'textarea',
      sectionId: 'training-content',
      labelAr: 'تفاصيل الخبرات السابقة في التدريب أو التحدث في الفعاليات',
      labelEn: 'Previous training or speaking experience details',
      helpAr: 'أدخل كل تجربة في سطر مستقل.',
      helpEn: 'Enter each item on a new line.',
      requiredFor: [],
      dependsOn: { fieldId: 'hasTrainedBefore', equals: 'yes' },
      validation: textValidation(2000),
      ownership: 'expert-hub',
      order: 5,
    },
    {
      // Training materials — Notion's «Application Fields by Service» excludes
      // Consultant only; a consultant answers `readyConsultingMaterials`
      // instead. `requiredFor` unchanged (all four): a service that cannot see
      // the field is never blocked by it.
      id: 'hasReadyMaterials',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'هل لديك مواد أو حقائب تدريبية جاهزة؟',
      labelEn: 'Do you have ready-made training materials or kits?',
      requiredFor: ALL_SERVICES,
      visibleFor: ['trainer', 'content-developer', 'question-writer'],
      // ⚠️ PROVISIONAL — dropdown named without values in the workbook.
      options: YES_NO_OPTIONS,
      ownership: 'expert-hub',
      order: 6,
    },
    {
      id: 'preferredDeliveryMode',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'نمط التقديم المفضل لديك',
      labelEn: 'Your preferred delivery mode',
      // Trainer-only, and the two lists must AGREE. It was `ALL_SERVICES` while
      // `visibleFor` was already `['trainer']` — inert, because both validators
      // skip a hidden field, but it declared that a consultant must answer a
      // question they never see. Business decision, 2026-09-29.
      requiredFor: ['trainer'],
      // The matrix's two values, in its order. TEMPORARY_TRANSLATION_REQUIRES_BUSINESS_REVIEW
      // — English option labels. The 3rd option «حضوري وعن بعد» was added
      // 2026-09-19 and resolves EVAL-GAP-08; Notion scopes the whole field to
      // the Training service.
      options: [
        { value: 'online', labelAr: 'عن بعد', labelEn: 'Online' },
        { value: 'onsite', labelAr: 'حضوري', labelEn: 'On-site' },
        { value: 'blended', labelAr: 'حضوري وعن بعد', labelEn: 'On-site and online' },
      ],
      visibleFor: ['trainer'],
      ownership: 'expert-hub',
      order: 7,
    },
    {
      id: 'portfolioLinks',
      type: 'text',
      sectionId: 'training-content',
      labelAr: 'روابط نماذج الأعمال أو مقاطع تقديمية',
      labelEn: 'Portfolio / sample work links',
      helpAr: 'رابط لفيديو تعريفي أو ملف عرض أو حلقة بودكاست أو أي نموذج من أعمالك.',
      helpEn:
        'A link to an intro video, presentation, podcast episode, or any sample of your work.',
      requiredFor: [],
      validation: URL_VALIDATION,
      ownership: 'expert-hub',
      order: 8,
    },
    /*
     * The four dropdowns below are new in this version. All optional —
     * REQUIRES REVIEW. TEMPORARY_TRANSLATION_REQUIRES_BUSINESS_REVIEW — their
     * Arabic option labels (the matrix gives English values).
     * «هل سبق لك التدريب أو التحدث في فعاليات؟» is absent: no values given.
     */
    /*
     * «سنوات الخبرة» split per service (2026-09-19/2026-09-21). One catch-all
     * range — «التدريب أو تطوير المحتوى أو الاستشارات» — could not be scored,
     * because the Evaluation Matrix weighs the years **of the service applied
     * for**. Same four codes and labels in all three; only the audience and
     * the wording differ.
     */
    {
      id: 'trainingExperienceYears',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'سنوات الخبرة التدريبية',
      labelEn: 'Years of training experience',
      requiredFor: ['trainer'],
      visibleFor: ['trainer'],
      options: EXPERIENCE_YEAR_OPTIONS,
      ownership: 'expert-hub',
      order: 9,
    },
    {
      id: 'consultingExperienceYears',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'سنوات خبرة استشارات',
      labelEn: 'Years of consulting experience',
      requiredFor: ['consultant'],
      visibleFor: ['consultant'],
      options: EXPERIENCE_YEAR_OPTIONS,
      ownership: 'expert-hub',
      order: 9.1,
    },
    {
      // New field, 2026-09-19 — resolves EVAL-GAP-09. DISTINCT from
      // `hasReadyMaterials`: that one asks about training kits and is hidden
      // from consultants; this one asks a consultant about consulting
      // material. Two questions, two answers, never merged.
      id: 'readyConsultingMaterials',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'هل لديك مواد أو استشارات جاهزة؟',
      labelEn: 'Do you have ready consulting materials?',
      requiredFor: ['consultant'],
      visibleFor: ['consultant'],
      options: YES_NO_OPTIONS,
      ownership: 'expert-hub',
      order: 9.2,
    },
    {
      id: 'contentQuestionExperienceYears',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'الخبرة في تطوير المحتوى أو كتابة الأسئلة بالسنوات',
      labelEn: 'Years of experience — content development / question writing',
      requiredFor: ['content-developer', 'question-writer'],
      visibleFor: ['content-developer', 'question-writer'],
      options: EXPERIENCE_YEAR_OPTIONS,
      ownership: 'expert-hub',
      order: 9.3,
    },
    {
      // ⚠️ The matrix's ranges start at 10 days — no bucket below it.
      id: 'trainingDaysFinancialSector',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'عدد أيام تدريب البنوك والخدمات المالية والتأمين خلال آخر 12 شهرًا',
      labelEn: 'Training days (financial sector) — last 12 months',
      requiredFor: [],
      options: [
        { value: '10-20', labelAr: '10–20 يومًا', labelEn: '10–20 days' },
        { value: '21-45', labelAr: '21–45 يومًا', labelEn: '21–45 days' },
        { value: '46-75', labelAr: '46–75 يومًا', labelEn: '46–75 days' },
        { value: '76+', labelAr: '76 يومًا فأكثر', labelEn: '76+ days' },
      ],
      ownership: 'expert-hub',
      order: 10,
    },
    {
      // BUG-004 (owner ruling 2026-10-28, `P-386`): «FAST programmes + Other».
      // The Academy's PUBLISHED programmes, fetched when the form renders —
      // never the staff picker's list, which includes unpublished ones
      // (`P-373`). A pick is stored as `fast:<id>|<Arabic>|<English>`, so it
      // reads the same after FAST renames or withdraws it. «أخرى» carries
      // events and anything else until an events list exists. Until
      // 2026-10-28 this was a two-value category select («برامج الأكاديمية
      // المالية» / «الفعاليات»), which every earlier version keeps.
      id: 'preferredPrograms',
      type: 'multi-select',
      display: 'dropdown',
      optionsSource: 'fast-programmes',
      sectionId: 'training-content',
      labelAr:
        'بناءً على اطلاعكم على موقع الأكاديمية المالية، ما هي أبرز البرامج التدريبية أو الورش أو الفعاليات التي ترغبون في تقديمها؟',
      labelEn: 'Preferred programs/workshops to deliver',
      helpAr: 'اختر من برامج الأكاديمية، أو «أخرى» لفعالية أو برنامج غير مدرج.',
      helpEn:
        'Choose from the Academy’s programmes, or “Other” for an event or anything not listed.',
      requiredFor: [],
      options: [OTHER_PROGRAMME_OPTION],
      ownership: 'expert-hub',
      order: 11,
    },
    {
      id: 'trainingDaysSameTopics',
      type: 'select',
      sectionId: 'training-content',
      labelAr: 'عدد أيام التدريب لذات المواضيع خلال آخر 12 شهرًا',
      labelEn: 'Training days (same topics) — last 12 months',
      requiredFor: [],
      options: [
        { value: 'less-than-10', labelAr: 'أقل من 10 أيام', labelEn: 'Less than 10 days' },
        { value: '11-20', labelAr: '11–20 يومًا', labelEn: '11–20 days' },
        { value: '21-45', labelAr: '21–45 يومًا', labelEn: '21–45 days' },
        { value: '45+', labelAr: 'أكثر من 45 يومًا', labelEn: '45+ days' },
      ],
      ownership: 'expert-hub',
      order: 12,
    },

    /* ── 6 · Availability & Readiness ───────────────────────────────────
     * Rows 5–6 (weekday availability, hours/day) name dropdowns without
     * values — absent, REQUIRES REVIEW. */
    {
      // New field, 2026-09-20 — resolves EVAL-GAP-06. Notion's «Application
      // Fields by Service» makes it the ONLY field in this section that
      // applies to all four services; the rest are per-service or optional.
      id: 'engagementMode',
      type: 'select',
      sectionId: 'availability',
      labelAr: 'نمط التعامل',
      labelEn: 'Engagement mode',
      requiredFor: ALL_SERVICES,
      options: [
        { value: 'full-time', labelAr: 'تفرغ كامل', labelEn: 'Full-time' },
        { value: 'part-time', labelAr: 'تفرغ جزئي', labelEn: 'Part-time' },
      ],
      ownership: 'expert-hub',
      order: 0,
    },
    {
      id: 'annualAvailability',
      type: 'select',
      sectionId: 'availability',
      labelAr: 'مدى التوفر خلال العام',
      labelEn: 'Availability throughout the year',
      requiredFor: ALL_SERVICES,
      // The matrix's four values. TEMPORARY_TRANSLATION_REQUIRES_BUSINESS_REVIEW
      // — Arabic option labels.
      options: [
        { value: 'throughout-year', labelAr: 'طوال العام', labelEn: 'Throughout the year' },
        { value: 'specific-months', labelAr: 'أشهر محددة', labelEn: 'Specific months' },
        { value: 'specific-periods', labelAr: 'فترات محددة', labelEn: 'Specific periods' },
        { value: 'upon-request', labelAr: 'حسب الطلب', labelEn: 'Upon request' },
      ],
      ownership: 'expert-hub',
      order: 1,
    },
    {
      id: 'estimatedAnnualEngagements',
      type: 'select',
      sectionId: 'availability',
      labelAr: 'عدد المشاركات الممكنة سنويًا (تقريبًا)',
      labelEn: 'Estimated number of engagements per year',
      requiredFor: ALL_SERVICES,
      // ⚠️ PROVISIONAL — dropdown named without values in the workbook.
      options: [
        { value: '1-3', labelAr: '1–3 مشاركات', labelEn: '1–3 engagements' },
        { value: '4-6', labelAr: '4–6 مشاركات', labelEn: '4–6 engagements' },
        { value: '7+', labelAr: 'أكثر من 6 مشاركات', labelEn: 'More than 6 engagements' },
      ],
      ownership: 'expert-hub',
      order: 2,
    },
    {
      // BUG-005 (`P-385`): «يجب أن يكون قائمة منسدلة بمدن المملكة» — the
      // multi-select over a cities table the workbook recommended, now that
      // FAST's own table arrived. Every earlier version keeps its free text,
      // and matching reads both (`MatchText.AnyCityEqual`).
      id: 'inPersonCities',
      type: 'multi-select',
      display: 'dropdown',
      sectionId: 'availability',
      labelAr: 'المدن المتاح فيها الحضور الشخصي',
      labelEn: 'Cities available for in-person attendance',
      helpAr: 'اختر مدينة أو أكثر من مدن المملكة.',
      helpEn: 'Choose one or more cities in the Kingdom.',
      requiredFor: ALL_SERVICES,
      options: SAUDI_CITY_OPTIONS,
      ownership: 'expert-hub',
      order: 3,
    },
    {
      id: 'preferredEngagementTypes',
      type: 'multi-select',
      sectionId: 'availability',
      labelAr: 'أنواع المشاركات التي تفضلها',
      labelEn: 'Preferred engagement types',
      helpAr: 'اختر كل ما ينطبق.',
      helpEn: 'Select all that apply.',
      requiredFor: ALL_SERVICES,
      options: [
        {
          value: 'short-training',
          labelAr: 'تدريب قصير (يوم أو أيام)',
          labelEn: 'Short-term training (day(s))',
        },
        {
          value: 'long-training',
          labelAr: 'تدريب طويل (أسابيع)',
          labelEn: 'Long-term training (weeks)',
        },
        { value: 'intensive-workshops', labelAr: 'ورش عمل مكثفة', labelEn: 'Intensive workshops' },
        {
          value: 'panels-hosting',
          labelAr: 'حلقات نقاش واستضافات',
          labelEn: 'Panel discussions & hosting',
        },
        { value: 'remote-training', labelAr: 'تدريب عن بُعد', labelEn: 'Remote/virtual training' },
        {
          value: 'community-initiatives',
          labelAr: 'مبادرات مجتمعية وتوعوية',
          labelEn: 'Community & awareness initiatives',
        },
        {
          value: 'student-programs',
          labelAr: 'برامج طلابية وجامعية',
          labelEn: 'Student & university programs',
        },
        {
          value: 'ongoing-mentoring',
          labelAr: 'إرشاد فردي مستمر',
          labelEn: 'Ongoing individual mentoring',
        },
      ],
      ownership: 'expert-hub',
      order: 4,
    },
    {
      // Business decision (2026-09-16): the seven days, multi-select. Optional,
      // and not read by matching or screening until their rules are approved.
      id: 'weekdayAvailability',
      type: 'multi-select',
      sectionId: 'availability',
      labelAr: 'متاح للتدريب أو الاستشارات خلال أيام الأسبوع',
      labelEn: 'Available during weekdays',
      helpAr: 'اختر كل ما ينطبق.',
      helpEn: 'Select all that apply.',
      requiredFor: [],
      options: [
        { value: 'sunday', labelAr: 'الأحد', labelEn: 'Sunday' },
        { value: 'monday', labelAr: 'الاثنين', labelEn: 'Monday' },
        { value: 'tuesday', labelAr: 'الثلاثاء', labelEn: 'Tuesday' },
        { value: 'wednesday', labelAr: 'الأربعاء', labelEn: 'Wednesday' },
        { value: 'thursday', labelAr: 'الخميس', labelEn: 'Thursday' },
        { value: 'friday', labelAr: 'الجمعة', labelEn: 'Friday' },
        { value: 'saturday', labelAr: 'السبت', labelEn: 'Saturday' },
      ],
      ownership: 'expert-hub',
      order: 5,
    },
    {
      // Business decision (2026-09-16): a number, technically 1–24 — no
      // business ranges. Optional, and not scored.
      id: 'dailyTrainingHours',
      type: 'number',
      sectionId: 'availability',
      labelAr: 'متاح لعدد من ساعات التدريب أو الاستشارات في اليوم',
      labelEn: 'Available hours per day',
      requiredFor: [],
      validation: {
        pattern: '^[0-9]+$',
        min: 1,
        max: 24,
        patternMessageAr: 'أدخل عددًا صحيحًا من 1 إلى 24.',
        patternMessageEn: 'Enter a whole number from 1 to 24.',
      },
      ownership: 'expert-hub',
      order: 6,
    },
    {
      // TEMPORARY_TRANSLATION_REQUIRES_BUSINESS_REVIEW — English option labels.
      // Optional — REQUIRES REVIEW.
      //
      // BUG-069 (owner, 2026-11-10): «صباحًا، ظهرًا، مساءً، جميع الفترات
      // المذكورة», several at once — «نهاية الأسبوع» is gone. Until this
      // version a single choice; an answer given then is carried by the
      // draft carry-over (P-381): morning/noon/evening become a one-element
      // list, «weekend» is dropped. «جميع الفترات المذكورة» is `exclusive`:
      // chosen alone it is the whole answer.
      id: 'preferredPeriods',
      type: 'multi-select',
      sectionId: 'availability',
      labelAr: 'الفترات المفضلة',
      labelEn: 'Preferred periods',
      helpAr: 'اختر فترة أو أكثر، أو «جميع الفترات المذكورة».',
      helpEn: 'Choose one or more periods, or “All of the periods above”.',
      requiredFor: [],
      options: [
        { value: 'morning', labelAr: 'صباحًا', labelEn: 'Morning' },
        { value: 'noon', labelAr: 'ظهرًا', labelEn: 'Noon' },
        { value: 'evening', labelAr: 'مساءً', labelEn: 'Evening' },
        {
          value: 'all-periods',
          labelAr: 'جميع الفترات المذكورة',
          labelEn: 'All of the periods above',
          exclusive: true,
        },
      ],
      ownership: 'expert-hub',
      order: 7,
    },
    {
      // BUG-004 — «أخرى» named. Shown, and then mandatory, only while «أخرى»
      // is among the choices; read views fold it into the list in its place.
      // It renders after «أبرز البرامج …» (`order: 11.1`, section
      // `training-content`); it sits LAST in this array only so that the
      // in-place correction of this version adds one seed row instead of
      // renumbering nine (`FORM_FIELD.order_index` is the array rank, and
      // nothing orders by it that shows this field).
      id: 'preferredProgramsOther',
      type: 'text',
      sectionId: 'training-content',
      labelAr: 'البرامج أو الفعاليات (أخرى)',
      labelEn: 'Programmes or events (other)',
      helpAr: 'اكتب البرامج أو الورش أو الفعاليات التي ترغب في تقديمها.',
      helpEn: 'Name the programmes, workshops or events you would like to deliver.',
      requiredFor: ALL_SERVICES,
      dependsOn: { fieldId: 'preferredPrograms', equals: OTHER_PROGRAMME_OPTION.value },
      validation: textValidation(300),
      ownership: 'expert-hub',
      order: 11.1,
    },
  ],
  // The workbook's file fields, as attachment rules. ⚠️ It marks formats and
  // sizes as «still need to be defined» — so the values reused J-01's APPROVED
  // attachment-validation table (images JPG/PNG · documents PDF/DOC/DOCX ·
  // 1 MB) until UAT BUG-066 (2026-11-10, lead-approved): documents are PDF
  // only in the join request. The photo keeps JPG/PNG.
  attachments: [
    {
      id: 'photo',
      labelAr: 'الصورة الشخصية',
      labelEn: 'Profile picture',
      acceptedFormats: ['jpg', 'jpeg', 'png'],
      maxSizeMb: 1,
      maxCount: 1,
      requiredFor: [], // the workbook marks it Optional
    },
    {
      id: 'cv',
      labelAr: 'السيرة الذاتية',
      labelEn: 'CV / résumé',
      acceptedFormats: PDF_ONLY,
      maxSizeMb: 1,
      maxCount: 1,
      requiredFor: ALL_SERVICES,
    },
    {
      // PER-ENTRY: every qualification carries its own certificate, so
      // `maxCount: 1` is one file **per education entry**, not per
      // application. Rendered inside the entry, never on the attachments step.
      id: 'qualification-certificate',
      labelAr: 'شهادة التأهيل العلمي',
      labelEn: 'Qualification certificate',
      acceptedFormats: PDF_ONLY,
      maxSizeMb: 1,
      maxCount: 1,
      requiredFor: ALL_SERVICES,
      perEntryOf: 'education',
    },
    {
      // PER-ENTRY, same shape. `certifications` has `minEntries: 0`, so an
      // applicant with no certificates is asked for no file at all — but a
      // certificate they DO claim must be evidenced.
      id: 'professional-certificate',
      labelAr: 'الشهادة المهنية',
      labelEn: 'Professional certificate',
      acceptedFormats: PDF_ONLY,
      maxSizeMb: 1,
      maxCount: 1,
      requiredFor: ALL_SERVICES,
      perEntryOf: 'certifications',
    },
    {
      // «إحالات العملاء / شهادات المشاركين» — a document, so J-01's document
      // rule. Optional — REQUIRES REVIEW.
      //
      // ⚠️ `maxCount` raised from 1 to 20 (2026-09-21). Evaluation-Matrix
      // criterion #5 scores the NUMBER OF FILES on this field — 0 / 1–3 /
      // 4–7 / 8+ — so a cap of 1 made its top three buckets unreachable. The
      // ceiling must clear 8; 20 is a headroom figure, not an approved limit
      // (BUSINESS_REVIEW_REQUIRED).
      id: 'client-referrals',
      labelAr: 'إحالات العملاء / شهادات المشاركين',
      labelEn: 'Client referrals / testimonials',
      acceptedFormats: PDF_ONLY,
      maxSizeMb: 1,
      maxCount: 20,
      requiredFor: [],
    },
  ],
};
