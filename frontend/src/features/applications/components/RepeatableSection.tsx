import { Card, FileUploader } from '@ds/composite';
import type { UploadedFile } from '@ds/composite';
import { Button, Icon, Tag, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import type { ApplicationService } from '../application.types';
import type {
  ApplicationAttachmentRule,
  ApplicationEntryDto,
  ApplicationFieldSchema,
  ApplicationFieldValue,
  ApplicationFormSchemaDto,
  ApplicationSectionSchema,
} from '../applicationForm.types';
import {
  addEntryLabel,
  entryAttachmentRules,
  entryFieldKey,
  entryTitle,
  isRuleRequired,
  ruleLabel,
  sectionTitle,
  visibleSectionFields,
} from '../applicationValidation';
import type { NewApplicationContent } from '../newApplication.content';
import { entrySummaryParts } from '../applicationFormLayout';
import { DynamicFieldRenderer } from './DynamicFieldRenderer';
import { UploadedFileLinks } from './UploadedFileLinks';
import { IconTile } from '../../../shared/workspace/IconTile';
import styles from './RepeatableSection.module.css';

/**
 * Fields that need the whole row: long text and option groups. Kept beside
 * the same rule in `ApplicationFormSection`, because a component file may
 * export only components (fast refresh).
 */
function isWideField(field: ApplicationFieldSchema): boolean {
  return field.type === 'textarea' || field.type === 'multi-select' || field.type === 'checkbox';
}

/**
 * A **repeatable** schema section (`dm-gap-01.2026-09-21`): the applicant's
 * qualifications, certificates or past roles, one approved `Card` each, edited
 * in place — no modal, because an entry is a handful of fields and a dialog
 * would only add a trip.
 *
 * This is a page-level component, not a Design-System one: it composes the
 * approved `Card`, `Button`, `Tag` and `FileUploader` exactly as
 * `ApplicationFormSection` and `AttachmentSection` already do.
 *
 * Accessibility:
 * - each entry is a labelled `group` whose accessible name is its own heading
 *   («المؤهل 2»), so a screen reader announces which entry a field belongs to;
 * - Remove disappears at `minEntries` — the floor is a rule, not a trap;
 * - add/remove buttons name the entry they act on, never a bare «إزالة»;
 * - focus moves into the new entry's first field on add, and to the add
 *   control on remove, so the keyboard never lands nowhere;
 * - the count change is announced by the page's polite live region.
 *
 * Per-entry files (`perEntryOf` rules) render inside the entry that owns them,
 * because «the certificate» means *this* qualification's certificate.
 */
export function RepeatableSection({
  schema,
  section,
  services,
  entries,
  errors,
  files,
  locale,
  content,
  onChange,
  onBlur,
  onAdd,
  onRemove,
  onSelectFiles,
  onRemoveFile,
  openEntryId,
  onOpen,
  fileUrl,
}: {
  readonly schema: ApplicationFormSchemaDto;
  readonly section: ApplicationSectionSchema;
  readonly services: readonly ApplicationService[];
  readonly entries: readonly ApplicationEntryDto[];
  /** Keyed `entryId::fieldId` / `ruleId::entryId` — see `entryFieldKey`. */
  readonly errors: Readonly<Record<string, string>>;
  /** Keyed `ruleId::entryId`. */
  readonly files: Readonly<Record<string, readonly UploadedFile[]>>;
  readonly locale: Locale;
  readonly content: NewApplicationContent;
  readonly onChange: (entryId: string, fieldId: string, value: ApplicationFieldValue) => void;
  /** A typed field of an entry was left — judge it (J-01/F1 AC-6). */
  readonly onBlur?: (entryId: string, fieldId: string) => void;
  readonly onAdd: () => void;
  readonly onRemove: (entryId: string) => void;
  readonly onSelectFiles: (
    rule: ApplicationAttachmentRule,
    entryId: string,
    selected: File[]
  ) => void;
  readonly onRemoveFile: (ruleId: string, entryId: string, fileId: string) => void;
  /**
   * P-395 — the one entry open for editing; every other entry reads as a
   * one-line summary with «تعديل». `null` = all collapsed.
   */
  readonly openEntryId: string | null;
  readonly onOpen: (entryId: string) => void;
  /** BUG-064 — a stored file's download route, by its id. */
  readonly fileUrl: (fileId: string) => string | null | undefined;
}) {
  const minEntries = section.repeatable?.minEntries ?? 0;
  const entryRules = entryAttachmentRules(schema, section.id, services);
  const sectionHeadingId = `eh-group-title-${section.id}`;
  const entryIds = new Set(entries.map((entry) => entry.entryId));
  const hasErrors = Object.keys(errors).some((key) => {
    const [head, tail] = key.split('::');
    return entryIds.has(head) || (tail != null && entryIds.has(tail));
  });

  /*
   * P-395 — a step can hold more than one section (the certificates share
   * the qualifications step), so the section is a labelled field group with
   * its own header (`.v2-fgroup`): its name, and whether it is required.
   */
  return (
    <Card
      // `as="div"`: ARIA-in-HTML does not allow `role="group"` on an article.
      as="div"
      effect="stroke"
      role="group"
      aria-labelledby={sectionHeadingId}
      className={styles.section}
      data-invalid={hasErrors || undefined}
    >
      <div className={styles.frame}>
        <div className={styles.sectionHeader}>
          <IconTile
            icon={hasErrors ? 'alert-circle' : 'note-01'}
            tone={hasErrors ? 'error' : 'primary'}
          />
          <Typography
            as="h3"
            id={sectionHeadingId}
            variant="text-lg"
            weight="bold"
            className={styles.sectionTitle}
          >
            {sectionTitle(section, locale)}
          </Typography>
          {hasErrors ? (
            <Tag variant="error" size="sm">
              {content.fieldGroup.needsFix}
            </Tag>
          ) : (
            <Tag variant={minEntries > 0 ? 'warning' : 'neutral'} size="sm">
              {minEntries > 0
                ? content.attachmentsStep.requiredTag
                : content.attachmentsStep.optionalTag}
            </Tag>
          )}
        </div>
        <div className={styles.group}>
          {entries.length === 0 && (
            <Typography as="p" variant="text-md" color="muted" className={styles.empty}>
              {content.repeatable.empty}
            </Typography>
          )}

          {entries.map((entry, index) => {
            const title = entryTitle(section, locale, index);
            const headingId = `eh-entry-title-${entry.entryId}`;
            const removeButton = entries.length > minEntries && (
              <Button
                variant="tertiary"
                size="sm"
                onClick={() => onRemove(entry.entryId)}
                aria-label={content.repeatable.removeLabel(title)}
              >
                {content.repeatable.remove}
              </Button>
            );

            if (entry.entryId !== openEntryId) {
              /*
               * A saved entry in one line (`.v2-entry`). An entry holding an
               * error says so; the error summary's link for it lands on
               * «تعديل» (the row's id), which opens it.
               */
              const entryInvalid = Object.keys(errors).some((key) =>
                key.startsWith(`${entry.entryId}::`)
              );
              const attached = entryRules.filter((rule) =>
                (files[`${rule.id}::${entry.entryId}`] ?? []).some(
                  (file) => file.status === 'success'
                )
              );
              const parts = [
                ...entrySummaryParts(schema, section.id, entry, services, locale, content),
                ...attached.map((rule) => content.repeatable.attached(ruleLabel(rule, locale))),
              ];
              return (
                <Card
                  key={entry.entryId}
                  as="div"
                  effect="stroke"
                  role="group"
                  aria-labelledby={headingId}
                  className={styles.summaryEntry}
                  data-invalid={entryInvalid || undefined}
                >
                  <div id={`eh-entry-${entry.entryId}`} className={styles.summaryRow}>
                    <IconTile
                      icon={entryInvalid ? 'alert-circle' : 'note-01'}
                      tone={entryInvalid ? 'error' : 'primary'}
                    />
                    <div className={styles.summaryText}>
                      <Typography as="h4" id={headingId} variant="text-md" weight="bold">
                        {title}
                      </Typography>
                      <Typography as="p" variant="text-sm" color="muted">
                        {parts.length === 0 ? content.repeatable.noAnswers : parts.join(' · ')}
                      </Typography>
                    </div>
                    {entryInvalid && (
                      <Tag variant="error" size="xs">
                        {content.fieldGroup.needsFix}
                      </Tag>
                    )}
                    <div className={styles.summaryActions}>
                      <Button
                        variant="tertiary"
                        size="sm"
                        onClick={() => onOpen(entry.entryId)}
                        aria-label={content.repeatable.editLabel(title)}
                        iconStart={<Icon name="note-edit" size="sm" tone="inherit" decorative />}
                      >
                        {content.repeatable.edit}
                      </Button>
                      {removeButton}
                    </div>
                  </div>
                </Card>
              );
            }

            return (
              <Card
                key={entry.entryId}
                // `as="div"`, not the Card's default `<article>`: ARIA-in-HTML does
                // not allow `role="group"` on an article, and axe is right to say
                // so. The card styling is unchanged.
                as="div"
                effect="stroke"
                role="group"
                aria-labelledby={headingId}
                className={styles.entry}
              >
                <div className={styles.frame}>
                  <div className={styles.entryHeader}>
                    <IconTile icon="note-01" />
                    <Typography
                      as="h4"
                      id={headingId}
                      variant="text-md"
                      weight="bold"
                      className={styles.entryTitle}
                    >
                      {title}
                    </Typography>
                    {removeButton}
                  </div>

                  <div id={`eh-entry-fields-${entry.entryId}`} className={styles.fields}>
                    {visibleSectionFields(schema, section.id, services, entry.values).map(
                      (field) => (
                        <div
                          key={field.id}
                          className={styles.cell}
                          data-wide={isWideField(field) || undefined}
                        >
                          <DynamicFieldRenderer
                            field={field}
                            domId={`eh-field-${entryFieldKey(entry.entryId, field.id)}`}
                            value={entry.values[field.id]}
                            values={entry.values}
                            error={errors[entryFieldKey(entry.entryId, field.id)]}
                            services={services}
                            locale={locale}
                            content={content}
                            onChange={(fieldId, value) => onChange(entry.entryId, fieldId, value)}
                            onBlur={(fieldId) => onBlur?.(entry.entryId, fieldId)}
                          />
                        </div>
                      )
                    )}

                    {entryRules.map((rule) => {
                      const required = isRuleRequired(rule, services);
                      const key = `${rule.id}::${entry.entryId}`;
                      const failed = (files[key] ?? []).some((file) => file.status === 'error');
                      return (
                        <div
                          key={rule.id}
                          id={`eh-field-attachment-${key}`}
                          className={styles.rule}
                          data-invalid={failed || undefined}
                        >
                          <div className={styles.ruleHeader}>
                            <IconTile icon="upload-01" tone={failed ? 'error' : 'primary'} />
                            <Typography
                              as="h5"
                              variant="text-sm"
                              weight="bold"
                              className={styles.ruleTitle}
                            >
                              {`${ruleLabel(rule, locale)} — ${title}`}
                            </Typography>
                            <Tag variant={required ? 'warning' : 'neutral'} size="xs">
                              {required
                                ? content.attachmentsStep.requiredTag
                                : content.attachmentsStep.optionalTag}
                            </Tag>
                          </div>
                          <FileUploader
                            label={`${ruleLabel(rule, locale)} — ${title}`}
                            hint={content.attachmentsStep.hint(
                              rule.acceptedFormats.join(locale === 'ar' ? '، ' : ', '),
                              rule.maxSizeMb,
                              rule.maxCount
                            )}
                            accept={rule.acceptedFormats.map((format) => `.${format}`).join(',')}
                            multiple={rule.maxCount > 1}
                            variant={rule.maxCount > 1 ? 'multiple' : 'single'}
                            requiredField={required}
                            files={[...(files[key] ?? [])]}
                            onFilesSelected={(selected) =>
                              onSelectFiles(rule, entry.entryId, selected)
                            }
                            onRemove={(fileId) => onRemoveFile(rule.id, entry.entryId, fileId)}
                            browseLabel={content.attachmentsStep.browseLabel}
                            removeLabel={content.attachmentsStep.removeLabel}
                          />
                          <UploadedFileLinks
                            files={files[key] ?? []}
                            urlOf={fileUrl}
                            content={content}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </Card>
            );
          })}

          {/* The add control as a full-width dashed row (`.v2-addrow`). */}
          <div id={`eh-add-${section.id}`} className={styles.add}>
            <Button
              variant="tertiary"
              size="lg"
              fullWidth
              onClick={onAdd}
              iconStart={<Icon name="add-01" size="sm" tone="inherit" decorative />}
            >
              {addEntryLabel(section, locale)}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
