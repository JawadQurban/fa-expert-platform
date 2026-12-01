import type { Locale } from '@/types';
import type {
  ApplicationAttachmentRule,
  ApplicationFieldSchema,
  ApplicationFieldValue,
  ApplicationSectionSchema,
} from './applicationForm.types';
import type { ApplicationService } from './application.types';
import type { ApplicationEntryDto, ApplicationFormSchemaDto } from './applicationForm.types';
import {
  fieldLabel,
  isOtherTextField,
  otherAnswerText,
  visibleSectionFields,
} from './applicationValidation';
import { choiceLabel, choiceList } from './fieldChoices';
import type { NewApplicationContent } from './newApplication.content';
import { formatDate } from '../../shared/formatting';

/**
 * How the join-request form is LAID OUT over the schema (P-395, redesign
 * module 02). Presentation only: the schema still decides which sections,
 * fields and attachment rules exist, and validation, the draft and the submit
 * payload are untouched — this file only decides which wizard step shows
 * what. Every map is keyed by schema code; a code it does not know falls back
 * to the schema-derived layout (its own step, the attachments step), so a
 * section or rule the served map adds still renders.
 */

/** The step id of the wizard step a schema section opens. */
export const SECTION_STEP_PREFIX = 'section:';

/**
 * A section that shares another section's step, keyed by the joining section:
 * «الشهادات المهنية» is asked on the same step as «المؤهلات العلمية», which
 * makes the design's seven steps out of the schema's nine.
 */
const STEP_JOINS: Readonly<Record<string, string>> = {
  certifications: 'education',
};

/** Where an application-level upload sits inside its section's step. */
export type AttachmentPlacement = 'start' | 'end';

/**
 * Application-level attachment rules shown inside a section's step instead
 * of on a separate attachments step: the photo with the basic information,
 * the CV with the work experience, the referrals with the training record.
 */
const ATTACHMENT_HOMES: Readonly<
  Record<string, { readonly sectionId: string; readonly place: AttachmentPlacement }>
> = {
  photo: { sectionId: 'personal', place: 'end' },
  cv: { sectionId: 'experience', place: 'start' },
  'client-referrals': { sectionId: 'training-content', place: 'end' },
};

/** One section step of the wizard: its sections, and the uploads it houses. */
export interface SectionStepPlan {
  readonly id: string;
  readonly sections: readonly ApplicationSectionSchema[];
  /** Application-level rules shown before the step's sections. */
  readonly rulesBefore: readonly ApplicationAttachmentRule[];
  /** Application-level rules shown after the step's sections. */
  readonly rulesAfter: readonly ApplicationAttachmentRule[];
}

export interface FormStepPlan {
  readonly steps: readonly SectionStepPlan[];
  /** Rules with no visible home section — they keep an attachments step. */
  readonly unhousedRules: readonly ApplicationAttachmentRule[];
  /** The step that shows a section, by section id. */
  readonly stepOfSection: Readonly<Record<string, string>>;
  /** The step that shows an application-level rule, by rule id. */
  readonly stepOfRule: Readonly<Record<string, string>>;
}

/**
 * Groups the VISIBLE sections (already in schema order) into steps and gives
 * each housed upload its step. A joining section whose host is not visible
 * for this selection becomes a step of its own, as it was before.
 */
export function planFormSteps(
  visibleSections: readonly ApplicationSectionSchema[],
  applicationRules: readonly ApplicationAttachmentRule[]
): FormStepPlan {
  const visibleIds = new Set(visibleSections.map((section) => section.id));
  const hostOf = (sectionId: string): string => {
    const host = STEP_JOINS[sectionId];
    return host != null && visibleIds.has(host) ? host : sectionId;
  };

  const order: string[] = [];
  const sectionsByHost = new Map<string, ApplicationSectionSchema[]>();
  const stepOfSection: Record<string, string> = {};
  for (const section of visibleSections) {
    const host = hostOf(section.id);
    if (!sectionsByHost.has(host)) {
      order.push(host);
      sectionsByHost.set(host, []);
    }
    sectionsByHost.get(host)?.push(section);
    stepOfSection[section.id] = `${SECTION_STEP_PREFIX}${host}`;
  }

  const stepOfRule: Record<string, string> = {};
  const unhousedRules: ApplicationAttachmentRule[] = [];
  const housed = new Map<
    string,
    { before: ApplicationAttachmentRule[]; after: ApplicationAttachmentRule[] }
  >();
  for (const rule of applicationRules) {
    const home = ATTACHMENT_HOMES[rule.id];
    const step =
      home != null && visibleIds.has(home.sectionId) ? stepOfSection[home.sectionId] : null;
    if (home == null || step == null) {
      unhousedRules.push(rule);
      continue;
    }
    const bucket = housed.get(step) ?? { before: [], after: [] };
    (home.place === 'start' ? bucket.before : bucket.after).push(rule);
    housed.set(step, bucket);
    stepOfRule[rule.id] = step;
  }

  return {
    steps: order.map((host) => {
      const id = `${SECTION_STEP_PREFIX}${host}`;
      return {
        id,
        sections: sectionsByHost.get(host) ?? [],
        rulesBefore: housed.get(id)?.before ?? [],
        rulesAfter: housed.get(id)?.after ?? [],
      };
    }),
    unhousedRules,
    stepOfSection,
    stepOfRule,
  };
}

