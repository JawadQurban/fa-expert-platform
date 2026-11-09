import { Alert, Card } from '@ds/composite';
import { Button, Tag, Typography } from '@ds/primitives';
import type { IconName } from '@ds/primitives';
import type { Locale } from '@/types';
import type { ApplicationService } from '../application.types';
import type {
  ApplicationEntryDto,
  ApplicationFieldSchema,
  ApplicationFieldValue,
  ApplicationFormSchemaDto,
  DraftAttachmentDto,
} from '../applicationForm.types';
import {
  entryAttachmentRules,
  entryAttachments,
  entryTitle,
  fieldLabel,
  isOtherTextField,
  orderedSections,
  otherAnswerText,
  ruleLabel,
  sectionTitle,
  splitEntryKey,
  visibleAttachmentRules,
  visibleSectionFields,
  type CompletenessResult,
} from '../applicationValidation';
import { choiceLabel, choiceList } from '../fieldChoices';
import type { NewApplicationContent } from '../newApplication.content';
import { IconTile } from '../../../shared/workspace/IconTile';
import styles from './ApplicationReview.module.css';

/** A flat section with more answers than this reads better across the row. */
const WIDE_SECTION_FIELDS = 6;

function displayValue(
  field: ApplicationFieldSchema,
  value: ApplicationFieldValue | undefined,
  locale: Locale,
  content: NewApplicationContent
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
  return text;
}

/**
 * EH-TP-05 step 4 — read-only review grouped by section, with an Edit action
 * per group and an explicit missing-items panel when the `BR-0105`
 * completeness gate is not yet satisfied (submission stays blocked until it
 * is). Renders only applicant-facing schema labels/values — never schema
 * metadata or internal fields.
 */
