import { Card } from '@ds/composite';
import { Tag, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import type { ApplicationService } from '../application.types';
import type {
  ApplicationFieldSchema,
  ApplicationFieldValue,
  ApplicationFormSchemaDto,
  ApplicationSectionSchema,
} from '../applicationForm.types';
import { sectionTitle, visibleSectionFields } from '../applicationValidation';
import type { NewApplicationContent } from '../newApplication.content';
import { IconTile } from '../../../shared/workspace/IconTile';
import { DynamicFieldRenderer } from './DynamicFieldRenderer';
import styles from './ApplicationFormSection.module.css';

/** Fields that need the whole row: long text and option groups. */
export function isWideField(field: ApplicationFieldSchema): boolean {
  return field.type === 'textarea' || field.type === 'multi-select' || field.type === 'checkbox';
}

/**
 * One NON-repeatable schema section of the dynamic form: its visible fields in
 * display order, inside the approved Card. Since `dm-gap-01.2026-09-21` every
 * section is its own wizard step.
 *
 * Redesign (`.v2-fgroup`): the card is a labelled field group — a header band
 * with an icon tile, the section's name and, while any of its fields holds an
 * error, an error tag — over a responsive grid of fields (up to four across).
 * The schema has no sub-group attribute, so one section is one group.
 *
 * `P-392` — an identity field the Academy verified renders read-only; it is
 * drawn on a success tint so it reads as verified data, not an input. The
 * source is not named: it is FAST for a signed-in applicant, not always Yaqeen.
 *
 * Renders nothing when the selection leaves the section empty — fields
 * appear/disappear with the service selection (`BR-0104`), announced by the
 * page's live region.
 *
 * A **repeatable** section renders through `RepeatableSection` instead.
 */
export function ApplicationFormSection({
  schema,
  section,
  services,
  values,
  errors,
  locale,
  content,
  onChange,
  onBlur,
}: {
  readonly schema: ApplicationFormSchemaDto;
  readonly section: ApplicationSectionSchema;
  readonly services: readonly ApplicationService[];
  readonly values: Readonly<Record<string, ApplicationFieldValue>>;
  readonly errors: Readonly<Record<string, string>>;
  readonly locale: Locale;
  readonly content: NewApplicationContent;
  readonly onChange: (fieldId: string, value: ApplicationFieldValue) => void;
  /** A typed field was left — judge it (J-01/F1 AC-6). */
  readonly onBlur?: (fieldId: string) => void;
}) {
  const fields = visibleSectionFields(schema, section.id, services, values);
  if (fields.length === 0) {
    return null;
  }
  const headingId = `eh-group-title-${section.id}`;
  const hasErrors = fields.some((field) => errors[field.id] != null);

  return (
    <Card
      // `as="div"`: ARIA-in-HTML does not allow `role="group"` on an article.
      as="div"
      effect="stroke"
      role="group"
      aria-labelledby={headingId}
      className={styles.section}
      data-invalid={hasErrors || undefined}
    >
      <div className={styles.frame}>
        <div className={styles.header}>
          <IconTile
            icon={hasErrors ? 'alert-circle' : 'note-01'}
            tone={hasErrors ? 'error' : 'primary'}
          />
          <Typography
            as="h3"
            id={headingId}
            variant="text-lg"
            weight="bold"
            className={styles.title}
          >
            {sectionTitle(section, locale)}
          </Typography>
          {hasErrors && (
            <Tag variant="error" size="sm">
              {content.fieldGroup.needsFix}
            </Tag>
          )}
        </div>
        <div className={styles.fields}>
          {fields.map((field) => (
            <div
              key={field.id}
              className={styles.cell}
              data-wide={isWideField(field) || undefined}
              data-verified={field.readOnly === true || undefined}
            >
              <DynamicFieldRenderer
                field={field}
                value={values[field.id]}
                values={values}
                error={errors[field.id]}
                services={services}
                locale={locale}
                content={content}
                onChange={onChange}
                onBlur={onBlur}
              />
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