/* ── field sub-groups inside a section (J-Personal) ─────────────────────── */

/** A sub-group's key — its title and order come from here and the content. */
export type FieldGroupKey = 'name' | 'identity' | 'sector' | 'links' | 'other';

/**
 * Sub-groups inside a section, keyed by section then field code (the schema
 * has no group attribute). A field the map does not name falls into
 * `other`, after the named groups, so a field the served map adds still shows.
 */
const FIELD_GROUPS: Readonly<
  Record<string, readonly { readonly key: FieldGroupKey; readonly fields: readonly string[] }[]>
> = {
  personal: [
    {
      key: 'name',
      fields: [
        'firstNameAr',
        'middleNameAr',
        'thirdNameAr',
        'lastNameAr',
        'firstNameEn',
        'middleNameEn',
        'thirdNameEn',
        'lastNameEn',
      ],
    },
    { key: 'identity', fields: ['idNumber', 'dateOfBirth', 'nationality', 'gender'] },
    { key: 'sector', fields: ['sector', 'domain', 'domainOther'] },
    { key: 'links', fields: ['linkedin', 'personalWebsite'] },
  ],
};

export interface FieldGroup {
  readonly key: FieldGroupKey;
  readonly fields: readonly ApplicationFieldSchema[];
}

/**
 * The section's fields (already visible and in display order) split into
 * its sub-groups, empty groups dropped. `null` when the section has none.
 */
export function groupSectionFields(
  sectionId: string,
  fields: readonly ApplicationFieldSchema[]
): readonly FieldGroup[] | null {
  const groups = FIELD_GROUPS[sectionId];
  if (groups == null) {
    return null;
  }
  const named = new Set(groups.flatMap((group) => group.fields));
  return [
    ...groups.map((group) => ({
      key: group.key,
      fields: fields.filter((field) => group.fields.includes(field.id)),
    })),
    { key: 'other' as const, fields: fields.filter((field) => !named.has(field.id)) },
  ].filter((group) => group.fields.length > 0);
}

/* ── how an answer reads (review, verified data, entry summaries) ───────── */

/** A stored `YYYY-MM-DD` as a Gregorian date in the reader's language. */
function readDate(text: string, locale: Locale): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match == null) {
    return text;
  }
  return formatDate(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])), locale, {
    dateStyle: 'long',
    calendar: 'gregory',
  });
}

/**
 * One answer as words: an option's name, never its code; yes/no for a box;
 * `notProvided` for an empty answer. `formatDates` reads a date as words
 * (the verified card); the review keeps the stored form, as it always has.
 */
export function answerText(
  field: ApplicationFieldSchema,
  value: ApplicationFieldValue | undefined,
  locale: Locale,
  content: NewApplicationContent,
  formatDates = false
): string {
  if (field.type === 'checkbox') {
    return value === true ? content.review.yes : content.review.no;
  }
  if (field.type === 'multi-select') {
    // The chosen options' names, in the order they were chosen — a fetched
    // option (a FAST programme) by the name stored with it.
    const selected = choiceList(value) ?? [];
    const labels = selected.map((stored) => choiceLabel(field, stored, locale));
    return labels.length === 0
      ? content.review.notProvided
      : labels.join(locale === 'ar' ? '، ' : ', ');
  }
  const text = typeof value === 'string' ? value.trim() : '';
  if (text === '') {
    return content.review.notProvided;
  }
  if (field.type === 'select') {
    const option = field.options?.find((candidate) => candidate.value === text);
    if (option != null) {
      return locale === 'en' ? option.labelEn : option.labelAr;
    }
  }
  if (field.type === 'date' && formatDates) {
    return readDate(text, locale);
  }
  return text;
}

