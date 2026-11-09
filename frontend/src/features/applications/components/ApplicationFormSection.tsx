import { Card } from '@ds/composite';
import { Icon, Tag, Typography } from '@ds/primitives';
import type { Locale } from '@/types';
import type { ApplicationService } from '../application.types';
import type {
  ApplicationFieldSchema,
  ApplicationFieldValue,
  ApplicationFormSchemaDto,
  ApplicationSectionSchema,
} from '../applicationForm.types';
import {
  isFieldRequired,
  sectionTitle,
  validateFieldValue,
  visibleSectionFields,
} from '../applicationValidation';
import { groupSectionFields, verifiedRows } from '../applicationFormLayout';
import type { NewApplicationContent } from '../newApplication.content';
import { IconTile } from '../../../shared/workspace/IconTile';
import { DynamicFieldRenderer } from './DynamicFieldRenderer';
import styles from './ApplicationFormSection.module.css';

/** Fields that need the whole row: long text and option groups. */
function isWideField(field: ApplicationFieldSchema): boolean {
  return field.type === 'textarea' || field.type === 'multi-select' || field.type === 'checkbox';
}

type GroupStatus = 'error' | 'complete' | 'optional' | null;

/**
 * One labelled field group (`.v2-fgroup`): a header band with an icon tile,
 * the group's name and its status tag, over a responsive grid of fields (up
 * to four across).
 */
function FieldGroupCard({
  headingId,
  title,
  status,
  fields,
  values,
  errors,
  services,
  locale,
  content,
  onChange,
  onBlur,
}: {
  readonly headingId: string;
  readonly title: string;
  readonly status: GroupStatus;
  readonly fields: readonly ApplicationFieldSchema[];
  readonly values: Readonly<Record<string, ApplicationFieldValue>>;
  readonly errors: Readonly<Record<string, string>>;
  readonly services: readonly ApplicationService[];
  readonly locale: Locale;
  readonly content: NewApplicationContent;
  readonly onChange: (fieldId: string, value: ApplicationFieldValue) => void;
  readonly onBlur?: (fieldId: string) => void;
}) {
  const hasErrors = status === 'error';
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
            {title}
          </Typography>
          {status === 'error' && (
            <Tag variant="error" size="sm">
              {content.fieldGroup.needsFix}
            </Tag>
          )}
          {status === 'complete' && (
            <Tag variant="success" size="sm">
              {content.fieldGroup.complete}
            </Tag>
          )}
          {status === 'optional' && (
            <Tag variant="neutral" size="sm">
              {content.fieldGroup.optional}
            </Tag>
          )}
        </div>
        <div className={styles.fields}>
          {fields.map((field) => (
            <div key={field.id} className={styles.cell} data-wide={isWideField(field) || undefined}>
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

/**
 * One NON-repeatable schema section of the dynamic form, as labelled field
 * groups (redesign `.v2-fgroup`).
 *
 * P-395 (J-Personal):
 * - a section with sub-groups in `applicationFormLayout` (the basic
 *   information: name, identity, sector, links) renders one group per
 *   sub-group, each with its own header and status tag; any other section is
 *   one group under its own name;
 * - the `P-392` identity the Academy verified is not an input: it leaves the
 *   field grid and reads as a «بيانات موثّقة» summary card above it. The
 *   source is not named — it is FAST for a signed-in applicant, not always
 *   Yaqeen — and the server ignores whatever a client sends for it.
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
  const visible = visibleSectionFields(schema, section.id, services, values);
  if (visible.length === 0) {
    return null;
  }
  const verified = visible.filter((field) => field.readOnly === true);
  const editable = visible.filter((field) => field.readOnly !== true);

  /** A group's tag: an error first, then "nothing required", then "all valid". */
  const statusOf = (fields: readonly ApplicationFieldSchema[]): GroupStatus => {
    if (fields.some((field) => errors[field.id] != null)) {
      return 'error';
    }
    const required = fields.filter((field) => isFieldRequired(field, services, values));
    if (required.length === 0) {
      return 'optional';
    }
    return required.every(
      (field) =>
        validateFieldValue(field, values[field.id], services, locale, content.validation, values) ==
        null
    )
      ? 'complete'
      : null;
  };

  const groups = groupSectionFields(section.id, editable);
  const shared = { values, errors, services, locale, content, onChange, onBlur };

  return (
    <div className={styles.stack}>
      {verified.length > 0 && (
        <section className={styles.verified} aria-labelledby={`eh-verified-${section.id}`}>
          <div className={styles.verifiedHead}>
            <IconTile icon="task-done-01" tone="success" />
            <Typography
              as="h3"
              id={`eh-verified-${section.id}`}
              variant="text-lg"
              weight="bold"
              className={styles.title}
            >
              {content.verified.title}
            </Typography>
          </div>
          <dl className={styles.verifiedRows}>
            {verifiedRows(verified, values, locale, content).map((row) => (
              <div key={row.id} className={styles.verifiedRow}>
                <dt>{row.label}</dt>
                <dd>
                  <bdi>{row.value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          <p className={styles.verifiedNote}>
            <Icon name="information-circle" size="sm" tone="inherit" decorative />
            <span>{content.verified.note}</span>
          </p>
        </section>
      )}

      {groups == null
        ? editable.length > 0 && (
            <FieldGroupCard
              headingId={`eh-group-title-${section.id}`}
              title={sectionTitle(section, locale)}
              // A section without sub-groups keeps its one tag: «يحتاج تصحيح».
              status={editable.some((field) => errors[field.id] != null) ? 'error' : null}
              fields={editable}
              {...shared}
            />
          )
        : groups.map((group) => (
            <FieldGroupCard
              key={group.key}
              headingId={`eh-group-title-${section.id}-${group.key}`}
              title={content.fieldGroup.titles[group.key]}
              status={statusOf(group.fields)}
              fields={group.fields}
              {...shared}
            />
          ))}
    </div>
  );
}
