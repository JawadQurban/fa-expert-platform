import type { ApplicationAttachmentRule, ApplicationSectionSchema } from './applicationForm.types';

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
