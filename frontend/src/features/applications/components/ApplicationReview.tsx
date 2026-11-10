import { Alert, Card } from '@ds/composite';
import { Button, Link, Tag, Typography } from '@ds/primitives';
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
  formatsLabel,
  isOtherTextField,
  orderedSections,
  otherAnswerText,
  ruleLabel,
  sectionTitle,
  splitEntryKey,
  visibleAttachmentRules,
  visibleSectionFields,
  wrongFormatAttachments,
  type CompletenessResult,
} from '../applicationValidation';
import { answerText, entrySummaryParts } from '../applicationFormLayout';
import type { NewApplicationContent } from '../newApplication.content';
import { IconTile } from '../../../shared/workspace/IconTile';
import { apiUrl } from '../../../shared/services/apiClient';
import styles from './ApplicationReview.module.css';

/** A flat section with more answers than this reads better across the row. */
const WIDE_SECTION_FIELDS = 6;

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
    answerText(field, shown[field.id], locale, content);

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

  const wrongFormat = wrongFormatAttachments(schema, attachments, entries);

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
      // BUG-066 — a slot holding a file it no longer accepts says which file to replace.
      const wrong = wrongFormat[key];
      return rule == null
        ? { label: key, step: null }
        : {
            label: `${entryPrefix(head == null ? null : tail)}${
              wrong == null
                ? content.validation.missingAttachment(ruleLabel(rule, locale))
                : content.validation.replaceAttachment(
                    ruleLabel(rule, locale),
                    wrong.fileName,
                    formatsLabel(rule, locale)
                  )
            }`,
            step: rule.perEntryOf == null ? `attachment:${rule.id}` : `section:${rule.perEntryOf}`,
          };
    }),
  ];
  const stepsMissing = new Set(missingItems.map((item) => item.step));
  const fileRules = visibleAttachmentRules(schema, services);
  /** The entries' own files, listed with the rest (J-Review's files card). */
  const entryFileRules = schema.sections
    .filter((section) => section.repeatable != null)
    .flatMap((section) => entryAttachmentRules(schema, section.id, services));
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

          // P-395 (J-Review): a repeatable section lists EVERY entry, each
          // condensed to one line — «المؤهل 1 — دكتوراه · إدارة الأعمال · …».
          // A summary that showed only the first would hide what was added;
          // the entries' files are listed with the other files below.
          if (section.repeatable != null) {
            const sectionEntries = entries[section.id] ?? [];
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
                      <dl className={styles.rows}>
                        {sectionEntries.map((entry, index) => {
                          const parts = entrySummaryParts(
                            schema,
                            section.id,
                            entry,
                            services,
                            locale,
                            content
                          );
                          return (
                            <div key={entry.entryId} className={styles.row}>
                              <dt>{entryTitle(section, locale, index)}</dt>
                              <dd>
                                {parts.length === 0
                                  ? content.review.notProvided
                                  : parts.join(' · ')}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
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
                {[...fileRules, ...entryFileRules].map((rule) => {
                  const ruleFiles =
                    rule.perEntryOf == null
                      ? attachments.filter((attachment) => attachment.ruleId === rule.id)
                      : (entries[rule.perEntryOf] ?? []).flatMap((entry, index) =>
                          entryAttachments(attachments, rule.id, entry.entryId, index)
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
                                {/* BUG-064 — a stored file opens to be checked. */}
                                {file.url != null && file.url !== '' ? (
                                  <Link
                                    href={apiUrl(file.url)}
                                    external
                                    size="sm"
                                    aria-label={content.attachmentsStep.openFileLabel(
                                      file.fileName
                                    )}
                                  >
                                    <bdi>{file.fileName}</bdi>
                                  </Link>
                                ) : (
                                  <bdi>{file.fileName}</bdi>
                                )}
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