export function ApplicationReview({
  schema,
  services,
  values,
  attachments,
  entries,
  completeness,
  locale,
  content,
  onEditStep,
}: {
  readonly schema: ApplicationFormSchemaDto;
  readonly services: readonly ApplicationService[];
  readonly values: Readonly<Record<string, ApplicationFieldValue>>;
  readonly attachments: readonly DraftAttachmentDto[];
  /** Repeatable sections, already normalized by `normalizeEntries`. */
  readonly entries: Readonly<Record<string, readonly ApplicationEntryDto[]>>;
  readonly completeness: CompletenessResult;
  readonly locale: Locale;
  readonly content: NewApplicationContent;
  /**
   * Jumps back to where something is answered: `services`, `section:<id>`,
   * or `attachment:<ruleId>` — the page resolves the step that shows it.
   */
  readonly onEditStep: (stepId: string) => void;
}) {
  /**
   * The rows a section reads as. The text box that names a «أخرى» is folded
   * into its select (BUG-006): «التخصص» reads as what the applicant wrote,
   * not as «أخرى» with the words on a second row.
   */
  const readFields = (
    sectionId: string,
    shown: Readonly<Record<string, ApplicationFieldValue>>
  ): readonly ApplicationFieldSchema[] =>
    visibleSectionFields(schema, sectionId, services, shown).filter(
      (field) => !isOtherTextField(schema, field)
    );
  const answer = (
    field: ApplicationFieldSchema,
    shown: Readonly<Record<string, ApplicationFieldValue>>
  ): string =>
    otherAnswerText(schema, field, shown, locale) ??
    displayValue(field, shown[field.id], locale, content);

  // A repeatable entry keys its errors `entryId::fieldId`. The label shown
  // names the entry too: a required field on the third qualification is not
  // the same missing item as the one on the first.
  const entryPrefix = (entryId: string | null): string => {
    if (entryId == null) {
      return '';
    }
    for (const section of schema.sections) {
      const index = (entries[section.id] ?? []).findIndex(
        (candidate) => candidate.entryId === entryId
      );
      if (index >= 0) {
        return `${entryTitle(section, locale, index)} — `;
      }
    }
    return '';
  };

  const editButton = (step: string, describes: string) => (
    <Button
      variant="tertiary"
      size="sm"
      onClick={() => onEditStep(step)}
      aria-label={`${content.review.editSection} — ${describes}`}
    >
      {content.review.editSection}
    </Button>
  );

  /*
   * Each missing item names the step that fixes it, so the list can take the
   * applicant there and the section's card can be marked (J-Review-Missing).
   */
  const missingItems: readonly { label: string; step: string | null }[] = [
    ...Object.keys(completeness.fieldErrors).map((key) => {
      const { entryId, fieldId } = splitEntryKey(key);
      const field = schema.fields.find((candidate) => candidate.id === fieldId);
      return field == null
        ? { label: fieldId, step: null }
        : {
            label: `${entryPrefix(entryId)}${fieldLabel(field, locale)}`,
            step: `section:${field.sectionId}`,
          };
    }),
    // A per-entry attachment keys `ruleId::entryId` — rule first, entry second.
    ...completeness.missingAttachmentRuleIds.map((key) => {
      const { entryId: head, fieldId: tail } = splitEntryKey(key);
      const rule = schema.attachments.find((candidate) => candidate.id === (head ?? tail));
      return rule == null
        ? { label: key, step: null }
        : {
            label: `${entryPrefix(head == null ? null : tail)}${content.validation.missingAttachment(
              ruleLabel(rule, locale)
            )}`,
            step: rule.perEntryOf == null ? `attachment:${rule.id}` : `section:${rule.perEntryOf}`,
          };
    }),
  ];
  const stepsMissing = new Set(missingItems.map((item) => item.step));
  const fileRules = visibleAttachmentRules(schema, services);
  /** The files card's mark and its Edit: the first missing upload, else the first. */
  const missingFile = missingItems.find((item) => item.step?.startsWith('attachment:'));
  const filesStep = missingFile?.step ?? `attachment:${fileRules[0]?.id ?? ''}`;
  if (missingFile != null) {
    stepsMissing.add(filesStep);
  }

  /** A review card's header: icon tile, title, a missing mark, Edit. */
  const cardHeader = (step: string, title: string, icon: IconName) => (
    <div className={styles.groupHeader}>
      <IconTile
        icon={stepsMissing.has(step) ? 'alert-circle' : icon}
        tone={stepsMissing.has(step) ? 'error' : 'primary'}
      />
      <Typography as="h3" variant="text-lg" weight="bold" className={styles.groupTitle}>
        {title}
      </Typography>
      {stepsMissing.has(step) && (
        <Tag variant="error" size="xs">
          {content.fieldGroup.needsFix}
        </Tag>
      )}
      {editButton(step, title)}
    </div>
  );

  return (
    <div className={styles.review}>
      <Typography as="p" variant="text-md" color="muted">
        {content.review.intro}
      </Typography>

      {!completeness.valid && (
        <Alert tone="error" title={content.review.missingTitle}>
          <ul className={styles.missingList}>
            {missingItems.map((item) => (
              <li key={item.label}>
                {item.step == null ? (
                  item.label
                ) : (
                  <Button
                    variant="tertiary"
                    size="sm"
                    onClick={() => onEditStep(item.step as string)}
                  >
                    {item.label}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <div className={styles.grid}>
        <Card effect="stroke" className={styles.group} data-wide>
          <div className={styles.frame}>
            {cardHeader('services', content.review.servicesTitle, 'task-done-01')}
            <div className={styles.groupBody}>
              <div className={styles.serviceTags}>
                {services.map((service) => (
                  <Tag key={service} variant="information" size="sm">
                    {content.services[service]}
                  </Tag>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {orderedSections(schema).map((section) => {
          const title = sectionTitle(section, locale);
          const step = `section:${section.id}`;
          const header = cardHeader(step, title, 'note-01');

          // A repeatable section lists EVERY entry in full. A summary that
          // showed only the first would hide exactly what the applicant added.
          if (section.repeatable != null) {
            const sectionEntries = entries[section.id] ?? [];
            const rules = entryAttachmentRules(schema, section.id, services);
            return (
              <Card
                key={section.id}
                effect="stroke"
                className={styles.group}
                data-missing={stepsMissing.has(step) || undefined}
              >
                <div className={styles.frame}>
                  {header}
                  <div className={styles.groupBody}>
                    {sectionEntries.length === 0 ? (
                      <Typography as="p" variant="text-md" color="muted">
                        {content.repeatable.empty}
                      </Typography>
                    ) : (
                      sectionEntries.map((entry, index) => (
                        <div key={entry.entryId} className={styles.entry}>
                          <Typography as="h4" variant="text-md" weight="bold">
                            {entryTitle(section, locale, index)}
                          </Typography>
                          <dl className={styles.rows}>
                            {readFields(section.id, entry.values).map((field) => (
                              <div key={field.id} className={styles.row}>
                                <dt>{fieldLabel(field, locale)}</dt>
                                <dd>{answer(field, entry.values)}</dd>
                              </div>
                            ))}
                            {rules.map((rule) => {
                              const ruleFiles = entryAttachments(
                                attachments,
                                rule.id,
                                entry.entryId,
                                index
                              );
                              return (
                                <div key={rule.id} className={styles.row}>
                                  <dt>{ruleLabel(rule, locale)}</dt>
                                  <dd>
                                    {ruleFiles.length === 0 ? (
                                      content.review.notProvided
                                    ) : (
                                      <ul className={styles.fileList}>
                                        {ruleFiles.map((file) => (
                                          <li key={file.id}>
                                            <bdi>{file.fileName}</bdi>
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </dd>
                                </div>
                              );
                            })}
                          </dl>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </Card>
            );
          }

          const fields = readFields(section.id, values);
          if (fields.length === 0) {
            return null;
          }
          return (
            <Card
              key={section.id}
              effect="stroke"
              className={styles.group}
              data-wide={fields.length > WIDE_SECTION_FIELDS || undefined}
              data-missing={stepsMissing.has(step) || undefined}
            >
              <div className={styles.frame}>
                {header}
                <div className={styles.groupBody}>
                  <dl className={styles.grid3}>
                    {fields.map((field) => (
                      <div key={field.id} className={styles.cellRow}>
                        <dt>{fieldLabel(field, locale)}</dt>
                        <dd>{answer(field, values)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </Card>
          );
        })}

        <Card
          effect="stroke"
          className={styles.group}
          data-wide
          data-missing={missingFile != null || undefined}
        >
          <div className={styles.frame}>
            {cardHeader(filesStep, content.review.attachmentsTitle, 'upload-01')}
            <div className={styles.groupBody}>
              <dl className={styles.rows}>
                {fileRules.map((rule) => {
                  const ruleFiles = attachments.filter(
                    (attachment) => attachment.ruleId === rule.id
                  );
                  return (
                    <div key={rule.id} className={styles.row}>
                      <dt>{ruleLabel(rule, locale)}</dt>
                      <dd>
                        {ruleFiles.length === 0 ? (
                          content.review.notProvided
                        ) : (
                          <ul className={styles.fileList}>
                            {ruleFiles.map((file) => (
                              <li key={file.id}>
                                <bdi>{file.fileName}</bdi>
                              </li>
                            ))}
                          </ul>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