/* ── the verified identity card (J-Personal-Verified) ───────────────────── */

/** A name read as one line when every one of its parts is verified. */
const NAME_LINES: readonly {
  readonly key: 'nameAr' | 'nameEn';
  readonly fields: readonly string[];
}[] = [
  { key: 'nameAr', fields: ['firstNameAr', 'middleNameAr', 'thirdNameAr', 'lastNameAr'] },
  { key: 'nameEn', fields: ['firstNameEn', 'middleNameEn', 'thirdNameEn', 'lastNameEn'] },
];

/**
 * `P-392` verified fields as label/value rows, in the section's order. A
 * name whose parts are all verified reads as one line; otherwise each part
 * keeps its own label, so a row never claims more than was verified.
 */
export function verifiedRows(
  verified: readonly ApplicationFieldSchema[],
  values: Readonly<Record<string, ApplicationFieldValue>>,
  locale: Locale,
  content: NewApplicationContent
): readonly { readonly id: string; readonly label: string; readonly value: string }[] {
  const ids = new Set(verified.map((field) => field.id));
  const whole = NAME_LINES.filter((line) => line.fields.every((id) => ids.has(id)));
  const folded = new Set(whole.flatMap((line) => line.fields));
  const rows: { id: string; label: string; value: string }[] = [];
  for (const field of verified) {
    const line = whole.find((candidate) => candidate.fields[0] === field.id);
    if (line != null) {
      rows.push({
        id: line.key,
        label: content.verified[line.key],
        value: line.fields
          .map((id) => values[id])
          .filter((part): part is string => typeof part === 'string' && part.trim() !== '')
          .join(' '),
      });
      continue;
    }
    if (folded.has(field.id)) {
      continue;
    }
    rows.push({
      id: field.id,
      label: locale === 'en' ? field.labelEn : field.labelAr,
      value: answerText(field, values[field.id], locale, content, true),
    });
  }
  return rows;
}

/* ── a repeatable entry in one line (collapsed entries, the review) ────── */

/**
 * An entry's first answers as short parts — «دكتوراه · إدارة الأعمال · جامعة
 * الملك سعود». Empty answers are skipped, a ticked box reads as its label,
 * and «أخرى» reads as what was written (BUG-006), as in the full review.
 */
export function entrySummaryParts(
  schema: ApplicationFormSchemaDto,
  sectionId: string,
  entry: ApplicationEntryDto,
  services: readonly ApplicationService[],
  locale: Locale,
  content: NewApplicationContent,
  maxParts = 3
): readonly string[] {
  const parts: string[] = [];
  for (const field of visibleSectionFields(schema, sectionId, services, entry.values)) {
    if (parts.length >= maxParts) {
      break;
    }
    if (isOtherTextField(schema, field)) {
      continue;
    }
    const value = entry.values[field.id];
    if (field.type === 'checkbox') {
      if (value === true) {
        parts.push(fieldLabel(field, locale));
      }
      continue;
    }
    const empty =
      value == null || (typeof value === 'string' ? value.trim() === '' : value === false);
    if (empty || (Array.isArray(value) && value.length === 0)) {
      continue;
    }
    parts.push(
      otherAnswerText(schema, field, entry.values, locale) ??
        answerText(field, value, locale, content, true)
    );
  }
  return parts;
}

/**
 * BUG-067 — «لا يوجد بحث في القوائم المنسدلة»: a single-choice dropdown longer
 * than this is searchable, so the applicant types to find a university, a
 * certificate or a specialization instead of scrolling hundreds of rows.
 *
 * A count, not a list of field ids: the schema is served (and versioned) by
 * the API, so a list that grows in a later version becomes searchable without
 * a frontend change. Ten is the point past which a list no longer fits the
 * open panel without scrolling — short ones (yes/no, gender, the experience
 * buckets) stay plain pick lists.
 */
export const SEARCHABLE_SELECT_MIN_OPTIONS = 10;

/** Whether a `select` field renders as a searchable dropdown (BUG-067). */
export function isSearchableSelect(field: ApplicationFieldSchema): boolean {
  return field.type === 'select' && (field.options?.length ?? 0) > SEARCHABLE_SELECT_MIN_OPTIONS;
}
